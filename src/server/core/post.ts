import { reddit } from '@devvit/web/server';

export const createPost = async (challengeId = 'daily') =>
  reddit.submitCustomPost({
    title: challengeId === 'daily' ? 'PAINT-IT: Today\'s memory is ready' : `PAINT-IT: ${challengeId}`,
    entry: 'default',
    postData: { challengeId },
  });
