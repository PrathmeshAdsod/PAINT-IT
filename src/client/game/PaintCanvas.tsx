import { useEffect, useId, useRef, type DragEvent } from 'react';
import * as Phaser from 'phaser';
import { z } from 'zod';
import { distanceToPolygon, pointInPolygon } from '../../shared/geometry';
import type { Challenge } from '../../shared/types';

type PaintCanvasProps = Readonly<{
  challenge: Challenge;
  assignments: readonly number[];
  selectedColor: number | null;
  interactive: boolean;
  showReference: boolean;
  reducedMotion: boolean;
  focusRegion: number | null;
  onPaint: (region: number) => void;
}>;

const updateSchema = z.object({
  assignments: z.array(z.number().int()),
  selectedColor: z.number().int().nullable(),
  interactive: z.boolean(),
  reducedMotion: z.boolean(),
  focusRegion: z.number().int().nullable(),
});

class PaintScene extends Phaser.Scene {
  private readonly challenge: Challenge;
  private fills: Phaser.GameObjects.Graphics[] = [];
  private selectedColor: number | null = null;
  private interactivePaint = false;
  private reducedMotion = false;

  constructor(challenge: Challenge) {
    super('paint-scene');
    this.challenge = challenge;
  }

  create(): void {
    this.fills = this.challenge.regions.map(() => this.add.graphics());
    this.game.events.on('paint:update', (value: unknown) => {
      const parsed = updateSchema.safeParse(value);
      if (!parsed.success) return;
      this.selectedColor = parsed.data.selectedColor;
      this.interactivePaint = parsed.data.interactive;
      this.reducedMotion = parsed.data.reducedMotion;
      this.drawAssignments(parsed.data.assignments, parsed.data.focusRegion);
    });
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.interactivePaint || this.selectedColor === null) return;
      const region = this.regionAt({ x: pointer.worldX, y: pointer.worldY });
      if (region === null) {
        this.cameras.main.shake(this.reducedMotion ? 0 : 80, 0.0014);
        return;
      }
      this.game.events.emit('paint:region', region);
      this.splash(pointer.worldX, pointer.worldY, this.challenge.palette[this.selectedColor]?.hex ?? '#ffffff');
    });
  }

  private regionAt(point: Readonly<{ x: number; y: number }>): number | null {
    const direct = this.challenge.regions.findIndex((region) => pointInPolygon(point, region.polygon));
    if (direct >= 0) return direct;
    const nearby = this.challenge.regions
      .map((region, index) => ({ index, distance: distanceToPolygon(point, region.polygon) }))
      .filter((candidate) => candidate.distance <= 12)
      .sort((a, b) => a.distance - b.distance)[0];
    return nearby?.index ?? null;
  }

  private drawAssignments(assignments: readonly number[], focusRegion: number | null): void {
    this.fills.forEach((graphic, regionIndex) => {
      graphic.clear();
      const colorIndex = assignments[regionIndex];
      if (colorIndex === undefined || colorIndex < 0) {
        if (focusRegion === regionIndex) {
          graphic.lineStyle(8, 0xf6c65b, 0.95);
          graphic.strokePoints(this.challenge.regions[regionIndex]!.polygon.map((point) => new Phaser.Math.Vector2(point.x, point.y)), true);
        }
        return;
      }
      const color = this.challenge.palette[colorIndex];
      if (!color) return;
      graphic.fillStyle(Number.parseInt(color.hex.slice(1), 16), 0.88);
      graphic.fillPoints(this.challenge.regions[regionIndex]!.polygon.map((point) => new Phaser.Math.Vector2(point.x, point.y)), true);
    });
  }

  private splash(x: number, y: number, hex: string): void {
    const color = Number.parseInt(hex.slice(1), 16);
    const drop = this.add.circle(x, y, 10, color, 0.8).setScale(0.2);
    this.tweens.add({
      targets: drop,
      scale: this.reducedMotion ? 1 : 6,
      alpha: 0,
      duration: this.reducedMotion ? 80 : 340,
      ease: 'Sine.Out',
      onComplete: () => drop.destroy(),
    });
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
    gameRef.current?.events.emit('paint:update', { assignments, selectedColor, interactive, reducedMotion, focusRegion });
  }, [assignments, selectedColor, interactive, reducedMotion, focusRegion]);

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!interactive || selectedColor === null) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const point = {
      x: ((event.clientX - bounds.left) / bounds.width) * challenge.logicalWidth,
      y: ((event.clientY - bounds.top) / bounds.height) * challenge.logicalHeight,
    };
    const direct = challenge.regions.findIndex((region) => pointInPolygon(point, region.polygon));
    if (direct >= 0) onPaint(direct);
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
