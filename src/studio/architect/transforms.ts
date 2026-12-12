import { computeStairRiseAndRisers, uuid, type ArchitectProject, type Point, type Stair } from "./model.ts";
import { anchorAt, type AnchorRef } from "./dimensionAnchors.ts";
import { rooms, stairFootprint } from "./geometry.ts";
import { SECTION_ID, kindIndex } from "./selection.ts";
import { flattenSpline } from "./draftingCurves.ts";
import { carriedRoofs } from "./transformCarriedRoofs.ts";
// One convention for every name a card gives an object (C-08, 2026-11-08): placedLabel gives the name an object has of its own, or its kind and where it is, never the kind alone.
import { placedLabel } from "./affectedNames.ts";

/**
 * C-08: move, rotate, scale and copy. Each is built as a draft of the whole design (the design given is never changed), so the same preview, refusal and single undo as every other batch edit apply
 * (batchEdit.ts previewDraft). The ids of what is moved, rotated or scaled are kept; a copy is new objects with new ids.
 *
 * What goes with what: a wall takes the doors and windows it hosts and the dimensions it hosts (they are stored against the wall, so they follow without being touched); a door, a window or a hosted
 * dimension selected without its wall stays where it is and is named in a note. Angles are in degrees from the X axis toward +Y, the same sense polar entry uses (precision.ts), which is clockwise
 * on the plan. Scaling changes where things are, not what they are: wall thickness, opening sizes and dimension offsets stay as they are, a circle or curve's radius is scaled, and a door or window
 * keeps its place along a wall in proportion to the wall's new length. Positions are kept to a millionth of a millimetre, which removes the noise of a rotation (a 90 degree turn of a 4000 mm wall
 * is exactly 4000, not 3999.9999999999995) without moving anything by a visible amount.
 */
export type Transform =
  | { kind: "move"; dx: number; dy: number }
  | { kind: "rotate"; about: Point; degrees: number }
  | { kind: "scale"; about: Point; factor: number };

/** How many copies, and where: a row of copies at equal steps, a rectangular array (the original is one corner), copies turned about a point, or one copy on another level (shifted by dx, dy: 0, 0 is straight above). */
export type CopyPlan =
  | { kind: "level"; toLevelId: string; dx: number; dy: number }
  | { kind: "line"; dx: number; dy: number; copies: number }
  | { kind: "grid"; dx: number; dy: number; columns: number; rows: number }
  | { kind: "around"; about: Point; copies: number; degrees: number };

/** The draft, what to tell the person, why the request is refused (null when it is not), and the new objects a copy made (the objects that correspond to the ones selected). */
export type TransformResult = { draft: ArchitectProject; notes: string[]; refusal: string | null; created: string[] };

export const MAX_COPIES = 100;
const LIMIT = 1_000_000;
const r6 = (value: number) => Math.round(value * 1e6) / 1e6;
const refsOf = (d: object) => d as { aRef?: AnchorRef; bRef?: AnchorRef };

/** Cosine and sine of an angle in degrees, exact for the quarter turns. */
function turn(degrees: number): [number, number] {
  const k = ((degrees % 360) + 360) % 360;
  if (k === 0) return [1, 0];
  if (k === 90) return [0, 1];
  if (k === 180) return [-1, 0];
  if (k === 270) return [0, -1];
  const a = (degrees * Math.PI) / 180;
  return [Math.cos(a), Math.sin(a)];
}

function mapper(t: Transform): (pt: Point) => Point {
  if (t.kind === "move") return (pt) => [r6(pt[0] + t.dx), r6(pt[1] + t.dy)];
  if (t.kind === "scale") return (pt) => [r6(t.about[0] + (pt[0] - t.about[0]) * t.factor), r6(t.about[1] + (pt[1] - t.about[1]) * t.factor)];
  const [cos, sin] = turn(t.degrees);
  return (pt) => {
    const x = pt[0] - t.about[0], y = pt[1] - t.about[1];
    return [r6(t.about[0] + x * cos - y * sin), r6(t.about[1] + x * sin + y * cos)];
  };
}

// The stair origin is the first corner of the flight. Turn that corner about
// the selected pivot and rotate the local axes by the same angle.
function placeStair(stair: Stair, at: (pt: Point) => Point, degrees: number) {
  stair.origin = at(stair.origin);
  if (!degrees) return;
  const heading = r6((stair.angleDeg ?? 0) + degrees);
  stair.angleDeg = r6(((heading % 360) + 360) % 360);
}

/** Why a request is not a request at all, in words, or null. */
export function checkTransform(t: Transform): string | null {
  const finite = (...values: number[]) => values.every((v) => Number.isFinite(v));
  if (t.kind === "move") {
    if (!finite(t.dx, t.dy)) return "Give the move as two numbers, in millimetres.";
    if (Math.abs(t.dx) > LIMIT || Math.abs(t.dy) > LIMIT) return "A move can be at most 1,000,000 mm in each direction.";
    if (t.dx === 0 && t.dy === 0) return "A move of 0, 0 changes nothing.";
  } else if (t.kind === "rotate") {
    if (!finite(t.degrees, ...t.about)) return "Give the angle in degrees and the point to turn about.";
    if (Math.abs(t.degrees) > 3600) return "Give an angle between -3600 and 3600 degrees.";
    if (turn(t.degrees)[0] === 1) return "A turn of 0 degrees (or a whole number of full turns) changes nothing.";
  } else {
    if (!finite(t.factor, ...t.about)) return "Give the scale factor and the base point as numbers.";
    if (t.factor <= 0) return "A scale factor must be greater than 0.";
    if (t.factor > 1000) return "A scale factor can be at most 1000.";
    if (t.factor === 1) return "A scale factor of 1 changes nothing.";
  }
  return null;
}

export function checkCopyPlan(plan: CopyPlan): string | null {
  const whole = (value: number, low: number, high: number) => Number.isInteger(value) && value >= low && value <= high;
  if (plan.kind === "level") {
    if (!Number.isFinite(plan.dx) || !Number.isFinite(plan.dy)) return "Give the shift on the new level as two numbers, in millimetres (0, 0 is straight above).";
    if (Math.abs(plan.dx) > LIMIT || Math.abs(plan.dy) > LIMIT) return "A shift can be at most 1,000,000 mm in each direction.";
  } else if (plan.kind === "line") {
    if (!Number.isFinite(plan.dx) || !Number.isFinite(plan.dy)) return "Give the step between copies as two numbers, in millimetres.";
    if (plan.dx === 0 && plan.dy === 0) return "A step of 0, 0 would put every copy on top of the original.";
    if (Math.abs(plan.dx) > LIMIT || Math.abs(plan.dy) > LIMIT) return "A step can be at most 1,000,000 mm in each direction.";
    if (!whole(plan.copies, 1, MAX_COPIES)) return `Give a whole number of copies from 1 to ${MAX_COPIES}.`;
  } else if (plan.kind === "grid") {
    if (!Number.isFinite(plan.dx) || !Number.isFinite(plan.dy)) return "Give the spacing as two numbers, in millimetres.";
    if (!whole(plan.columns, 1, MAX_COPIES) || !whole(plan.rows, 1, MAX_COPIES)) return `Give whole numbers of columns and rows from 1 to ${MAX_COPIES}.`;
    if (plan.columns * plan.rows < 2) return "An array of one column and one row has no copies.";
    if (plan.columns * plan.rows - 1 > MAX_COPIES) return `That array makes ${plan.columns * plan.rows - 1} copies; the most at a time is ${MAX_COPIES}.`;
    if ((plan.columns > 1 && plan.dx === 0) || (plan.rows > 1 && plan.dy === 0)) return "A spacing of 0 would put copies on top of each other.";
    if (Math.abs(plan.dx) > LIMIT || Math.abs(plan.dy) > LIMIT) return "A spacing can be at most 1,000,000 mm.";
  } else {
    if (!Number.isFinite(plan.degrees) || !plan.about.every((v) => Number.isFinite(v))) return "Give the angle between copies and the point to turn about.";
    if (turn(plan.degrees)[0] === 1) return "A step of 0 degrees would put every copy on top of the original.";
    if (!whole(plan.copies, 1, MAX_COPIES)) return `Give a whole number of copies from 1 to ${MAX_COPIES}.`;
  }
  return null;
}

type Sorted = { chosen: Set<string>; wallIds: Set<string>; notes: string[]; moving: Set<string> };

/**
 * Who goes. Everything selected goes, except what cannot go on its own: a door, a window or a hosted dimension whose wall is not selected, the section line when copying, and a dimension that follows an
 * element that is not going. The ones that stay are named in notes. A wall carries its openings and hosted dimensions without their being selected.
 */
function sort(p: ArchitectProject, ids: readonly string[], forCopy: boolean): Sorted {
  const kinds = kindIndex(p), chosen = new Set(ids.filter((id) => kinds.has(id)));
  const wallIds = new Set(p.walls.filter((w) => chosen.has(w.id)).map((w) => w.id));
  const notes: string[] = [], moving = new Set<string>();
  const wallName = (id: string) => p.walls.find((w) => w.id === id)?.name ?? "its wall";
  for (const id of chosen) {
    const kind = kinds.get(id)!;
    if (kind === "opening") {
      const o = p.openings.find((o) => o.id === id)!;
      if (wallIds.has(o.wallId)) continue;
      notes.push(`${placedLabel(p, id)} ${forCopy ? "is copied" : "moves"} with its wall, ${wallName(o.wallId)}, which is not selected, so it ${forCopy ? "was not copied" : "stays where it is"}.`);
    } else if (kind === "dimension") {
      const d = p.dimensions.find((d) => d.id === id)!;
      if (wallIds.has(d.wallId)) continue;
      notes.push(`${placedLabel(p, id)} ${forCopy ? "is copied" : "moves"} with its wall, ${wallName(d.wallId)}, which is not selected, so it ${forCopy ? "was not copied" : "stays where it is"}.`);
    } else if (kind === "section" && forCopy) {
      notes.push("The section line was not copied: a design has one.");
    } else moving.add(id);
  }
  // A roof goes with the walls it stands over (transformCarriedRoofs.ts): the plan does not draw a roof, so a window round a building takes the walls and could never take the roof. Each one that goes, and each that
  // would go but is on a hidden or a locked layer and so stays, is said in a note.
  const roofs = carriedRoofs(p, moving);
  for (const id of roofs.carried) { moving.add(id); notes.push(`${placedLabel(p, id)} stands over the selected walls, so it ${forCopy ? "is copied" : "moves"} with them.`); }
  for (const s of roofs.stays) notes.push(`${placedLabel(p, s.id)} stands over the selected walls but is on the ${s.why} layer "${s.layer}", so it ${forCopy ? "was not copied" : "stays where it is"}.`);
  if (!forCopy)
    for (const d of p.freeDimensions ?? []) {
      if (!moving.has(d.id)) continue;
      const stuck = [refsOf(d).aRef, refsOf(d).bRef].find((ref) => ref && !moving.has(ref.id));
      if (stuck) {
        moving.delete(d.id);
        notes.push(`${placedLabel(p, d.id)} follows ${placedLabel(p, stuck.id)}, which is not selected, so it stays where it is. Select that too, or stop the dimension following it.`);
      }
    }
  return { chosen, wallIds, notes, moving };
}

const empty = (p: ArchitectProject, notes: string[], refusal: string): TransformResult => ({ draft: structuredClone(p), notes, refusal, created: [] });

/**
 * The notes that tell which dimensions stay where they are although what they measure moved: a free dimension that was picked on the end of a moving element but is not attached to it (it was drawn
 * before dimensions could follow, or its point was typed) is fixed numbers, so it keeps its place and its reading.
 */
function looseDimensionNotes(p: ArchitectProject, moving: ReadonlySet<string>): string[] {
  const notes: string[] = [];
  for (const d of p.freeDimensions ?? []) {
    if (moving.has(d.id)) continue;
    for (const [end, ref] of [[d.a, refsOf(d).aRef], [d.b, refsOf(d).bRef]] as const) {
      const hit = ref ? null : anchorAt(p, d.levelId, end);
      if (hit && moving.has(hit.id)) {
        notes.push(`${placedLabel(p, d.id)} is not attached to ${placedLabel(p, hit.id)} and stays where it is.`);
        break;
      }
    }
  }
  return notes;
}

/**
 * What the closed rooms of the levels the walls are on were before and are after: a move that opens a corner takes the room's name and area off the plan, and the person should hear it before applying.
 * Moving every wall of a room together, or turning them, changes no room; only the number of closed rooms or their areas count.
 */
function roomNotes(p: ArchitectProject, q: ArchitectProject, levelIds: Iterable<string>): string[] {
  const notes: string[] = [], areas = (list: { areaM2: number }[]) => list.map((r) => r.areaM2.toFixed(3)).sort().join("|");
  for (const levelId of new Set(levelIds)) {
    try {
      const before = rooms(p, levelId), after = rooms(q, levelId), name = p.levels.find((l) => l.id === levelId)?.name ?? "this level";
      if (before.length !== after.length) notes.push(`The closed rooms on ${name} change: ${before.length} before, ${after.length} after.`);
      else if (areas(before) !== areas(after)) notes.push(`The areas of the closed rooms on ${name} change.`);
    } catch { /* a draft the design will refuse is told so by its own refusal */ }
  }
  return notes;
}

/** A draft of the design with the selected objects moved, turned or scaled. Optional `stretchJoined` drags touching endpoints of joined walls when moving (CR-14). */
export function transformSelection(
  p: ArchitectProject,
  ids: readonly string[],
  t: Transform,
  options: { stretchJoined?: boolean } = {},
): TransformResult {
  const wrong = checkTransform(t);
  if (wrong) return empty(p, [], wrong);
  const { wallIds, notes, moving } = sort(p, ids, false);
  if (!moving.size) return empty(p, notes, notes.length ? "Nothing selected can be changed on its own. Select the wall that carries it as well." : "Nothing is selected that can be changed. Select something first.");
  const q = structuredClone(p), at = mapper(t), radians = t.kind === "rotate" ? (t.degrees * Math.PI) / 180 : 0;
  const take = (id: string) => moving.has(id);
  // Capture original endpoints of moving walls so joined walls can stretch cleanly when requested (CR-14)
  const movedWallEnds: Array<{ levelId: string; oldPt: Point; newPt: Point }> = [];
  for (const w of q.walls) {
    if (!take(w.id)) continue;
    const oldA: Point = [w.a[0], w.a[1]];
    const oldB: Point = [w.b[0], w.b[1]];
    w.a = at(w.a);
    w.b = at(w.b);
    if (options.stretchJoined && t.kind === "move") {
      movedWallEnds.push({ levelId: w.levelId, oldPt: oldA, newPt: w.a });
      movedWallEnds.push({ levelId: w.levelId, oldPt: oldB, newPt: w.b });
    }
    if (t.kind === "scale") for (const o of q.openings) if (o.wallId === w.id) o.offset = r6(o.offset * t.factor);
  }
  if (options.stretchJoined && t.kind === "move" && movedWallEnds.length) {
    let stretched = 0;
    for (const w of q.walls) {
      if (take(w.id)) continue;
      let changed = false;
      for (const end of movedWallEnds) {
        if (end.levelId !== w.levelId) continue;
        if (Math.hypot(w.a[0] - end.oldPt[0], w.a[1] - end.oldPt[1]) < 1) {
          w.a = [end.newPt[0], end.newPt[1]];
          changed = true;
        }
        if (Math.hypot(w.b[0] - end.oldPt[0], w.b[1] - end.oldPt[1]) < 1) {
          w.b = [end.newPt[0], end.newPt[1]];
          changed = true;
        }
      }
      if (changed) stretched++;
    }
    if (stretched > 0) {
      notes.push(`Stretched ${stretched} joined ${stretched === 1 ? "wall" : "walls"} to keep corners closed.`);
    }
  }
  for (const s of [...q.slabs, ...q.roofs]) if (take(s.id)) s.points = s.points.map(at);
  for (const stair of q.stairs ?? []) if (take(stair.id)) {
    placeStair(stair, at, t.kind === "rotate" ? t.degrees : 0);
    if (t.kind === "scale") notes.push(`${stair.name} keeps its run, width and rise. Scaling moves its starting point only.`);
  }
  for (const col of q.columns ?? []) if (take(col.id)) col.center = at(col.center);
  for (const l of q.lines) if (take(l.id)) { l.a = at(l.a); l.b = at(l.b); }
  for (const e of q.polylines ?? []) if (take(e.id)) e.points = e.points.map(at);
  for (const e of q.splines ?? []) if (take(e.id)) e.controlPoints = e.controlPoints.map(at);
  // C-10: a block instance moves by its place; a turn adds to its turn and a scale multiplies its scale (one scale in both directions).
  for (const i of q.blockInstances ?? []) if (take(i.id)) { i.at = at(i.at); if (t.kind === "rotate") i.rotation = r6(i.rotation + t.degrees); if (t.kind === "scale") i.scale = r6(i.scale * t.factor); }
  for (const c of q.circles) if (take(c.id)) { c.center = at(c.center); if (t.kind === "scale") c.radius = r6(c.radius * t.factor); }
  for (const a of q.arcs) {
    if (!take(a.id)) continue;
    a.center = at(a.center);
    if (t.kind === "scale") a.radius = r6(a.radius * t.factor);
    if (t.kind === "rotate") { a.startAngle += radians; a.endAngle += radians; }
  }
  for (const r of q.roomTags) if (take(r.id)) r.point = at(r.point);
  for (const d of q.freeDimensions ?? []) if (take(d.id)) { d.a = at(d.a); d.b = at(d.b); }
  // C-12: a note's point and the end of its leader move; its text stays level and keeps its height on paper, whatever the turn or the scale.
  for (const e of q.placedNotes ?? []) if (take(e.id)) { e.point = at(e.point); if (e.leaderTo) e.leaderTo = at(e.leaderTo); }
  if (take(SECTION_ID)) q.section = { a: at(q.section.a), b: at(q.section.b) };
  const turned = t.kind === "rotate" ? ((t.degrees % 360) + 360) % 360 : 0;
  for (const g of q.grids) {
    if (!take(g.id)) continue;
    const axis = g.axis === "x" ? 0 : 1;
    if (t.kind === "move") g.position = r6(g.position + (axis === 0 ? t.dx : t.dy));
    else if (t.kind === "scale") g.position = r6(t.about[axis] + (g.position - t.about[axis]) * t.factor);
    else if (turned === 180) g.position = r6(2 * t.about[axis] - g.position);
    else notes.push(`${placedLabel(p, g.id)} stays square to the sheet, so it was not turned. Grid lines turn only by a half turn.`);
  }
  if (t.kind === "rotate" || t.kind === "scale") {
    const carried = q.openings.filter((o) => wallIds.has(o.wallId) && moving.has(o.wallId)).length, one = carried === 1;
    if (carried && t.kind === "scale") notes.push(`${carried} ${one ? "door or window hosted by the walls keeps its size and its" : "doors and windows hosted by the walls keep their sizes and their"} place along the wall in proportion.`);
    else if (carried) notes.push(`${carried} ${one ? "door or window hosted by the walls turns" : "doors and windows hosted by the walls turn"} with them.`);
  }
  notes.push(...looseDimensionNotes(p, moving), ...roomNotes(p, q, p.walls.filter((w) => moving.has(w.id)).map((w) => w.levelId)));
  return { draft: q, notes, refusal: null, created: [] };
}

const sameCase = (value: string) => value.toLowerCase();
/** The first name not taken that carries on from this one: "Wall 3" becomes "Wall 7" when 4 to 6 are taken, "D01" becomes "D02", a name with no number gets " 2". */
function nextName(taken: Set<string>, name: string, max: number, fold = false): string {
  const has = (candidate: string) => taken.has(fold ? sameCase(candidate) : candidate);
  const m = name.match(/^(.*?)(\d+)$/), base = m ? m[1] : name + " ", width = m ? m[2].length : 0;
  const start = m ? Number(m[2]) + 1 : 2;
  for (let n = start; n < start + 10_000; n++) {
    const candidate = (base + (width ? String(n).padStart(width, "0") : String(n))).slice(0, max);
    if (!has(candidate)) return candidate;
  }
  return uuid().slice(0, Math.min(8, max));
}
const nextGridLabel = (taken: Set<string>, label: string) => {
  if (/^[A-Z]$/.test(label)) for (let code = label.charCodeAt(0) + 1; code <= 90; code++) if (!taken.has(String.fromCharCode(code))) return String.fromCharCode(code);
  return nextName(taken, label, 20);
};

/** One set of copies, each placed by `at`. Returns the new objects that correspond to the selected ones. */
function copyOnce(q: ArchitectProject, p: ArchitectProject, sorted: Sorted, at: (pt: Point) => Point, radians: number, notes: Set<string>, toLevel?: string): string[] {
  const { moving } = sorted, made = new Map<string, string>(), created: string[] = [];
  const names = new Set([...q.walls.map((w) => w.name), ...q.slabs.map((s) => s.name), ...q.roofs.map((r) => r.name), ...(q.columns ?? []).map((c) => c.name)]);
  const tags = new Set(q.openings.map((o) => sameCase(o.tag))), labels = new Set(q.grids.map((g) => g.label));
  // A copy to another level: every copy that belongs to a level is put on it (the doors, windows and hosted dimensions of a copied wall have no level of their own: they stand in the copy of their wall).
  const fresh = <T extends { id: string; revision: number }>(item: T): T => { const copy = structuredClone(item); copy.id = uuid(); copy.revision = 1; made.set(item.id, copy.id); if (toLevel && "levelId" in copy) (copy as { levelId: string }).levelId = toLevel; return copy; };
  const forget = (item: { lifecycle?: unknown; repairBasis?: unknown; demolitionDisposition?: unknown }) => {
    if (item.lifecycle || item.repairBasis || item.demolitionDisposition) notes.add("Copies start unassigned: an existing, demolished, new or repaired status is not copied.");
    delete item.lifecycle;
    delete item.repairBasis;
    delete item.demolitionDisposition;
  };
  for (const w of p.walls) {
    if (!moving.has(w.id)) continue;
    const copy = fresh(w);
    forget(copy);
    copy.name = nextName(names, w.name, 120);
    names.add(copy.name);
    copy.a = at(w.a);
    copy.b = at(w.b);
    copy.layers = copy.layers.map((layer) => ({ ...layer, id: uuid() }));
    q.walls.push(copy);
    created.push(copy.id);
  }
  for (const o of p.openings) {
    const host = made.get(o.wallId);
    if (!host) continue;
    const copy = fresh(o);
    forget(copy);
    copy.wallId = host;
    copy.tag = nextName(tags, o.tag, 30, true);
    tags.add(sameCase(copy.tag));
    q.openings.push(copy);
  }
  for (const d of p.dimensions) {
    const host = made.get(d.wallId);
    if (!host) continue;
    const copy = fresh(d);
    copy.wallId = host;
    q.dimensions.push(copy);
  }
  for (const key of ["slabs", "roofs"] as const)
    for (const s of p[key]) {
      if (!moving.has(s.id)) continue;
      const copy = fresh(s);
      forget(copy);
      copy.name = nextName(names, s.name, 120);
      names.add(copy.name);
      copy.points = s.points.map(at);
      (q[key] as (typeof copy)[]).push(copy);
      created.push(copy.id);
    }
  const stairNames = new Set((q.stairs ?? []).map((s) => s.name));
  for (const stair of p.stairs ?? []) {
    if (!moving.has(stair.id)) continue;
    const copy = fresh(stair);
    forget(copy);
    copy.name = nextName(stairNames, stair.name, 120);
    stairNames.add(copy.name);
    placeStair(copy, at, (radians * 180) / Math.PI);
    if (toLevel && toLevel !== stair.levelId) {
      // The old destination may now be the floor beneath the copy.
      const { nextLevel } = computeStairRiseAndRisers(p, toLevel, copy.length);
      if (nextLevel) {
        copy.toLevelId = nextLevel.id;
        notes.add(`${copy.name} keeps its original rise. Check the connection to ${nextLevel.name}.`);
      } else {
        delete copy.toLevelId;
        copy.cutUpperSlab = false;
        notes.add(`${copy.name} has no level above it, so the copy has no upper floor cutout.`);
      }
    }
    (q.stairs ??= []).push(copy);
    created.push(copy.id);
  }
  for (const col of p.columns ?? []) {
    if (!moving.has(col.id)) continue;
    const copy = fresh(col);
    forget(copy);
    copy.name = nextName(names, col.name, 120);
    names.add(copy.name);
    copy.center = at(col.center);
    (q.columns ??= []).push(copy);
    created.push(copy.id);
  }
  for (const l of p.lines) if (moving.has(l.id)) { const copy = fresh(l); copy.a = at(l.a); copy.b = at(l.b); q.lines.push(copy); created.push(copy.id); }
  for (const e of p.polylines ?? []) if (moving.has(e.id)) { const copy = fresh(e); copy.points = e.points.map(at); (q.polylines ??= []).push(copy); created.push(copy.id); }
  for (const e of p.splines ?? []) if (moving.has(e.id)) { const copy = fresh(e); copy.controlPoints = e.controlPoints.map(at); (q.splines ??= []).push(copy); created.push(copy.id); }
  for (const i of p.blockInstances ?? []) if (moving.has(i.id)) { const copy = fresh(i); copy.at = at(i.at); copy.rotation = r6(i.rotation + (radians * 180) / Math.PI); copy.values = { ...i.values }; (q.blockInstances ??= []).push(copy); created.push(copy.id); }
  for (const c of p.circles) if (moving.has(c.id)) { const copy = fresh(c); copy.center = at(c.center); q.circles.push(copy); created.push(copy.id); }
  for (const a of p.arcs) if (moving.has(a.id)) { const copy = fresh(a); copy.center = at(a.center); copy.startAngle = a.startAngle + radians; copy.endAngle = a.endAngle + radians; q.arcs.push(copy); created.push(copy.id); }
  for (const r of p.roomTags) if (moving.has(r.id)) { const copy = fresh(r); copy.point = at(r.point); q.roomTags.push(copy); created.push(copy.id); }
  for (const g of p.grids) {
    if (!moving.has(g.id)) continue;
    if (toLevel) { notes.add("Grid lines belong to the drawing, not to a level, so they were not copied to another level."); continue; }
    if (Math.abs(Math.sin(radians)) > 1e-9) { notes.add(`${placedLabel(p, g.id)} stays square to the sheet, so it was not copied by a turn. Grid lines turn only by a half turn.`); continue; }
    const copy = fresh(g), probe = at(g.axis === "x" ? [g.position, 0] : [0, g.position]);
    copy.position = r6(probe[g.axis === "x" ? 0 : 1]);
    copy.label = nextGridLabel(labels, g.label);
    labels.add(copy.label);
    q.grids.push(copy);
    created.push(copy.id);
  }
  for (const d of p.freeDimensions ?? []) {
    if (!moving.has(d.id)) continue;
    const copy = fresh(d);
    copy.a = at(d.a);
    copy.b = at(d.b);
    for (const key of ["aRef", "bRef"] as const) {
      const ref = refsOf(copy)[key];
      if (!ref) continue;
      const mapped = made.get(ref.id);
      if (mapped) ref.id = mapped;
      else { delete refsOf(copy)[key]; notes.add(`${placedLabel(p, d.id)} was copied as fixed points, because the element it follows was not copied.`); }
    }
    q.freeDimensions = [...(q.freeDimensions ?? []), copy];
    created.push(copy.id);
  }
  for (const e of p.placedNotes ?? []) {
    if (!moving.has(e.id)) continue;
    const copy = fresh(e);
    copy.point = at(e.point);
    if (e.leaderTo) copy.leaderTo = at(e.leaderTo);
    (q.placedNotes ??= []).push(copy);
    created.push(copy.id);
  }
  return created;
}

/** The levels the selected objects that belong to a level are on (a door, window or hosted dimension has none of its own). */
export function levelsOfSelection(p: ArchitectProject, moving: ReadonlySet<string>): string[] {
  const levels = new Set<string>();
  for (const list of [p.walls, p.slabs, p.roofs, p.stairs ?? [], p.columns ?? [], p.lines, p.circles, p.arcs, p.roomTags, p.polylines ?? [], p.splines ?? [], p.blockInstances ?? [], p.freeDimensions ?? [], p.placedNotes ?? []] as { id: string; levelId: string }[][])
    for (const e of list) if (moving.has(e.id)) levels.add(e.levelId);
  return [...levels];
}
const samePoints = (a: readonly Point[], b: readonly Point[]) => a.length === b.length && a.every((pt, i) => pt[0] === b[i]![0] && pt[1] === b[i]![1]);
const sameEnds = (a: Point, b: Point, c: Point, d: Point) => (samePoints([a, b], [c, d]) || samePoints([a, b], [d, c]));
const countWords = (parts: [string, number][], plural: (kind: string) => string) => parts.map(([kind, n]) => (n === 1 ? `1 copied ${kind}` : `${n} copied ${plural(kind)}`));
/** What to tell about a copy to another level: copies that lie exactly on objects the level already holds (they are separate objects, nothing is merged), and walls whose height is not the level's. */
function levelNotes(p: ArchitectProject, q: ArchitectProject, created: readonly string[], level: { id: string; name: string; height: number }): string[] {
  const notes: string[] = [], made = new Set(created), here = <T extends { levelId: string }>(list: T[]) => list.filter((e) => e.levelId === level.id);
  const wallCopies = q.walls.filter((w) => made.has(w.id)), slabCopies = q.slabs.filter((s) => made.has(s.id)), roofCopies = q.roofs.filter((r) => made.has(r.id)), columnCopies = (q.columns ?? []).filter((c) => made.has(c.id)), lineCopies = q.lines.filter((l) => made.has(l.id));
  const wallsOn = here(p.walls), slabsOn = here(p.slabs), roofsOn = here(p.roofs), columnsOn = here(p.columns ?? []), linesOn = here(p.lines);
  const parts: [string, number][] = [
    ["wall", wallCopies.filter((w) => wallsOn.some((o) => sameEnds(w.a, w.b, o.a, o.b))).length],
    ["slab", slabCopies.filter((s) => slabsOn.some((o) => samePoints(s.points, o.points))).length],
    ["roof", roofCopies.filter((r) => roofsOn.some((o) => samePoints(r.points, o.points))).length],
    ["column", columnCopies.filter((c) => columnsOn.some((o) => samePoints([c.center], [o.center]))).length],
    ["line", lineCopies.filter((l) => linesOn.some((o) => sameEnds(l.a, l.b, o.a, o.b))).length],
  ];
  const lying = parts.filter(([, n]) => n > 0);
  if (lying.length) {
    const join = (words: string[]) => (words.length < 2 ? words.join("") : words.slice(0, -1).join(", ") + " and " + words.at(-1));
    const left = join(countWords(lying, (kind) => kind + "s")), right = join(lying.map(([kind, n]) => (n === 1 ? `a ${kind}` : `${n} ${kind}s`)));
    notes.push(`${left} ${lying.length === 1 && lying[0]![1] === 1 ? "lies" : "lie"} exactly on ${right} already on ${level.name}. They are separate objects, not merged: remove the ones you do not want before or after copying.`);
  }
  const off = wallCopies.filter((w) => w.height !== level.height);
  if (off.length) {
    const heights = [...new Set(off.map((w) => w.height))];
    notes.push(`${off.length === 1 ? "1 copied wall keeps its" : `${off.length} copied walls keep their`} height${heights.length === 1 ? ` of ${heights[0]} mm` : "s"}; ${level.name} is ${level.height} mm high. Change a wall's height in the inspector to match.`);
  }
  return notes;
}

/** A draft of the design with copies of the selected objects, placed by the plan. The originals are not touched; every copy has new ids. */
export function copySelection(p: ArchitectProject, ids: readonly string[], plan: CopyPlan): TransformResult {
  const wrong = checkCopyPlan(plan);
  if (wrong) return empty(p, [], wrong);
  const sorted = sort(p, ids, true);
  if (!sorted.moving.size) return empty(p, sorted.notes, sorted.notes.length ? "Nothing selected can be copied on its own. Select the wall that carries it as well." : "Nothing is selected that can be copied. Select something first.");
  const level = plan.kind === "level" ? p.levels.find((l) => l.id === plan.toLevelId) : undefined;
  if (plan.kind === "level") {
    if (!level) return empty(p, [], "Choose a level of the design to copy to.");
    const on = levelsOfSelection(p, sorted.moving);
    if (plan.dx === 0 && plan.dy === 0 && on.length > 0 && on.every((id) => id === level.id)) return empty(p, sorted.notes, "These objects are already on " + level.name + ": a copy with no shift would sit on top of the original. Choose another level or give a shift.");
  }
  const q = structuredClone(p), extra = new Set<string>(), created: string[] = [];
  const places: Transform[] = [];
  if (plan.kind === "level") places.push({ kind: "move", dx: plan.dx, dy: plan.dy });
  else if (plan.kind === "line") for (let k = 1; k <= plan.copies; k++) places.push({ kind: "move", dx: plan.dx * k, dy: plan.dy * k });
  else if (plan.kind === "grid") { for (let row = 0; row < plan.rows; row++) for (let column = 0; column < plan.columns; column++) if (row || column) places.push({ kind: "move", dx: plan.dx * column, dy: plan.dy * row }); }
  else for (let k = 1; k <= plan.copies; k++) places.push({ kind: "rotate", about: plan.about, degrees: plan.degrees * k });
  for (const place of places) created.push(...copyOnce(q, p, sorted, mapper(place), place.kind === "rotate" ? (place.degrees * Math.PI) / 180 : 0, extra, level?.id));
  if (!created.length) return empty(p, [...sorted.notes, ...extra], "Nothing selected could be copied: " + ([...extra].join(" ") || "no object of the selection can be copied."));
  const onLevel = level ? levelNotes(p, q, created, level) : [];
  return { draft: q, notes: [...sorted.notes, ...extra, ...onLevel, ...roomNotes(p, q, level ? [level.id] : p.walls.filter((w) => sorted.moving.has(w.id)).map((w) => w.levelId))], refusal: null, created };
}

/** The centre of the box that holds the selected objects, or null when none of them has a position (the default point to turn or scale about). */
export function selectionCentre(p: ArchitectProject, ids: readonly string[]): Point | null {
  const kinds = kindIndex(p), chosen = new Set(ids.filter((id) => kinds.has(id))), points: Point[] = [];
  for (const w of p.walls) if (chosen.has(w.id)) points.push(w.a, w.b);
  for (const s of [...p.slabs, ...p.roofs]) if (chosen.has(s.id)) points.push(...s.points);
  for (const stair of p.stairs ?? []) if (chosen.has(stair.id)) points.push(...stairFootprint(stair));
  for (const col of p.columns ?? []) if (chosen.has(col.id)) points.push(col.center);
  for (const l of p.lines) if (chosen.has(l.id)) points.push(l.a, l.b);
  for (const e of p.polylines ?? []) if (chosen.has(e.id)) points.push(...e.points);
  for (const e of p.splines ?? []) if (chosen.has(e.id)) points.push(...flattenSpline(e));
  for (const c of [...p.circles, ...p.arcs]) if (chosen.has(c.id)) points.push([c.center[0] - c.radius, c.center[1] - c.radius], [c.center[0] + c.radius, c.center[1] + c.radius]);
  for (const r of p.roomTags) if (chosen.has(r.id)) points.push(r.point);
  for (const i of p.blockInstances ?? []) if (chosen.has(i.id)) points.push(i.at);
  for (const d of p.freeDimensions ?? []) if (chosen.has(d.id)) points.push(d.a, d.b);
  for (const e of p.placedNotes ?? []) if (chosen.has(e.id)) points.push(e.point, ...(e.leaderTo ? [e.leaderTo] : []));
  if (chosen.has(SECTION_ID)) points.push(p.section.a, p.section.b);
  if (!points.length) return null;
  const xs = points.map((pt) => pt[0]), ys = points.map((pt) => pt[1]);
  return [r6((Math.min(...xs) + Math.max(...xs)) / 2), r6((Math.min(...ys) + Math.max(...ys)) / 2)];
}

const shownNumber = (value: number) => String(Math.round(value * 1000) / 1000);
/** "Move 3 walls and 2 lines by 500, 0 mm". */
export function describeTransform(what: string, t: Transform): string {
  if (t.kind === "move") return `Move ${what} by ${shownNumber(t.dx)}, ${shownNumber(t.dy)} mm`;
  if (t.kind === "rotate") return `Rotate ${what} by ${shownNumber(t.degrees)} degrees about ${shownNumber(t.about[0])}, ${shownNumber(t.about[1])}`;
  return `Scale ${what} by ${shownNumber(t.factor)} about ${shownNumber(t.about[0])}, ${shownNumber(t.about[1])}`;
}
export function describeCopy(what: string, plan: CopyPlan, levels: readonly { id: string; name: string }[] = []): string {
  if (plan.kind === "level") return `Copy ${what} to ${levels.find((l) => l.id === plan.toLevelId)?.name ?? "another level"}${plan.dx || plan.dy ? `, shifted ${shownNumber(plan.dx)}, ${shownNumber(plan.dy)} mm` : ""}`;
  if (plan.kind === "line") return `Copy ${what} ${plan.copies} ${plan.copies === 1 ? "time" : "times"}, ${shownNumber(plan.dx)}, ${shownNumber(plan.dy)} mm apart`;
  if (plan.kind === "grid") return `Copy ${what} into ${plan.columns} columns by ${plan.rows} rows, ${shownNumber(plan.dx)} by ${shownNumber(plan.dy)} mm apart`;
  return `Copy ${what} ${plan.copies} ${plan.copies === 1 ? "time" : "times"} round ${shownNumber(plan.about[0])}, ${shownNumber(plan.about[1])}, ${shownNumber(plan.degrees)} degrees apart`;
}
