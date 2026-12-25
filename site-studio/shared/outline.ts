// The rules for a drawn line and a closed outline (story 2.2; standing rule 6), one copy for the page
// (src/projectModel.js), which words each problem for the person drawing, and the project's store, which refuses the
// points. No import here, for the reason in itemLimits.ts. Nothing here changes a point.

export interface MapPoint {
  lat: number;
  lng: number;
}

/**
 * What is wrong with points: too few of them, two that follow each other less than a centimetre apart, edges that
 * cross or touch, or an outline that holds no area.
 */
export type OutlineProblem = "few" | "short" | "crossing" | "area";

type Local = { x: number; y: number };

const METRES_PER_DEGREE = 111320;
/** The shortest edge, in metres. */
const EDGE_MIN = 0.01;
/** Twice the smallest area, in square metres. */
const TWICE_AREA_MIN = 0.02;

/** The points in metres east and north of the first one, across the 180 degree line too. */
function localPoints(points: readonly MapPoint[]): Local[] {
  const first = points[0];
  if (!first) return [];
  const metresLng = METRES_PER_DEGREE * Math.cos((first.lat * Math.PI) / 180);
  return points.map((point) => {
    const longitudeDelta = ((point.lng - first.lng + 540) % 360) - 180;
    return { x: longitudeDelta * metresLng, y: (point.lat - first.lat) * METRES_PER_DEGREE };
  });
}

const tooClose = (a: Local, b: Local) => Math.hypot(b.x - a.x, b.y - a.y) < EDGE_MIN;

function segmentsMeet(a: Local, b: Local, c: Local, d: Local): boolean {
  const cross = (p: Local, q: Local, r: Local) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const side = (p: Local, q: Local, r: Local) => {
    const value = cross(p, q, r);
    const tolerance = 1e-10 * Math.max(1, Math.hypot(q.x - p.x, q.y - p.y) * Math.hypot(r.x - p.x, r.y - p.y));
    return Math.abs(value) <= tolerance ? 0 : Math.sign(value);
  };
  const onSegment = (p: Local, q: Local, r: Local) =>
    r.x >= Math.min(p.x, q.x) - 1e-7 && r.x <= Math.max(p.x, q.x) + 1e-7 && r.y >= Math.min(p.y, q.y) - 1e-7 && r.y <= Math.max(p.y, q.y) + 1e-7;
  const [abC, abD, cdA, cdB] = [side(a, b, c), side(a, b, d), side(c, d, a), side(c, d, b)];
  if (abC * abD < 0 && cdA * cdB < 0) return true;
  return (abC === 0 && onSegment(a, b, c)) || (abD === 0 && onSegment(a, b, d)) || (cdA === 0 && onSegment(c, d, a)) || (cdB === 0 && onSegment(c, d, b));
}

/** The points of an outline without a last one that only repeats the first: a ring may be given closed or open. */
export function openRing<P extends MapPoint>(points: readonly P[]): P[] {
  const local = localPoints(points);
  const last = local.at(-1);
  return points.length > 1 && last && tooClose(local[0]!, last) ? points.slice(0, -1) : [...points];
}

/** What is wrong with a line of points, such as a wall's, or null. A line may cross itself. */
export function lineProblem(points: readonly MapPoint[]): OutlineProblem | null {
  if (points.length < 2) return "few";
  const local = localPoints(points);
  return local.some((point, i) => i > 0 && tooClose(local[i - 1]!, point)) ? "short" : null;
}

/** What is wrong with a closed outline, given without repeating its first point, or null. */
export function outlineProblem(points: readonly MapPoint[]): OutlineProblem | null {
  if (points.length < 3) return "few";
  const local = localPoints(points);
  const count = local.length;
  const next = (i: number) => local[(i + 1) % count]!;
  if (local.some((point, i) => tooClose(point, next(i)))) return "short";
  for (let i = 0; i < count; i++) {
    for (let j = i + 1; j < count; j++) {
      // Edges beside each other share a point, the first and the last included.
      if (j === i + 1 || (i === 0 && j === count - 1)) continue;
      if (segmentsMeet(local[i]!, next(i), local[j]!, next(j))) return "crossing";
    }
  }
  const twiceArea = local.reduce((sum, point, i) => sum + point.x * next(i).y - next(i).x * point.y, 0);
  return Math.abs(twiceArea) < TWICE_AREA_MIN ? "area" : null;
}
