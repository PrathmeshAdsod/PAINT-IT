export type Difficulty = 'easy' | 'standard' | 'hard';
export type AttemptType = 'ranked' | 'practice' | 'creator-test';
export type ChallengeSource = 'official' | 'community';

export type Point = Readonly<{ x: number; y: number }>;

export type PaletteColor = Readonly<{
  id: number;
  name: string;
  hex: string;
  symbol: string;
}>;

export type Region = Readonly<{
  id: number;
  name: string;
  area: number;
  centroid: Point;
  polygon: readonly Point[];
}>;

export type Challenge = Readonly<{
  id: string;
  version: number;
  title: string;
  prompt: string;
  sourceType: ChallengeSource;
  creatorUsername: string;
  difficulty: Difficulty;
  previewDurationMs: number;
  revealAt: string;
  logicalWidth: number;
  logicalHeight: number;
  imageUrl: string;
  palette: readonly PaletteColor[];
  regions: readonly Region[];
  /** Flattened [startPixel, runLength] pairs for each region in row-major order. */
  regionRuns: readonly (readonly number[])[];
  targetAssignments: readonly number[];
  integrityHash: string;
  formulaVersion: 'score-v1';
}>;

export type AttemptSubmission = Readonly<{
  attemptId: string;
  idempotencyKey: string;
  challengeId: string;
  challengeVersion: number;
  attemptType: AttemptType;
  assignments: readonly number[];
  elapsedMs: number;
  peeksUsed: number;
}>;

export type ScoreBreakdown = Readonly<{
  accuracy: number;
  elapsedMs: number;
  timeMultiplier: number;
  peekMultiplier: number;
  baseScore: number;
  perfectBonus: number;
  finalScore: number;
  formulaVersion: 'score-v1';
}>;

export type AttemptResult = Readonly<{
  attemptId: string;
  isFirstAttempt: boolean;
  score: ScoreBreakdown;
  assignments: readonly number[];
  mistakes: readonly number[];
  sampleSize: number;
  sameMistakeRate: number | null;
  rank: number | null;
}>;

export type CollectiveVoteMatrix = readonly (readonly number[])[];

export type CollectiveReveal = Readonly<{
  challengeId: string;
  sampleSize: number;
  assignments: readonly number[];
  confidence: readonly number[];
  originalMatchRate: readonly number[];
  tiedRegions: readonly number[];
  collectiveAccuracy: number;
  perfectRecallRate: number;
  mostForgottenRegion: number | null;
  strongestRememberedRegion: number | null;
  mostConfusedPair: Readonly<{ target: number; chosen: number; count: number }> | null;
}>;
