import { useEffect, useMemo, useState } from 'react';
import {
  IconArrowBackUp,
  IconCheck,
  IconEye,
  IconHourglass,
  IconInfoCircle,
  IconRefresh,
  IconSparkles,
  IconTrophy,
} from '@tabler/icons-react';
import { registerPeek, startAttempt, submitAttempt, type StartedAttempt } from '../api';
import type { AttemptResult, AttemptType, Challenge } from '../../shared/types';
import { applyRegionPaint, completionStatus } from '../../shared/mechanics';
import { PaintCanvas } from './PaintCanvas';

type Phase = 'loading' | 'load-error' | 'flash' | 'drain' | 'paint' | 'peek' | 'submitting' | 'result';

type GameFlowProps = Readonly<{
  challenge: Challenge;
  attemptType?: AttemptType;
  reducedMotion: boolean;
  onReveal: (assignments: readonly number[]) => void;
  onExit: () => void;
  resultActionLabel?: string;
}>;

const formatSeconds = (elapsedMs: number): string => {
  const seconds = Math.floor(elapsedMs / 1000);
  const minutes = Math.floor(seconds / 60);
  return `${minutes.toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
};

export const GameFlow = ({ challenge, attemptType = 'ranked', reducedMotion, onReveal, onExit, resultActionLabel = 'See the collective memory' }: GameFlowProps) => {
  const [phase, setPhase] = useState<Phase>('loading');
  const [attempt, setAttempt] = useState<StartedAttempt | null>(null);
  const [selectedColor, setSelectedColor] = useState<number | null>(0);
  const [assignments, setAssignments] = useState<number[]>(() => challenge.regions.map(() => -1));
  const [history, setHistory] = useState<number[][]>([]);
  const [peeksUsed, setPeeksUsed] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [focusRegion, setFocusRegion] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [loadNonce, setLoadNonce] = useState(0);

  useEffect(() => {
    let active = true;
    const image = new Image();
    image.onload = () => {
      if (!active) return;
      void startAttempt(challenge, attemptType).then((started) => {
        if (!active) return;
        setAttempt(started);
        setPhase('flash');
      }).catch(() => {
        if (!active) return;
        setPhase('load-error');
        setNotice('The attempt could not start. No ranked attempt was consumed.');
      });
    };
    image.onerror = () => {
      if (!active) return;
      setPhase('load-error');
      setNotice('The artwork could not load. No ranked attempt was consumed.');
    };
    image.src = challenge.imageUrl;
    return () => { active = false; };
  }, [challenge, attemptType, loadNonce]);

  useEffect(() => {
    if (phase !== 'flash') return;
    const timeout = window.setTimeout(() => setPhase('drain'), challenge.previewDurationMs);
    return () => window.clearTimeout(timeout);
  }, [phase, challenge.previewDurationMs]);

  useEffect(() => {
    if (phase !== 'drain') return;
    const timeout = window.setTimeout(() => setPhase('paint'), reducedMotion ? 140 : 760);
    return () => window.clearTimeout(timeout);
  }, [phase, reducedMotion]);

  useEffect(() => {
    if (phase !== 'paint' && phase !== 'peek') return;
    const interval = window.setInterval(() => setElapsedMs((current) => current + 1000), 1000);
    return () => window.clearInterval(interval);
  }, [phase]);

  const completion = completionStatus(assignments, challenge.regions.length);
  const paintedCount = completion.painted;
  const remaining = completion.remaining;

  const paintRegion = (region: number, colorOverride?: number) => {
    const paint = colorOverride ?? selectedColor;
    if (phase !== 'paint' || paint === null) return;
    setHistory((current) => [...current.slice(-29), assignments]);
    setAssignments((current) => applyRegionPaint(current, region, paint, challenge.regions.length, challenge.palette.length));
    setFocusRegion(null);
    setNotice(null);
  };

  const undo = () => {
    const previous = history[history.length - 1];
    if (!previous) return;
    setAssignments(previous);
    setHistory((current) => current.slice(0, -1));
  };

  const reset = () => {
    setHistory((current) => [...current.slice(-29), assignments]);
    setAssignments(challenge.regions.map(() => -1));
    setConfirmReset(false);
    setFocusRegion(null);
  };

  const peek = async () => {
    if (!attempt || peeksUsed >= 2 || phase !== 'paint') return;
    try {
      await registerPeek(attempt.attemptId);
      setPeeksUsed((count) => count + 1);
      setPhase('peek');
      window.setTimeout(() => setPhase('paint'), 1000);
    } catch {
      setNotice('Peek could not be recorded. No peek was consumed; try again.');
    }
  };

  const submit = async () => {
    if (!attempt || phase !== 'paint') return;
    if (remaining > 0) {
      const firstMissing = assignments.findIndex((value) => value < 0);
      setFocusRegion(firstMissing);
      setNotice(`${remaining} region${remaining === 1 ? '' : 's'} still need paint.`);
      return;
    }
    setPhase('submitting');
    try {
      const submitted = await submitAttempt(attempt, assignments, elapsedMs, peeksUsed);
      setResult(submitted);
      setPhase('result');
    } catch {
      setNotice('Your memory is safe. Check your connection and try submitting again.');
      setPhase('paint');
    }
  };

  const accuracyPercent = result ? Math.round(result.score.accuracy * 100) : 0;
  const grade = accuracyPercent >= 95 ? 'Perfect recall' : accuracyPercent >= 80 ? 'Great memory' : accuracyPercent >= 60 ? 'Nice recall' : 'Beautifully imperfect';
  const mistakeRegions = useMemo(
    () => result?.mistakes.slice(0, 3).map((region) => challenge.regions[region]).filter((value) => value !== undefined) ?? [],
    [result, challenge]
  );

  if (phase === 'result' && result) {
    return (
      <main className="result-screen screen-shell">
        <div className="screen-topline">
          <button className="icon-button" onClick={onExit} aria-label="Back to PAINT-IT home"><IconArrowBackUp /></button>
          <span className="eyebrow">MEMORY CAPTURED</span>
          <span className="score-chip"><IconTrophy size={17} /> {result.score.finalScore}</span>
        </div>
        <section className="result-hero paper-card">
          <div className="result-mark"><IconSparkles /></div>
          <div>
            <p className="kicker">{grade}</p>
            <div className="accuracy-number">{accuracyPercent}<span>%</span></div>
            <p>weighted color accuracy</p>
          </div>
          <div className="result-facts">
            <span><IconHourglass size={18} /> {formatSeconds(result.score.elapsedMs)}</span>
            <span><IconEye size={18} /> {peeksUsed} used</span>
            {result.rank !== null && <span><IconTrophy size={18} /> rank #{result.rank}</span>}
          </div>
        </section>
        <section className="comparison-grid" aria-label="Original and reconstructed memory">
          <figure className="paper-card mini-art"><figcaption>Original</figcaption><img src={challenge.imageUrl} alt="Original challenge" /></figure>
          <figure className="paper-card mini-art memory-result"><figcaption>Your memory</figcaption><PaintCanvas challenge={challenge} assignments={assignments} selectedColor={null} interactive={false} showReference={false} reducedMotion={reducedMotion} focusRegion={null} onPaint={() => undefined} /></figure>
        </section>
        <section className="miss-panel">
          <div><span className="eyebrow">TOP MISSES</span><h2>{mistakeRegions.length === 0 ? 'Nothing escaped you.' : mistakeRegions.map((region) => region.name).join(' · ')}</h2></div>
          <p>{result.sameMistakeRate !== null && result.sampleSize > 1 ? `${Math.round(result.sameMistakeRate * 100)}% of first memories made the same region mistakes.` : result.sampleSize <= 1 ? `You started this ${challenge.sourceType === 'official' ? 'daily' : 'community'} memory.` : `${result.sampleSize} first memories now shape the reveal.`}</p>
        </section>
        <button className="primary-button gold" onClick={() => onReveal(assignments)}>{resultActionLabel} <IconSparkles size={20} /></button>
      </main>
    );
  }

  return (
    <main className="game-screen screen-shell">
      <div className="game-header">
        <button className="icon-button" onClick={onExit} aria-label="Leave challenge"><IconArrowBackUp /></button>
        <div className="game-title"><span className="eyebrow">PAINT-IT</span><strong>{challenge.title}</strong></div>
        <div className="timer"><IconHourglass size={18} /> {phase === 'flash' ? `${Math.ceil(challenge.previewDurationMs / 1000)}s` : formatSeconds(elapsedMs)}</div>
      </div>
      <div className="phase-copy" aria-live="polite">
        <span>{phase === 'loading' ? 'Preparing the paper…' : phase === 'load-error' ? 'The paper did not arrive' : phase === 'flash' ? 'Memorize every color' : phase === 'drain' ? 'The colors are slipping away…' : phase === 'peek' ? 'One quick look' : phase === 'submitting' ? 'Preserving your memory…' : 'Repaint it from memory'}</span>
        {phase === 'paint' && <span className="progress-copy">{paintedCount}/{assignments.length} regions</span>}
      </div>
      <div className={`canvas-stage phase-${phase}`}>
        <PaintCanvas
          challenge={challenge}
          assignments={assignments}
          selectedColor={selectedColor}
          interactive={phase === 'paint'}
          showReference={phase === 'flash' || phase === 'peek'}
          reducedMotion={reducedMotion}
          focusRegion={focusRegion}
          onPaint={paintRegion}
        />
        {phase === 'drain' && <div className="drain-wash" />}
        {notice && <div className="canvas-notice"><IconInfoCircle size={18} /> {notice}</div>}
        {phase === 'load-error' && <button className="primary-button retry-overlay" onClick={() => { setPhase('loading'); setNotice(null); setLoadNonce((value) => value + 1); }}>Retry safely</button>}
      </div>
      <div className="palette" aria-label="Paint palette">
        {challenge.palette.map((color) => (
          <button
            key={color.id}
            draggable
            className={`paint-drop ${selectedColor === color.id ? 'selected' : ''}`}
            style={{ backgroundColor: color.hex }}
            aria-label={`${color.name} paint${selectedColor === color.id ? ', selected' : ''}`}
            aria-pressed={selectedColor === color.id}
            onClick={() => setSelectedColor(color.id)}
            onDragStart={(event) => {
              setSelectedColor(color.id);
              event.dataTransfer.effectAllowed = 'copy';
              event.dataTransfer.setData('application/x-paint-it-color', String(color.id));
            }}
          ><span>{color.id + 1}</span></button>
        ))}
      </div>
      <div className="action-row">
        <button className="secondary-button" onClick={undo} disabled={history.length === 0 || phase !== 'paint'}><IconArrowBackUp /> Undo</button>
        <button className="secondary-button" onClick={() => void peek()} disabled={peeksUsed >= 2 || phase !== 'paint'}><IconEye /> Peek <span className="count-badge">{2 - peeksUsed}</span></button>
        <button className="primary-button" onClick={() => void submit()} disabled={phase !== 'paint'}><IconCheck /> Submit</button>
      </div>
      <button className="reset-link" onClick={() => setConfirmReset(true)} disabled={paintedCount === 0 || phase !== 'paint'}><IconRefresh size={16} /> Reset canvas</button>
      {confirmReset && (
        <div className="modal-backdrop" role="presentation">
          <div className="confirm-card" role="dialog" aria-modal="true" aria-labelledby="reset-title">
            <h2 id="reset-title">Wash away every color?</h2>
            <p>You can still undo after resetting.</p>
            <div className="action-row"><button className="secondary-button" onClick={() => setConfirmReset(false)}>Keep painting</button><button className="danger-button" onClick={reset}>Reset</button></div>
          </div>
        </div>
      )}
    </main>
  );
};
