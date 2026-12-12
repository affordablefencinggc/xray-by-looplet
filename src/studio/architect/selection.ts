import { primitives, type Primitive } from "./drawing.ts";
import type { ArchitectProject, Point } from "./model.ts";
import { hiddenIds } from "./drawingLayers.ts";
import { noteTitle } from "./notes.ts";

/**
 * C-07: what a selection holds. A selection is a list of stable ids; this module knows what each id is, which level it is on, what the plan draws for it, and which ids a rectangle on the plan
 * takes. It reads the design and the drawing and changes nothing.
 */
export type EntityKind = "wall" | "opening" | "slab" | "roof" | "stair" | "column" | "line" | "circle" | "arc" | "polyline" | "spline" | "blockInstance" | "grid" | "roomTag" | "dimension" | "freeDimension" | "note" | "section";

/** Every kind a selection can hold, in the order the screens list them. */
export const ENTITY_KINDS: readonly EntityKind[] = ["wall", "opening", "slab", "roof", "stair", "column", "line", "circle", "arc", "polyline", "spline", "blockInstance", "grid", "roomTag", "dimension", "freeDimension", "note", "section"];

/** Singular and plural, as a person says them. */
export const KIND_NAMES: Record<EntityKind, readonly [string, string]> = {
  wall: ["wall", "walls"],
  opening: ["opening", "openings"],
  slab: ["slab", "slabs"],
  roof: ["roof", "roofs"],
  stair: ["stair", "stairs"],
  column: ["column", "columns"],
  line: ["reference line", "reference lines"],
  circle: ["reference circle", "reference circles"],
  arc: ["curve", "curves"],
  polyline: ["polyline", "polylines"],
  spline: ["spline", "splines"],
  blockInstance: ["block", "blocks"],
  grid: ["grid line", "grid lines"],
  roomTag: ["room tag", "room tags"],
  dimension: ["dimension", "dimensions"],
  freeDimension: ["free dimension", "free dimensions"],
  note: ["note", "notes"],
  section: ["section line", "section lines"],
};

export type Collection = "walls" | "openings" | "slabs" | "roofs" | "stairs" | "columns" | "lines" | "circles" | "arcs" | "polylines" | "splines" | "blockInstances" | "grids" | "roomTags" | "dimensions" | "freeDimensions" | "placedNotes";
const COLLECTIONS: readonly { key: Collection; kind: EntityKind }[] = [
  { key: "walls", kind: "wall" },
  { key: "openings", kind: "opening" },
  { key: "slabs", kind: "slab" },
  { key: "roofs", kind: "roof" },
  { key: "stairs", kind: "stair" },
  { key: "columns", kind: "column" },
  { key: "lines", kind: "line" },
  { key: "circles", kind: "circle" },
  { key: "arcs", kind: "arc" },
  { key: "polylines", kind: "polyline" },
  { key: "splines", kind: "spline" },
  { key: "blockInstances", kind: "blockInstance" },
  { key: "grids", kind: "grid" },
  { key: "roomTags", kind: "roomTag" },
  { key: "dimensions", kind: "dimension" },
  { key: "freeDimensions", kind: "freeDimension" },
  { key: "placedNotes", kind: "note" },
];
/** The list of the design that holds the objects of a kind; the section line has none. */
export const collectionKey = (kind: EntityKind): Collection | null => COLLECTIONS.find((c) => c.kind === kind)?.key ?? null;
const records = (p: ArchitectProject, key: Collection) => (p[key] ?? []) as { id: string; levelId?: string; wallId?: string }[];

/** The id the design gives the one section line (it has no record of its own). */
export const SECTION_ID = "section";

/** What each stored object is, by id, built once for a design. */
export function kindIndex(p: ArchitectProject): Map<string, EntityKind> {
  const index = new Map<string, EntityKind>([[SECTION_ID, "section"]]);
  for (const { key, kind } of COLLECTIONS) for (const record of records(p, key)) index.set(record.id, kind);
  return index;
}
export const kindOf = (p: ArchitectProject, id: string): EntityKind | null => kindIndex(p).get(id) ?? null;

/** The words that name one object: a wall's name, an opening's tag, a room tag's name. */
export function entityLabel(p: ArchitectProject, id: string): string {
  if (id === SECTION_ID) return "Section line";
  const wall = p.walls.find((w) => w.id === id);
  if (wall) return wall.name;
  const opening = p.openings.find((o) => o.id === id);
  if (opening) return opening.tag;
  const slab = p.slabs.find((s) => s.id === id);
  if (slab) return slab.name;
  const roof = p.roofs.find((r) => r.id === id);
  if (roof) return roof.name;
  if (p.lines.some((l) => l.id === id)) return "Reference line";
  if (p.circles.some((c) => c.id === id)) return "Reference circle";
  if (p.arcs.some((a) => a.id === id)) return "Curve";
  if ((p.polylines ?? []).some((e) => e.id === id)) return "Polyline";
  if ((p.splines ?? []).some((e) => e.id === id)) return "Spline";
  const block = (p.blockInstances ?? []).find((e) => e.id === id);
  if (block) return "Block " + ((p.blockDefinitions ?? []).find((d) => d.id === block.definitionId)?.name ?? "");
  const grid = p.grids.find((g) => g.id === id);
  if (grid) return "Grid " + grid.label;
  const tag = p.roomTags.find((t) => t.id === id);
  if (tag) return tag.name;
  if (p.dimensions.some((d) => d.id === id)) return "Dimension";
  if ((p.freeDimensions ?? []).some((d) => d.id === id)) return "Free dimension";
  const placed = (p.placedNotes ?? []).find((e) => e.id === id);
  if (placed) return "Note " + noteTitle(placed);
  const skylight = (p.skylights ?? []).find((e) => e.id === id);
  if (skylight) return "Skylight " + skylight.tag;
  const stair = (p.stairs ?? []).find((e) => e.id === id);
  if (stair) return stair.name;
  const col = (p.columns ?? []).find((e) => e.id === id);
  if (col) return col.name;
  const beam = (p.beams ?? []).find((e) => e.id === id);
  if (beam) return beam.name;
  const bal = (p.balustrades ?? []).find((e) => e.id === id);
  if (bal) return bal.name;
  const sp = (p.servicePoints ?? []).find((e) => e.id === id);
  if (sp) return `${sp.name} (${sp.tag})`;
  return id.slice(0, 8);
}

/** The first eight characters of an id, the form every screen shows it in. */
export const shortId = (id: string) => id.slice(0, 8);

/** Every stored object of a design, for the Design objects list: the same set the marquee and Select all work from, in the order of ENTITY_KINDS. */
export function designObjects(p: ArchitectProject): { id: string; kind: EntityKind; label: string }[] {
  const out: { id: string; kind: EntityKind; label: string }[] = [];
  for (const kind of ENTITY_KINDS) {
    if (kind === "section") continue;
    const { key } = COLLECTIONS.find((c) => c.kind === kind)!;
    for (const record of records(p, key)) out.push({ id: record.id, kind, label: entityLabel(p, record.id) });
  }
  return out;
}

/** The ids of the stored objects that belong to a level. Grids and the section line belong to every level. */
export function idsOnLevel(p: ArchitectProject, levelId: string): string[] {
  const hostLevel = (wallId: string | undefined) => p.walls.find((w) => w.id === wallId)?.levelId;
  const out: string[] = [];
  for (const { key, kind } of COLLECTIONS) {
    for (const record of records(p, key)) {
      const level = kind === "opening" || kind === "dimension" ? hostLevel(record.wallId) : kind === "grid" ? levelId : record.levelId;
      if (level === levelId) out.push(record.id);
    }
  }
  out.push(SECTION_ID);
  return out;
}
/** Select all of a kind: the ids of one kind on a level, in design order. C-06: what is on a hidden layer is not taken, as the marquee does not take it. */
export function idsOfKind(p: ArchitectProject, kind: EntityKind, levelId: string): string[] {
  const kinds = kindIndex(p), hidden = hiddenIds(p);
  return idsOnLevel(p, levelId).filter((id) => kinds.get(id) === kind && !hidden.has(id));
}

/** The objects of a selection grouped by kind, in the order of ENTITY_KINDS; ids that are not in the design are dropped. */
export function groupByKind(p: ArchitectProject, ids: readonly string[]): { kind: EntityKind; ids: string[] }[] {
  const kinds = kindIndex(p), groups = new Map<EntityKind, string[]>();
  for (const id of ids) {
    const kind = kinds.get(id);
    if (kind) groups.set(kind, [...(groups.get(kind) ?? []), id]);
  }
  return ENTITY_KINDS.filter((kind) => groups.has(kind)).map((kind) => ({ kind, ids: groups.get(kind)! }));
}
/** "3 walls, 1 opening". */
export function describeSelection(p: ArchitectProject, ids: readonly string[]): string {
  return groupByKind(p, ids).map(({ kind, ids: group }) => `${group.length} ${KIND_NAMES[kind][group.length === 1 ? 0 : 1]}`).join(", ");
}

/** How a click or a marquee changes the selection: replace it, add to it, or toggle each picked id. */
export function combineSelection(current: readonly string[], picked: readonly string[], how: "replace" | "add" | "toggle"): string[] {
  if (how === "replace") return [...new Set(picked)];
  if (how === "add") return [...new Set([...current, ...picked])];
  const out = new Set(current);
  for (const id of new Set(picked)) {
    if (out.has(id)) out.delete(id);
    else out.add(id);
  }
  return [...out];
}

// ---- what the plan draws for an id, and which rectangles take it ----------------------------------------------------------------------------------------------------------------

/** A rectangle on the plan in design millimetres, corners in any order. */
export type Rect = { x0: number; y0: number; x1: number; y1: number };
export const rectOf = (a: Point, b: Point): Rect => ({ x0: Math.min(a[0], b[0]), y0: Math.min(a[1], b[1]), x1: Math.max(a[0], b[0]), y1: Math.max(a[1], b[1]) });
/** Window: everything the plan draws for the object is inside the rectangle (dragged left to right). Crossing: any of it touches the rectangle (dragged right to left). */
export type RectMode = "window" | "crossing";

type Part =
  | { type: "segment"; a: Point; b: Point }
  | { type: "ring"; points: Point[] }
  | { type: "polyline"; points: Point[] }
  | { type: "circle"; center: Point; radius: number }
  | { type: "point"; at: Point };

const EPS = 1e-6;
const inside = (pt: Point, r: Rect) => pt[0] >= r.x0 - EPS && pt[0] <= r.x1 + EPS && pt[1] >= r.y0 - EPS && pt[1] <= r.y1 + EPS;

/** An arc as points no more than half a degree apart, in the direction the plan draws it (see arcPath). */
function arcPoints(prim: Primitive): Point[] {
  const c = prim.center!, r = prim.radius!, a = prim.startAngle!, b = prim.endAngle!;
  let delta = prim.clockwise ? a - b : b - a;
  while (delta < 0) delta += Math.PI * 2;
  const steps = Math.max(2, Math.ceil(delta / (Math.PI / 360)));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = a + (prim.clockwise ? -1 : 1) * (delta * i) / steps;
    return [c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r] as Point;
  });
}

function partsOf(prim: Primitive): Part[] {
  if (prim.kind === "line") return prim.points && prim.points.length >= 2 ? [{ type: "segment", a: prim.points[0], b: prim.points[1] }] : [];
  if (prim.kind === "path") return (prim.rings ?? []).filter((ring) => ring.length > 0).map((points) => ({ type: "ring" as const, points }));
  if (prim.kind === "circle") return prim.center && prim.radius !== undefined ? [{ type: "circle", center: prim.center, radius: prim.radius }] : [];
  if (prim.kind === "arc") return prim.center && prim.radius !== undefined ? [{ type: "polyline", points: arcPoints(prim) }] : [];
  return [];
}

/**
 * What the plan draws for each id on a level, as geometry. The marks are the ones the paper shows (walls with their layers, openings, dimensions, reference geometry, grids, the section line);
 * a label is not geometry. An object with no mark but a label (a room tag) is its label's anchor point.
 */
function drawnParts(p: ArchitectProject, levelId: string): Map<string, Part[]> {
  const parts = new Map<string, Part[]>(), anchors = new Map<string, Point>();
  for (const prim of primitives(p, levelId, "plan")) {
    if (!prim.id) continue;
    if (prim.kind === "text") {
      if (prim.center && !anchors.has(prim.id)) anchors.set(prim.id, prim.center);
      continue;
    }
    parts.set(prim.id, [...(parts.get(prim.id) ?? []), ...partsOf(prim)]);
  }
  for (const [id, at] of anchors) if (!parts.get(id)?.length) parts.set(id, [{ type: "point", at }]);
  return parts;
}

/** Does the segment, ends included, touch the rectangle? Liang and Barsky's clipping, boundary counted as touching. */
function segmentTouches(a: Point, b: Point, r: Rect): boolean {
  let t0 = 0, t1 = 1;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const clip = (p: number, q: number) => {
    if (p === 0) return q >= -EPS;
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else { if (t < t0) return false; if (t < t1) t1 = t; }
    return true;
  };
  return clip(-dx, a[0] - r.x0) && clip(dx, r.x1 - a[0]) && clip(-dy, a[1] - r.y0) && clip(dy, r.y1 - a[1]);
}

const partInside = (part: Part, r: Rect): boolean => {
  if (part.type === "segment") return inside(part.a, r) && inside(part.b, r);
  if (part.type === "ring" || part.type === "polyline") return part.points.every((pt) => inside(pt, r));
  if (part.type === "circle") return inside([part.center[0] - part.radius, part.center[1] - part.radius], r) && inside([part.center[0] + part.radius, part.center[1] + part.radius], r);
  return inside(part.at, r);
};

const partTouches = (part: Part, r: Rect): boolean => {
  if (part.type === "segment") return segmentTouches(part.a, part.b, r);
  if (part.type === "ring") return part.points.some((pt, i) => segmentTouches(pt, part.points[(i + 1) % part.points.length], r));
  if (part.type === "polyline") return part.points.some((pt, i) => i > 0 && segmentTouches(part.points[i - 1], pt, r));
  if (part.type === "circle") {
    // The outline touches the rectangle when the rectangle holds a point at exactly the radius: the nearest point of the rectangle is within it and the farthest corner is not short of it.
    const nx = Math.max(r.x0 - part.center[0], 0, part.center[0] - r.x1), ny = Math.max(r.y0 - part.center[1], 0, part.center[1] - r.y1);
    const fx = Math.max(Math.abs(part.center[0] - r.x0), Math.abs(part.center[0] - r.x1)), fy = Math.max(Math.abs(part.center[1] - r.y0), Math.abs(part.center[1] - r.y1));
    return Math.hypot(nx, ny) <= part.radius + EPS && Math.hypot(fx, fy) >= part.radius - EPS;
  }
  return inside(part.at, r);
};

/**
 * The stored objects on a level that a rectangle on the plan takes, in the order the plan draws them. A window takes the objects drawn wholly inside it; a crossing takes the objects any part of
 * whose drawing touches it (an outline, not its inside: a rectangle drawn inside a slab without reaching its edge does not take the slab). Roofs are not drawn on the plan, so no rectangle takes one:
 * they are chosen from the Design objects list, by Select all or in 3D.
 */
export function selectInRect(p: ArchitectProject, levelId: string, rect: Rect, mode: RectMode): string[] {
  const kinds = kindIndex(p), picked: string[] = [];
  for (const [id, parts] of drawnParts(p, levelId)) {
    if (!kinds.has(id) || kinds.get(id) === "roof" || !parts.length) continue;
    if (mode === "window" ? parts.every((part) => partInside(part, rect)) : parts.some((part) => partTouches(part, rect))) picked.push(id);
  }
  return picked;
}
