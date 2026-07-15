import { describe, expect, it } from 'vitest';
import { detectEnclosedRegions, pointInPolygon, snapPathEndpoints, traceRegionContour } from './geometry';

const WIDTH = 100;
const HEIGHT = 100;

const drawRectangle = (outline: boolean[], x: number, y: number, width: number, height: number, gap = false) => {
  for (let px = x; px <= x + width; px += 1) {
    if (!(gap && px === x + Math.floor(width / 2))) outline[y * WIDTH + px] = true;
    outline[(y + height) * WIDTH + px] = true;
  }
  for (let py = y; py <= y + height; py += 1) {
    outline[py * WIDTH + x] = true;
    outline[py * WIDTH + x + width] = true;
  }
};

describe('creator geometry', () => {
  it('detects stable enclosed connected components', () => {
    const outline = Array.from({ length: WIDTH * HEIGHT }, () => false);
    drawRectangle(outline, 5, 5, 20, 20);
    drawRectangle(outline, 38, 5, 20, 20);
    drawRectangle(outline, 70, 5, 20, 20);
    drawRectangle(outline, 20, 45, 20, 20);
    drawRectangle(outline, 58, 45, 20, 20);
    const result = detectEnclosedRegions(WIDTH, HEIGHT, outline);
    expect(result.valid).toBe(true);
    expect(result.regions).toHaveLength(5);
    expect(result.regions.every((region) => region.area === 361)).toBe(true);
  });

  it('rejects an open gap instead of silently repairing it', () => {
    const outline = Array.from({ length: WIDTH * HEIGHT }, () => false);
    drawRectangle(outline, 5, 5, 20, 20, true);
    drawRectangle(outline, 38, 5, 20, 20);
    drawRectangle(outline, 70, 5, 20, 20);
    drawRectangle(outline, 20, 45, 20, 20);
    drawRectangle(outline, 58, 45, 20, 20);
    const result = detectEnclosedRegions(WIDTH, HEIGHT, outline);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('at least 5');
  });

  it('snaps only endpoints within the documented tolerance', () => {
    expect(snapPathEndpoints([{ x: 0, y: 0 }, { x: 8, y: 8 }, { x: 3, y: 4 }], 5).at(-1)).toEqual({ x: 0, y: 0 });
    expect(snapPathEndpoints([{ x: 0, y: 0 }, { x: 8, y: 8 }, { x: 6, y: 0 }], 5).at(-1)).toEqual({ x: 6, y: 0 });
  });

  it('traces a detected region into a touchable closed contour', () => {
    const outline = Array.from({ length: WIDTH * HEIGHT }, () => false);
    drawRectangle(outline, 10, 10, 30, 30);
    drawRectangle(outline, 50, 10, 20, 20);
    drawRectangle(outline, 10, 50, 20, 20);
    drawRectangle(outline, 40, 50, 20, 20);
    drawRectangle(outline, 70, 50, 20, 20);
    const region = detectEnclosedRegions(WIDTH, HEIGHT, outline).regions[0]!;
    const contour = traceRegionContour(region, WIDTH);
    expect(contour.length).toBeGreaterThanOrEqual(4);
    expect(pointInPolygon(region.centroid, contour)).toBe(true);
  });
});
