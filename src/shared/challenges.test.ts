import { describe, expect, it } from 'vitest';
import { getChallengeById, getDailyChallenge } from './challenges';

describe('daily challenge occurrences', () => {
  it('uses a unique date-scoped ID and the next UTC reset', () => {
    const date = new Date('2026-07-15T12:00:00.000Z');
    const challenge = getDailyChallenge(date);
    expect(challenge.id).toMatch(/-2026-07-15$/);
    expect(challenge.revealAt).toBe('2026-07-16T00:00:00.000Z');
    expect(getChallengeById(challenge.id)).toEqual(challenge);
  });

  it('does not merge repeated weekly rotations into one aggregate ID', () => {
    const first = getDailyChallenge(new Date('2026-07-15T00:00:00.000Z'));
    const nextWeek = getDailyChallenge(new Date('2026-07-22T00:00:00.000Z'));
    expect(first.title).toBe(nextWeek.title);
    expect(first.id).not.toBe(nextWeek.id);
  });
});
