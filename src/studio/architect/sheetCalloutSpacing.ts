import { FOOTPRINT_HEIGHT_MM, FOOTPRINT_WIDTH_MM, calloutLimits, type CalloutLimits } from "./sheetCalloutGeometry.ts";

/**
 * D-12: no two callouts print on top of each other.
 *
 * Where a callout is placed is part of the design and stays exactly where it was clicked. Where it is printed, on the paper preview and in the PDF alike (they
 * both take their callouts from calloutsForSheet), is this: the callouts of a sheet are taken in the order they were placed, the first keeps its place, and a
 * later one whose footprint (sheetCalloutGeometry.ts) would overlap a callout already kept prints at the nearest place that is clear of all of them and inside the
 * frame. The same places always give the same result, and a callout that has room never moves.
 */
export type Spot = { x: number; y: number };
export type Spaced = Spot & {
  /** The callout prints somewhere other than where it was placed, to keep clear of another. */
  moved: boolean;
  /** There is no clear place left on this paper: it prints where it was placed, on top of another callout. */
  crowded: boolean;
};

const EPS = 1e-6;
/** Footprints overlap when they share area; edges that only touch do not. */
export const overlaps = (a: Spot, b: Spot) => Math.abs(a.x - b.x) < FOOTPRINT_WIDTH_MM - EPS && Math.abs(a.y - b.y) < FOOTPRINT_HEIGHT_MM - EPS;
const tenth = (value: number, up: boolean) => (up ? Math.ceil(value * 10 - EPS) : Math.floor(value * 10 + EPS)) / 10;

/**
 * The place nearest to `at` (straight-line distance, ties broken towards the foot of the paper and then the left) that is inside the limits and clear of every
 * footprint in `fixed`, in tenths of a millimetre like a placed callout; null when there is none. The edge of the free area is made of the edges of the
 * footprints around and of the limits, so the nearest clear place is where one of those edges is crossed by the line through `at` across or down, or a corner. The
 * search looks at the footprints within a window round `at`, and widens the window until a clear place inside it is found, which is then the nearest on the paper.
 */
function nearestClear(at: Spot, fixed: readonly Spot[], limits: CalloutLimits): Spot | null {
  const clear = (c: Spot) => c.x >= limits.minX - EPS && c.x <= limits.maxX + EPS && c.y >= limits.minY - EPS && c.y <= limits.maxY + EPS && !fixed.some((f) => overlaps(c, f));
  const reach = Math.hypot(limits.maxX - limits.minX, limits.maxY - limits.minY) + FOOTPRINT_WIDTH_MM;
  for (let radius = 2 * FOOTPRINT_HEIGHT_MM; ; radius *= 2) {
    const near = fixed.filter((f) => Math.abs(f.x - at.x) < radius + FOOTPRINT_WIDTH_MM && Math.abs(f.y - at.y) < radius + FOOTPRINT_HEIGHT_MM);
    const xs = new Set([at.x, limits.minX, limits.maxX]), ys = new Set([at.y, limits.minY, limits.maxY]);
    for (const f of near) {
      xs.add(tenth(f.x + FOOTPRINT_WIDTH_MM, true)); xs.add(tenth(f.x - FOOTPRINT_WIDTH_MM, false));
      ys.add(tenth(f.y + FOOTPRINT_HEIGHT_MM, true)); ys.add(tenth(f.y - FOOTPRINT_HEIGHT_MM, false));
    }
    const candidates: { x: number; y: number; d: number }[] = [];
    // Distances are kept in millionths of a millimetre, so that two places the same distance away are the same distance whatever the rounding of the sums that found them (79.6 + 18 and 79.6 - 18 are not exactly 18 apart from 79.6 in floating point).
    const within = Math.round(radius * 1e6) + 1;
    for (const x of xs) for (const y of ys) { const d = Math.round(Math.hypot(x - at.x, y - at.y) * 1e6); if (d <= within) candidates.push({ x, y, d }); }
    candidates.sort((a, b) => a.d - b.d || b.y - a.y || a.x - b.x);
    // Candidates are tried nearest first; the nearest clear one inside the window is the nearest on the paper, because the window holds every footprint that could block it.
    const found = candidates.find((c) => clear(c));
    if (found) return { x: found.x, y: found.y };
    if (radius > reach) return null;
  }
}

/** Where each callout prints, in the order given (the order they were placed): see the file's note. `paper` is the sheet's paper size in millimetres. */
export function spaceCallouts(spots: readonly Spot[], paper: readonly [number, number]): Spaced[] {
  const limits = calloutLimits(paper), kept: Spot[] = [];
  return spots.map((spot) => {
    if (!kept.some((k) => overlaps(spot, k))) { kept.push({ x: spot.x, y: spot.y }); return { x: spot.x, y: spot.y, moved: false, crowded: false }; }
    const found = nearestClear(spot, kept, limits);
    if (!found) { kept.push({ x: spot.x, y: spot.y }); return { x: spot.x, y: spot.y, moved: false, crowded: true }; }
    kept.push(found);
    return { ...found, moved: true, crowded: false };
  });
}

const mm = (value: number) => `${Math.round(Math.abs(value) * 10) / 10} mm`;
/** What the sheet panel says about a callout that prints away from where it was placed: "Printed 18 mm lower than where it was placed, to keep clear of another callout." */
export function shiftNote(placed: Spot, printed: Spot): string {
  const dx = printed.x - placed.x, dy = printed.y - placed.y, parts: string[] = [];
  if (Math.abs(dy) >= 0.05) parts.push(`${mm(dy)} ${dy > 0 ? "lower" : "higher"}`);
  if (Math.abs(dx) >= 0.05) parts.push(`${mm(dx)} further ${dx > 0 ? "right" : "left"}`);
  const where = parts.length ? `${parts.join(" and ")} than where it was placed` : "a fraction of a millimetre from where it was placed";
  return `Printed ${where}, to keep clear of another callout.`;
}
