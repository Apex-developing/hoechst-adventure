import { useEffect, useMemo, useRef, useState, type Dispatch } from 'react';
import { ArtImage } from '../../components/ArtImage';
import { Application, Circle, Container, Graphics, Text } from 'pixi.js';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { nodes } from '../../content/adventure/nodes';
import { crossingRouteIds, routes, transitAnchors } from '../../content/adventure/routes';
import { NodeCard } from '../locations/NodeCard';
import type { CampaignAction, CampaignState } from '../campaign/campaign-state';
import { watches } from '../campaign/campaign-state';
import { getMapPoint, getMapPointForCoordinates, mapAnchors, mapCanvasSize, mapClusterAnchorIds, mapCoordinateNotes, mapMarkerClusters, railwaySleepers, type MapMarkerCluster } from './map-layout';
import { fogBoundary, gameRouteGeometries } from './map-geography';
import { osmFeatureLines, osmFeaturePoint, osmFeatureRings, osmPositionToScreen, osmRoadClass, osmRoadLabels, osmRoadWidth, useOsmBasemap, type OsmFeature, type OsmFeatureKind } from './osm-basemap';

interface MapViewProps {
  campaign: CampaignState;
  dispatch: Dispatch<CampaignAction>;
}

interface PendingAction {
  action: CampaignAction;
  title: string;
  message: string;
}

interface PendingClusterChoice {
  cluster: MapMarkerCluster;
  anchorIds: string[];
  x: number;
  y: number;
}

/* Labels of neighbouring markers are pushed to opposite sides so they do not overlap. */
const labelPlacements: Record<string, { x: number; y: number; anchorX: number }> = {
  'tennis-club': { x: -13, y: 6, anchorX: 1 },
  leibnizschule: { x: -13, y: -20, anchorX: 1 },
  'hoechst-bahnhof': { x: -13, y: 6, anchorX: 1 },
  'station-technical-room': { x: 13, y: 6, anchorX: 0 },
  'heimchen-rail-crossing': { x: -13, y: 6, anchorX: 1 },
};

/* Dashed ring marks markers whose position is approximate or invented. */
function drawDashedRing(graphics: Graphics, radius: number, color: number) {
  const dashes = 10;
  for (let index = 0; index < dashes; index += 1) {
    const start = (index / dashes) * Math.PI * 2;
    graphics.moveTo(Math.cos(start) * radius, Math.sin(start) * radius);
    graphics.arc(0, 0, radius, start, start + (Math.PI * 2) / dashes * 0.55);
  }
  graphics.stroke({ color, alpha: 0.85, width: 1.4 });
}

const majorNodeIds = new Set([
  'home-base', 'tennis-club', 'police-station', 'leibnizschule', 'helene-lange-schule',
  'hoechst-bahnhof', 'altstadt-gateway', 'justinuskirche', 'schloss-upper', 'stadtpark',
  'friedhof-hoechst', 'industrial-edge', 'industrial-core',
]);

const kindColors: Record<string, number> = {
  base: 0xe7bd6e,
  school: 0x9cb8d2,
  station: 0xd6ac78,
  historic: 0xd8b99a,
  park: 0x94b58c,
  cemetery: 0xa89eae,
  industrial: 0xd8785c,
  'sub-location': 0xd8cda8,
};

const anchorById = new Map(mapAnchors.map((anchor) => [anchor.id, anchor]));

export function MapView({ campaign, dispatch }: MapViewProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const pixiRef = useRef<Application | null>(null);
  const worldRef = useRef<Container | null>(null);
  const backgroundRef = useRef<Container | null>(null);
  const overlayRef = useRef<Container | null>(null);
  const viewRef = useRef({ zoom: 1, offsetX: 0, offsetY: 0, baseScale: 1, dragging: false, lastX: 0, lastY: 0 });
  const [ready, setReady] = useState(false);
  const [selectedAnchorId, setSelectedAnchorId] = useState(campaign.currentAnchorId);
  const [showTransitLabels, setShowTransitLabels] = useState(false);
  const [chargeExtraWatch, setChargeExtraWatch] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [pendingClusterChoice, setPendingClusterChoice] = useState<PendingClusterChoice | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);
  const { basemap: osmBasemap, error: osmError } = useOsmBasemap();

  const selectedAnchor = anchorById.get(selectedAnchorId) ?? anchorById.get(campaign.currentAnchorId)!;
  const currentAnchor = anchorById.get(campaign.currentAnchorId);
  const selectedNode = nodes.find((node) => node.id === selectedAnchor.id);
  const availableAnchors = useMemo(() => mapAnchors.filter((anchor) => !isHiddenAnchor(anchor.id, campaign)), [campaign.revealedRouteIds]);
  const outgoingRoutes = routes
    .filter((route) => route.from === campaign.currentAnchorId || route.to === campaign.currentAnchorId)
    .filter((route) => route.access !== 'hidden' || campaign.revealedRouteIds.includes(route.id));
  const hiddenRoutes = routes.filter((route) => route.access === 'hidden'
    && (route.from === campaign.currentAnchorId || route.to === campaign.currentAnchorId)
    && !campaign.revealedRouteIds.includes(route.id));

  useEffect(() => {
    setSelectedAnchorId(campaign.currentAnchorId);
    setPendingClusterChoice(null);
  }, [campaign.currentAnchorId]);

  useEffect(() => {
    let disposed = false;
    let observer: ResizeObserver | null = null;
    let wheelListener: ((event: WheelEvent) => void) | null = null;
    const host = hostRef.current;
    if (!host) return;

    const app = new Application();
    void app.init({
      resizeTo: host,
      backgroundAlpha: 0,
      antialias: true,
      preference: ['webgl', 'canvas'],
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    }).then(() => {
      if (disposed) {
        app.destroy({ removeView: true }, { children: true });
        return;
      }
      app.canvas.className = 'pixi-map-canvas';
      app.canvas.setAttribute('aria-hidden', 'true');
      host.appendChild(app.canvas);

      const world = new Container();
      world.eventMode = 'passive';
      app.stage.addChild(world);
      const background = new Container();
      const overlay = new Container();
      world.addChild(background, overlay);
      app.stage.eventMode = 'static';
      app.stage.hitArea = app.screen;
      pixiRef.current = app;
      worldRef.current = world;
      backgroundRef.current = background;
      overlayRef.current = overlay;

      const applyView = () => {
        const view = viewRef.current;
        const scale = view.baseScale * view.zoom;
        world.scale.set(scale);
        world.position.set(
          (app.screen.width - mapCanvasSize.width * scale) / 2 + view.offsetX,
          (app.screen.height - mapCanvasSize.height * scale) / 2 + view.offsetY,
        );
      };
      const updateSize = () => {
        const baseScale = Math.min(app.screen.width / mapCanvasSize.width, app.screen.height / mapCanvasSize.height);
        viewRef.current.baseScale = Math.max(0.35, baseScale);
        app.stage.hitArea = app.screen;
        applyView();
      };
      observer = new ResizeObserver(updateSize);
      observer.observe(host);
      updateSize();

      app.stage.on('pointerdown', (event) => {
        if (event.target !== app.stage) return;
        const view = viewRef.current;
        view.dragging = true;
        view.lastX = event.global.x;
        view.lastY = event.global.y;
        app.canvas.style.cursor = 'grabbing';
      });
      app.stage.on('pointermove', (event) => {
        const view = viewRef.current;
        if (!view.dragging) return;
        view.offsetX += event.global.x - view.lastX;
        view.offsetY += event.global.y - view.lastY;
        view.lastX = event.global.x;
        view.lastY = event.global.y;
        applyView();
      });
      const stopDragging = () => {
        viewRef.current.dragging = false;
        app.canvas.style.cursor = 'grab';
      };
      app.stage.on('pointerup', stopDragging);
      app.stage.on('pointerupoutside', stopDragging);

      wheelListener = (event: WheelEvent) => {
        event.preventDefault();
        viewRef.current.zoom = Math.max(0.7, Math.min(2.2, viewRef.current.zoom + (event.deltaY < 0 ? 0.1 : -0.1)));
        applyView();
      };
      app.canvas.addEventListener('wheel', wheelListener, { passive: false });
      app.canvas.style.cursor = 'grab';
      setReady(true);
    }).catch((error: unknown) => {
      setMapError(error instanceof Error ? error.message : 'PixiJS не вдалося ініціалізувати.');
    });

    return () => {
      disposed = true;
      observer?.disconnect();
      if (wheelListener && pixiRef.current?.canvas) pixiRef.current.canvas.removeEventListener('wheel', wheelListener);
      if (pixiRef.current) pixiRef.current.destroy({ removeView: true }, { children: true });
      pixiRef.current = null;
      worldRef.current = null;
      backgroundRef.current = null;
      overlayRef.current = null;
      setReady(false);
    };
  }, []);

  useEffect(() => {
    const background = backgroundRef.current;
    const app = pixiRef.current;
    if (!ready || !background || !app) return;
    background.removeChildren().forEach((child) => child.destroy({ children: true }));
    drawBackground(background, campaign.phase, osmBasemap?.features ?? []);
  }, [ready, osmBasemap, campaign.phase]);

  useEffect(() => {
    const overlay = overlayRef.current;
    if (!ready || !overlay) return;
    overlay.removeChildren().forEach((child) => child.destroy({ children: true }));
    drawRoutes(overlay, campaign);
    drawAnchors(overlay, campaign, selectedAnchorId, setSelectedAnchorId, showTransitLabels, (cluster, x, y) => {
      setPendingClusterChoice({ cluster, anchorIds: mapClusterAnchorIds(cluster), x, y });
    });
  }, [ready, campaign.phase, campaign.currentAnchorId, campaign.blockedRouteIds, campaign.revealedRouteIds, campaign.nodeProgress, selectedAnchorId, showTransitLabels]);

  function applyZoom(direction: -1 | 1) {
    viewRef.current.zoom = Math.max(0.7, Math.min(2.2, viewRef.current.zoom + direction * 0.15));
    const world = worldRef.current;
    const app = pixiRef.current;
    if (!world || !app) return;
    const view = viewRef.current;
    const scale = view.baseScale * view.zoom;
    world.scale.set(scale);
    world.position.set((app.screen.width - mapCanvasSize.width * scale) / 2 + view.offsetX, (app.screen.height - mapCanvasSize.height * scale) / 2 + view.offsetY);
  }

  function resetView() {
    viewRef.current.zoom = 1;
    viewRef.current.offsetX = 0;
    viewRef.current.offsetY = 0;
    const world = worldRef.current;
    const app = pixiRef.current;
    if (!world || !app) return;
    const scale = viewRef.current.baseScale;
    world.scale.set(scale);
    world.position.set((app.screen.width - mapCanvasSize.width * scale) / 2, (app.screen.height - mapCanvasSize.height * scale) / 2);
  }

  function runTimeAction(action: CampaignAction, watchCost: number, title: string, message: string) {
    const targetIndex = (campaign.watchIndex + watchCost) % 6;
    if (watches[targetIndex].phase !== campaign.phase) setPendingAction({ action, title, message });
    else dispatch(action);
  }

  function switchPhase(phase: 'day' | 'night') {
    setPendingAction({
      action: { type: 'set-phase', phase },
      title: 'Перемкнути вигляд мапи?',
      message: 'Годинник лишиться на поточній варті. Денний або нічний шар змінить вигляд усіх сцен.',
    });
  }

  function examineSelectedNode() {
    if (!selectedNode || selectedAnchor.id !== campaign.currentAnchorId) return;
    runTimeAction(
      { type: 'examine-node', nodeId: selectedNode.id },
      1,
      'Оглянути локацію?',
      'Герої автоматично отримають доступні докази для поточної фази. Огляд витрачає одну варту.',
    );
  }

  function travel(routeId: string, destinationId: string) {
    const watchCost = (routes.find((route) => route.id === routeId)?.defaultWatchCost ?? 1) + (chargeExtraWatch ? 1 : 0);
    runTimeAction(
      { type: 'travel-route', routeId, toAnchorId: destinationId, chargeExtraWatch },
      watchCost,
      'Перейти до іншої точки?',
      'Перехід коштує ' + watchCost + (watchCost === 1 ? ' варту.' : ' варти.') + ' Подія в дорозі входить у цей час.',
    );
  }

  const visibleSelected = !isHiddenAnchor(selectedAnchor.id, campaign);

  return (
    <div className="map-workspace">
      <section className={'map-board panel ' + (campaign.phase === 'night' ? 'map-board-night' : 'map-board-day')}>
        <div className="map-toolbar">
          <div>
            <p className="eyebrow">PIXIJS · МАПА ДМ</p>
            <h3>Höchst · {campaign.phase === 'day' ? 'денна зміна' : 'нічний відбиток'}</h3>
          </div>
          <div className="map-tools">
            <button type="button" className={'phase-toggle ' + (campaign.phase === 'day' ? 'is-selected' : '')} aria-pressed={campaign.phase === 'day'} disabled={campaign.phase === 'day'} onClick={() => switchPhase('day')}>День</button>
            <button type="button" className={'phase-toggle ' + (campaign.phase === 'night' ? 'is-selected' : '')} aria-pressed={campaign.phase === 'night'} disabled={campaign.phase === 'night'} onClick={() => switchPhase('night')}>Ніч</button>
            <span className="map-tool-divider" />
            <button className="map-zoom-button" type="button" aria-label="Зменшити масштаб" onClick={() => applyZoom(-1)}>−</button>
            <button className="map-zoom-button" type="button" aria-label="Збільшити масштаб" onClick={() => applyZoom(1)}>+</button>
            <button className="map-zoom-button map-reset-button" type="button" onClick={resetView} title="Повернути масштаб і показати всю мапу">Вид цілком</button>
          </div>
        </div>

        {mapError
          ? <div className="map-error" role="alert">Помилка карти: {mapError}</div>
          : <div className="pixi-map-host" ref={hostRef}><span className="map-loading">{!ready ? 'Малюю карту…' : !osmBasemap ? 'Завантажую локальну карту…' : ''}</span>
            {pendingClusterChoice && <div className="map-cluster-menu" style={{ left: pendingClusterChoice.x, top: pendingClusterChoice.y }} role="dialog" aria-label="Вибір близької локації">
              <div className="map-cluster-menu-heading"><strong>Уточніть локацію</strong><button type="button" aria-label="Закрити вибір" onClick={() => setPendingClusterChoice(null)}>×</button></div>
              {pendingClusterChoice.anchorIds.map((anchorId) => {
                const anchor = anchorById.get(anchorId);
                const hidden = isHiddenAnchor(anchorId, campaign);
                return <button type="button" key={anchorId} className={selectedAnchorId === anchorId ? 'is-selected' : ''} onClick={() => { setSelectedAnchorId(anchorId); setPendingClusterChoice(null); }}><span>{hidden ? 'Прихований маршрут' : anchor?.label ?? anchorId}</span><small>{hidden ? 'Спершу відкрийте з відповідного місця' : anchor?.confidence === 'mapped' ? 'на карті' : 'вигадана сцена'}</small></button>;
              })}
            </div>}
          </div>}
        {osmError && <div className="map-error" role="status">{osmError} Потрібне перше онлайн-завантаження карти.</div>}

        <div className="map-legend" aria-label="Умовні позначення">
          <span><i className="legend-current" />Поточне місце</span>
          <span><i className="legend-node" />Локація</span>
          <span><i className="legend-transit" />Перехід</span>
          <span><i className="legend-route" />Маршрут</span>
          <span><i className="legend-fog" />Межа туману</span>
          <span><i className="legend-approximate" />Приблизне місце</span>
          <span>© OpenStreetMap contributors · ODbL 1.0</span>
        </div>
      </section>

      <aside className="map-side-column">
        {selectedNode && visibleSelected
          ? <section className="panel map-selection-panel"><NodeCard nodeId={selectedNode.id} campaign={campaign} displayPhase={campaign.phase} dispatch={dispatch} onExamine={examineSelectedNode} /></section>
          : <section className="panel map-selection-panel map-transit-panel">
            <div className="panel-heading"><div><p className="eyebrow">ВИБРАНА ТОЧКА</p><h3>{selectedAnchor.label}</h3></div>{selectedAnchor.id === campaign.currentAnchorId && <span className="map-current-badge">Зараз тут</span>}</div>
            {!visibleSelected
              ? <p className="map-note-text">Прихована точка стане видимою після відкриття відповідного маршруту.</p>
              : <>
                {(() => { const art = transitAnchors.find((anchor) => anchor.id === selectedAnchor.id)?.art; return art?.path ? <ArtImage key={art.path} path={art.path} alt={art.alt} className="transit-art-frame" tint={campaign.phase === 'night' ? 'night' : null} /> : null; })()}
                <p className="map-scene-summary">{transitAnchors.find((anchor) => anchor.id === selectedAnchor.id)?.note ?? 'Точка маршруту без окремої сцени.'}</p>
                <p className="map-coordinate-note">{selectedAnchor.confidence === 'mapped' ? 'Опорна точка з картографічного джерела' : selectedAnchor.confidence === 'approximate' ? 'Приблизна прив’язка' : 'Вигадана зона'}{selectedAnchor.sourceUrl && <> · <a href={selectedAnchor.sourceUrl} target="_blank" rel="noreferrer">джерело точки</a></>}</p>
                <p className="map-coordinate-mono">{selectedAnchor.latitude.toFixed(5)}° N · {selectedAnchor.longitude.toFixed(5)}° E</p>
              </>}
          </section>}

        <section className="panel map-routes-panel">
          <div className="panel-heading"><div><p className="eyebrow">МАРШРУТИ З ПОТОЧНОЇ ТОЧКИ</p><h3>{currentAnchor?.label ?? 'Проміжний перехід'}</h3></div></div>
          <label className="extra-watch-toggle"><input type="checkbox" checked={chargeExtraWatch} onChange={(event) => setChargeExtraWatch(event.target.checked)} /><span>Додати варту, якщо перехід затягнувся</span></label>
          <div className="map-route-list">
            {outgoingRoutes.length === 0 && hiddenRoutes.length === 0 && <p className="empty-state">Звідси немає доступних маршрутів.</p>}
            {outgoingRoutes.map((route) => {
              const destinationId = route.from === campaign.currentAnchorId ? route.to : route.from;
              const destination = anchorById.get(destinationId);
              const isBlocked = campaign.blockedRouteIds.includes(route.id);
              return (
                <article className={'map-route-card ' + (isBlocked ? 'is-route-blocked' : '')} key={route.id}>
                  <div className="map-route-card-copy"><strong>{destination?.label ?? route.label}</strong><span>{isBlocked && crossingRouteIds.includes(route.id) ? 'Колії закриті, доки герої не спинять поїзд-привид на вокзалі. Не відчиняй вручну без потреби.' : campaign.phase === 'day' ? route.dayNote : route.nightNote}</span></div>
                  <div className="map-route-actions">
                    <button className="secondary-button" type="button" disabled={isBlocked} onClick={() => travel(route.id, destinationId)}>Перейти · {route.defaultWatchCost + (chargeExtraWatch ? 1 : 0) === 0 ? 'поруч' : route.defaultWatchCost + (chargeExtraWatch ? 1 : 0) + (route.defaultWatchCost + (chargeExtraWatch ? 1 : 0) === 1 ? ' варта' : ' варти')}</button>
                    <button className="route-status-button" type="button" onClick={() => dispatch({ type: 'set-route-blocked', routeId: route.id, blocked: !isBlocked })}>{isBlocked ? 'Відкрити' : 'Закрити'}</button>
                    {route.access === 'hidden' && <button className="inline-undo-button" type="button" onClick={() => dispatch({ type: 'hide-route', routeId: route.id })}>Сховати знову</button>}
                  </div>
                </article>
              );
            })}
            {hiddenRoutes.map((route) => <article className="map-route-card is-hidden-route" key={route.id}>
              <div className="map-route-card-copy"><strong>Прихований маршрут</strong><span>Видимий лише ДМ · {route.label}</span></div>
              <button className="secondary-button" type="button" onClick={() => dispatch({ type: 'reveal-route', routeId: route.id })}>Відкрити маршрут</button>
            </article>)}
          </div>
        </section>
      </aside>

      <section className="panel map-index-panel">
        <div className="map-index-heading"><div><p className="eyebrow">ІНДЕКС КАРТИ</p><h3>Місця й переходи</h3></div>
          <label className="extra-watch-toggle"><input type="checkbox" checked={showTransitLabels} onChange={(event) => setShowTransitLabels(event.target.checked)} /><span>Підписати точки переходів на мапі</span></label>
        </div>
        <div className="map-anchor-list">
          {availableAnchors.map((anchor) => {
            const visited = campaign.nodeProgress[anchor.id]?.dayVisited || campaign.nodeProgress[anchor.id]?.nightVisited;
            const position = getMapPoint(anchor.id);
            return <button type="button" className={'map-anchor-button ' + (selectedAnchorId === anchor.id ? 'is-selected' : '') + (anchor.id === campaign.currentAnchorId ? ' is-current' : '')} key={anchor.id} onClick={() => setSelectedAnchorId(anchor.id)}>
              <span className={anchor.isTransit ? 'anchor-kind-dot is-transit' : 'anchor-kind-dot'} aria-hidden="true" />
              <span className="map-anchor-label">{anchor.label}</span>
              {visited && <span className="anchor-visited">Відвідано</span>}
              {position && <span className="map-anchor-quality">{anchor.confidence === 'mapped' ? '●' : anchor.confidence === 'approximate' ? '≈' : '✳'}</span>}
            </button>;
          })}
        </div>
        <p className="map-caveat">Підкладка показує реальні об’єкти OpenStreetMap. Ігрові маршрути, переходи й туман накладені окремо; близькі сцени зібрані в кластери, щоб їх можна було вибрати без зсуву з реальних будівель. Це мапа пригоди, не навігатор. Приблизних точок: {mapCoordinateNotes.approximateCount}; фінальне промислове ядро вигадане.</p>
        <p className="osm-credit">Опорні картографічні дані: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© учасники OpenStreetMap</a>.</p>
      </section>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.title ?? ''}
        message={pendingAction?.message ?? ''}
        confirmLabel="Підтвердити"
        onConfirm={() => { if (pendingAction) dispatch(pendingAction.action); setPendingAction(null); }}
        onClose={() => setPendingAction(null)}
      />
    </div>
  );
}

function isHiddenAnchor(anchorId: string, campaign: CampaignState) {
  const hidden = routes.filter((route) => route.access === 'hidden' && route.to === anchorId);
  /* The dungeons also have an open entrance, so a secret way in does not hide them. */
  const open = routes.some((route) => route.access !== 'hidden' && (route.to === anchorId || route.from === anchorId));
  return hidden.length > 0 && !open && hidden.every((route) => !campaign.revealedRouteIds.includes(route.id));
}

function drawBackground(world: Container, phase: CampaignState['phase'], features: readonly OsmFeature[]) {
  const night = phase === 'night';
  const palette = night
    ? { base: 0x1c2526, park: 0x273b35, cemetery: 0x2d3a33, school: 0x303535, station: 0x414745, historic: 0x39362f, block: 0x29302f, roadEdge: 0x202827, road: 0x68706b, mainRoad: 0x8b9189, footpath: 0x59665f, water: 0x233d50, rail: 0xc0bda9, fog: 0xa4b8ad, label: 0xb7c5b9, industrial: 0x463237 }
    : { base: 0xe7e5d9, park: 0xb4c9a7, cemetery: 0xa8baa0, school: 0xd4d0c1, station: 0xc3c4bd, historic: 0xd9cfb8, block: 0xf1eee4, roadEdge: 0xf8f6ec, road: 0xc9c8bd, mainRoad: 0xf2d88f, footpath: 0x8ea18b, water: 0x91b6c1, rail: 0x5d625f, fog: 0x78877d, label: 0x59685e, industrial: 0xc6c1b2 };
  const base = new Graphics().rect(0, 0, mapCanvasSize.width, mapCanvasSize.height).fill(palette.base);
  world.addChild(base);

  const areaColors: Partial<Record<OsmFeatureKind, number>> = {
    water: palette.water, green: palette.park, cemetery: palette.cemetery, industrial: palette.industrial,
    school: palette.school, station: palette.station, historic: palette.historic,
  };
  for (const [kind, color] of Object.entries(areaColors) as Array<[OsmFeatureKind, number]>) {
    const graphic = new Graphics();
    for (const feature of features.filter((entry) => entry.kind === kind)) {
      for (const ring of osmFeatureRings(feature)) {
        const points = ring.flatMap((position) => {
          const point = osmPositionToScreen(position);
          return [point.x, point.y];
        });
        if (points.length < 6) continue;
        graphic.poly(points).fill({ color, alpha: kind === 'water' ? 0.9 : 0.72 })
          .stroke({ color: night ? 0x87938b : 0x888c7f, alpha: 0.38, width: 1 });
      }
    }
    world.addChild(graphic);
  }

  const buildings = new Graphics();
  for (const feature of features.filter((entry) => entry.kind === 'building')) {
    for (const ring of osmFeatureRings(feature)) {
      const points = ring.flatMap((position) => {
        const point = osmPositionToScreen(position);
        return [point.x, point.y];
      });
      if (points.length < 6) continue;
      buildings.poly(points).fill({ color: palette.block, alpha: 0.9 })
        .stroke({ color: night ? 0x64716a : 0x969286, alpha: 0.54, width: 0.72 });
    }
  }
  world.addChild(buildings);

  const roads = features.filter((feature) => feature.kind === 'road');
  const roadEdges = new Graphics();
  const roadSurfaces = new Graphics();
  for (const feature of roads) {
    const roadClass = osmRoadClass(feature);
    const width = osmRoadWidth(feature);
    for (const line of osmFeatureLines(feature)) {
      const points = line.map(osmPositionToScreen);
      strokeGeoPoints(roadEdges, points, width + (roadClass === 'path' ? 0.55 : 1.1), palette.roadEdge, 0.92);
      strokeGeoPoints(roadSurfaces, points, width, roadClass === 'major' ? palette.mainRoad : roadClass === 'path' ? palette.footpath : palette.road, roadClass === 'path' ? 0.8 : 1);
    }
  }
  world.addChild(roadEdges, roadSurfaces);

  const railwayFeatures = features.filter((feature) => feature.kind === 'rail');
  const railCorridors = new Graphics();
  const tracks = new Graphics();
  const sleepers = new Graphics();
  for (const feature of railwayFeatures) {
    for (const line of osmFeatureLines(feature)) {
      const points = line.map(osmPositionToScreen);
      strokeGeoPoints(railCorridors, points, feature.properties.railway === 'tram' ? 4 : 9, night ? 0x202727 : 0xa5a69e, 0.98);
      strokeGeoPoints(tracks, points, feature.properties.railway === 'tram' ? 1.4 : 2, palette.rail, 0.96);
      if (feature.properties.railway === 'rail') {
        for (const [x1, y1, x2, y2] of railwaySleepers(points, 21, 4)) sleepers.moveTo(x1, y1).lineTo(x2, y2);
      }
    }
  }
  world.addChild(railCorridors, tracks);
  sleepers.stroke({ color: palette.rail, alpha: 0.35, width: 0.8 });
  world.addChild(sleepers);

  const waterways = new Graphics();
  for (const feature of features.filter((entry) => entry.kind === 'stream')) {
    const width = feature.properties.waterway === 'river' ? 5.2 : feature.properties.waterway === 'canal' ? 3 : 1.6;
    for (const line of osmFeatureLines(feature)) {
      strokeGeoPoints(waterways, line.map(osmPositionToScreen), width, night ? 0x426a78 : 0x75aeb9, 0.94);
    }
  }
  world.addChild(waterways);

  for (const roadLabel of osmRoadLabels(features)) {
    const label = mapText(roadLabel.name.toLocaleUpperCase('de-DE'), roadLabel.x, roadLabel.y, palette.label, 6.5);
    label.anchor.set(0.5);
    label.rotation = roadLabel.angle * Math.PI / 180;
    label.alpha = 0.76;
    world.addChild(label);
  }

  const seenLabels = new Set<string>();
  for (const feature of features.filter((entry) => ['green', 'cemetery', 'industrial', 'historic', 'station', 'water'].includes(entry.kind) && typeof entry.properties.name === 'string')) {
    const name = String(feature.properties.name).trim();
    if (!name || seenLabels.has(name)) continue;
    seenLabels.add(name);
    const point = getFeatureLabelPoint(feature);
    if (!point) continue;
    const label = mapText(name.toLocaleUpperCase('de-DE'), point.x, point.y, palette.label, 7);
    label.anchor.set(0.5);
    label.alpha = 0.82;
    world.addChild(label);
  }

  const boundary = new Graphics();
  strokeGeoPoints(boundary, fogBoundary.map(getMapPointForCoordinates), 3, palette.fog, night ? 0.7 : 0.52, true);
  world.addChild(boundary);
  const fogLabelPoint = getMapPointForCoordinates([50.109, 8.525]);
  const fogLabel = mapText('ТУМАН · МЕЖА РАЙОНУ', fogLabelPoint.x, fogLabelPoint.y, palette.fog, 8);
  fogLabel.alpha = 0.9;
  world.addChild(fogLabel);

  world.addChild(mapText('HÖCHST · ЛОКАЛЬНІ ДАНІ OSM', 26, 22, palette.label, 12));
  const credit = mapText('© OpenStreetMap contributors · ODbL 1.0', mapCanvasSize.width - 22, mapCanvasSize.height - 16, palette.label, 7);
  credit.anchor.set(1, 0.5);
  credit.alpha = 0.8;
  world.addChild(credit);
  if (night) {
    const core = getMapPoint('industrial-core');
    const gleam = new Graphics().circle(core?.x ?? 200, core?.y ?? 500, 70).fill({ color: 0xd8785c, alpha: 0.11 });
    gleam.blendMode = 'screen';
    world.addChild(gleam);
  }
}

function strokeGeoPoints(graphics: Graphics, points: readonly { x: number; y: number }[], width: number, color: number, alpha: number, dashed = false) {
  if (points.length < 2) return;
  if (dashed) {
    for (let index = 0; index < points.length - 1; index += 1) {
      const start = points[index];
      const end = points[index + 1];
      const distance = Math.hypot(end.x - start.x, end.y - start.y);
      for (let offset = 0; offset < distance; offset += 20) {
        const finish = Math.min(offset + 12, distance);
        graphics.moveTo(start.x + (end.x - start.x) * offset / distance, start.y + (end.y - start.y) * offset / distance)
          .lineTo(start.x + (end.x - start.x) * finish / distance, start.y + (end.y - start.y) * finish / distance);
      }
    }
  } else {
    graphics.moveTo(points[0].x, points[0].y);
    for (const point of points.slice(1)) graphics.lineTo(point.x, point.y);
  }
  graphics.stroke({ color, alpha, width, cap: 'round', join: 'round' });
}

function getFeatureLabelPoint(feature: OsmFeature) {
  const point = osmFeaturePoint(feature);
  if (point) return osmPositionToScreen(point);
  const line = osmFeatureLines(feature)[0];
  if (line?.length) return osmPositionToScreen(line[Math.floor(line.length / 2)]);
  const ring = osmFeatureRings(feature)[0];
  if (!ring?.length) return null;
  const openRing = ring.length > 1 && ring[0][0] === ring.at(-1)?.[0] && ring[0][1] === ring.at(-1)?.[1] ? ring.slice(0, -1) : ring;
  const center: readonly [number, number] = [
    openRing.reduce((sum, position) => sum + position[0], 0) / openRing.length,
    openRing.reduce((sum, position) => sum + position[1], 0) / openRing.length,
  ];
  return osmPositionToScreen(center);
}

function drawRoutes(world: Container, campaign: CampaignState) {
  const graphics = new Graphics();
  for (const route of routes) {
    if (route.access === 'hidden' && !campaign.revealedRouteIds.includes(route.id)) continue;
    const routePoints = gameRouteGeometries[route.id]?.map(getMapPointForCoordinates);
    const points = routePoints ?? [getMapPoint(route.from), getMapPoint(route.to)].filter((point): point is { x: number; y: number } => point !== null);
    if (points.length < 2) continue;
    const blocked = campaign.blockedRouteIds.includes(route.id);
    const isConnected = route.from === campaign.currentAnchorId || route.to === campaign.currentAnchorId;
    if (blocked) {
      strokeGeoPoints(graphics, points, 4, 0xb85e50, 0.92, true);
    } else {
      strokeGeoPoints(graphics, points, isConnected ? 4 : 2, isConnected ? 0xd5ad66 : campaign.phase === 'night' ? 0x87aaa2 : 0x738a78, isConnected ? 0.92 : 0.46, route.access === 'conditional');
      if (route.access === 'hidden') {
        strokeGeoPoints(graphics, points, 2, 0xd89a75, 0.8, true);
      }
    }
  }
  world.addChild(graphics);
}

function drawAnchors(world: Container, campaign: CampaignState, selectedAnchorId: string, onSelect: (id: string) => void, showTransitLabels: boolean, onSelectCluster: (cluster: MapMarkerCluster, x: number, y: number) => void) {
  const clusteredIds = new Set(mapMarkerClusters.flatMap((cluster) => cluster.nodeIds));
  for (const anchor of mapAnchors) {
    if (clusteredIds.has(anchor.id)) continue;
    if (isHiddenAnchor(anchor.id, campaign)) continue;
    const point = getMapPoint(anchor.id);
    if (!point) continue;
    const node = nodes.find((candidate) => candidate.id === anchor.id);
    const color = node ? kindColors[node.kind] : 0xb9c7bd;
    const isCurrent = anchor.id === campaign.currentAnchorId;
    const isSelected = anchor.id === selectedAnchorId;
    const visited = Boolean(campaign.nodeProgress[anchor.id]?.dayVisited || campaign.nodeProgress[anchor.id]?.nightVisited);
    const marker = new Container();
    marker.x = point.x;
    marker.y = point.y;
    marker.eventMode = 'static';
    marker.cursor = 'pointer';
    marker.hitArea = new Circle(0, 0, anchor.isTransit ? 18 : 20);
    marker.on('pointertap', () => onSelect(anchor.id));
    const art = new Graphics();
    if (isCurrent) art.circle(0, 0, 18).fill({ color: 0xd7825d, alpha: 0.17 }).stroke({ color: 0xd7825d, alpha: 0.9, width: 2 });
    if (isSelected && !isCurrent) art.circle(0, 0, 17).stroke({ color: 0xead7a4, alpha: 0.95, width: 2 });
    if (anchor.isTransit) {
      art.poly([0, -8, 8, 0, 0, 8, -8, 0]).fill({ color, alpha: isCurrent ? 1 : 0.9 }).stroke({ color: 0x1b2724, alpha: 0.95, width: 2 });
    } else {
      art.circle(0, 0, isCurrent ? 9 : 7).fill({ color, alpha: isCurrent || visited ? 1 : 0.88 }).stroke({ color: campaign.phase === 'night' ? 0x1a2927 : 0xf0ead8, alpha: 0.96, width: 2 });
    }
    if (anchor.confidence !== 'mapped') drawDashedRing(art, anchor.isTransit ? 12 : 12.5, campaign.phase === 'night' ? 0xd7d0b4 : 0x3a463f);
    if (visited) art.circle(10, -10, 3).fill(0x9bc394);
    marker.addChild(art);
    world.addChild(marker);

    const showLabel = (!anchor.isTransit && majorNodeIds.has(anchor.id)) || isCurrent || isSelected || (anchor.isTransit && showTransitLabels);
    if (showLabel) {
      const placement = labelPlacements[anchor.id] ?? { x: 13, y: -20, anchorX: 0 };
      const label = mapText(anchor.label, placement.x, placement.y, campaign.phase === 'night' ? 0xe1e7d8 : 0x25332d, 11);
      label.anchor.set(placement.anchorX, 0);
      label.style.stroke = { color: campaign.phase === 'night' ? 0x182523 : 0xe1ddc8, width: 4 };
      marker.addChild(label);
    }
  }
  for (const cluster of mapMarkerClusters) {
    const point = getMapPointForCoordinates([cluster.latitude, cluster.longitude]);
    const isSelected = cluster.nodeIds.includes(selectedAnchorId);
    const marker = new Container();
    marker.x = point.x;
    marker.y = point.y;
    marker.eventMode = 'static';
    marker.cursor = 'pointer';
    marker.hitArea = new Circle(0, 0, cluster.radius);
    marker.on('pointertap', () => onSelectCluster(cluster, point.x, point.y));
    const art = new Graphics()
      .circle(0, 0, isSelected ? 12 : 10)
      .fill({ color: cluster.id === 'schloss-cluster' ? 0xd8b99a : 0xe0cba8, alpha: 0.95 })
      .stroke({ color: campaign.phase === 'night' ? 0xf0ead8 : 0x26332e, alpha: 0.96, width: 2 });
    marker.addChild(art);
    const count = mapText(String(cluster.nodeIds.length), 0, 0, 0x26332e, 10);
    count.anchor.set(0.5);
    marker.addChild(count);
    world.addChild(marker);
  }
}

function mapText(text: string, x: number, y: number, fill: number, fontSize: number) {
  const label = new Text({
    text,
    style: { fill, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize, fontWeight: '600', letterSpacing: 0.4 },
  });
  label.x = x;
  label.y = y;
  return label;
}

