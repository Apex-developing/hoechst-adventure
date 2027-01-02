import { findArtAsset } from './art';
import { clues, inferences } from './clues';
import { encounters } from './encounters';
import { npcQuestions, placeGuides, transitGuides } from './guide';
import { historicalFacts } from './historical-facts';
import { items } from './items';
import { nodes } from './nodes';
import { npcs } from './npcs';
import { crossingRouteIds, routes, southAnchorIds, transitAnchors } from './routes';

export { clues, inferences, encounters, historicalFacts, items, nodes, npcs, routes, transitAnchors };
export type { NodeId } from './nodes';

function assertUniqueIds(collectionName: string, records: readonly { id: string }[]) {
  const seen = new Set<string>();
  for (const record of records) {
    if (seen.has(record.id)) throw new Error('Duplicate ' + collectionName + ' id: ' + record.id);
    seen.add(record.id);
  }
}

export function validateAdventureContent() {
  assertUniqueIds('node', nodes);
  assertUniqueIds('route', routes);
  assertUniqueIds('transit anchor', transitAnchors);
  assertUniqueIds('clue', clues);
  assertUniqueIds('inference', inferences);
  assertUniqueIds('historical fact', historicalFacts);
  assertUniqueIds('NPC', npcs);
  assertUniqueIds('encounter', encounters);
  assertUniqueIds('item', items);

  const nodeIds = new Set(nodes.map((record) => record.id));
  const anchorIds = new Set([...nodeIds, ...transitAnchors.map((record) => record.id)]);
  const clueIds = new Set(clues.map((record) => record.id));
  const inferenceIds = new Set(inferences.map((record) => record.id));
  const npcIds = new Set(npcs.map((record) => record.id));
  const itemIds = new Set(items.map((record) => record.id));
  const errors: string[] = [];

  for (const route of routes) {
    if (!anchorIds.has(route.from)) errors.push('Route ' + route.id + ' has unknown start anchor ' + route.from);
    if (!anchorIds.has(route.to)) errors.push('Route ' + route.id + ' has unknown end anchor ' + route.to);
  }
  for (const node of nodes) {
    for (const clueId of node.guaranteedClueIds) if (!clueIds.has(clueId)) errors.push('Node ' + node.id + ' has unknown clue ' + clueId);
    for (const npcId of node.npcIds) if (!npcIds.has(npcId)) errors.push('Node ' + node.id + ' has unknown NPC ' + npcId);
    for (const itemId of node.itemIds) if (!itemIds.has(itemId)) errors.push('Node ' + node.id + ' has unknown item ' + itemId);
  }
  for (const clue of clues) {
    for (const nodeId of clue.nodeIds) if (!nodeIds.has(nodeId)) errors.push('Clue ' + clue.id + ' has unknown node ' + nodeId);
    for (const inferenceId of clue.inferenceIds) if (!inferenceIds.has(inferenceId)) errors.push('Clue ' + clue.id + ' has unknown inference ' + inferenceId);
  }
  for (const inference of inferences) {
    const sources = new Set<string>();
    for (const clueId of inference.supportingClueIds) {
      const clue = clues.find((record) => record.id === clueId);
      if (!clue) errors.push('Inference ' + inference.id + ' has unknown clue ' + clueId);
      else clue.nodeIds.forEach((nodeId) => sources.add(nodeId));
    }
    if (sources.size < inference.requiredDistinctSources) errors.push('Inference ' + inference.id + ' has too few distinct evidence sources');
  }
  for (const fact of historicalFacts) if (!nodeIds.has(fact.nodeId)) errors.push('Historical fact ' + fact.id + ' has unknown node ' + fact.nodeId);
  for (const npc of npcs) for (const nodeId of npc.nodeIds) if (!nodeIds.has(nodeId)) errors.push('NPC ' + npc.id + ' has unknown node ' + nodeId);
  for (const encounter of encounters) for (const nodeId of encounter.nodeIds) if (!anchorIds.has(nodeId)) errors.push('Encounter ' + encounter.id + ' has unknown map anchor ' + nodeId);
  for (const item of items) for (const nodeId of item.nodeIds) if (!nodeIds.has(nodeId)) errors.push('Item ' + item.id + ' has unknown node ' + nodeId);
  for (const encounter of encounters) for (const itemId of encounter.lootItemIds ?? []) if (!itemIds.has(itemId)) errors.push('Encounter ' + encounter.id + ' has unknown loot item ' + itemId);

  for (const encounter of encounters) {
    for (const id of encounter.guards?.clueIds ?? []) if (!clueIds.has(id)) errors.push('Encounter ' + encounter.id + ' guards unknown clue ' + id);
    for (const id of encounter.guards?.itemIds ?? []) if (!itemIds.has(id)) errors.push('Encounter ' + encounter.id + ' guards unknown item ' + id);
    for (const id of encounter.guards?.encounterIds ?? []) if (!encounters.some((record) => record.id === id)) errors.push('Encounter ' + encounter.id + ' guards unknown encounter ' + id);
    if (encounter.solvedByClue && !clueIds.has(encounter.solvedByClue.clueId)) errors.push('Encounter ' + encounter.id + ' is solved by unknown clue ' + encounter.solvedByClue.clueId);
    if (encounter.forced && !encounter.stats) errors.push('Forced encounter ' + encounter.id + ' has no stats to fight against');
  }
  for (const id of crossingRouteIds) if (!routes.some((route) => route.id === id)) errors.push('Unknown railway crossing ' + id);
  for (const id of southAnchorIds) if (!anchorIds.has(id)) errors.push('Unknown southern place ' + id);

  for (const node of nodes) if (!placeGuides[node.id]) errors.push('Node ' + node.id + ' has no guide entry in guide.ts');
  for (const anchor of transitAnchors) if (!transitGuides[anchor.id]) errors.push('Transit anchor ' + anchor.id + ' has no guide entry in guide.ts');
  for (const [npcId, questions] of Object.entries(npcQuestions)) {
    const npc = npcs.find((record) => record.id === npcId);
    for (const entry of questions) if (!npc?.dialogue[entry.key]) errors.push('Guide question ' + npcId + '/' + entry.key + ' has no dialogue line');
  }

  const checkArt = (owner: string, path: string | null | undefined) => {
    if (path && !findArtAsset(path)) errors.push(owner + ' points to unregistered art ' + path + ' (add it to art.ts)');
  };
  for (const node of nodes) {
    checkArt('Node ' + node.id, node.art.path);
    checkArt('Node ' + node.id + ' (night)', node.art.nightPath);
    for (const view of node.art.gallery ?? []) checkArt('Node ' + node.id + ' (gallery)', view.path);
  }
  for (const anchor of transitAnchors) checkArt('Transit anchor ' + anchor.id, anchor.art?.path);
  for (const npc of npcs) checkArt('NPC ' + npc.id, npc.portrait.path);
  for (const encounter of encounters) checkArt('Encounter ' + encounter.id, encounter.art?.path);
  for (const item of items) checkArt('Item ' + item.id, item.art.path);

  if (errors.length) throw new Error('Adventure content is inconsistent:\n' + errors.join('\n'));
  return { nodeCount: nodes.length, routeCount: routes.length, clueCount: clues.length, npcCount: npcs.length, encounterCount: encounters.length, itemCount: items.length };
}

export const adventureContentSummary = validateAdventureContent();
