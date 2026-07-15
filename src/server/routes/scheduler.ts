import { Hono } from 'hono';
import type { TaskResponse } from '@devvit/web/server';
import { redis } from '@devvit/web/server';
import { createEmptyVotes, finalizeCollectiveReveal } from '../../shared/aggregation';
import { OFFICIAL_CHALLENGES } from '../../shared/challenges';

export const scheduler = new Hono();

scheduler.post('/finalize-reveals', async (c) => {
  const due = OFFICIAL_CHALLENGES.filter((challenge) => new Date(challenge.revealAt).getTime() <= Date.now());
  for (const challenge of due.slice(0, 7)) {
    const revealKey = `paint-it:reveal:${challenge.id}`;
    if (await redis.exists(revealKey)) continue;
    const rawVotes = await redis.hGetAll(`paint-it:votes:${challenge.id}:v${challenge.version}`);
    const votes = createEmptyVotes(challenge.regions.length, challenge.palette.length);
    Object.entries(rawVotes ?? {}).forEach(([field, value]) => {
      const [regionText, colorText] = field.split(':');
      const region = Number(regionText);
      const color = Number(colorText);
      if (votes[region]?.[color] !== undefined) votes[region]![color] = Number(value);
    });
    const perfectCount = Number(await redis.get(`paint-it:perfect:${challenge.id}`) ?? 0);
    await redis.set(revealKey, JSON.stringify(finalizeCollectiveReveal(challenge, votes, perfectCount)));
  }
  return c.json<TaskResponse>({ status: 'ok' });
});
