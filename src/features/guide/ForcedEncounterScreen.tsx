import { useState, type Dispatch } from 'react';
import { ArtImage } from '../../components/ArtImage';
import { fallHints } from '../../content/adventure/guide';
import type { Encounter } from '../../data/content-types';
import type { CampaignAction, CampaignState } from '../campaign/campaign-state';
import { FallHints } from './FallHints';
import type { RollPreset } from './GuideDialogs';
import { attacksFromBehind, enemyHp, enemyMaxHp } from './guide-logic';
import { plainRules } from './plain-rules';

const STEALTH_DC = 12;
const hitSizes = [1, 2, 3, 4, 5, 6] as const;

/* A creature that does not talk: one try to sneak past, or a fight that ends at 0 HP or with a retreat. */
export function ForcedEncounterScreen({ encounter, campaign, dispatch, onRoll }: { encounter: Encounter; campaign: CampaignState; dispatch: Dispatch<CampaignAction>; onRoll: (preset?: RollPreset) => void }) {
  const [sneaking, setSneaking] = useState(false);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [fleeing, setFleeing] = useState(false);
  const stats = encounter.stats!;
  const heroes = campaign.characters;
  const solo = campaign.mode === 'solo';
  const mode = campaign.guide?.encounterMode ?? null;
  const maxHp = enemyMaxHp(campaign, encounter);
  const hp = enemyHp(campaign, encounter);
  const damage = solo ? stats.soloDamage ?? stats.damage : stats.damage;
  const needHidden = Math.max(1, Math.ceil(heroes.length / 2));
  const sneaked = hiddenIds.length >= needHidden;
  const behind = attacksFromBehind(campaign, encounter.id) && mode !== 'caught';
  const enemyFirst = mode === 'caught' || (campaign.threat >= 3 && !behind);
  const start = (next: 'fight' | 'caught') => dispatch({ type: 'guide-encounter-mode', mode: next });
  const hit = (amount: number) => dispatch({ type: 'guide-enemy-hp', encounterId: encounter.id, hp: Math.max(0, Math.min(maxHp, hp - amount)) });
  const sneak = () => dispatch({ type: 'guide-sneak', encounterId: encounter.id });
  const flee = (hurtId: string | null) => {
    if (hurtId) dispatch({ type: 'change-hp', characterId: hurtId, delta: -damage });
    dispatch({ type: 'guide-flee', encounterId: encounter.id });
  };

  return (
    <div className="guide-scene">
      <div className="guide-main">
        <section className={'guide-place' + (encounter.art?.path ? '' : ' is-plain')}>
          {encounter.art?.path && <ArtImage path={encounter.art.path} alt={encounter.art.alt} eager />}
          <div><h2>{encounter.title}</h2><p><b>Опиши своїми словами.</b> {encounter.description}</p>{hp < maxHp && mode === null && <p>Герої вже били цього ворога: лишилося {hp} HP із {maxHp}.</p>}</div>
        </section>

        {mode === null && <section className="guide-step">
          <h3><span>1</span>Запитай: «Б’єтеся чи крадетеся?»</h3>
          <p>Розмова тут не діє: ворог не слухає. Якщо гравці пробують говорити, скажи, що він навіть не повернув голови.</p>
          <div className="guide-choices">
            <button type="button" className="guide-button is-main" onClick={() => start('fight')}>Бій</button>
            <button type="button" className="guide-button" aria-expanded={sneaking} onClick={() => setSneaking(!sneaking)}>Стелс</button>
          </div>
          {behind && <p className="guide-hint">Герої прийшли стежкою вздовж річки й стоять за спиною ворога. У бою перший удар кожного героя з перевагою.</p>}
          {sneaking && <div className="guide-note">
            <p><b>Одна спроба.</b> {solo ? 'Герой кидає' : 'Кожен герой кидає'} Схованість, складність {STEALTH_DC}. {heroes.length > 1 && 'Має вийти щонайменше в половини: ' + needHidden + ' із ' + heroes.length + '.'}</p>
            <p>{plainRules(encounter.nonCombatResolution)}</p>
            <button type="button" className="guide-button" onClick={() => onRoll({ what: 'Схованість', advantage: false, dc: STEALTH_DC })}>Кинути Схованість</button>
            {heroes.length > 0
              ? <>
                <p>Познач, у кого вийшло:</p>
                <div className="guide-choices" role="group" aria-label="У кого вийшло сховатися">{heroes.map((hero) => <button type="button" className="guide-button" key={hero.id} aria-pressed={hiddenIds.includes(hero.id)} onClick={() => setHiddenIds(hiddenIds.includes(hero.id) ? hiddenIds.filter((id) => id !== hero.id) : [...hiddenIds, hero.id])}>{hero.name}</button>)}</div>
                <button type="button" className={'guide-button' + (sneaked ? ' is-main' : '')} onClick={() => (sneaked ? sneak() : start('caught'))}>{sneaked ? 'Герої прокралися' : 'Не вийшло: починається бій'}</button>
              </>
              : <div className="guide-choices"><button type="button" className="guide-button is-main" onClick={sneak}>Герої прокралися</button><button type="button" className="guide-button" onClick={() => start('caught')}>Не вийшло: починається бій</button></div>}
            <p className="guide-hint">Ворог лишиться на місці. Якщо герої повернуться сюди, він знову стане на шляху.</p>
          </div>}
        </section>}

        {mode !== null && <>
          <section className="guide-step">
            <h3><span>1</span>Хід героїв</h3>
            {enemyFirst && <p className="guide-warning">{mode === 'caught' ? 'Героїв помітили: ворог ходить першим.' : 'Загроза ' + campaign.threat + ': ворог ходить першим.'} Почни з кроку 2.</p>}
            {behind && <p><b>Герої за спиною ворога.</b> Перший удар кожного героя з перевагою.</p>}
            <p>{solo ? 'Герой б’є' : 'Кожен герой б’є'} один раз за раунд: d20 + бонус атаки. Влучає, якщо вийшло не менше за <b>{stats.armorClass}</b>. Шкода: 1d4 рукою чи дрібною річчю, 1d6 ключкою або ломиком.</p>
            {heroes.length > 0 && <p>Бонус атаки: {heroes.map((hero) => hero.name + ' +' + (Math.max(hero.abilityMods?.strength ?? 0, hero.abilityMods?.dexterity ?? 0) + 2)).join(', ')}.</p>}
            <div className="guide-counter" role="status"><strong>Ворог: {hp} HP із {maxHp}</strong></div>
            {hp === 0
              ? <div className="guide-note"><p><b>Ворога здолано!</b> {encounter.retreatCondition}</p><p>Він зникає до кінця гри, а загроза спадає на 1.</p><button type="button" className="guide-button is-main" onClick={() => dispatch({ type: 'guide-finish-encounter', encounterId: encounter.id, status: 'overcome' })}>Завершити бій</button></div>
              : <><p>Герой влучив. Скільки шкоди?</p><div className="guide-choices" role="group" aria-label="Шкода ворогові">{hitSizes.map((amount) => <button type="button" className="guide-button" key={amount} onClick={() => hit(amount)}>−{amount}</button>)}</div></>}
            {hp < maxHp && <button type="button" className="guide-link" onClick={() => hit(-1)}>Повернути ворогові 1 HP</button>}
          </section>

          {hp > 0 && <section className="guide-step">
            <h3><span>2</span>Хід ворога</h3>
            <p>{solo ? 'Ворог робить одну дію зі списку.' : 'Ворог робить дві дії зі списку, краще по різних героях.'} Він кидає d20 + {stats.attackBonus} проти захисту героя й завдає <b>{damage}</b> шкоди.{campaign.threat === 4 && ' Загроза 4: він нападає з перевагою.'}</p>
            <ol className="guide-turn">{encounter.actions.map((action) => <li key={action.name}><b>{action.name}.</b> {plainRules(action.effect)}</li>)}</ol>
            {solo && <p className="guide-hint"><b>Для одного героя.</b> {plainRules(encounter.soloRule)}</p>}
            {heroes.length > 0 && <><p>Ворог влучив. У кого?</p><div className="guide-choices" role="group" aria-label="Кого поранено">{heroes.map((hero) => <button type="button" className="guide-button" key={hero.id} disabled={hero.hp === 0} onClick={() => dispatch({ type: 'change-hp', characterId: hero.id, delta: -damage })}>{hero.name}: {hero.hp} HP, −{damage}</button>)}</div></>}
            <p>Тоді знову ходять герої.</p>
          </section>}
        </>}
      </div>

      <aside className="guide-side">
        <FallHints campaign={campaign} dispatch={dispatch} />
        {mode !== null && hp > 0 && (heroes.length === 0 || heroes.some((hero) => hero.hp > 0)) && <section className="guide-card">
          <h3>{fallHints.flee.title}</h3>
          <p>{fallHints.flee.text}</p>
          <p>{fallHints.flee.rule}</p>
          {fleeing
            ? <><p>Останній удар: d20 + {stats.attackBonus}. У кого влучив?</p><div className="guide-choices"><button type="button" className="guide-button" onClick={() => flee(null)}>Ні в кого</button>{heroes.filter((hero) => hero.hp > 0).map((hero) => <button type="button" className="guide-button" key={hero.id} onClick={() => flee(hero.id)}>{hero.name}: −{damage}</button>)}</div></>
            : <button type="button" className="guide-button" onClick={() => setFleeing(true)}>Герої тікають</button>}
        </section>}
        {mode === null && <section className="guide-card"><h3>Герої ще не готові?</h3><p>Вони можуть відійти, перепочити або пошукати щось корисне. Ворог нікуди не дінеться.</p><button type="button" className="guide-button" onClick={() => dispatch({ type: 'guide-finish-encounter', encounterId: encounter.id, status: 'withdrew' })}>Відійти</button></section>}
        <section className="guide-card"><h3>Гарна ідея гравця</h3><p>Світло, шум, вогнегасник або хитрість дають перевагу на один удар чи на Схованість. Бою вони не скасовують.</p></section>
        {encounter.tactics && <section className="guide-card is-secret"><h3>Не кажи гравцям</h3><p>{plainRules(encounter.tactics)}</p></section>}
      </aside>
    </div>
  );
}
