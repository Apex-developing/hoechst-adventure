import { useEffect, useRef, useState, type Dispatch, type ReactNode } from 'react';
import { archetypes, archetypeStats, abilityLabels, abilityKeys, skillAbility, skillChoices } from '../characters/character-rules';
import type { AbilityKey, CampaignAction, CampaignCharacter, CampaignState } from '../campaign/campaign-state';
import { fallHints } from '../../content/adventure/guide';
import { FallHints } from './FallHints';
import { missedClues, nextTarget, placeGuide, placeName, shouldLevelUp } from './guide-logic';

interface GuideDialogProps { title: string; onClose: () => void; children: ReactNode }

/* Mounted only while open, so every opening starts from a clean state. */
export function GuideDialog({ title, onClose, children }: GuideDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog className="guide-dialog" ref={ref} aria-label={title} onClose={onClose}>
      <header><h2>{title}</h2><button type="button" className="guide-button" onClick={onClose}>Закрити</button></header>
      {children}
    </dialog>
  );
}

interface CampaignProps { campaign: CampaignState; dispatch: Dispatch<CampaignAction> }

export function StuckDialog({ campaign, dispatch, onClose, onRoll }: CampaignProps & { onClose: () => void; onRoll: () => void }) {
  const [open, setOpen] = useState<'silent' | 'clue' | 'fog' | 'offscript' | 'time' | null>(null);
  const target = nextTarget(campaign);
  const missed = missedClues(campaign);
  const toggle = (id: typeof open) => setOpen(open === id ? null : id);
  return (
    <GuideDialog title="Гравці застрягли" onClose={onClose}>
      <p className="guide-lead">Це буває в кожній грі. Обери, що сталося.</p>
      <div className="guide-stuck">
        <button type="button" className="guide-stuck-choice" aria-expanded={open === 'silent'} onClick={() => toggle('silent')}>Мовчать або не знають, куди йти</button>
        {open === 'silent' && <div className="guide-stuck-answer">
          <p className="guide-label">Скажи голосом рації</p>
          <blockquote>{target.radioLine}</blockquote>
          <p>Радимо вести їх сюди: <b>{placeName(target.placeId)}</b>. {target.reason}</p>
          <p className="guide-label">Або запитай</p>
          <blockquote>{placeGuide(campaign.currentAnchorId).ask}</blockquote>
        </div>}
        <button type="button" className="guide-stuck-choice" aria-expanded={open === 'clue'} onClick={() => toggle('clue')}>Пропустили важливу підказку</button>
        {open === 'clue' && <div className="guide-stuck-answer">
          {missed.length === 0
            ? <p>У місцях, де герої вже були, усе розказано. Веди їх далі.</p>
            : <>
              <p>Просто розкажи її зараз, без кидка. Герой міг щойно це згадати або помітити.</p>
              {missed.slice(0, 4).map((clue) => <div className="guide-row" key={clue.id}><div><b>{clue.title}</b><p>{clue.fact}</p></div><button type="button" className="guide-button" onClick={() => dispatch({ type: 'reveal-clue', clueId: clue.id })}>Розказано</button></div>)}
            </>}
        </div>}
        <button type="button" className="guide-stuck-choice" aria-expanded={open === 'fog'} onClick={() => toggle('fog')}>Ідуть у туман або до річки</button>
        {open === 'fog' && <div className="guide-stuck-answer">
          <p className="guide-label">Скажи</p>
          <blockquote>За кілька кроків зникає все, крім ваших рук. Ви йдете прямо, рахуєте кроки… і виходите на те саме місце, звідки зайшли. Тільки небо вже інше.</blockquote>
          <p>Нікому не боляче, але минає одна варта. Крізь туман вийти з району не можна.</p>
          <button type="button" className="guide-button" onClick={() => { dispatch({ type: 'advance-watch', count: 1 }); onClose(); }}>Минула одна варта</button>
        </div>}
        <button type="button" className="guide-stuck-choice" aria-expanded={open === 'offscript'} onClick={() => toggle('offscript')}>Придумали те, чого немає в пригоді</button>
        {open === 'offscript' && <div className="guide-stuck-answer">
          <p className="guide-label">Скажи</p>
          <blockquote>Гарна ідея! Як саме ти це робиш?</blockquote>
          <p>Якщо це легко, хай просто вийде. Якщо ризиковано, попроси кидок: 10 легко, 14 непросто, 18 дуже важко.</p>
          <button type="button" className="guide-button" onClick={onRoll}>Кинути перевірку</button>
        </div>}
        <button type="button" className="guide-stuck-choice" aria-expanded={open === 'time'} onClick={() => toggle('time')}>Час гри спливає</button>
        {open === 'time' && <div className="guide-stuck-answer">
          <p>Можна перейти одразу до фіналу. Герої опиняться біля промзони вночі, на 2-му рівні. Якщо в них немає жодного ключа, вони отримають медальйон. Поїзд, розвилку й тінь біля брами ви пропустите.</p>
          <p className="guide-label">Скажи голосом рації</p>
          <blockquote>Часу більше немає. Я притримав поїзд, скільки міг. Ідіть просто до промислової зони, браму відчинено.</blockquote>
          <button type="button" className="guide-button is-main" onClick={() => { dispatch({ type: 'guide-shortcut' }); onClose(); }}>Перейти до фіналу</button>
        </div>}
      </div>
    </GuideDialog>
  );
}

const difficulties = [{ value: 10, label: 'Легко' }, { value: 14, label: 'Непросто' }, { value: 18, label: 'Дуже важко' }] as const;

function d20() {
  return 1 + Math.floor(Math.random() * 20);
}

export interface RollPreset { what: string; advantage: boolean; dc?: number }

export function RollDialog({ campaign, preset, onClose }: { campaign: CampaignState; preset?: RollPreset | null; onClose: () => void }) {
  const [heroId, setHeroId] = useState(campaign.characters[0]?.id ?? '');
  const [what, setWhat] = useState(preset?.what ?? 'Уважність');
  const [dc, setDc] = useState<number>(preset?.dc ?? 14);
  const [advantage, setAdvantage] = useState(preset?.advantage ?? false);
  const [dice, setDice] = useState<number[] | null>(null);
  const hero = campaign.characters.find((entry) => entry.id === heroId) ?? null;
  const ability: AbilityKey = skillAbility[what] ?? (what as AbilityKey);
  const stats = hero ? hero.abilityMods ?? archetypeStats[hero.archetype as keyof typeof archetypeStats] ?? archetypeStats.Дослідник : null;
  const trained = Boolean(hero?.trainedSkills.includes(what));
  const modifier = (stats?.[ability] ?? 0) + (trained ? 2 : 0);
  const best = dice ? Math.max(...dice) : null;
  const total = best === null ? null : best + modifier;
  const signed = (modifier < 0 ? '− ' : '+ ') + Math.abs(modifier);
  return (
    <GuideDialog title="Кинути перевірку" onClose={onClose}>
      <p className="guide-lead">Гравець кидає d20 і додає бонус героя. Якщо вийшло не менше за складність, це успіх.</p>
      <div className="guide-form">
        {campaign.characters.length > 0 && <label>Хто<select value={heroId} onChange={(event) => { setHeroId(event.target.value); setDice(null); }}>{campaign.characters.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>}
        <label>Що робить<select value={what} onChange={(event) => { setWhat(event.target.value); setDice(null); }}>
          <optgroup label="Навички">{skillChoices.map((skill) => <option key={skill} value={skill}>{skill}</option>)}</optgroup>
          <optgroup label="Характеристики">{abilityKeys.map((key) => <option key={key} value={key}>{abilityLabels[key]}</option>)}</optgroup>
        </select></label>
      </div>
      <div className="guide-choices" role="group" aria-label="Складність">
        {preset?.dc && !difficulties.some((entry) => entry.value === preset.dc) && <button type="button" className="guide-button" aria-pressed={dc === preset.dc} onClick={() => setDc(preset.dc!)}>Для цієї сцени: {preset.dc}</button>}
        {difficulties.map((entry) => <button type="button" key={entry.value} className="guide-button" aria-pressed={dc === entry.value} onClick={() => setDc(entry.value)}>{entry.label}: {entry.value}</button>)}
      </div>
      <label className="guide-check"><input type="checkbox" checked={advantage} onChange={(event) => { setAdvantage(event.target.checked); setDice(null); }} />Перевага: кидаємо двічі й беремо більше</label>
      <p>{hero ? <>Бонус героя: <b>{signed}</b>{trained ? ' (навичка вивчена)' : ''}.</> : 'Героїв ще не додано, тому бонус 0.'} Справжній кубик теж підходить: додайте до нього цей бонус.</p>
      <div className="guide-roll">
        <button type="button" className="guide-button is-main" onClick={() => setDice(advantage ? [d20(), d20()] : [d20()])}>Кинути d20</button>
        <p role="status">{total !== null && dice && <><strong className={total >= dc ? 'is-success' : 'is-failure'}>{total >= dc ? 'Вийшло!' : 'Не вийшло'}</strong> {dice.length > 1 ? 'Кубики ' + dice.join(' і ') + ', більший ' + best : 'Кубик ' + best} {signed} = {total} проти {dc}</>}</p>
      </div>
    </GuideDialog>
  );
}

const starterSkills: Record<(typeof archetypes)[number], string[]> = {
  Дослідник: ['Розслідування', 'Уважність', 'Схованість'],
  'Майстер на всі руки': ['Розслідування', 'Акробатика', 'Переконання'],
  'Опора команди': ['Заспокоєння', 'Переконання', 'Витривалість'],
};
const archetypeHints: Record<(typeof archetypes)[number], string> = {
  Дослідник: 'шукає й помічає',
  'Майстер на всі руки': 'лагодить і відчиняє',
  'Опора команди': 'допомагає друзям',
};

export function QuickHeroForm({ dispatch }: { dispatch: Dispatch<CampaignAction> }) {
  const [name, setName] = useState('');
  const [archetype, setArchetype] = useState<(typeof archetypes)[number]>('Дослідник');
  function add() {
    const cleanName = name.trim();
    if (!cleanName) return;
    const stats = archetypeStats[archetype];
    const maxHp = Math.max(8, 10 + stats.constitution);
    const character: CampaignCharacter = {
      id: typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : 'hero-' + Date.now().toString(36),
      name: cleanName, archetype, level: 1, hp: maxHp, maxHp, armorClass: 10 + stats.dexterity,
      trainedSkills: [...starterSkills[archetype]], itemIds: [], abilityMods: stats, personalGoal: '', equipment: [],
    };
    dispatch({ type: 'upsert-character', character });
    setName('');
  }
  return (
    <form className="guide-form" onSubmit={(event) => { event.preventDefault(); add(); }}>
      <label>Ім’я героя<input value={name} maxLength={40} onChange={(event) => setName(event.target.value)} /></label>
      <label>Хто це<select value={archetype} onChange={(event) => setArchetype(event.target.value as (typeof archetypes)[number])}>{archetypes.map((entry) => <option key={entry} value={entry}>{entry}: {archetypeHints[entry]}</option>)}</select></label>
      <button type="submit" className="guide-button" disabled={!name.trim()}>Додати героя</button>
    </form>
  );
}

export function HeroesDialog({ campaign, dispatch, onClose, onOpenSheets }: CampaignProps & { onClose: () => void; onOpenSheets: () => void }) {
  return (
    <GuideDialog title="Герої та HP" onClose={onClose}>
      {campaign.characters.length === 0 && <p className="guide-lead">Героїв ще немає. Додай їх тут: навички підставляться самі.</p>}
      {campaign.characters.map((hero) => (
        <div className="guide-hero" key={hero.id}>
          <div><b>{hero.name}</b><p>{hero.archetype ?? 'Герой'}, рівень {hero.level}, захист {hero.armorClass}</p>{hero.hp === 0 && <p className="guide-warning">{fallHints.one.text}</p>}</div>
          <div className="guide-hp">
            <button type="button" className="guide-button" aria-label={hero.name + ': мінус 1 HP'} disabled={hero.hp === 0} onClick={() => dispatch({ type: 'change-hp', characterId: hero.id, delta: -1 })}>−</button>
            <strong>{hero.hp} / {hero.maxHp}</strong>
            <button type="button" className="guide-button" aria-label={hero.name + ': плюс 1 HP'} disabled={hero.hp === hero.maxHp} onClick={() => dispatch({ type: 'change-hp', characterId: hero.id, delta: 1 })}>+</button>
          </div>
        </div>
      ))}
      <FallHints campaign={campaign} dispatch={dispatch} />
      {shouldLevelUp(campaign) && <div className="guide-note"><p>Герої вже пройшли половину пригоди. Час для 2-го рівня: +5 HP і сильніший прийом.</p><button type="button" className="guide-button is-main" onClick={() => dispatch({ type: 'level-up-all' })}>Підвищити рівень</button></div>}
      <QuickHeroForm dispatch={dispatch} />
      <button type="button" className="guide-link" onClick={onOpenSheets}>Відкрити повні аркуші героїв</button>
    </GuideDialog>
  );
}
