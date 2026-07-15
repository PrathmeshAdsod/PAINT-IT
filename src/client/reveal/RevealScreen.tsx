import { IconArrowLeft, IconBrain, IconPalette, IconSparkles, IconUsers } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import type { Challenge, CollectiveReveal } from '../../shared/types';
import { loadCollectiveReveal, reportChallenge } from '../api';
import { PaintCanvas } from '../game/PaintCanvas';

type RevealScreenProps = Readonly<{
  challenge: Challenge;
  firstAttempt: readonly number[] | null;
  reducedMotion: boolean;
  onBack: () => void;
}>;

export const RevealScreen = ({ challenge, firstAttempt, reducedMotion, onBack }: RevealScreenProps) => {
  const [reportState, setReportState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const [reveal, setReveal] = useState<CollectiveReveal | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void loadCollectiveReveal(challenge).then((value) => { if (active) setReveal(value); }).catch(() => { if (active) setLoadFailed(true); });
    return () => { active = false; };
  }, [challenge, firstAttempt]);
  if (!reveal) return <main className="reveal-screen screen-shell"><button className="icon-button" onClick={onBack} aria-label="Back to PAINT-IT"><IconArrowLeft /></button><section className="empty-reveal paper-card"><IconUsers /><h2>{loadFailed ? 'The reveal could not load.' : 'Gathering real first attempts…'}</h2><p>{loadFailed ? 'Your result is safe. Retry the reveal when the connection returns.' : 'No placeholder votes are used.'}</p>{loadFailed && <button className="secondary-button" onClick={() => { setLoadFailed(false); void loadCollectiveReveal(challenge).then(setReveal).catch(() => setLoadFailed(true)); }}>Retry reveal</button>}</section></main>;
  const forgotten = reveal.mostForgottenRegion === null ? null : challenge.regions[reveal.mostForgottenRegion];
  const confused = reveal.mostConfusedPair;
  return (
    <main className="reveal-screen screen-shell">
      <div className="screen-topline">
        <button className="icon-button" onClick={onBack} aria-label="Back to PAINT-IT"><IconArrowLeft /></button>
        <span className="eyebrow">COLLECTIVE MEMORY</span>
        <span className="purple-chip">REVEALED</span>
      </div>
      <header className="reveal-header"><h1>What the community remembered</h1><p>Every first attempt adds one honest brushstroke to this shared memory.</p></header>
      <section className="reveal-comparison">
        <figure className="paper-card mini-art"><figcaption>Original</figcaption><img src={challenge.imageUrl} alt="Original challenge" /></figure>
        <div className="versus">VS</div>
        <figure className="paper-card mini-art memory-result"><figcaption>Collective memory</figcaption><PaintCanvas challenge={challenge} assignments={reveal.assignments} selectedColor={null} interactive={false} showReference={false} reducedMotion={reducedMotion} focusRegion={reveal.mostForgottenRegion} onPaint={() => undefined} /></figure>
      </section>
      {reveal.sampleSize === 0 ? (
        <section className="empty-reveal paper-card"><IconUsers /><h2>Be the first memory.</h2><p>The collective image appears as genuine first attempts arrive. No placeholder players, no invented stats.</p></section>
      ) : (
        <section className="reveal-stats">
          <article><IconBrain /><span>COLLECTIVE ACCURACY</span><strong>{Math.round(reveal.collectiveAccuracy * 100)}%</strong></article>
          <article><IconSparkles /><span>PERFECT RECALL</span><strong>{Math.round(reveal.perfectRecallRate * 100)}%</strong></article>
          <article><IconUsers /><span>FIRST MEMORIES</span><strong>{reveal.sampleSize}</strong></article>
          <article><IconPalette /><span>CONSENSUS</span><strong>{Math.round((reveal.confidence.reduce((sum, value) => sum + value, 0) / reveal.confidence.length) * 100)}%</strong></article>
        </section>
      )}
      <section className="insight-strip">
        <div><span className="eyebrow">MOST FORGOTTEN</span><h2>{forgotten?.name ?? 'Waiting for memories'}</h2><p>{forgotten ? `${Math.round((reveal.originalMatchRate[forgotten.id] ?? 0) * 100)}% remembered its original paint.` : 'The first real attempt will set the baseline.'}</p></div>
        <div><span className="eyebrow">MOST CONFUSED COLORS</span><h2>{confused ? `${challenge.palette[confused.target]?.name} → ${challenge.palette[confused.chosen]?.name}` : 'No confusion yet'}</h2><p>{confused ? `${confused.count} region vote${confused.count === 1 ? '' : 's'} made this swap.` : 'A clean slate is an honest slate.'}</p></div>
      </section>
      <blockquote>Memory is beautifully imperfect.</blockquote>
      <button className="primary-button" onClick={onBack}>Play another memory</button>
      {challenge.sourceType === 'community' && <button className="reset-link" disabled={reportState === 'sending' || reportState === 'sent'} onClick={async () => { setReportState('sending'); try { await reportChallenge(challenge.id, 'other'); setReportState('sent'); } catch { setReportState('failed'); } }}>{reportState === 'sent' ? 'Report received' : reportState === 'failed' ? 'Report failed — retry' : 'Report this challenge'}</button>}
    </main>
  );
};
