import { useMemo, useState } from 'react';
import { ArtImage } from '../../components/ArtImage';
import { encounters } from '../../content/adventure/encounters';
import { historicalFacts } from '../../content/adventure/historical-facts';
import { items } from '../../content/adventure/items';
import { itemKindLabels, itemRarityLabels, itemStatLines } from '../../data/item-labels';
import { nodes } from '../../content/adventure/nodes';
import { npcs } from '../../content/adventure/npcs';
import { routes } from '../../content/adventure/routes';
import type { AdventureNode, Encounter, EquipmentSlot, Item, Npc, Phase } from '../../data/content-types';
import { getMapPoint, getMapPointForCoordinates, mapAnchors, mapCanvasSize } from '../map/map-layout';
import { fogBoundary, gameRouteGeometries } from '../map/map-geography';
import { featurePath, osmRoadClass, osmRoadLabels, useOsmBasemap, type OsmFeatureKind } from '../map/osm-basemap';

type PrintKind = 'maps' | 'postcards' | 'items' | 'people' | 'handouts';
type MapFormat = 'a3' | 'a4-tiles';
const printKinds: Array<{ id: PrintKind; label: string; caption: string }> = [
  { id: 'maps', label: 'Мапи', caption: 'День і ніч · A3 або мозаїка A4' },
  { id: 'postcards', label: 'Листівки місць', caption: 'Гравецькі описи A6' },
  { id: 'items', label: 'Предмети', caption: 'Лицьова й зворотна сторони картки' },
  { id: 'people', label: 'NPC й істоти', caption: 'Картки персонажів і сутичок' },
  { id: 'handouts', label: 'Документи', caption: 'Шкільний архів і схема трьох частин' },
];
const slotNames: Record<EquipmentSlot, string> = { hand: 'Руки', head: 'Голова', body: 'Тіло', backpack: 'Рюкзак', pendant: 'Підвіска' };
const hiddenPlayerAnchorIds = new Set(['home-base', 'station-technical-room', 'industrial-core', 'schloss-riverside-door']);
const labelOverrides: Record<string, string> = {
  'tennis-club': 'Tennisclub', 'police-station': 'Polizeirevier', leibnizschule: 'Leibnizschule',
  'helene-lange-schule': 'Helene-Lange-Schule', 'hoechst-bahnhof': 'Höchst Bahnhof',
  'altstadt-gateway': 'Altstadt', 'caretaker-house': 'Доглядач', justinuskirche: 'Justinuskirche',
  crypts: 'Крипти', 'schloss-upper': 'Schloss Höchst', 'schloss-dungeons': 'Підземелля',
  stadtpark: 'Stadtpark', 'friedhof-hoechst': 'Friedhof Höchst', 'industrial-edge': 'Промислова межа',
  'heimchen-rail-crossing': 'Перехід біля Heimchenweg', 'stadtpark-rail-underpass': 'Підземний перехід',
};
const labelOffsets: Record<string, [number, number]> = {
  'tennis-club': [-26, -16], 'police-station': [24, -23], leibnizschule: [-54, 18],
  'helene-lange-schule': [20, -8], 'hoechst-bahnhof': [27, 21], 'station-technical-room': [0, 0],
  'altstadt-gateway': [-34, 24], 'caretaker-house': [24, 21], justinuskirche: [38, -5],
  crypts: [-31, -15], 'schloss-upper': [-21, 28], 'schloss-dungeons': [27, 16],
  stadtpark: [26, -4], 'friedhof-hoechst': [24, -4], 'industrial-edge': [-18, 26],
  'heimchen-rail-crossing': [-8, -20], 'stadtpark-rail-underpass': [30, 21],
};

function printableAnchors() {
  return mapAnchors.filter((anchor) => !hiddenPlayerAnchorIds.has(anchor.id));
}

function printableRoutes() {
  return routes.filter((route) => route.access !== 'hidden'
    && !hiddenPlayerAnchorIds.has(route.from)
    && !hiddenPlayerAnchorIds.has(route.to));
}

function MapSvg({ phase, viewBox = `0 0 ${mapCanvasSize.width} ${mapCanvasSize.height}`, tileLabel }: { phase: Phase; viewBox?: string; tileLabel?: string }) {
  const night = phase === 'night';
  const anchors = printableAnchors();
  const routeList = printableRoutes();
  const { basemap } = useOsmBasemap();
  const osmFeatures = basemap?.features ?? [];
  const colors = night
    ? { paper: '#171f21', ink: '#e5ddd1', muted: '#aab4ae', route: '#94afa3', road: '#4b5651', mainRoad: '#626b65', water: '#29495a', node: '#e4bb75', line: '#48564f', accent: '#dc805f', park: '#283e37', cemetery: '#303b34', industrial: '#423438', school: '#303637', station: '#414744', historic: '#39372f', block: '#282f2e' }
    : { paper: '#e8e7dc', ink: '#252a26', muted: '#5d665f', route: '#708675', road: '#c4c5bb', mainRoad: '#eed58f', water: '#9ebfc7', node: '#ae713f', line: '#9d9e94', accent: '#bd674b', park: '#b7cba9', cemetery: '#aabda1', industrial: '#c3c0b3', school: '#d7d2c3', station: '#c1c3bd', historic: '#dbd0b9', block: '#f1eee4' };
  const areaFills: Partial<Record<OsmFeatureKind, string>> = {
    water: colors.water, green: colors.park, cemetery: colors.cemetery, industrial: colors.industrial,
    school: colors.school, station: colors.station, historic: colors.historic,
  };
  const pointList = (coordinates: readonly (readonly [number, number])[]) => coordinates.map((coordinate) => {
    const point = getMapPointForCoordinates(coordinate);
    return `${point.x},${point.y}`;
  }).join(' ');
  const pathData = (features: typeof osmFeatures) => features.flatMap((feature) => {
    const path = featurePath(feature);
    return path.type === 'point' ? [] : [path.d];
  }).join(' ');
  const areaPath = (kind: OsmFeatureKind) => pathData(osmFeatures.filter((feature) => feature.kind === kind));
  const linePath = (kind: OsmFeatureKind) => pathData(osmFeatures.filter((feature) => feature.kind === kind));
  const roadGroups = ['major', 'street', 'local', 'path'] as const;
  const roadPaths = roadGroups.map((roadClass) => ({
    roadClass,
    d: pathData(osmFeatures.filter((feature) => feature.kind === 'road' && osmRoadClass(feature) === roadClass)),
    width: roadClass === 'major' ? 5.6 : roadClass === 'street' ? 4.2 : roadClass === 'local' ? 2.8 : 1.55,
    color: roadClass === 'major' ? colors.mainRoad : roadClass === 'path' ? colors.road : colors.road,
  }));
  const routePath = (routeId: string, from: string, to: string) => {
    const coordinates = gameRouteGeometries[routeId];
    if (coordinates) return `M ${pointList(coordinates).replaceAll(' ', ' L ')}`;
    const start = getMapPoint(from);
    const end = getMapPoint(to);
    return start && end ? `M ${start.x} ${start.y} L ${end.x} ${end.y}` : '';
  };
  return <svg className="print-map-svg" viewBox={viewBox} role="img" aria-label={'Карта Höchst за даними OpenStreetMap · ' + (night ? 'ніч' : 'день')} xmlns="http://www.w3.org/2000/svg">
    <rect x="0" y="0" width="1000" height="720" fill={colors.paper} />
    {(['water', 'green', 'cemetery', 'industrial', 'school', 'station', 'historic'] as OsmFeatureKind[]).map((kind) => <path key={kind} d={areaPath(kind)} fill={areaFills[kind] ?? 'none'} fillRule="evenodd" stroke={colors.line} strokeWidth="1" opacity=".9" />)}
    <path d={areaPath('building')} fill={colors.block} fillRule="evenodd" stroke={colors.line} strokeWidth=".68" opacity=".94" />
    <path d={linePath('rail')} fill="none" stroke={night ? '#202727' : '#a5a69e'} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
    <path d={linePath('rail')} fill="none" stroke={colors.line} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    {roadPaths.map(({ roadClass, d, width, color }) => <g key={roadClass}>
      <path d={d} fill="none" stroke={colors.paper} strokeWidth={width + (roadClass === 'path' ? .4 : 1.2)} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
    </g>)}
    <path d={linePath('stream')} fill="none" stroke={colors.paper} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    <path d={linePath('stream')} fill="none" stroke={colors.water} strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round" />
    {osmRoadLabels(osmFeatures).map((roadLabel) => <text key={roadLabel.name} x={roadLabel.x} y={roadLabel.y} transform={`rotate(${roadLabel.angle} ${roadLabel.x} ${roadLabel.y})`} fill={colors.muted} fontSize="6.5" textAnchor="middle" fontFamily="system-ui" letterSpacing=".6">{roadLabel.name.toLocaleUpperCase('de-DE')}</text>)}
    <polyline points={pointList(fogBoundary)} fill="none" stroke={colors.accent} strokeWidth="2.5" strokeDasharray="7 6" opacity=".72" />
    {night && <g fill="none" stroke={colors.accent} strokeWidth="2" opacity=".56">
      {['hoechst-bahnhof', 'schloss-upper', 'stadtpark', 'friedhof-hoechst', 'industrial-edge'].map((anchorId, index) => {
        const point = getMapPoint(anchorId);
        return point ? <g key={anchorId}><circle cx={point.x} cy={point.y} r={20 + (index % 2) * 7} strokeDasharray="3 7" /><circle cx={point.x} cy={point.y} r="5" fill={colors.accent} stroke="none" /></g> : null;
      })}
      <text x="310" y="390" fill={colors.accent} stroke="none" fontSize="10" fontFamily="system-ui" letterSpacing="2">НІЧНІ ВІДЛУННЯ</text>
    </g>}
    {routeList.map((route) => {
      const d = routePath(route.id, route.from, route.to);
      if (!d) return null;
      return <g key={route.id}>
        <path d={d} fill="none" stroke={colors.route} strokeWidth={route.access === 'conditional' ? 2.5 : 3} strokeDasharray={route.access === 'conditional' ? '6 7' : undefined} opacity={night ? '.82' : '.9'} strokeLinecap="round" strokeLinejoin="round" />
      </g>;
    })}
    {anchors.map((anchor) => {
      const point = getMapPoint(anchor.id);
      if (!point) return null;
      const isTransit = anchor.isTransit;
      const label = labelOverrides[anchor.id] ?? anchor.label;
      const [dx, dy] = labelOffsets[anchor.id] ?? [13, -12];
      const major = ['tennis-club', 'police-station', 'leibnizschule', 'helene-lange-schule', 'hoechst-bahnhof', 'altstadt-gateway', 'justinuskirche', 'schloss-upper', 'stadtpark', 'friedhof-hoechst', 'industrial-edge'].includes(anchor.id);
      return <g key={anchor.id}>
        <circle cx={point.x} cy={point.y} r={isTransit ? 6 : major ? 9 : 7} fill={isTransit ? colors.paper : anchor.id === 'industrial-edge' ? colors.accent : colors.node} stroke={isTransit ? colors.accent : colors.paper} strokeWidth="3" />
        <path d={`M ${point.x} ${point.y} L ${point.x + dx * .72} ${point.y + dy * .72}`} stroke={colors.ink} strokeWidth=".8" opacity=".5" />
        <text x={point.x + dx} y={point.y + dy} fill={colors.ink} fontSize={major ? '12' : '10'} fontWeight={major ? '700' : '500'} fontFamily="system-ui" paintOrder="stroke" stroke={colors.paper} strokeWidth="3" strokeLinejoin="round">{label}</text>
      </g>;
    })}
    <rect x="18" y="18" width="964" height="684" rx="8" fill="none" stroke={colors.line} strokeWidth="1.5" />
    <g transform="translate(38 46)"><rect x="0" y="0" width="286" height="78" rx="7" fill={colors.paper} fillOpacity=".94" stroke={colors.line} /><text x="14" y="25" fill={colors.ink} fontSize="15" fontWeight="800" fontFamily="system-ui">HÖCHST · {night ? 'НІЧНЕ ВІДОБРАЖЕННЯ' : 'ДЕННИЙ ШАР'}</text><text x="14" y="48" fill={colors.muted} fontSize="10" fontFamily="system-ui">Локальна геометрія OpenStreetMap</text><text x="14" y="65" fill={colors.muted} fontSize="9" fontFamily="system-ui">ІГРОВІ ПЕРЕХОДИ НЕ Є НАВІГАЦІЄЮ</text></g>
    <g transform="translate(735 48)"><circle cx="10" cy="8" r="6" fill={colors.node} /><text x="24" y="12" fill={colors.ink} fontSize="10" fontFamily="system-ui">Локація</text><path d="M 8 32 L 26 32" stroke={colors.route} strokeWidth="2.5" strokeDasharray="4 4" /><text x="34" y="35" fill={colors.ink} fontSize="10" fontFamily="system-ui">Маршрут / варіант</text><path d="M 8 53 L 26 53" stroke={colors.line} strokeWidth="3" strokeDasharray="1 5" /><text x="34" y="56" fill={colors.ink} fontSize="10" fontFamily="system-ui">Залізниця</text></g>
    <text x="36" y="682" fill={colors.muted} fontSize="8" fontFamily="system-ui">Геометрія з OpenStreetMap · © OpenStreetMap contributors · ODbL 1.0 · openstreetmap.org/copyright</text>
    {tileLabel && <g transform="translate(900 676)"><rect x="0" y="-22" width="56" height="30" rx="4" fill={colors.paper} stroke={colors.line} /><text x="28" y="-2" textAnchor="middle" fill={colors.ink} fontSize="11" fontWeight="700" fontFamily="system-ui">{tileLabel}</text></g>}
  </svg>;
}

function LocationPostcard({ node, phase }: { node: AdventureNode; phase: Phase }) {
  const scene = node[phase];
  const fact = historicalFacts.find((entry) => entry.nodeId === node.id);
  return <article className={'print-artifact postcard-print ' + (phase === 'night' ? 'is-night' : 'is-day')}>
    {(phase === 'night' && node.art.nightPath) || node.art.path
      ? <div className="postcard-art has-art"><ArtImage path={(phase === 'night' && node.art.nightPath) || node.art.path} alt={node.art.alt} className="postcard-frame" tint={phase === 'night' && !node.art.nightPath ? 'night' : null} eager /><b>{node.mapLabel}</b></div>
      : <div className="postcard-art" aria-label={node.art.alt} role="img"><span>{phase === 'night' ? 'НІЧНА СЦЕНА' : 'ДЕННА СЦЕНА'}</span><b>{node.mapLabel}</b><small>ІЛЮСТРАЦІЯ БУДЕ ДОДАНА</small></div>}
    <div className="postcard-copy"><p className="print-overline">HÖCHST · {phase === 'night' ? 'НІЧНЕ ВІДОБРАЖЕННЯ' : 'ДЕНЬ'}</p><h1>{node.title}</h1><p className="postcard-scene">{scene.readAloud ?? scene.summary}</p>
      {fact && <aside className="postcard-history"><strong>Факт про район</strong><p>{fact.text}</p><small>{fact.sourceTitle} · {fact.sourceUrl}</small></aside>}
      <footer>Гравецька листівка · без приватних нотаток ДМ</footer>
    </div>
  </article>;
}

function ItemPrintCard({ item }: { item: Item }) {
  return <article className="print-artifact item-print-sheet">
    <div className="item-print-heading"><p className="print-overline">КАРТКА СПОРЯДЖЕННЯ</p><p>{slotNames[item.slot]} · {item.slotCostBySlot?.backpack && item.slotCostBySlot.backpack !== item.slotCost ? `${item.slotCost} у руці / ${item.slotCostBySlot.backpack} у рюкзаку` : `${item.slotCost} слот`}</p></div>
    <div className="item-print-sides">
      <section className="item-print-face">{item.art.path ? <ArtImage path={item.art.path} alt={item.art.alt} className="print-item-frame" eager /> : <div className="print-art-placeholder" role="img" aria-label={item.art.alt}><span>✧</span><small>ІЛЮСТРАЦІЯ</small></div>}<p className="print-overline">ЛИЦЕ · {itemKindLabels[item.kind].toUpperCase()} · {itemRarityLabels[item.rarity].toUpperCase()}</p><h1>{item.name}</h1><p>{item.description}</p>{item.lore && <p className="item-print-lore"><i>{item.lore}</i></p>}</section>
      <section className="item-print-face item-print-back"><p className="print-overline">ЗВОРОТ · ВЛАСТИВІСТЬ</p><h2>{item.name}</h2><p>{item.effect}</p>{itemStatLines(item).length > 0 && <dl className="item-print-stats">{itemStatLines(item).map((line) => <div key={line.label}><dt>{line.label}</dt><dd>{line.text}</dd></div>)}</dl>}<div className="item-print-use">{item.uses === undefined ? 'Використання: за ситуацією, вирішує ДМ.' : `Ліміт: ${item.uses} ${item.uses === 1 ? 'використання' : 'використання(нь)'}. Позначайте після активації.`}</div></section>
    </div>
    <p className="print-cut-note">Двосторонній макет для пробного друку · перевірте орієнтацію перевороту аркуша</p>
  </article>;
}

function NpcPrintCard({ npc }: { npc: Npc }) {
  return <article className="print-artifact people-print-card npc-print-card">
    {npc.portrait.path ? <ArtImage path={npc.portrait.path} alt={npc.portrait.alt} className="people-print-frame" eager /> : <div className="people-print-art" role="img" aria-label={npc.portrait.alt}><span>ПОРТРЕТ</span><small>ЗОБРАЖЕННЯ ЩЕ НЕ ДОДАНЕ</small></div>}
    <div className="people-print-copy"><p className="print-overline">NPC · ВИДИМА ГЕРОЯМ ОСОБА</p><h1>{npc.name}</h1><strong>{npc.role}</strong><p>{npc.apparentIdentity}</p><p><b>Голос:</b> {npc.voice}</p><footer>Без знань, таємниць і справжньої природи NPC.</footer></div>
  </article>;
}

function EncounterPrintCard({ encounter }: { encounter: Encounter }) {
  return <article className="print-artifact people-print-card encounter-print-card">
    {encounter.art?.path ? <ArtImage path={encounter.art.path} alt={encounter.art.alt} className="people-print-frame" eager /> : <div className="people-print-art is-creature" role="img" aria-label={'Місце для ілюстрації: ' + encounter.title}><span>{encounter.risk} · {encounter.phase === 'night' ? 'НІЧ' : encounter.phase === 'day' ? 'ДЕНЬ' : 'БУДЬ-ЯКА ФАЗА'}</span><small>ЗОБРАЖЕННЯ ЩЕ НЕ ДОДАНЕ</small></div>}
    <div className="people-print-copy"><p className="print-overline">ДЛЯ ДМ · {encounter.kind === 'phenomenon' ? 'ЯВИЩЕ' : encounter.kind === 'scene' ? 'СЦЕНА' : 'ЗУСТРІЧ'} · РИЗИК {encounter.risk}</p><h1>{encounter.title}</h1><p>{encounter.description}</p>
      {encounter.stats && <div className="encounter-print-stats"><span>КЗ <b>{encounter.stats.armorClass}</b></span><span>HP <b>{encounter.stats.hitPoints}{encounter.soloHitPoints ? '/' + encounter.soloHitPoints : ''}</b></span><span>Атака <b>+{encounter.stats.attackBonus}</b></span><span>Шкода <b>{encounter.stats.damage}{encounter.stats.soloDamage ? '/' + encounter.stats.soloDamage : ''}</b></span></div>}
      {!encounter.stats && <p className="encounter-no-stats">Явище: використовуйте шкалу успіхів, AC/HP немає.</p>}
      <h2>Ходи · до трьох дій</h2><ul className="encounter-print-actions">{encounter.actions.map((action) => <li key={action.name}><b>{action.name} · {action.cost}</b> — {action.effect}</li>)}</ul><p className="encounter-print-resolution"><b>{encounter.forced ? 'Лише бій або стелс:' : 'Без бою:'}</b> {encounter.nonCombatResolution}</p><footer><b>Соло:</b> {encounter.soloRule}</footer>
    </div>
  </article>;
}

const handouts = [
  { id: 'library', label: 'Запис у бібліотеці Leibnizschule', eyebrow: 'ВИТЯГ ІЗ МІСЦЕВОГО АРХІВУ · ІГРОВИЙ ДОКУМЕНТ', title: 'Про дзвін і того, хто шукає дорогу додому', paragraphs: ['На полях старого переказу хтось олівцем дописав: «Не кожен, кого звуть Крампусом, приходить полювати. Дехто шукає дорогу назад».', 'Нижче — інша рука: «Коли дзвін відповідає металу, не подавайте силу першою. Спершу знайдіть тон і напрямок».', 'Запис є вигаданим документом пригоди, створеним за мотивами фольклорного образу Крампуса; це не реальна архівна знахідка.'] },
  { id: 'three-nodes', label: 'Схема Helene-Lange-Schule', eyebrow: 'УЧНІВСЬКА СХЕМА · ПІДПИСИ ЗБЕРЕЖЕНО', title: 'Три позначки на одній лінії', paragraphs: ['ТОН / ЧАС → НАПРЯМОК → СИЛА', 'У центрі схеми учень намалював маленький дзвін, башту замку й контур труб. Стрілка від замку веде не до річки, а до промислової межі.', 'Це вигаданий документ пригоди; реальні назви шкіл тут є місцем знахідки, а не підтвердженням документа.'] },
];

function HandoutPrint({ id }: { id: string }) {
  const handout = handouts.find((entry) => entry.id === id) ?? handouts[0];
  return <article className="print-artifact handout-print"><header><p className="print-overline">{handout.eyebrow}</p><h1>{handout.title}</h1></header><div className="handout-stamp">ARCHIV · HÖCHST<br />NACHTDIENST</div><div className="handout-body">{handout.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</div><footer>Реквізит пригоди «Höchst adventure» · не є історичним документом</footer></article>;
}

export function PrintStudio() {
  const [kind, setKind] = useState<PrintKind>('maps');
  const [phase, setPhase] = useState<Phase>('day');
  const [mapFormat, setMapFormat] = useState<MapFormat>('a3');
  const [nodeId, setNodeId] = useState(nodes.find((node) => !hiddenPlayerAnchorIds.has(node.id))?.id ?? nodes[0].id);
  const [itemId, setItemId] = useState(items[0].id);
  const [peopleId, setPeopleId] = useState(npcs[0].id);
  const [handoutId, setHandoutId] = useState(handouts[0].id);
  const playerNodes = useMemo(() => nodes.filter((node) => !hiddenPlayerAnchorIds.has(node.id)), []);
  const selectedNode = playerNodes.find((node) => node.id === nodeId) ?? playerNodes[0];
  const selectedItem = items.find((item) => item.id === itemId) ?? items[0];
  const selectedNpc = npcs.find((npc) => npc.id === peopleId);
  const selectedEncounter = encounters.find((encounter) => encounter.id === peopleId);

  return <div className="print-studio">
    <section className="print-studio-controls panel">
      <div className="panel-heading"><div><p className="eyebrow">ДРУКОВАНІ МАТЕРІАЛИ</p><h3>Студія друку</h3></div><button type="button" className="primary-button" onClick={() => window.print()}>Друкувати вибране <span aria-hidden="true">↗</span></button></div>
      <p className="print-studio-note">Оберіть один матеріал. Мапи, листівки, предмети, видимі образи NPC і handout-и придатні для гравців; encounter-картки зі статами — тільки для ДМ. Ілюстрації поки заглушені.</p>
      <div className="print-kind-tabs" role="tablist" aria-label="Тип матеріалу для друку">{printKinds.map((entry) => <button key={entry.id} type="button" role="tab" aria-selected={kind === entry.id} className={kind === entry.id ? 'is-selected' : ''} onClick={() => setKind(entry.id)}><strong>{entry.label}</strong><span>{entry.caption}</span></button>)}</div>
      {kind === 'maps' && <div className="print-options"><label>Фаза<select value={phase} onChange={(event) => setPhase(event.target.value as Phase)}><option value="day">Денна мапа</option><option value="night">Нічне відображення</option></select></label><label>Аркуш<select value={mapFormat} onChange={(event) => setMapFormat(event.target.value as MapFormat)}><option value="a3">A3 · один аркуш</option><option value="a4-tiles">A4 · мозаїка 2 × 2</option></select></label><span>Місце «Дім», точна адреса, приховані входи й фінальне ядро не друкуються.</span></div>}
      {kind === 'postcards' && <div className="print-options"><label>Місце<select value={nodeId} onChange={(event) => setNodeId(event.target.value)}>{playerNodes.map((node) => <option value={node.id} key={node.id}>{node.title}</option>)}</select></label><label>Фаза<select value={phase} onChange={(event) => setPhase(event.target.value as Phase)}><option value="day">День</option><option value="night">Ніч</option></select></label><span>Секрети ДМ і автоматичні докази не друкуються.</span></div>}
      {kind === 'items' && <div className="print-options"><label>Предмет<select value={itemId} onChange={(event) => setItemId(event.target.value)}>{items.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><span>Лицьова й зворотна сторони в одному пробному макеті; ілюстрації ще не додані.</span></div>}
      {kind === 'people' && <div className="print-options"><label>Картка<select value={peopleId} onChange={(event) => setPeopleId(event.target.value)}><optgroup label="NPC · видима особа">{npcs.map((npc) => <option value={npc.id} key={npc.id}>{npc.name}</option>)}</optgroup><optgroup label="Encounter · для ДМ">{encounters.map((encounter) => <option value={encounter.id} key={encounter.id}>{encounter.title}</option>)}</optgroup></select></label><span>NPC-картка не містить знань і секретів; encounter-картка показує повні стати й призначена ДМ.</span></div>}
      {kind === 'handouts' && <div className="print-options"><label>Реквізит<select value={handoutId} onChange={(event) => setHandoutId(event.target.value)}>{handouts.map((handout) => <option value={handout.id} key={handout.id}>{handout.label}</option>)}</select></label><span>Обидва handout-и вигадані для пригоди й не є реальними історичними документами.</span></div>}
    </section>

    <section className="print-preview panel" aria-label="Попередній перегляд матеріалу">
      <div className="print-preview-heading"><div><p className="eyebrow">ПОПЕРЕДНІЙ ПЕРЕГЛЯД</p><h3>{printKinds.find((entry) => entry.id === kind)?.label}</h3></div><span>Макет для локального друку</span></div>
      {kind === 'maps' && <div className="map-print-preview">
        {mapFormat === 'a3'
          ? <div className="print-artifact map-print-sheet a3-map-sheet"><MapSvg phase={phase} /></div>
          : <div className="map-tiles-preview">{[0, 1, 2, 3].map((tile) => { const col = tile % 2; const row = Math.floor(tile / 2); return <div className="map-tile-thumb" key={tile}><MapSvg phase={phase} viewBox={`${col * 500} ${row * 360} 500 360`} tileLabel={`${tile + 1}/4`} /></div>; })}</div>}
      </div>}
      {kind === 'postcards' && <div className="postcard-preview"><LocationPostcard node={selectedNode} phase={phase} /></div>}
      {kind === 'items' && <ItemPrintCard item={selectedItem} />}
      {kind === 'people' && (selectedNpc ? <NpcPrintCard npc={selectedNpc} /> : selectedEncounter ? <EncounterPrintCard encounter={selectedEncounter} /> : null)}
      {kind === 'handouts' && <HandoutPrint id={handoutId} />}
    </section>
  </div>;
}
