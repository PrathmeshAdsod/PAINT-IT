import type { Challenge, ScoreBreakdown } from './types';

export const FORMULA_VERSION = 'score-v1' as const;
export const MAX_SCORE = 1100;

export const regionWeights = (areas: readonly number[]): number[] => {
  if (areas.length === 0 || areas.some((area) => !Number.isFinite(area) || area <= 0)) {
    throw new Error('Region areas must be finite positive numbers');
  }
  const totalArea = areas.reduce((sum, area) => sum + area, 0);
  const equalShare = 1 / areas.length;
  return areas.map((area) => 0.65 * (area / totalArea) + 0.35 * equalShare);
};

export const weightedAccuracy = (
  areas: readonly number[],
  assignments: readonly number[],
  targets: readonly number[]
): number => {
  if (assignments.length !== targets.length || targets.length !== areas.length) {
    throw new Error('Areas, assignments, and targets must have equal lengths');
  }
  const weights = regionWeights(areas);
  return weights.reduce(
    (score, weight, index) => score + (assignments[index] === targets[index] ? weight : 0),
    0
  );
};

export const timeMultiplierFor = (elapsedMs: number): number => {
  const seconds = Math.max(0, elapsedMs) / 1000;
  return 0.7 + 0.3 * Math.max(0, 1 - seconds / 60);
};

export const peekMultiplierFor = (peeksUsed: number): number => {
  if (peeksUsed === 0) return 1;
  if (peeksUsed === 1) return 0.85;
  return 0.7;
};

export const calculateScore = (
  challenge: Pick<Challenge, 'regions' | 'targetAssignments'>,
  assignments: readonly number[],
  elapsedMs: number,
  peeksUsed: number
): ScoreBreakdown => {
  const accuracy = weightedAccuracy(
    challenge.regions.map((region) => region.area),
    assignments,
    challenge.targetAssignments
  );
  const timeMultiplier = timeMultiplierFor(elapsedMs);
  const peekMultiplier = peekMultiplierFor(peeksUsed);
  const baseScore = Math.round(1000 * accuracy ** 1.6 * timeMultiplier * peekMultiplier);
  const perfectBonus = accuracy >= 1 - Number.EPSILON && peeksUsed === 0 ? 100 : 0;
  const finalScore = Math.min(MAX_SCORE, Math.max(0, baseScore + perfectBonus));
  return {
    accuracy,
    elapsedMs: Math.max(0, Math.round(elapsedMs)),
    timeMultiplier,
    peekMultiplier,
    baseScore,
    perfectBonus,
    finalScore,
    formulaVersion: FORMULA_VERSION,
  };
};
