import type { Phase } from '../../data/content-types';
import { crossingRouteIds, routes } from '../../content/adventure/routes';
import type { FinaleChoice } from '../../content/adventure/guide';

export type PlayMode = 'solo' | 'group';
export type WatchIndex = 0 | 1 | 2 | 3 | 4 | 5;
export type EncounterStatus = 'prepared' | 'in-play' | 'completed' | 'overcome' | 'withdrew' | 'removed';
export type NpcStatus = 'unmet' | 'active' | 'helping' | 'withdrew' | 'overcome' | 'removed';
export type ItemStatus = 'available' | 'collected' | 'equipped' | 'used' | 'left-at-base' | 'removed';
export const encounterStatusLabels: Record<EncounterStatus, string> = { prepared: 'підготовлена', 'in-play': 'у грі', completed: 'розв’язано', overcome: 'подолано', withdrew: 'відступ', removed: 'прибрано' };
export const npcStatusLabels: Record<NpcStatus, string> = { unmet: 'ще не зустріли', active: 'у грі', helping: 'допомагає', withdrew: 'відступив', overcome: 'подоланий', removed: 'прибрано' };
export const itemStatusLabels: Record<ItemStatus, string> = { available: 'ще в локації', collected: 'у героїв', equipped: 'у слоті', used: 'використано', 'left-at-base': 'на базі', removed: 'прибрано' };
export type AbilityKey = 'strength' | 'dexterity' | 'constitution' | 'intelligence' | 'wisdom' | 'charisma';
export type AbilityModifier = -1 | 0 | 1 | 2;
export type AbilityModifiers = Record<AbilityKey, AbilityModifier>;

export interface EquipmentPlacement {
  itemId: string;
  slot: import('../../data/content-types').EquipmentSlot;
  position: number;
}

export const watches: ReadonlyArray<{ index: WatchIndex; label: string; phase: Phase }> = [
  { index: 0, label: 'Ранок', phase: 'day' },
  { index: 1, label: 'День', phase: 'day' },
  { index: 2, label: 'Вечір', phase: 'day' },
  { index: 3, label: 'Початок ночі', phase: 'night' },
  { index: 4, label: 'Глибока ніч', phase: 'night' },
  { index: 5, label: 'Перед світанком', phase: 'night' },
];

export const safeRestAnchorIds = new Set([
  'home-base',
  'tennis-club',
  'police-station',
  'caretaker-house',
]);

/* The toll keeper lets the heroes rest in his guardroom once they have paid the toll. */
export function isSafeRest(state: Pick<CampaignState, 'currentAnchorId' | 'encounterStatuses'>) {
  if (safeRestAnchorIds.has(state.currentAnchorId)) return true;
  const toll = state.encounterStatuses['main-toll-keeper'];
  return state.currentAnchorId === 'schloss-riverside-door' && (toll === 'completed' || toll === 'overcome');
}

export interface NodeProgress {
  dayVisited: boolean;
  nightVisited: boolean;
  completed: boolean;
}

export interface CampaignCharacter {
  id: string;
  name: string;
  archetype: string | null;
  level: 1 | 2;
  hp: number;
  maxHp: number;
  armorClass: number;
  trainedSkills: string[];
  itemIds: string[];
  abilityMods?: AbilityModifiers;
  personalGoal?: string;
  equipment?: EquipmentPlacement[];
}

export interface LogEntry {
  id: string;
  createdAt: string;
  watchIndex: WatchIndex;
  phase: Phase;
  anchorId: string | null;
  category: 'time' | 'travel' | 'clue' | 'encounter' | 'npc' | 'item' | 'note' | 'campaign';
  text: string;
}

export type RadioAttitude = 'trust' | 'doubt' | 'exposed';

/* Progress of the guided mode. Optional, so saves made before it stay valid. */
export interface GuideState {
  introDone?: boolean;
  prepDone?: string[];
  radioAttitude?: RadioAttitude | null;
  activeEncounterId?: string | null;
  encounterSuccesses?: Record<string, number>;
  /* HP a creature still has, kept when the heroes flee or fall. */
  encounterHp?: Record<string, number>;
  /* A forced encounter starts with a choice; «caught» means the sneaking failed and the enemy goes first. */
  encounterMode?: 'fight' | 'caught' | null;
  /* Forced creatures the heroes slipped past. They wait again when the heroes come back. */
  sneakedIds?: string[];
  /* Where the heroes came from: they flee back there. */
  previousAnchorId?: string | null;
  /* The heroes went south of the railway: from then on the night does not end. */
  crossed?: boolean;
  finaleChoice?: FinaleChoice | null;
  finaleSuccesses?: number;
  finaleFailures?: number;
  /* Clues, items and friends already spent on the finale. */
  finaleAids?: string[];
  /* The next finale roll has advantage. */
  finaleAdvantage?: boolean;
  /* The heroes tried to stabilise the passage together and the mechanism broke down. */
  finaleCollapsed?: boolean;
  finished?: boolean;
}

export interface CampaignState {
  schemaVersion: 1;
  adventureVersion: string;
  id: string;
  title: string;
  mode: PlayMode;
  createdAt: string;
  updatedAt: string;
  phase: Phase;
  phaseOverride: Phase | null;
  watchIndex: WatchIndex;
  cycle: number;
  currentAnchorId: string;
  blockedRouteIds: string[];
  revealedRouteIds: string[];
  threat: 0 | 1 | 2 | 3 | 4;
  nodeProgress: Record<string, NodeProgress>;
  knownClueIds: string[];
  encounterStatuses: Record<string, EncounterStatus>;
  npcStatuses: Record<string, NpcStatus>;
  itemStatuses: Record<string, ItemStatus>;
  itemUsesRemaining?: Record<string, number>;
  characters: CampaignCharacter[];
  gmNotes: string[];
  log: LogEntry[];
  guide?: GuideState;
}

export type CampaignAction =
  | { type: 'hydrate'; state: CampaignState }
  | { type: 'rename'; title: string }
  | { type: 'advance-watch'; count?: number }
  | { type: 'move-watch'; direction: -1 | 1 }
  | { type: 'set-watch'; index: WatchIndex }
  | { type: 'set-phase'; phase: Phase }
  | { type: 'short-rest' }
  | { type: 'long-rest' }
  | { type: 'set-threat'; threat: number }
  | { type: 'travel-route'; routeId: string; toAnchorId?: string; chargeExtraWatch?: boolean }
  | { type: 'set-route-blocked'; routeId: string; blocked: boolean }
  | { type: 'reveal-route'; routeId: string }
  | { type: 'examine-node'; nodeId: string }
  | { type: 'complete-node'; nodeId: string; completed?: boolean }
  | { type: 'reveal-clue'; clueId: string }
  | { type: 'set-encounter-status'; encounterId: string; status: EncounterStatus }
  | { type: 'set-npc-status'; npcId: string; status: NpcStatus }
  | { type: 'set-item-status'; itemId: string; status: ItemStatus }
  | { type: 'consume-item'; itemId: string }
  | { type: 'upsert-character'; character: CampaignCharacter }
  | { type: 'remove-character'; characterId: string }
  | { type: 'add-gm-note'; note: string }
  | { type: 'remove-gm-note'; index: number }
  | { type: 'add-log-entry'; entry: Omit<LogEntry, 'id' | 'createdAt' | 'watchIndex' | 'phase' | 'anchorId'> }
  | { type: 'hide-clue'; clueId: string }
  | { type: 'reset-node'; nodeId: string; removeClues: boolean }
  | { type: 'restore-item-use'; itemId: string }
  | { type: 'hide-route'; routeId: string }
  | { type: 'remove-log-entry'; entryId: string }
  | { type: 'guide-update'; patch: Partial<GuideState>; label: string }
  | { type: 'guide-travel'; routeId: string; toAnchorId: string }
  | { type: 'guide-wait'; until: Phase }
  | { type: 'guide-start-encounter'; encounterId: string }
  | { type: 'guide-encounter-success'; encounterId: string; delta: -1 | 1; required: number }
  | { type: 'guide-finish-encounter'; encounterId: string; status: 'completed' | 'overcome' | 'withdrew' }
  | { type: 'guide-shortcut' }
  | { type: 'guide-equip'; itemId: string; characterId: string }
  | { type: 'guide-threat-event'; hurtIds: readonly string[] }
  | { type: 'guide-encounter-mode'; mode: 'fight' | 'caught' }
  | { type: 'guide-sneak'; encounterId: string }
  | { type: 'guide-enemy-hp'; encounterId: string; hp: number }
  | { type: 'guide-flee'; encounterId: string }
  | { type: 'guide-defeat' }
  | { type: 'guide-open-crossing'; missingOne: boolean }
  | { type: 'guide-rest' }
  | { type: 'change-hp'; characterId: string; delta: number }
  | { type: 'level-up-all' }
  | { type: 'reset-progress'; scopes: readonly ResetScope[]; resetCharacters: boolean };

/* Parts of campaign progress that can be reset independently. Characters are handled separately. */
export type ResetScope = 'time' | 'map' | 'clues' | 'encounters' | 'npcs' | 'items' | 'log' | 'notes';

export const resetScopes: ReadonlyArray<{ id: ResetScope; label: string; detail: string }> = [
  { id: 'time', label: 'Час і загроза', detail: 'Варта «Перед світанком», цикл 0, загроза 0, ручне перемикання фази.' },
  { id: 'map', label: 'Мапа й місця', detail: 'Стартова база, відвідані місця, закриті й відкриті маршрути.' },
  { id: 'clues', label: 'Докази', detail: 'Усі факти повертаються в «невідомі».' },
  { id: 'encounters', label: 'Події', detail: 'Статуси всіх зустрічей.' },
  { id: 'npcs', label: 'NPC', detail: 'Статуси всіх NPC.' },
  { id: 'items', label: 'Предмети', detail: 'Статуси й використання предметів; спорядження знімається з героїв.' },
  { id: 'log', label: 'Журнал подій', detail: 'Усі записи ходу кампанії.' },
  { id: 'notes', label: 'Нотатки ДМ', detail: 'Власні нотатки ведучого.' },
];

export function createId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'campaign-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
}

export function createCampaign(options: {
  id?: string;
  title?: string;
  mode?: PlayMode;
  currentAnchorId?: string;
  watchIndex?: WatchIndex;
} = {}): CampaignState {
  const now = new Date().toISOString();
  const mode = options.mode ?? 'group';
  const watchIndex = options.watchIndex ?? 5;
  return {
    schemaVersion: 1,
    adventureVersion: '0.1.0',
    id: options.id ?? createId(),
    title: options.title ?? (mode === 'solo' ? 'Соло-пригода' : 'Групова пригода'),
    mode,
    createdAt: now,
    updatedAt: now,
    phase: watches[watchIndex].phase,
    phaseOverride: null,
    watchIndex,
    cycle: 0,
    currentAnchorId: options.currentAnchorId ?? (mode === 'solo' ? 'home-base' : 'police-station'),
    blockedRouteIds: [...crossingRouteIds],
    revealedRouteIds: routes.filter((route) => route.access !== 'hidden').map((route) => route.id),
    threat: 0,
    nodeProgress: {},
    knownClueIds: [],
    encounterStatuses: {},
    npcStatuses: {},
    itemStatuses: {},
    itemUsesRemaining: {},
    characters: [],
    gmNotes: [],
    log: [],
  };
}
