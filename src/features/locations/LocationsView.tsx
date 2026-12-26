import { useEffect, useState, type Dispatch } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { nodes } from '../../content/adventure/nodes';
import type { CampaignAction, CampaignState } from '../campaign/campaign-state';
import { watches } from '../campaign/campaign-state';
import type { Phase } from '../../data/content-types';
import { NodeCard } from './NodeCard';

interface LocationsViewProps {
  campaign: CampaignState;
  dispatch: Dispatch<CampaignAction>;
  onOpenMap: () => void;
}

export function LocationsView({ campaign, dispatch, onOpenMap }: LocationsViewProps) {
  const [selectedNodeId, setSelectedNodeId] = useState(campaign.currentAnchorId);
  const [displayPhase, setDisplayPhase] = useState<Phase>(campaign.phase);
  const [pendingAction, setPendingAction] = useState<CampaignAction | null>(null);

  useEffect(() => {
    setDisplayPhase(campaign.phase);
  }, [campaign.phase]);

  const selectedNode = nodes.find((node) => node.id === selectedNodeId) ?? nodes[0];

  function examineCurrentNode() {
    if (selectedNode.id !== campaign.currentAnchorId) return;
    const nextPhase = watches[(campaign.watchIndex + 1) % 6].phase;
    const action: CampaignAction = { type: 'examine-node', nodeId: selectedNode.id };
    if (nextPhase !== campaign.phase) setPendingAction(action);
    else dispatch(action);
  }

  return (
    <div className="locations-workspace">
      <aside className="panel locations-index-panel">
        <div className="panel-heading"><div><p className="eyebrow">КАРТОТЕКА ДМ</p><h3>Місця пригоди</h3></div><button className="icon-button" type="button" aria-label="Відкрити карту" onClick={onOpenMap}>↗</button></div>
        <p className="locations-index-note">Картка місця містить сцену для обраної фази, автоматичні докази, історичну довідку й матеріали ДМ.</p>
        <div className="locations-node-list">
          {nodes.map((node) => {
            const progress = campaign.nodeProgress[node.id];
            const visited = Boolean(progress?.dayVisited || progress?.nightVisited);
            return <button type="button" key={node.id} className={'locations-node-button ' + (selectedNode.id === node.id ? 'is-selected' : '') + (node.id === campaign.currentAnchorId ? ' is-current' : '')} onClick={() => setSelectedNodeId(node.id)}>
              <span className="locations-node-name">{node.mapLabel}</span>
              {node.role !== 'key' && <span className="locations-node-kind">всередині</span>}
              <span className="locations-node-status">{progress?.completed ? 'Завершено' : visited ? 'Відвідано' : node.id === campaign.currentAnchorId ? 'Тут' : ''}</span>
            </button>;
          })}
        </div>
      </aside>

      <section className="locations-detail-column">
        <div className="locations-phase-bar panel">
          <div><p className="eyebrow">ПЕРЕГЛЯД СЦЕНИ</p><span>Ігровий годинник: <strong>{campaign.phase === 'day' ? 'День' : 'Ніч'} · {watches[campaign.watchIndex].label}</strong></span></div>
          <div className="node-phase-tabs" aria-label="Переглянути денну або нічну сцену">
            <button type="button" className={displayPhase === 'day' ? 'is-selected' : ''} aria-pressed={displayPhase === 'day'} onClick={() => setDisplayPhase('day')}>День</button>
            <button type="button" className={displayPhase === 'night' ? 'is-selected' : ''} aria-pressed={displayPhase === 'night'} onClick={() => setDisplayPhase('night')}>Ніч</button>
            {displayPhase !== campaign.phase && <span>Перегляд не змінює ігровий час.</span>}
          </div>
        </div>
        <NodeCard
          nodeId={selectedNode.id}
          campaign={campaign}
          displayPhase={displayPhase}
          dispatch={dispatch}
          onExamine={examineCurrentNode}
        />
      </section>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title="Огляд змінить фазу"
        message="Огляд локації витрачає одну варту, і після неї почнеться інша фаза. Підтвердити?"
        confirmLabel="Оглянути й просунути час"
        onConfirm={() => { if (pendingAction) dispatch(pendingAction); setPendingAction(null); }}
        onClose={() => setPendingAction(null)}
      />
    </div>
  );
}
