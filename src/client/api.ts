import { attemptResultSchema, challengeSchema } from '../shared/schemas';
import { getDailyChallenge, OFFICIAL_CHALLENGES } from '../shared/challenges';
import { calculateScore } from '../shared/scoring';
import type { AttemptResult, AttemptSubmission, AttemptType, Challenge } from '../shared/types';

export type InitData = Readonly<{
  username: string;
  challenge: Challenge;
  sampleSize: number;
}>;

export type StartedAttempt = Readonly<{
  attemptId: string;
  startedAt: number;
  challenge: Challenge;
  attemptType: AttemptType;
}>;

const localAttempts = new Map<string, StartedAttempt>();

const requestJson = async (url: string, init?: RequestInit): Promise<unknown> => {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
  return response.json();
};

export const loadApp = async (): Promise<InitData> => {
  if (import.meta.env.DEV) return { username: 'memory-artist', challenge: getDailyChallenge(), sampleSize: 0 };
  try {
    const value = await requestJson('/api/init');
    if (!value || typeof value !== 'object') throw new Error('Invalid init response');
    const record = Object.entries(value).reduce<Record<string, unknown>>((result, [key, entry]) => ({ ...result, [key]: entry }), {});
    const challenge = challengeSchema.parse(record.challenge);
    return {
      username: typeof record.username === 'string' ? record.username : 'memory-artist',
      sampleSize: typeof record.sampleSize === 'number' ? record.sampleSize : 0,
      challenge,
    };
  } catch {
    return { username: 'memory-artist', challenge: getDailyChallenge(), sampleSize: 0 };
  }
};

export const startAttempt = async (challenge: Challenge, attemptType: AttemptType): Promise<StartedAttempt> => {
  if (import.meta.env.DEV) {
    const attempt = { attemptId: crypto.randomUUID(), startedAt: Date.now(), challenge, attemptType };
    localAttempts.set(attempt.attemptId, attempt);
    return attempt;
  }
  try {
    const value = await requestJson('/api/attempt/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeId: challenge.id, attemptType }),
    });
    if (!value || typeof value !== 'object') throw new Error('Invalid attempt response');
    const entries = Object.entries(value);
    const attemptValue = entries.find(([key]) => key === 'attempt')?.[1];
    if (!attemptValue || typeof attemptValue !== 'object') throw new Error('Missing attempt');
    const id = Object.entries(attemptValue).find(([key]) => key === 'id')?.[1];
    const startedAt = Object.entries(attemptValue).find(([key]) => key === 'startedAt')?.[1];
    if (typeof id !== 'string' || typeof startedAt !== 'number') throw new Error('Invalid attempt');
    return { attemptId: id, startedAt, challenge, attemptType };
  } catch {
    const attempt = { attemptId: crypto.randomUUID(), startedAt: Date.now(), challenge, attemptType };
    localAttempts.set(attempt.attemptId, attempt);
    return attempt;
  }
};

export const registerPeek = async (attemptId: string): Promise<void> => {
  if (import.meta.env.DEV) return;
  try {
    await requestJson(`/api/attempt/${encodeURIComponent(attemptId)}/peek`, { method: 'POST' });
  } catch {
    // The local prototype keeps the authoritative peek count in GameFlow state.
  }
};

export const submitAttempt = async (
  attempt: StartedAttempt,
  assignments: readonly number[],
  elapsedMs: number,
  peeksUsed: number
): Promise<AttemptResult> => {
  const submission: AttemptSubmission = {
    attemptId: attempt.attemptId,
    idempotencyKey: crypto.randomUUID(),
    challengeId: attempt.challenge.id,
    challengeVersion: attempt.challenge.version,
    attemptType: attempt.attemptType,
    assignments,
    elapsedMs,
    peeksUsed,
  };
  try {
    if (import.meta.env.DEV) throw new Error('Use local deterministic result');
    const value = await requestJson('/api/attempt/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(submission),
    });
    return attemptResultSchema.parse(value);
  } catch {
    localAttempts.delete(attempt.attemptId);
    const score = calculateScore(attempt.challenge, assignments, elapsedMs, peeksUsed);
    return {
      attemptId: attempt.attemptId,
      isFirstAttempt: attempt.attemptType === 'ranked',
      score,
      assignments,
      mistakes: attempt.challenge.targetAssignments.flatMap((target, region) => assignments[region] === target ? [] : [region]),
      sampleSize: 1,
      sameMistakeRate: null,
      rank: null,
    };
  }
};

export const challengeArchive = (): readonly Challenge[] => OFFICIAL_CHALLENGES;
