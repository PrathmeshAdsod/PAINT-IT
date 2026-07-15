import type { Challenge, Difficulty, Point, Region } from './types';

export const PALETTE = [
  { id: 0, name: 'Coral', hex: '#e85f46', symbol: 'circle' },
  { id: 1, name: 'Marigold', hex: '#f4b72c', symbol: 'sun' },
  { id: 2, name: 'Lagoon', hex: '#2fa6bc', symbol: 'wave' },
  { id: 3, name: 'Leaf', hex: '#79a83b', symbol: 'leaf' },
  { id: 4, name: 'Violet', hex: '#7950aa', symbol: 'diamond' },
  { id: 5, name: 'Tangerine', hex: '#df7b2c', symbol: 'triangle' },
] as const;

const polygonArea = (polygon: readonly Point[]): number =>
  Math.abs(
    polygon.reduce((sum, point, index) => {
      const next = polygon[(index + 1) % polygon.length] ?? point;
      return sum + point.x * next.y - next.x * point.y;
    }, 0) / 2
  );

const region = (id: number, name: string, centroid: Point, polygon: readonly Point[]): Region => ({
  id,
  name,
  centroid,
  polygon,
  area: polygonArea(polygon),
});

export const WHALE_REGIONS: readonly Region[] = [
  region(0, 'Sky cloud', { x: 252, y: 184 }, [
    { x: 117, y: 177 }, { x: 160, y: 120 }, { x: 248, y: 83 }, { x: 349, y: 128 }, { x: 395, y: 202 }, { x: 337, y: 237 }, { x: 191, y: 238 },
  ]),
  region(1, 'Morning sun', { x: 800, y: 171 }, [
    { x: 736, y: 121 }, { x: 786, y: 92 }, { x: 842, y: 114 }, { x: 869, y: 171 }, { x: 843, y: 225 }, { x: 787, y: 241 }, { x: 739, y: 211 },
  ]),
  region(2, 'Tall tree', { x: 530, y: 256 }, [
    { x: 451, y: 220 }, { x: 476, y: 158 }, { x: 536, y: 145 }, { x: 592, y: 188 }, { x: 596, y: 265 }, { x: 555, y: 310 }, { x: 487, y: 298 },
  ]),
  region(3, 'Little tree', { x: 656, y: 316 }, [
    { x: 611, y: 286 }, { x: 641, y: 255 }, { x: 685, y: 268 }, { x: 708, y: 315 }, { x: 687, y: 360 }, { x: 635, y: 363 },
  ]),
  region(4, 'Red cottage roof', { x: 405, y: 346 }, [
    { x: 301, y: 391 }, { x: 365, y: 292 }, { x: 423, y: 277 }, { x: 496, y: 374 }, { x: 489, y: 398 }, { x: 326, y: 405 },
  ]),
  region(5, 'Golden cottage', { x: 413, y: 455 }, [
    { x: 327, y: 406 }, { x: 489, y: 399 }, { x: 489, y: 492 }, { x: 390, y: 518 }, { x: 325, y: 486 },
  ]),
  region(6, 'Golden roof', { x: 575, y: 386 }, [
    { x: 505, y: 403 }, { x: 564, y: 327 }, { x: 634, y: 397 }, { x: 626, y: 417 }, { x: 523, y: 419 },
  ]),
  region(7, 'Coral cottage', { x: 568, y: 464 }, [
    { x: 523, y: 420 }, { x: 625, y: 418 }, { x: 624, y: 494 }, { x: 548, y: 511 }, { x: 521, y: 490 },
  ]),
  region(8, 'Village hill', { x: 488, y: 526 }, [
    { x: 265, y: 542 }, { x: 313, y: 496 }, { x: 393, y: 516 }, { x: 495, y: 494 }, { x: 609, y: 494 }, { x: 679, y: 447 }, { x: 713, y: 496 }, { x: 628, y: 568 }, { x: 411, y: 568 },
  ]),
  region(9, 'Whale body', { x: 585, y: 636 }, [
    { x: 72, y: 373 }, { x: 151, y: 417 }, { x: 224, y: 507 }, { x: 304, y: 554 }, { x: 448, y: 563 }, { x: 630, y: 559 }, { x: 721, y: 474 }, { x: 842, y: 370 }, { x: 949, y: 386 }, { x: 963, y: 502 }, { x: 894, y: 578 }, { x: 760, y: 592 }, { x: 691, y: 699 }, { x: 569, y: 763 }, { x: 405, y: 748 }, { x: 263, y: 678 }, { x: 152, y: 588 }, { x: 91, y: 511 },
  ]),
  region(10, 'Whale fin', { x: 504, y: 734 }, [
    { x: 460, y: 666 }, { x: 561, y: 650 }, { x: 620, y: 704 }, { x: 567, y: 817 }, { x: 472, y: 842 }, { x: 395, y: 819 },
  ]),
  region(11, 'Ocean waves', { x: 506, y: 887 }, [
    { x: 84, y: 760 }, { x: 145, y: 722 }, { x: 224, y: 771 }, { x: 302, y: 755 }, { x: 377, y: 816 }, { x: 465, y: 835 }, { x: 535, y: 826 }, { x: 615, y: 876 }, { x: 700, y: 835 }, { x: 782, y: 858 }, { x: 861, y: 784 }, { x: 941, y: 751 }, { x: 971, y: 848 }, { x: 915, y: 932 }, { x: 756, y: 966 }, { x: 582, y: 951 }, { x: 421, y: 970 }, { x: 241, y: 951 }, { x: 109, y: 904 },
  ]),
] as const;

const variants: readonly Readonly<{
  id: string;
  title: string;
  prompt: string;
  difficulty: Difficulty;
  previewDurationMs: number;
  assignments: readonly number[];
}>[] = [
  { id: 'day-01-whale-village', title: 'Whale of a Village', prompt: 'A tiny town with a very big ride.', difficulty: 'easy', previewDurationMs: 6000, assignments: [2, 1, 3, 3, 0, 1, 1, 0, 3, 4, 4, 2] },
  { id: 'day-02-sunset-voyage', title: 'Sunset Voyage', prompt: 'Same scene, a warmer memory.', difficulty: 'standard', previewDurationMs: 4000, assignments: [4, 5, 1, 3, 5, 0, 1, 5, 3, 2, 2, 4] },
  { id: 'day-03-lagoon-dream', title: 'Lagoon Dream', prompt: 'Cool colors hide in plain sight.', difficulty: 'standard', previewDurationMs: 4000, assignments: [4, 1, 2, 3, 0, 1, 2, 0, 3, 4, 2, 2] },
  { id: 'day-04-orchard-sky', title: 'Orchard Sky', prompt: 'Remember which greens belong where.', difficulty: 'hard', previewDurationMs: 3000, assignments: [2, 1, 3, 1, 0, 5, 1, 0, 3, 4, 4, 2] },
  { id: 'day-05-violet-tide', title: 'Violet Tide', prompt: 'The sea changed its mind overnight.', difficulty: 'hard', previewDurationMs: 3000, assignments: [2, 5, 3, 1, 0, 1, 5, 0, 2, 4, 4, 4] },
  { id: 'day-06-coral-morning', title: 'Coral Morning', prompt: 'A bright beginning above the waves.', difficulty: 'standard', previewDurationMs: 4000, assignments: [2, 1, 3, 3, 0, 5, 1, 0, 1, 4, 0, 2] },
  { id: 'day-07-six-color-sea', title: 'Six-Color Sea', prompt: 'Every paint droplet has a place.', difficulty: 'hard', previewDurationMs: 3000, assignments: [2, 1, 3, 5, 0, 1, 5, 0, 3, 4, 0, 2] },
] as const;

const revealAtFor = (offsetDays: number): string => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offsetDays + 1);
  date.setUTCHours(0, 0, 0, 0);
  return date.toISOString();
};

export const OFFICIAL_CHALLENGES: readonly Challenge[] = variants.map((variant, index) => ({
  id: variant.id,
  version: 1,
  title: variant.title,
  prompt: variant.prompt,
  sourceType: 'official',
  creatorUsername: 'paint-it-team',
  difficulty: variant.difficulty,
  previewDurationMs: variant.previewDurationMs,
  revealAt: revealAtFor(index),
  logicalWidth: 1024,
  logicalHeight: 1024,
  imageUrl: '/assets/whale-village-reference.png',
  palette: PALETTE,
  regions: WHALE_REGIONS,
  targetAssignments: variant.assignments,
  integrityHash: `${'0'.repeat(62)}${index.toString(16).padStart(2, '0')}`,
  formulaVersion: 'score-v1',
}));

export const getDailyChallenge = (date = new Date()): Challenge =>
  OFFICIAL_CHALLENGES[Math.floor(date.getTime() / 86_400_000) % OFFICIAL_CHALLENGES.length] ?? OFFICIAL_CHALLENGES[0]!;

export const getChallengeById = (id: string): Challenge | undefined =>
  OFFICIAL_CHALLENGES.find((challenge) => challenge.id === id);
