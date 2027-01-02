import type { Dispatch } from 'react';
import { stationSignal } from '../../content/adventure/guide';
import type { CampaignAction, CampaignState } from '../campaign/campaign-state';
import { crossingParts } from './guide-logic';

/* The scene that opens the way across the railway: three finds, no roll. */
export function StationSignal({ campaign, dispatch, step }: { campaign: CampaignState; dispatch: Dispatch<CampaignAction>; step: number }) {
  const parts = crossingParts(campaign);
  const missing = parts.filter((part) => !part.have);
  const open = (missingOne: boolean) => dispatch({ type: 'guide-open-crossing', missingOne });
  const reward = 'Герої отримають 2-й рівень і всі HP.';
  return (
    <section className="guide-step">
      <h3><span>{step}</span>Спини поїзд-привид</h3>
      <p>Поїзд перекриває галерею. Він спиниться лише на зелене світло сигнальника. Кидок не потрібен.</p>
      <ul className="guide-facts">{parts.map((part) => <li key={part.id} className={part.have ? 'is-got' : ''}><span aria-hidden="true">{part.have ? '✓' : '○'}</span><span>{part.label}{!part.have && ': ' + part.where}</span></li>)}</ul>
      {missing.length === 0 && <>
        <p>Хай гравці самі покажуть сигнал рукою чи ліхтариком: два коротких, один довгий. Тоді прочитай уголос:</p>
        <div className="guide-read"><p>{stationSignal.readAloud}</p></div>
        <p className="guide-label">Сторож станції каже з гучномовця</p>
        <blockquote>{stationSignal.keeper}</blockquote>
        <button type="button" className="guide-button is-main" onClick={() => open(false)}>Поїзд спинився, галерея відкрита</button>
        <p className="guide-hint">{reward}</p>
      </>}
      {missing.length === 1 && <div className="guide-note">
        <p><b>Гра триває вже понад 75 хвилин?</b> Тоді не змушуй героїв шукати останню річ. Сторож станції каже:</p>
        <blockquote>{stationSignal.withoutOne}</blockquote>
        <button type="button" className="guide-button" onClick={() => open(true)}>Пропустити без неї: загроза +1</button>
        <p className="guide-hint">{reward} Скажи їм також, що голос у рації приходить не з диспетчерської.</p>
      </div>}
      {missing.length > 1 && <p className="guide-hint">Хай герої роздивляться поїзд і зрозуміють, чого бракує. Тоді веди їх далі.</p>}
    </section>
  );
}
