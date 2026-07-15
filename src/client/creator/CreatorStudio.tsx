import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  IconArrowLeft,
  IconArrowRight,
  IconCheck,
  IconEraser,
  IconPencil,
  IconRefresh,
  IconSend,
  IconSparkles,
  IconTestPipe,
} from '@tabler/icons-react';
import { z } from 'zod';
import { PALETTE } from '../../shared/challenges';
import { detectEnclosedRegions, simplifyPath, snapPathEndpoints, traceRegionContour, type DetectedRegion } from '../../shared/geometry';
import { challengeSchema } from '../../shared/schemas';
import { EMPTY_REGION, encodeOwnershipMap } from '../../shared/ownership';
import type { Challenge, Point } from '../../shared/types';
import { loadRemoteCreatorDraft, publishCreatorChallenge, saveRemoteCreatorDraft } from '../api';
import { GameFlow } from '../game/GameFlow';
import { PaintCanvas } from '../game/PaintCanvas';

type Tool = 'pencil' | 'eraser';
type Stroke = Readonly<{ id: string; points: readonly Point[] }>;

type CreatorStudioProps = Readonly<{
  reducedMotion: boolean;
  onExit: () => void;
  onPublished: (challenge: Challenge) => void;
}>;

const strokeSchema = z.array(z.object({
  id: z.string(),
  points: z.array(z.object({ x: z.number(), y: z.number() })).min(2),
})).max(200);

const creatorDraftSchema = z.object({
  version: z.literal(1),
  strokes: strokeSchema,
  title: z.string().max(48),
  prompt: z.string().max(96),
  regionColors: z.array(z.number().int().min(-1).max(7)).max(16),
  savedAt: z.number().int().nonnegative(),
});

const loadCreatorDraft = (): z.infer<typeof creatorDraftSchema> | null => {
  try {
    const value = localStorage.getItem('paint-it:creator-draft');
    if (!value) return null;
    const parsed: unknown = JSON.parse(value);
    const result = creatorDraftSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
};

const LOGICAL_SIZE = 480;

const circleStroke = (cx: number, cy: number, radius: number): Stroke => ({
  id: crypto.randomUUID(),
  points: Array.from({ length: 33 }, (_, index) => {
    const angle = (index / 32) * Math.PI * 2;
    return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius };
  }),
});

const sampleStrokes = (): Stroke[] => [
  circleStroke(90, 90, 42),
  circleStroke(240, 90, 42),
  circleStroke(390, 90, 42),
  { id: crypto.randomUUID(), points: [{ x: 45, y: 280 }, { x: 120, y: 170 }, { x: 195, y: 280 }, { x: 45, y: 280 }] },
  { id: crypto.randomUUID(), points: [{ x: 255, y: 280 }, { x: 335, y: 165 }, { x: 425, y: 280 }, { x: 255, y: 280 }] },
  { id: crypto.randomUUID(), points: [{ x: 165, y: 335 }, { x: 315, y: 335 }, { x: 315, y: 435 }, { x: 165, y: 435 }, { x: 165, y: 335 }] },
];

const hexToRgb = (hex: string): readonly [number, number, number] => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
];

export const CreatorStudio = ({ reducedMotion, onExit, onPublished }: CreatorStudioProps) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const regionMapRef = useRef<Uint8Array | null>(null);
  const activeStrokeRef = useRef<Point[]>([]);
  const hadLocalDraft = Boolean(localStorage.getItem('paint-it:creator-draft'));
  const restoredColorsRef = useRef(loadCreatorDraft()?.regionColors ?? []);
  const [stage, setStage] = useState(1);
  const [tool, setTool] = useState<Tool>('pencil');
  const [strokes, setStrokes] = useState<Stroke[]>(() => {
    return loadCreatorDraft()?.strokes ?? [];
  });
  const [undoStack, setUndoStack] = useState<Stroke[][]>([]);
  const [redoStack, setRedoStack] = useState<Stroke[][]>([]);
  const [drawing, setDrawing] = useState(false);
  const [nearClose, setNearClose] = useState(false);
  const [regions, setRegions] = useState<readonly DetectedRegion[]>([]);
  const [detectionMessage, setDetectionMessage] = useState('Draw at least five closed shapes.');
  const [selectedColor, setSelectedColor] = useState(0);
  const [regionColors, setRegionColors] = useState<number[]>([]);
  const [serialized, setSerialized] = useState('');
  const [testChallenge, setTestChallenge] = useState<Challenge | null>(null);
  const [tested, setTested] = useState(false);
  const [testAssignments, setTestAssignments] = useState<number[]>([]);
  const [title, setTitle] = useState(() => loadCreatorDraft()?.title ?? 'Mountain Morning');
  const [prompt, setPrompt] = useState(() => loadCreatorDraft()?.prompt ?? 'Which colors stayed with you?');
  const [savedAt, setSavedAt] = useState(() => loadCreatorDraft()?.savedAt ?? Date.now());
  const [confirmClear, setConfirmClear] = useState(false);
  const [draftReady, setDraftReady] = useState(import.meta.env.DEV || hadLocalDraft);
  const [draftSync, setDraftSync] = useState<'local' | 'syncing' | 'synced' | 'offline'>(import.meta.env.DEV ? 'local' : 'syncing');
  const [publishState, setPublishState] = useState<'idle' | 'publishing' | 'published' | 'failed'>('idle');
  const [publishedChallenge, setPublishedChallenge] = useState<Challenge | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);

  useEffect(() => {
    if (hadLocalDraft || import.meta.env.DEV) return;
    let active = true;
    void loadRemoteCreatorDraft().then((serialized) => {
      if (!active) return;
      if (serialized) {
        const value: unknown = JSON.parse(serialized);
        const restored = creatorDraftSchema.safeParse(value);
        if (restored.success) {
          setStrokes(restored.data.strokes);
          setTitle(restored.data.title);
          setPrompt(restored.data.prompt);
          restoredColorsRef.current = restored.data.regionColors;
          setSavedAt(restored.data.savedAt);
        }
      }
      setDraftSync('synced');
      setDraftReady(true);
    }).catch(() => {
      if (!active) return;
      setDraftSync('offline');
      setDraftReady(true);
    });
    return () => { active = false; };
  }, [hadLocalDraft]);

  useEffect(() => {
    if (!draftReady) return;
    const timeout = window.setTimeout(() => {
      const timestamp = Date.now();
      const serialized = JSON.stringify({ version: 1, strokes, title, prompt, regionColors, savedAt: timestamp });
      localStorage.setItem('paint-it:creator-draft', serialized);
      setSavedAt(timestamp);
      if (!import.meta.env.DEV) {
        setDraftSync('syncing');
        void saveRemoteCreatorDraft(serialized).then(() => setDraftSync('synced')).catch(() => setDraftSync('offline'));
      }
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [draftReady, strokes, title, prompt, regionColors]);

  const drawStrokes = (canvas: HTMLCanvasElement, fillRegions = stage >= 3) => {
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
    if (fillRegions && regions.length > 0) {
      const pixels = context.createImageData(LOGICAL_SIZE, LOGICAL_SIZE);
      regions.forEach((region, regionIndex) => {
        const color = regionColors[regionIndex];
        if (color === undefined || color < 0) return;
        const [red, green, blue] = hexToRgb(PALETTE[color]?.hex ?? '#ffffff');
        region.pixels.forEach((pixel) => {
          pixels.data[pixel * 4] = red;
          pixels.data[pixel * 4 + 1] = green;
          pixels.data[pixel * 4 + 2] = blue;
          pixels.data[pixel * 4 + 3] = 220;
        });
      });
      context.putImageData(pixels, 0, 0);
    }
    context.lineWidth = 8;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = '#373737';
    strokes.forEach((stroke) => {
      const first = stroke.points[0];
      if (!first) return;
      context.beginPath();
      context.moveTo(first.x, first.y);
      stroke.points.slice(1).forEach((point) => context.lineTo(point.x, point.y));
      context.stroke();
    });
  };

  useEffect(() => {
    if (canvasRef.current) drawStrokes(canvasRef.current);
  });

  const canvasPoint = (event: ReactPointerEvent<HTMLCanvasElement>): Point => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * LOGICAL_SIZE,
      y: ((event.clientY - bounds.top) / bounds.height) * LOGICAL_SIZE,
    };
  };

  const pushUndo = () => {
    setUndoStack((stack) => [...stack.slice(-29), strokes]);
    setRedoStack([]);
  };

  const pointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (stage === 3) {
      const point = canvasPoint(event);
      const index = Math.floor(point.y) * LOGICAL_SIZE + Math.floor(point.x);
      const regionId = regionMapRef.current?.[index];
      if (regionId !== undefined && regionId > 0) {
        setRegionColors((colors) => colors.map((color, region) => region === regionId - 1 ? selectedColor : color));
      }
      return;
    }
    if (stage !== 1) return;
    const point = canvasPoint(event);
    if (tool === 'eraser') {
      const nearest = strokes.findIndex((stroke) => stroke.points.some((candidate) => Math.hypot(candidate.x - point.x, candidate.y - point.y) < 13));
      if (nearest >= 0) {
        pushUndo();
        setStrokes((current) => current.filter((_, index) => index !== nearest));
      }
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    activeStrokeRef.current = [point];
    setDrawing(true);
  };

  const pointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawing || tool !== 'pencil') return;
    const point = canvasPoint(event);
    const last = activeStrokeRef.current[activeStrokeRef.current.length - 1];
    if (last && Math.hypot(last.x - point.x, last.y - point.y) < 2.5) return;
    activeStrokeRef.current.push(point);
    const first = activeStrokeRef.current[0];
    setNearClose(Boolean(first && activeStrokeRef.current.length > 8 && Math.hypot(first.x - point.x, first.y - point.y) <= 10));
    if (canvasRef.current) {
      drawStrokes(canvasRef.current, false);
      const context = canvasRef.current.getContext('2d');
      if (context && first) {
        context.beginPath();
        context.moveTo(first.x, first.y);
        activeStrokeRef.current.slice(1).forEach((candidate) => context.lineTo(candidate.x, candidate.y));
        context.stroke();
      }
    }
  };

  const pointerUp = () => {
    if (!drawing) return;
    const points = snapPathEndpoints(simplifyPath(activeStrokeRef.current, 1.8), 10);
    if (points.length >= 2) {
      pushUndo();
      setStrokes((current) => [...current, { id: crypto.randomUUID(), points }]);
    }
    activeStrokeRef.current = [];
    setDrawing(false);
    setNearClose(false);
  };

  const undo = () => {
    const previous = undoStack[undoStack.length - 1];
    if (!previous) return;
    setRedoStack((stack) => [...stack, strokes]);
    setStrokes(previous);
    setUndoStack((stack) => stack.slice(0, -1));
  };

  const redo = () => {
    const next = redoStack[redoStack.length - 1];
    if (!next) return;
    setUndoStack((stack) => [...stack, strokes]);
    setStrokes(next);
    setRedoStack((stack) => stack.slice(0, -1));
  };

  const detect = () => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    drawStrokes(canvas, false);
    const image = context.getImageData(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
    const outline = Array.from({ length: LOGICAL_SIZE * LOGICAL_SIZE }, (_, index) => image.data[index * 4 + 3]! > 40);
    const result = detectEnclosedRegions(LOGICAL_SIZE, LOGICAL_SIZE, outline);
    setRegions(result.regions);
    setDetectionMessage(result.valid ? `${result.regions.length} clean, touchable regions found.` : result.reason ?? 'The drawing needs attention.');
    if (!result.valid) return;
    const map = new Uint8Array(LOGICAL_SIZE * LOGICAL_SIZE);
    result.regions.forEach((region, regionIndex) => region.pixels.forEach((pixel) => { map[pixel] = regionIndex + 1; }));
    regionMapRef.current = map;
    const restoredColors = restoredColorsRef.current;
    setRegionColors(restoredColors.length === result.regions.length ? [...restoredColors] : result.regions.map(() => -1));
    restoredColorsRef.current = [];
    setStage(3);
  };

  const allColored = regionColors.length >= 5 && regionColors.every((color) => color >= 0);

  const buildChallenge = (): Challenge | null => {
    const canvas = canvasRef.current;
    if (!canvas || !allColored) return null;
    drawStrokes(canvas, true);
    const ownership = new Int16Array(LOGICAL_SIZE * LOGICAL_SIZE);
    ownership.fill(EMPTY_REGION);
    regions.forEach((region, regionId) => region.pixels.forEach((pixel) => { ownership[pixel] = regionId; }));
    const challenge: Challenge = {
      id: `community-${crypto.randomUUID()}`,
      version: 1,
      title,
      prompt,
      sourceType: 'community',
      creatorUsername: 'you',
      difficulty: 'standard',
      previewDurationMs: 4000,
      revealAt: new Date(Date.now() + 86_400_000).toISOString(),
      logicalWidth: LOGICAL_SIZE,
      logicalHeight: LOGICAL_SIZE,
      imageUrl: canvas.toDataURL('image/png'),
      palette: PALETTE,
      regions: regions.map((region, id) => ({
        id,
        name: `Region ${id + 1}`,
        area: region.area,
        centroid: region.centroid,
        polygon: traceRegionContour(region, LOGICAL_SIZE),
      })),
      regionRuns: encodeOwnershipMap(ownership, regions.length),
      targetAssignments: regionColors,
      integrityHash: '0'.repeat(64),
      formulaVersion: 'score-v1',
    };
    const parsed = challengeSchema.safeParse(challenge);
    return parsed.success ? parsed.data : null;
  };

  const prepareTest = () => {
    const challenge = buildChallenge();
    if (!challenge) return;
    const value = JSON.stringify(challenge);
    const reparsed = challengeSchema.safeParse(JSON.parse(value));
    if (!reparsed.success) return;
    setSerialized(value);
    setTestChallenge(reparsed.data);
    setTestAssignments(reparsed.data.regions.map(() => -1));
    setTested(false);
    setStage(4);
  };

  const publish = async () => {
    if (!tested || !serialized || !testChallenge) return;
    setPublishState('publishing');
    setPublishError(null);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serialized));
    const integrityHash = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    try {
      const published = await publishCreatorChallenge({ ...testChallenge, title, prompt }, serialized, integrityHash);
      setPublishedChallenge(published);
      setPublishState('published');
      setStage(5);
    } catch {
      setPublishState('failed');
      setPublishError('Publication failed. Your tested draft is still safe; retry when the connection is restored.');
    }
  };

  const usage = useMemo(() => PALETTE.map((color) => ({ color, count: regionColors.filter((value) => value === color.id).length })), [regionColors]);

  if (stage === 4 && testChallenge && !tested) {
    return (
      <GameFlow
        challenge={testChallenge}
        attemptType="creator-test"
        reducedMotion={reducedMotion}
        onExit={() => setStage(3)}
        onReveal={(assignments) => {
          setTestAssignments([...assignments]);
          setTested(true);
        }}
        resultActionLabel="Return to publish"
      />
    );
  }

  return (
    <main className="creator-screen screen-shell">
      <div className="creator-header">
        <button className="icon-button" onClick={onExit} aria-label="Exit Creator Studio"><IconArrowLeft /></button>
        <div><span className="eyebrow">PAINT-IT</span><h1>Creator Studio</h1></div>
        <span className="save-state"><IconCheck size={16} /> {draftSync === 'synced' ? 'Saved to Reddit' : draftSync === 'syncing' ? 'Saving…' : draftSync === 'offline' ? 'Saved on this device' : 'Saved locally'} · {new Date(savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
      </div>
      <ol className="stepper" aria-label="Creator steps">
        {['Draw', 'Find regions', 'Color', 'Test', 'Publish'].map((label, index) => (
          <li key={label} className={`${stage === index + 1 ? 'active' : ''} ${stage > index + 1 ? 'done' : ''}`}><span>{index + 1}</span><b>{label}</b></li>
        ))}
      </ol>
      <section className="creator-workspace">
        <div className="creator-copy">
          <span className="eyebrow">STEP {stage}</span>
          <h2>{stage === 1 ? 'Draw a simple scene' : stage === 2 ? 'Find closed regions' : stage === 3 ? 'Give every region a color' : stage === 4 ? 'Test the exact puzzle' : 'Ready for the community'}</h2>
          <p>{stage === 1 ? 'Use one confident charcoal line. Close each shape so paint cannot escape.' : stage === 3 ? 'Six distinct paints keep the challenge fair and colorblind-friendly.' : stage === 4 ? 'This test reloads the serialized challenge instead of editor memory.' : 'Published geometry is immutable. A new edit creates a new version.'}</p>
        </div>
        {stage <= 3 && (
          <div className="drawing-layout">
            <div className="tool-rail">
              <button className={tool === 'pencil' ? 'active' : ''} onClick={() => setTool('pencil')} aria-label="Pencil"><IconPencil /></button>
              <button className={tool === 'eraser' ? 'active' : ''} onClick={() => setTool('eraser')} aria-label="Eraser"><IconEraser /></button>
              <button onClick={undo} disabled={undoStack.length === 0} aria-label="Undo"><IconArrowLeft /></button>
              <button onClick={redo} disabled={redoStack.length === 0} aria-label="Redo"><IconArrowRight /></button>
            </div>
            <div className="creator-canvas-wrap">
              <canvas
                ref={canvasRef}
                width={LOGICAL_SIZE}
                height={LOGICAL_SIZE}
                onPointerDown={pointerDown}
                onPointerMove={pointerMove}
                onPointerUp={pointerUp}
                onPointerCancel={pointerUp}
                aria-label="Creator drawing canvas"
              />
              {nearClose && <span className="snap-hint">Release to close the shape</span>}
            </div>
            {stage === 1 && (
              <div className="creator-side-panel">
                <h3>Drawing checks</h3><p>5–16 closed regions · fixed 8px outline · no uploads or text</p>
                <button className="secondary-button" onClick={() => { pushUndo(); setStrokes(sampleStrokes()); }}>Load sample sketch</button>
                <button className="reset-link" onClick={() => setConfirmClear(true)}><IconRefresh size={16} /> Clear</button>
              </div>
            )}
            {stage === 3 && (
              <div className="creator-side-panel"><h3>{regions.length} regions</h3><div className="mini-palette">{usage.map(({ color, count }) => <button key={color.id} className={selectedColor === color.id ? 'selected' : ''} style={{ backgroundColor: color.hex }} onClick={() => setSelectedColor(color.id)} aria-label={`${color.name}, used ${count} times`}><span>{count}</span></button>)}</div><p>{regionColors.filter((color) => color < 0).length} regions left</p></div>
            )}
          </div>
        )}
        {stage === 2 && <div className="detection-card"><IconSparkles /><h3>Region scan ready</h3><p>{detectionMessage}</p></div>}
        {stage === 4 && testChallenge && tested && (
          <div className="test-layout"><PaintCanvas challenge={testChallenge} assignments={testAssignments} selectedColor={null} interactive={false} showReference={false} reducedMotion={reducedMotion} focusRegion={null} onPaint={() => undefined} /><div className="test-panel"><IconTestPipe /><h3>Full playthrough passed</h3><ul><li>Serialized challenge reloaded</li><li>All {testChallenge.regions.length} regions were painted and submitted</li><li>Score and result screen completed</li></ul><button className="secondary-button" onClick={() => { setTested(false); setTestAssignments(testChallenge.regions.map(() => -1)); }}>Test again</button></div></div>
        )}
        {stage === 5 && (
          <div className="publish-success paper-card"><IconSend /><span className="eyebrow">PUBLISHED</span><h2>Your memory challenge is ready.</h2><p>The exact tested, immutable challenge is now the playable version.</p><button className="primary-button" onClick={() => publishedChallenge && onPublished(publishedChallenge)} disabled={!publishedChallenge}>Play published challenge</button></div>
        )}
      </section>
      {stage < 5 && (
        <div className="creator-footer">
          <div className={stage === 2 && regions.length >= 5 || stage === 3 && allColored || stage === 4 && tested ? 'validation good' : 'validation'}><IconCheck /> {stage === 1 ? `${strokes.length} strokes autosaved` : stage === 2 ? detectionMessage : stage === 3 ? allColored ? 'Every region has paint' : 'Color every region to continue' : tested ? 'Exact challenge is playable' : 'Validation required'}</div>
          {stage === 1 && <button className="primary-button" onClick={() => setStage(2)}>Find regions <IconArrowRight /></button>}
          {stage === 2 && <div className="action-row"><button className="secondary-button" onClick={() => setStage(1)}><IconArrowLeft /> Back to draw</button><button className="primary-button" onClick={detect}>Detect closed regions <IconSparkles /></button></div>}
          {stage === 3 && <div className="action-row"><button className="secondary-button" onClick={() => { setRegions([]); setRegionColors([]); setStage(1); }}><IconArrowLeft /> Edit drawing</button><button className="primary-button" onClick={prepareTest} disabled={!allColored}>Test challenge <IconArrowRight /></button></div>}
          {stage === 4 && <div className="publish-fields"><input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={48} aria-label="Challenge title" /><input value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={96} aria-label="Challenge prompt" /><button className="primary-button gold" onClick={() => void publish()} disabled={!tested || publishState === 'publishing'}>Publish <IconSend /></button>{publishError && <p className="form-error" role="alert">{publishError}</p>}</div>}
        </div>
      )}
      {confirmClear && (
        <div className="modal-backdrop" role="presentation">
          <div className="confirm-card" role="dialog" aria-modal="true" aria-labelledby="clear-drawing-title">
            <h2 id="clear-drawing-title">Clear the entire drawing?</h2>
            <p>This removes every stroke. You can undo immediately afterward.</p>
            <div className="action-row"><button className="secondary-button" onClick={() => setConfirmClear(false)}>Keep drawing</button><button className="danger-button" onClick={() => { pushUndo(); setStrokes([]); setRegions([]); setRegionColors([]); setConfirmClear(false); }}>Clear drawing</button></div>
          </div>
        </div>
      )}
    </main>
  );
};
