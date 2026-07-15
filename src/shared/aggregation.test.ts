import { describe, expect, it } from 'vitest';
import { addFirstAttemptVote, createEmptyVotes, finalizeCollectiveReveal } from './aggregation';
import { getDailyChallenge } from './challenges';

describe('collective memory aggregation', () => {
  it('counts exactly one palette vote per region', () => {
    const challenge = getDailyChallenge();
    const votes = addFirstAttemptVote(
      createEmptyVotes(challenge.regions.length, challenge.palette.length),
      challenge.targetAssignments
    );
    expect(votes.every((row) => row.reduce((sum, count) => sum + count, 0) === 1)).toBe(true);
  });

  it('computes perfect collective recall from first attempts', () => {
    const challenge = getDailyChallenge();
    const votes = addFirstAttemptVote(
      createEmptyVotes(challenge.regions.length, challenge.palette.length),
      challenge.targetAssignments
    );
    const reveal = finalizeCollectiveReveal(challenge, votes, 1);
    expect(reveal.sampleSize).toBe(1);
    expect(reveal.collectiveAccuracy).toBeCloseTo(1, 12);
    expect(reveal.perfectRecallRate).toBe(1);
    expect(reveal.originalMatchRate.every((rate) => rate === 1)).toBe(true);
  });

  it('resolves ties deterministically without favoring the target', () => {
    const challenge = getDailyChallenge();
    const votes = createEmptyVotes(challenge.regions.length, challenge.palette.length);
    votes.forEach((row) => { row[0] = 1; row[1] = 1; });
    const first = finalizeCollectiveReveal(challenge, votes, 0);
    const second = finalizeCollectiveReveal(challenge, votes, 0);
    expect(first.assignments).toEqual(second.assignments);
    expect(first.tiedRegions).toHaveLength(challenge.regions.length);
  });
});
