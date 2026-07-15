import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context, redis } from '@devvit/web/server';
import { getDailyChallenge } from '../../shared/challenges';
import { createPost } from '../core/post';

export const menu = new Hono();

const createAndNavigate = async (challengeId: string): Promise<UiResponse> => {
  const post = await createPost(challengeId);
  return { navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}` };
};

menu.post('/post-create', async (c) => {
  try {
    return c.json<UiResponse>(await createAndNavigate(getDailyChallenge().id), 200);
  } catch (cause) {
    console.error('PAINT-IT post creation failed', cause);
    return c.json<UiResponse>({ showToast: 'PAINT-IT could not create the post. Please retry.' }, 500);
  }
});

menu.post('/publish-daily', async (c) => {
  try {
    return c.json<UiResponse>(await createAndNavigate(getDailyChallenge(new Date(Date.now() + 86_400_000)).id), 200);
  } catch (cause) {
    console.error('PAINT-IT daily publication failed', cause);
    return c.json<UiResponse>({ showToast: 'The next daily memory could not be published.' }, 500);
  }
});

menu.post('/hide-challenge', async (c) => {
  const challengeId = context.postData && typeof context.postData.challengeId === 'string'
    ? context.postData.challengeId
    : null;
  if (!challengeId) return c.json<UiResponse>({ showToast: 'This post has no PAINT-IT challenge ID.' }, 400);
  await redis.hSet('paint-it:hidden-challenges', { [challengeId]: JSON.stringify({ hiddenAt: Date.now(), postId: context.postId ?? null }) });
  return c.json<UiResponse>({ showToast: 'Challenge hidden from play and discovery.' }, 200);
});
