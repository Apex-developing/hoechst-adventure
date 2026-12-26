import { useState, type Dispatch } from 'react';
import { threatEvents } from '../../content/adventure/guide';
import { safeRestAnchorIds, type CampaignAction, type CampaignState } from '../campaign/campaign-state';

/* Threat 3 and 4 are not just numbers: something attacks at once, and the threat then falls back to 2. */
export function ThreatEvent({ campaign, dispatch }: { campaign: CampaignState; dispatch: Dispatch<CampaignAction> }) {
  const [hurtIds, setHurtIds] = useState<string[]>([]);
  if (campaign.threat < 3 || (campaign.threat === 3 && safeRestAnchorIds.has(campaign.currentAnchorId))) return null;
  const event = threatEvents[campaign.threat as 3 | 4];
  const toggle = (id: string) => setHurtIds(hurtIds.includes(id) ? hurtIds.filter((entry) => entry !== id) : campaign.threat === 3 ? [id] : [...hurtIds, id]);
  return (
    <section className="guide-step">
      <h3>{event.title}</h3>
      <div className="guide-read"><p>{event.readAloud}</p></div>
      <p>{event.rule}</p>
      {campaign.characters.length > 0 && <div className="guide-choices" role="group" aria-label="Хто не впорався">
        {campaign.characters.map((hero) => <button type="button" className="guide-button" key={hero.id} aria-pressed={hurtIds.includes(hero.id)} onClick={() => toggle(hero.id)}>Не впорався: {hero.name}</button>)}
      </div>}
      <button type="button" className="guide-button is-main" onClick={() => { dispatch({ type: 'guide-threat-event', hurtIds }); setHurtIds([]); }}>{hurtIds.length ? 'Зняти по 2 HP, загроза спадає до 2' : 'Усі впоралися, загроза спадає до 2'}</button>
    </section>
  );
}
