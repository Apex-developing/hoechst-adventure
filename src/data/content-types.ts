export type Phase = 'day' | 'night';
export type NodeKind =
  | 'base'
  | 'school'
  | 'station'
  | 'historic'
  | 'park'
  | 'cemetery'
  | 'industrial'
  | 'sub-location';

export interface NodeScene {
  summary: string;
  readAloud?: string;
  details: readonly string[];
}

export interface AdventureNode {
  id: string;
  title: string;
  kind: NodeKind;
  role: 'key' | 'sub-location';
  mapLabel: string;
  geography: string;
  address?: string;
  day: NodeScene;
  night: NodeScene;
  guaranteedClueIds: readonly string[];
  gmNotes?: readonly string[];
  npcIds: readonly string[];
  itemIds: readonly string[];
  art: NodeArt;
}

export interface ArtRef {
  path: string | null;
  alt: string;
}

export interface NodeArt extends ArtRef {
  /* Separate night illustration; without it the day image is shown with a night tint. */
  nightPath?: string | null;
  /* Additional views of the same place (other exits, interior). */
  gallery?: readonly { path: string; alt: string; caption: string }[];
}

export interface TransitAnchor {
  id: string;
  label: string;
  note: string;
  art?: ArtRef;
}

export interface AdventureRoute {
  id: string;
  from: string;
  to: string;
  label: string;
  via?: string;
  access: 'always' | 'conditional' | 'hidden';
  /* 0 = the next room or the house next door: moving there does not use up a watch. */
  defaultWatchCost: 0 | 1;
  dayNote: string;
  nightNote: string;
}

export interface Clue {
  id: string;
  title: string;
  fact: string;
  nodeIds: readonly string[];
  phase: Phase | 'either';
  delivery: 'automatic' | 'npc';
  /* The clue can be told only after this encounter is resolved. */
  requiresEncounterId?: string;
  /* The clue makes sense only once the heroes carry this item. */
  requiresItemId?: string;
  inferenceIds: readonly string[];
}

export interface Inference {
  id: string;
  conclusion: string;
  supportingClueIds: readonly string[];
  requiredDistinctSources: number;
}

export interface HistoricalFact {
  id: string;
  nodeId: string;
  text: string;
  sourceTitle: string;
  sourceUrl: string;
  sourceNote?: string;
}

export interface NpcDialogue {
  [moment: string]: string;
}

export interface Npc {
  id: string;
  name: string;
  role: string;
  apparentIdentity: string;
  truth: string;
  voice: string;
  knows: readonly string[];
  withholds: readonly string[];
  dialogue: NpcDialogue;
  nodeIds: readonly string[];
  portrait: { path: string | null; alt: string };
}

export type RiskBand = '1-3' | '4-6' | '7-9' | '10-12';
export type EncounterKind = 'phenomenon' | 'creature' | 'scene' | 'boss';

export interface EncounterAction {
  name: string;
  cost: 1 | 2 | 3;
  effect: string;
}

export interface Encounter {
  id: string;
  title: string;
  risk: RiskBand;
  phase: Phase | 'either';
  kind: EncounterKind;
  art?: { path: string | null; alt: string };
  description: string;
  nodeIds: readonly string[];
  actions: readonly EncounterAction[];
  nonCombatResolution: string;
  progressRequired: number;
  stats?: {
    armorClass: number;
    hitPoints: number;
    attackBonus: number;
    damage: number;
    /* Less damage when a single hero plays. */
    soloDamage?: number;
  };
  /* Talking does not work: the heroes fight this creature or sneak past it. */
  forced?: boolean;
  /* What stays out of reach until the heroes get past a forced creature. */
  guards?: { clueIds?: readonly string[]; itemIds?: readonly string[]; encounterIds?: readonly string[] };
  /* A known clue ends the scene without a roll; without the clue it costs one watch. */
  solvedByClue?: { clueId: string; withClue: string; withoutClue: string };
  /* Fewer HP when a single hero plays. */
  soloHitPoints?: number;
  retreatCondition?: string;
  soloRule: string;
  /* Hostile creatures attack; neutral ones trade, warn or test the heroes. Default: hostile. */
  disposition?: 'hostile' | 'neutral';
  /* Items the heroes can get when the scene is resolved (any way, not only by fighting). */
  lootItemIds?: readonly string[];
  /* Extra tension or GM advice shown with the stat block. */
  tactics?: string;
}

export type EquipmentSlot = 'hand' | 'head' | 'body' | 'backpack' | 'pendant';
export type ItemKind = 'gear' | 'weapon' | 'armor' | 'consumable' | 'artifact';
export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'legendary';

export interface ItemAttack {
  /* Bonus added on top of the hero's own attack modifier. */
  bonus?: number;
  damage: string;
  property: string;
}

export interface Item {
  id: string;
  name: string;
  description: string;
  effect: string;
  slot: EquipmentSlot;
  slotCost: number;
  slotCostBySlot?: Partial<Record<EquipmentSlot, number>>;
  nodeIds: readonly string[];
  uses?: number;
  armorBonus?: number;
  kind: ItemKind;
  rarity: ItemRarity;
  attack?: ItemAttack;
  /* How spent uses come back, e.g. "на світанку" or "не відновлюється". */
  recharge?: string;
  /* The price or risk of using the item. */
  drawback?: string;
  /* Role in the finale console (tone / direction / power) or in the story. */
  storyRole?: string;
  /* Short real-history note that the item is built on. */
  lore?: string;
  art: { path: string | null; alt: string };
}
