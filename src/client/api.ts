import { attemptResultSchema, challengeSchema, collectiveRevealSchema } from '../shared/schemas';
import { getDailyChallenge, OFFICIAL_CHALLENGES } from '../shared/challenges';
import { calculateScore } from '../shared/scoring';
import { addFirstAttemptVote, createEmptyVotes, finalizeCollectiveReveal } from '../shared/aggregation';
import type { AttemptResult, AttemptSubmission, AttemptType, Challenge, CollectiveReveal } from '../shared/types';

export type InitData = Readonly<{
  username: string;
  challenge: Challenge;
  sampleSize: number;
}>;

export type StartedAttempt = Readonly<{
  attemptId: string;
  idempotencyKey: string;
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
  const value = await requestJson('/api/init');
  if (!value || typeof value !== 'object') throw new Error('Invalid init response');
  const record = Object.entries(value).reduce<Record<string, unknown>>((result, [key, entry]) => ({ ...result, [key]: entry }), {});
  const challenge = challengeSchema.parse(record.challenge);
  return {
    username: typeof record.username === 'string' ? record.username : 'memory-artist',
    sampleSize: typeof record.sampleSize === 'number' ? record.sampleSize : 0,
    challenge,
  };
};

export const startAttempt = async (challenge: Challenge, attemptType: AttemptType): Promise<StartedAttempt> => {
  if (import.meta.env.DEV || attemptType === 'creator-test') {
    const attempt = { attemptId: crypto.randomUUID(), idempotencyKey: crypto.randomUUID(), startedAt: Date.now(), challenge, attemptType };
    localAttempts.set(attempt.attemptId, attempt);
    return attempt;
  }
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
  return { attemptId: id, idempotencyKey: crypto.randomUUID(), startedAt, challenge, attemptType };
};

export const registerPeek = async (attemptId: string): Promise<void> => {
  if (import.meta.env.DEV || localAttempts.has(attemptId)) return;
  await requestJson(`/api/attempt/${encodeURIComponent(attemptId)}/peek`, { method: 'POST' });
};

export const submitAttempt = async (
  attempt: StartedAttempt,
  assignments: readonly number[],
  elapsedMs: number,
  peeksUsed: number
): Promise<AttemptResult> => {
  const submission: AttemptSubmission = {
    attemptId: attempt.attemptId,
    idempotencyKey: attempt.idempotencyKey,
    challengeId: attempt.challenge.id,
    challengeVersion: attempt.challenge.version,
    attemptType: attempt.attemptType,
    assignments,
    elapsedMs,
    peeksUsed,
  };
  if (!import.meta.env.DEV && attempt.attemptType !== 'creator-test') {
    const value = await requestJson('/api/attempt/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(submission),
    });
    return attemptResultSchema.parse(value);
  }
  localAttempts.delete(attempt.attemptId);
  const score = calculateScore(attempt.challenge, assignments, elapsedMs, peeksUsed);
    const firstKey = `paint-it:local-first:${attempt.challenge.id}:v${attempt.challenge.version}`;
    const isFirstAttempt = attempt.attemptType === 'ranked' && !localStorage.getItem(firstKey);
    if (isFirstAttempt) {
      localStorage.setItem(firstKey, attempt.attemptId);
      const voteKey = `paint-it:local-votes:${attempt.challenge.id}:v${attempt.challenge.version}`;
      let votes = createEmptyVotes(attempt.challenge.regions.length, attempt.challenge.palette.length);
      try {
        const stored: unknown = JSON.parse(localStorage.getItem(voteKey) ?? 'null');
        if (Array.isArray(stored)) votes = stored.filter(Array.isArray).map((row) => row.filter((value): value is number => typeof value === 'number'));
      } catch {
        votes = createEmptyVotes(attempt.challenge.regions.length, attempt.challenge.palette.length);
      }
      localStorage.setItem(voteKey, JSON.stringify(addFirstAttemptVote(votes, assignments)));
      if (score.accuracy >= 1 - Number.EPSILON) localStorage.setItem(`paint-it:local-perfect:${attempt.challenge.id}`, '1');
    }
    const sampleSize = localStorage.getItem(firstKey) ? 1 : 0;
  return {
      attemptId: attempt.attemptId,
      isFirstAttempt,
      score,
      assignments,
      mistakes: attempt.challenge.targetAssignments.flatMap((target, region) => assignments[region] === target ? [] : [region]),
      sampleSize,
      sameMistakeRate: null,
      rank: null,
  };
};

export const challengeArchive = (): readonly Challenge[] => OFFICIAL_CHALLENGES;

export const publishCreatorChallenge = async (
  challenge: Challenge,
  serializedChallenge: string,
  integrityHash: string
): Promise<Challenge> => {
  const published = challengeSchema.parse({ ...challenge, integrityHash });
  if (import.meta.env.DEV) {
    localStorage.setItem(`paint-it:published:${published.id}`, JSON.stringify(published));
    const existing: unknown = JSON.parse(localStorage.getItem('paint-it:published:index') ?? '[]');
    const ids = Array.isArray(existing) ? existing.filter((value): value is string => typeof value === 'string') : [];
    localStorage.setItem('paint-it:published:index', JSON.stringify([...new Set([published.id, ...ids])].slice(0, 24)));
    return published;
  }
  const value = await requestJson('/api/creator/publish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: published.title,
      prompt: published.prompt,
      serializedChallenge,
      integrityHash,
    }),
  });
  if (!value || typeof value !== 'object') throw new Error('Invalid publish response.');
  const challengeValue = Object.entries(value).find(([key]) => key === 'challenge')?.[1];
  return challengeSchema.parse(challengeValue);
};

export const loadLocalPublishedChallenges = (): readonly Challenge[] => {
  if (!import.meta.env.DEV) return [];
  let rawIds: unknown;
  try {
    rawIds = JSON.parse(localStorage.getItem('paint-it:published:index') ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(rawIds)) return [];
  return rawIds.flatMap((id) => {
    if (typeof id !== 'string') return [];
    const raw = localStorage.getItem(`paint-it:published:${id}`);
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      const result = challengeSchema.safeParse(parsed);
      return result.success ? [result.data] : [];
    } catch {
      return [];
    }
  });
};

export const reportChallenge = async (challengeId: string, reason: 'offensive' | 'spam' | 'broken' | 'other'): Promise<void> => {
  if (import.meta.env.DEV) return;
  await requestJson(`/api/challenge/${encodeURIComponent(challengeId)}/report`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  });
};

export const loadCollectiveReveal = async (challenge: Challenge): Promise<CollectiveReveal> => {
  if (import.meta.env.DEV) {
    const voteKey = `paint-it:local-votes:${challenge.id}:v${challenge.version}`;
    let votes = createEmptyVotes(challenge.regions.length, challenge.palette.length);
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(voteKey) ?? 'null');
      if (Array.isArray(stored)) votes = stored.filter(Array.isArray).map((row) => row.filter((value): value is number => typeof value === 'number'));
    } catch {
      votes = createEmptyVotes(challenge.regions.length, challenge.palette.length);
    }
    const perfectCount = Number(localStorage.getItem(`paint-it:local-perfect:${challenge.id}`) ?? 0);
    return finalizeCollectiveReveal(challenge, votes, perfectCount);
  }
  const value = await requestJson(`/api/reveal/${encodeURIComponent(challenge.id)}`);
  if (!value || typeof value !== 'object') throw new Error('Invalid reveal response.');
  const revealValue = Object.entries(value).find(([key]) => key === 'reveal')?.[1];
  return collectiveRevealSchema.parse(revealValue);
};

export const saveRemoteCreatorDraft = async (serializedDraft: string): Promise<void> => {
  if (import.meta.env.DEV) return;
  await requestJson('/api/creator/draft', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ serializedDraft }),
  });
};

export const loadRemoteCreatorDraft = async (): Promise<string | null> => {
  if (import.meta.env.DEV) return null;
  const value = await requestJson('/api/creator/draft');
  if (!value || typeof value !== 'object') return null;
  const draft = Object.entries(value).find(([key]) => key === 'serializedDraft')?.[1];
  return typeof draft === 'string' ? draft : null;
};
