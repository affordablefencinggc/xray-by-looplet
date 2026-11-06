import { z } from "zod";
import type { Point } from "./model.ts";
import { FORMULA_MAX_LENGTH, workOutFormulas } from "./parameterFormulas.ts";

/**
 * C-11: named driving dimensions (parameters) and the constraints that let them drive walls. Three cases are constrained, and only these:
 *  - a rectangle room: four walls whose corners are the origin, the origin moved along +X by the width parameter, along +Y by the depth parameter too, and back (wall 1 runs origin -> +width, wall 2 on to +depth,
 *    wall 3 back to x = origin, wall 4 home);
 *  - an offset wall: a wall that runs parallel to a base wall at the distance a parameter gives, on its left or its right as seen on the plan looking from the base wall's start to its end, with the same ends along it.
 *  - a wall length: an existing wall whose length is a parameter. Its start and its direction stay as they are (it can be moved or turned); its end is the start moved along that direction by the length.
 * A rectangle room can also carry its floor slab and its roof (`slabId`, `roofId`): their outline is the room's four corners, the same rectangle the walls' centre lines make (as the demonstration's slab and roof lie on its walls),
 * so they follow the room when a parameter changes. The roof's eaves, pitches and the slab's thickness stay their own.
 * A parameter may be a formula of other parameters instead of a number (`formula`, see parameterFormulas.ts): its stored value is what the formula gives, worked out again, in dependency order, whenever a parameter it uses changes (settleFormulas),
 * so everything a constraint drives follows in the same step; a stored value that is not what its formula gives is refused.
 * Both fields of a design (parameters, constraints) are optional, with one rule each (validateParameters); a design without them is exactly what it was. A constraint always holds: the stored walls (and a room's slab and roof) are
 * the regenerated ones, so a driven wall cannot be edited by its ends, nor a driven slab or roof by its points, only by changing a parameter (or removing the constraint, or releasing the slab or roof from the room).
 */
export const PARAMETER_NAME = /^[A-Za-z][A-Za-z0-9_]{0,29}$/;
export const PARAMETER_MIN = 1, PARAMETER_MAX = 1_000_000, PARAMETER_LIMIT = 100, CONSTRAINT_LIMIT = 200;

const id = z.string().min(1).max(100);
const point = z.tuple([z.number().finite().min(-1e8).max(1e8), z.number().finite().min(-1e8).max(1e8)]);
const base = { id, revision: z.number().int().positive() };

export const parameterSchema = z
  .object({
    ...base,
    name: z.string().regex(PARAMETER_NAME, "A parameter name starts with a letter and holds letters, digits and underscores (at most 30)."),
    value: z.number().finite().min(PARAMETER_MIN).max(PARAMETER_MAX),
    /** An expression of other parameters (millimetres): when there is one, `value` is what it gives. */
    formula: z.string().min(1).max(FORMULA_MAX_LENGTH).optional(),
  })
  .strict();
export type Parameter = z.infer<typeof parameterSchema>;

export const constraintSchema = z.discriminatedUnion("kind", [
  z
    .object({ ...base, kind: z.literal("rectangle"), levelId: id, origin: point, widthParam: z.string().min(1).max(30), depthParam: z.string().min(1).max(30), wallIds: z.tuple([id, id, id, id]), slabId: id.optional(), roofId: id.optional() })
    .strict(),
  z
    .object({ ...base, kind: z.literal("offsetWall"), levelId: id, baseWallId: id, wallId: id, distanceParam: z.string().min(1).max(30), side: z.enum(["left", "right"]) })
    .strict(),
  z
    .object({ ...base, kind: z.literal("wallLength"), levelId: id, wallId: id, lengthParam: z.string().min(1).max(30) })
    .strict(),
]);
export type Constraint = z.infer<typeof constraintSchema>;

type Outline = { id: string; name: string; levelId: string; points: Point[] };
type Host = { parameters?: Parameter[]; constraints?: Constraint[]; walls: { id: string; name: string; levelId: string; a: Point; b: Point }[]; slabs?: Outline[]; roofs?: Outline[] };
export type RectangleConstraint = Extract<Constraint, { kind: "rectangle" }>;
const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const parameterNamed = (p: Pick<Host, "parameters">, name: string) => (p.parameters ?? []).find((x) => sameName(x.name, name));
/** The four corners of a rectangle room, in the order its walls take them. */
export const rectangleCorners = (c: RectangleConstraint, width: number, depth: number): Point[] => {
  const [x, y] = c.origin;
  return [[x, y], [x + width, y], [x + width, y + depth], [x, y + depth]];
};

/**
 * Work out the value of every parameter that has a formula, in dependency order, and store it. Throws the sentence for a formula that is not one, uses a name that is not a parameter, is part of a circle, divides by zero or gives a
 * value outside a parameter's range; the parameters are then left as they were.
 */
export function settleFormulas(p: { parameters?: Parameter[] }): void {
  const params = p.parameters ?? [];
  if (!params.some((x) => x.formula !== undefined)) return;
  const worked = workOutFormulas(params, { min: PARAMETER_MIN, max: PARAMETER_MAX });
  for (const x of params) if (x.formula !== undefined) x.value = worked.get(x.name.toLowerCase())!;
}

export type Driven = { a: Point; b: Point; by: Constraint };
/** The geometry every constrained wall has to have, by wall id. Throws the sentence for a constraint that cannot be worked out (a missing parameter or wall, a loop of offsets). */
export function drivenWalls(p: Host): Map<string, Driven> {
  const out = new Map<string, Driven>();
  const wall = (wallId: string, why: string) => { const w = p.walls.find((x) => x.id === wallId); if (!w) throw Error(`${why} refers to a wall that is not in the design.`); return w; };
  const value = (name: string) => { const v = parameterNamed(p, name); if (!v) throw Error(`A constraint uses the parameter ${name}, which is not in the design.`); return v.value; };
  let pending = [...(p.constraints ?? [])];
  while (pending.length) {
    const next: Constraint[] = [];
    for (const c of pending) {
      if (c.kind === "rectangle") {
        const corners = rectangleCorners(c, value(c.widthParam), value(c.depthParam));
        c.wallIds.forEach((wallId, i) => { wall(wallId, "A rectangle room"); out.set(wallId, { a: corners[i]!, b: corners[(i + 1) % 4]!, by: c }); });
      } else if (c.kind === "wallLength") {
        // Its own stored start and direction, and the parameter's length: nothing else it depends on.
        const w = wall(c.wallId, "A wall length"), dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], len = Math.hypot(dx, dy);
        if (len < 1) throw Error(`${w.name} must be at least 1 mm long to be driven by a length: a shorter wall has no direction.`);
        const d = value(c.lengthParam);
        out.set(c.wallId, { a: [w.a[0], w.a[1]], b: [w.a[0] + (dx / len) * d, w.a[1] + (dy / len) * d], by: c });
      } else {
        wall(c.wallId, "An offset wall");
        const baseWall = wall(c.baseWallId, "An offset wall");
        // The base wall may itself be driven: it has to be worked out first.
        if ((p.constraints ?? []).some((o) => o !== c && ((o.kind === "rectangle" && o.wallIds.includes(c.baseWallId)) || (o.kind !== "rectangle" && o.wallId === c.baseWallId))) && !out.has(c.baseWallId)) { next.push(c); continue; }
        const from = out.get(c.baseWallId) ?? baseWall, dx = from.b[0] - from.a[0], dy = from.b[1] - from.a[1], len = Math.hypot(dx, dy);
        if (len < 1) throw Error("An offset wall needs a base wall of at least 1 mm.");
        const d = value(c.distanceParam), s = c.side === "left" ? 1 : -1, nx = (s * dy) / len, ny = (-s * dx) / len;
        out.set(c.wallId, { a: [from.a[0] + nx * d, from.a[1] + ny * d], b: [from.b[0] + nx * d, from.b[1] + ny * d], by: c });
      }
    }
    if (next.length === pending.length) throw Error("Offset walls depend on each other in a circle.");
    pending = next;
  }
  return out;
}

export type DrivenOutline = { points: Point[]; by: RectangleConstraint; what: "slab" | "roof" };
/**
 * The outline a rectangle room's floor slab and roof have to have, by slab or roof id: the room's four corners. Throws the sentence for a room whose parameter is missing. A slab or roof the room names but the design no
 * longer has is not looked at here (validateParameters says so; settleConstraints lets go of it first).
 */
export function drivenOutlines(p: Host): Map<string, DrivenOutline> {
  const out = new Map<string, DrivenOutline>();
  for (const c of p.constraints ?? []) {
    if (c.kind !== "rectangle" || (!c.slabId && !c.roofId)) continue;
    const width = parameterNamed(p, c.widthParam), depth = parameterNamed(p, c.depthParam);
    if (!width || !depth) throw Error(`A constraint uses the parameter ${!width ? c.widthParam : c.depthParam}, which is not in the design.`);
    const corners = rectangleCorners(c, width.value, depth.value);
    if (c.slabId) out.set(c.slabId, { points: corners.map((pt) => [pt[0], pt[1]] as Point), by: c, what: "slab" });
    if (c.roofId) out.set(c.roofId, { points: corners.map((pt) => [pt[0], pt[1]] as Point), by: c, what: "roof" });
  }
  return out;
}
const near = (a: Point, b: Point) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
const sameOutline = (a: Point[], b: Point[]) => a.length === b.length && a.every((pt, i) => near(pt, b[i]!));
const outlineOf = (p: Host, id: string, what: "slab" | "roof") => (what === "slab" ? p.slabs : p.roofs)?.find((x) => x.id === id);
const describe = (c: Constraint) => (c.kind === "rectangle" ? `the parameters ${c.widthParam} and ${c.depthParam}` : c.kind === "wallLength" ? `the wall length ${c.lengthParam}` : `the parameter ${c.distanceParam}`);

/** The rules between records: unique parameter names, constraints that refer to what exists, a wall driven once, and every driven wall exactly where its constraint puts it. */
export function validateParameters(p: Host): void {
  const params = p.parameters ?? [], cons = p.constraints ?? [];
  if (new Set(params.map((x) => x.id)).size !== params.length) throw Error("A parameter identity is repeated.");
  if (new Set(params.map((x) => x.name.toLowerCase())).size !== params.length) throw Error("Parameter names must be unique.");
  if (new Set(cons.map((c) => c.id)).size !== cons.length) throw Error("A constraint identity is repeated.");
  // A parameter with a formula holds exactly what the formula gives.
  if (params.some((x) => x.formula !== undefined)) {
    const worked = workOutFormulas(params, { min: PARAMETER_MIN, max: PARAMETER_MAX });
    for (const x of params) {
      const want = x.formula === undefined ? undefined : worked.get(x.name.toLowerCase())!;
      if (want !== undefined && Math.abs(want - x.value) > 1e-6) throw Error(`${x.name} is worked out from "${x.formula}" and must be ${Math.round(want * 100) / 100} mm; it is stored as ${Math.round(x.value * 100) / 100} mm.`);
    }
  }
  const driven = new Map<string, string>();
  for (const c of cons) {
    const ids = c.kind === "rectangle" ? c.wallIds : [c.wallId];
    for (const wallId of ids) {
      const w = p.walls.find((x) => x.id === wallId);
      if (!w) throw Error("A constraint refers to a wall that is not in the design.");
      if (w.levelId !== c.levelId) throw Error(`${w.name} is not on the level of the constraint that drives it.`);
      if (driven.has(wallId)) throw Error(`${w.name} is driven by two constraints.`);
      driven.set(wallId, c.id);
    }
    if (c.kind === "rectangle" && new Set(c.wallIds).size !== 4) throw Error("A rectangle room needs four different walls.");
    if (c.kind === "offsetWall" && c.baseWallId === c.wallId) throw Error("A wall cannot be offset from itself.");
  }
  for (const [wallId, d] of drivenWalls(p)) {
    const w = p.walls.find((x) => x.id === wallId)!;
    if (!near(w.a, d.a) || !near(w.b, d.b)) throw Error(drivenSentence(w.name, d.by));
  }
  // A room's floor slab and roof: they exist, are on the room's level, belong to one room, and lie on its four corners.
  const bound = new Set<string>();
  for (const c of cons) {
    if (c.kind !== "rectangle") continue;
    for (const [outlineId, what] of [[c.slabId, "slab"], [c.roofId, "roof"]] as const) {
      if (!outlineId) continue;
      const o = outlineOf(p, outlineId, what);
      if (!o) throw Error(`A rectangle room refers to a ${what} that is not in the design.`);
      if (o.levelId !== c.levelId) throw Error(`${o.name} is not on the level of the room that drives it.`);
      if (bound.has(outlineId)) throw Error(`${o.name} is driven by two rooms.`);
      bound.add(outlineId);
    }
  }
  for (const [outlineId, d] of drivenOutlines(p)) {
    const o = outlineOf(p, outlineId, d.what)!;
    if (!sameOutline(o.points, d.points)) throw Error(drivenOutlineSentence(o.name, d.what, d.by));
  }
}

/** Take out the constraints that refer to a wall that is going: the other walls they drove become ordinary walls. */
export function withoutConstraintsOn<T extends { constraints?: Constraint[] }>(q: T, gone: ReadonlySet<string>): T {
  if (!q.constraints) return q;
  q.constraints = q.constraints.filter((c) => !(c.kind === "rectangle" ? c.wallIds.some((w) => gone.has(w)) : c.kind === "offsetWall" ? gone.has(c.wallId) || gone.has(c.baseWallId) : gone.has(c.wallId)));
  // A room that stays and loses its floor slab or its roof (deleted) simply has none any more.
  for (const c of q.constraints) {
    if (c.kind !== "rectangle") continue;
    if (c.slabId && gone.has(c.slabId)) delete c.slabId;
    if (c.roofId && gone.has(c.roofId)) delete c.roofId;
  }
  if (!q.constraints.length) delete q.constraints;
  return q;
}

const drivenOutlineSentence = (name: string, what: "slab" | "roof", by: Constraint) => `${name} is driven by ${describe(by)}: its outline cannot be changed directly. Change the parameter, or release the ${what} from the room to edit it freely.`;
const drivenSentence = (wallName: string, by: Constraint) => `${wallName} is driven by ${describe(by)}: its ${by.kind === "wallLength" ? "length" : "ends"} cannot be changed directly. Change the parameter, or remove the constraint to edit the wall freely.`;
/**
 * Make a draft of a design consistent with its constraints before it is checked: a driven wall whose ends were typed, moved or turned in the draft is refused (the sentence names the parameters), and a driven wall that only
 * lies where it does because something it depends on changed (its base wall moved, a parameter was set) is put where its constraint says.
 */
export function settleConstraints(previous: Host, draft: Host): void {
  // The values of the formulas first, so that what a constraint drives is worked out from them.
  settleFormulas(draft);
  if (!draft.constraints?.length) return;
  // A room whose floor slab or roof is gone from the draft (deleted by any route) has none any more.
  for (const c of draft.constraints) {
    if (c.kind !== "rectangle") continue;
    if (c.slabId && !outlineOf(draft, c.slabId, "slab")) delete c.slabId;
    if (c.roofId && !outlineOf(draft, c.roofId, "roof")) delete c.roofId;
  }
  for (const [wallId, d] of drivenWalls(draft)) {
    const w = draft.walls.find((x) => x.id === wallId)!;
    if (near(w.a, d.a) && near(w.b, d.b)) continue;
    const was = previous.walls.find((x) => x.id === wallId);
    if (was && (!near(was.a, w.a) || !near(was.b, w.b))) throw Error(drivenSentence(w.name, d.by));
    w.a = d.a;
    w.b = d.b;
  }
  // The same for the slab and the roof of a room: an outline edited in the draft is refused, one that only lies where it does because a parameter changed is put on the corners.
  for (const [outlineId, d] of drivenOutlines(draft)) {
    const o = outlineOf(draft, outlineId, d.what)!;
    if (sameOutline(o.points, d.points)) continue;
    const was = outlineOf(previous, outlineId, d.what);
    if (was && !sameOutline(was.points, o.points)) throw Error(drivenOutlineSentence(o.name, d.what, d.by));
    o.points = d.points;
  }
}
