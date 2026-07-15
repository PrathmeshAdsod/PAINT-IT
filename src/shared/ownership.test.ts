import { describe, expect, it } from 'vitest';
import {
  EMPTY_REGION,
  decodeOwnershipMap,
  encodeOwnershipMap,
  metadataFromOwnership,
  ownedRegionAt,
  rasterizePolygonOwnership,
  validateChallengeOwnership,
} from './ownership';
import type { Region } from './types';
import { OFFICIAL_CHALLENGES } from './challenges';

const square = (id: number, min: number, max: number, area: number): Region => ({
  id,
  name: `Region ${id}`,
  area,
  centroid: { x: (min + max) / 2, y: (min + max) / 2 },
  polygon: [{ x: min, y: min }, { x: max, y: min }, { x: max, y: max }, { x: min, y: max }],
});

describe('exact ownership maps', () => {
  it('round-trips disjoint pixel ownership without overlap', () => {
    const map = new Int16Array(16);
    map.fill(EMPTY_REGION);
    map.set([0, 0, -1, -1, 0, 0, -1, -1, -1, -1, 1, 1, -1, -1, 1, 1]);
    const runs = encodeOwnershipMap(map, 2);
    expect(decodeOwnershipMap(4, 4, runs)).toEqual(map);
  });

  it('gives overlapping pixels to the smaller detail region', () => {
    const regions = [square(0, 1, 7, 36), square(1, 3, 5, 4)];
    const map = rasterizePolygonOwnership(8, 8, regions);
    expect(ownedRegionAt(map, 8, 8, { x: 4, y: 4 })).toBe(1);
    expect(ownedRegionAt(map, 8, 8, { x: 2, y: 2 })).toBe(0);
  });

  it('snaps only within the declared outline tolerance', () => {
    const map = new Int16Array(100);
    map.fill(EMPTY_REGION);
    map[5 * 10 + 5] = 0;
    expect(ownedRegionAt(map, 10, 10, { x: 6, y: 5 }, 1)).toBe(0);
    expect(ownedRegionAt(map, 10, 10, { x: 8, y: 5 }, 2)).toBeNull();
  });

  it('recomputes area and a reachable centroid from the owned pixels', () => {
    const regions = [square(0, 1, 7, 36), square(1, 3, 5, 4)];
    const map = rasterizePolygonOwnership(8, 8, regions);
    const metadata = metadataFromOwnership(map, 8, regions);
    expect(metadata[0]!.area).toBe(32);
    expect(ownedRegionAt(map, 8, 8, metadata[0]!.centroid)).toBe(0);
    expect(metadata[1]!.area).toBe(4);
  });

  it('rejects overlapping or mismatched publication encodings', () => {
    const overlapping = [[0, 4], [2, 4]];
    expect(() => decodeOwnershipMap(4, 4, overlapping)).toThrow(/more than one region/);
    const validation = validateChallengeOwnership({
      logicalWidth: 20,
      logicalHeight: 20,
      regions: [square(0, 0, 10, 999)],
      regionRuns: [[0, 10, 20, 10, 40, 10]],
    });
    expect(validation.valid).toBe(false);
  });

  it('keeps every official region uniquely owned and reachable', () => {
    for (const challenge of OFFICIAL_CHALLENGES) {
      expect(validateChallengeOwnership(challenge)).toEqual({ valid: true, reason: null });
      const map = decodeOwnershipMap(challenge.logicalWidth, challenge.logicalHeight, challenge.regionRuns);
      challenge.regions.forEach((region) => {
        expect(ownedRegionAt(map, challenge.logicalWidth, challenge.logicalHeight, region.centroid)).toBe(region.id);
      });
    }
  });
});
