import { weightedAccuracy } from './scoring';
import type { Challenge, CollectiveReveal, CollectiveVoteMatrix } from './types';

const stableHash = (value: string): number => {
  let hash = 2166136261;
  for (const character of value) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

export const createEmptyVotes = (regionCount: number, colorCount: number): number[][] =>
  Array.from({ length: regionCount }, () => Array.from({ length: colorCount }, () => 0));

export const addFirstAttemptVote = (
  votes: number[][],
  assignments: readonly number[]
): number[][] => {
  if (votes.length !== assignments.length) throw new Error('Vote matrix does not match assignments');
  return votes.map((row, regionIndex) => {
    const selected = assignments[regionIndex];
    if (selected === undefined || selected < 0 || selected >= row.length) {
      throw new Error('Assignment contains an unknown palette index');
    }
    return row.map((count, colorIndex) => count + (colorIndex === selected ? 1 : 0));
  });
};

export const finalizeCollectiveReveal = (
  challenge: Challenge,
  votes: CollectiveVoteMatrix,
  perfectCount: number
): CollectiveReveal => {
  if (votes.length !== challenge.regions.length) throw new Error('Vote rows must match regions');
  const globalColorTotals = Array.from({ length: challenge.palette.length }, (_, color) =>
    votes.reduce((sum, row) => sum + (row[color] ?? 0), 0)
  );
  const sampleSize = votes[0]?.reduce((sum, count) => sum + count, 0) ?? 0;
  const tiedRegions: number[] = [];
  const confidence: number[] = [];
  const originalMatchRate: number[] = [];
  const assignments = votes.map((row, regionIndex) => {
    const rowTotal = row.reduce((sum, count) => sum + count, 0);
    const maxVotes = Math.max(0, ...row);
    confidence.push(rowTotal === 0 ? 0 : maxVotes / rowTotal);
    originalMatchRate.push(rowTotal === 0 ? 0 : (row[challenge.targetAssignments[regionIndex] ?? 0] ?? 0) / rowTotal);
    const tied = row.flatMap((count, color) => (count === maxVotes ? [color] : []));
    if (tied.length > 1) tiedRegions.push(regionIndex);
    const bestGlobal = Math.max(...tied.map((color) => globalColorTotals[color] ?? 0));
    const globalWinners = tied.filter((color) => (globalColorTotals[color] ?? 0) === bestGlobal);
    return globalWinners[stableHash(`${challenge.integrityHash}:${regionIndex}`) % globalWinners.length] ?? 0;
  });
  const confused = new Map<string, number>();
  votes.forEach((row, regionIndex) => {
    const target = challenge.targetAssignments[regionIndex] ?? 0;
    row.forEach((count, chosen) => {
      if (chosen !== target && count > 0) confused.set(`${target}:${chosen}`, (confused.get(`${target}:${chosen}`) ?? 0) + count);
    });
  });
  const mostConfused = [...confused.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  const mostConfusedPair = mostConfused
    ? { target: Number(mostConfused[0].split(':')[0]), chosen: Number(mostConfused[0].split(':')[1]), count: mostConfused[1] }
    : null;
  const ratesWithVotes = originalMatchRate.flatMap((rate, region) =>
    (votes[region]?.reduce((sum, count) => sum + count, 0) ?? 0) > 0 ? [{ rate, region }] : []
  );
  return {
    challengeId: challenge.id,
    sampleSize,
    assignments,
    confidence,
    originalMatchRate,
    tiedRegions,
    collectiveAccuracy: sampleSize === 0
      ? 0
      : weightedAccuracy(challenge.regions.map((region) => region.area), assignments, challenge.targetAssignments),
    perfectRecallRate: sampleSize === 0 ? 0 : perfectCount / sampleSize,
    mostForgottenRegion: ratesWithVotes.sort((a, b) => a.rate - b.rate || a.region - b.region)[0]?.region ?? null,
    strongestRememberedRegion: ratesWithVotes.sort((a, b) => b.rate - a.rate || a.region - b.region)[0]?.region ?? null,
    mostConfusedPair,
  };
};
