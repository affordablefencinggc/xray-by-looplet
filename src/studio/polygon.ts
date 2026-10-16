export type PolygonPoint = { x: number; y: number };

/**
 * Why a drawn outline cannot be a measured area, or null when it can.
 *
 * An area is the shoelace sum of the outline, which is only a real area when
 * the outline is simple. A bow-tie or a spike returns a number that looks
 * plausible and is wrong, so such outlines are refused instead of measured.
 * Touching counts as crossing: a ring pinched at one vertex is two areas.
 */
export function polygonProblem(points: readonly PolygonPoint[]): string | null {
  const n = points.length;
  if (n < 3) return "needs at least three points";
  if (points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return "has a point that is not a number";

  const xs = points.map(p => p.x);
  const ys = points.map(p => p.y);
  const extent = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  if (extent <= 0) return "has no size";
  const epsilon = extent * 1e-9;

  for (let i = 0; i < n; i += 1) {
    const next = points[(i + 1) % n];
    if (Math.hypot(next.x - points[i].x, next.y - points[i].y) <= epsilon) return "repeats a point";
  }

  for (let i = 0; i < n; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % n];
    for (let j = i + 1; j < n; j += 1) {
      const c = points[j];
      const d = points[(j + 1) % n];
      const adjacent = j === i + 1 || (i === 0 && j === n - 1);
      if (adjacent) {
        // Neighbours share one vertex; they must not fold back over each other.
        const sharedIsB = j === i + 1;
        const u = sharedIsB ? { x: a.x - b.x, y: a.y - b.y } : { x: b.x - a.x, y: b.y - a.y };
        const v = sharedIsB ? { x: d.x - c.x, y: d.y - c.y } : { x: c.x - d.x, y: c.y - d.y };
        const cross = u.x * v.y - u.y * v.x;
        const dot = u.x * v.x + u.y * v.y;
        // Both edges leave the shared vertex in the same direction: a spike.
        if (Math.abs(cross) <= extent * extent * 1e-12 && dot > 0) return "folds back on itself";
        continue;
      }
      if (segmentsTouch(a, b, c, d, epsilon)) return "crosses itself";
    }
  }
  let twiceArea = 0;
  for (let i = 0; i < n; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % n];
    twiceArea += a.x * b.y - b.x * a.y;
  }
  if (Math.abs(twiceArea) <= extent * extent * 1e-12) return "encloses no area";

  return null;
}

function orient(a: PolygonPoint, b: PolygonPoint, c: PolygonPoint): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function onSegment(a: PolygonPoint, b: PolygonPoint, p: PolygonPoint, epsilon: number): boolean {
  return (
    Math.min(a.x, b.x) - epsilon <= p.x && p.x <= Math.max(a.x, b.x) + epsilon &&
    Math.min(a.y, b.y) - epsilon <= p.y && p.y <= Math.max(a.y, b.y) + epsilon
  );
}

/** Closed segments ab and cd share at least one point. */
function segmentsTouch(a: PolygonPoint, b: PolygonPoint, c: PolygonPoint, d: PolygonPoint, epsilon: number): boolean {
  const tolerance = epsilon * Math.max(1, Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(d.x - c.x, d.y - c.y));
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  const sign = (v: number) => (Math.abs(v) <= tolerance ? 0 : v > 0 ? 1 : -1);
  const s1 = sign(o1), s2 = sign(o2), s3 = sign(o3), s4 = sign(o4);
  if (s1 !== s2 && s3 !== s4) return true;
  if (s1 === 0 && onSegment(a, b, c, epsilon)) return true;
  if (s2 === 0 && onSegment(a, b, d, epsilon)) return true;
  if (s3 === 0 && onSegment(c, d, a, epsilon)) return true;
  if (s4 === 0 && onSegment(c, d, b, epsilon)) return true;
  return false;
}
