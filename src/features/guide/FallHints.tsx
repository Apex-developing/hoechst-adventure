import type { Dispatch } from 'react';
import { fallHints } from '../../content/adventure/guide';
import type { CampaignAction, CampaignState } from '../campaign/campaign-state';

/* Appears by itself as soon as somebody drops to 0 HP, so the DM never has to remember the rule. */
export function FallHints({ campaign, dispatch }: { campaign: CampaignState; dispatch: Dispatch<CampaignAction> }) {
  const fallen = campaign.characters.filter((hero) => hero.hp === 0);
  if (!fallen.length) return null;
  const alone = campaign.characters.length === 1;
  if (fallen.length === campaign.characters.length) {
    const hint = fallHints.all;
    return <section className="guide-card is-secret" role="status">
      <h3>{alone ? hint.soloTitle : hint.title}</h3>
      <p>{hint.text} Скажи:</p>
      <blockquote>{alone ? hint.soloLine : hint.line}</blockquote>
      <p>{hint.rule}</p>
      <button type="button" className="guide-button is-main" onClick={() => dispatch({ type: 'guide-defeat' })}>{alone ? 'Герой отямлюється' : 'Герої отямлюються'}</button>
    </section>;
  }
  const hint = fallHints.one;
  return <section className="guide-card is-secret" role="status">
    <h3>{hint.title}</h3>
    <p>{hint.text} Скажи:</p>
    <blockquote>{hint.line}</blockquote>
    <p>{hint.rule}</p>
    <div className="guide-choices">{fallen.map((hero) => <button type="button" className="guide-button" key={hero.id} onClick={() => dispatch({ type: 'change-hp', characterId: hero.id, delta: 1 })}>Друг допоміг: {hero.name}, 1 HP</button>)}</div>
  </section>;
}
