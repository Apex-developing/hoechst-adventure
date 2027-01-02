import { useState, type Dispatch } from 'react';
import { ArtImage } from '../../components/ArtImage';
import { failurePrices } from '../../content/adventure/guide';
import { encounters } from '../../content/adventure/encounters';
import { items } from '../../content/adventure/items';
import type { CampaignAction, CampaignState } from '../campaign/campaign-state';
import type { Encounter } from '../../data/content-types';
import { FallHints } from './FallHints';
import { ForcedEncounterScreen } from './ForcedEncounterScreen';
import type { RollPreset } from './GuideDialogs';
import { enemyHp, enemyMaxHp, heroLosableItems, requiredSuccesses } from './guide-logic';
import { plainRules } from './plain-rules';

const approaches = [
  { title: 'Поговорити', text: 'Переконання або Заспокоєння' },
  { title: 'Перехитрити', text: 'Розслідування або Уважність' },
  { title: 'Прослизнути чи втекти', text: 'Акробатика, Атлетика або Схованість' },
] as const;

interface EncounterProps { campaign: CampaignState; dispatch: Dispatch<CampaignAction>; onRoll: (preset?: RollPreset) => void }

export function EncounterScreen({ encounterId, ...props }: EncounterProps & { encounterId: string }) {
  const encounter = encounters.find((candidate) => candidate.id === encounterId);
  if (!encounter) return null;
  return encounter.forced ? <ForcedEncounterScreen encounter={encounter} {...props} /> : <OpenEncounterScreen encounter={encounter} {...props} />;
}

/* A scene with several ways out: talk, trick, slip away or fight. */
function OpenEncounterScreen({ encounter, campaign, dispatch, onRoll }: EncounterProps & { encounter: Encounter }) {
  const [failed, setFailed] = useState<false | 'price' | 'item' | 'hp'>(false);
  const required = requiredSuccesses(campaign, encounter);
  const successes = Math.min(required, campaign.guide?.encounterSuccesses?.[encounter.id] ?? 0);
  const stats = encounter.stats;
  const maxHp = enemyMaxHp(campaign, encounter);
  const hp = enemyHp(campaign, encounter);
  const setCreatureHp = (value: number) => dispatch({ type: 'guide-enemy-hp', encounterId: encounter.id, hp: value });
  const answer = encounter.solvedByClue;
  const answerKnown = Boolean(answer && campaign.knownClueIds.includes(answer.clueId));
  const won = successes >= required || (Boolean(stats) && hp === 0);
  const calmScene = encounter.kind === 'scene' && (encounter.phase === 'day' || encounter.disposition === 'neutral');
  const losable = heroLosableItems(campaign);
  const solo = campaign.mode === 'solo';
  const turnRule = solo
    ? 'Після ходу героя істота робить одну дію зі списку, а наступного разу бере наступну. Якщо герой щойно заплатив ціну невдачі, істота цей хід пропускає.'
    : 'Коли сходили всі гравці, істота робить одну дію зі списку, а наступного раунду бере наступну. Ціну невдачі гравець платить окремо.';
  const loot = items.filter((item) => encounter.lootItemIds?.includes(item.id));
  const count = (delta: -1 | 1) => { setFailed(false); dispatch({ type: 'guide-encounter-success', encounterId: encounter.id, delta, required }); };

  return (
    <div className="guide-scene">
      <div className="guide-main">
        <section className={'guide-place' + (encounter.art?.path ? '' : ' is-plain')}>
          {encounter.art?.path && <ArtImage path={encounter.art.path} alt={encounter.art.alt} eager />}
          <div><h2>{encounter.title}</h2><p><b>Опиши своїми словами.</b> {encounter.description}</p>{encounter.disposition === 'neutral' && encounter.kind !== 'scene' && <p>Ця істота не ворог. Вона радше поговорить, ніж нападе.</p>}</div>
        </section>

        {answer && !won && <section className="guide-note">
          <p>{answerKnown ? answer.withClue : answer.withoutClue}</p>
          <button type="button" className={'guide-button' + (answerKnown ? ' is-main' : '')} onClick={() => {
            if (!answerKnown) {
              dispatch({ type: 'advance-watch', count: 1 });
              dispatch({ type: 'reveal-clue', clueId: answer.clueId });
            }
            dispatch({ type: 'guide-finish-encounter', encounterId: encounter.id, status: 'completed' });
          }}>{answerKnown ? 'Герої назвали ім’я' : 'Шукати довше: минає одна варта'}</button>
        </section>}

        <section className="guide-step">
          <h3><span>1</span>Запитай: «Що ви робите?»</h3>
          <p><b>Найкраще спрацює.</b> {plainRules(encounter.nonCombatResolution)}</p>
          <div className="guide-approaches">{approaches.map((entry) => <div key={entry.title}><b>{entry.title}</b><p>{entry.text}</p></div>)}</div>
          <p>Складність 14, якщо в описі не вказано іншої. Один кидок героя за хід може дати один успіх. Якщо ідея дуже вдала, зарахуй успіх без кидка. <button type="button" className="guide-link" onClick={() => onRoll()}>Кинути перевірку</button></p>
        </section>

        <section className="guide-step">
          <h3><span>2</span>Познач, що вийшло</h3>
          <div className="guide-counter" role="status" aria-label={'Успіхів ' + successes + ' із ' + required}>
            {Array.from({ length: required }, (_, index) => <i key={index} className={index < successes ? 'is-filled' : ''} />)}
            <strong>{successes} із {required} успіхів</strong>
          </div>
          {won
            ? <div className="guide-note"><p><b>Герої впоралися!</b> {loot.length > 0 && 'Нагорода: ' + loot.map((item) => item.name).join(', ') + '. Віддай її на екрані сцени.'}</p><button type="button" className="guide-button is-main" onClick={() => dispatch({ type: 'guide-finish-encounter', encounterId: encounter.id, status: 'completed' })}>Завершити зустріч</button></div>
            : <div className="guide-choices"><button type="button" className="guide-button is-main" onClick={() => count(1)}>Вийшло: +1 успіх</button><button type="button" className="guide-button" aria-expanded={Boolean(failed)} onClick={() => setFailed('price')}>Не вийшло</button></div>}
          {successes > 0 && <button type="button" className="guide-link" onClick={() => count(-1)}>Забрати один успіх</button>}
          {failed && !won && <div className="guide-stuck-answer">
            <p>Крок іще не пройдено: можна пробувати знову або інакше. Обери одну ціну невдачі:</p>
            <div className="guide-choices">
              <button type="button" className="guide-button" disabled={campaign.threat === 4} onClick={() => { dispatch({ type: 'set-threat', threat: campaign.threat + 1 }); setFailed(false); }}>{failurePrices[0]}</button>
              <button type="button" className="guide-button" onClick={() => { dispatch({ type: 'advance-watch', count: 1 }); setFailed(false); }}>{failurePrices[1]}</button>
              <button type="button" className="guide-button" aria-expanded={failed === 'item'} disabled={losable.length === 0} onClick={() => setFailed('item')}>{failurePrices[2]}</button>
              <button type="button" className="guide-button" aria-expanded={failed === 'hp'} disabled={campaign.characters.length === 0} onClick={() => setFailed('hp')}>{failurePrices[3]}</button>
            </div>
            {failed === 'item' && <><p>Що губиться? Ключові речі не зникають.</p><div className="guide-choices">{losable.map((item) => <button type="button" className="guide-button" key={item.id} onClick={() => { dispatch({ type: 'set-item-status', itemId: item.id, status: 'removed' }); setFailed(false); }}>{item.name}</button>)}</div></>}
            {failed === 'hp' && <><p>Хто втрачає 2 HP?</p><div className="guide-choices">{campaign.characters.map((hero) => <button type="button" className="guide-button" key={hero.id} disabled={hero.hp === 0} onClick={() => { dispatch({ type: 'change-hp', characterId: hero.id, delta: -2 }); setFailed(false); }}>{hero.name}: {hero.hp} HP</button>)}</div></>}
          </div>}
        </section>

        <section className="guide-step">
          <h3><span>3</span>{calmScene ? 'Що тут можна зробити' : solo ? 'Хід істоти після ходу героя' : 'Хід істоти, коли всі гравці сходили'}</h3>
          {calmScene ? <p>Це дії героїв. Тут ніхто не нападає.</p> : <p>{turnRule}</p>}
          {!calmScene && campaign.threat >= 3 && <p className="guide-warning">Загроза {campaign.threat}: істота ходить першою{campaign.threat === 4 ? ' і нападає з перевагою: два кубики, рахується кращий' : ''}.</p>}
          <ol className="guide-turn">{encounter.actions.map((action) => <li key={action.name}><b>{action.name}.</b> {plainRules(action.effect)}</li>)}</ol>
          {solo && <p className="guide-hint"><b>Для одного героя.</b> {plainRules(encounter.soloRule)}{/успіх/.test(encounter.soloRule) && ' Лічильник угорі це вже враховує.'}</p>}
        </section>
      </div>

      <aside className="guide-side">
        <FallHints campaign={campaign} dispatch={dispatch} />
        {stats && <section className="guide-card">
          <h3>Якщо дійшло до бійки</h3>
          <p>Герой кидає d20 і додає бонус атаки. Влучає, якщо вийшло не менше за <b>{stats.armorClass}</b>. Шкода: 1d4 рукою чи дрібною річчю, 1d6 ключкою або ломиком.</p>
          {campaign.characters.length > 0 && <p>Бонус атаки: {campaign.characters.map((hero) => hero.name + ' +' + (Math.max(hero.abilityMods?.strength ?? 0, hero.abilityMods?.dexterity ?? 0) + 2)).join(', ')}.</p>}
          <p>Істота кидає d20 + {stats.attackBonus} проти захисту героя й завдає {stats.damage} шкоди.</p>
          <div className="guide-hp"><button type="button" className="guide-button" aria-label="Істота втрачає 1 HP" disabled={hp === 0} onClick={() => setCreatureHp(hp - 1)}>−</button><strong>HP істоти: {hp}</strong><button type="button" className="guide-button" aria-label="Повернути істоті 1 HP" disabled={hp === maxHp} onClick={() => setCreatureHp(hp + 1)}>+</button></div>
        </section>}
        {encounter.retreatCondition && <section className="guide-card"><h3>Коли все закінчується</h3><p>{plainRules(encounter.retreatCondition)}</p></section>}
        {encounter.tactics && <section className="guide-card is-secret"><h3>Не кажи гравцям</h3><p>{plainRules(encounter.tactics)}</p></section>}
        <section className="guide-card"><h3>Герої хочуть піти?</h3><p>Це теж добрий вибір. До зустрічі можна повернутися пізніше.</p><button type="button" className="guide-button" onClick={() => dispatch({ type: 'guide-finish-encounter', encounterId: encounter.id, status: 'withdrew' })}>Герої відступили</button></section>
      </aside>
    </div>
  );
}
