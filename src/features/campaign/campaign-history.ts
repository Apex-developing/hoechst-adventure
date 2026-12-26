import { campaignReducer } from './campaign-reducer';
import type { CampaignAction, CampaignState } from './campaign-state';

/* Undo/redo keeps whole-state snapshots, so one undo reverts an action with all its side effects
 * (clues revealed by an examination, the watch it cost, the log line). History lives in memory
 * for the open campaign only and is cleared when another campaign is loaded. */
export const HISTORY_LIMIT = 50;

export interface HistoryEntry {
  state: CampaignState;
  label: string;
}

export interface CampaignHistoryState {
  present: CampaignState;
  past: HistoryEntry[];
  future: HistoryEntry[];
  /* Increments on every recorded change, undo or redo, so the UI can show a fresh notice. */
  revision: number;
  lastChange: { kind: 'action' | 'undo' | 'redo'; label: string } | null;
}

export type CampaignHistoryAction = CampaignAction | { type: 'undo' } | { type: 'redo' };

export function createHistory(present: CampaignState): CampaignHistoryState {
  return { present, past: [], future: [], revision: 0, lastChange: null };
}

export function describeAction(action: CampaignAction, before: CampaignState, after: CampaignState): string {
  const lastLog = after.log.length > before.log.length ? after.log[after.log.length - 1]?.text : undefined;
  switch (action.type) {
    case 'rename': return 'Перейменування кампанії';
    case 'upsert-character': return 'Зміна персонажа';
    case 'remove-character': return 'Вилучення персонажа';
    case 'add-gm-note': return 'Нова нотатка ДМ';
    case 'remove-gm-note': return 'Видалення нотатки ДМ';
    case 'remove-log-entry': return 'Видалення запису журналу';
    case 'examine-node': {
      const examined = after.log.find((entry) => entry.text.startsWith('Оглянули локацію') && !before.log.some((old) => old.id === entry.id));
      return examined ? examined.text.replace(' Автоматичні докази додані до журналу.', '') : 'Огляд місця';
    }
    case 'guide-travel':
    case 'travel-route': {
      const travel = after.log.find((entry) => entry.category === 'travel' && !before.log.some((old) => old.id === entry.id));
      return travel ? travel.text.replace(' Подія в дорозі входить у варту.', '').replace(' Це поруч: час не минає.', '') : 'Перехід маршрутом';
    }
    default:
      return lastLog ?? 'Зміна стану кампанії';
  }
}

export function campaignHistoryReducer(history: CampaignHistoryState, action: CampaignHistoryAction): CampaignHistoryState {
  if (action.type === 'undo') {
    const previous = history.past[history.past.length - 1];
    if (!previous) return history;
    return {
      present: previous.state,
      past: history.past.slice(0, -1),
      future: [{ state: history.present, label: previous.label }, ...history.future],
      revision: history.revision + 1,
      lastChange: { kind: 'undo', label: previous.label },
    };
  }
  if (action.type === 'redo') {
    const following = history.future[0];
    if (!following) return history;
    return {
      present: following.state,
      past: [...history.past, { state: history.present, label: following.label }].slice(-HISTORY_LIMIT),
      future: history.future.slice(1),
      revision: history.revision + 1,
      lastChange: { kind: 'redo', label: following.label },
    };
  }
  if (action.type === 'hydrate') return createHistory(action.state);

  const next = campaignReducer(history.present, action);
  if (next === history.present) return history;
  const label = describeAction(action, history.present, next);
  return {
    present: next,
    past: [...history.past, { state: history.present, label }].slice(-HISTORY_LIMIT),
    future: [],
    revision: history.revision + 1,
    lastChange: { kind: 'action', label },
  };
}
