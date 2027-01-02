import { useState, type Dispatch } from 'react';
import { ArtImage } from '../../components/ArtImage';
import { krampusFollowUps, npcQuestions, phaseTurnLines, transitGuides } from '../../content/adventure/guide';
import { encounters as allEncounters } from '../../content/adventure/encounters';
import { nodes } from '../../content/adventure/nodes';
import { npcs } from '../../content/adventure/npcs';
import { southAnchorIds, transitAnchors } from '../../content/adventure/routes';
import type { Npc } from '../../data/content-types';
import { isSafeRest, type CampaignAction, type CampaignState } from '../campaign/campaign-state';
import { archetypeRules } from '../characters/character-rules';
import { AttitudeCard } from './AttitudeCard';
import { clueWaitsFor, cluesHere, crossingOpen, encounterDone, heroLosableItems, destinations, encountersHere, FINALE_ID, finaleBonuses, GATE_ENCOUNTER_ID, gatePassed, hasItem, itemsHere, mustPlay, mustPlayReason, nextTarget, placeGuide, roadTimeLine, shouldLevelUp, STATION_ID, toward } from './guide-logic';
import { plainRules } from './plain-rules';
import { StationSignal } from './StationSignal';
import { ThreatEvent } from './ThreatEvent';

const radioVoice = npcs.find((npc) => npc.id === 'radio-operator-krampus');

/* With `radioLine` the voice is only on the radio: its advice for this moment comes first. */
function NpcAnswers({ npc, radioLine }: { npc: Npc; radioLine?: string }) {
  const questions = [...(radioLine ? [{ key: 'now', question: '«Куди нам іти?»' }] : []), ...(npcQuestions[npc.id] ?? []).filter((entry) => !radioLine || (entry.key !== 'first' && entry.key !== 'schoolTask'))];
  const [picked, setPicked] = useState(questions[0]?.key ?? '');
  if (!questions.length) return null;
  /* The honest answers open only after the DM has picked the confession. */
  const confessed = picked === 'areYouKrampusProven' || krampusFollowUps.some((entry) => entry.key === picked);
  return (
    <section className="guide-card">
      <h3>{radioLine ? 'Гравці питають по рації' : 'Відповідай за: ' + npc.name}</h3>
      <p className="guide-hint">Голос: {npc.voice}</p>
      <div className="guide-choices">
        {questions.map((entry) => <button type="button" key={entry.key} className="guide-button" aria-pressed={picked === entry.key} onClick={() => setPicked(entry.key)}>{entry.question}</button>)}
      </div>
      <blockquote aria-live="polite">{picked === 'now' ? radioLine : npc.dialogue[picked]}</blockquote>
      {confessed && <>
        <p className="guide-label">Далі гравці питають</p>
        <div className="guide-choices">
          {krampusFollowUps.map((entry) => <button type="button" key={entry.key} className="guide-button" aria-pressed={picked === entry.key} onClick={() => setPicked(entry.key)}>{entry.question}</button>)}
        </div>
      </>}
    </section>
  );
}

export function SceneView({ campaign, dispatch }: { campaign: CampaignState; dispatch: Dispatch<CampaignAction> }) {
  const [showAllRoads, setShowAllRoads] = useState(false);
  const here = campaign.currentAnchorId;
  const night = campaign.phase === 'night';
  const node = nodes.find((candidate) => candidate.id === here);
  const anchor = transitAnchors.find((candidate) => candidate.id === here);
  const scene = node?.[campaign.phase];
  const readAloud = scene?.readAloud ?? transitGuides[here]?.readAloud[campaign.phase] ?? scene?.summary ?? '';
  const guide = placeGuide(here);
  const clues = cluesHere(campaign);
  const sceneItems = itemsHere(campaign);
  const encounters = encountersHere(campaign);
  const played = allEncounters.filter((entry) => encounterDone(campaign, entry.id)).length;
  const [encounterOffset, setEncounterOffset] = useState(0);
  const encounter = encounters.length ? encounters[encounterOffset % encounters.length] : null;
  const roads = destinations(campaign);
  const target = nextTarget(campaign);
  /* The bell line belongs to the first scene after dusk or dawn, not to every stop in the same watch. */
  const lastTimeEntry = campaign.log.map((entry) => entry.category).lastIndexOf('time');
  const sinceTurn = campaign.log.slice(lastTimeEntry + 1);
  const movesSince = sinceTurn.filter((entry) => entry.category === 'travel').length;
  const phaseJustTurned = lastTimeEntry >= 0 && (movesSince === 0 || (movesSince === 1 && sinceTurn[0].category === 'travel')) && (campaign.watchIndex === 3 || campaign.watchIndex === 0) && !campaign.phaseOverride;
  const visits = campaign.nodeProgress[here];
  const seenBefore = Boolean(night ? visits?.nightVisited : visits?.dayVisited);
  const bonuses = hasItem(campaign, 'church-medallion') || hasItem(campaign, 'lighthouse-lens') ? finaleBonuses(campaign) : [];
  const locked = !crossingOpen(campaign);
  const stationClosed = here === STATION_ID && locked;
  const turnedBack = locked && (here === 'heimchen-rail-crossing' || here === 'stadtpark-rail-underpass');
  const safe = isSafeRest(campaign);
  const roadStep = 3 + Number(Boolean(encounter)) + Number(stationClosed);
  const gateClosed = here === 'industrial-edge' && !gatePassed(campaign);
  const people = npcs.filter((npc) => (node?.npcIds.includes(npc.id) || npc.nodeIds.includes(here)));
  const art = node ? (night && node.art.nightPath ? node.art.nightPath : node.art.path) : anchor?.art?.path;
  const secrets = [...people.map((npc) => npc.truth), ...(node?.gmNotes ?? [])];
  const mainRoads = roads.filter((road) => !road.hidden).slice(0, 4);
  const extraRoads = roads.filter((road) => !mainRoads.includes(road));
  const radioHere = people.some((npc) => npc.id === 'radio-operator-krampus');

  return (
    <div className="guide-scene">
      <div className="guide-main">
        <section className={'guide-place' + (art ? '' : ' is-plain')}>
          {art && <ArtImage path={art} alt={node?.art.alt ?? anchor?.art?.alt ?? ''} tint={night && !node?.art.nightPath ? 'night' : null} eager />}
          <div><h2>{node?.title ?? anchor?.label}</h2><p><b>Мета сцени.</b> {guide.goal}</p></div>
        </section>

        <ThreatEvent campaign={campaign} dispatch={dispatch} />

        <section className="guide-step">
          <h3><span>1</span>Прочитай уголос</h3>
          <div className="guide-read">
            {phaseJustTurned && here !== 'altstadt-gateway' && <p>{phaseTurnLines[campaign.phase]}</p>}
            <p>{seenBefore ? 'Ви знову тут. Усе так, як ви лишили.' : readAloud}</p>
          </div>
          {seenBefore && <details><summary>Повний опис, який герої вже чули</summary><p>{readAloud}</p></details>}
          <p>Тоді запитай: <b>{guide.ask}</b></p>
          {scene && scene.details.length > 0 && <details><summary>Що ще тут є</summary><ul>{scene.details.map((detail) => <li key={detail}>{detail}</li>)}</ul></details>}
        </section>

        <section className="guide-step">
          <h3><span>2</span>Роздай підказки й речі</h3>
          {clues.length === 0 && sceneItems.length === 0 && <p>Тут нічого шукати. Коротко опиши місце й веди героїв далі.</p>}
          {clues.length > 0 && <p className="guide-hint">Підказки герої отримують без кидка, щойно роздивляються місце.</p>}
          {clues.map((clue) => {
            const known = campaign.knownClueIds.includes(clue.id);
            const lock = clueWaitsFor(campaign, clue);
            return <div className={'guide-row' + (known ? ' is-done' : '')} key={clue.id}>
              <div><b>{clue.title}</b><p>{lock ?? clue.fact}</p></div>
              {lock ? null : known ? <span className="guide-done">Розказано</span> : <button type="button" className="guide-button" aria-label={'Розказано: ' + clue.title} onClick={() => dispatch({ type: 'reveal-clue', clueId: clue.id })}>Розказав(-ла)</button>}
            </div>;
          })}
          {sceneItems.map(({ item, lockedBy }) => {
            const given = hasItem(campaign, item.id);
            return <div className={'guide-row' + (given ? ' is-done' : '')} key={item.id}>
              <div><b>{item.name}</b><p>{lockedBy ? (lockedBy.forced ? 'Герої отримають це, коли пройдуть повз ворога: ' + lockedBy.title + '.' : 'Герої отримають це після зустрічі «' + lockedBy.title + '».') : plainRules(item.effect)}</p></div>
              {given ? <div className="guide-choices"><span className="guide-done">У героїв</span>{heroLosableItems(campaign).includes(item) && <button type="button" className="guide-link" aria-label={'Віддали або витратили: ' + item.name} onClick={() => dispatch({ type: 'set-item-status', itemId: item.id, status: 'removed' })}>Віддали</button>}</div> : lockedBy ? null : item.armorBonus && campaign.characters.length > 0 ? <div className="guide-choices">{campaign.characters.map((hero) => <button type="button" className="guide-button" key={hero.id} onClick={() => dispatch({ type: 'guide-equip', itemId: item.id, characterId: hero.id })}>Одягає {hero.name}</button>)}</div> : <button type="button" className="guide-button" aria-label={'Віддано героям: ' + item.name} onClick={() => dispatch({ type: 'set-item-status', itemId: item.id, status: 'collected' })}>Герої взяли</button>}
            </div>;
          })}
        </section>

        {stationClosed && <StationSignal campaign={campaign} dispatch={dispatch} step={3} />}

        {encounter && <section className="guide-step">
          <h3><span>{stationClosed ? 4 : 3}</span>{mustPlay(campaign, encounter) ? 'Зіграй цю сутичку' : 'Додай пригоду, якщо хочеш'}</h3>
          {mustPlay(campaign, encounter) && <p><b>{mustPlayReason(campaign, encounter)}</b></p>}
          <div className="guide-row is-encounter">
            <div><b>{encounter.title}</b><p>{plainRules(encounter.description)}</p>{encounter.lootItemIds && <p className="guide-hint">Після неї герої отримають нагороду.</p>}</div>
            <button type="button" className={'guide-button' + (mustPlay(campaign, encounter) ? ' is-main' : '')} onClick={() => dispatch({ type: 'guide-start-encounter', encounterId: encounter.id })}>Почати</button>
          </div>
          {encounters.length > 1 && <button type="button" className="guide-link" onClick={() => setEncounterOffset(encounterOffset + 1)}>Показати іншу</button>}
          {!mustPlay(campaign, encounter) && <p className="guide-hint">{'Уже зіграно: ' + played + '. '}{played >= 3 ? 'Цього досить: пропускай, якщо гравці самі не лізуть у пригоду.' : 'На всю гру досить двох або трьох, крім обов’язкових. Якщо гравцям цікаво й без неї, просто йди далі.'}</p>}
        </section>}

        <section className="guide-step" id="guide-roads">
          <h3><span>{roadStep}</span>Запропонуй, куди йти</h3>
          <p className="guide-hint">{target.reason}{target.placeId !== FINALE_ID && ' ' + roadTimeLine(campaign, target)}</p>
          {bonuses.length > 0 && <p className="guide-hint">За бажанням, бонуси для фіналу: {bonuses.join(', ')}.</p>}
          {turnedBack && <p className="guide-warning">Колії ще закриті. Скажи: «Ви йдете вперед, рахуєте кроки й виходите з того самого боку, звідки зайшли». Перехід відкриється, коли герої спинять поїзд на вокзалі.</p>}
          {gateClosed && <p className="guide-warning">Браму до джерела перекриває тінь. Спершу зіграй сутичку вище.</p>}
          <div className="guide-roads">
            {mainRoads.map((road) => <button type="button" className={'guide-road' + (road.recommended || road.alternative ? ' is-recommended' : '')} key={road.route.id} onClick={() => dispatch(gateClosed && road.placeId === FINALE_ID ? { type: 'guide-start-encounter', encounterId: GATE_ENCOUNTER_ID } : { type: 'guide-travel', routeId: road.route.id, toAnchorId: road.placeId })}>
              {road.recommended ? <em>{road.onTheWay ? 'Дорогою ' + toward(target.placeId) : target.altIds?.length ? 'Один шлях' : 'Радимо'}</em> : road.alternative && <em>Або сюди</em>}<strong>{road.name}</strong><span>{road.lure}</span>{(road.watches === 0 || road.visited) && <small>{[road.watches === 0 && 'Поруч: час не минає', road.visited && 'Герої тут уже були'].filter(Boolean).join('. ')}</small>}
            </button>)}
          </div>
          {extraRoads.length > 0 && <button type="button" className="guide-link" aria-expanded={showAllRoads} onClick={() => setShowAllRoads(!showAllRoads)}>{showAllRoads ? 'Сховати інші дороги' : 'Інші дороги: ' + extraRoads.length}</button>}
          {showAllRoads && <div className="guide-roads">{extraRoads.map((road) => <button type="button" className="guide-road" key={road.route.id} onClick={() => dispatch({ type: 'guide-travel', routeId: road.route.id, toAnchorId: road.placeId })}><strong>{road.name}</strong><span>{road.lure}</span>{road.watches === 0 && <small>Поруч: час не минає</small>}{road.hidden && <small>Таємний шлях. Гравці про нього ще не знають.</small>}</button>)}</div>}
        </section>
      </div>

      <aside className="guide-side">
        {people.map((npc) => <NpcAnswers npc={npc} key={npc.id} />)}
        {!radioHere && radioVoice && <NpcAnswers npc={radioVoice} radioLine={target.radioLine} />}
        {secrets.length > 0 && <section className="guide-card is-secret"><h3>Не кажи гравцям</h3>{secrets.map((secret) => <p key={secret}>{secret}</p>)}</section>}
        <AttitudeCard campaign={campaign} dispatch={dispatch} />
        {shouldLevelUp(campaign) && <section className="guide-card"><h3>Герої готові до 2-го рівня</h3><p>Вони побачили досить, щоб стати сильнішими: +5 HP і новий прийом. Старий лишається.</p>{campaign.characters.filter((hero) => hero.level === 1).map((hero) => <p key={hero.id}><b>{hero.name}.</b> {archetypeRules[hero.archetype as keyof typeof archetypeRules]?.advanced}</p>)}<p>Зроби це під час перепочинку.</p><button type="button" className="guide-button" onClick={() => dispatch({ type: 'level-up-all' })}>Підвищити рівень</button></section>}
        {campaign.guide?.crossed
          ? <section className="guide-card">
            <h3>Перепочити</h3>
            <p>{safe ? (campaign.threat === 4 ? 'Загроза 4: навіть тут не заснути, HP не відновляться.' : 'Тут безпечно. Минає одна варта, і герої відновлюють усі HP.' + (campaign.watchIndex === 5 ? ' Ніч уже найглибша, тож загроза зросте на 1.' : '')) : 'Тут неспокійно. Перепочити можна в будинку доглядача біля церкви або в сторожці Митника біля річки, коли герої сплатили мито.'}</p>
            {safe && campaign.threat < 4 && <button type="button" className="guide-button" onClick={() => dispatch({ type: 'guide-rest' })}>Герої перепочили</button>}
          </section>
          : <section className="guide-card">
            <h3>{night ? 'Перечекати до ранку' : 'Перечекати до ночі'}</h3>
            <p>{!southAnchorIds.has(here) && 'Усе потрібне на цьому боці колій можна зробити і вдень, і вночі. '}{safe ? (campaign.threat === 4 ? 'Загроза 4: навіть тут не заснути, HP не відновляться.' : 'Тут безпечно. Герої відпочинуть і відновлять усі HP.') : 'Тут неспокійно, тож HP не відновляться. Для відпочинку краще піти на базу.'}</p>
            <button type="button" className="guide-button" onClick={() => dispatch({ type: 'guide-wait', until: night ? 'day' : 'night' })}>{night ? 'Настав ранок' : 'Настала ніч'}</button>
          </section>}
      </aside>
    </div>
  );
}
