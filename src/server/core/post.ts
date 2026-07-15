import { reddit, redis } from '@devvit/web/server';
import { getChallengeById, getDailyChallenge } from '../../shared/challenges';

export const createPost = async (challengeId = getDailyChallenge().id) => {
  const post = await reddit.submitCustomPost({
    title: `PAINT-IT: ${challengeId}`,
    entry: 'default',
    postData: { challengeId },
  });
  const challenge = getChallengeById(challengeId);
  if (challenge) await redis.zAdd('paint-it:reveal-queue', { member: challenge.id, score: new Date(challenge.revealAt).getTime() });
  return post;
};
