import type { Point } from './types';

export type DetectedRegion = Readonly<{
  id: number;
  area: number;
  centroid: Point;
  bounds: Readonly<{ minX: number; minY: number; maxX: number; maxY: number }>;
  pixels: readonly number[];
}>;

export type DetectionResult = Readonly<{
  regions: readonly DetectedRegion[];
  tinyRegions: readonly DetectedRegion[];
  outsideArea: number;
  valid: boolean;
  reason: string | null;
}>;

export const pointInPolygon = (point: Point, polygon: readonly Point[]): boolean => {
  let inside = false;
  for (let current = 0, previous = polygon.length - 1; current < polygon.length; previous = current, current += 1) {
    const a = polygon[current];
    const b = polygon[previous];
    if (!a || !b) continue;
    const intersects = a.y > point.y !== b.y > point.y
      && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y || Number.EPSILON) + a.x;
    if (intersects) inside = !inside;
  }
  return inside;
};

const distanceToSegment = (point: Point, start: Point, end: Point): number => {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (dx === 0 && dy === 0) return Math.hypot(point.x - start.x, point.y - start.y);
  const t = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
};

export const distanceToPolygon = (point: Point, polygon: readonly Point[]): number =>
  polygon.reduce((minimum, start, index) => {
    const end = polygon[(index + 1) % polygon.length] ?? start;
    return Math.min(minimum, distanceToSegment(point, start, end));
  }, Number.POSITIVE_INFINITY);

export const simplifyPath = (points: readonly Point[], tolerance = 1.5): Point[] => {
  if (points.length <= 2) return [...points];
  const squareTolerance = tolerance * tolerance;
  const result: Point[] = [points[0]!];
  let previous = points[0]!;
  for (const point of points.slice(1, -1)) {
    const dx = point.x - previous.x;
    const dy = point.y - previous.y;
    if (dx * dx + dy * dy >= squareTolerance) {
      result.push(point);
      previous = point;
    }
  }
  result.push(points[points.length - 1]!);
  return result;
};

export const snapPathEndpoints = (points: readonly Point[], threshold = 10): Point[] => {
  if (points.length < 3) return [...points];
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const distance = Math.hypot(first.x - last.x, first.y - last.y);
  return distance <= threshold ? [...points.slice(0, -1), first] : [...points];
};

export const traceRegionContour = (region: DetectedRegion, width: number): Point[] => {
  const pixels = new Set(region.pixels);
  const edges: { start: Point; end: Point }[] = [];
  for (const index of region.pixels) {
    const x = index % width;
    const y = Math.floor(index / width);
    if (!pixels.has(index - width)) edges.push({ start: { x, y }, end: { x: x + 1, y } });
    if (!pixels.has(index + 1) || x + 1 === width) edges.push({ start: { x: x + 1, y }, end: { x: x + 1, y: y + 1 } });
    if (!pixels.has(index + width)) edges.push({ start: { x: x + 1, y: y + 1 }, end: { x, y: y + 1 } });
    if (!pixels.has(index - 1) || x === 0) edges.push({ start: { x, y: y + 1 }, end: { x, y } });
  }
  const key = (point: Point) => `${point.x}:${point.y}`;
  const byStart = new Map<string, { start: Point; end: Point }[]>();
  edges.forEach((edge) => byStart.set(key(edge.start), [...(byStart.get(key(edge.start)) ?? []), edge]));
  const first = edges.sort((a, b) => a.start.y - b.start.y || a.start.x - b.start.x)[0];
  if (!first) return [];
  const contour: Point[] = [first.start];
  let current = first;
  const used = new Set<string>();
  for (let guard = 0; guard < edges.length + 1; guard += 1) {
    used.add(`${key(current.start)}>${key(current.end)}`);
    contour.push(current.end);
    if (key(current.end) === key(first.start)) break;
    const next = (byStart.get(key(current.end)) ?? []).find((edge) => !used.has(`${key(edge.start)}>${key(edge.end)}`));
    if (!next) break;
    current = next;
  }
  const simplified = simplifyPath(contour, 2.5);
  if (simplified.length <= 128) return simplified;
  const step = Math.ceil(simplified.length / 128);
  return simplified.filter((_, index) => index % step === 0).slice(0, 128);
};

export const detectEnclosedRegions = (
  width: number,
  height: number,
  outline: readonly boolean[],
  minimumAreaRatio = 0.006,
  minimumRegions = 5,
  maximumRegions = 16
): DetectionResult => {
  if (width <= 0 || height <= 0 || outline.length !== width * height) {
    throw new Error('Outline dimensions are invalid');
  }
  const visited = new Uint8Array(width * height);
  const outside = new Uint8Array(width * height);
  const neighbors = (index: number): number[] => {
    const x = index % width;
    const y = Math.floor(index / width);
    const values: number[] = [];
    if (x > 0) values.push(index - 1);
    if (x + 1 < width) values.push(index + 1);
    if (y > 0) values.push(index - width);
    if (y + 1 < height) values.push(index + width);
    return values;
  };
  const edgeQueue: number[] = [];
  for (let x = 0; x < width; x += 1) edgeQueue.push(x, (height - 1) * width + x);
  for (let y = 1; y + 1 < height; y += 1) edgeQueue.push(y * width, y * width + width - 1);
  let outsideArea = 0;
  for (let cursor = 0; cursor < edgeQueue.length; cursor += 1) {
    const index = edgeQueue[cursor]!;
    if (visited[index] || outline[index]) continue;
    visited[index] = 1;
    outside[index] = 1;
    outsideArea += 1;
    edgeQueue.push(...neighbors(index).filter((next) => !visited[next] && !outline[next]));
  }
  const components: DetectedRegion[] = [];
  for (let start = 0; start < width * height; start += 1) {
    if (visited[start] || outline[start]) continue;
    const queue = [start];
    const pixels: number[] = [];
    let sumX = 0;
    let sumY = 0;
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    visited[start] = 1;
    for (let cursor = 0; cursor < queue.length; cursor += 1) {
      const index = queue[cursor]!;
      pixels.push(index);
      const x = index % width;
      const y = Math.floor(index / width);
      sumX += x;
      sumY += y;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      for (const next of neighbors(index)) {
        if (!visited[next] && !outline[next] && !outside[next]) {
          visited[next] = 1;
          queue.push(next);
        }
      }
    }
    const meanX = sumX / pixels.length;
    const meanY = sumY / pixels.length;
    const interiorPixel = pixels.reduce((best, candidate) => {
      const bestX = best % width;
      const bestY = Math.floor(best / width);
      const candidateX = candidate % width;
      const candidateY = Math.floor(candidate / width);
      const bestDistance = (bestX - meanX) ** 2 + (bestY - meanY) ** 2;
      const candidateDistance = (candidateX - meanX) ** 2 + (candidateY - meanY) ** 2;
      return candidateDistance < bestDistance ? candidate : best;
    }, pixels[0]!);
    components.push({
      id: components.length,
      area: pixels.length,
      centroid: { x: (interiorPixel % width) + 0.5, y: Math.floor(interiorPixel / width) + 0.5 },
      bounds: { minX, minY, maxX, maxY },
      pixels,
    });
  }
  const minimumArea = width * height * minimumAreaRatio;
  const tinyRegions = components.filter((component) => component.area < minimumArea);
  const regions = components
    .filter((component) => component.area >= minimumArea)
    .sort((a, b) => a.centroid.y - b.centroid.y || a.centroid.x - b.centroid.x)
    .map((component, id) => ({ ...component, id }));
  const reason = tinyRegions.length > 0
    ? `${tinyRegions.length} region${tinyRegions.length === 1 ? '' : 's'} too small to tap`
    : regions.length < minimumRegions
      ? `Close the gaps and create at least ${minimumRegions} regions`
      : regions.length > maximumRegions
        ? `Simplify the drawing to ${maximumRegions} regions or fewer`
        : null;
  return { regions, tinyRegions, outsideArea, valid: reason === null, reason };
};
