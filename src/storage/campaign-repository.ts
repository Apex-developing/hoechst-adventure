import { createId, type CampaignState, type GuideState } from '../features/campaign/campaign-state';
import { clues, encounters, items, nodes, npcs, routes, transitAnchors } from '../content/adventure';

const DATABASE_NAME = 'hoechst-night-watch';
const DATABASE_VERSION = 1;
const STORE_NAME = 'campaigns';

let databasePromise: Promise<IDBDatabase> | null = null;

function openDatabase() {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('Цей браузер не підтримує IndexedDB.'));
      return;
    }

    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Не вдалося відкрити локальну базу даних.'));
    request.onblocked = () => reject(new Error('Оновлення локальної бази заблоковане іншою вкладкою.'));
  }).catch((error: unknown) => {
    databasePromise = null;
    throw error;
  });
  return databasePromise;
}

function transactionCompletion(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('Операцію локального збереження скасовано.'));
    transaction.onerror = () => reject(transaction.error ?? new Error('Помилка локального збереження.'));
  });
}

function requestResult<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Не вдалося прочитати локальне збереження.'));
  });
}

export const campaignRepository = {
  async list(): Promise<CampaignState[]> {
    const database = await openDatabase();
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const completion = transactionCompletion(transaction);
    const records = await requestResult(transaction.objectStore(STORE_NAME).getAll()) as CampaignState[];
    await completion;
    return records.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  },

  async get(id: string): Promise<CampaignState | null> {
    const database = await openDatabase();
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const completion = transactionCompletion(transaction);
    const record = await requestResult(transaction.objectStore(STORE_NAME).get(id)) as CampaignState | undefined;
    await completion;
    return record ?? null;
  },

  async save(campaign: CampaignState): Promise<void> {
    const database = await openDatabase();
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const completion = transactionCompletion(transaction);
    transaction.objectStore(STORE_NAME).put({ ...campaign, updatedAt: new Date().toISOString() });
    await completion;
  },

  async delete(id: string): Promise<void> {
    const database = await openDatabase();
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const completion = transactionCompletion(transaction);
    transaction.objectStore(STORE_NAME).delete(id);
    await completion;
  },
};

export interface CampaignExport {
  format: 'hoechst-night-watch-save';
  formatVersion: 1;
  exportedAt: string;
  campaign: CampaignState;
}

export function serializeCampaign(campaign: CampaignState): string {
  const file: CampaignExport = {
    format: 'hoechst-night-watch-save',
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    campaign,
  };
  return JSON.stringify(file, null, 2);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseCampaignExport(json: string): CampaignState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('Файл не є коректним JSON.');
  }

  if (!isRecord(parsed) || parsed.format !== 'hoechst-night-watch-save') {
    throw new Error('Це не файл збереження пригоди «Höchst adventure».');
  }
  if (parsed.formatVersion !== 1) {
    throw new Error('Версія формату файла не підтримується цією версією помічника.');
  }
  const campaign = parsed.campaign;
  if (
    !isRecord(campaign)
    || campaign.schemaVersion !== 1
    || typeof campaign.id !== 'string'
    || typeof campaign.title !== 'string'
    || typeof campaign.adventureVersion !== 'string'
    || typeof campaign.createdAt !== 'string'
    || typeof campaign.updatedAt !== 'string'
    || (campaign.mode !== 'solo' && campaign.mode !== 'group')
    || (campaign.phase !== 'day' && campaign.phase !== 'night')
    || (campaign.phaseOverride !== null && campaign.phaseOverride !== 'day' && campaign.phaseOverride !== 'night')
    || !Number.isInteger(campaign.watchIndex)
    || Number(campaign.watchIndex) < 0
    || Number(campaign.watchIndex) > 5
    || !Number.isInteger(campaign.cycle)
    || typeof campaign.currentAnchorId !== 'string'
    || !Number.isInteger(campaign.threat)
    || Number(campaign.threat) < 0
    || Number(campaign.threat) > 4
    || !Array.isArray(campaign.blockedRouteIds)
    || !Array.isArray(campaign.revealedRouteIds)
    || !Array.isArray(campaign.log)
    || !Array.isArray(campaign.characters)
    || !Array.isArray(campaign.knownClueIds)
    || !Array.isArray(campaign.gmNotes)
    || !isRecord(campaign.nodeProgress)
    || !isRecord(campaign.encounterStatuses)
    || !isRecord(campaign.npcStatuses)
    || !isRecord(campaign.itemStatuses)
  ) {
    throw new Error('Збереження не містить потрібних полів кампанії або має несумісну схему.');
  }

  const anchorIds = new Set([...nodes.map((node) => node.id), ...transitAnchors.map((anchor) => anchor.id)]);
  const routeIds = new Set(routes.map((route) => route.id));
  const clueIds = new Set(clues.map((clue) => clue.id));
  const encounterIds = new Set(encounters.map((encounter) => encounter.id));
  const npcIds = new Set(npcs.map((npc) => npc.id));
  const itemIds = new Set(items.map((item) => item.id));
  const nodeIds = new Set(nodes.map((node) => node.id));
  if (!anchorIds.has(campaign.currentAnchorId)) throw new Error('Збереження вказує на невідому точку мапи.');
  if (campaign.blockedRouteIds.some((id) => typeof id !== 'string' || !routeIds.has(id))) throw new Error('Збереження містить невідомий маршрут.');
  if (campaign.revealedRouteIds.some((id) => typeof id !== 'string' || !routeIds.has(id))) throw new Error('Збереження містить невідомий маршрут.');
  if (campaign.knownClueIds.some((id) => typeof id !== 'string' || !clueIds.has(id))) throw new Error('Збереження містить невідомий доказ.');
  if (Object.keys(campaign.nodeProgress).some((id) => !nodeIds.has(id))) throw new Error('Збереження містить невідоме місце.');
  if (Object.keys(campaign.encounterStatuses).some((id) => !encounterIds.has(id))) throw new Error('Збереження містить невідому зустріч.');
  if (Object.keys(campaign.npcStatuses).some((id) => !npcIds.has(id))) throw new Error('Збереження містить невідомого NPC.');
  if (Object.keys(campaign.itemStatuses).some((id) => !itemIds.has(id))) throw new Error('Збереження містить невідомий предмет.');
  if (campaign.itemUsesRemaining !== undefined) {
    if (!isRecord(campaign.itemUsesRemaining)) throw new Error('Збереження містить некоректний лічильник використань предметів.');
    for (const [itemId, remaining] of Object.entries(campaign.itemUsesRemaining)) {
      const item = items.find((candidate) => candidate.id === itemId);
      if (!item || item.uses === undefined || !Number.isInteger(remaining) || Number(remaining) < 0 || Number(remaining) > item.uses) {
        throw new Error('Збереження містить невідомий предмет або некоректну кількість використань.');
      }
    }
  }

  if (campaign.guide !== undefined) campaign.guide = readGuideState(campaign.guide, encounterIds, anchorIds);

  return campaign as unknown as CampaignState;
}

/* Guided-mode progress is a convenience: unknown values are dropped instead of rejecting the file. */
function readGuideState(value: unknown, encounterIds: ReadonlySet<string>, anchorIds: ReadonlySet<string>): GuideState {
  if (!isRecord(value)) return {};
  const count = (input: unknown) => (Number.isInteger(input) && Number(input) >= 0 ? Number(input) : undefined);
  const flag = (input: unknown) => (typeof input === 'boolean' ? input : undefined);
  const knownIds = (input: unknown) => (Array.isArray(input) ? input.filter((entry): entry is string => typeof entry === 'string' && encounterIds.has(entry)) : undefined);
  const enemyHp = isRecord(value.encounterHp) ? Object.entries(value.encounterHp) : [];
  const successes = isRecord(value.encounterSuccesses) ? Object.entries(value.encounterSuccesses) : [];
  return {
    introDone: flag(value.introDone),
    finished: flag(value.finished),
    prepDone: Array.isArray(value.prepDone) ? value.prepDone.filter((entry): entry is string => typeof entry === 'string') : undefined,
    radioAttitude: value.radioAttitude === 'trust' || value.radioAttitude === 'doubt' || value.radioAttitude === 'exposed' ? value.radioAttitude : null,
    activeEncounterId: typeof value.activeEncounterId === 'string' && encounterIds.has(value.activeEncounterId) ? value.activeEncounterId : null,
    encounterSuccesses: Object.fromEntries(successes.flatMap(([id, amount]) => {
      const valid = count(amount);
      return encounterIds.has(id) && valid !== undefined ? [[id, valid] as const] : [];
    })),
    encounterHp: Object.fromEntries(enemyHp.flatMap(([id, amount]) => {
      const valid = count(amount);
      return encounterIds.has(id) && valid !== undefined ? [[id, valid] as const] : [];
    })),
    encounterMode: value.encounterMode === 'fight' || value.encounterMode === 'caught' ? value.encounterMode : null,
    sneakedIds: knownIds(value.sneakedIds),
    previousAnchorId: typeof value.previousAnchorId === 'string' && anchorIds.has(value.previousAnchorId) ? value.previousAnchorId : null,
    crossed: flag(value.crossed),
    finaleChoice: value.finaleChoice === 'shutdown' || value.finaleChoice === 'krampus-plan' || value.finaleChoice === 'together' ? value.finaleChoice : null,
    finaleSuccesses: count(value.finaleSuccesses),
    finaleFailures: count(value.finaleFailures),
    finaleAids: Array.isArray(value.finaleAids) ? value.finaleAids.filter((entry): entry is string => typeof entry === 'string') : undefined,
    finaleAdvantage: flag(value.finaleAdvantage),
    finaleCollapsed: flag(value.finaleCollapsed),
  };
}

export function createImportedCampaign(json: string): CampaignState {
  const imported = parseCampaignExport(json);
  const now = new Date().toISOString();
  return {
    ...imported,
    id: createId(),
    title: imported.title + ' — імпорт',
    createdAt: now,
    updatedAt: now,
  };
}

export function downloadCampaignExport(campaign: CampaignState) {
  const blob = new Blob([serializeCampaign(campaign)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'hoechst-campaign-' + campaign.id + '.json';
  link.click();
  URL.revokeObjectURL(url);
}
