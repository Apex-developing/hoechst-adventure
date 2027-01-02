import { items } from '../../content/adventure/items';
import { useEffect, useMemo, useState, type Dispatch } from 'react';
import { ArtImage } from '../../components/ArtImage';
import { encounters } from '../../content/adventure/encounters';
import { nodes } from '../../content/adventure/nodes';
import { routes, transitAnchors } from '../../content/adventure/routes';
import type { Phase, RiskBand } from '../../data/content-types';
import type { CampaignAction, CampaignState, EncounterStatus } from '../campaign/campaign-state';

interface EncounterBrowserProps {
  campaign: CampaignState;
  dispatch: Dispatch<CampaignAction>;
}

type Scope = 'current' | 'anchor' | 'route';
type PhaseFilter = Phase | 'all';

const riskBands: RiskBand[] = ['1-3', '4-6', '7-9', '10-12'];
const riskBandLabels: Record<RiskBand, string> = { '1-3': '1–3 · низький', '4-6': '4–6 · помірний', '7-9': '7–9 · високий', '10-12': '10–12 · фінальний' };
const statusLabels: Record<EncounterStatus, string> = { prepared: 'Підготовлена', 'in-play': 'У грі', completed: 'Виконана', overcome: 'Подолана', withdrew: 'Відійшла', removed: 'Вилучена' };
const phaseLabels: Record<Phase, string> = { day: 'День', night: 'Ніч' };
const threatRecommendation: Record<CampaignState['threat'], RiskBand[]> = {
  0: ['1-3'],
  1: ['1-3', '4-6'],
  2: ['4-6'],
  3: ['4-6', '7-9'],
  4: ['7-9', '10-12'],
};

const mapTargets = [
  ...nodes.map((node) => ({ id: node.id, label: node.mapLabel })),
  ...transitAnchors.map((anchor) => ({ id: anchor.id, label: anchor.label })),
];

export function EncounterBrowser({ campaign, dispatch }: EncounterBrowserProps) {
  const [scope, setScope] = useState<Scope>('current');
  const [selectedAnchorId, setSelectedAnchorId] = useState(campaign.currentAnchorId);
  const [selectedRouteId, setSelectedRouteId] = useState(routes.find((route) => route.from === campaign.currentAnchorId || route.to === campaign.currentAnchorId)?.id ?? routes[0].id);
  const [phaseFilter, setPhaseFilter] = useState<PhaseFilter>(campaign.phase);
  const [riskFilter, setRiskFilter] = useState<RiskBand | 'all'>('all');
  const [rollMessage, setRollMessage] = useState<string | null>(null);
  const [drawnEncounterId, setDrawnEncounterId] = useState<string | null>(null);

  useEffect(() => {
    setRollMessage(null);
    setDrawnEncounterId(null);
  }, [scope, selectedAnchorId, selectedRouteId, phaseFilter, riskFilter]);

  const targetAnchorIds = useMemo(() => {
    if (scope === 'current') return [campaign.currentAnchorId];
    if (scope === 'anchor') return [selectedAnchorId];
    const route = routes.find((candidate) => candidate.id === selectedRouteId);
    return route ? [route.from, route.to] : [];
  }, [scope, campaign.currentAnchorId, selectedAnchorId, selectedRouteId]);

  const filtered = encounters.filter((encounter) => {
    const matchesPlace = targetAnchorIds.some((anchorId) => encounter.nodeIds.includes(anchorId));
    const matchesPhase = phaseFilter === 'all' || encounter.phase === 'either' || encounter.phase === phaseFilter;
    const matchesRisk = riskFilter === 'all' || encounter.risk === riskFilter;
    return matchesPlace && matchesPhase && matchesRisk;
  });
  const recommendedBands = threatRecommendation[campaign.threat];

  function rollD12() {
    const roll = Math.floor(Math.random() * 12) + 1;
    const band = riskBands[Math.floor((roll - 1) / 3)];
    const candidates = filtered.filter((encounter) => encounter.risk === band);
    if (!candidates.length) {
      setDrawnEncounterId(null);
      setRollMessage('d12 → ' + roll + ' (' + band + '): у цьому місці, фазі й фільтрах запису цього ризику немає. Оберіть сцену вручну або змініть фільтр.');
      return;
    }
    const encounter = candidates[Math.floor(Math.random() * candidates.length)];
    setDrawnEncounterId(encounter.id);
    setRollMessage('d12 → ' + roll + ' (' + band + '): «' + encounter.title + '». Це рекомендація; подію треба додати вручну.');
  }

  function resetToPool(encounterId: string) {
    dispatch({ type: 'set-encounter-status', encounterId, status: 'prepared' });
  }

  return (
    <div className="encounter-browser">
      <section className="panel encounter-controls-panel">
        <div className="panel-heading"><div><p className="eyebrow">ТАБЛИЦЯ ЗУСТРІЧЕЙ</p><h3>ДМ обирає, що з’явиться в грі</h3></div><span className="risk-pill">Загроза {campaign.threat} / 4</span></div>
        <p className="encounter-intro">Фільтри й кидок лише рекомендують сцену. Подія не потрапить у гру, доки ти не натиснеш «Додати до сцени». Сцена в дорозі входить у варту переходу.</p>
        <div className="encounter-filter-grid">
          <label><span>Де шукати</span><select value={scope} onChange={(event) => setScope(event.target.value as Scope)}><option value="current">Поточна точка</option><option value="anchor">Обрати місце або перехід</option><option value="route">Обрати маршрут</option></select></label>
          {scope === 'anchor' && <label><span>Місце або перехід</span><select value={selectedAnchorId} onChange={(event) => setSelectedAnchorId(event.target.value)}>{mapTargets.map((target) => <option value={target.id} key={target.id}>{target.label}</option>)}</select></label>}
          {scope === 'route' && <label><span>Маршрут</span><select value={selectedRouteId} onChange={(event) => setSelectedRouteId(event.target.value)}>{routes.map((route) => <option value={route.id} key={route.id}>{route.label}{route.access === 'hidden' ? ' · прихований' : ''}</option>)}</select></label>}
          <label><span>Фаза · у кампанії зараз {phaseLabels[campaign.phase].toLowerCase()}</span><select value={phaseFilter} onChange={(event) => setPhaseFilter(event.target.value as PhaseFilter)}><option value="day">День</option><option value="night">Ніч</option><option value="all">Усі фази</option></select></label>
          <label><span>Ризик</span><select value={riskFilter} onChange={(event) => setRiskFilter(event.target.value as RiskBand | 'all')}><option value="all">Усі рівні</option>{riskBands.map((band) => <option value={band} key={band}>{riskBandLabels[band]}</option>)}</select></label>
        </div>
        <div className="encounter-recommendation-row">
          <div><p className="eyebrow">ОРІЄНТИР ДЛЯ ЗАГРОЗИ {campaign.threat}</p><span>Зазвичай пасують: <strong>{recommendedBands.join(' · ')}</strong>. ДМ може взяти будь-який рівень.</span></div>
          <button type="button" className="secondary-button" disabled={filtered.length === 0} onClick={rollD12}>Кинути d12 й отримати рекомендацію</button>
        </div>
        {rollMessage && <p className="encounter-roll-result" role="status">{rollMessage}</p>}
      </section>

      <section className="encounter-results-heading"><div><p className="eyebrow">{phaseFilter === 'all' ? 'УСІ ФАЗИ' : phaseLabels[phaseFilter].toUpperCase()} · {filtered.length} СЦЕН</p><h3>Доступні рекомендації</h3></div><span>Вибір лишається за ДМ</span></section>
      {filtered.length === 0
        ? <section className="panel encounter-empty panel"><div className="placeholder-icon">✳</div><h3>Для цих фільтрів подій не знайдено</h3><p>Обери інше місце, фазу або ризик. Безпечні денні сцени позначені окремо від нічних зустрічей.</p></section>
        : <div className="encounter-card-grid">
          {filtered.map((encounter) => {
            const status = campaign.encounterStatuses[encounter.id] ?? 'prepared';
            const isRecommended = recommendedBands.includes(encounter.risk);
            const wasRolled = drawnEncounterId === encounter.id;
            return <article className={'panel encounter-card ' + (wasRolled ? 'is-rolled' : '')} key={encounter.id}>
              <div className={'encounter-card-art' + (encounter.art?.path ? ' has-art' : '')}>{encounter.art?.path && <ArtImage path={encounter.art.path} alt={encounter.art.alt} className="encounter-frame" />}<span>{encounter.phase === 'day' ? 'ДЕННА СЦЕНА' : encounter.phase === 'night' ? 'НІЧНА ЗУСТРІЧ' : 'БУДЬ-ЯКА ФАЗА'}</span><strong>{encounter.title}</strong></div>
              <div className="encounter-card-body">
                <div className="encounter-card-heading"><span className={'encounter-risk risk-' + encounter.risk.replace('-', '')}>{riskBandLabels[encounter.risk]}</span>{isRecommended ? <span className="encounter-recommended">Пасує до загрози</span> : <span className="encounter-outside-risk">За межами орієнтира</span>}</div>
                <p className="encounter-description">{encounter.description}</p>
                {encounter.stats && <div className="encounter-stats"><span>КЗ <b>{encounter.stats.armorClass}</b></span><span>HP <b>{encounter.stats.hitPoints}{encounter.soloHitPoints ? ' / соло ' + encounter.soloHitPoints : ''}</b></span><span>Атака <b>+{encounter.stats.attackBonus}</b></span><span>Шкода <b>{encounter.stats.damage}{encounter.stats.soloDamage ? ' / соло ' + encounter.stats.soloDamage : ''}</b></span></div>}
                <div className="encounter-actions-list"><p className="eyebrow">ТРИ ДІЇ</p>{encounter.actions.map((action, index) => <p key={action.name}><b>{index + 1}.</b> {action.name} · {action.cost} дія — {action.effect}</p>)}</div>
                <div className="encounter-resolution"><p className="eyebrow">{encounter.forced ? 'ЛИШЕ БІЙ АБО СТЕЛС' : 'МОЖНА БЕЗ БОЮ'}</p><p>{encounter.nonCombatResolution}</p></div>
                {encounter.disposition === 'neutral' && encounter.kind !== 'scene' && <p className="encounter-neutral"><strong>Нейтральна істота:</strong> торгується, попереджає або випробовує; бій — лише якщо герої нападуть.</p>}
                {encounter.tactics && <p className="encounter-tactics"><strong>Порада:</strong> {encounter.tactics}</p>}
                {encounter.lootItemIds && encounter.lootItemIds.length > 0 && <p className="encounter-loot"><strong>Знахідка після сцени:</strong> {encounter.lootItemIds.map((id) => items.find((item) => item.id === id)?.name ?? id).join(', ')}</p>}
                {encounter.retreatCondition && <p className="encounter-retreat"><strong>Коли відступає:</strong> {encounter.retreatCondition}</p>}
                <p className="encounter-solo-rule"><strong>{campaign.mode === 'solo' ? 'Соло:' : 'Для одного героя:'}</strong> {encounter.soloRule}</p>
                <div className="encounter-status-row"><label><span>Статус</span><select aria-label={'Статус: ' + encounter.title} value={status} onChange={(event) => dispatch({ type: 'set-encounter-status', encounterId: encounter.id, status: event.target.value as EncounterStatus })}>{Object.entries(statusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
                  <div className="encounter-card-actions">
                    <button className="primary-button" type="button" disabled={status === 'in-play'} onClick={() => dispatch({ type: 'set-encounter-status', encounterId: encounter.id, status: 'in-play' })}>Додати до сцени</button>
                    {status !== 'prepared' && <button className="route-status-button" type="button" onClick={() => resetToPool(encounter.id)}>Повернути в пул</button>}
                  </div>
                </div>
              </div>
            </article>;
          })}
        </div>}
    </div>
  );
}
