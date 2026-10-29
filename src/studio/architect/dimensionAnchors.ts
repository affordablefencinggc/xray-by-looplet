import type { Point } from "./model.ts";

/**
 * C-12: what one end of a free dimension follows. A dimension picked on the end of a wall or a reference line, on the centre of a circle or a curve, or on the end of a curve keeps a reference to that
 * element (its id and which end), and the stored point is read from the element again whenever the design is validated, so the dimension's reading follows the geometry when the geometry is edited.
 * A point picked anywhere else stays a fixed point, as before. This module reads and resolves; model.ts calls followAnchors when it validates a design.
 */
export type AnchorEnd = "a" | "b" | "center" | "start" | "end";
export type AnchorRef = { id: string; end: AnchorEnd };
export const ANCHOR_ENDS: readonly AnchorEnd[] = ["a", "b", "center", "start", "end"];

type Segment = { id: string; levelId: string; a: Point; b: Point };
type Round = { id: string; levelId: string; center: Point };
type Curve = Round & { radius: number; startAngle: number; endAngle: number };
/** The parts of a design an end of a dimension can follow. */
export type AnchorGeometry = { walls: (Segment & { name?: string })[]; lines: Segment[]; circles: Round[]; arcs: Curve[] };
/** The part of a free dimension this module reads and sets. */
export type Followable = { id: string; levelId: string; a: Point; b: Point; aRef?: AnchorRef; bRef?: AnchorRef };

const rounded = (value: number) => Math.round(value * 1e6) / 1e6;
const onCurve = (curve: Curve, angle: number): Point => [rounded(curve.center[0] + Math.cos(angle) * curve.radius), rounded(curve.center[1] + Math.sin(angle) * curve.radius)];

/** The point an anchor stands for and the level of its element; null when there is no such element or the element has no such end. */
export function resolveAnchor(g: AnchorGeometry, ref: AnchorRef): { point: Point; levelId: string } | null {
  const segment = g.walls.find((w) => w.id === ref.id) ?? g.lines.find((l) => l.id === ref.id);
  if (segment) return ref.end === "a" || ref.end === "b" ? { point: [...segment[ref.end]], levelId: segment.levelId } : null;
  const circle = g.circles.find((c) => c.id === ref.id);
  if (circle) return ref.end === "center" ? { point: [...circle.center], levelId: circle.levelId } : null;
  const curve = g.arcs.find((a) => a.id === ref.id);
  if (!curve) return null;
  if (ref.end === "center") return { point: [...curve.center], levelId: curve.levelId };
  if (ref.end === "start" || ref.end === "end") return { point: onCurve(curve, ref.end === "start" ? curve.startAngle : curve.endAngle), levelId: curve.levelId };
  return null;
}

/**
 * The element end a picked point sits on, if any, on one level: a wall end first, then a reference line end, a circle centre, then a curve's centre and ends. Where several elements share the point (two walls
 * meeting at a corner) the first in that order is taken, which is the wall that comes first in the design. The tolerance is a hundredth of a millimetre: a point the editor rounded to a thousandth still matches.
 */
export function anchorAt(g: AnchorGeometry, levelId: string, point: Point, tolerance = 0.01): AnchorRef | null {
  const near = (candidate: Point) => Math.hypot(candidate[0] - point[0], candidate[1] - point[1]) <= tolerance;
  for (const segment of [...g.walls, ...g.lines])
    if (segment.levelId === levelId) for (const end of ["a", "b"] as const) if (near(segment[end])) return { id: segment.id, end };
  for (const circle of g.circles) if (circle.levelId === levelId && near(circle.center)) return { id: circle.id, end: "center" };
  for (const curve of g.arcs) {
    if (curve.levelId !== levelId) continue;
    for (const end of ["center", "start", "end"] as const) {
      const found = resolveAnchor(g, { id: curve.id, end });
      if (found && near(found.point)) return { id: curve.id, end };
    }
  }
  return null;
}

/** Sets the points of every dimension end that follows an element from that element, in place. A reference to an element that is not in the design, or is on another level, is an error. */
export function followAnchors(p: AnchorGeometry & { freeDimensions?: Followable[] }): void {
  for (const d of p.freeDimensions ?? [])
    for (const [end, ref] of [["a", d.aRef], ["b", d.bRef]] as const) {
      if (!ref) continue;
      const found = resolveAnchor(p, ref);
      if (!found) throw Error("A dimension follows an element that is not in the design.");
      if (found.levelId !== d.levelId) throw Error("A dimension follows an element on another level.");
      d[end] = found.point;
    }
}

/** What an end follows, in words: "start of Wall 2", "centre of a reference circle". */
export function describeAnchor(g: AnchorGeometry, ref: AnchorRef): string {
  const wall = g.walls.find((w) => w.id === ref.id);
  if (wall) return `${ref.end === "a" ? "start" : "end"} of ${wall.name ?? "a wall"}`;
  if (g.lines.some((l) => l.id === ref.id)) return `${ref.end === "a" ? "start" : "end"} of a reference line`;
  if (g.circles.some((c) => c.id === ref.id)) return "centre of a reference circle";
  if (g.arcs.some((a) => a.id === ref.id)) return ref.end === "center" ? "centre of a curve" : `${ref.end === "start" ? "start" : "end"} of a curve`;
  return "an element that is no longer in the design";
}

/** The ids of the free dimensions that follow any of the given elements. */
export function dimensionsFollowing(p: { freeDimensions?: Followable[] }, elementIds: ReadonlySet<string>): string[] {
  return (p.freeDimensions ?? []).filter((d) => (d.aRef && elementIds.has(d.aRef.id)) || (d.bRef && elementIds.has(d.bRef.id))).map((d) => d.id);
}

/** A copy of the design in which one free dimension keeps its points where they are and follows nothing. */
export function detachAnchors<T extends { freeDimensions?: Followable[] }>(p: T, dimensionId: string): T {
  const q = structuredClone(p);
  for (const d of q.freeDimensions ?? []) if (d.id === dimensionId) { delete d.aRef; delete d.bRef; }
  return q;
}
