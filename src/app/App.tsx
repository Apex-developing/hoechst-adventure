import { useMemo, useState } from 'react';
import { navItems, type AppSection } from './navigation';
import { adventureContentSummary } from '../content/adventure';
import { useCampaign } from '../storage/campaign-provider';
import { isSafeRest, watches, type CampaignAction, type CampaignState } from '../features/campaign/campaign-state';
import { nodes } from '../content/adventure/nodes';
import { CampaignManager } from '../features/campaign/CampaignManager';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ChangeToast, HistoryControls } from '../components/HistoryControls';
import { MapView } from '../features/map/MapView';
import { GuideView } from '../features/guide/GuideView';
import { LocationsView } from '../features/locations/LocationsView';
import { EncounterBrowser } from '../features/encounters/EncounterBrowser';
import { CharactersWorkspace } from '../features/characters/CharactersWorkspace';
import { JournalView } from '../features/journal/JournalView';
import { PrintStudio } from '../features/print/PrintStudio';
import { usePwaStatus } from './use-pwa-status';
import { getMapPoint, mapAnchors, mapCanvasSize } from '../features/map/map-layout';
import { featurePath, osmRoadClass, useOsmBasemap } from '../features/map/osm-basemap';

function App() {
  const [section, setSection] = useState<AppSection>('guide');
  const { campaign, dispatch, loading, saving, saveError } = useCampaign();
  const { supported: serviceWorkerSupported, offlineReady, needRefresh, registrationError, applyUpdate, dismissUpdate } = usePwaStatus();
  const [showCampaignManager, setShowCampaignManager] = useState(false);
  const currentWatch = watches[campaign.watchIndex];
  const visitedNodes = Object.keys(campaign.nodeProgress).filter((nodeId) => campaign.nodeProgress[nodeId].dayVisited || campaign.nodeProgress[nodeId].nightVisited).length;

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Розділи помічника ДМ">
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true">✳</div>
          <div>
            <p className="eyebrow">ПОМІЧНИК ДМ</p>
            <h1>Höchst<br />adventure</h1>
          </div>
        </div>

        <nav className="primary-nav">
          {navItems.map((item) => (
            <button
              className={'nav-item ' + (section === item.id ? 'is-active ' : '') + (item.id === 'guide' ? 'is-guide' : '')}
              key={item.id}
              onClick={() => setSection(item.id)}
              type="button"
              aria-current={section === item.id ? 'page' : undefined}
            >
              <span className="nav-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <span className="offline-indicator" title={!serviceWorkerSupported ? 'Офлайн-режим перевіряється лише у production/PWA версії.' : offlineReady ? 'Після першого завантаження app shell і локальні ресурси доступні офлайн.' : registrationError ? 'Service worker не вдалося зареєструвати.' : 'Для офлайн-режиму спершу відкрийте розгорнуту версію з мережею.'}><i className={offlineReady ? 'is-ready' : ''} />{offlineReady ? 'Офлайн-кеш готовий' : 'Дані локальні'}</span>
          <span className="version-label">Прототип · 0.1</span>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div>
            <p className="eyebrow">КАМПАНІЯ · {campaign.mode === 'solo' ? 'СОЛО' : 'ГРУПОВА ГРА'}</p>
            <h2>{navItems.find((item) => item.id === section)?.label}</h2>
          </div>
          <div className="topbar-state">
            <HistoryControls />
            <button className="campaign-button" type="button" onClick={() => setShowCampaignManager(true)} aria-label="Відкрити список кампаній">
              <span className="campaign-button-label">{campaign.title}</span><span aria-hidden="true">⌄</span>
            </button>
            <span className="phase-chip" title={campaign.phaseOverride ? 'Фазу сцени вручну перемкнув ДМ' : undefined}>
              <i /> {campaign.phase === 'night' ? 'Ніч' : 'День'} · {currentWatch.label}{campaign.phaseOverride ? ' · ручний вибір' : ''}
            </span>
            <span className="save-state" role="status">{loading ? 'Завантаження кампанії…' : saveError ?? 'Збережено локально'}</span>
          </div>
        </header>

        <section className="content-area" aria-live="polite">
          {needRefresh && <aside className="pwa-update-banner" role="alert">
            <div><p className="eyebrow">ДОСТУПНЕ ОНОВЛЕННЯ</p><strong>Нова версія помічника готова.</strong>
              {loading || saving ? <span>Завершую локальне збереження кампанії…</span>
                : saveError ? <span>Є помилка збереження: спершу експортуйте кампанію або відновіть локальне збереження.</span>
                  : section === 'characters' ? <span>Перед оновленням збережіть чернетки аркуша або вийдіть із режиму редагування персонажів.</span>
                    : <span>Кампанія збережена. Оновлення перезавантажить додаток.</span>}
            </div>
            <div className="pwa-update-actions"><button type="button" className="primary-button" disabled={loading || saving || Boolean(saveError) || section === 'characters'} onClick={() => applyUpdate()}>Оновити</button><button type="button" className="secondary-button" onClick={dismissUpdate}>Пізніше</button></div>
          </aside>}
          {loading
            ? <section className="loading-panel panel" role="status">Відкриваю локальну кампанію…</section>
            : section === 'guide'
              ? <GuideView campaign={campaign} dispatch={dispatch} onOpenMap={() => setSection('map')} onOpenPrint={() => setSection('print')} onOpenSheets={() => setSection('characters')} onOpenCampaigns={() => setShowCampaignManager(true)} />
            : section === 'table'
              ? <SessionDashboard campaign={campaign} visitedNodes={visitedNodes} onOpenMap={() => setSection('map')} />
              : section === 'map'
                ? <MapView campaign={campaign} dispatch={dispatch} />
              : section === 'locations'
                ? <LocationsView campaign={campaign} dispatch={dispatch} onOpenMap={() => setSection('map')} />
              : section === 'events'
                ? <EncounterBrowser campaign={campaign} dispatch={dispatch} />
              : section === 'characters'
                ? <CharactersWorkspace campaign={campaign} dispatch={dispatch} />
              : section === 'journal'
                ? <JournalView campaign={campaign} dispatch={dispatch} />
              : section === 'print'
                ? <PrintStudio />
              : <SectionPlaceholder section={section} />}
        </section>
      </main>
      {showCampaignManager && <CampaignManager onClose={() => setShowCampaignManager(false)} />}
      {!loading && <ChangeToast />}
    </div>
  );
}

function SessionDashboard({ campaign, visitedNodes, onOpenMap }: { campaign: CampaignState; visitedNodes: number; onOpenMap: () => void }) {
  const { dispatch } = useCampaign();
  const { basemap: previewBasemap } = useOsmBasemap();
  const [pendingClockAction, setPendingClockAction] = useState<{ action: CampaignAction; title: string; message: string } | null>(null);
  const isSafeRestLocation = isSafeRest(campaign);

  function moveWatch(direction: -1 | 1) {
    const targetIndex = ((campaign.watchIndex + direction + 6) % 6) as 0 | 1 | 2 | 3 | 4 | 5;
    const nextPhase = watches[targetIndex].phase;
    const action: CampaignAction = { type: 'move-watch', direction };
    if (nextPhase !== campaign.phase) {
      setPendingClockAction({
        action,
        title: 'Змінити фазу сцени?',
        message: 'Наступна варта змінить опис із ' + (campaign.phase === 'day' ? 'дня на ніч' : 'ночі на день') + '. Підтвердити перехід часу?',
      });
    } else {
      dispatch(action);
    }
  }

  function rest(kind: 'short-rest' | 'long-rest') {
    if (!isSafeRestLocation) return;
    const watchCount = kind === 'short-rest' ? 1 : 3;
    const action: CampaignAction = { type: kind };
    const targetIndex = (campaign.watchIndex + watchCount) % 6;
    const crossesPhase = watches[targetIndex].phase !== campaign.phase;
    if (crossesPhase) {
      setPendingClockAction({
        action,
        title: kind === 'long-rest' ? 'Провести довгий відпочинок?' : 'Завершити короткий перепочинок?',
        message: 'За цей час район перейде з ' + (campaign.phase === 'day' ? 'дня в ніч' : 'ночі в день') + '. Час відпочинку буде списано.',
      });
    } else {
      dispatch(action);
    }
  }

  function setManualPhase(phase: 'day' | 'night') {
    const action: CampaignAction = { type: 'set-phase', phase };
    setPendingClockAction({
      action,
      title: 'Перемкнути опис сцени?',
      message: 'Годинник залишиться на поточній варті, а описи місць тимчасово перемкнуться на ' + (phase === 'day' ? 'день' : 'ніч') + '.',
    });
  }

  function changeThreat(delta: -1 | 1) {
    dispatch({ type: 'set-threat', threat: campaign.threat + delta });
  }

  const previewColors = campaign.phase === 'night'
    ? { water: '#29495a', park: '#283e37', cemetery: '#303b34', industrial: '#423438', school: '#303637', station: '#414744', historic: '#39372f', block: '#282f2e', road: '#59635e', roadEdge: '#202827', major: '#626b65' }
    : { water: '#9ebfc7', park: '#b7cba9', cemetery: '#aabda1', industrial: '#c3c0b3', school: '#d7d2c3', station: '#c1c3bd', historic: '#dbd0b9', block: '#f1eee4', road: '#bfc0b6', roadEdge: '#f8f6ec', major: '#eed58f' };
  const previewPaths = useMemo(() => {
    const features = previewBasemap?.features ?? [];
    const pathFor = (predicate: (feature: (typeof features)[number]) => boolean) => features.filter(predicate).flatMap((feature) => {
      const path = featurePath(feature);
      return path.type === 'point' ? [] : [path.d];
    }).join(' ');
    return {
      water: pathFor((feature) => feature.kind === 'water'),
      green: pathFor((feature) => feature.kind === 'green'),
      cemetery: pathFor((feature) => feature.kind === 'cemetery'),
      industrial: pathFor((feature) => feature.kind === 'industrial'),
      school: pathFor((feature) => feature.kind === 'school'),
      station: pathFor((feature) => feature.kind === 'station'),
      historic: pathFor((feature) => feature.kind === 'historic'),
      buildings: pathFor((feature) => feature.kind === 'building'),
      rail: pathFor((feature) => feature.kind === 'rail'),
      streams: pathFor((feature) => feature.kind === 'stream'),
      roads: {
        major: pathFor((feature) => feature.kind === 'road' && osmRoadClass(feature) === 'major'),
        street: pathFor((feature) => feature.kind === 'road' && osmRoadClass(feature) === 'street'),
        local: pathFor((feature) => feature.kind === 'road' && osmRoadClass(feature) === 'local'),
        path: pathFor((feature) => feature.kind === 'road' && osmRoadClass(feature) === 'path'),
      },
    };
  }, [previewBasemap]);
  const importantAnchorIds = new Set(['home-base', 'tennis-club', 'police-station', 'leibnizschule', 'hoechst-bahnhof', 'altstadt-gateway', 'justinuskirche', 'schloss-upper', 'stadtpark', 'friedhof-hoechst', 'industrial-edge']);

  return (
    <div className="dashboard-grid">
      <section className="hero-panel panel">
        <div className="hero-copy">
          <p className="eyebrow">АКТИВНА ПРИГОДА</p>
          <h3>Поки Höchst<br /><em>не прокинувся</em></h3>
          <p className="hero-description">Герої прокинулися від дзвону. Наступний крок — зібратися на базі та обрати першу вилазку.</p>
          <button className="primary-button" onClick={onOpenMap} type="button">Відкрити мапу <span aria-hidden="true">↗</span></button>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="moon" />
          <div className="art-tower tower-one" />
          <div className="art-tower tower-two" />
          <div className="art-roof roof-one" />
          <div className="art-roof roof-two" />
          <div className="art-line line-one" />
          <div className="art-line line-two" />
          <span className="art-caption">50° 06′ N · 8° 32′ E</span>
        </div>
      </section>

      <section className="panel clock-panel">
        <div className="panel-heading">
          <div><p className="eyebrow">ЧАС</p><h3>Вартовий годинник</h3></div>
          <span className="quiet-badge">ручне керування</span>
        </div>
        <div className="watch-track" aria-label={'Поточна варта: ' + watches[campaign.watchIndex].label}>
          {watches.map((watch, index) => {
            const statusClass = index === campaign.watchIndex ? 'is-current' : index < campaign.watchIndex ? 'is-past' : '';
            return (
              <div className={'watch-segment ' + statusClass} key={watch.label} aria-current={index === campaign.watchIndex ? 'step' : undefined}>
                <span className="watch-dot" />
                <span>{watch.label}</span>
              </div>
            );
          })}
        </div>
        <div className="watch-controls">
          <button className="secondary-button" type="button" onClick={() => moveWatch(-1)}>← Попередня</button>
          <button className="secondary-button" type="button" onClick={() => moveWatch(1)}>Наступна варта →</button>
        </div>
        <div className="phase-controls" aria-label="Ручне перемикання опису">
          <span>Опис сцени:</span>
          <button className={'phase-toggle ' + (campaign.phase === 'day' ? 'is-selected' : '')} type="button" aria-pressed={campaign.phase === 'day'} disabled={campaign.phase === 'day'} onClick={() => setManualPhase('day')}>День</button>
          <button className={'phase-toggle ' + (campaign.phase === 'night' ? 'is-selected' : '')} type="button" aria-pressed={campaign.phase === 'night'} disabled={campaign.phase === 'night'} onClick={() => setManualPhase('night')}>Ніч</button>
        </div>
        <div className="rest-controls">
          <button className="rest-button" type="button" disabled={!isSafeRestLocation} onClick={() => rest('short-rest')}>Короткий перепочинок · 1 варта</button>
          <button className="rest-button" type="button" disabled={!isSafeRestLocation} onClick={() => rest('long-rest')}>Довгий відпочинок · 3 варти</button>
          <span>{isSafeRestLocation ? 'Безпечне місце для відпочинку' : 'Для відпочинку поверніться на базу або до доглядача'}</span>
        </div>
        <div className="clock-footer"><span>Перехід коштує 1 варту, між сусідніми місцями безкоштовно</span><span className="text-button">ДМ може додати ще одну варту <b>·</b></span></div>
      </section>

      <section className="panel map-teaser">
        <div className="panel-heading">
          <div><p className="eyebrow">ЛОКАЦІЇ</p><h3>Мапа місць</h3></div>
          <button className="icon-button" onClick={onOpenMap} type="button" aria-label="Відкрити мапу">↗</button>
        </div>
        <div className="mini-map" role="img" aria-label="Фрагмент географічної основи Höchst: залізниця, річки, вулиці та ключові місця">
          <svg viewBox={`0 180 ${mapCanvasSize.width} 430`} preserveAspectRatio="xMidYMid slice" role="img" aria-hidden="true">
            <rect x="0" y="0" width={mapCanvasSize.width} height={mapCanvasSize.height} fill={campaign.phase === 'night' ? '#1c2526' : '#e7e5d9'} />
            {(['water', 'green', 'cemetery', 'industrial', 'school', 'station', 'historic'] as const).map((kind) => <path key={kind} d={previewPaths[kind]} fill={previewColors[kind === 'green' ? 'park' : kind]} stroke={campaign.phase === 'night' ? '#66736b' : '#a2a295'} strokeWidth="1" fillRule="evenodd" />)}
            <path d={previewPaths.buildings} fill={previewColors.block} stroke={campaign.phase === 'night' ? '#66736b' : '#a2a295'} strokeWidth=".7" fillRule="evenodd" />
            <path d={previewPaths.rail} fill="none" stroke={campaign.phase === 'night' ? '#202727' : '#a5a69e'} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
            <path d={previewPaths.rail} fill="none" stroke={campaign.phase === 'night' ? '#c0bda9' : '#626762'} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            {(['major', 'street', 'local', 'path'] as const).map((roadClass) => <g key={roadClass}>
              <path d={previewPaths.roads[roadClass]} fill="none" stroke={previewColors.roadEdge} strokeWidth={roadClass === 'major' ? 6.8 : roadClass === 'street' ? 5.2 : roadClass === 'local' ? 3.8 : 2} strokeLinecap="round" strokeLinejoin="round" />
              <path d={previewPaths.roads[roadClass]} fill="none" stroke={roadClass === 'major' ? previewColors.major : roadClass === 'path' ? previewColors.road : previewColors.road} strokeWidth={roadClass === 'major' ? 5.6 : roadClass === 'street' ? 4 : roadClass === 'local' ? 2.8 : 1.4} strokeLinecap="round" strokeLinejoin="round" />
            </g>)}
            <path d={previewPaths.streams} fill="none" stroke={previewColors.water} strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round" />
            {mapAnchors.filter((anchor) => importantAnchorIds.has(anchor.id)).map((anchor) => {
              const point = getMapPoint(anchor.id);
              if (!point) return null;
              const current = anchor.id === campaign.currentAnchorId;
              return <g key={anchor.id}><circle cx={point.x} cy={point.y} r={current ? 8 : 5} fill={current ? '#d77957' : '#d6bd7f'} stroke="#f1eee4" strokeWidth="2" /><title>{anchor.label}</title></g>;
            })}
            <text x="24" y="225" fill={campaign.phase === 'night' ? '#e5ddd1' : '#39463d'} fontSize="16" fontFamily="system-ui" fontWeight="700">HÖCHST · {campaign.phase === 'night' ? 'NACHT' : 'STADTPLAN'}</text>
          </svg>
          <span className="map-note">© OpenStreetMap contributors · ODbL 1.0</span>
        </div>
        <div className="map-footer"><span>{adventureContentSummary.nodeCount} місць · {adventureContentSummary.routeCount} маршрутів</span><button className="text-button" onClick={onOpenMap} type="button">Вся мапа <b>→</b></button></div>
      </section>

      <section className="panel quick-stats">
        <div className="panel-heading"><div><p className="eyebrow">СТАН СЕСІЇ</p><h3>Швидкий огляд</h3></div>
          <div className="threat-controls" aria-label="Керування нічною загрозою">
            <button type="button" aria-label="Зменшити загрозу" disabled={campaign.threat === 0} onClick={() => changeThreat(-1)}>−</button>
            <span className="risk-pill">Загроза {campaign.threat}</span>
            <button type="button" aria-label="Збільшити загрозу" disabled={campaign.threat === 4} onClick={() => changeThreat(1)}>+</button>
          </div>
        </div>
        <div className="stats-row">
          <div><strong>{campaign.knownClueIds.length}</strong><span>доказів</span></div>
          <div><strong>{visitedNodes}</strong><span>місць відвідано</span></div>
          <div><strong>{nodes.find((node) => node.id === campaign.currentAnchorId)?.mapLabel ?? 'Перехід'}</strong><span>поточна точка</span></div>
        </div>
        <p className="hint-text">Стан пригоди зберігається на цьому пристрої. Подія під час переходу входить у варту; за затримки ДМ може додати ще одну.</p>
      </section>

      <details className="panel dm-quick-guide">
        <summary><span><span className="eyebrow">ПАМ’ЯТКА ДМ</span><strong>Перша сесія · короткий порядок</strong></span><i aria-hidden="true">＋</i></summary>
        <ol>
          <li><b>Оберіть формат.</b> У списку кампаній створіть «Групову» або «Соло» кампанію. Старт — третя нічна варта; групова база — 17-й відділок, соло-база — дім героя.</li>
          <li><b>Зіграйте дзвін і пробудження.</b> Герої чують сигнал, помічають туман і знаходять перше повідомлення. Дайте їм обрати маршрут.</li>
          <li><b>На місці відкрийте картку й огляд.</b> Коли герої дослідили місце, натисніть «Оглянути»: гарантовані факти для поточної фази додаються в журнал без кидка; огляд коштує одну варту.</li>
          <li><b>На переході ДМ обирає подію.</b> Рекомендація за фазою, місцем і ризиком не потрапляє в сцену автоматично. Подія дороги зазвичай входить у варту переходу.</li>
          <li><b>Показуйте обидві фази.</b> На північному боці колій усе потрібне доступне і вдень, і вночі. За коліями завжди ніч, доки герої не впораються. Перехід часу потребує підтвердження.</li>
          <li><b>Ведіть підказки й речі.</b> Журнал відділяє докази від гіпотез. На аркуші персонажів предмети знаходять у вказаних місцях, розміщують у слотах і витрачають ліміти за рішенням ДМ.</li>
          <li><b>На вокзалі</b> герої спиняють поїзд-привид зеленим світлом: до того жоден перехід через колії не працює. Після цієї сцени вони отримують 2-й рівень і всі HP. Далі вони обирають церкву, замок або обидва шляхи. Фінал веде до промислової зони; ціль — зупинити викривлення й повернутися додому.</li>
        </ol>
        <p>Історичні факти з джерелами є в картках місць; магічні й техногенні пояснення — вигадка пригоди. Таємницю радіоголосу розкривайте лише після незалежних зачіпок.</p>
      </details>
      <ConfirmDialog
        open={Boolean(pendingClockAction)}
        title={pendingClockAction?.title ?? ''}
        message={pendingClockAction?.message ?? ''}
        confirmLabel="Підтвердити"
        onConfirm={() => {
          if (pendingClockAction) dispatch(pendingClockAction.action);
          setPendingClockAction(null);
        }}
        onClose={() => setPendingClockAction(null)}
      />
    </div>
  );
}

function SectionPlaceholder({ section }: { section: AppSection }) {
  const item = navItems.find((navItem) => navItem.id === section);
  return (
    <section className="placeholder-panel panel">
      <div className="placeholder-icon" aria-hidden="true">{item?.icon}</div>
      <p className="eyebrow">РОЗДІЛ У РОЗРОБЦІ</p>
      <h3>{item?.label}</h3>
      <p>Каркас навігації готовий. Функції та матеріали цього розділу додаватимуться за планом реалізації.</p>
    </section>
  );
}

export default App;
