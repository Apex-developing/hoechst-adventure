import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useState, type Dispatch, type PropsWithChildren } from 'react';
import { campaignHistoryReducer, createHistory, type CampaignHistoryState } from '../features/campaign/campaign-history';
import { createCampaign, createId, type CampaignAction, type CampaignState, type PlayMode, type ResetScope } from '../features/campaign/campaign-state';
import { campaignRepository, createImportedCampaign, downloadCampaignExport } from './campaign-repository';

interface CampaignContextValue {
  campaign: CampaignState;
  campaigns: CampaignState[];
  dispatch: Dispatch<CampaignAction>;
  loading: boolean;
  saving: boolean;
  saveError: string | null;
  createNewCampaign: (mode: PlayMode) => Promise<void>;
  openCampaign: (id: string) => Promise<void>;
  deleteCampaign: (id: string) => Promise<void>;
  importCampaign: (json: string) => Promise<void>;
  exportCurrentCampaign: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  lastChange: CampaignHistoryState['lastChange'];
  changeRevision: number;
  resetProgress: (scopes: readonly ResetScope[], resetCharacters: boolean) => Promise<string>;
}

const CampaignContext = createContext<CampaignContextValue | null>(null);

export function CampaignProvider({ children }: PropsWithChildren) {
  const [history, dispatchHistory] = useReducer(campaignHistoryReducer, undefined, () => createHistory(createCampaign()));
  const campaign = history.present;
  const dispatch = dispatchHistory as Dispatch<CampaignAction>;
  const [campaigns, setCampaigns] = useState<CampaignState[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void campaignRepository.list()
      .then(async (savedCampaigns) => {
        if (!active) return;
        if (savedCampaigns.length) {
          dispatch({ type: 'hydrate', state: savedCampaigns[0] });
          setCampaigns(savedCampaigns);
        } else {
          await campaignRepository.save(campaign);
          setCampaigns([campaign]);
        }
        if (active) setLoading(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setSaveError(error instanceof Error ? error.message : 'Не вдалося відкрити локальне збереження.');
        setLoading(false);
      });
    return () => { active = false; };
  }, []);

  useLayoutEffect(() => {
    if (loading) return;
    let active = true;
    setSaving(true);
    void campaignRepository.save(campaign)
      .then(() => {
        if (!active) return;
        setSaving(false);
        setSaveError(null);
        const saved = { ...campaign, updatedAt: new Date().toISOString() };
        setCampaigns((previous) => [saved, ...previous.filter((record) => record.id !== saved.id)].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)));
      })
      .catch((error: unknown) => {
        if (active) {
          setSaving(false);
          setSaveError(error instanceof Error ? error.message : 'Не вдалося зберегти зміни.');
        }
      });
    return () => { active = false; };
  }, [campaign, loading]);

  async function createNewCampaign(mode: PlayMode) {
    const fresh = createCampaign({ mode });
    await campaignRepository.save(fresh);
    dispatch({ type: 'hydrate', state: fresh });
    setCampaigns((previous) => [fresh, ...previous.filter((record) => record.id !== fresh.id)]);
    setSaveError(null);
  }

  async function openCampaign(id: string) {
    const saved = await campaignRepository.get(id);
    if (!saved) throw new Error('Кампанію не знайдено в локальному сховищі.');
    dispatch({ type: 'hydrate', state: saved });
  }

  async function deleteCampaign(id: string) {
    await campaignRepository.delete(id);
    const remaining = await campaignRepository.list();
    setCampaigns(remaining);
    if (campaign.id === id) {
      if (remaining.length) {
        dispatch({ type: 'hydrate', state: remaining[0] });
      } else {
        const fresh = createCampaign({ mode: campaign.mode });
        await campaignRepository.save(fresh);
        setCampaigns([fresh]);
        dispatch({ type: 'hydrate', state: fresh });
      }
    }
  }

  async function importCampaign(json: string) {
    const imported = createImportedCampaign(json);
    await campaignRepository.save(imported);
    dispatch({ type: 'hydrate', state: imported });
    setCampaigns((previous) => [imported, ...previous.filter((record) => record.id !== imported.id)]);
    setSaveError(null);
  }

  function exportCurrentCampaign() {
    downloadCampaignExport(campaign);
  }

  /* Saves a separate backup copy before resetting, so the old state survives a reload too. */
  async function resetProgress(scopes: readonly ResetScope[], resetCharacters: boolean) {
    const stamp = new Date().toLocaleString('uk-UA', { dateStyle: 'short', timeStyle: 'short' });
    const backup: CampaignState = { ...campaign, id: createId(), title: campaign.title + ' — копія до скидання ' + stamp, updatedAt: new Date().toISOString() };
    await campaignRepository.save(backup);
    setCampaigns((previous) => [...previous.filter((record) => record.id !== backup.id), backup]);
    dispatch({ type: 'reset-progress', scopes, resetCharacters });
    return backup.title;
  }

  const value = useMemo(() => ({
    campaign,
    campaigns,
    dispatch,
    loading,
    saving,
    saveError,
    createNewCampaign,
    openCampaign,
    deleteCampaign,
    importCampaign,
    exportCurrentCampaign,
    undo: () => dispatchHistory({ type: 'undo' }),
    redo: () => dispatchHistory({ type: 'redo' }),
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undoLabel: history.past[history.past.length - 1]?.label ?? null,
    redoLabel: history.future[0]?.label ?? null,
    lastChange: history.lastChange,
    changeRevision: history.revision,
    resetProgress,
  }), [history, campaigns, loading, saving, saveError]);
  return <CampaignContext.Provider value={value}>{children}</CampaignContext.Provider>;
}

export function useCampaign() {
  const context = useContext(CampaignContext);
  if (!context) throw new Error('useCampaign має використовуватися всередині CampaignProvider.');
  return context;
}
