import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { resetScopes, type PlayMode, type ResetScope } from './campaign-state';
import { useCampaign } from '../../storage/campaign-provider';
import { ConfirmDialog } from '../../components/ConfirmDialog';

interface CampaignManagerProps {
  onClose: () => void;
}

export function CampaignManager({ onClose }: CampaignManagerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { campaign, campaigns, createNewCampaign, openCampaign, deleteCampaign, importCampaign, exportCurrentCampaign, resetProgress } = useCampaign();
  const [selectedScopes, setSelectedScopes] = useState<Set<ResetScope>>(() => new Set(resetScopes.map((scope) => scope.id)));
  const [resetCharacters, setResetCharacters] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  function toggleScope(scope: ResetScope) {
    setSelectedScopes((previous) => {
      const next = new Set(previous);
      if (next.has(scope)) next.delete(scope); else next.add(scope);
      return next;
    });
  }

  async function runReset() {
    try {
      const backupTitle = await resetProgress([...selectedScopes], resetCharacters);
      setConfirmReset(false);
      setResetNotice('Прогрес скинуто. Копію до скидання збережено як «' + backupTitle + '»; також можна натиснути «Відмінити».');
    } catch (reason) {
      setConfirmReset(false);
      setError(reason instanceof Error ? reason.message : 'Не вдалося скинути прогрес.');
    }
  }

  const selectedLabels = resetScopes.filter((scope) => selectedScopes.has(scope.id)).map((scope) => scope.label.toLowerCase());
  if (resetCharacters) selectedLabels.push('герої до 1-го рівня');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  async function create(mode: PlayMode) {
    try {
      await createNewCampaign(mode);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не вдалося створити кампанію.');
    }
  }

  async function open(id: string) {
    try {
      await openCampaign(id);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не вдалося відкрити кампанію.');
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await deleteCampaign(deleteTarget.id);
      setDeleteTarget(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не вдалося видалити кампанію.');
      setDeleteTarget(null);
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      await importCampaign(await file.text());
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не вдалося імпортувати файл.');
    } finally {
      event.target.value = '';
    }
  }

  return (
    <>
      <dialog
        className="campaign-manager-dialog"
        ref={dialogRef}
        aria-labelledby="campaign-manager-title"
        onClose={onClose}
        onCancel={(event) => {
          event.preventDefault();
          onClose();
        }}
      >
        <div className="manager-heading">
          <div>
            <p className="eyebrow">ЛОКАЛЬНІ ЗБЕРЕЖЕННЯ</p>
            <h2 id="campaign-manager-title">Кампанії</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Закрити">×</button>
        </div>

        <div className="campaign-list" aria-label="Список кампаній">
          {campaigns.map((entry) => (
            <article className={'campaign-row ' + (entry.id === campaign.id ? 'is-selected' : '')} key={entry.id}>
              <button className="campaign-open" type="button" onClick={() => void open(entry.id)}>
                <strong>{entry.title}</strong>
                <span>{entry.mode === 'solo' ? 'Соло' : 'Групова'} · {new Intl.DateTimeFormat('uk-UA', { dateStyle: 'medium' }).format(new Date(entry.updatedAt))}</span>
              </button>
              <div className="campaign-row-actions">
                {entry.id === campaign.id && <span className="active-campaign-label">Активна</span>}
                <button className="small-danger-button" type="button" onClick={() => setDeleteTarget({ id: entry.id, title: entry.title })} aria-label={'Видалити кампанію ' + entry.title}>Видалити</button>
              </div>
            </article>
          ))}
          {!campaigns.length && <p className="empty-state">Локальних кампаній поки немає.</p>}
        </div>

        <div className="manager-section">
          <p className="eyebrow">НОВА КАМПАНІЯ</p>
          <div className="dialog-actions dialog-actions-wrap">
            <button className="secondary-button" type="button" onClick={() => void create('group')}>Нова групова</button>
            <button className="secondary-button" type="button" onClick={() => void create('solo')}>Нова соло</button>
          </div>
        </div>

        <div className="manager-section">
          <p className="eyebrow">РЕЗЕРВНА КОПІЯ</p>
          <div className="dialog-actions dialog-actions-wrap">
            <button className="secondary-button" type="button" onClick={exportCurrentCampaign}>Експортувати активну</button>
            <button className="secondary-button" type="button" onClick={() => fileInputRef.current?.click()}>Імпортувати JSON</button>
            <input ref={fileInputRef} className="visually-hidden" type="file" accept="application/json,.json" onChange={(event) => void importFile(event)} />
          </div>
          <p className="dialog-note">Файли та кампанії зберігаються локально на цьому пристрої.</p>
        </div>

        <div className="manager-section">
          <p className="eyebrow">СКИДАННЯ ПРОГРЕСУ</p>
          <p className="dialog-note">Скидає активну кампанію «{campaign.title}» до початку пригоди. Назва, формат і створені герої лишаються. Перед скиданням автоматично зберігається копія.</p>
          <div className="reset-quick-actions">
            <button className="inline-undo-button" type="button" onClick={() => setSelectedScopes(new Set(resetScopes.map((scope) => scope.id)))}>Уся пригода</button>
            <button className="inline-undo-button" type="button" onClick={() => setSelectedScopes(new Set<ResetScope>(['clues']))}>Лише докази</button>
            <button className="inline-undo-button" type="button" onClick={() => setSelectedScopes(new Set())}>Зняти все</button>
          </div>
          <ul className="reset-scope-list">
            {resetScopes.map((scope) => <li key={scope.id}><label>
              <input type="checkbox" checked={selectedScopes.has(scope.id)} onChange={() => toggleScope(scope.id)} />
              <span>{scope.label}</span><small>{scope.detail}</small>
            </label></li>)}
            <li><label>
              <input type="checkbox" checked={resetCharacters} onChange={(event) => setResetCharacters(event.target.checked)} />
              <span>Герої до 1-го рівня</span><small>Рівень 1 і повні HP. Імена, характеристики й навички лишаються.</small>
            </label></li>
          </ul>
          <div className="dialog-actions dialog-actions-wrap">
            <button className="danger-button" type="button" disabled={!selectedScopes.size && !resetCharacters} onClick={() => setConfirmReset(true)}>Скинути вибране…</button>
          </div>
          {resetNotice && <p className="dialog-note" role="status">{resetNotice}</p>}
        </div>

        {error && <p className="inline-error" role="alert">{error}</p>}
      </dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Видалити кампанію?"
        message={'Кампанію «' + (deleteTarget?.title ?? '') + '» і її локальний журнал буде видалено з цього пристрою.'}
        confirmLabel="Видалити"
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
      <ConfirmDialog
        open={confirmReset}
        title="Скинути прогрес?"
        message={'Буде скинуто: ' + selectedLabels.join(', ') + '. Копію поточного стану буде збережено в списку кампаній.'}
        confirmLabel="Скинути"
        onConfirm={() => void runReset()}
        onClose={() => setConfirmReset(false)}
      />
    </>
  );
}
