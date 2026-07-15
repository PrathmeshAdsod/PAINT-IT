import './index.css';
import '@fontsource/kalam/400.css';
import '@fontsource/kalam/700.css';
import '@fontsource/nunito-sans/400.css';
import '@fontsource/nunito-sans/600.css';
import '@fontsource/nunito-sans/700.css';

import { lazy, StrictMode, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  IconArchive,
  IconBrush,
  IconCalendar,
  IconChevronRight,
  IconEye,
  IconFlame,
  IconMoonStars,
  IconPalette,
  IconSettings,
  IconSparkles,
  IconUsers,
} from '@tabler/icons-react';
import { challengeArchive, loadApp, loadLocalPublishedChallenges, type InitData } from './api';
import type { Challenge } from '../shared/types';

const GameFlow = lazy(async () => ({ default: (await import('./game/GameFlow')).GameFlow }));
const CreatorStudio = lazy(async () => ({ default: (await import('./creator/CreatorStudio')).CreatorStudio }));
const RevealScreen = lazy(async () => ({ default: (await import('./reveal/RevealScreen')).RevealScreen }));

type Screen = 'home' | 'game' | 'creator' | 'reveal' | 'archive';

const Home = ({ data, reducedMotion, onPlay, onCreator, onReveal, onArchive, onToggleMotion }: Readonly<{
  data: InitData;
  reducedMotion: boolean;
  onPlay: () => void;
  onCreator: () => void;
  onReveal: () => void;
  onArchive: () => void;
  onToggleMotion: () => void;
}>) => (
  <main className="home-screen screen-shell">
    <nav className="top-nav">
      <a className="brand" href="#top" aria-label="PAINT-IT home"><span>PAINT</span><i>IT</i></a>
      <div className="nav-actions"><button onClick={onArchive}><IconArchive /> Archive</button><button className="icon-button" onClick={onToggleMotion} aria-label={reducedMotion ? 'Use full motion' : 'Reduce motion'}><IconSettings /></button></div>
    </nav>
    <section className="home-hero" id="top">
      <div className="hero-copy">
        <span className="eyebrow"><IconCalendar size={16} /> TODAY'S COLLECTIVE MEMORY</span>
        <h1>Draw it.<br /><em>Flash it.</em><br />See what stays.</h1>
        <p>Memorize a hand-painted scene, repaint it from memory, then discover what everyone remembered together.</p>
        <div className="hero-actions"><button className="primary-button gold" onClick={onPlay}>Play today's memory <IconChevronRight /></button><button className="secondary-button" onClick={onCreator}><IconBrush /> Create a challenge</button></div>
        <div className="hero-meta"><span><IconEye /> {data.challenge.previewDurationMs / 1000}s glimpse</span><span><IconPalette /> {data.challenge.regions.length} regions</span><span><IconUsers /> {data.sampleSize} memories</span></div>
      </div>
      <div className="featured-art">
        <div className="paper-frame"><img src={data.challenge.imageUrl} alt={data.challenge.title} /><div className="challenge-label"><span>{data.challenge.difficulty}</span><strong>{data.challenge.title}</strong><small>{data.challenge.prompt}</small></div></div>
      </div>
    </section>
    <section className="how-it-works">
      <article><span>1</span><IconEye /><h2>Memorize</h2><p>The colors appear for only a few seconds.</p></article>
      <article><span>2</span><IconBrush /><h2>Repaint</h2><p>Tap a paint, then restore every region.</p></article>
      <article><span>3</span><IconSparkles /><h2>Reveal</h2><p>Your first attempt shapes the shared image.</p></article>
    </section>
    <section className="community-banner">
      <div><span className="eyebrow">THE HOOK</span><h2>One scene today. A collective memory tomorrow.</h2><p>Return after the reveal to see which colors survived—and which became a community inside joke.</p></div>
      <button className="secondary-button" onClick={onReveal}>View latest reveal <IconChevronRight /></button>
    </section>
    <footer className="site-footer"><span>Built for Reddit with Devvit Web + Phaser</span><span><IconFlame /> Only your first ranked memory shapes the community</span></footer>
  </main>
);

const Archive = ({ challenges, onSelect, onBack }: Readonly<{ challenges: readonly Challenge[]; onSelect: (challenge: Challenge) => void; onBack: () => void }>) => {
  const communityCount = challenges.filter((challenge) => challenge.sourceType === 'community').length;
  return <main className="archive-screen screen-shell">
    <div className="screen-topline"><button className="icon-button" onClick={onBack} aria-label="Back"><IconChevronRight className="back-chevron" /></button><span className="eyebrow">PRACTICE ARCHIVE</span><IconMoonStars /></div>
    <header><h1>Memories worth revisiting</h1><p>Practice attempts never alter rankings or collective totals.</p></header>
    <div className="archive-grid">{challenges.map((challenge, index) => <button key={challenge.id} onClick={() => onSelect(challenge)} className="archive-card"><img src={challenge.imageUrl} alt="" /><div><span>{challenge.sourceType === 'community' ? 'COMMUNITY' : `DAY ${String(index - communityCount + 1).padStart(2, '0')}`} · {challenge.difficulty}</span><h2>{challenge.title}</h2><p>{challenge.prompt}</p></div><IconChevronRight /></button>)}</div>
  </main>
};

export const App = () => {
  const [data, setData] = useState<InitData | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loadNonce, setLoadNonce] = useState(0);
  const [screen, setScreen] = useState<Screen>('home');
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [attemptType, setAttemptType] = useState<'ranked' | 'practice'>('ranked');
  const [firstAttempt, setFirstAttempt] = useState<readonly number[] | null>(null);
  const [communityChallenges, setCommunityChallenges] = useState<readonly Challenge[]>(() => loadLocalPublishedChallenges());
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    let active = true;
    void loadApp().then((loaded) => {
      if (!active) return;
      setData(loaded);
      setChallenge(loaded.challenge);
    }).catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [loadNonce]);
  if (loadError) return <main className="loading-screen"><span className="brand"><span>PAINT</span><i>IT</i></span><p>This memory could not load. No attempt was consumed.</p><button className="primary-button" onClick={() => { setLoadError(false); setLoadNonce((value) => value + 1); }}>Retry</button></main>;
  if (!data || !challenge) return <div className="loading-screen"><span className="brand"><span>PAINT</span><i>IT</i></span><p>Preparing today's paper…</p></div>;
  if (screen === 'game') return <Suspense fallback={<div className="loading-screen"><p>Mixing the paints…</p></div>}><GameFlow challenge={challenge} attemptType={attemptType} reducedMotion={reducedMotion} onExit={() => setScreen('home')} onReveal={(assignments) => { setFirstAttempt(assignments); setScreen('reveal'); }} /></Suspense>;
  if (screen === 'creator') return <Suspense fallback={<div className="loading-screen"><p>Opening the studio…</p></div>}><CreatorStudio reducedMotion={reducedMotion} onExit={() => setScreen('home')} onPublished={(published) => { setCommunityChallenges((current) => [published, ...current.filter((item) => item.id !== published.id)]); setChallenge(published); setAttemptType('ranked'); setScreen('game'); }} /></Suspense>;
  if (screen === 'reveal') return <Suspense fallback={<div className="loading-screen"><p>Gathering the memories…</p></div>}><RevealScreen challenge={challenge} firstAttempt={firstAttempt} reducedMotion={reducedMotion} onBack={() => setScreen('home')} /></Suspense>;
  if (screen === 'archive') return <Archive challenges={[...communityChallenges, ...challengeArchive()]} onBack={() => setScreen('home')} onSelect={(selected) => { setChallenge(selected); setAttemptType('practice'); setScreen('game'); }} />;
  return <Home data={data} reducedMotion={reducedMotion} onPlay={() => { setChallenge(data.challenge); setAttemptType('ranked'); setScreen('game'); }} onCreator={() => setScreen('creator')} onReveal={() => setScreen('reveal')} onArchive={() => setScreen('archive')} onToggleMotion={() => setReducedMotion((value) => !value)} />;
};

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
