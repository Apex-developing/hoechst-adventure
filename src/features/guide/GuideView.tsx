import { useEffect, useRef, useState, type Dispatch } from 'react';
import { threatMeaning } from '../../content/adventure/guide';
import { watches, type CampaignAction, type CampaignState } from '../campaign/campaign-state';
import { EncounterScreen } from './EncounterScreen';
import { EpilogueView, FinaleView } from './FinaleView';
import { HeroesDialog, RollDialog, StuckDialog, type RollPreset } from './GuideDialogs';
import { FINALE_ID, introDone, stageIndex, stageLabels } from './guide-logic';
import { PrepView } from './PrepView';
import { SceneView } from './SceneView';

interface GuideViewProps {
  campaign: CampaignState;
  dispatch: Dispatch<CampaignAction>;
  onOpenMap: () => void;
  onOpenPrint: () => void;
  onOpenSheets: () => void;
  onOpenCampaigns: () => void;
}

export function GuideView({ campaign, dispatch, onOpenMap, onOpenPrint, onOpenSheets, onOpenCampaigns }: GuideViewProps) {
  const [dialog, setDialog] = useState<'stuck' | 'roll' | 'heroes' | null>(null);
  const [rollPreset, setRollPreset] = useState<RollPreset | null>(null);
  const openRoll = (preset: RollPreset | null = null) => { setRollPreset(preset); setDialog('roll'); };
  const started = introDone(campaign);
  const encounterId = campaign.guide?.activeEncounterId ?? null;
  const finished = Boolean(campaign.guide?.finished);
  const screen = !started ? 'prep' : finished ? 'epilogue' : encounterId ? 'encounter:' + encounterId : campaign.currentAnchorId === FINALE_ID ? 'finale' : 'scene:' + campaign.currentAnchorId + campaign.phase;
  const stage = finished ? 5 : stageIndex(campaign);
  const topRef = useRef<HTMLDivElement>(null);
  const shownScreen = useRef(screen);

  /* A new scene starts from its read-aloud text, not from the button that opened it. */
  useEffect(() => {
    if (shownScreen.current === screen) return;
    shownScreen.current = screen;
    topRef.current?.scrollIntoView({ block: 'start' });
  }, [screen]);

  return (
    <div className="guide" ref={topRef}>
      <div className="guide-status">
        <ol className="guide-stages" aria-label="Етапи пригоди">{stageLabels.map((label, index) => <li key={label} aria-current={index === stage ? 'step' : undefined}>{label}</li>)}</ol>
        {started && !finished && <div className="guide-threat">
          <p><b>{watches[campaign.watchIndex].label}. Загроза {campaign.threat} із 4.</b> {threatMeaning[campaign.threat]}</p>
          <button type="button" className="guide-button" aria-label="Зменшити загрозу" disabled={campaign.threat === 0} onClick={() => dispatch({ type: 'set-threat', threat: campaign.threat - 1 })}>−</button>
          <button type="button" className="guide-button" aria-label="Збільшити загрозу" disabled={campaign.threat === 4} onClick={() => dispatch({ type: 'set-threat', threat: campaign.threat + 1 })}>+</button>
        </div>}
      </div>

      {!started ? <PrepView campaign={campaign} dispatch={dispatch} onOpenPrint={onOpenPrint} onOpenSheets={onOpenSheets} onOpenCampaigns={onOpenCampaigns} />
        : finished ? <EpilogueView campaign={campaign} dispatch={dispatch} />
          : encounterId ? <EncounterScreen key={encounterId} encounterId={encounterId} campaign={campaign} dispatch={dispatch} onRoll={(preset) => openRoll(preset ?? null)} />
            : campaign.currentAnchorId === FINALE_ID ? <FinaleView campaign={campaign} dispatch={dispatch} onRoll={openRoll} />
              : <SceneView key={screen} campaign={campaign} dispatch={dispatch} />}

      {started && !finished && <div className="guide-bar" role="toolbar" aria-label="Швидка допомога">
        <button type="button" className="guide-button is-help" onClick={() => setDialog('stuck')}>Гравці застрягли</button>
        <button type="button" className="guide-button" onClick={() => openRoll()}>Кинути перевірку</button>
        <button type="button" className="guide-button" onClick={() => setDialog('heroes')}>Герої та HP</button>
        <button type="button" className="guide-button is-map" onClick={onOpenMap}>Мапа</button>
        {screen.startsWith('scene') && <button type="button" className="guide-button is-main" onClick={() => document.getElementById('guide-roads')?.scrollIntoView({ block: 'start' })}>Куди далі</button>}
      </div>}

      {dialog === 'stuck' && <StuckDialog campaign={campaign} dispatch={dispatch} onClose={() => setDialog(null)} onRoll={() => openRoll()} />}
      {dialog === 'roll' && <RollDialog campaign={campaign} preset={rollPreset} onClose={() => setDialog(null)} />}
      {dialog === 'heroes' && <HeroesDialog campaign={campaign} dispatch={dispatch} onClose={() => setDialog(null)} onOpenSheets={onOpenSheets} />}
    </div>
  );
}
