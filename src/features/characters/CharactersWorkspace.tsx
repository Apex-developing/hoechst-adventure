import { useState } from 'react';
import type { Dispatch } from 'react';
import type { CampaignAction, CampaignState } from '../campaign/campaign-state';
import { NpcAndCreaturesView } from './NpcAndCreaturesView';
import { CharacterSheetsView } from './CharacterSheetsView';

export function CharactersWorkspace({ campaign, dispatch }: { campaign: CampaignState; dispatch: Dispatch<CampaignAction> }) {
  const [view, setView] = useState<'catalog' | 'sheets'>('sheets');
  return <div className="characters-workspace">
    <div className="catalog-switch panel characters-workspace-tabs" role="tablist" aria-label="Розділи картотеки персонажів">
      <button type="button" role="tab" aria-selected={view === 'sheets'} className={view === 'sheets' ? 'is-selected' : ''} onClick={() => setView('sheets')}>Аркуші героїв · {campaign.characters.length}</button>
      <button type="button" role="tab" aria-selected={view === 'catalog'} className={view === 'catalog' ? 'is-selected' : ''} onClick={() => setView('catalog')}>Лише для ведучого: NPC й істоти</button>
    </div>
    {view === 'catalog'
      ? <NpcAndCreaturesView campaign={campaign} dispatch={dispatch} />
      : <CharacterSheetsView campaign={campaign} dispatch={dispatch} />}
  </div>;
}
