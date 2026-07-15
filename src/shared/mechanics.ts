export type CompletionStatus = Readonly<{ painted: number; remaining: number; complete: boolean }>;

export const completionStatus = (assignments: readonly number[], regionCount: number): CompletionStatus => {
  if (assignments.length !== regionCount || regionCount <= 0) throw new Error('Assignment count must match the challenge regions.');
  const painted = assignments.reduce((total, color) => total + (Number.isInteger(color) && color >= 0 ? 1 : 0), 0);
  return { painted, remaining: regionCount - painted, complete: painted === regionCount };
};

export const applyRegionPaint = (
  assignments: readonly number[],
  region: number,
  color: number,
  regionCount: number,
  paletteSize: number
): number[] => {
  if (assignments.length !== regionCount) throw new Error('Assignment count must match the challenge regions.');
  if (!Number.isInteger(region) || region < 0 || region >= regionCount) throw new Error('Region is out of range.');
  if (!Number.isInteger(color) || color < 0 || color >= paletteSize) throw new Error('Paint color is out of range.');
  return assignments.map((current, index) => index === region ? color : current);
};
