import { describe, expect, it } from 'vitest';
import { OFFICIAL_CHALLENGES } from './challenges';
import { challengeSchema, submissionSchema } from './schemas';

describe('runtime schemas', () => {
  it('validates every curated challenge fixture', () => {
    expect(OFFICIAL_CHALLENGES).toHaveLength(7);
    expect(OFFICIAL_CHALLENGES.every((challenge) => challengeSchema.safeParse(challenge).success)).toBe(true);
  });

  it('rejects incomplete and unknown assignments', () => {
    const challenge = OFFICIAL_CHALLENGES[0]!;
    const parsed = submissionSchema.safeParse({
      attemptId: 'attempt-12345',
      idempotencyKey: 'idempotency-12345',
      challengeId: challenge.id,
      challengeVersion: challenge.version,
      attemptType: 'ranked',
      assignments: [],
      elapsedMs: 500,
      peeksUsed: 3,
    });
    expect(parsed.success).toBe(false);
  });
});
