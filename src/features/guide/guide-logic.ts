import { clues, inferences } from '../../content/adventure/clues';
import { encounters } from '../../content/adventure/encounters';
import { placeGuides, transitGuides, type FinaleChoice } from '../../content/adventure/guide';
import { items } from '../../content/adventure/items';
import { nodes } from '../../content/adventure/nodes';
import { routes, transitAnchors } from '../../content/adventure/routes';
import type { AdventureRoute, Clue, Encounter, Item, RiskBand } from '../../data/content-types';
import { watches, type CampaignState } from '../campaign/campaign-state';

export const FINALE_ID = 'industrial-core';
const EDGE_ID = 'industrial-edge';

export function placeName(anchorId: string) {
  return nodes.find((node) => node.id === anchorId)?.mapLabel ?? transitAnchors.find((anchor) => anchor.id === anchorId)?.label ?? anchorId;
}

export function placeGuide(anchorId: string) {
  return placeGuides[anchorId] ?? transitGuides[anchorId] ?? { goal: 'Коротка сцена в дорозі.', ask: 'Що ви робите?', lure: '' };
}

export function hasItem(campaign: CampaignState, itemId: string) {
  const status = campaign.itemStatuses[itemId];
  return status === 'collected' || status === 'equipped' || status === 'used' || status === 'left-at-base';
}

export function inferenceReady(campaign: CampaignState, inferenceId: string) {
  const inference = inferences.find((candidate) => candidate.id === inferenceId);
  if (!inference) return false;
  const sources = new Set(clues
    .filter((clue) => inference.supportingClueIds.includes(clue.id) && campaign.knownClueIds.includes(clue.id))
    .flatMap((clue) => clue.nodeIds));
  return sources.size >= inference.requiredDistinctSources;
}

export function encounterDone(campaign: CampaignState, encounterId: string) {
  const status = campaign.encounterStatuses[encounterId];
  return status === 'completed' || status === 'overcome' || status === 'removed';
}

export function requiredSuccesses(campaign: CampaignState, encounter: Encounter) {
  return Math.max(1, encounter.progressRequired - (campaign.mode === 'solo' ? 1 : 0));
}

/* A clue that belongs to an encounter waits until that encounter is resolved. */
export function clueLock(campaign: CampaignState, clue: Clue): Encounter | null {
  if (!clue.requiresEncounterId || campaign.knownClueIds.includes(clue.id) || encounterDone(campaign, clue.requiresEncounterId)) return null;
  return encounters.find((encounter) => encounter.id === clue.requiresEncounterId) ?? null;
}

/* Why a clue cannot be told yet, as a sentence for the DM. */
export function clueWaitsFor(campaign: CampaignState, clue: Clue): string | null {
  const encounter = clueLock(campaign, clue);
  if (encounter) return 'Герої дізнаються це після зустрічі «' + encounter.title + '».';
  const item = clue.requiresItemId && !campaign.knownClueIds.includes(clue.id) && !hasItem(campaign, clue.requiresItemId) ? items.find((candidate) => candidate.id === clue.requiresItemId) : null;
  return item ? 'Герої дізнаються це, коли матимуть «' + item.name + '».' : null;
}

export function cluesHere(campaign: CampaignState): Clue[] {
  const here = campaign.currentAnchorId;
  return clues.filter((clue) => {
    const source = clue.requiresEncounterId ? encounters.find((encounter) => encounter.id === clue.requiresEncounterId) : null;
    return (clue.nodeIds.includes(here) || Boolean(source?.nodeIds.includes(here))) && (clue.phase === 'either' || clue.phase === campaign.phase);
  });
}

/* Clues from places the heroes already saw that nobody has told them yet. */
export function missedClues(campaign: CampaignState): Clue[] {
  return clues.filter((clue) => !campaign.knownClueIds.includes(clue.id) && !clueWaitsFor(campaign, clue) && clue.nodeIds.some((nodeId) => {
    if (nodeId === campaign.currentAnchorId) return clue.phase === 'either' || clue.phase === campaign.phase;
    const progress = campaign.nodeProgress[nodeId];
    if (!progress) return false;
    return clue.phase === 'either' ? progress.dayVisited || progress.nightVisited : clue.phase === 'day' ? progress.dayVisited : progress.nightVisited;
  }));
}

export interface SceneItem { item: Item; lockedBy: Encounter | null }

/* An item that is loot stays locked until its encounter is resolved. */
export function itemsHere(campaign: CampaignState): SceneItem[] {
  return items
    .filter((item) => (item.nodeIds.includes(campaign.currentAnchorId) || (!hasItem(campaign, item.id) && encounters.some((encounter) => encounter.lootItemIds?.includes(item.id) && encounter.nodeIds.includes(campaign.currentAnchorId) && encounterDone(campaign, encounter.id)))) && campaign.itemStatuses[item.id] !== 'removed')
    .map((item) => {
      const sources = encounters.filter((encounter) => encounter.lootItemIds?.includes(item.id));
      const locked = sources.length > 0 && !sources.some((encounter) => encounterDone(campaign, encounter.id));
      return { item, lockedBy: locked && !hasItem(campaign, item.id) ? sources[0] : null };
    });
}

export const GATE_ENCOUNTER_ID = 'industrial-shadow';

/* The one fight the heroes cannot talk their way past: it stands between them and the finale. */
export function gatePassed(campaign: CampaignState) {
  return encounterDone(campaign, GATE_ENCOUNTER_ID) || encounterDone(campaign, 'dye-wraith') || Boolean(campaign.nodeProgress[FINALE_ID]);
}

const keyIds = ['lighthouse-lens', 'church-medallion'];

/* Skipping such an encounter leaves the heroes without a key or without a way in. */
export function mustPlay(campaign: CampaignState, encounter: Encounter) {
  return (encounter.id === GATE_ENCOUNTER_ID && !gatePassed(campaign)) || Boolean(encounter.lootItemIds?.some((id) => keyIds.includes(id) && !hasItem(campaign, id)));
}

export function heroLosableItems(campaign: CampaignState) {
  const kept = [...keyIds, 'chain-link', 'krampus-bell', 'three-node-diagram'];
  return items.filter((item) => !kept.includes(item.id) && (campaign.itemStatuses[item.id] === 'collected' || campaign.itemStatuses[item.id] === 'equipped'));
}

const bandsByThreat: Record<CampaignState['threat'], RiskBand[]> = { 0: ['1-3'], 1: ['1-3', '4-6'], 2: ['4-6'], 3: ['4-6', '7-9'], 4: ['7-9', '10-12'] };

/* The encounter that guards a missing key comes first, then the ones that fit the threat level. */
export function encountersHere(campaign: CampaignState): Encounter[] {
  const score = (encounter: Encounter) => (mustPlay(campaign, encounter) ? 0 : bandsByThreat[campaign.threat].includes(encounter.risk) ? 1 : 2);
  return encounters
    .filter((encounter) => encounter.nodeIds.includes(campaign.currentAnchorId)
      && (encounter.phase === 'either' || encounter.phase === campaign.phase)
      && !encounterDone(campaign, encounter.id))
    .sort((left, right) => score(left) - score(right));
}

function otherEnd(route: AdventureRoute, anchorId: string) {
  return route.from === anchorId ? route.to : route.from;
}

/* A secret route stays secret unless it is the only way out of the current place. */
function isSecret(campaign: CampaignState, route: AdventureRoute) {
  if (route.access !== 'hidden' || campaign.revealedRouteIds.includes(route.id)) return false;
  const here = campaign.currentAnchorId;
  const exits = routes.filter((candidate) => candidate.from === here || candidate.to === here);
  return !(exits.includes(route) && exits.every((candidate) => candidate.access === 'hidden'));
}

export interface TravelPlan { first: string; watches: number }

/* The way that takes the fewest watches; among equal ways, the one with the fewest stops. */
export function travelPlan(campaign: CampaignState, targetId: string): TravelPlan | null {
  const start = campaign.currentAnchorId;
  if (start === targetId) return null;
  const queue: { anchorId: string; first: string; watches: number; stops: number }[] = [];
  const seen = new Set([start]);
  const expand = (anchorId: string, first: string | null, spent: number, stops: number) => {
    for (const route of routes) {
      if (route.from !== anchorId && route.to !== anchorId) continue;
      if (campaign.blockedRouteIds.includes(route.id) || isSecret(campaign, route)) continue;
      const next = otherEnd(route, anchorId);
      if (!seen.has(next)) queue.push({ anchorId: next, first: first ?? next, watches: spent + route.defaultWatchCost, stops: stops + 1 });
    }
  };
  expand(start, null, 0, 0);
  while (queue.length) {
    queue.sort((left, right) => left.watches - right.watches || left.stops - right.stops);
    const step = queue.shift()!;
    if (step.anchorId === targetId) return { first: step.first, watches: step.watches };
    if (seen.has(step.anchorId)) continue;
    seen.add(step.anchorId);
    if (step.anchorId !== FINALE_ID) expand(step.anchorId, step.first, step.watches, step.stops);
  }
  return null;
}

export interface NextTarget { placeId: string; reason: string; radioLine: string }

/* The next useful place, worked out from what the heroes already have. */
export function nextTarget(campaign: CampaignState): NextTarget {
  const here = campaign.currentAnchorId;
  const known = (clueId: string) => campaign.knownClueIds.includes(clueId);
  const visited = (nodeId: string) => Boolean(campaign.nodeProgress[nodeId]);
  if (here === EDGE_ID && hasItem(campaign, 'church-medallion') && hasItem(campaign, 'lighthouse-lens')) return { placeId: FINALE_ID, reason: 'Обидва ключі в героїв. Час для фіналу.', radioLine: 'Ви майже на місці. Заходьте й не зупиняйтеся.' };
  const newcomer = ['home-base', 'tennis-club', 'heimchen-rail-crossing'].includes(here) && !visited('police-station') && !visited('leibnizschule') && !hasItem(campaign, 'church-medallion');
  if (newcomer) return { placeId: 'police-station', reason: 'Туди кличе голос із радіо. Там рація, мапа й куртка.', radioLine: 'Прямуйте до 17-го відділку. Там світло, мапа й рація. Не йдіть до річки.' };
  if (!known('krampus-library-record') && !visited('leibnizschule') && here !== 'leibnizschule' && !hasItem(campaign, 'church-medallion')) {
    return { placeId: 'leibnizschule', reason: 'Там герої вперше дізнаються про Крампуса.', radioLine: 'У Leibnizschule є бібліотека. Якщо хтось знає, що означає цей дзвін, записи можуть бути там.' };
  }
  if ((here === 'stadtpark' || here === 'helene-lange-schule') && !hasItem(campaign, 'three-node-diagram')) {
    return { placeId: 'helene-lange-schule', reason: 'Там лежить схема: бонус для фіналу. Заходити не обов’язково.', radioLine: 'У другій школі, біля парку, є карта. Діти позначили на ній старі місця.' };
  }
  if (!hasItem(campaign, 'church-medallion')) {
    return { placeId: 'caretaker-house', reason: 'Доглядач має медальйон, перший ключ для фіналу.', radioLine: 'Біля Justinuskirche живе доглядач. У нього є медальйон зі старим знаком, схожим на літеру Т. Попросіть його: без нього шлях не відкрити.' };
  }
  if (!hasItem(campaign, 'lighthouse-lens')) {
    return { placeId: 'schloss-upper', reason: 'У маяку є лінза, другий ключ для фіналу. Вона дається вночі.', radioLine: 'У замку є лінза маяка. Вона знає, куди дивитися. Візьміть її, навіть якщо доведеться трохи пошуміти.' };
  }
  return { placeId: here === EDGE_ID ? FINALE_ID : EDGE_ID, reason: 'Обидва ключі в героїв. Можна йти до фіналу, він проходиться і без інших знахідок.', radioLine: 'У вас є все потрібне. Ідіть до промислової зони. Я чекатиму на каналі.' };
}

const towardNames: Record<string, string> = {
  'police-station': 'до відділку', leibnizschule: 'до Leibnizschule', 'helene-lange-schule': 'до другої школи', 'caretaker-house': 'до доглядача',
  'schloss-upper': 'до замку', 'industrial-edge': 'до промзони', 'industrial-core': 'до фіналу',
};

export function toward(placeId: string) {
  return towardNames[placeId] ?? 'до місця «' + placeName(placeId) + '»';
}

export function watchCount(count: number) {
  return count + ' ' + (count === 1 ? 'варта' : count < 5 ? 'варти' : 'варт');
}

/* Watches left before the light changes. */
export function watchesLeft(campaign: CampaignState) {
  return campaign.watchIndex < 3 ? 3 - campaign.watchIndex : 6 - campaign.watchIndex;
}

/* One or two sentences about time for the road section. */
export function roadTimeLine(campaign: CampaignState, target: NextTarget): string {
  const plan = travelPlan(campaign, target.placeId);
  if (!plan) return '';
  const night = watches[campaign.watchIndex].phase === 'night';
  const left = watchesLeft(campaign);
  const way = plan.watches === 0 ? 'Дорога ' + toward(target.placeId) + ' не забирає часу.' : 'Дорога ' + toward(target.placeId) + ' забере ' + (plan.watches === 1 ? 'одну варту' : watchCount(plan.watches)) + '.';
  const clock = ' До ' + (night ? 'ранку' : 'ночі') + ' лишилося: ' + watchCount(left) + '.';
  if (target.placeId !== 'schloss-upper') return way + clock;
  const arrivesAtNight = watches[(campaign.watchIndex + plan.watches) % 6].phase === 'night';
  return way + clock + (arrivesAtNight ? '' : ' Лінза дається лише вночі: хай герої дійдуть і перечекають до темряви.');
}

/* Things that make the finale easier. None of them is required. */
export function finaleBonuses(campaign: CampaignState): string[] {
  return [
    !hasItem(campaign, 'three-node-diagram') && 'схема в школі біля парку',
    !hasItem(campaign, 'chain-link') && 'ланка ланцюга в підземеллі замку',
    !finaleReadiness(campaign).knowsOrder && 'напис про порядок запуску в підземеллі замку',
  ].filter((line): line is string => Boolean(line));
}

export interface Destination { onTheWay: boolean; watches: number;  route: AdventureRoute; placeId: string; name: string; lure: string; recommended: boolean; hidden: boolean; visited: boolean }

export function destinations(campaign: CampaignState): Destination[] {
  const here = campaign.currentAnchorId;
  const target = nextTarget(campaign).placeId;
  const recommendedId = travelPlan(campaign, target)?.first;
  /* New places come before stops the heroes already know. */
  const weight = (placeId: string) => (campaign.nodeProgress[placeId] ? 1 : 0) + (transitAnchors.some((anchor) => anchor.id === placeId) ? 2 : 0);
  return routes
    .filter((route) => (route.from === here || route.to === here) && !campaign.blockedRouteIds.includes(route.id))
    .map((route) => {
      const placeId = otherEnd(route, here);
      return {
        route, placeId, name: placeName(placeId), lure: placeGuide(placeId).lure,
        recommended: placeId === recommendedId,
        onTheWay: placeId === recommendedId && placeId !== target,
        watches: route.defaultWatchCost,
        hidden: isSecret(campaign, route),
        visited: Boolean(campaign.nodeProgress[placeId]),
      };
    })
    .sort((left, right) => Number(right.recommended) - Number(left.recommended) || Number(left.hidden) - Number(right.hidden) || weight(left.placeId) - weight(right.placeId));
}

export function introDone(campaign: CampaignState) {
  return campaign.guide?.introDone ?? (Object.keys(campaign.nodeProgress).length > 0 || campaign.log.some((entry) => entry.category === 'travel'));
}

export const stageLabels = ['Вступ', 'База', 'Розвідка', 'Ніч', 'Докази', 'Фінал'] as const;

export function stageIndex(campaign: CampaignState) {
  if (!introDone(campaign)) return 0;
  if (campaign.currentAnchorId === FINALE_ID || campaign.currentAnchorId === EDGE_ID) return 5;
  if (hasItem(campaign, 'church-medallion') && hasItem(campaign, 'lighthouse-lens')) return 4;
  if (!campaign.log.some((entry) => entry.category === 'travel')) return 1;
  return campaign.phase === 'night' ? 3 : 2;
}

export function shouldLevelUp(campaign: CampaignState) {
  const places = Object.keys(campaign.nodeProgress).filter((id) => id !== 'police-station' && id !== 'home-base').length;
  return places >= 2 && campaign.knownClueIds.includes('krampus-library-record') && campaign.characters.some((character) => character.level === 1);
}

export interface FinaleReadiness {
  hasTone: boolean;
  hasDirection: boolean;
  hasDiagram: boolean;
  hasLink: boolean;
  knowsOrder: boolean;
  exposed: boolean;
  guardianLetsPass: boolean;
  krampusHelps: boolean;
  leading: FinaleChoice;
  leadingReason: string;
}

/* Every line of the finale follows from what the players found and how they treated the voice. */
export function finaleReadiness(campaign: CampaignState): FinaleReadiness {
  const hasTone = hasItem(campaign, 'church-medallion');
  const hasDirection = hasItem(campaign, 'lighthouse-lens');
  const hasDiagram = hasItem(campaign, 'three-node-diagram');
  const hasLink = hasItem(campaign, 'chain-link');
  const knowsOrder = campaign.knownClueIds.includes('school-restart-warning') || campaign.knownClueIds.includes('dungeon-sequence-mark') || inferenceReady(campaign, 'unsafe-restart');
  const attitude = campaign.guide?.radioAttitude ?? null;
  const exposed = attitude === 'exposed' || inferenceReady(campaign, 'radio-is-krampus');
  const krampusHelps = hasLink || (exposed && inferenceReady(campaign, 'krampus-trapped'));
  const guardianLetsPass = hasDiagram || knowsOrder;
  let leading: FinaleChoice = 'shutdown';
  let leadingReason = 'Героям бракує ключів або довіри до Крампуса, тож найпростіше вимкнути силу.';
  if (hasTone && hasDirection && (krampusHelps || (exposed && knowsOrder))) {
    leading = 'together';
    leadingReason = 'Герої мають обидва ключі й розуміють, хто говорив по рації. Вони можуть домовитися.';
  } else if (hasTone && hasDirection && attitude === 'trust' && !exposed) {
    leading = 'krampus-plan';
    leadingReason = knowsOrder
      ? 'Герої довіряють голосу, але знають про правильний порядок. Нагадай їм про цей запис.'
      : 'Герої довіряли голосу й принесли йому обидва ключі.';
  } else if (hasTone && hasDirection) {
    leadingReason = 'Ключі є, але герої не певні щодо голосу. Вимкнути силу найбезпечніше.';
  }
  return { hasTone, hasDirection, hasDiagram, hasLink, knowsOrder, exposed, guardianLetsPass, krampusHelps, leading, leadingReason };
}

/* One roll difficulty for the whole finale; finds and friends make it easier, their lack does not make it harder. */
export const FINALE_DC = 14;
const FREE_SUCCESSES = 1;

export interface FinaleAid { id: string; title: string; text: string; strong: boolean }

/* Everything the heroes found or befriended that can be spent at the console, once each. */
export function finaleAids(campaign: CampaignState): FinaleAid[] {
  const known = (clueId: string) => campaign.knownClueIds.includes(clueId);
  const ready = finaleReadiness(campaign);
  const notebook = hasItem(campaign, 'pocket-notebook') && campaign.itemStatuses['pocket-notebook'] !== 'used';
  const list: (FinaleAid | false)[] = [
    ready.hasDiagram && { id: 'diagram', title: 'Схема зі школи', text: 'Герої звіряються зі схемою, і пульт слухається.', strong: true },
    ready.hasLink && { id: 'link', title: 'Ланка ланцюга', text: 'Крампус хапає ланку й утримує механізм міцніше.', strong: true },
    ready.knowsOrder && { id: 'order', title: 'Герої знають порядок', text: 'Хтось уголос нагадує: спершу тон і напрямок, сила остання.', strong: true },
    (known('medallion-tone-key') || known('bell-not-church-bell')) && { id: 'caretaker', title: 'Доглядач', text: 'Здалеку дзвін Justinuskirche б’є рівно в тон.', strong: false },
    known('radio-signal-not-dispatch') && { id: 'station', title: 'Сторож станції', text: 'Крізь шум чути оголошення: «Маршрут вільний».', strong: false },
    known('crypt-mechanism-old') && { id: 'crypt', title: 'Написи з крипти', text: 'На пульті той самий знак, що й на камені внизу.', strong: false },
    encounterDone(campaign, 'lighthouse-poltergeist') && { id: 'lighthouse', title: 'Полтергейст із маяка', text: 'Промінь із замку перетинає місто й лягає просто на розлом.', strong: false },
    encounterDone(campaign, 'nidda-nixie') && { id: 'nixie', title: 'Ніксе', text: 'Вода в калюжах завмирає й показує, куди світить промінь.', strong: false },
    encounterDone(campaign, 'main-toll-keeper') && { id: 'toll', title: 'Митник', text: '«Ці мито сплатили», — чути з туману, і він розступається.', strong: false },
    encounterDone(campaign, 'wandering-dead') && { id: 'dead', title: 'Мандрівний мерць', text: 'Він стає поруч і підпирає пульт плечем.', strong: false },
    notebook && { id: 'notebook', title: 'Блокнот', text: 'У нотатках є саме той символ, що зараз блимає.', strong: false },
  ];
  return list.filter((aid): aid is FinaleAid => Boolean(aid));
}

/* One strong find succeeds by itself, the others give advantage: the finale is still decided at the table. */
export function aidGivesSuccess(aid: FinaleAid, aids: readonly FinaleAid[], used: readonly string[]) {
  return aid.strong && aids.filter((entry) => entry.strong && used.includes(entry.id)).length < FREE_SUCCESSES;
}
