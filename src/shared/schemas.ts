import { z } from 'zod';

const pointSchema = z.object({ x: z.number().finite(), y: z.number().finite() });

export const challengeSchema = z.object({
  id: z.string().min(1).max(80),
  version: z.number().int().positive(),
  title: z.string().min(3).max(48),
  prompt: z.string().max(96),
  sourceType: z.enum(['official', 'community']),
  creatorUsername: z.string().min(1).max(40),
  difficulty: z.enum(['easy', 'standard', 'hard']),
  previewDurationMs: z.number().int().min(3000).max(6000),
  revealAt: z.iso.datetime(),
  logicalWidth: z.number().int().min(240).max(1024),
  logicalHeight: z.number().int().min(240).max(1024),
  imageUrl: z.string().min(1).max(300_000),
  palette: z.array(z.object({
    id: z.number().int().nonnegative(),
    name: z.string().min(1).max(24),
    hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    symbol: z.string().min(1).max(24),
  })).min(4).max(8),
  regions: z.array(z.object({
    id: z.number().int().nonnegative(),
    name: z.string().min(1).max(48),
    area: z.number().positive(),
    centroid: pointSchema,
    polygon: z.array(pointSchema).min(3).max(128),
  })).min(5).max(16),
  regionRuns: z.array(z.array(z.number().int().nonnegative()).min(2).refine(
    (runs) => runs.length % 2 === 0,
    { message: 'Region runs must contain start/length pairs.' }
  )).min(5).max(16),
  targetAssignments: z.array(z.number().int().nonnegative()).min(5).max(16),
  integrityHash: z.string().regex(/^[a-f0-9]{64}$/),
  formulaVersion: z.literal('score-v1'),
}).superRefine((challenge, context) => {
  if (challenge.targetAssignments.length !== challenge.regions.length) {
    context.addIssue({ code: 'custom', message: 'Every region needs a target color.' });
  }
  if (challenge.regionRuns.length !== challenge.regions.length) {
    context.addIssue({ code: 'custom', message: 'Every region needs one ownership encoding.' });
  }
  if (challenge.targetAssignments.some((color) => color >= challenge.palette.length)) {
    context.addIssue({ code: 'custom', message: 'Target assignment uses an unknown color.' });
  }
});

export const storedAttemptSchema = z.object({
  id: z.string(),
  challengeId: z.string(),
  challengeVersion: z.number().int().positive(),
  userId: z.string(),
  startedAt: z.number().int().nonnegative(),
  peeksUsed: z.number().int().min(0).max(2),
  attemptType: z.enum(['ranked', 'practice', 'creator-test']),
});

export const startAttemptSchema = z.object({
  challengeId: z.string().min(1).max(80),
  attemptType: z.enum(['ranked', 'practice', 'creator-test']).default('ranked'),
});

export const submissionSchema = z.object({
  attemptId: z.string().min(8).max(120),
  idempotencyKey: z.string().min(8).max(120),
  challengeId: z.string().min(1).max(80),
  challengeVersion: z.number().int().positive(),
  attemptType: z.enum(['ranked', 'practice', 'creator-test']),
  assignments: z.array(z.number().int().nonnegative()).min(1).max(16),
  elapsedMs: z.number().int().min(1000).max(3_600_000),
  peeksUsed: z.number().int().min(0).max(2),
});

export const attemptResultSchema = z.object({
  attemptId: z.string().min(1),
  isFirstAttempt: z.boolean(),
  score: z.object({
    accuracy: z.number().min(0).max(1),
    elapsedMs: z.number().int().nonnegative(),
    timeMultiplier: z.number().min(0).max(1),
    peekMultiplier: z.number().min(0).max(1),
    baseScore: z.number().int().nonnegative(),
    perfectBonus: z.number().int().nonnegative(),
    finalScore: z.number().int().nonnegative(),
    formulaVersion: z.literal('score-v1'),
  }),
  assignments: z.array(z.number().int().nonnegative()).min(1).max(16),
  mistakes: z.array(z.number().int().nonnegative()).max(16),
  sampleSize: z.number().int().nonnegative(),
  sameMistakeRate: z.number().min(0).max(1).nullable(),
  rank: z.number().int().positive().nullable(),
});

export const collectiveRevealSchema = z.object({
  challengeId: z.string().min(1),
  sampleSize: z.number().int().nonnegative(),
  assignments: z.array(z.number().int().nonnegative()),
  confidence: z.array(z.number().min(0).max(1)),
  originalMatchRate: z.array(z.number().min(0).max(1)),
  tiedRegions: z.array(z.number().int().nonnegative()),
  collectiveAccuracy: z.number().min(0).max(1),
  perfectRecallRate: z.number().min(0).max(1),
  mostForgottenRegion: z.number().int().nonnegative().nullable(),
  strongestRememberedRegion: z.number().int().nonnegative().nullable(),
  mostConfusedPair: z.object({ target: z.number().int().nonnegative(), chosen: z.number().int().nonnegative(), count: z.number().int().positive() }).nullable(),
});

export const publishChallengeSchema = z.object({
  title: z.string().trim().min(3).max(48).regex(/^[\p{L}\p{N} .,'!?&()-]+$/u),
  prompt: z.string().trim().max(96),
  serializedChallenge: z.string().min(10).max(220_000),
  integrityHash: z.string().regex(/^[a-f0-9]{64}$/),
});

export const reportChallengeSchema = z.object({
  reason: z.enum(['offensive', 'spam', 'broken', 'other']),
});

export const creatorDraftPayloadSchema = z.object({
  serializedDraft: z.string().min(2).max(350_000),
});
