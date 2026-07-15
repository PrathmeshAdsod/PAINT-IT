import { describe, expect, it } from 'vitest';
import { applyRegionPaint, completionStatus } from './mechanics';

describe('region acquisition and completion', () => {
  it('counts each owned region once even when repainted', () => {
    const blank = [-1, -1, -1];
    const first = applyRegionPaint(blank, 1, 2, 3, 6);
    expect(completionStatus(first, 3)).toEqual({ painted: 1, remaining: 2, complete: false });
    const repainted = applyRegionPaint(first, 1, 4, 3, 6);
    expect(completionStatus(repainted, 3)).toEqual({ painted: 1, remaining: 2, complete: false });
    expect(repainted).toEqual([-1, 4, -1]);
  });

  it('becomes complete only when every region owns a valid assignment', () => {
    expect(completionStatus([0, 1, 2], 3)).toEqual({ painted: 3, remaining: 0, complete: true });
    expect(completionStatus([0, -1, 2], 3).complete).toBe(false);
  });

  it('rejects invalid region and palette indexes', () => {
    expect(() => applyRegionPaint([-1], 1, 0, 1, 6)).toThrow(/Region/);
    expect(() => applyRegionPaint([-1], 0, 6, 1, 6)).toThrow(/color/);
  });
});
