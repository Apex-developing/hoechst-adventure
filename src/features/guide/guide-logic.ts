import { clues, inferences } from '../../content/adventure/clues';
import { encounters } from '../../content/adventure/encounters';
import { finaleHelp, placeGuides, transitGuides, type FinaleChoice } from '../../content/adventure/guide';
import { items } from '../../content/adventure/items';
import { nodes } from '../../content/adventure/nodes';
import { crossingRouteIds, routes, southAnchorIds, transitAnchors } from '../../content/adventure/routes';
import type { AdventureRoute, Clue, Encounter, Item, RiskBand } from '../../data/content-types';
import { watches, type CampaignState } from '../campaign/campaign-state';

export const FINALE_ID = 'industrial-core';
const EDGE_ID = 'industrial-edge';
export const STATION_ID = 'hoechst-bahnhof';
const FORK_ID = 'altstadt-gateway';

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

export function enemyMaxHp(campaign: CampaignState, encounter: Encounter) {
  return (campaign.mode === 'solo' ? encounter.soloHitPoints : undefined) ?? encounter.stats?.hitPoints ?? 0;
}

export function enemyHp(campaign: CampaignState, encounter: Encounter) {
  return Math.min(enemyMaxHp(campaign, encounter), campaign.guide?.encounterHp?.[encounter.id] ?? enemyMaxHp(campaign, encounter));
}

/* Beaten, or slipped past for now. */
export function encounterPassed(campaign: CampaignState, encounterId: string) {
  return encounterDone(campaign, encounterId) || Boolean(campaign.guide?.sneakedIds?.includes(encounterId));
}

/* The forced creature that still stands in front of a clue, an item or another scene. */
function guardOf(campaign: CampaignState, kind: 'clueIds' | 'itemIds' | 'encounterIds', id: string): Encounter | null {
  return encounters.find((encounter) => encounter.guards?.[kind]?.includes(id) && !encounterPassed(campaign, encounter.id)) ?? null;
}

/* A clue that belongs to an encounter waits until that encounter is resolved. */
export function clueLock(campaign: CampaignState, clue: Clue): Encounter | null {
  if (!campaign.knownClueIds.includes(clue.id)) {
    const guard = guardOf(campaign, 'clueIds', clue.id);
    if (guard) return guard;
  }
  if (!clue.requiresEncounterId || campaign.knownClueIds.includes(clue.id) || encounterDone(campaign, clue.requiresEncounterId)) return null;
  return encounters.find((encounter) => encounter.id === clue.requiresEncounterId) ?? null;
}

/* Why a clue cannot be told yet, as a sentence for the DM. */
export function clueWaitsFor(campaign: CampaignState, clue: Clue): string | null {
  const encounter = clueLock(campaign, clue);
  if (encounter) return encounter.forced ? 'Герої дізнаються це, коли пройдуть повз ворога: ' + encounter.title + '.' : 'Герої дізнаються це після зустрічі «' + encounter.title + '».';
  const item = clue.requiresItemId && !campaign.knownClueIds.includes(clue.id) && !hasItem(campaign, clue.requiresItemId) ? items.find((candidate) => candidate.id === clue.requiresItemId) : null;
  return item ? 'Герої дізнаються це, коли матимуть «' + item.name + '».' : null;
}

export function cluesHere(campaign: CampaignState): Clue[] {
  const here = campaign.currentAnchorId;
  return clues.filter((clue) => {
    /* The station keeper says this only when the train has stopped. */
    if (clue.id === 'radio-signal-not-dispatch' && here === STATION_ID && !crossingOpen(campaign)) return false;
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
      return { item, lockedBy: hasItem(campaign, item.id) ? null : guardOf(campaign, 'itemIds', item.id) ?? (locked ? sources[0] : null) };
    });
}

export const GATE_ENCOUNTER_ID = 'industrial-shadow';

/* The last creature stands between the heroes and the finale. */
export function gatePassed(campaign: CampaignState) {
  return encounterPassed(campaign, GATE_ENCOUNTER_ID) || Boolean(campaign.nodeProgress[FINALE_ID]);
}

/* The path along the river comes out behind the shadow. */
export function attacksFromBehind(campaign: CampaignState, encounterId: string) {
  return encounterId === GATE_ENCOUNTER_ID && campaign.guide?.previousAnchorId === 'schloss-riverside-door';
}

const keyIds = ['lighthouse-lens', 'church-medallion'];
const signalItemIds = ['signal-lantern', 'green-glass'];

/* The railway can be crossed. Saves made before the lock never had these routes closed. */
export function crossingOpen(campaign: CampaignState) {
  return !crossingRouteIds.every((routeId) => campaign.blockedRouteIds.includes(routeId));
}

/* Why an encounter cannot be skipped, as a sentence for the DM, or null when it is optional. */
export function mustPlayReason(campaign: CampaignState, encounter: Encounter): string | null {
  const missing = (ids: readonly string[] | undefined, wanted: readonly string[]) => Boolean(ids?.some((id) => wanted.includes(id) && !hasItem(campaign, id)));
  if (encounter.id === GATE_ENCOUNTER_ID) return gatePassed(campaign) ? null : 'Без неї до фіналу не пройти.';
  if (encounter.forced) {
    if (encounterPassed(campaign, encounter.id)) return null;
    const guards = encounter.guards;
    const left = guards?.clueIds?.some((id) => !campaign.knownClueIds.includes(id)) || guards?.itemIds?.some((id) => !hasItem(campaign, id)) || guards?.encounterIds?.some((id) => !encounterDone(campaign, id));
    return left ? 'Домовитися не вийде: лише бій або стелс. Далі герої не пройдуть.' : null;
  }
  if (!crossingOpen(campaign) && missing(encounter.lootItemIds, signalItemIds)) return 'Без неї герої не спинять поїзд на вокзалі.';
  if (missing(encounter.lootItemIds, keyIds)) return 'Після неї герої отримають ключ для фіналу.';
  return null;
}

export function mustPlay(campaign: CampaignState, encounter: Encounter) {
  return mustPlayReason(campaign, encounter) !== null;
}

export function heroLosableItems(campaign: CampaignState) {
  const kept = [...keyIds, ...signalItemIds, 'chain-link', 'krampus-bell', 'three-node-diagram'];
  return items.filter((item) => !kept.includes(item.id) && (campaign.itemStatuses[item.id] === 'collected' || campaign.itemStatuses[item.id] === 'equipped'));
}

const bandsByThreat: Record<CampaignState['threat'], RiskBand[]> = { 0: ['1-3'], 1: ['1-3', '4-6'], 2: ['4-6'], 3: ['4-6', '7-9'], 4: ['7-9', '10-12'] };

/* The encounter that guards a missing key comes first, then the ones that fit the threat level. */
export function encountersHere(campaign: CampaignState): Encounter[] {
  const score = (encounter: Encounter) => (mustPlay(campaign, encounter) ? 0 : bandsByThreat[campaign.threat].includes(encounter.risk) ? 1 : 2);
  return encounters
    .filter((encounter) => encounter.nodeIds.includes(campaign.currentAnchorId)
      && (encounter.phase === 'either' || encounter.phase === campaign.phase)
      && !encounterPassed(campaign, encounter.id)
      && !guardOf(campaign, 'encounterIds', encounter.id)
      /* The train has its own card at the station. */
      && encounter.id !== 'ghost-train')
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

export interface NextTarget { placeId: string; reason: string; radioLine: string; altIds?: readonly string[] }

export interface CrossingPart { id: 'lantern' | 'glass' | 'signal'; label: string; have: boolean; where: string }

/* What the heroes need to stop the ghost train. */
export function crossingParts(campaign: CampaignState): CrossingPart[] {
  return [
    { id: 'lantern', label: 'Ліхтар сигнальника', have: hasItem(campaign, 'signal-lantern'), where: 'його має мрець на Friedhof Höchst' },
    { id: 'glass', label: 'Зелене скло', have: hasItem(campaign, 'green-glass'), where: 'воно лежить у ставку в Stadtpark' },
    { id: 'signal', label: 'Сигнал: два коротких, один довгий', have: campaign.knownClueIds.includes('signal-pattern'), where: 'він намальований у книжці в Leibnizschule' },
  ];
}

/* North of the railway the order of places is free; this is only advice. */
function northTarget(campaign: CampaignState): NextTarget {
  const here = campaign.currentAnchorId;
  const known = (clueId: string) => campaign.knownClueIds.includes(clueId);
  const visited = (nodeId: string) => Boolean(campaign.nodeProgress[nodeId]);
  const lantern = hasItem(campaign, 'signal-lantern');
  const stops: (NextTarget & { done: boolean })[] = [
    { placeId: 'police-station', done: visited('police-station') || known('signalman-missing'), reason: 'Туди кличе голос із радіо. Там рація, мапа й журнал викликів.', radioLine: 'Прямуйте до 17-го відділку. Там світло, мапа й рація. Не йдіть до річки.' },
    { placeId: 'leibnizschule', done: known('signal-pattern'), reason: 'У бібліотеці є сигнал, якого слухається поїзд, і перша згадка про Крампуса.', radioLine: 'У Leibnizschule є бібліотека. Знайдіть старі залізничні сигнали. І спитайте книжки, що означає цей дзвін.' },
    { placeId: 'stadtpark', done: hasItem(campaign, 'green-glass'), reason: 'У ставку лежить зелене скло від ліхтаря сигнальника.', radioLine: 'У парку щось блимає зеленим на дні ставка. Це скло від сигнального ліхтаря. Воно вам потрібне.' },
    { placeId: 'helene-lange-schule', done: known('signalman-name') || lantern, reason: 'Там є ім’я сигнальника. Без нього мрець на цвинтарі довше не віддаватиме ліхтар.', radioLine: 'У другій школі, біля парку, діти робили проєкт про старий вокзал. Там має бути ім’я сигнальника.' },
    { placeId: 'friedhof-hoechst', done: lantern, reason: 'Ліхтар сигнальника досі в нього самого.', radioLine: 'Сигнальник давно лежить на Friedhof Höchst. Якщо ліхтар десь є, то там.' },
  ];
  const open = stops.filter((stop) => !stop.done);
  const next = open.find((stop) => stop.placeId !== here);
  if (next) return next;
  if (open.length) return { ...open[0], reason: 'Тут іще є справа. ' + open[0].reason };
  return { placeId: STATION_ID, reason: 'Ліхтар, скло й сигнал у героїв. Час спинити поїзд.', radioLine: 'У вас є все. Ідіть на вокзал і подайте зелене світло: два коротких, один довгий.' };
}

const churchIds = ['justinuskirche', 'caretaker-house', 'crypts'];
const castleIds = ['schloss-upper', 'schloss-dungeons', 'schloss-riverside-door'];

/* South of the railway: the fork, the chosen path, then the gate. */
function southTarget(campaign: CampaignState): NextTarget {
  const here = campaign.currentAnchorId;
  const visited = (nodeId: string) => Boolean(campaign.nodeProgress[nodeId]) || here === nodeId;
  const tone = hasItem(campaign, 'church-medallion');
  const direction = hasItem(campaign, 'lighthouse-lens');
  const toEdge: NextTarget = { placeId: here === EDGE_ID ? FINALE_ID : EDGE_ID, reason: 'Ключ у героїв є. Можна йти до фіналу.', radioLine: 'У вас є все потрібне. Ідіть до промислової зони. Я чекатиму на каналі.' };
  if (!tone && churchIds.includes(here)) {
    return visited('caretaker-house')
      ? { placeId: 'crypts', reason: 'У крипті лежить медальйон, ключ «Тон» для фіналу.', radioLine: 'Медальйон під церквою. Не говоріть зі служками, вони не слухають.' }
      : { placeId: 'caretaker-house', reason: 'Доглядач каже, що чекає внизу, і дає свічку, якої служкам не погасити.', radioLine: 'Поруч із церквою живе доглядач. Він знає, як дістатися до медальйона.' };
  }
  if (!direction && castleIds.includes(here)) return { placeId: 'schloss-upper', reason: 'У маяку є лінза, ключ «Напрямок» для фіналу.', radioLine: 'Лінза маяка вгорі, над сходами. Вона знає, куди дивитися.' };
  if (direction && castleIds.includes(here)) {
    if (!visited('schloss-dungeons')) return { placeId: 'schloss-dungeons', altIds: [EDGE_ID], reason: 'У підземеллі є порядок запуску й потайний вихід до річки. Звідти герої вийдуть тіні за спину.', radioLine: 'Під замком є хід до річки. Він виведе вас до брами непомітно.' };
    if (here === 'schloss-dungeons') return { placeId: 'schloss-riverside-door', reason: 'За малими дверима Митник пускає перепочити, а стежка вздовж річки веде тіні за спину.', radioLine: 'Ідіть до малих дверей. Заплатіть, що просять, і тримайтеся стіни.' };
  }
  if (!tone && !direction) {
    const fork: NextTarget = { placeId: 'justinuskirche', altIds: ['schloss-upper'], reason: 'Обирають гравці. Церква дає медальйон і дзвін доглядача, який допоможе втримати пульт. Замок дає лінзу й стежку, що веде тіні за спину. Можна пройти й обидва шляхи.', radioLine: 'Зі старого міста є дві дороги. Під церквою медальйон, у замку лінза. Мені допоможе будь-що з цього. Обирайте самі.' };
    return southAnchorIds.has(here) ? fork : { ...fork, placeId: FORK_ID, altIds: [], reason: 'Галерея відкрита. За нею старе місто й розвилка: церква або замок.', radioLine: 'Галерея вільна. Переходьте, поки поїзд не передумав.' };
  }
  if (tone && direction) return { ...toEdge, reason: 'Обидва ключі в героїв. Час для фіналу.' };
  const other = tone ? 'schloss-upper' : 'justinuskirche';
  const otherName = tone ? 'замку' : 'церкви';
  /* The river path leads on to the gate, so the heroes are not sent back from it. */
  if (campaign.mode === 'solo' && here !== EDGE_ID && here !== 'schloss-riverside-door') return { placeId: other, altIds: [EDGE_ID], reason: 'Один ключ є, і вже можна йти до фіналу. Для одного героя радимо пройти ще й шлях ' + otherName + ': другий ключ дає перевагу.', radioLine: 'У вас є одна частина. Друга зробить шлях безпечнішим. Але вирішуйте самі.' };
  return { ...toEdge, altIds: [other], reason: 'Один ключ є, і цього досить для фіналу. Шлях ' + otherName + ' теж відкритий: він дає другий ключ, але додає близько 30 хвилин гри.' };
}

/* The next useful place, worked out from what the heroes already have. */
export function nextTarget(campaign: CampaignState): NextTarget {
  return crossingOpen(campaign) ? southTarget(campaign) : northTarget(campaign);
}

const towardNames: Record<string, string> = {
  'police-station': 'до відділку', leibnizschule: 'до Leibnizschule', 'helene-lange-schule': 'до другої школи', 'caretaker-house': 'до доглядача', stadtpark: 'до парку', 'friedhof-hoechst': 'на цвинтар', 'hoechst-bahnhof': 'на вокзал',
  'altstadt-gateway': 'до старого міста', justinuskirche: 'до церкви', crypts: 'до крипт', 'schloss-dungeons': 'до підземель', 'schloss-riverside-door': 'до річки',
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
  const way = plan.watches === 0 ? 'Дорога ' + toward(target.placeId) + ' не забирає часу.' : 'Дорога ' + toward(target.placeId) + ' забере ' + (plan.watches === 1 ? 'одну варту' : watchCount(plan.watches)) + '.';
  if (campaign.guide?.crossed) return way + (campaign.watchIndex === 5 ? ' Ніч уже найглибша: кожна нова варта додає 1 до загрози.' : ' Ранок не настане, доки герої не впораються.');
  if (southAnchorIds.has(target.placeId) && !southAnchorIds.has(campaign.currentAnchorId)) return way + ' За коліями одразу настане ніч, хоч би котра була година.';
  const night = watches[campaign.watchIndex].phase === 'night';
  return way + ' До ' + (night ? 'ранку' : 'ночі') + ' лишилося: ' + watchCount(watchesLeft(campaign)) + '.';
}

/* Things that make the finale easier. None of them is required. */
export function finaleBonuses(campaign: CampaignState): string[] {
  return [
    !hasItem(campaign, 'chain-link') && 'ланка ланцюга в підземеллі замку',
    !campaign.knownClueIds.includes('bell-not-church-bell') && 'розмова з доглядачем біля церкви',
  ].filter((line): line is string => Boolean(line));
}

export interface Destination { onTheWay: boolean; alternative: boolean; watches: number;  route: AdventureRoute; placeId: string; name: string; lure: string; recommended: boolean; hidden: boolean; visited: boolean }

export function destinations(campaign: CampaignState): Destination[] {
  const here = campaign.currentAnchorId;
  const next = nextTarget(campaign);
  const target = next.placeId;
  const recommendedId = travelPlan(campaign, target)?.first;
  const alternatives = (next.altIds ?? []).map((id) => travelPlan(campaign, id)?.first).filter((id) => id !== recommendedId);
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
        alternative: alternatives.includes(placeId),
        hidden: isSecret(campaign, route),
        visited: Boolean(campaign.nodeProgress[placeId]),
      };
    })
    .sort((left, right) => Number(right.recommended) - Number(left.recommended) || Number(right.alternative) - Number(left.alternative) || Number(left.hidden) - Number(right.hidden) || weight(left.placeId) - weight(right.placeId));
}

export function introDone(campaign: CampaignState) {
  return campaign.guide?.introDone ?? (Object.keys(campaign.nodeProgress).length > 0 || campaign.log.some((entry) => entry.category === 'travel'));
}

export const stageLabels = ['Вступ', 'База', 'Північ', 'Вокзал', 'Церква або замок', 'Фінал'] as const;

export function stageIndex(campaign: CampaignState) {
  if (!introDone(campaign)) return 0;
  if (campaign.currentAnchorId === FINALE_ID || campaign.currentAnchorId === EDGE_ID) return 5;
  if (crossingOpen(campaign) && southAnchorIds.has(campaign.currentAnchorId)) return 4;
  if (!campaign.log.some((entry) => entry.category === 'travel')) return 1;
  return campaign.currentAnchorId === STATION_ID || nextTarget(campaign).placeId === STATION_ID ? 3 : 2;
}

/* The station scene gives the second level; this covers older saves and heroes who join later. */
export function shouldLevelUp(campaign: CampaignState) {
  if (!crossingOpen(campaign)) return false;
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
  const hasKey = hasTone || hasDirection;
  const exposed = attitude === 'exposed' || inferenceReady(campaign, 'radio-is-krampus');
  const krampusHelps = hasLink || (exposed && inferenceReady(campaign, 'krampus-trapped'));
  const guardianLetsPass = hasDiagram || knowsOrder;
  let leading: FinaleChoice = 'shutdown';
  let leadingReason = 'Герої не певні щодо голосу, тож найпростіше вимкнути силу.';
  if (hasKey && attitude === 'trust') {
    leading = 'krampus-plan';
    leadingReason = knowsOrder
      ? 'Герої довіряють голосу, але знають про правильний порядок. Нагадай їм про цей запис.'
      : 'Герої довіряли голосу й принесли йому ключ.';
  } else if (hasKey && attitude !== 'doubt' && (krampusHelps || exposed)) {
    leading = 'together';
    leadingReason = 'Герої мають ключ і розуміють, хто говорив по рації. Вони можуть домовитися.';
  } else if (!hasKey) {
    leadingReason = 'Герої прийшли без ключа, тож найпростіше вимкнути силу.';
  }
  return { hasTone, hasDirection, hasDiagram, hasLink, knowsOrder, exposed, guardianLetsPass, krampusHelps, leading, leadingReason };
}

/* One roll difficulty for the whole finale; finds and friends make it easier, their lack does not make it harder. */
export const FINALE_DC = 14;

export type RoundHelp = { kind: 'success' | 'advantage'; text: string } | null;

/* What makes a round easier by itself: the first key wins its round, everything else gives advantage. */
export function finaleRoundHelp(campaign: CampaignState, round: number): RoundHelp {
  const tone = hasItem(campaign, 'church-medallion');
  const direction = hasItem(campaign, 'lighthouse-lens');
  if (round === 0 && tone) return { kind: 'success', text: finaleHelp.tone };
  if (round === 1 && direction) return tone ? { kind: 'advantage', text: finaleHelp.directionSecond } : { kind: 'success', text: finaleHelp.direction };
  if (round === 2 && campaign.knownClueIds.includes('bell-not-church-bell')) return { kind: 'advantage', text: finaleHelp.bell };
  return null;
}

export interface FinaleAid { id: string; title: string; text: string }

/* Everything the heroes found or befriended that can be spent at the console, once each. */
export function finaleAids(campaign: CampaignState): FinaleAid[] {
  const known = (clueId: string) => campaign.knownClueIds.includes(clueId);
  const ready = finaleReadiness(campaign);
  const notebook = hasItem(campaign, 'pocket-notebook') && campaign.itemStatuses['pocket-notebook'] !== 'used';
  const list: (FinaleAid | false)[] = [
    ready.hasLink && { id: 'link', title: 'Ланка ланцюга', text: 'Крампус хапає ланку й утримує механізм міцніше.' },
    known('radio-signal-not-dispatch') && { id: 'station', title: 'Сторож станції', text: 'Крізь шум чути оголошення: «Маршрут вільний».' },
    known('crypt-mechanism-old') && { id: 'crypt', title: 'Написи з крипти', text: 'На пульті той самий знак, що й на камені внизу.' },
    encounterDone(campaign, 'lighthouse-poltergeist') && { id: 'lighthouse', title: 'Полтергейст із маяка', text: 'Промінь із замку перетинає місто й лягає просто на розлом.' },
    encounterDone(campaign, 'nidda-nixie') && { id: 'nixie', title: 'Ніксе', text: 'Вода в калюжах завмирає й показує, куди світить промінь.' },
    encounterDone(campaign, 'main-toll-keeper') && { id: 'toll', title: 'Митник', text: '«Ці мито сплатили», — чути з туману, і він розступається.' },
    encounterDone(campaign, 'wandering-dead') && { id: 'dead', title: 'Мандрівний мрець', text: 'Він стає поруч і підпирає пульт плечем.' },
    notebook && { id: 'notebook', title: 'Блокнот', text: 'У нотатках є саме той символ, що зараз блимає.' },
  ];
  return list.filter((aid): aid is FinaleAid => Boolean(aid));
}
