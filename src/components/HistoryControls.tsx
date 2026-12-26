import { useEffect, useState } from 'react';
import { useCampaign } from '../storage/campaign-provider';

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/* Undo/redo buttons for the top bar, plus Ctrl/⌘+Z, Ctrl/⌘+Shift+Z and Ctrl+Y outside text fields. */
export function HistoryControls() {
  const { undo, redo, canUndo, canRedo, undoLabel, redoLabel } = useCampaign();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || isTypingTarget(event.target)) return;
      if (document.querySelector('dialog[open]')) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) { event.preventDefault(); undo(); }
      else if ((key === 'z' && event.shiftKey) || key === 'y') { event.preventDefault(); redo(); }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  return (
    <div className="history-controls" role="group" aria-label="Історія змін">
      <button type="button" className="history-button" onClick={undo} disabled={!canUndo} title={undoLabel ? 'Відмінити: ' + undoLabel + ' (Ctrl/⌘+Z)' : 'Немає дій для відміни'}>
        <span aria-hidden="true">↶</span><span className="history-button-label">Відмінити</span>
      </button>
      <button type="button" className="history-button" onClick={redo} disabled={!canRedo} title={redoLabel ? 'Повторити: ' + redoLabel + ' (Ctrl/⌘+Shift+Z)' : 'Немає дій для повтору'} aria-label="Повторити">
        <span aria-hidden="true">↷</span>
      </button>
    </div>
  );
}

/* Short notice after each change with a one-click undo. */
export function ChangeToast() {
  const { lastChange, changeRevision, undo, canUndo } = useCampaign();
  const [visibleRevision, setVisibleRevision] = useState<number | null>(null);

  useEffect(() => {
    if (!lastChange) return;
    setVisibleRevision(changeRevision);
    const timer = window.setTimeout(() => setVisibleRevision((current) => (current === changeRevision ? null : current)), 4000);
    return () => window.clearTimeout(timer);
  }, [changeRevision, lastChange]);

  if (!lastChange || visibleRevision !== changeRevision) return null;
  const prefix = lastChange.kind === 'undo' ? 'Відмінено: ' : lastChange.kind === 'redo' ? 'Повторено: ' : '';
  return (
    <div className="change-toast" role="status">
      <span>{prefix}{lastChange.label}</span>
      {lastChange.kind !== 'undo' && canUndo && <button type="button" onClick={undo}>Відмінити</button>}
      <button type="button" className="change-toast-close" aria-label="Закрити" onClick={() => setVisibleRevision(null)}>×</button>
    </div>
  );
}
