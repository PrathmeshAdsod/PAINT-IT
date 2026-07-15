import type { Challenge, Difficulty, Point, Region } from './types';
import { encodeOwnershipMap, metadataFromOwnership, rasterizePolygonOwnership } from './ownership';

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

const ellipse = (cx: number, cy: number, rx: number, ry: number, points = 32): Point[] =>
  Array.from({ length: points }, (_, index) => {
    const angle = (index / points) * Math.PI * 2;
    return { x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry };
  });

const RAW_WHALE_REGIONS: readonly Region[] = [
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

const WHALE_WIDTH = 1024;
const WHALE_HEIGHT = 1024;
const whaleOwnership = rasterizePolygonOwnership(WHALE_WIDTH, WHALE_HEIGHT, RAW_WHALE_REGIONS);
export const WHALE_REGIONS: readonly Region[] = metadataFromOwnership(whaleOwnership, WHALE_WIDTH, RAW_WHALE_REGIONS);
export const WHALE_REGION_RUNS: readonly (readonly number[])[] = encodeOwnershipMap(whaleOwnership, WHALE_REGIONS.length);

const HOUSE_REGIONS: readonly Region[] = [
  region(0, 'Sun', { x: 420, y: 82 }, ellipse(420, 82, 45, 45)),
  region(1, 'Roof', { x: 220, y: 215 }, [{ x: 70, y: 270 }, { x: 220, y: 115 }, { x: 370, y: 270 }]),
  region(2, 'House', { x: 220, y: 345 }, [{ x: 105, y: 270 }, { x: 340, y: 270 }, { x: 340, y: 445 }, { x: 105, y: 445 }]),
  region(3, 'Door', { x: 260, y: 390 }, [{ x: 225, y: 345 }, { x: 295, y: 345 }, { x: 295, y: 445 }, { x: 225, y: 445 }]),
  region(4, 'Tree', { x: 420, y: 315 }, ellipse(420, 315, 60, 70)),
  region(5, 'Ground', { x: 256, y: 475 }, [{ x: 20, y: 445 }, { x: 492, y: 445 }, { x: 492, y: 505 }, { x: 20, y: 505 }]),
];

const FISH_REGIONS: readonly Region[] = [
  region(0, 'Fish body', { x: 250, y: 285 }, ellipse(250, 285, 145, 90)),
  region(1, 'Tail', { x: 405, y: 285 }, [{ x: 365, y: 285 }, { x: 470, y: 195 }, { x: 470, y: 375 }]),
  region(2, 'Fin', { x: 245, y: 300 }, [{ x: 205, y: 300 }, { x: 285, y: 250 }, { x: 285, y: 350 }]),
  region(3, 'Large bubble', { x: 115, y: 100 }, ellipse(115, 100, 42, 42)),
  region(4, 'Small bubble', { x: 205, y: 70 }, ellipse(205, 70, 28, 28)),
  region(5, 'Water', { x: 256, y: 455 }, [{ x: 20, y: 410 }, { x: 492, y: 410 }, { x: 492, y: 500 }, { x: 20, y: 500 }]),
];

const FLOWER_REGIONS: readonly Region[] = [
  region(0, 'Flower centre', { x: 255, y: 195 }, ellipse(255, 195, 48, 48)),
  region(1, 'Top petal', { x: 255, y: 100 }, ellipse(255, 100, 45, 62)),
  region(2, 'Right petal', { x: 345, y: 170 }, ellipse(345, 170, 60, 43)),
  region(3, 'Lower right petal', { x: 315, y: 260 }, ellipse(315, 260, 46, 58)),
  region(4, 'Lower left petal', { x: 195, y: 260 }, ellipse(195, 260, 46, 58)),
  region(5, 'Left petal', { x: 165, y: 170 }, ellipse(165, 170, 60, 43)),
  region(6, 'Flower pot', { x: 255, y: 410 }, [{ x: 165, y: 350 }, { x: 345, y: 350 }, { x: 315, y: 485 }, { x: 195, y: 485 }]),
  region(7, 'Leaf', { x: 385, y: 325 }, ellipse(385, 325, 65, 32)),
];

const ROCKET_REGIONS: readonly Region[] = [
  region(0, 'Rocket body', { x: 255, y: 235 }, [{ x: 255, y: 45 }, { x: 335, y: 170 }, { x: 325, y: 355 }, { x: 185, y: 355 }, { x: 175, y: 170 }]),
  region(1, 'Window', { x: 255, y: 185 }, ellipse(255, 185, 45, 45)),
  region(2, 'Left fin', { x: 165, y: 335 }, [{ x: 190, y: 265 }, { x: 180, y: 405 }, { x: 95, y: 405 }]),
  region(3, 'Right fin', { x: 345, y: 335 }, [{ x: 320, y: 265 }, { x: 330, y: 405 }, { x: 415, y: 405 }]),
  region(4, 'Flame', { x: 255, y: 430 }, [{ x: 205, y: 355 }, { x: 305, y: 355 }, { x: 255, y: 495 }]),
  region(5, 'Planet', { x: 85, y: 100 }, ellipse(85, 100, 48, 48)),
  region(6, 'Star', { x: 425, y: 105 }, ellipse(425, 105, 30, 30)),
];

const MOUNTAIN_REGIONS: readonly Region[] = [
  region(0, 'Left mountain', { x: 150, y: 330 }, [{ x: 20, y: 440 }, { x: 150, y: 180 }, { x: 285, y: 440 }]),
  region(1, 'Right mountain', { x: 345, y: 335 }, [{ x: 205, y: 440 }, { x: 345, y: 165 }, { x: 492, y: 440 }]),
  region(2, 'Sun', { x: 75, y: 80 }, ellipse(75, 80, 45, 45)),
  region(3, 'Balloon', { x: 395, y: 105 }, ellipse(395, 105, 50, 65)),
  region(4, 'Basket', { x: 395, y: 190 }, [{ x: 370, y: 170 }, { x: 420, y: 170 }, { x: 415, y: 220 }, { x: 375, y: 220 }]),
  region(5, 'Cloud', { x: 220, y: 95 }, ellipse(220, 95, 80, 38)),
];

const CREATURE_REGIONS: readonly Region[] = [
  region(0, 'Creature body', { x: 260, y: 315 }, ellipse(260, 315, 150, 110)),
  region(1, 'Creature head', { x: 260, y: 155 }, ellipse(260, 155, 92, 82)),
  region(2, 'Left ear', { x: 190, y: 75 }, [{ x: 155, y: 135 }, { x: 175, y: 25 }, { x: 230, y: 105 }]),
  region(3, 'Right ear', { x: 330, y: 75 }, [{ x: 290, y: 105 }, { x: 345, y: 25 }, { x: 365, y: 135 }]),
  region(4, 'First spot', { x: 220, y: 300 }, ellipse(220, 300, 38, 32)),
  region(5, 'Second spot', { x: 315, y: 350 }, ellipse(315, 350, 42, 35)),
  region(6, 'Tail', { x: 425, y: 320 }, [{ x: 385, y: 290 }, { x: 485, y: 235 }, { x: 465, y: 365 }]),
];

const variants: readonly Readonly<{
  id: string;
  title: string;
  prompt: string;
  difficulty: Difficulty;
  previewDurationMs: number;
  assignments: readonly number[];
  imageUrl: string;
  integrityHash: string;
  width: number;
  regions: readonly Region[];
  regionRuns?: readonly (readonly number[])[];
}>[] = [
  { id: 'day-01-house-sun', title: 'House and Sun', prompt: 'A small home under a bright sky.', difficulty: 'easy', previewDurationMs: 6000, assignments: [1, 0, 2, 5, 3, 3], imageUrl: '/assets/official/house.svg', integrityHash: 'c91d089295487ea43cea4a25da1968a2cf3c264e759ba95415c04671dfee8920', width: 512, regions: HOUSE_REGIONS },
  { id: 'day-02-fish-bubbles', title: 'Fish and Bubbles', prompt: 'Which colors stayed beneath the water?', difficulty: 'easy', previewDurationMs: 6000, assignments: [2, 5, 1, 4, 0, 2], imageUrl: '/assets/official/fish.svg', integrityHash: '8883297e7505c24a8bc8e86552e112a3fa30667a9ba6c0043b12cbfb1508d3db', width: 512, regions: FISH_REGIONS },
  { id: 'day-03-flower-pot', title: 'Flower Pot', prompt: 'Petals are easy—until the colors vanish.', difficulty: 'standard', previewDurationMs: 4000, assignments: [1, 0, 4, 5, 2, 3, 5, 3], imageUrl: '/assets/official/flower.svg', integrityHash: 'feacf0fad63db8c99de21b54df234d52533ca784cc6a3fdcd3419d1dad9e57d4', width: 512, regions: FLOWER_REGIONS },
  { id: 'day-04-rocket', title: 'Rocket Recall', prompt: 'Launch the right colors back into place.', difficulty: 'standard', previewDurationMs: 4000, assignments: [2, 1, 0, 0, 5, 4, 1], imageUrl: '/assets/official/rocket.svg', integrityHash: 'a07c24300c3c15cfdd51d42e00dbd2a1fc658155a30eacd56a8949fa9b5885cd', width: 512, regions: ROCKET_REGIONS },
  { id: 'day-05-mountain-balloon', title: 'Mountain Balloon', prompt: 'High peaks hide a drifting palette.', difficulty: 'hard', previewDurationMs: 3000, assignments: [2, 4, 1, 0, 5, 3], imageUrl: '/assets/official/mountain.svg', integrityHash: 'f21cf470157a205556718679c08e92c599dedd3c436d337a2b2de59e6875a049', width: 512, regions: MOUNTAIN_REGIONS },
  { id: 'day-06-whale-village', title: 'Whale of a Village', prompt: 'A tiny town with a very big ride.', difficulty: 'hard', previewDurationMs: 3000, assignments: [2, 1, 3, 5, 0, 1, 5, 0, 3, 4, 0, 2], imageUrl: '/assets/official/whale.svg', integrityHash: '1819ccb7354ac4b5077626bc655af8282490e32cf8cb162f8a4603a41a44fefa', width: WHALE_WIDTH, regions: WHALE_REGIONS, regionRuns: WHALE_REGION_RUNS },
  { id: 'day-07-imaginary-creature', title: 'The Memory Moth', prompt: 'An odd little creature with colorful spots.', difficulty: 'hard', previewDurationMs: 3000, assignments: [4, 2, 1, 0, 5, 3, 2], imageUrl: '/assets/official/creature.svg', integrityHash: '4353748b9dbb8703a70e643c23e0f690d86ac11ec5e175d46fc9f19a92e093a1', width: 512, regions: CREATURE_REGIONS },
] as const;

const nextRevealAt = (date: Date): string => {
  const reveal = new Date(date.getTime());
  reveal.setUTCDate(reveal.getUTCDate() + 1);
  reveal.setUTCHours(0, 0, 0, 0);
  return reveal.toISOString();
};

export const OFFICIAL_CHALLENGES: readonly Challenge[] = variants.map((variant) => {
  const ownership = variant.regionRuns ? null : rasterizePolygonOwnership(variant.width, variant.width, variant.regions);
  const regions = ownership ? metadataFromOwnership(ownership, variant.width, variant.regions) : variant.regions;
  const regionRuns = variant.regionRuns ?? (ownership ? encodeOwnershipMap(ownership, regions.length) : []);
  return {
    id: variant.id,
    version: 1,
    title: variant.title,
    prompt: variant.prompt,
    sourceType: 'official',
    creatorUsername: 'paint-it-team',
    difficulty: variant.difficulty,
    previewDurationMs: variant.previewDurationMs,
    revealAt: nextRevealAt(new Date()),
    logicalWidth: variant.width,
    logicalHeight: variant.width,
    imageUrl: variant.imageUrl,
    palette: PALETTE,
    regions,
    regionRuns,
    targetAssignments: variant.assignments,
    integrityHash: variant.integrityHash,
    formulaVersion: 'score-v1',
  };
});

const utcDateKey = (date: Date): string => date.toISOString().slice(0, 10);

export const getDailyChallenge = (date = new Date()): Challenge => {
  const template = OFFICIAL_CHALLENGES[Math.floor(date.getTime() / 86_400_000) % OFFICIAL_CHALLENGES.length] ?? OFFICIAL_CHALLENGES[0]!;
  return { ...template, id: `${template.id}-${utcDateKey(date)}`, revealAt: nextRevealAt(date) };
};

export const getChallengeById = (id: string): Challenge | undefined => {
  const exact = OFFICIAL_CHALLENGES.find((challenge) => challenge.id === id);
  if (exact) return exact;
  const dateText = id.slice(-10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) return undefined;
  const templateId = id.slice(0, -11);
  const template = OFFICIAL_CHALLENGES.find((challenge) => challenge.id === templateId);
  const date = new Date(`${dateText}T00:00:00.000Z`);
  return template && Number.isFinite(date.getTime()) ? { ...template, id, revealAt: nextRevealAt(date) } : undefined;
};
