import type { Dispatch } from 'react';
import { introGroupBridge, introReadAloud } from '../../content/adventure/guide';
import type { CampaignAction, CampaignState } from '../campaign/campaign-state';
import { QuickHeroForm } from './GuideDialogs';

interface PrepViewProps { campaign: CampaignState; dispatch: Dispatch<CampaignAction>; onOpenPrint: () => void; onOpenSheets: () => void; onOpenCampaigns: () => void }

export function PrepView({ campaign, dispatch, onOpenPrint, onOpenSheets, onOpenCampaigns }: PrepViewProps) {
  const done = campaign.guide?.prepDone ?? [];
  const toggle = (id: string, label: string) => dispatch({
    type: 'guide-update',
    patch: { prepDone: done.includes(id) ? done.filter((entry) => entry !== id) : [...done, id] },
    label: 'Підготовка: ' + label + (done.includes(id) ? ' ще не готово.' : ' готово.'),
  });
  const check = (id: string, label: string) => <label className="guide-check"><input type="checkbox" checked={done.includes(id)} onChange={() => toggle(id, label)} />Готово</label>;
  return (
    <div className="guide-prep">
      <h2>Підготовка за 10 хвилин</h2>
      <p className="guide-lead">Читати всю пригоду наперед не треба. Додаток показуватиме, що казати й робити на кожному кроці.</p>

      <section className="guide-step">
        <h3><span>1</span>Додай героїв</h3>
        <p>Зараз обрано формат: <b>{campaign.mode === 'solo' ? 'один гравець' : 'група'}</b>. <button type="button" className="guide-link" onClick={onOpenCampaigns}>Почати кампанію в іншому форматі</button></p>
        {campaign.characters.length > 0 && <ul>{campaign.characters.map((hero) => <li key={hero.id}><b>{hero.name}</b>, {hero.archetype}, {hero.maxHp} HP</li>)}</ul>}
        <QuickHeroForm dispatch={dispatch} />
      </section>

      <section className="guide-step">
        <h3><span>2</span>Поклади на стіл</h3>
        <ul><li>Кубик d20 або цей додаток замість нього.</li><li>Аркуш героя й олівець для кожного гравця.</li><li>Мапу району. Гравці водитимуть по ній пальцем.</li></ul>
        <button type="button" className="guide-link" onClick={onOpenSheets}>Надрукувати аркуші героїв</button>
        <button type="button" className="guide-link" onClick={onOpenPrint}>Надрукувати мапу й картки</button>
        {check('table', 'стіл')}
      </section>

      <section className="guide-step">
        <h3><span>3</span>Запам’ятай п’ять правил</h3>
        <ol className="guide-turn">
          <li><b>Герой робить щось ризиковане.</b> Гравець кидає d20 і додає бонус. Потрібно 10, якщо легко, 14, якщо непросто, 18, якщо дуже важко.</li>
          <li><b>Підказки даються без кидка.</b> Герої роздивилися місце, отже, вони знають.</li>
          <li><b>Невдача не зупиняє гру.</b> Вона має ціну: шум, час або загублена річ. На 0 HP герой непритомніє, але не гине.</li>
          <li><b>Не з усіма можна домовитися.</b> П’ятьох ворогів герої або перемагають, або обходять крадькома. Додаток скаже, коли це так.</li>
          <li><b>Перевага.</b> Гравець кидає два кубики й бере кращий. Перешкода: бере гірший.</li>
        </ol>
        <p className="guide-hint">У сутичці кожен герой має 3 дії за хід: перейти, взаємодіяти, атакувати, допомогти або сховатися.</p>
        {check('rules', 'правила')}
      </section>

      <section className="guide-step">
        <h3><span>4</span>Прочитай уголос і починай</h3>
        <div className="guide-read">{introReadAloud.map((line) => <p key={line}>{line}</p>)}{campaign.mode === 'group' && <p>{introGroupBridge}</p>}</div>
        <button type="button" className="guide-button is-main" onClick={() => dispatch({ type: 'guide-update', patch: { introDone: true }, label: 'Гру почато.' })}>Почати гру</button>
      </section>
    </div>
  );
}
