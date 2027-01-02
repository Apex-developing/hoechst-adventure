import { useState, type Dispatch } from 'react';
import { ArtImage } from '../../components/ArtImage';
import { epilogueReadAloud, finaleCollapse, finaleFailureLines, finaleFarewell, finaleOptions, finaleRounds, krampusFate, krampusFollowUps, type FinaleChoice } from '../../content/adventure/guide';
import { nodes } from '../../content/adventure/nodes';
import { npcs } from '../../content/adventure/npcs';
import type { CampaignAction, CampaignState } from '../campaign/campaign-state';
import { AttitudeCard } from './AttitudeCard';
import { encounterDone, FINALE_DC, FINALE_ID, finaleAids, finaleReadiness, finaleRoundHelp, hasItem, type FinaleAid } from './guide-logic';
import type { RollPreset } from './GuideDialogs';

const krampusLines = npcs.find((npc) => npc.id === 'radio-operator-krampus')?.dialogue ?? {};
const HOLD_ROUNDS = 3;
const exposedLine = 'Так. Це був мій голос. Я не міг дістатися до всіх місць. Я думав, що зможу відкрити двері й повернутися додому. Я не знав, що машина подасть силу раніше.';

export function FinaleView({ campaign, dispatch, onRoll }: { campaign: CampaignState; dispatch: Dispatch<CampaignAction>; onRoll: (preset: RollPreset) => void }) {
  const node = nodes.find((candidate) => candidate.id === FINALE_ID)!;
  const ready = finaleReadiness(campaign);
  const choice = campaign.guide?.finaleChoice ?? null;
  const successes = campaign.guide?.finaleSuccesses ?? 0;
  const failures = campaign.guide?.finaleFailures ?? 0;
  const guardianDone = encounterDone(campaign, 'installation-guardian');
  const update = (patch: NonNullable<CampaignState['guide']>, label: string) => dispatch({ type: 'guide-update', patch, label });
  const order: FinaleChoice[] = [ready.leading, ...(['shutdown', 'together', 'krampus-plan'] as const).filter((id) => id !== ready.leading)];
  const option = choice ? finaleOptions[choice] : null;
  const collapsed = choice === 'shutdown' && Boolean(campaign.guide?.finaleCollapsed);
  const roundsLost = choice === 'together' && failures >= HOLD_ROUNDS;
  const aids = finaleAids(campaign);
  const [asked, setAsked] = useState('');
  const usedAids = campaign.guide?.finaleAids ?? [];
  const roundIndex = Math.min(successes, HOLD_ROUNDS - 1);
  const round = finaleRounds[roundIndex];
  const help = finaleRoundHelp(campaign, roundIndex);
  const freeRound = help?.kind === 'success';
  const advantage = Boolean(campaign.guide?.finaleAdvantage) || help?.kind === 'advantage';
  const freshRounds = { finaleSuccesses: 0, finaleFailures: 0, finaleAids: [], finaleAdvantage: false };
  const canFinish = choice !== null && (choice !== 'together' || successes >= HOLD_ROUNDS);

  function finish() {
    if (!choice) return;
    if (choice !== 'krampus-plan' && !hasItem(campaign, 'krampus-bell')) dispatch({ type: 'set-item-status', itemId: 'krampus-bell', status: 'collected' });
    update({ finished: true }, 'Фінал: ' + finaleOptions[choice].title.toLowerCase() + '.');
  }

  function spendAid(aid: FinaleAid) {
    update({ finaleAids: [...usedAids, aid.id], finaleAdvantage: true }, 'Фінал: ' + aid.title.toLowerCase() + ' дає перевагу на кидок.');
  }

  const facts: { got: boolean; text: string }[] = [
    { got: ready.hasTone, text: ready.hasTone ? 'Медальйон: раунд «Тон» виходить без кидка.' : 'Медальйона немає: «Тон» налаштовують руками, кидок проти ' + FINALE_DC + '.' },
    { got: ready.hasDirection, text: ready.hasDirection ? (ready.hasTone ? 'Лінза: перевага на раунд «Напрямок».' : 'Лінза: раунд «Напрямок» виходить без кидка.') : 'Лінзи немає: «Напрямок» налаштовують руками, кидок проти ' + FINALE_DC + '.' },
    { got: ready.hasDiagram, text: ready.hasDiagram ? 'Схема зі школи: за нею налаштовують частину без ключа.' : 'Схеми зі школи немає. Крампус підказує по пам’яті, кидок той самий.' },
    { got: ready.knowsOrder, text: ready.knowsOrder ? 'Герої знають порядок: сила остання.' : 'Герої не знають, що сила має бути останньою.' },
    { got: ready.exposed, text: ready.exposed ? 'Герої знають, хто говорив по рації.' : 'Герої ще не знають, хто говорив по рації. Тут це відкриється.' },
    { got: ready.krampusHelps, text: ready.krampusHelps ? 'Крампус допоможе одразу, без бою.' : 'Крампуса треба переконати, щоб він допоміг.' },
  ];

  return (
    <div className="guide-scene">
      <div className="guide-main">
        <section className="guide-place"><ArtImage path={node.art.path} alt={node.art.alt} tint="night" eager /><div><h2>Фінал</h2><p><b>Мета сцени.</b> Герої вирішують, як повернутися додому. Правильної відповіді немає.</p></div></section>

        <section className="guide-step">
          <h3><span>1</span>Прочитай уголос</h3>
          <div className="guide-read">{campaign.phase === 'day' && <p>Туман тут такий густий, що вдень темно, як уночі.</p>}<p>{node.night.readAloud}</p><p>Посередині стоїть пульт із двома порожніми гніздами й великим рубильником. Дорогу до нього заступає сторож.</p></div>
        </section>

        <section className="guide-step">
          <h3><span>2</span>Сторож установки</h3>
          {guardianDone
            ? <p>Сторож відійшов. Шлях до пульта вільний.</p>
            : <>
              <p>{ready.guardianLetsPass ? 'Герої знають, як усе має працювати. Щойно вони це покажуть або пояснять, сторож пропускає їх без кидка.' : 'Сторож думає, що герої хочуть зламати обладнання. Його треба переконати або перехитрити.'}</p>
              <div className="guide-choices">
                {ready.guardianLetsPass && <button type="button" className="guide-button is-main" onClick={() => dispatch({ type: 'guide-finish-encounter', encounterId: 'installation-guardian', status: 'completed' })}>Сторож пропускає</button>}
                <button type="button" className="guide-button" onClick={() => dispatch({ type: 'guide-start-encounter', encounterId: 'installation-guardian' })}>Зіграти зустріч</button>
              </div>
            </>}
        </section>

        <section className="guide-step">
          <h3><span>3</span>Голос виходить із туману</h3>
          <p>Біля розлому стоїть Крампус зі старим передавачем. Він утомлений і не хоче битися.</p>
          <blockquote>{ready.exposed ? exposedLine : krampusLines.reveal}</blockquote>
          <p>{ready.exposed ? 'Герої вже здогадалися, тож він одразу каже правду.' : 'Дай гравцям хвилину здивуватися. Якщо вони питають далі, він зізнається:'}</p>
          {!ready.exposed && <blockquote>{exposedLine}</blockquote>}
          <p className="guide-label">Гравці питають Крампуса</p>
          <div className="guide-choices">
            {krampusFollowUps.map((entry) => <button type="button" key={entry.key} className="guide-button" aria-pressed={asked === entry.key} onClick={() => setAsked(asked === entry.key ? '' : entry.key)}>{entry.question}</button>)}
          </div>
          <div aria-live="polite">{asked && <blockquote>{krampusLines[asked]}</blockquote>}</div>
        </section>

        <section className="guide-step">
          <h3><span>4</span>Запитай: «Що ви робите з пультом?»</h3>
          <p>Вибирають гравці. Перший варіант найкраще продовжує те, що вони робили досі. {ready.leadingReason}</p>
          <div className="guide-endings">
            {order.map((id) => {
              const entry = finaleOptions[id];
              return <button type="button" key={id} className={'guide-road' + (id === ready.leading ? ' is-recommended' : '')} aria-pressed={choice === id} onClick={() => update({ finaleChoice: id, ...freshRounds, finaleCollapsed: false }, 'Герої обрали: ' + entry.title.toLowerCase() + '.')}>
                {id === ready.leading && <em>Сюди ведуть вибори</em>}<strong>{entry.title}</strong><span>{entry.summary}</span>
              </button>;
            })}
          </div>
          <p className="guide-hint">Гравці придумали своє? Дозволь, якщо їхній план дає три речі: рівний сигнал, правильний напрямок і силу наприкінці. Обери найближчий варіант.</p>
        </section>

        {option && <section className="guide-step">
          <h3><span>5</span>{option.title}</h3>
          <ol className="guide-turn">
            {choice === 'together' && !ready.krampusHelps && <li>Герої переконують Крампуса. Якщо вони називають факт про його план і безпечніший шлях, він погоджується без кидка.</li>}
            {option.steps.map((step) => <li key={step}>{step}</li>)}
          </ol>
          {choice === 'together' && <>
            <p>Щораунду кидає {campaign.mode === 'solo' ? 'герой' : 'інший герой'}, складність <b>{FINALE_DC}</b>. Потрібно 3 успіхи раніше за 3 невдачі. Три невдачі не програш: герої все одно вимкнуть силу й повернуться додому.</p>
            <div className="guide-counter" role="status"><strong>Успіхи: {successes} із {HOLD_ROUNDS}</strong><strong>Невдачі: {failures} із {HOLD_ROUNDS}</strong></div>
            {successes < HOLD_ROUNDS && !roundsLost && <div className="guide-note">
              {failures > 0 && <p className="guide-warning">{finaleFailureLines[failures - 1]}</p>}
              <p><b>{round.title}.</b> {round.text}</p>
              {help && <p><b>{help.text}</b></p>}
              {freeRound
                ? <button type="button" className="guide-button is-main" onClick={() => update({ finaleSuccesses: successes + 1 }, 'Фінал: раунд «' + round.title + '» виходить без кидка.')}>Успіх без кидка</button>
                : <><p>Кидок: {round.skills}.{advantage && <b> З перевагою: два кубики, рахується кращий.</b>}</p>
                  <button type="button" className="guide-button" onClick={() => onRoll({ what: round.skill, advantage })}>Кинути перевірку</button></>}
            </div>}
            {successes < HOLD_ROUNDS && !roundsLost && !freeRound && aids.length > 0 && <div className="guide-aids">
              <p><b>Що допоможе.</b> Нагадай гравцям: «Згадайте, що ви знайшли й кому допомогли». Кожна підмога діє один раз.</p>
              {aids.map((aid) => {
                const used = usedAids.includes(aid.id);
                return <div className={'guide-row' + (used ? ' is-done' : '')} key={aid.id}><div><b>{aid.title}</b><p>{aid.text}</p></div>{used ? <span className="guide-done">Використано</span> : <button type="button" className="guide-button" disabled={advantage} onClick={() => spendAid(aid)}>Перевага на кидок</button>}</div>;
              })}
            </div>}
            {successes < HOLD_ROUNDS && !roundsLost && !freeRound && <p className="guide-hint">Дуже вдала ідея гравця теж дає перевагу.</p>}
            {successes < HOLD_ROUNDS && !roundsLost && !freeRound && <div className="guide-choices">
              <button type="button" className="guide-button is-main" onClick={() => update({ finaleSuccesses: successes + 1, finaleAdvantage: false }, 'Фінал: успіх ' + (successes + 1) + ' із 3.')}>Вийшло</button>
              <button type="button" className="guide-button" onClick={() => update({ finaleFailures: failures + 1, finaleAdvantage: false }, 'Фінал: невдача ' + (failures + 1) + ' із 3.')}>Не вийшло</button>
            </div>}
            {roundsLost && <div className="guide-note"><p>Механізм ось-ось зірветься. Крампус кричить: «Вимикайте! Я втримаю край!» Герої ще можуть опустити рубильник.</p><button type="button" className="guide-button is-main" onClick={() => update({ finaleChoice: 'shutdown', ...freshRounds, finaleCollapsed: true }, 'Механізм зривається: герої вимикають установку.')}>Вимкнути установку</button></div>}
          </>}
          {canFinish && <><p className="guide-label">Крампус каже</p><blockquote>{choice === 'together' ? 'Тепер. Дайте силу. Ми встигли.' : collapsed ? finaleCollapse.line : option.line}</blockquote><p className="guide-label">Рубильник опускає хтось із героїв. Прочитай уголос</p><div className="guide-read"><p>{finaleFarewell[choice!]}</p></div><button type="button" className="guide-button is-main" onClick={finish}>Прочитати епілог</button></>}
        </section>}
      </div>

      <aside className="guide-side">
        <section className="guide-card"><h3>Що герої принесли у фінал</h3><ul className="guide-facts">{facts.map((fact) => <li key={fact.text} className={fact.got ? 'is-got' : ''}><span aria-hidden="true">{fact.got ? '✓' : '○'}</span>{fact.text}</li>)}</ul></section>
        {!ready.exposed && <AttitudeCard campaign={campaign} dispatch={dispatch} />}
        {choice !== 'together' && <section className="guide-card"><h3>Якщо Крампусу відмовляють</h3><blockquote>{finaleOptions.together.line}</blockquote></section>}
        <section className="guide-card is-secret"><h3>Не кажи гравцям</h3><p>Крампус не бреше щодо дому, але приховав ризик. Якщо подати силу одразу, прохід не зачиниться до кінця.</p></section>
      </aside>
    </div>
  );
}

export function EpilogueView({ campaign, dispatch }: { campaign: CampaignState; dispatch: Dispatch<CampaignAction> }) {
  const choice = campaign.guide?.finaleChoice ?? 'shutdown';
  const option = finaleOptions[choice];
  const echoes = [
    hasItem(campaign, 'church-medallion') && 'Медальйон треба повернути до церкви. Доглядач киває з вікна, хоч удень його ніхто інший не бачить.',
    encounterDone(campaign, 'nidda-nixie') && 'Ніксе не забула про вас: на світанку на березі лежить мокра монета, холодна, як річка.',
    encounterDone(campaign, 'wandering-dead') && 'На старому цвинтарі хтось поклав свіжі квіти до могили сигнальника. Його ім’я тепер можна прочитати здалеку.',
    encounterDone(campaign, 'cloakroom-keeper') && 'У шкільному гардеробі всі забуті куртки висять рівно, кожна на своєму гачку.',
    campaign.knownClueIds.includes('radio-signal-not-dispatch') && 'На вокзалі гучномовець оголошує звичайний потяг. Наприкінці, тихіше: «Маршрут виправлено. Дякую».',
    encounterDone(campaign, 'crypt-guardian') && 'У крипті кам’яна постать стоїть на своєму місці. Здається, вона тепер ледь усміхається.',
    encounterDone(campaign, 'lighthouse-poltergeist') && 'Маяк на замку вперше за багато років світить рівно й нікого нікуди не кличе.',
    encounterDone(campaign, 'main-toll-keeper') && 'На бруківці біля річки лежить клаптик старої книги: ваші імена, і навпроти них «сплачено».',
    encounterDone(campaign, 'porcelain-chapel') && 'У вітрині старого міста порцелянові музиканти стоять трохи інакше, ніж учора.',
    encounterDone(campaign, 'lost-shadow') && 'Коли ти махаєш рукою, твоя тінь махає у відповідь на мить раніше.',
    encounterDone(campaign, 'chain-pursuer') && 'У підземеллі замку тихо. Ланцюг, який вас наздоганяв, більше нікого не шукає.',
    campaign.guide?.radioAttitude === 'trust' && choice === 'shutdown' && 'Ті, хто довіряв голосу, ще довго прислухаються до тиші в рації.',
  ].filter((line): line is string => Boolean(line)).slice(0, 5);
  return (
    <div className="guide-prep">
      <h2>Епілог</h2>
      <section className="guide-step"><h3><span>1</span>Прочитай уголос</h3><div className="guide-read">{epilogueReadAloud.map((line) => <p key={line}>{line}</p>)}<p>{choice === 'shutdown' && campaign.guide?.finaleCollapsed ? finaleCollapse.epilogue : option.epilogue}</p></div></section>
      {echoes.length > 0 && <section className="guide-step"><h3><span>2</span>Згадай, що герої зробили</h3><ul>{echoes.map((line) => <li key={line}>{line}</li>)}</ul></section>}
      <section className="guide-step"><h3><span>{echoes.length > 0 ? 3 : 2}</span>Заверши гру</h3><p><b>Чим усе скінчилося.</b> {option.result}</p>{choice === 'shutdown' && <><p className="guide-label">Якщо спитають: «А Крампус потрапив додому?»</p><div className="guide-read"><p>{krampusFate}</p></div></>}<p>Дозволь кожному герою лишити собі одну знайдену річ. Тоді запитай кожного: «Що твій герой робить того ранку?»</p></section>
      <button type="button" className="guide-link" onClick={() => dispatch({ type: 'guide-update', patch: { finished: false }, label: 'Повернулися до фіналу.' })}>Повернутися до фіналу</button>
    </div>
  );
}
