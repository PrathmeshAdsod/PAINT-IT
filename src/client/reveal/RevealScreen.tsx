import { IconArrowLeft, IconBrain, IconPalette, IconSparkles, IconUsers } from '@tabler/icons-react';
import { addFirstAttemptVote, createEmptyVotes, finalizeCollectiveReveal } from '../../shared/aggregation';
import type { Challenge } from '../../shared/types';
import { PaintCanvas } from '../game/PaintCanvas';

type RevealScreenProps = Readonly<{
  challenge: Challenge;
  firstAttempt: readonly number[] | null;
  reducedMotion: boolean;
  onBack: () => void;
}>;

export const RevealScreen = ({ challenge, firstAttempt, reducedMotion, onBack }: RevealScreenProps) => {
  const votes = firstAttempt
    ? addFirstAttemptVote(createEmptyVotes(challenge.regions.length, challenge.palette.length), firstAttempt)
    : createEmptyVotes(challenge.regions.length, challenge.palette.length);
  const reveal = finalizeCollectiveReveal(challenge, votes, firstAttempt?.every((color, region) => color === challenge.targetAssignments[region]) ? 1 : 0);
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
        <div><span className="eyebrow">MOST CONFUSED COLORS</span><h2>{confused ? `${challenge.palette[confused.target]?.name} → ${challenge.palette[confused.chosen]?.name}` : 'No confusion yet'}</h2><p>{confused ? `${confused.count} first attempt${confused.count === 1 ? '' : 's'} made this swap.` : 'A clean slate is an honest slate.'}</p></div>
      </section>
      <blockquote>Memory is beautifully imperfect.</blockquote>
      <button className="primary-button" onClick={onBack}>Play another memory</button>
    </main>
  );
};
