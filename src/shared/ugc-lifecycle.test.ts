import { describe, expect, it } from 'vitest';
import { addFirstAttemptVote, createEmptyVotes, finalizeCollectiveReveal } from './aggregation';
import { PALETTE } from './challenges';
import { challengeSchema } from './schemas';
import { calculateScore } from './scoring';
import { EMPTY_REGION, encodeOwnershipMap, validateChallengeOwnership } from './ownership';
import type { Challenge, Region } from './types';

const makeCommunityChallenge = (): Challenge => {
  const width = 240;
  const ownership = new Int16Array(width * width);
  ownership.fill(EMPTY_REGION);
  const regions: Region[] = [];
  for (let region = 0; region < 5; region += 1) {
    const minX = 5 + region * 47;
    const minY = 60;
    const maxX = minX + 35;
    const maxY = 180;
    for (let y = minY; y < maxY; y += 1) for (let x = minX; x < maxX; x += 1) ownership[y * width + x] = region;
    regions.push({
      id: region,
      name: `Region ${region + 1}`,
      area: (maxX - minX) * (maxY - minY),
      centroid: { x: minX + 17, y: minY + 60 },
      polygon: [{ x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY }],
    });
  }
  return {
    id: 'community-fixture',
    version: 1,
    title: 'Five Windows',
    prompt: 'Remember the row.',
    sourceType: 'community',
    creatorUsername: 'fixture-creator',
    difficulty: 'standard',
    previewDurationMs: 4000,
    revealAt: '2026-07-16T00:00:00.000Z',
    logicalWidth: width,
    logicalHeight: width,
    imageUrl: '/assets/fixture.png',
    palette: PALETTE,
    regions,
    regionRuns: encodeOwnershipMap(ownership, regions.length),
    targetAssignments: [0, 1, 2, 3, 4],
    integrityHash: '0'.repeat(64),
    formulaVersion: 'score-v1',
  };
};

describe('UGC serialized lifecycle', () => {
  it('detects, serializes, reloads, scores, and aggregates the exact same ownership map', async () => {
    const challenge = makeCommunityChallenge();
    expect(validateChallengeOwnership(challenge)).toEqual({ valid: true, reason: null });
    const serialized = JSON.stringify(challenge);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serialized));
    const hash = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    const reloaded = challengeSchema.parse(JSON.parse(serialized));
    expect(reloaded.regionRuns).toEqual(challenge.regionRuns);
    const score = calculateScore(reloaded, reloaded.targetAssignments, 12_000, 0);
    expect(score.accuracy).toBe(1);
    const votes = addFirstAttemptVote(createEmptyVotes(5, PALETTE.length), reloaded.targetAssignments);
    const reveal = finalizeCollectiveReveal(reloaded, votes, 1);
    expect(reveal.assignments).toEqual(reloaded.targetAssignments);
    expect(reveal.collectiveAccuracy).toBe(1);
    expect(reveal.sampleSize).toBe(1);
  });

  it('blocks publication when ownership area is tampered after testing', () => {
    const challenge = makeCommunityChallenge();
    const tampered = { ...challenge, regions: challenge.regions.map((region, index) => index === 0 ? { ...region, area: region.area + 20 } : region) };
    expect(validateChallengeOwnership(tampered).valid).toBe(false);
  });
});
