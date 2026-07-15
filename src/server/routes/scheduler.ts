import { Hono } from 'hono';
import type { TaskResponse } from '@devvit/web/server';
import { redis } from '@devvit/web/server';
import { createEmptyVotes, finalizeCollectiveReveal } from '../../shared/aggregation';
import { getChallengeById } from '../../shared/challenges';
import { challengeSchema } from '../../shared/schemas';
import type { Challenge } from '../../shared/types';

export const scheduler = new Hono();

const finalize = async (challenge: Challenge): Promise<void> => {
  const revealKey = `paint-it:reveal:${challenge.id}:v${challenge.version}`;
  if (await redis.exists(revealKey)) return;
  const rawVotes = await redis.hGetAll(`paint-it:votes:${challenge.id}:v${challenge.version}`);
  const votes = createEmptyVotes(challenge.regions.length, challenge.palette.length);
  Object.entries(rawVotes ?? {}).forEach(([field, value]) => {
    const [regionText, colorText] = field.split(':');
    const region = Number(regionText);
    const color = Number(colorText);
    if (votes[region]?.[color] !== undefined) votes[region]![color] = Number(value);
  });
  const perfectCount = Number(await redis.get(`paint-it:perfect:${challenge.id}:v${challenge.version}`) ?? 0);
  await redis.set(revealKey, JSON.stringify(finalizeCollectiveReveal(challenge, votes, perfectCount)), { nx: true });
};

scheduler.post('/finalize-reveals', async (c) => {
  const queued = await redis.zRange('paint-it:reveal-queue', 0, Date.now(), { by: 'score', limit: { offset: 0, count: 50 } });
  for (const item of queued) {
    const raw = await redis.hGet('paint-it:challenges', item.member);
    let challenge = getChallengeById(item.member);
    if (raw) {
      const value: unknown = JSON.parse(raw);
      const parsed = challengeSchema.safeParse(value);
      if (parsed.success) challenge = parsed.data;
    }
    if (challenge) await finalize(challenge);
    await redis.zRem('paint-it:reveal-queue', [item.member]);
  }
  return c.json<TaskResponse>({ status: 'ok' });
});
