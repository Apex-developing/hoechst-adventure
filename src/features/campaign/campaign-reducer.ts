import { clues, nodes, routes } from '../../content/adventure';
import { encounters } from '../../content/adventure/encounters';
import { items } from '../../content/adventure/items';
import { npcs } from '../../content/adventure/npcs';
import type { Phase } from '../../data/content-types';
import {
  createCampaign,
  createId,
  encounterStatusLabels,
  itemStatusLabels,
  npcStatusLabels,
  safeRestAnchorIds,
  watches,
  type CampaignAction,
  type CampaignState,
  type WatchIndex,
} from './campaign-state';

function routeLabel(routeId: string) {
  return '«' + (routes.find((route) => route.id === routeId)?.label ?? routeId) + '»';
}

function appendLog(state: CampaignState, text: string, category: CampaignState['log'][number]['category'], anchorId = state.currentAnchorId): CampaignState {
  return {
    ...state,
    log: [...state.log, {
      id: createId(),
      createdAt: new Date().toISOString(),
      watchIndex: state.watchIndex,
      phase: state.phase,
      anchorId,
      category,
      text,
    }],
  };
}

function watchWord(count: number) {
  return count === 1 ? 'варту' : count < 5 ? 'варти' : 'варт';
}

function advanceTime(state: CampaignState, count: number): CampaignState {
  if (count === 0) return state;
  let watchIndex = state.watchIndex;
  let cycle = state.cycle;
  for (let step = 0; step < Math.abs(count); step += 1) {
    if (count >= 0) {
      if (watchIndex === 5) {
        watchIndex = 0;
        cycle += 1;
      } else {
        watchIndex = (watchIndex + 1) as WatchIndex;
      }
    } else {
      if (watchIndex === 0) {
        watchIndex = 5;
        cycle = Math.max(0, cycle - 1);
      } else {
        watchIndex = (watchIndex - 1) as WatchIndex;
      }
    }
  }
  const phase = watches[watchIndex].phase;
  const next = { ...state, watchIndex, cycle, phase, phaseOverride: null };
  return appendLog(
    next,
    count >= 0
      ? 'Час просунувся на ' + count + ' ' + watchWord(count) + '.'
      : 'Час відкотили на ' + Math.abs(count) + ' ' + watchWord(Math.abs(count)) + ' назад.',
    'time',
  );
}

/* In the guided mode the night itself is a danger: nightfall raises the threat, dawn lowers it. */
function shiftThreatWithNight(before: CampaignState, after: CampaignState): CampaignState {
  const wasNight = watches[before.watchIndex].phase === 'night';
  const isNight = watches[after.watchIndex].phase === 'night';
  if (wasNight === isNight) return after;
  const threat = Math.max(0, Math.min(4, after.threat + (isNight ? 1 : -1))) as CampaignState['threat'];
  return threat === after.threat ? after : { ...after, threat };
}

function loseHp(state: CampaignState, characterIds: readonly string[], amount: number): CampaignState {
  return { ...state, characters: state.characters.map((character) => (characterIds.includes(character.id) ? { ...character, hp: Math.max(0, character.hp - amount) } : character)) };
}

/* Armour counts only while it is worn on the body. */
function wornArmor(equipment: CampaignState['characters'][number]['equipment']) {
  return (equipment ?? []).reduce((bonus, placement) => bonus + (placement.slot === 'body' ? items.find((item) => item.id === placement.itemId)?.armorBonus ?? 0 : 0), 0);
}

function addKnownClue(state: CampaignState, clueId: string) {
  if (state.knownClueIds.includes(clueId)) return state;
  return { ...state, knownClueIds: [...state.knownClueIds, clueId] };
}

function validEquipment(equipment: NonNullable<CampaignState['characters'][number]['equipment']>, characterId: string, state: CampaignState) {
  const capacity: Record<string, number> = { hand: 2, head: 1, body: 1, backpack: 4, pendant: 1 };
  const itemIds = new Set<string>();
  const occupied = new Map<string, Set<number>>();
  const heldByOthers = new Set(state.characters.filter((character) => character.id !== characterId).flatMap((character) => character.equipment ?? []).map((placement) => placement.itemId));
  for (const placement of equipment) {
    const item = items.find((candidate) => candidate.id === placement.itemId);
    if (!item || itemIds.has(item.id) || heldByOthers.has(item.id)) return false;
    if (placement.slot !== 'backpack' && placement.slot !== item.slot) return false;
    if (!Number.isInteger(placement.position) || placement.position < 0) return false;
    if (state.itemStatuses[item.id] !== 'collected' && state.itemStatuses[item.id] !== 'equipped') return false;
    const cost = item.slotCostBySlot?.[placement.slot] ?? item.slotCost;
    if (placement.position + cost > capacity[placement.slot]) return false;
    const cells = occupied.get(placement.slot) ?? new Set<number>();
    for (let position = placement.position; position < placement.position + cost; position += 1) {
      if (cells.has(position)) return false;
      cells.add(position);
    }
    occupied.set(placement.slot, cells);
    itemIds.add(item.id);
  }
  return true;
}

export function campaignReducer(state: CampaignState, action: CampaignAction): CampaignState {
  if (action.type === 'hydrate') return action.state;
  let next = state;

  switch (action.type) {
    case 'rename': {
      const title = action.title.trim();
      next = title ? { ...state, title } : state;
      break;
    }
    case 'advance-watch':
      next = advanceTime(state, action.count ?? 1);
      break;
    case 'move-watch':
      next = advanceTime(state, action.direction);
      break;
    case 'set-watch': {
      const index = action.index;
      next = { ...state, watchIndex: index, phase: watches[index].phase, phaseOverride: null };
      next = appendLog(next, 'ДМ встановив час: ' + watches[index].label + '.', 'time');
      break;
    }
    case 'set-phase': {
      next = { ...state, phase: action.phase, phaseOverride: action.phase };
      next = appendLog(next, 'ДМ вручну перемкнув опис на ' + (action.phase === 'day' ? 'день.' : 'ніч.'), 'time');
      break;
    }
    case 'short-rest': {
      if (!safeRestAnchorIds.has(state.currentAnchorId)) return state;
      next = advanceTime(state, 1);
      next = appendLog(next, 'Короткий перепочинок завершено; ДМ окремо застосовує відновлення HP.', 'campaign');
      break;
    }
    case 'long-rest': {
      if (!safeRestAnchorIds.has(state.currentAnchorId)) return state;
      next = advanceTime(state, 3);
      next = {
        ...next,
        characters: next.characters.map((character) => ({ ...character, hp: character.maxHp })),
      };
      next = appendLog(next, 'Повний відпочинок завершено; персонажі відновили всі HP.', 'campaign');
      break;
    }
    case 'set-threat': {
      const threat = Math.max(0, Math.min(4, Math.round(action.threat))) as CampaignState['threat'];
      next = { ...state, threat };
      next = appendLog(next, 'Рівень нічної загрози: ' + threat + '.', 'campaign');
      break;
    }
    case 'travel-route': {
      const route = routes.find((candidate) => candidate.id === action.routeId);
      const destinationId = action.toAnchorId ?? (route?.from === state.currentAnchorId ? route.to : route?.from);
      if (
        !route
        || !destinationId
        || !([route.from, route.to] as string[]).includes(state.currentAnchorId)
        || !([route.from, route.to] as string[]).includes(destinationId)
        || destinationId === state.currentAnchorId
        || state.blockedRouteIds.includes(route.id)
        || (route.access === 'hidden' && !state.revealedRouteIds.includes(route.id))
      ) return state;
      next = { ...state, currentAnchorId: destinationId };
      next = advanceTime(next, route.defaultWatchCost + (action.chargeExtraWatch ? 1 : 0));
      next = appendLog(next, 'Перехід маршрутом «' + route.label + '».' + (route.defaultWatchCost ? ' Подія в дорозі входить у варту.' : ' Це поруч: час не минає.'), 'travel', destinationId);
      break;
    }
    case 'set-route-blocked': {
      if (!routes.some((route) => route.id === action.routeId)) return state;
      const blockedRouteIds = action.blocked
        ? [...new Set([...state.blockedRouteIds, action.routeId])]
        : state.blockedRouteIds.filter((routeId) => routeId !== action.routeId);
      next = { ...state, blockedRouteIds };
      next = appendLog(next, action.blocked ? 'Маршрут тимчасово закрито: ' + routeLabel(action.routeId) + '.' : 'Маршрут знову відкрито: ' + routeLabel(action.routeId) + '.', 'travel');
      break;
    }
    case 'reveal-route': {
      if (!routes.some((route) => route.id === action.routeId) || state.revealedRouteIds.includes(action.routeId)) return state;
      next = { ...state, revealedRouteIds: [...state.revealedRouteIds, action.routeId] };
      next = appendLog(next, 'Відкрито новий маршрут: ' + routeLabel(action.routeId) + '.', 'travel');
      break;
    }
    case 'examine-node': {
      const node = nodes.find((candidate) => candidate.id === action.nodeId);
      if (!node || state.currentAnchorId !== node.id) return state;
      const phase: Phase = state.phase;
      const oldProgress = state.nodeProgress[node.id] ?? { dayVisited: false, nightVisited: false, completed: false };
      next = {
        ...state,
        nodeProgress: {
          ...state.nodeProgress,
          [node.id]: { ...oldProgress, dayVisited: oldProgress.dayVisited || phase === 'day', nightVisited: oldProgress.nightVisited || phase === 'night' },
        },
      };
      for (const clueId of node.guaranteedClueIds) {
        const clue = clues.find((candidate) => candidate.id === clueId);
        if (clue && clue.delivery === 'automatic' && (clue.phase === 'either' || clue.phase === phase)) {
          next = addKnownClue(next, clueId);
        }
      }
      next = appendLog(next, 'Оглянули локацію «' + node.title + '» (' + (phase === 'day' ? 'день' : 'ніч') + '). Автоматичні докази додані до журналу.', 'campaign', node.id);
      next = advanceTime(next, 1);
      break;
    }
    case 'complete-node': {
      const current = state.nodeProgress[action.nodeId] ?? { dayVisited: false, nightVisited: false, completed: false };
      next = {
        ...state,
        nodeProgress: { ...state.nodeProgress, [action.nodeId]: { ...current, completed: action.completed ?? true } },
      };
      next = appendLog(next, 'Статус місця змінено: ' + (nodes.find((node) => node.id === action.nodeId)?.title ?? action.nodeId) + '.', 'campaign', action.nodeId);
      break;
    }
    case 'reveal-clue': {
      const clue = clues.find((candidate) => candidate.id === action.clueId);
      if (!clue || state.knownClueIds.includes(clue.id)) return state;
      next = addKnownClue(state, clue.id);
      next = appendLog(next, 'Відкрито доказ: ' + clue.title + '.', 'clue');
      break;
    }
    case 'set-encounter-status':
      next = { ...state, encounterStatuses: { ...state.encounterStatuses, [action.encounterId]: action.status } };
      next = appendLog(next, (encounters.find((encounter) => encounter.id === action.encounterId)?.title ?? 'Зустріч') + ': ' + encounterStatusLabels[action.status] + '.', 'encounter');
      break;
    case 'set-npc-status':
      next = { ...state, npcStatuses: { ...state.npcStatuses, [action.npcId]: action.status } };
      next = appendLog(next, (npcs.find((npc) => npc.id === action.npcId)?.name ?? 'Персонаж') + ': ' + npcStatusLabels[action.status] + '.', 'npc');
      break;
    case 'set-item-status': {
      if (!items.some((item) => item.id === action.itemId) || action.status === 'equipped' || action.status === 'used') return state;
      const characters = state.characters.map((character) => {
        const equipment = (character.equipment ?? []).filter((placement) => placement.itemId !== action.itemId);
        return equipment.length === (character.equipment ?? []).length ? character : { ...character, equipment, itemIds: equipment.map((placement) => placement.itemId), armorClass: character.armorClass - wornArmor(character.equipment) + wornArmor(equipment) };
      });
      next = { ...state, characters, itemStatuses: { ...state.itemStatuses, [action.itemId]: action.status } };
      next = appendLog(next, (items.find((item) => item.id === action.itemId)?.name ?? 'Предмет') + ': ' + itemStatusLabels[action.status] + '.', 'item');
      break;
    }
    case 'consume-item': {
      const item = items.find((candidate) => candidate.id === action.itemId);
      const status = state.itemStatuses[action.itemId];
      if (!item || item.uses === undefined || (status !== 'collected' && status !== 'equipped')) return state;
      const itemUsesRemaining = state.itemUsesRemaining ?? {};
      const remaining = itemUsesRemaining[action.itemId] ?? item.uses;
      if (remaining <= 0) return state;
      const nextRemaining = remaining - 1;
      next = {
        ...state,
        itemUsesRemaining: { ...itemUsesRemaining, [action.itemId]: nextRemaining },
        itemStatuses: nextRemaining === 0
          ? { ...state.itemStatuses, [action.itemId]: 'used' }
          : state.itemStatuses,
      };
      if (nextRemaining === 0) {
        next = { ...next, characters: next.characters.map((character) => {
          const equipment = (character.equipment ?? []).filter((placement) => placement.itemId !== action.itemId);
          return equipment.length === (character.equipment ?? []).length ? character : { ...character, equipment, itemIds: equipment.map((placement) => placement.itemId) };
        }) };
      }
      next = appendLog(next, 'Використано предмет «' + item.name + '». Залишилося: ' + nextRemaining + '.', 'item');
      break;
    }
    case 'upsert-character': {
      const characterIndex = state.characters.findIndex((character) => character.id === action.character.id);
      if (!validEquipment(action.character.equipment ?? [], action.character.id, state)) return state;
      const characters = [...state.characters];
      const normalizedCharacter = {
        ...action.character,
        equipment: action.character.equipment ?? [],
        itemIds: (action.character.equipment ?? []).map((placement) => placement.itemId),
      };
      if (characterIndex === -1) characters.push(normalizedCharacter);
      else characters[characterIndex] = normalizedCharacter;
      const previouslyEquipped = new Set((state.characters[characterIndex]?.equipment ?? []).map((placement) => placement.itemId));
      const nowEquipped = new Set(characters.flatMap((character) => character.equipment ?? []).map((placement) => placement.itemId));
      const itemStatuses = { ...state.itemStatuses };
      for (const itemId of nowEquipped) itemStatuses[itemId] = 'equipped';
      for (const itemId of previouslyEquipped) {
        if (!nowEquipped.has(itemId) && itemStatuses[itemId] === 'equipped') itemStatuses[itemId] = 'collected';
      }
      next = { ...state, characters, itemStatuses };
      next = appendLog(next, 'Дані персонажа збережено.', 'campaign');
      break;
    }
    case 'remove-character': {
      const removed = state.characters.find((character) => character.id === action.characterId);
      const characters = state.characters.filter((character) => character.id !== action.characterId);
      const stillEquipped = new Set(characters.flatMap((character) => character.equipment ?? []).map((placement) => placement.itemId));
      const itemStatuses = { ...state.itemStatuses };
      for (const placement of removed?.equipment ?? []) {
        if (!stillEquipped.has(placement.itemId)) itemStatuses[placement.itemId] = 'left-at-base';
      }
      next = { ...state, characters, itemStatuses };
      next = appendLog(next, 'Персонажа вилучено з кампанії.', 'campaign');
      break;
    }
    case 'add-gm-note': {
      const note = action.note.trim();
      if (!note) return state;
      next = { ...state, gmNotes: [...state.gmNotes, note] };
      next = appendLog(next, 'ДМ додав нотатку.', 'note');
      break;
    }
    case 'remove-gm-note':
      next = { ...state, gmNotes: state.gmNotes.filter((_, index) => index !== action.index) };
      break;
    case 'add-log-entry':
      next = appendLog(state, action.entry.text, action.entry.category, state.currentAnchorId);
      break;
    case 'hide-clue': {
      const clue = clues.find((candidate) => candidate.id === action.clueId);
      if (!clue || !state.knownClueIds.includes(clue.id)) return state;
      next = { ...state, knownClueIds: state.knownClueIds.filter((clueId) => clueId !== clue.id) };
      next = appendLog(next, 'Доказ прибрано з відомих: ' + clue.title + '.', 'clue');
      break;
    }
    case 'reset-node': {
      const node = nodes.find((candidate) => candidate.id === action.nodeId);
      if (!node || !state.nodeProgress[node.id]) return state;
      const nodeProgress = { ...state.nodeProgress };
      delete nodeProgress[node.id];
      let knownClueIds = state.knownClueIds;
      if (action.removeClues) {
        /* Keep a clue if another visited node also delivers it. */
        const visitedElsewhere = new Set(Object.entries(nodeProgress)
          .filter(([, progress]) => progress.dayVisited || progress.nightVisited)
          .map(([nodeId]) => nodeId));
        knownClueIds = knownClueIds.filter((clueId) => {
          if (!node.guaranteedClueIds.includes(clueId)) return true;
          const clue = clues.find((candidate) => candidate.id === clueId);
          return Boolean(clue?.nodeIds.some((nodeId) => nodeId !== node.id && visitedElsewhere.has(nodeId)));
        });
      }
      next = { ...state, nodeProgress, knownClueIds };
      next = appendLog(next, 'Скинуто відвідування місця «' + node.title + '»' + (action.removeClues ? ' разом із його доказами.' : '.'), 'campaign', node.id);
      break;
    }
    case 'restore-item-use': {
      const item = items.find((candidate) => candidate.id === action.itemId);
      if (!item || item.uses === undefined) return state;
      const itemUsesRemaining = state.itemUsesRemaining ?? {};
      const remaining = itemUsesRemaining[item.id] ?? item.uses;
      if (remaining >= item.uses) return state;
      next = {
        ...state,
        itemUsesRemaining: { ...itemUsesRemaining, [item.id]: remaining + 1 },
        itemStatuses: state.itemStatuses[item.id] === 'used' ? { ...state.itemStatuses, [item.id]: 'collected' } : state.itemStatuses,
      };
      next = appendLog(next, 'Повернуто використання предмета «' + item.name + '». Залишилося: ' + (remaining + 1) + '.', 'item');
      break;
    }
    case 'hide-route': {
      const route = routes.find((candidate) => candidate.id === action.routeId);
      if (!route || route.access !== 'hidden' || !state.revealedRouteIds.includes(route.id)) return state;
      next = { ...state, revealedRouteIds: state.revealedRouteIds.filter((routeId) => routeId !== route.id) };
      next = appendLog(next, 'Маршрут знову прихований: ' + route.label + '.', 'travel');
      break;
    }
    case 'remove-log-entry': {
      if (!state.log.some((entry) => entry.id === action.entryId)) return state;
      next = { ...state, log: state.log.filter((entry) => entry.id !== action.entryId) };
      break;
    }
    case 'guide-update':
      next = appendLog({ ...state, guide: { ...state.guide, ...action.patch } }, action.label, 'campaign');
      break;
    case 'guide-travel': {
      /* In the guided mode looking around is included in the move. */
      const node = nodes.find((candidate) => candidate.id === state.currentAnchorId);
      const progress = node ? state.nodeProgress[node.id] ?? { dayVisited: false, nightVisited: false, completed: false } : null;
      const prepared: CampaignState = {
        ...state,
        revealedRouteIds: [...new Set([...state.revealedRouteIds, action.routeId])],
        nodeProgress: node && progress
          ? { ...state.nodeProgress, [node.id]: { ...progress, dayVisited: progress.dayVisited || state.phase === 'day', nightVisited: progress.nightVisited || state.phase === 'night' } }
          : state.nodeProgress,
      };
      next = campaignReducer(prepared, { type: 'travel-route', routeId: action.routeId, toAnchorId: action.toAnchorId });
      if (next === prepared) return state;
      next = shiftThreatWithNight(state, next);
      const met = nodes.find((candidate) => candidate.id === action.toAnchorId)?.npcIds.filter((npcId) => (next.npcStatuses[npcId] ?? 'unmet') === 'unmet') ?? [];
      if (met.length) next = { ...next, npcStatuses: { ...next.npcStatuses, ...Object.fromEntries(met.map((npcId) => [npcId, 'active' as const])) } };
      break;
    }
    case 'guide-wait': {
      if (state.phase === action.until) return state;
      const target = action.until === 'night' ? 3 : 0;
      const steps = (target - state.watchIndex + 6) % 6;
      next = steps === 0 ? { ...state, phase: action.until, phaseOverride: null } : advanceTime(state, steps);
      next = shiftThreatWithNight(state, next);
      if (safeRestAnchorIds.has(state.currentAnchorId) && state.threat < 4) {
        next = { ...next, characters: next.characters.map((character) => ({ ...character, hp: character.maxHp })) };
        next = appendLog(next, (action.until === 'night' ? 'Герої перепочили до ночі' : 'Герої переночували') + ' в безпечному місці й відновили всі HP.', 'campaign');
      } else {
        next = appendLog(next, action.until === 'night' ? 'Герої дочекалися ночі.' : 'Герої дочекалися ранку.', 'campaign');
      }
      break;
    }
    case 'guide-start-encounter': {
      const encounter = encounters.find((candidate) => candidate.id === action.encounterId);
      if (!encounter) return state;
      next = {
        ...state,
        encounterStatuses: { ...state.encounterStatuses, [encounter.id]: 'in-play' },
        guide: { ...state.guide, activeEncounterId: encounter.id },
      };
      next = appendLog(next, 'Почалася зустріч: ' + encounter.title + '.', 'encounter');
      break;
    }
    case 'guide-encounter-success': {
      const encounter = encounters.find((candidate) => candidate.id === action.encounterId);
      if (!encounter) return state;
      const current = state.guide?.encounterSuccesses?.[encounter.id] ?? 0;
      const count = Math.max(0, Math.min(action.required, current + action.delta));
      if (count === current) return state;
      next = { ...state, guide: { ...state.guide, encounterSuccesses: { ...state.guide?.encounterSuccesses, [encounter.id]: count } } };
      next = appendLog(next, encounter.title + ': успіхів ' + count + ' із ' + action.required + '.', 'encounter');
      break;
    }
    case 'guide-finish-encounter': {
      const encounter = encounters.find((candidate) => candidate.id === action.encounterId);
      if (!encounter) return state;
      next = {
        ...state,
        encounterStatuses: { ...state.encounterStatuses, [encounter.id]: action.status },
        guide: { ...state.guide, activeEncounterId: null },
      };
      next = appendLog(next, encounter.title + (action.status === 'completed' ? ': зустріч розв’язано.' : ': герої відступили.'), 'encounter');
      break;
    }
    case 'guide-shortcut': {
      const itemStatuses = { ...state.itemStatuses };
      for (const itemId of ['church-medallion', 'lighthouse-lens']) {
        if (!itemStatuses[itemId] || itemStatuses[itemId] === 'available') itemStatuses[itemId] = 'collected';
      }
      const timed = state.phase === 'night' && !state.phaseOverride ? state : { ...state, watchIndex: 5 as WatchIndex, phase: 'night' as Phase, phaseOverride: null };
      /* Time is short, so the fight at the gate is skipped as well. */
      next = { ...timed, itemStatuses, encounterStatuses: { ...state.encounterStatuses, 'industrial-shadow': 'removed' }, currentAnchorId: 'industrial-edge', guide: { ...state.guide, activeEncounterId: null } };
      next = appendLog(next, 'Шлях скорочено: герої біля промзони з обома ключами.', 'travel');
      break;
    }
    case 'guide-break-through': {
      const hurt = loseHp(state, state.characters.map((character) => character.id), 2);
      const travelled = campaignReducer({ ...hurt, encounterStatuses: { ...hurt.encounterStatuses, [action.encounterId]: 'withdrew' }, guide: { ...hurt.guide, activeEncounterId: null } }, { type: 'guide-travel', routeId: action.routeId, toAnchorId: action.toAnchorId });
      next = appendLog(travelled, 'Герої прорвалися силою: кожен втратив 2 HP.', 'encounter');
      break;
    }
    case 'guide-threat-event': {
      next = { ...loseHp(state, action.hurtIds, 2), threat: 2 };
      const names = state.characters.filter((character) => action.hurtIds.includes(character.id)).map((character) => character.name);
      next = appendLog(next, 'Герої відбилися від нападу. ' + (names.length ? 'По 2 HP втратили: ' + names.join(', ') + '. ' : '') + 'Загроза спала до 2.', 'encounter');
      break;
    }
    case 'guide-equip': {
      const item = items.find((candidate) => candidate.id === action.itemId);
      const hero = state.characters.find((character) => character.id === action.characterId);
      if (!item || !hero) return state;
      const released = campaignReducer(state, { type: 'set-item-status', itemId: item.id, status: 'collected' });
      const owner = released.characters.find((character) => character.id === hero.id)!;
      const equipment = [...(owner.equipment ?? []).filter((placement) => placement.slot !== item.slot), { itemId: item.id, slot: item.slot, position: 0 }];
      next = campaignReducer(released, { type: 'upsert-character', character: { ...owner, equipment, armorClass: owner.armorClass - wornArmor(owner.equipment) + wornArmor(equipment) } });
      next = appendLog(next, hero.name + ' одягає: ' + item.name + (item.armorBonus ? ' (захист +' + item.armorBonus + ').' : '.'), 'item');
      break;
    }
    case 'change-hp': {
      const target = state.characters.find((character) => character.id === action.characterId);
      if (!target) return state;
      const hp = Math.max(0, Math.min(target.maxHp, target.hp + action.delta));
      if (hp === target.hp) return state;
      next = { ...state, characters: state.characters.map((character) => (character.id === target.id ? { ...character, hp } : character)) };
      next = appendLog(next, target.name + ': HP ' + hp + ' із ' + target.maxHp + '.', 'campaign');
      break;
    }
    case 'level-up-all': {
      if (!state.characters.some((character) => character.level === 1)) return state;
      next = {
        ...state,
        characters: state.characters.map((character) => (character.level === 1
          ? { ...character, level: 2 as const, maxHp: character.maxHp + 5, hp: character.hp + 5 }
          : character)),
      };
      next = appendLog(next, 'Герої отримали 2-й рівень: +5 HP і сильніший прийом.', 'campaign');
      break;
    }
    case 'reset-progress': {
      const scopes = new Set(action.scopes);
      if (!scopes.size && !action.resetCharacters) return state;
      const fresh = createCampaign({ id: state.id, title: state.title, mode: state.mode });
      next = { ...state };
      if (scopes.has('time')) {
        next = { ...next, phase: fresh.phase, phaseOverride: null, watchIndex: fresh.watchIndex, cycle: 0, threat: 0 };
      }
      if (scopes.has('map')) {
        next = { ...next, currentAnchorId: fresh.currentAnchorId, nodeProgress: {}, blockedRouteIds: [], revealedRouteIds: fresh.revealedRouteIds, guide: { prepDone: next.guide?.prepDone, encounterSuccesses: next.guide?.encounterSuccesses } };
      }
      if (scopes.has('clues')) next = { ...next, knownClueIds: [] };
      if (scopes.has('encounters')) next = { ...next, encounterStatuses: {}, guide: { ...next.guide, activeEncounterId: null, encounterSuccesses: {} } };
      if (scopes.has('npcs')) next = { ...next, npcStatuses: {} };
      if (scopes.has('items')) {
        next = {
          ...next,
          itemStatuses: {},
          itemUsesRemaining: {},
          characters: next.characters.map((character) => ({ ...character, equipment: [], itemIds: [] })),
        };
      }
      if (scopes.has('log')) next = { ...next, log: [] };
      if (scopes.has('notes')) next = { ...next, gmNotes: [] };
      if (action.resetCharacters) {
        next = {
          ...next,
          characters: next.characters.map((character) => {
            const maxHp = character.level === 2 ? Math.max(1, character.maxHp - 5) : character.maxHp;
            return { ...character, level: 1, maxHp, hp: maxHp };
          }),
        };
      }
      const labels: Record<string, string> = { time: 'час і загроза', map: 'мапа й місця', clues: 'докази', encounters: 'події', npcs: 'NPC', items: 'предмети', log: 'журнал', notes: 'нотатки ДМ' };
      const parts = [...scopes].map((scope) => labels[scope]);
      if (action.resetCharacters) parts.push('герої до 1-го рівня');
      next = appendLog(next, 'Прогрес скинуто: ' + parts.join(', ') + '.', 'campaign');
      break;
    }
    default: {
      const exhaustive: never = action;
      return exhaustive;
    }
  }

  if (next === state) return state;
  return { ...next, updatedAt: new Date().toISOString() };
}
