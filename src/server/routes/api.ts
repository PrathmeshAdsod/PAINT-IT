import { createHash, randomUUID } from 'node:crypto';
import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import { addFirstAttemptVote, createEmptyVotes, finalizeCollectiveReveal } from '../../shared/aggregation';
import { getChallengeById, getDailyChallenge, OFFICIAL_CHALLENGES } from '../../shared/challenges';
import { calculateScore } from '../../shared/scoring';
import { challengeSchema, creatorDraftPayloadSchema, publishChallengeSchema, reportChallengeSchema, startAttemptSchema, storedAttemptSchema, submissionSchema } from '../../shared/schemas';
import { validateChallengeOwnership } from '../../shared/ownership';
import type { AttemptResult, Challenge } from '../../shared/types';

type ErrorResponse = Readonly<{ status: 'error'; code: string; message: string }>;
type StoredAttempt = Readonly<{
  id: string;
  challengeId: string;
  challengeVersion: number;
  userId: string;
  startedAt: number;
  peeksUsed: number;
  attemptType: 'ranked' | 'practice' | 'creator-test';
}>;

export const api = new Hono();

const error = (code: string, message: string): ErrorResponse => ({ status: 'error', code, message });
const sampleKeyFor = (challenge: Challenge): string => `paint-it:sample:${challenge.id}:v${challenge.version}`;
const perfectKeyFor = (challenge: Challenge): string => `paint-it:perfect:${challenge.id}:v${challenge.version}`;
const mistakeKeyFor = (challenge: Challenge): string => `paint-it:mistakes:${challenge.id}:v${challenge.version}`;
const revealKeyFor = (challenge: Challenge): string => `paint-it:reveal:${challenge.id}:v${challenge.version}`;
const mistakeSignatureFor = (challenge: Challenge, assignments: readonly number[]): string => {
  const mistakes = challenge.targetAssignments.flatMap((target, region) => assignments[region] === target ? [] : [region]);
  return mistakes.length === 0 ? 'perfect' : mistakes.join(',');
};

const currentIdentity = async (): Promise<Readonly<{ userId: string; username: string }>> => ({
  userId: context.userId ?? context.loid ?? `anonymous:${context.postId ?? 'local'}`,
  username: (await reddit.getCurrentUsername()) ?? 'anonymous',
});

const parseStoredAttempt = (raw: string | undefined): StoredAttempt | null => {
  if (!raw) return null;
  const value: unknown = JSON.parse(raw);
  const parsed = storedAttemptSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
};

const challengeFor = async (id: string): Promise<Challenge | undefined> => {
  if (await redis.hGet('paint-it:hidden-challenges', id)) return undefined;
  const official = getChallengeById(id);
  if (official) return official;
  const stored = await redis.hGet('paint-it:challenges', id);
  if (!stored) return undefined;
  const parsed: unknown = JSON.parse(stored);
  const validated = challengeSchema.safeParse(parsed);
  return validated.success ? validated.data : undefined;
};

const recordFirstAttemptAtomically = async (
  challenge: Challenge,
  userId: string,
  attemptId: string,
  assignments: readonly number[],
  finalScore: number,
  perfect: boolean
): Promise<boolean> => {
  const firstKey = `paint-it:first:${challenge.id}:v${challenge.version}`;
  const voteKey = `paint-it:votes:${challenge.id}:v${challenge.version}`;
  for (let retry = 0; retry < 3; retry += 1) {
    const transaction = await redis.watch(firstKey);
    // See the watched-read note in the Peek route; current runtime and bundled
    // TypeScript declarations disagree on this pre-MULTI return type.
    const existing: unknown = await transaction.hGet(firstKey, userId);
    if (typeof existing === 'string') {
      await transaction.unwatch();
      return existing === attemptId;
    }
    await transaction.multi();
    await transaction.hSet(firstKey, { [userId]: attemptId });
    for (let region = 0; region < assignments.length; region += 1) {
      await transaction.hIncrBy(voteKey, `${region}:${assignments[region]!}`, 1);
    }
    await transaction.hIncrBy(mistakeKeyFor(challenge), mistakeSignatureFor(challenge, assignments), 1);
    await transaction.incrBy(sampleKeyFor(challenge), 1);
    if (perfect) await transaction.incrBy(perfectKeyFor(challenge), 1);
    await transaction.zAdd(`paint-it:leaderboard:${challenge.id}`, { member: userId, score: finalScore });
    const result: unknown = await transaction.exec();
    if (result !== null) return true;
  }
  throw new Error('First-attempt transaction conflicted repeatedly.');
};

api.get('/init', async (c) => {
  try {
    const identity = await currentIdentity();
    const postChallengeId = context.postData && typeof context.postData.challengeId === 'string'
      ? context.postData.challengeId
      : null;
    const challenge = postChallengeId ? await challengeFor(postChallengeId) : getDailyChallenge();
    if (!challenge) return c.json(error('CHALLENGE_UNAVAILABLE', 'This challenge is hidden or no longer available.'), 404);
    const sampleRaw = await redis.get(sampleKeyFor(challenge));
    return c.json({
      status: 'ok',
      username: identity.username,
      challenge,
      officialChallenges: OFFICIAL_CHALLENGES.map(({ id, title, difficulty, imageUrl, revealAt }) => ({ id, title, difficulty, imageUrl, revealAt })),
      sampleSize: Number(sampleRaw ?? 0),
      serverNow: Date.now(),
    });
  } catch (cause) {
    console.error('paint-it init failed', cause);
    return c.json(error('INIT_FAILED', 'PAINT-IT could not load. Please retry.'), 503);
  }
});

api.get('/challenge/:id', async (c) => {
  const challenge = await challengeFor(c.req.param('id'));
  return challenge ? c.json({ status: 'ok', challenge }) : c.json(error('NOT_FOUND', 'Challenge not found.'), 404);
});

api.post('/challenge/:id/report', async (c) => {
  const parsed = reportChallengeSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json(error('INVALID_REPORT', 'Choose a valid report reason.'), 400);
  const challenge = await challengeFor(c.req.param('id'));
  if (!challenge) return c.json(error('NOT_FOUND', 'Challenge not found.'), 404);
  const reporterId = context.userId ?? context.loid;
  if (!reporterId) return c.json(error('LOGIN_REQUIRED', 'Sign in to report a challenge.'), 401);
  const reportKey = `paint-it:report-once:${challenge.id}:${reporterId}`;
  const accepted = await redis.set(reportKey, parsed.data.reason, { nx: true, expiration: new Date(Date.now() + 86_400_000) });
  if (!accepted) return c.json(error('ALREADY_REPORTED', 'You already reported this challenge today.'), 409);
  await redis.hIncrBy(`paint-it:reports:${challenge.id}`, parsed.data.reason, 1);
  return c.json({ status: 'ok' });
});

api.get('/creator/draft', async (c) => {
  if (!context.userId) return c.json(error('LOGIN_REQUIRED', 'Sign in to restore a server draft.'), 401);
  const serializedDraft = await redis.get(`paint-it:draft:${context.userId}`);
  return c.json({ status: 'ok', serializedDraft: serializedDraft ?? null });
});

api.put('/creator/draft', async (c) => {
  if (!context.userId) return c.json(error('LOGIN_REQUIRED', 'Sign in to save a server draft.'), 401);
  const parsed = creatorDraftPayloadSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json(error('INVALID_DRAFT', 'The creator draft is too large or malformed.'), 400);
  const key = `paint-it:draft:${context.userId}`;
  await redis.set(key, parsed.data.serializedDraft);
  await redis.expire(key, 60 * 60 * 24 * 30);
  return c.json({ status: 'ok' });
});

api.post('/attempt/start', async (c) => {
  const parsed = startAttemptSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json(error('INVALID_START', 'The attempt request was invalid.'), 400);
  const challenge = await challengeFor(parsed.data.challengeId);
  if (!challenge) return c.json(error('NOT_FOUND', 'Challenge not found.'), 404);
  const identity = await currentIdentity();
  const attempt: StoredAttempt = {
    id: randomUUID(),
    challengeId: challenge.id,
    challengeVersion: challenge.version,
    userId: identity.userId,
    startedAt: Date.now(),
    peeksUsed: 0,
    attemptType: parsed.data.attemptType,
  };
  await redis.set(`paint-it:attempt:${attempt.id}`, JSON.stringify(attempt));
  await redis.expire(`paint-it:attempt:${attempt.id}`, 60 * 60 * 2);
  return c.json({ status: 'ok', attempt, challenge });
});

api.post('/attempt/:id/peek', async (c) => {
  const key = `paint-it:attempt:${c.req.param('id')}`;
  const identity = await currentIdentity();
  for (let retry = 0; retry < 3; retry += 1) {
    const transaction = await redis.watch(key);
    // Devvit 0.13 runtime returns the watched read value here, while its bundled
    // TxClientLike declaration still reports the fluent client type.
    const storedValue: unknown = await transaction.get(key);
    const stored = parseStoredAttempt(typeof storedValue === 'string' ? storedValue : undefined);
    if (!stored) {
      await transaction.unwatch();
      return c.json(error('ATTEMPT_EXPIRED', 'This attempt expired. Start again.'), 410);
    }
    if (stored.userId !== identity.userId) {
      await transaction.unwatch();
      return c.json(error('FORBIDDEN', 'This attempt belongs to another user.'), 403);
    }
    if (stored.peeksUsed >= 2) {
      await transaction.unwatch();
      return c.json(error('NO_PEEKS', 'No peeks remain.'), 409);
    }
    const updated = { ...stored, peeksUsed: stored.peeksUsed + 1 };
    await transaction.multi();
    await transaction.set(key, JSON.stringify(updated));
    await transaction.expire(key, 60 * 60 * 2);
    const committed: unknown = await transaction.exec();
    if (committed !== null) return c.json({ status: 'ok', peeksUsed: updated.peeksUsed, remaining: 2 - updated.peeksUsed });
  }
  return c.json(error('PEEK_CONFLICT', 'Peek was not consumed. Please try again.'), 409);
});

api.post('/attempt/submit', async (c) => {
  const parsed = submissionSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json(error('INVALID_SUBMISSION', 'The submitted memory was incomplete or invalid.'), 400);
  const identity = await currentIdentity();
  const idempotencyField = `${identity.userId}:${parsed.data.idempotencyKey}`;
  const duplicate = await redis.hGet('paint-it:idempotency', idempotencyField);
  if (duplicate) return c.json(JSON.parse(duplicate));
  const attemptKey = `paint-it:attempt:${parsed.data.attemptId}`;
  const attempt = parseStoredAttempt(await redis.get(attemptKey));
  if (!attempt) return c.json(error('ATTEMPT_EXPIRED', 'This attempt expired. Start again.'), 410);
  if (attempt.userId !== identity.userId) return c.json(error('FORBIDDEN', 'This attempt belongs to another user.'), 403);
  if (parsed.data.challengeId !== attempt.challengeId || parsed.data.challengeVersion !== attempt.challengeVersion || parsed.data.attemptType !== attempt.attemptType) {
    return c.json(error('ATTEMPT_MISMATCH', 'The submitted challenge metadata does not match the issued attempt.'), 409);
  }
  const challenge = await challengeFor(attempt.challengeId);
  if (!challenge || challenge.version !== attempt.challengeVersion) return c.json(error('VERSION_MISMATCH', 'This challenge version is no longer playable.'), 409);
  if (parsed.data.assignments.length !== challenge.regions.length || parsed.data.assignments.some((value) => value >= challenge.palette.length)) {
    return c.json(error('INVALID_ASSIGNMENTS', 'Every region needs one valid palette color.'), 400);
  }
  const submitLockKey = `paint-it:submit-lock:${attempt.id}`;
  const submitLock = await redis.set(submitLockKey, idempotencyField, { nx: true, expiration: new Date(Date.now() + 30_000) });
  if (!submitLock) {
    const racedResult = await redis.hGet('paint-it:idempotency', idempotencyField);
    return racedResult
      ? c.json(JSON.parse(racedResult))
      : c.json(error('SUBMIT_IN_PROGRESS', 'This memory is already being preserved. Retry safely.'), 409);
  }
  try {
    const elapsedMs = Math.max(1000, Date.now() - attempt.startedAt - challenge.previewDurationMs - 760);
    const score = calculateScore(challenge, parsed.data.assignments, elapsedMs, attempt.peeksUsed);
    const mistakes = challenge.targetAssignments.flatMap((target, region) => parsed.data.assignments[region] === target ? [] : [region]);
    let isFirstAttempt = false;
    if (attempt.attemptType === 'ranked') {
      isFirstAttempt = await recordFirstAttemptAtomically(
        challenge,
        identity.userId,
        attempt.id,
        parsed.data.assignments,
        score.finalScore,
        score.accuracy >= 1 - Number.EPSILON
      );
    }
    const sampleSize = Number(await redis.get(sampleKeyFor(challenge)) ?? 0);
    const mistakeCount = Number(await redis.hGet(mistakeKeyFor(challenge), mistakeSignatureFor(challenge, parsed.data.assignments)) ?? 0);
    const leaderboardKey = `paint-it:leaderboard:${challenge.id}`;
    const ascendingRank = isFirstAttempt ? await redis.zRank(leaderboardKey, identity.userId) : undefined;
    const leaderboardSize = isFirstAttempt ? await redis.zCard(leaderboardKey) : 0;
    const result: AttemptResult = {
      attemptId: attempt.id,
      isFirstAttempt,
      score,
      assignments: parsed.data.assignments,
      mistakes,
      sampleSize,
      sameMistakeRate: sampleSize > 0 ? mistakeCount / sampleSize : null,
      rank: ascendingRank === undefined ? null : leaderboardSize - ascendingRank,
    };
    await redis.hSet('paint-it:idempotency', { [idempotencyField]: JSON.stringify(result) });
    await redis.del(attemptKey);
    return c.json(result);
  } finally {
    await redis.del(submitLockKey);
  }
});

api.get('/reveal/:id', async (c) => {
  const challenge = await challengeFor(c.req.param('id'));
  if (!challenge) return c.json(error('NOT_FOUND', 'Challenge not found.'), 404);
  const stored = await redis.get(revealKeyFor(challenge));
  if (stored) return c.json({ status: 'ok', reveal: JSON.parse(stored) });
  const rawVotes = await redis.hGetAll(`paint-it:votes:${challenge.id}:v${challenge.version}`);
  const votes = createEmptyVotes(challenge.regions.length, challenge.palette.length);
  Object.entries(rawVotes ?? {}).forEach(([field, value]) => {
    const [regionText, colorText] = field.split(':');
    const region = Number(regionText);
    const color = Number(colorText);
    if (votes[region]?.[color] !== undefined) votes[region]![color] = Number(value);
  });
  const perfectCount = Number(await redis.get(perfectKeyFor(challenge)) ?? 0);
  const reveal = finalizeCollectiveReveal(challenge, votes, perfectCount);
  if (Date.now() >= new Date(challenge.revealAt).getTime()) await redis.set(revealKeyFor(challenge), JSON.stringify(reveal), { nx: true });
  return c.json({ status: 'ok', reveal, finalized: Date.now() >= new Date(challenge.revealAt).getTime() });
});

api.post('/creator/publish', async (c) => {
  const parsed = publishChallengeSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json(error('INVALID_CHALLENGE', 'The challenge title or data is invalid.'), 400);
  const calculatedHash = createHash('sha256').update(parsed.data.serializedChallenge).digest('hex');
  if (calculatedHash !== parsed.data.integrityHash) return c.json(error('INTEGRITY_MISMATCH', 'The tested challenge changed before publication.'), 409);
  const challengeValue: unknown = JSON.parse(parsed.data.serializedChallenge);
  const challengeParsed = challengeSchema.safeParse(challengeValue);
  if (!challengeParsed.success) return c.json(error('VALIDATION_FAILED', 'Fix the highlighted drawing issues before publishing.'), 400);
  const ownershipValidation = validateChallengeOwnership(challengeParsed.data);
  if (!ownershipValidation.valid) return c.json(error('INVALID_GEOMETRY', ownershipValidation.reason ?? 'The region ownership map is invalid.'), 400);
  const identity = await currentIdentity();
  if (!context.userId) return c.json(error('LOGIN_REQUIRED', 'Sign in to publish a community challenge.'), 401);
  const sourceType: Challenge['sourceType'] = 'community';
  const challenge = { ...challengeParsed.data, title: parsed.data.title, prompt: parsed.data.prompt, creatorUsername: identity.username, sourceType, integrityHash: calculatedHash };
  const existingRaw = await redis.hGet('paint-it:challenges', challenge.id);
  if (existingRaw) {
    const existingValue: unknown = JSON.parse(existingRaw);
    const existing = challengeSchema.safeParse(existingValue);
    if (!existing.success || existing.data.integrityHash !== calculatedHash || existing.data.creatorUsername !== identity.username) {
      return c.json(error('IMMUTABLE_EXISTS', 'This challenge ID already belongs to a different immutable version.'), 409);
    }
    const existingPostId = await redis.hGet('paint-it:challenge-posts', challenge.id);
    if (existingPostId) return c.json({ status: 'ok', challengeId: challenge.id, postId: existingPostId, challenge: existing.data });
  } else {
    const cooldownKey = `paint-it:publish-cooldown:${identity.userId}`;
    const cooldownSet = await redis.set(cooldownKey, String(Date.now()), { nx: true, expiration: new Date(Date.now() + 60_000) });
    if (!cooldownSet) return c.json(error('PUBLISH_COOLDOWN', 'Please wait one minute before publishing another challenge.'), 429);
  }
  const created = await redis.hSetNX('paint-it:challenges', challenge.id, JSON.stringify(challenge));
  if (!created && !existingRaw) return c.json(error('PUBLISH_CONFLICT', 'Another publication won the race. Retry safely.'), 409);
  await redis.zAdd('paint-it:reveal-queue', { member: challenge.id, score: new Date(challenge.revealAt).getTime() });
  const lockKey = `paint-it:publish-lock:${challenge.id}`;
  const lock = await redis.set(lockKey, identity.userId, { nx: true, expiration: new Date(Date.now() + 30_000) });
  if (!lock) return c.json(error('PUBLISH_IN_PROGRESS', 'This challenge is already being published. Retry in a moment.'), 409);
  try {
    const post = await reddit.submitCustomPost({ title: `PAINT-IT: ${challenge.title}`, entry: 'default', postData: { challengeId: challenge.id } });
    await redis.hSet('paint-it:challenge-posts', { [challenge.id]: post.id });
    return c.json({ status: 'ok', challengeId: challenge.id, postId: post.id, challenge });
  } finally {
    await redis.del(lockKey);
  }
});

api.post('/reveal/demo-vote/:id', async (c) => {
  const challenge = await challengeFor(c.req.param('id'));
  if (!challenge) return c.json(error('NOT_FOUND', 'Challenge not found.'), 404);
  const body: unknown = await c.req.json();
  const assignments = Array.isArray(body) ? body.filter((value): value is number => Number.isInteger(value)) : [];
  const votes = addFirstAttemptVote(createEmptyVotes(challenge.regions.length, challenge.palette.length), assignments);
  return c.json({ status: 'ok', reveal: finalizeCollectiveReveal(challenge, votes, 0) });
});
