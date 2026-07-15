import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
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
