import { useMemo, useState, type FormEvent, type Dispatch } from 'react';
import { clues, inferences } from '../../content/adventure/clues';
import { nodes } from '../../content/adventure/nodes';
import { transitAnchors } from '../../content/adventure/routes';
import type { CampaignAction, CampaignState } from '../campaign/campaign-state';
import { watches } from '../campaign/campaign-state';

interface JournalViewProps {
  campaign: CampaignState;
  dispatch: Dispatch<CampaignAction>;
}

const anchorLabels = new Map([
  ...nodes.map((node) => [node.id, node.mapLabel] as const),
  ...transitAnchors.map((anchor) => [anchor.id, anchor.label] as const),
]);

const phaseLabel = (phase: 'day' | 'night' | 'either') => phase === 'either' ? 'Будь-яка' : phase === 'day' ? 'День' : 'Ніч';
const categoryLabels: Record<CampaignState['log'][number]['category'], string> = { time: 'Час', travel: 'Маршрут', clue: 'Доказ', encounter: 'Зустріч', npc: 'NPC', item: 'Предмет', note: 'Нотатка', campaign: 'Кампанія' };

export function JournalView({ campaign, dispatch }: JournalViewProps) {
  const [clueFilter, setClueFilter] = useState<'all' | 'known' | 'unknown'>('all');
  const [nodeFilter, setNodeFilter] = useState('all');
  const [phaseFilter, setPhaseFilter] = useState<'all' | 'day' | 'night'>('all');
  const [draftNote, setDraftNote] = useState('');
  const knownIds = new Set(campaign.knownClueIds);

  const visibleClues = useMemo(() => clues.filter((clue) => {
    const known = knownIds.has(clue.id);
    const matchesStatus = clueFilter === 'all' || (clueFilter === 'known' ? known : !known);
    const matchesNode = nodeFilter === 'all' || clue.nodeIds.includes(nodeFilter);
    const matchesPhase = phaseFilter === 'all' || clue.phase === 'either' || clue.phase === phaseFilter;
    return matchesStatus && matchesNode && matchesPhase;
  }), [campaign.knownClueIds, clueFilter, nodeFilter, phaseFilter]);

  const inferenceProgress = inferences.map((inference) => {
    const supporting = clues.filter((clue) => inference.supportingClueIds.includes(clue.id) && knownIds.has(clue.id));
    const sources = new Set(supporting.flatMap((clue) => clue.nodeIds));
    return { inference, foundClues: supporting, sourceCount: sources.size, ready: sources.size >= inference.requiredDistinctSources };
  });
  const recentLog = [...campaign.log].slice(-40).reverse();

  function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const note = draftNote.trim();
    if (!note) return;
    dispatch({ type: 'add-gm-note', note });
    setDraftNote('');
  }

  return (
    <div className="journal-workspace">
      <section className="journal-summary-row">
        <article className="panel journal-summary-card"><p className="eyebrow">ФАКТИ В ГЕРОЇВ</p><strong>{campaign.knownClueIds.length} / {clues.length}</strong><span>доказів стали відомі</span></article>
        <article className="panel journal-summary-card"><p className="eyebrow">ДМ-МАРКЕРИ</p><strong>{inferenceProgress.filter((entry) => entry.ready).length} / {inferences.length}</strong><span>висновків мають достатньо джерел</span></article>
        <article className="panel journal-summary-card"><p className="eyebrow">ПОДІЇ СЕСІЇ</p><strong>{campaign.log.length}</strong><span>записів у журналі кампанії</span></article>
      </section>

      <section className="panel journal-evidence-panel">
        <div className="panel-heading"><div><p className="eyebrow">ДОКАЗИ · ФАКТИ ДЛЯ ГЕРОЇВ</p><h3>Що вже відомо</h3></div><span className="quiet-badge">Гумшоу · ключові дані без кидка</span></div>
        <div className="journal-filters">
          <label><span>Статус</span><select value={clueFilter} onChange={(event) => setClueFilter(event.target.value as typeof clueFilter)}><option value="all">Усі докази</option><option value="known">Відомі героям</option><option value="unknown">Ще не відкриті</option></select></label>
          <label><span>Локація</span><select value={nodeFilter} onChange={(event) => setNodeFilter(event.target.value)}><option value="all">Усі локації</option>{nodes.map((node) => <option value={node.id} key={node.id}>{node.mapLabel}</option>)}{transitAnchors.map((anchor) => <option value={anchor.id} key={anchor.id}>{anchor.label}</option>)}</select></label>
          <label><span>Фаза</span><select value={phaseFilter} onChange={(event) => setPhaseFilter(event.target.value as typeof phaseFilter)}><option value="all">Будь-яка фаза</option><option value="day">День</option><option value="night">Ніч</option></select></label>
        </div>
        <div className="journal-clue-list">
          {visibleClues.length === 0 && <p className="empty-state">За цими фільтрами доказів немає.</p>}
          {visibleClues.map((clue) => {
            const isKnown = knownIds.has(clue.id);
            return <article className={'journal-clue-card ' + (isKnown ? 'is-known' : '')} key={clue.id}>
              <div className="journal-clue-card-top"><div><span className="journal-clue-phase">{phaseLabel(clue.phase)}</span><strong>{clue.title}</strong></div><span className={'journal-clue-state ' + (isKnown ? 'is-known' : '')}>{isKnown ? 'Відомий героям' : clue.delivery === 'automatic' ? 'Після огляду' : 'Після NPC'}</span></div>
              <p>{clue.fact}</p>
              <div className="journal-clue-meta"><span>{clue.nodeIds.map((id) => anchorLabels.get(id) ?? id).join(' · ')}</span><span>{clue.delivery === 'automatic' ? 'гарантований' : 'через розмову'}</span></div>
              {clue.inferenceIds.length > 0 && <div className="journal-clue-theories">Підтримує: {clue.inferenceIds.map((id) => inferences.find((inference) => inference.id === id)?.conclusion).filter(Boolean).join(' · ')}</div>}
              {isKnown
                ? <button type="button" className="inline-undo-button" onClick={() => dispatch({ type: 'hide-clue', clueId: clue.id })}>Прибрати з відомих</button>
                : <button type="button" className="secondary-button" onClick={() => dispatch({ type: 'reveal-clue', clueId: clue.id })}>Позначити факт відомим героям</button>}
            </article>;
          })}
        </div>
      </section>

      <section className="journal-inference-panel">
        <div className="panel-heading"><div><p className="eyebrow">ПОЛЕ ВИСНОВКІВ · ДЛЯ ДМ</p><h3>Що підказують докази</h3></div><span className="quiet-badge">Не розкривається автоматично</span></div>
        <div className="journal-inference-grid">
          {inferenceProgress.map(({ inference, foundClues, sourceCount, ready }) => <article className={'panel inference-card ' + (ready ? 'is-ready' : '')} key={inference.id}>
            <div className="inference-state">{ready ? 'Є достатньо підстав' : 'Ще бракує доказів'} · {sourceCount} / {inference.requiredDistinctSources} джерел</div>
            <h4>{inference.conclusion}</h4>
            <p>{foundClues.length} із {inference.supportingClueIds.length} пов’язаних зачіпок у журналі героїв.</p>
          </article>)}
        </div>
      </section>

      <div className="journal-lower-grid">
        <section className="panel journal-notes-panel">
          <div className="panel-heading"><div><p className="eyebrow">ПРИВАТНО · ЛИШЕ ДМ</p><h3>Робочі нотатки</h3></div><span>{campaign.gmNotes.length}</span></div>
          <form className="journal-note-form" onSubmit={addNote}><label className="visually-hidden" htmlFor="gm-note-input">Нова нотатка ДМ</label><textarea id="gm-note-input" value={draftNote} onChange={(event) => setDraftNote(event.target.value)} placeholder="Гіпотеза, ім’я персонажа чи нагадування для наступної варти…" rows={3} /><button className="secondary-button" type="submit" disabled={!draftNote.trim()}>Зберегти нотатку</button></form>
          {campaign.gmNotes.length === 0 ? <p className="empty-state">Приватних нотаток поки немає.</p> : <ul className="journal-note-list">{campaign.gmNotes.map((note, index) => <li key={index}><p>{note}</p><button className="route-status-button" type="button" aria-label="Видалити нотатку" onClick={() => dispatch({ type: 'remove-gm-note', index })}>Видалити</button></li>)}</ul>}
        </section>

        <section className="panel journal-log-panel">
          <div className="panel-heading"><div><p className="eyebrow">ХІД КАМПАНІЇ</p><h3>Останні записи</h3></div><span>{campaign.log.length} подій</span></div>
          {recentLog.length === 0 ? <p className="empty-state">Записи з’являться після переходу, огляду чи зміни статусу.</p> : <ol className="journal-log-list">{recentLog.map((entry) => <li key={entry.id}>
            <span className="journal-log-watch">{watches[entry.watchIndex].label} · {phaseLabel(entry.phase)}</span>
            <div><strong>{categoryLabels[entry.category]}</strong><p>{entry.text}</p><small>{entry.anchorId ? anchorLabels.get(entry.anchorId) ?? entry.anchorId : ''}</small></div>
            <time dateTime={entry.createdAt}>{new Intl.DateTimeFormat('uk-UA', { hour: '2-digit', minute: '2-digit' }).format(new Date(entry.createdAt))}</time>
            <button type="button" className="inline-undo-button journal-log-remove" aria-label={'Видалити запис: ' + entry.text} title="Видалити запис (стан гри не змінюється)" onClick={() => dispatch({ type: 'remove-log-entry', entryId: entry.id })}>×</button>
          </li>)}</ol>}
        </section>
      </div>
    </div>
  );
}
