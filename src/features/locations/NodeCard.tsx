import { useState, type Dispatch } from 'react';
import { ArtImage } from '../../components/ArtImage';
import { clues } from '../../content/adventure/clues';
import { encounters } from '../../content/adventure/encounters';
import { historicalFacts } from '../../content/adventure/historical-facts';
import { items } from '../../content/adventure/items';
import { nodes } from '../../content/adventure/nodes';
import { npcs } from '../../content/adventure/npcs';
import { routes } from '../../content/adventure/routes';
import type { NodeKind, Phase } from '../../data/content-types';
import type { CampaignAction, CampaignState, EncounterStatus, ItemStatus, NpcStatus } from '../campaign/campaign-state';

const nodeKindLabels: Record<NodeKind, string> = {
  base: 'БАЗА',
  school: 'ШКОЛА',
  station: 'ВОКЗАЛ',
  historic: 'ІСТОРИЧНЕ МІСЦЕ',
  park: 'ПАРК',
  cemetery: 'ЦВИНТАР',
  industrial: 'ПРОМЗОНА',
  'sub-location': 'МІСЦЕ ВСЕРЕДИНІ',
};

interface NodeCardProps {
  nodeId: string;
  campaign: CampaignState;
  displayPhase: Phase;
  dispatch: Dispatch<CampaignAction>;
  onExamine?: () => void;
  allowPhasePreview?: boolean;
  onPhasePreviewChange?: (phase: Phase) => void;
}

const phaseLabels: Record<Phase, string> = { day: 'День', night: 'Ніч' };
const npcStatusLabels: Record<NpcStatus, string> = { unmet: 'Не зустрінутий', active: 'У сцені', helping: 'Допомагає', withdrew: 'Відійшов', overcome: 'Подоланий', removed: 'Вилучений' };
const encounterStatusLabels: Record<EncounterStatus, string> = { prepared: 'Підготовлена', 'in-play': 'У грі', completed: 'Виконана', overcome: 'Подолана', withdrew: 'Відійшла', removed: 'Вилучена' };
const itemStatusLabels: Record<ItemStatus, string> = { available: 'Доступний', collected: 'Підібраний', equipped: 'У спорядженні', used: 'Використаний', 'left-at-base': 'На базі', removed: 'Вилучений' };
const nodeItemStatuses: ItemStatus[] = ['available', 'collected', 'left-at-base', 'removed'];

export function NodeCard({ nodeId, campaign, displayPhase, dispatch, onExamine, allowPhasePreview = false, onPhasePreviewChange }: NodeCardProps) {
  const node = nodes.find((candidate) => candidate.id === nodeId);
  if (!node) return <p className="empty-state">Сцена з таким ID не знайдена.</p>;

  const scene = node[displayPhase];
  const progress = campaign.nodeProgress[node.id] ?? { dayVisited: false, nightVisited: false, completed: false };
  const nodeClues = node.guaranteedClueIds.map((id) => clues.find((clue) => clue.id === id)).filter((clue) => clue !== undefined);
  const nodeFacts = historicalFacts.filter((fact) => fact.nodeId === node.id);
  const nodeNpcs = npcs.filter((npc) => npc.nodeIds.includes(node.id));
  const nodeItems = items.filter((item) => item.nodeIds.includes(node.id));
  const nodeEncounters = encounters.filter((encounter) => encounter.nodeIds.includes(node.id));
  const connectedRoutes = routes.filter((route) => route.from === node.id || route.to === node.id);
  const isCurrent = campaign.currentAnchorId === node.id;
  const [galleryIndex, setGalleryIndex] = useState(0);
  const gallery = node.art.gallery ?? [];
  const view = gallery[galleryIndex] ?? null;
  const nightPath = displayPhase === 'night' && !view ? node.art.nightPath ?? null : null;
  const artPath = nightPath ?? view?.path ?? node.art.path;

  return (
    <article className="node-card">
      <div className={'node-card-art ' + (displayPhase === 'night' ? 'is-art-night' : 'is-art-day')}>
        {artPath
          ? <ArtImage key={node.id + artPath} path={artPath} alt={view?.alt ?? node.art.alt} className="node-art-frame" tint={displayPhase === 'night' && !nightPath ? 'night' : null} eager />
          : <div className="node-art-placeholder" role="img" aria-label={'Місце для ілюстрації: ' + node.art.alt}>
            <span className="node-art-stamp">{displayPhase === 'night' ? 'НІЧНА СЦЕНА' : 'ДЕННА СЦЕНА'}</span>
            <strong>{node.mapLabel}</strong>
            <span>ІЛЮСТРАЦІЯ ЩЕ НЕ ДОДАНА</span>
          </div>}
        {artPath && <span className="node-art-phase">{displayPhase === 'night' ? (nightPath ? 'Ніч' : 'Ніч · тонування денного кадру') : 'День'}</span>}
        {gallery.length > 1 && <div className="node-art-gallery" role="group" aria-label="Інші види локації">
          {gallery.map((entry, index) => <button type="button" key={entry.path} className={index === galleryIndex ? 'is-active' : ''} aria-pressed={index === galleryIndex} onClick={() => setGalleryIndex(index)}>{entry.caption}</button>)}
        </div>}
      </div>

      <div className="node-card-body">
        <div className="node-card-heading">
          <div>
            <p className="eyebrow">{nodeKindLabels[node.kind]} · {node.role === 'key' ? 'ГОЛОВНЕ МІСЦЕ' : 'МІСЦЕ ВСЕРЕДИНІ'}</p>
            <h2>{node.title}</h2>
          </div>
          {isCurrent && <span className="map-current-badge">Герої тут</span>}
        </div>
        <p className="node-card-geography">{node.address ? node.address + ' · ' : ''}{node.geography}</p>

        {allowPhasePreview && <div className="node-phase-tabs" aria-label="Переглянути версію сцени">
          {(['day', 'night'] as const).map((phase) => <button key={phase} type="button" className={displayPhase === phase ? 'is-selected' : ''} aria-pressed={displayPhase === phase} onClick={() => onPhasePreviewChange?.(phase)}>{phaseLabels[phase]}</button>)}
          {displayPhase !== campaign.phase && <span>Перегляд іншої фази; у грі зараз {phaseLabels[campaign.phase].toLowerCase()}.</span>}
        </div>}

        <section className="node-scene-copy">
          <p className="eyebrow">{phaseLabels[displayPhase].toUpperCase()} · ДЛЯ ДМ</p>
          <h3>{scene.summary}</h3>
          {scene.readAloud && <blockquote>{scene.readAloud}</blockquote>}
          {scene.details.length > 0 && <ul>{scene.details.map((detail) => <li key={detail}>{detail}</li>)}</ul>}
        </section>

        <section className="node-progress-box">
          <div className="node-visit-flags">
            <span className={progress.dayVisited ? 'is-visited' : ''}>День {progress.dayVisited ? '· відвідано' : '· не був'}</span>
            <span className={progress.nightVisited ? 'is-visited' : ''}>Ніч {progress.nightVisited ? '· відвідано' : '· не був'}</span>
          </div>
          <button type="button" className={'node-complete-button ' + (progress.completed ? 'is-completed' : '')} onClick={() => dispatch({ type: 'complete-node', nodeId: node.id, completed: !progress.completed })}>{progress.completed ? '✓ Сцену завершено' : 'Позначити сцену завершеною'}</button>
          {isCurrent && <button className="primary-button map-examine-button" type="button" onClick={() => (onExamine ? onExamine() : dispatch({ type: 'examine-node', nodeId: node.id }))}>Оглянути тут · 1 варта <span aria-hidden="true">↗</span></button>}
          {(progress.dayVisited || progress.nightVisited || progress.completed) && <div className="reset-quick-actions">
            <button type="button" className="inline-undo-button" onClick={() => dispatch({ type: 'reset-node', nodeId: node.id, removeClues: false })}>Скинути відвідування</button>
            <button type="button" className="inline-undo-button" onClick={() => dispatch({ type: 'reset-node', nodeId: node.id, removeClues: true })}>Скинути разом із доказами</button>
          </div>}
          {isCurrent && <p className="node-examine-note">Огляд застосує автоматичні докази для ігрової фази «{phaseLabels[campaign.phase].toLowerCase()}» і спише одну варту.</p>}
        </section>

        {node.gmNotes && node.gmNotes.length > 0 && <details className="node-private-notes">
          <summary>Приватні нотатки ДМ · не читати вголос</summary>
          <ul>{node.gmNotes.map((note) => <li key={note}>{note}</li>)}</ul>
        </details>}

        {nodeClues.length > 0 && <section className="node-related-section">
          <div className="node-section-heading"><p className="eyebrow">ГАРАНТОВАНІ ДОКАЗИ</p><span>без кидка</span></div>
          <div className="node-clue-list">
            {nodeClues.map((clue) => {
              const known = campaign.knownClueIds.includes(clue.id);
              const availableInThisPhase = clue.phase === 'either' || clue.phase === displayPhase;
              return <article className={'node-clue-row ' + (known ? 'is-known' : '')} key={clue.id}>
                <div><strong>{clue.title}</strong><p>{clue.fact}</p><small>{clue.phase === 'either' ? 'Будь-яка фаза' : 'Фаза: ' + phaseLabels[clue.phase]} · {clue.delivery === 'automatic' ? 'після огляду' : 'через NPC'}</small></div>
                <span className="node-clue-status">{known ? 'Відомий' : availableInThisPhase ? clue.delivery === 'automatic' ? 'Після огляду' : 'Після розмови' : 'Інша фаза'}</span>
                {!known && clue.delivery === 'npc' && <button type="button" className="route-status-button" onClick={() => dispatch({ type: 'reveal-clue', clueId: clue.id })}>Позначити відомим</button>}
                {known && <button type="button" className="inline-undo-button" onClick={() => dispatch({ type: 'hide-clue', clueId: clue.id })}>Прибрати з відомих</button>}
              </article>;
            })}
          </div>
        </section>}

        {nodeFacts.length > 0 && <section className="node-related-section">
          <div className="node-section-heading"><p className="eyebrow">ІСТОРИЧНА ДОВІДКА</p><span>реальний Höchst</span></div>
          {nodeFacts.map((fact) => <article className="node-history-card" key={fact.id}>
            <p>{fact.text}</p>
            {fact.sourceNote && <small>{fact.sourceNote}</small>}
            <a href={fact.sourceUrl} target="_blank" rel="noreferrer">{fact.sourceTitle} ↗</a>
          </article>)}
        </section>}

        {(nodeNpcs.length > 0 || nodeItems.length > 0 || nodeEncounters.length > 0) && <section className="node-related-section">
          <div className="node-section-heading"><p className="eyebrow">МАТЕРІАЛИ СЦЕНИ</p><span>статуси кампанії</span></div>
          <div className="node-linked-content">
            {nodeNpcs.map((npc) => <article className="node-link-row" key={npc.id}>
              <span className="node-link-kind">NPC</span><div><strong>{npc.name}</strong><small>{npc.role}</small></div>
              <select aria-label={'Статус NPC: ' + npc.name} value={campaign.npcStatuses[npc.id] ?? 'unmet'} onChange={(event) => dispatch({ type: 'set-npc-status', npcId: npc.id, status: event.target.value as NpcStatus })}>
                {Object.entries(npcStatusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
              </select>
            </article>)}
            {nodeEncounters.map((encounter) => <article className="node-link-row" key={encounter.id}>
              <span className="node-link-kind is-event">{encounter.risk}</span><div><strong>{encounter.title}</strong><small>{encounter.description}</small></div>
              <select aria-label={'Статус зустрічі: ' + encounter.title} value={campaign.encounterStatuses[encounter.id] ?? 'prepared'} onChange={(event) => dispatch({ type: 'set-encounter-status', encounterId: encounter.id, status: event.target.value as EncounterStatus })}>
                {Object.entries(encounterStatusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
              </select>
            </article>)}
            {nodeItems.map((item) => <article className="node-link-row" key={item.id}>
              <span className="node-link-kind is-item">РІЧ</span><div><strong>{item.name}</strong><small>{item.effect} · Розмір у рюкзаку: {item.slotCostBySlot?.backpack ?? item.slotCost} клітин(и)</small></div>
              <select aria-label={'Статус предмета: ' + item.name} value={campaign.itemStatuses[item.id] ?? 'available'} onChange={(event) => dispatch({ type: 'set-item-status', itemId: item.id, status: event.target.value as ItemStatus })}>
                {campaign.itemStatuses[item.id] && !nodeItemStatuses.includes(campaign.itemStatuses[item.id]) && <option value={campaign.itemStatuses[item.id]} disabled>{itemStatusLabels[campaign.itemStatuses[item.id]]}</option>}
                {nodeItemStatuses.map((value) => <option value={value} key={value}>{itemStatusLabels[value]}</option>)}
              </select>
            </article>)}
          </div>
        </section>}

        {connectedRoutes.length > 0 && <details className="node-route-details">
          <summary>Маршрути до цієї локації · {connectedRoutes.length}</summary>
          <ul>{connectedRoutes.map((route) => <li key={route.id}>{route.label}{campaign.blockedRouteIds.includes(route.id) ? ' · тимчасово закритий' : ''}</li>)}</ul>
        </details>}
      </div>
    </article>
  );
}
