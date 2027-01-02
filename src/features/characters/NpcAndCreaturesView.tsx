import { useState, type Dispatch } from 'react';
import { ArtImage } from '../../components/ArtImage';
import { encounters } from '../../content/adventure/encounters';
import { nodes } from '../../content/adventure/nodes';
import { npcs } from '../../content/adventure/npcs';
import type { CampaignAction, CampaignState, EncounterStatus, NpcStatus } from '../campaign/campaign-state';

interface NpcAndCreaturesViewProps {
  campaign: CampaignState;
  dispatch: Dispatch<CampaignAction>;
}

const npcStatusLabels: Record<NpcStatus, string> = { unmet: 'Не зустрінутий', active: 'У сцені', helping: 'Допомагає', withdrew: 'Відійшов', overcome: 'Подоланий', removed: 'Вилучений' };
const encounterStatusLabels: Record<EncounterStatus, string> = { prepared: 'Підготовлена', 'in-play': 'У грі', completed: 'Виконана', overcome: 'Подолана', withdrew: 'Відійшла', removed: 'Вилучена' };
const dialogueLabels: Record<string, string> = { first: 'Перша зустріч', atBase: 'На базі', schoolTask: 'Завдання до школи', suspicious: 'Коли йому не довіряють', reveal: 'Розкриття', refusal: 'Якщо відмовились', greeting: 'Зустріч', bell: 'Про дзвін', guiding: 'Підказка ДМ', crypts: 'Про крипти', trains: 'Про потяги', radio: 'Про радіосигнал', aid: 'Умова допомоги', areYouKrampus: '«Ви Крампус?»', areYouKrampusProven: 'Коли герої знають напевно', whereParents: 'Про батьків', whyNotRiver: 'Про річку', insideFog: 'Про туман', whereAreYou: '«Де ви?»', medallion: 'Про медальйон', lens: 'Про лінзу', farewell: 'Прощання', whyLied: 'Чому збрехав', whyStones: 'Про камені зі знаками', whoRangBell: 'Чи він ударив у дзвін', areYouWell: '«Тобі там добре?»', whyBelieve: 'Чому йому вірити', ifShutdown: 'Що буде з ним, якщо все вимкнути' };

export function NpcAndCreaturesView({ campaign, dispatch }: NpcAndCreaturesViewProps) {
  const [tab, setTab] = useState<'npc' | 'creatures'>('npc');
  const creatures = encounters.filter((encounter) => encounter.kind === 'creature' || encounter.kind === 'boss');

  return (
    <div className="character-catalog">
      <div className="catalog-switch panel" role="tablist" aria-label="Перемкнути каталог персонажів">
        <button type="button" role="tab" aria-selected={tab === 'npc'} className={tab === 'npc' ? 'is-selected' : ''} onClick={() => setTab('npc')}>NPC · {npcs.length}</button>
        <button type="button" role="tab" aria-selected={tab === 'creatures'} className={tab === 'creatures' ? 'is-selected' : ''} onClick={() => setTab('creatures')}>Істоти й противники · {creatures.length}</button>
      </div>

      {tab === 'npc'
        ? <section className="npc-card-grid" aria-label="Неігрові персонажі">
          {npcs.map((npc) => {
            const status = campaign.npcStatuses[npc.id] ?? 'unmet';
            const linkedPlaces = npc.nodeIds.map((id) => nodes.find((node) => node.id === id)?.mapLabel ?? id);
            return <article className="panel npc-card" key={npc.id}>
              <div className="npc-card-art">
                {npc.portrait.path ? <ArtImage path={npc.portrait.path} alt={npc.portrait.alt} className="portrait-frame" /> : <div role="img" aria-label={'Місце для портрета: ' + npc.portrait.alt} className={'npc-portrait-placeholder ' + (npc.id.includes('krampus') ? 'is-radio' : npc.id.includes('caretaker') ? 'is-ghost' : 'is-station')}><span>{npc.id.includes('krampus') ? '∿' : npc.id.includes('caretaker') ? '✧' : '⌁'}</span><small>ПОРТРЕТ ЩЕ НЕ ДОДАНИЙ</small></div>}
                <span className="npc-status-stamp">{npcStatusLabels[status]}</span>
              </div>
              <div className="npc-card-body">
                <div><p className="eyebrow">{npc.role}</p><h2>{npc.name}</h2></div>
                <p className="npc-apparent"><strong>Що бачать герої:</strong> {npc.apparentIdentity}</p>
                <p className="npc-voice"><strong>Голос і манера:</strong> {npc.voice}</p>
                <p className="npc-locations"><strong>Локації:</strong> {linkedPlaces.join(' · ')}</p>
                <div className="npc-status-control"><label htmlFor={'npc-status-' + npc.id}>Статус</label><select id={'npc-status-' + npc.id} value={status} onChange={(event) => dispatch({ type: 'set-npc-status', npcId: npc.id, status: event.target.value as NpcStatus })}>{Object.entries(npcStatusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></div>
                <section className="npc-knowledge"><p className="eyebrow">ЗНАЄ</p><ul>{npc.knows.map((fact) => <li key={fact}>{fact}</li>)}</ul></section>
                <details className="npc-secret-details"><summary>Секрет ДМ і що приховує</summary><p>{npc.truth}</p><ul>{npc.withholds.map((secret) => <li key={secret}>{secret}</li>)}</ul></details>
                <details className="npc-dialogue-details"><summary>Репліки · {Object.keys(npc.dialogue).length}</summary><div>{Object.entries(npc.dialogue).map(([moment, line]) => <blockquote key={moment}><span>{dialogueLabels[moment] ?? moment}</span><p>«{line}»</p></blockquote>)}</div></details>
                <p className="npc-stat-note">Механічні характеристики не потрібні для цієї соціальної сцени. Якщо персонаж стане противником, підготуй окрему сутичку.</p>
              </div>
            </article>;
          })}
        </section>
        : <section className="creature-card-grid" aria-label="Істоти й противники">
          {creatures.map((creature) => {
            const status = campaign.encounterStatuses[creature.id] ?? 'prepared';
            return <article className="panel creature-card" key={creature.id}>
              <div className="creature-card-art">
                {creature.art?.path && <ArtImage path={creature.art.path} alt={creature.art.alt} className="creature-frame" />}
                <span>{creature.risk} · {creature.phase === 'night' ? 'ніч' : creature.phase === 'day' ? 'день' : 'будь-коли'}</span>
                <strong>{creature.title}</strong>
                {!creature.art?.path && <small>ЗОБРАЖЕННЯ ЩЕ НЕ ДОДАНЕ</small>}
              </div>
              <div className="creature-card-body">
                <p className="creature-description">{creature.description}</p>
                {creature.stats
                  ? <div className="creature-stat-grid"><div><span>КЗ</span><strong>{creature.stats.armorClass}</strong></div><div><span>HP</span><strong>{creature.stats.hitPoints}{creature.soloHitPoints ? '/' + creature.soloHitPoints : ''}</strong></div><div><span>Атака</span><strong>+{creature.stats.attackBonus}</strong></div><div><span>Шкода</span><strong>{creature.stats.damage}{creature.stats.soloDamage ? '/' + creature.stats.soloDamage : ''}</strong></div></div>
                  : <p className="creature-no-stats">Явище не має AC або HP; використовуйте шкалу успіхів.</p>}
                <section className="creature-action-list"><p className="eyebrow">ХОДИ ЗА ТРИ ДІЇ</p>{creature.actions.map((action) => <p key={action.name}><strong>{action.name} · {action.cost}</strong> — {action.effect}</p>)}</section>
                <div className="creature-resolution"><p className="eyebrow">{creature.forced ? 'ЛИШЕ БІЙ АБО СТЕЛС' : 'ПРОХІД БЕЗ БОЮ'}</p><p>{creature.nonCombatResolution}</p></div>
                <p className="creature-solo-note"><strong>Соло:</strong> {creature.soloRule}</p>
                <label className="creature-status-select"><span>Статус у кампанії</span><select value={status} onChange={(event) => dispatch({ type: 'set-encounter-status', encounterId: creature.id, status: event.target.value as EncounterStatus })}>{Object.entries(encounterStatusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
                {creature.retreatCondition && <details className="creature-retreat"><summary>Умова відступу</summary><p>{creature.retreatCondition}</p></details>}
              </div>
            </article>;
          })}
        </section>}
    </div>
  );
}
