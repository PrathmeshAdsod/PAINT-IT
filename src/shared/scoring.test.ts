import { describe, expect, it } from 'vitest';
import { MAX_SCORE, calculateScore, peekMultiplierFor, regionWeights, timeMultiplierFor, weightedAccuracy } from './scoring';
import { getDailyChallenge } from './challenges';

describe('PAINT-IT scoring v1', () => {
  it('hybrid weights are normalized and keep small regions meaningful', () => {
    const weights = regionWeights([60, 40]);
    expect(weights[0]).toBeCloseTo(0.565, 12);
    expect(weights[1]).toBeCloseTo(0.435, 12);
    expect(weights.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 12);
  });

  it('uses exact palette indexes, not fuzzy color distance', () => {
    expect(weightedAccuracy([60, 40], [1, 0], [1, 1])).toBeCloseTo(0.565, 12);
  });

  it('uses continuous time decay with a 0.70 floor', () => {
    expect(timeMultiplierFor(0)).toBeCloseTo(1, 12);
    expect(timeMultiplierFor(30_000)).toBeCloseTo(0.85, 12);
    expect(timeMultiplierFor(60_000)).toBeCloseTo(0.7, 12);
    expect(timeMultiplierFor(600_000)).toBeCloseTo(0.7, 12);
  });

  it('applies documented peek multipliers', () => {
    expect([0, 1, 2].map(peekMultiplierFor)).toEqual([1, 0.85, 0.7]);
  });

  it('awards the bonus only for perfect zero-peek recall', () => {
    const challenge = getDailyChallenge();
    const perfect = calculateScore(challenge, challenge.targetAssignments, 30_000, 0);
    const peeked = calculateScore(challenge, challenge.targetAssignments, 30_000, 1);
    expect(perfect.baseScore).toBe(850);
    expect(perfect.perfectBonus).toBe(100);
    expect(perfect.finalScore).toBe(950);
    expect(peeked.baseScore).toBe(723);
    expect(peeked.perfectBonus).toBe(0);
    expect(perfect.finalScore).toBeLessThanOrEqual(MAX_SCORE);
  });
});
