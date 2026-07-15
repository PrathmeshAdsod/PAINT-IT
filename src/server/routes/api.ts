import { createHash, randomUUID } from 'node:crypto';
import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import { addFirstAttemptVote, createEmptyVotes, finalizeCollectiveReveal } from '../../shared/aggregation';
import { getChallengeById, getDailyChallenge, OFFICIAL_CHALLENGES } from '../../shared/challenges';
import { calculateScore } from '../../shared/scoring';
import { challengeSchema, publishChallengeSchema, startAttemptSchema, storedAttemptSchema, submissionSchema } from '../../shared/schemas';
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

const currentIdentity = async (): Promise<Readonly<{ userId: string; username: string }>> => ({
  userId: context.userId ?? `anonymous:${context.postId ?? 'local'}`,
  username: (await reddit.getCurrentUsername()) ?? 'anonymous',
});

const parseStoredAttempt = (raw: string | undefined): StoredAttempt | null => {
  if (!raw) return null;
  const value: unknown = JSON.parse(raw);
  const parsed = storedAttemptSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
};

const challengeFor = async (id: string): Promise<Challenge | undefined> => {
  const official = getChallengeById(id);
  if (official) return official;
  const stored = await redis.hGet('paint-it:challenges', id);
  if (!stored) return undefined;
  const parsed: unknown = JSON.parse(stored);
  const validated = challengeSchema.safeParse(parsed);
  return validated.success ? validated.data : undefined;
};

api.get('/init', async (c) => {
  try {
    const identity = await currentIdentity();
    const challenge = getDailyChallenge();
    const sampleRaw = await redis.get(`paint-it:sample:${challenge.id}`);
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
  const stored = parseStoredAttempt(await redis.get(key));
  if (!stored) return c.json(error('ATTEMPT_EXPIRED', 'This attempt expired. Start again.'), 410);
  const identity = await currentIdentity();
  if (stored.userId !== identity.userId) return c.json(error('FORBIDDEN', 'This attempt belongs to another user.'), 403);
  if (stored.peeksUsed >= 2) return c.json(error('NO_PEEKS', 'No peeks remain.'), 409);
  const updated = { ...stored, peeksUsed: stored.peeksUsed + 1 };
  await redis.set(key, JSON.stringify(updated));
  await redis.expire(key, 60 * 60 * 2);
  return c.json({ status: 'ok', peeksUsed: updated.peeksUsed, remaining: 2 - updated.peeksUsed });
});

api.post('/attempt/submit', async (c) => {
  const parsed = submissionSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json(error('INVALID_SUBMISSION', 'The submitted memory was incomplete or invalid.'), 400);
  const duplicate = await redis.hGet('paint-it:idempotency', parsed.data.idempotencyKey);
  if (duplicate) return c.json(JSON.parse(duplicate));
  const attemptKey = `paint-it:attempt:${parsed.data.attemptId}`;
  const attempt = parseStoredAttempt(await redis.get(attemptKey));
  if (!attempt) return c.json(error('ATTEMPT_EXPIRED', 'This attempt expired. Start again.'), 410);
  const identity = await currentIdentity();
  if (attempt.userId !== identity.userId) return c.json(error('FORBIDDEN', 'This attempt belongs to another user.'), 403);
  const challenge = await challengeFor(attempt.challengeId);
  if (!challenge || challenge.version !== attempt.challengeVersion) return c.json(error('VERSION_MISMATCH', 'This challenge version is no longer playable.'), 409);
  if (parsed.data.assignments.length !== challenge.regions.length || parsed.data.assignments.some((value) => value >= challenge.palette.length)) {
    return c.json(error('INVALID_ASSIGNMENTS', 'Every region needs one valid palette color.'), 400);
  }
  const elapsedMs = Math.max(1000, Date.now() - attempt.startedAt - challenge.previewDurationMs - 760);
  const score = calculateScore(challenge, parsed.data.assignments, elapsedMs, attempt.peeksUsed);
  const mistakes = challenge.targetAssignments.flatMap((target, region) => parsed.data.assignments[region] === target ? [] : [region]);
  const firstKey = `paint-it:first:${challenge.id}:v${challenge.version}`;
  let isFirstAttempt = false;
  if (attempt.attemptType === 'ranked') {
    isFirstAttempt = (await redis.hSetNX(firstKey, identity.userId, attempt.id)) === 1;
    if (isFirstAttempt) {
      const voteKey = `paint-it:votes:${challenge.id}:v${challenge.version}`;
      await Promise.all(parsed.data.assignments.map((color, region) => redis.hIncrBy(voteKey, `${region}:${color}`, 1)));
      await redis.incrBy(`paint-it:sample:${challenge.id}`, 1);
      if (score.accuracy >= 1 - Number.EPSILON) await redis.incrBy(`paint-it:perfect:${challenge.id}`, 1);
      await redis.zAdd(`paint-it:leaderboard:${challenge.id}`, { member: identity.userId, score: score.finalScore });
    }
  }
  const sampleSize = Number(await redis.get(`paint-it:sample:${challenge.id}`) ?? 0);
  const result: AttemptResult = {
    attemptId: attempt.id,
    isFirstAttempt,
    score,
    assignments: parsed.data.assignments,
    mistakes,
    sampleSize,
    sameMistakeRate: null,
    rank: null,
  };
  await redis.hSet('paint-it:idempotency', { [parsed.data.idempotencyKey]: JSON.stringify(result) });
  await redis.del(attemptKey);
  return c.json(result);
});

api.get('/reveal/:id', async (c) => {
  const challenge = await challengeFor(c.req.param('id'));
  if (!challenge) return c.json(error('NOT_FOUND', 'Challenge not found.'), 404);
  const stored = await redis.get(`paint-it:reveal:${challenge.id}`);
  if (stored) return c.json({ status: 'ok', reveal: JSON.parse(stored) });
  const rawVotes = await redis.hGetAll(`paint-it:votes:${challenge.id}:v${challenge.version}`);
  const votes = createEmptyVotes(challenge.regions.length, challenge.palette.length);
  Object.entries(rawVotes ?? {}).forEach(([field, value]) => {
    const [regionText, colorText] = field.split(':');
    const region = Number(regionText);
    const color = Number(colorText);
    if (votes[region]?.[color] !== undefined) votes[region]![color] = Number(value);
  });
  const perfectCount = Number(await redis.get(`paint-it:perfect:${challenge.id}`) ?? 0);
  const reveal = finalizeCollectiveReveal(challenge, votes, perfectCount);
  if (Date.now() >= new Date(challenge.revealAt).getTime()) await redis.set(`paint-it:reveal:${challenge.id}`, JSON.stringify(reveal));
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
  const identity = await currentIdentity();
  const sourceType: Challenge['sourceType'] = 'community';
  const challenge = { ...challengeParsed.data, title: parsed.data.title, prompt: parsed.data.prompt, creatorUsername: identity.username, sourceType, integrityHash: calculatedHash };
  const created = await redis.hSetNX('paint-it:challenges', challenge.id, JSON.stringify(challenge));
  if (!created) return c.json(error('IMMUTABLE_EXISTS', 'This challenge version is already published and cannot be changed.'), 409);
  const post = await reddit.submitCustomPost({ title: `PAINT-IT: ${challenge.title}`, entry: 'default', postData: { challengeId: challenge.id } });
  return c.json({ status: 'ok', challengeId: challenge.id, postId: post.id });
});

api.post('/reveal/demo-vote/:id', async (c) => {
  const challenge = await challengeFor(c.req.param('id'));
  if (!challenge) return c.json(error('NOT_FOUND', 'Challenge not found.'), 404);
  const body: unknown = await c.req.json();
  const assignments = Array.isArray(body) ? body.filter((value): value is number => Number.isInteger(value)) : [];
  const votes = addFirstAttemptVote(createEmptyVotes(challenge.regions.length, challenge.palette.length), assignments);
  return c.json({ status: 'ok', reveal: finalizeCollectiveReveal(challenge, votes, 0) });
});
