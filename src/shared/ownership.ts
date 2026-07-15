import type { Point, Region } from './types';
import { pointInPolygon } from './geometry';

export const EMPTY_REGION = -1;

export const encodeOwnershipMap = (ownership: Int16Array, regionCount: number): number[][] => {
  const runs = Array.from({ length: regionCount }, () => [] as number[]);
  const width = Math.sqrt(ownership.length);
  if (!Number.isInteger(width)) throw new Error('Ownership encoding requires a square map or explicit row runs.');
  for (let region = 0; region < regionCount; region += 1) {
    for (let y = 0; y < width; y += 1) {
      let start = -1;
      const rowStart = y * width;
      for (let x = 0; x <= width; x += 1) {
        const pixel = rowStart + x;
        const owned = x < width && ownership[pixel] === region;
        if (owned && start < 0) start = pixel;
        if (!owned && start >= 0) {
          runs[region]!.push(start, pixel - start);
          start = -1;
        }
      }
    }
  }
  return runs;
};

export const decodeOwnershipMap = (
  width: number,
  height: number,
  regionRuns: readonly (readonly number[])[]
): Int16Array => {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error('Ownership dimensions are invalid.');
  }
  const ownership = new Int16Array(width * height);
  ownership.fill(EMPTY_REGION);
  regionRuns.forEach((runs, region) => {
    if (runs.length === 0 || runs.length % 2 !== 0) throw new Error(`Region ${region} has invalid ownership runs.`);
    for (let pair = 0; pair < runs.length; pair += 2) {
      const start = runs[pair]!;
      const length = runs[pair + 1]!;
      if (!Number.isInteger(start) || !Number.isInteger(length) || start < 0 || length <= 0 || start + length > ownership.length) {
        throw new Error(`Region ${region} contains an out-of-range ownership run.`);
      }
      for (let pixel = start; pixel < start + length; pixel += 1) {
        if (ownership[pixel] !== EMPTY_REGION) throw new Error(`Pixel ${pixel} belongs to more than one region.`);
        ownership[pixel] = region;
      }
    }
  });
  return ownership;
};

export const rasterizePolygonOwnership = (
  width: number,
  height: number,
  regions: readonly Region[]
): Int16Array => {
  const ownership = new Int16Array(width * height);
  ownership.fill(EMPTY_REGION);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const point = { x: x + 0.5, y: y + 0.5 };
      const candidates = regions
        .filter((region) => pointInPolygon(point, region.polygon))
        .sort((left, right) => left.area - right.area || left.id - right.id);
      ownership[y * width + x] = candidates[0]?.id ?? EMPTY_REGION;
    }
  }
  return ownership;
};

export const metadataFromOwnership = (
  ownership: Int16Array,
  width: number,
  regions: readonly Region[]
): Region[] => regions.map((region, regionId) => {
  let area = 0;
  let sumX = 0;
  let sumY = 0;
  const pixels: number[] = [];
  for (let pixel = 0; pixel < ownership.length; pixel += 1) {
    if (ownership[pixel] !== regionId) continue;
    area += 1;
    pixels.push(pixel);
    sumX += pixel % width;
    sumY += Math.floor(pixel / width);
  }
  if (area === 0) throw new Error(`Region ${regionId} owns no pixels.`);
  const meanX = sumX / area;
  const meanY = sumY / area;
  const interiorPixel = pixels.reduce((best, candidate) => {
    const bestDistance = ((best % width) - meanX) ** 2 + (Math.floor(best / width) - meanY) ** 2;
    const candidateDistance = ((candidate % width) - meanX) ** 2 + (Math.floor(candidate / width) - meanY) ** 2;
    return candidateDistance < bestDistance ? candidate : best;
  }, pixels[0]!);
  return {
    ...region,
    area,
    centroid: { x: (interiorPixel % width) + 0.5, y: Math.floor(interiorPixel / width) + 0.5 },
  };
});

export const ownedRegionAt = (
  ownership: Int16Array,
  width: number,
  height: number,
  point: Point,
  tolerance = 0
): number | null => {
  const x = Math.floor(point.x);
  const y = Math.floor(point.y);
  if (x >= 0 && y >= 0 && x < width && y < height) {
    const direct = ownership[y * width + x];
    if (direct !== undefined && direct !== EMPTY_REGION) return direct;
  }
  const radius = Math.max(0, Math.floor(tolerance));
  let bestRegion: number | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let offsetY = -radius; offsetY <= radius; offsetY += 1) {
    for (let offsetX = -radius; offsetX <= radius; offsetX += 1) {
      const candidateX = x + offsetX;
      const candidateY = y + offsetY;
      if (candidateX < 0 || candidateY < 0 || candidateX >= width || candidateY >= height) continue;
      const distance = Math.hypot(offsetX, offsetY);
      if (distance > radius || distance > bestDistance) continue;
      const region = ownership[candidateY * width + candidateX];
      if (region === undefined || region === EMPTY_REGION) continue;
      if (distance < bestDistance || bestRegion === null || region < bestRegion) {
        bestDistance = distance;
        bestRegion = region;
      }
    }
  }
  return bestRegion;
};

export const ownershipArea = (runs: readonly number[]): number => {
  let total = 0;
  for (let pair = 1; pair < runs.length; pair += 2) total += runs[pair]!;
  return total;
};

export const validateChallengeOwnership = (challenge: Readonly<{
  logicalWidth: number;
  logicalHeight: number;
  regions: readonly Region[];
  regionRuns: readonly (readonly number[])[];
}>): Readonly<{ valid: boolean; reason: string | null }> => {
  try {
    const ownership = decodeOwnershipMap(challenge.logicalWidth, challenge.logicalHeight, challenge.regionRuns);
    const minimumArea = challenge.logicalWidth * challenge.logicalHeight * 0.006;
    for (let regionId = 0; regionId < challenge.regions.length; regionId += 1) {
      const region = challenge.regions[regionId];
      const runs = challenge.regionRuns[regionId];
      if (!region || !runs || region.id !== regionId) return { valid: false, reason: 'Region IDs must be sequential.' };
      const area = ownershipArea(runs);
      if (area < minimumArea) return { valid: false, reason: `Region ${regionId + 1} is too small to tap.` };
      if (Math.abs(region.area - area) > 1) return { valid: false, reason: `Region ${regionId + 1} area does not match its ownership map.` };
      const owner = ownedRegionAt(ownership, challenge.logicalWidth, challenge.logicalHeight, region.centroid);
      if (owner !== regionId) return { valid: false, reason: `Region ${regionId + 1} has an unreachable interior point.` };
    }
    return { valid: true, reason: null };
  } catch (cause) {
    return { valid: false, reason: cause instanceof Error ? cause.message : 'Ownership encoding is invalid.' };
  }
};
