import { useEffect, useId, useMemo, useRef, type DragEvent } from 'react';
import * as Phaser from 'phaser';
import { z } from 'zod';
import { decodeOwnershipMap, ownedRegionAt } from '../../shared/ownership';
import type { Challenge } from '../../shared/types';

type PaintCanvasProps = Readonly<{
  challenge: Challenge;
  assignments: readonly number[];
  selectedColor: number | null;
  interactive: boolean;
  showReference: boolean;
  reducedMotion: boolean;
  focusRegion: number | null;
  onPaint: (region: number, colorOverride?: number) => void;
}>;

const updateSchema = z.object({
  assignments: z.array(z.number().int()),
  selectedColor: z.number().int().nullable(),
  interactive: z.boolean(),
  reducedMotion: z.boolean(),
  focusRegion: z.number().int().nullable(),
  showReference: z.boolean(),
});

class PaintScene extends Phaser.Scene {
  private readonly challenge: Challenge;
  private fills: Phaser.GameObjects.Graphics[] = [];
  private selectedColor: number | null = null;
  private interactivePaint = false;
  private reducedMotion = false;
  private readonly ownership: Int16Array;
  private previousAssignments: number[] = [];

  constructor(challenge: Challenge) {
    super('paint-scene');
    this.challenge = challenge;
    this.ownership = decodeOwnershipMap(challenge.logicalWidth, challenge.logicalHeight, challenge.regionRuns);
  }

  create(): void {
    this.fills = this.challenge.regions.map(() => this.add.graphics());
    const outlines = this.add.graphics().setDepth(10);
    outlines.lineStyle(3, 0x4a443b, 0.72);
    this.challenge.regions.forEach((region) => {
      outlines.strokePoints(region.polygon.map((point) => new Phaser.Math.Vector2(point.x, point.y)), true);
    });
    this.game.events.on('paint:update', (value: unknown) => {
      const parsed = updateSchema.safeParse(value);
      if (!parsed.success) return;
      this.selectedColor = parsed.data.selectedColor;
      this.interactivePaint = parsed.data.interactive;
      this.reducedMotion = parsed.data.reducedMotion;
      this.drawAssignments(parsed.data.assignments, parsed.data.focusRegion, parsed.data.showReference);
    });
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.interactivePaint || this.selectedColor === null) return;
      const region = this.regionAt({ x: pointer.worldX, y: pointer.worldY });
      if (region === null) {
        this.cameras.main.shake(this.reducedMotion ? 0 : 80, 0.0014);
        return;
      }
      this.game.events.emit('paint:region', region);
    });
  }

  private regionAt(point: Readonly<{ x: number; y: number }>): number | null {
    return ownedRegionAt(this.ownership, this.challenge.logicalWidth, this.challenge.logicalHeight, point, 8);
  }

  private drawAssignments(assignments: readonly number[], focusRegion: number | null, showReference: boolean): void {
    const displayedAssignments = showReference ? this.challenge.targetAssignments : assignments;
    this.fills.forEach((graphic, regionIndex) => {
      graphic.clear();
      graphic.setAlpha(1);
      const colorIndex = displayedAssignments[regionIndex];
      if (colorIndex === undefined || colorIndex < 0) {
        if (focusRegion === regionIndex) {
          graphic.lineStyle(8, 0xf6c65b, 0.95);
          graphic.strokePoints(this.challenge.regions[regionIndex]!.polygon.map((point) => new Phaser.Math.Vector2(point.x, point.y)), true);
        }
        return;
      }
      const color = this.challenge.palette[colorIndex];
      if (!color) return;
      graphic.fillStyle(Number.parseInt(color.hex.slice(1), 16), 0.92);
      const runs = this.challenge.regionRuns[regionIndex] ?? [];
      for (let pair = 0; pair < runs.length; pair += 2) {
        const start = runs[pair]!;
        const length = runs[pair + 1]!;
        graphic.fillRect(start % this.challenge.logicalWidth, Math.floor(start / this.challenge.logicalWidth), length, 1);
      }
      const changed = !showReference && this.previousAssignments[regionIndex] !== colorIndex;
      if (changed) {
        graphic.setAlpha(this.reducedMotion ? 0.8 : 0.28);
        this.tweens.add({ targets: graphic, alpha: 1, duration: this.reducedMotion ? 80 : 340, ease: 'Sine.Out' });
      }
    });
    this.previousAssignments = [...displayedAssignments];
  }
}

export const PaintCanvas = ({
  challenge,
  assignments,
  selectedColor,
  interactive,
  showReference,
  reducedMotion,
  focusRegion,
  onPaint,
}: PaintCanvasProps) => {
  const reactId = useId().replace(/:/g, '');
  const parentId = `paint-canvas-${reactId}`;
  const gameRef = useRef<Phaser.Game | null>(null);
  const onPaintRef = useRef(onPaint);
  const ownership = useMemo(
    () => decodeOwnershipMap(challenge.logicalWidth, challenge.logicalHeight, challenge.regionRuns),
    [challenge]
  );

  useEffect(() => {
    onPaintRef.current = onPaint;
  }, [onPaint]);

  useEffect(() => {
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: parentId,
      width: challenge.logicalWidth,
      height: challenge.logicalHeight,
      transparent: true,
      render: { antialias: true, pixelArt: false },
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: [new PaintScene(challenge)],
      input: { activePointers: 2 },
    });
    const handleRegion = (value: unknown) => {
      if (typeof value === 'number') onPaintRef.current(value);
    };
    game.events.on('paint:region', handleRegion);
    gameRef.current = game;
    return () => {
      game.events.off('paint:region', handleRegion);
      game.destroy(true);
      gameRef.current = null;
    };
  }, [challenge, parentId]);

  useEffect(() => {
    gameRef.current?.events.emit('paint:update', { assignments, selectedColor, interactive, reducedMotion, focusRegion, showReference });
  }, [assignments, selectedColor, interactive, reducedMotion, focusRegion, showReference]);

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!interactive) return;
    const draggedColor = Number(event.dataTransfer.getData('application/x-paint-it-color'));
    const color = Number.isInteger(draggedColor) ? draggedColor : selectedColor;
    if (color === null || color < 0 || color >= challenge.palette.length) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const point = {
      x: ((event.clientX - bounds.left) / bounds.width) * challenge.logicalWidth,
      y: ((event.clientY - bounds.top) / bounds.height) * challenge.logicalHeight,
    };
    const region = ownedRegionAt(ownership, challenge.logicalWidth, challenge.logicalHeight, point, 8);
    if (region !== null) onPaint(region, color);
  };

  return (
    <div
      className={`art-canvas ${showReference ? 'is-reference' : 'is-memory'}`}
      onDragOver={(event) => event.preventDefault()}
      onDrop={handleDrop}
    >
      <img src={challenge.imageUrl} alt={`${challenge.title} memory illustration`} />
      <div id={parentId} className="phaser-layer" aria-label="Colorable memory canvas" />
    </div>
  );
};
