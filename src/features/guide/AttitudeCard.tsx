import type { Dispatch } from 'react';
import type { CampaignAction, CampaignState, RadioAttitude } from '../campaign/campaign-state';

const attitudes: { id: RadioAttitude; label: string }[] = [
  { id: 'trust', label: 'Довіряють' },
  { id: 'doubt', label: 'Сумніваються' },
  { id: 'exposed', label: 'Здогадалися, хто це' },
];

/* The one choice the app cannot see by itself: do the heroes believe the voice? */
export function AttitudeCard({ campaign, dispatch }: { campaign: CampaignState; dispatch: Dispatch<CampaignAction> }) {
  return (
    <section className="guide-card">
      <h3>Як герої ставляться до голосу?</h3>
      <p className="guide-hint">Познач, коли це стане видно з гри. Від цього залежить фінал.</p>
      <div className="guide-choices">{attitudes.map((entry) => <button type="button" className="guide-button" key={entry.id} aria-pressed={campaign.guide?.radioAttitude === entry.id} onClick={() => dispatch({ type: 'guide-update', patch: { radioAttitude: entry.id }, label: 'Герої й голос у рації: ' + entry.label.toLowerCase() + '.' })}>{entry.label}</button>)}</div>
    </section>
  );
}
