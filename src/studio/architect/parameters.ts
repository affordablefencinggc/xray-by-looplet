import { defaultLayers, newWall, revise, uuid, type ArchitectProject, type Point } from "./model.ts";
import { PARAMETER_LIMIT, PARAMETER_MAX, PARAMETER_MIN, PARAMETER_NAME, CONSTRAINT_LIMIT, drivenWalls, parameterNamed, rectangleCorners, relationPhrase, relationSense, settleFormulas, type Constraint, type RectangleConstraint, type WallRelation } from "./parameterSchema.ts";
import { formulaNames } from "./parameterFormulas.ts";
import { unusedBoundaryName } from "./entityNames.ts";

/**
 * C-11: the operations on parameters and the constraints they drive. Each returns a new design that has been through `revise` (so locked layers and the design's own rules apply) and never changes the one it was given.
 * Changing a parameter regenerates every wall that depends on it, and the floor slab and roof of every rectangle room that carries them, in the same step; the step is refused, in a sentence naming what would not fit, when a door
 * or window would no longer sit within its wall.
 */
export { parameterNamed };
const mm = (n: number) => `${Math.round(n * 100) / 100} mm`;
/** The farthest a point of a design can lie from its origin along either axis, in millimetres: model.ts holds every point of a design from -1,000,000 to 1,000,000 (parametersLimit.test.ts holds this number to the schema's). */
const COORDINATE_LIMIT = 1_000_000;
const grouped = (n: number) => (Math.round(n * 100) / 100).toLocaleString("en-AU");

function checkName(name: string) {
  if (!PARAMETER_NAME.test(name)) throw Error(`The parameter name "${name}" is not allowed: a name starts with a letter and holds letters, digits and underscores (at most 30).`);
}
function checkValue(name: string, value: number) {
  if (!Number.isFinite(value) || value < PARAMETER_MIN || value > PARAMETER_MAX) throw Error(`${name} must be a number of millimetres from ${PARAMETER_MIN} to ${PARAMETER_MAX.toLocaleString("en-AU")}.`);
}
/**
 * Work out the parameters that have formulas, then set every constrained wall to the geometry its constraint gives (a room's floor slab and roof are put on its corners by `revise`, which settles every constraint:
 * parameterSchema.ts settleConstraints). A formula that cannot be worked out is thrown as its sentence.
 */
function regenerate(q: ArchitectProject) {
  settleFormulas(q);
  for (const [wallId, d] of drivenWalls(q)) {
    const w = q.walls.find((x) => x.id === wallId)!;
    w.a = d.a;
    w.b = d.b;
  }
}
/**
 * A wall a parameter, a formula or a relation has driven past the coordinate limit would be refused by `revise` with the schema's own error list ("too_big at walls.7.b.0 (maximum 1000000) ... and 8 more"). Say instead
 * what the step was, which wall would pass the limit, where it would end up and what the limit is. It refuses exactly what the schema would refuse (the same comparison), so nothing is accepted or refused that was not before.
 */
function refuseBeyondLimit(q: ArchitectProject, because: string, advice: string) {
  for (const w of q.walls)
    for (const [end, point] of [["start", w.a], ["end", w.b]] as const)
      for (const [axis, value] of [["x", point[0]], ["y", point[1]]] as const)
        if (Math.abs(value) > COORDINATE_LIMIT) throw Error(`${because} would put the ${end} of ${w.name} at ${axis} = ${grouped(value)} mm, past the ${grouped(COORDINATE_LIMIT)} mm a design can reach from its origin. ${advice}`);
}
/** A door or window that would no longer sit within its wall once the walls are regenerated, named. */
function refuseDisplacedOpenings(q: ArchitectProject, because: string) {
  for (const o of q.openings) {
    const w = q.walls.find((x) => x.id === o.wallId);
    if (!w) continue;
    const length = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    if (o.offset - o.width / 2 < -0.001 || o.offset + o.width / 2 > length + 0.001)
      throw Error(`${because} would put ${o.tag} outside ${w.name}: it needs the wall from ${mm(o.offset - o.width / 2)} to ${mm(o.offset + o.width / 2)} and the wall would be ${mm(length)} long. Move or narrow ${o.tag} first.`);
  }
}
/** The parameters a constraint uses, in the order it names them. */
export const constraintParams = (c: Constraint): string[] => (c.kind === "rectangle" ? [c.widthParam, c.depthParam] : c.kind === "wallLength" ? [c.lengthParam] : c.kind === "wallRelation" ? [] : [c.distanceParam]);
/** The parameters whose formulas use a parameter, by name. */
export function formulaUsers(p: ArchitectProject, name: string): string[] {
  return (p.parameters ?? []).filter((x) => x.formula !== undefined && formulaNames(x.formula).some((n) => n.toLowerCase() === name.toLowerCase())).map((x) => x.name);
}
/** How many constraints use a parameter. */
export function parameterUse(p: ArchitectProject, name: string): number {
  return (p.constraints ?? []).filter((c) => constraintParams(c).some((n) => n.toLowerCase() === name.toLowerCase())).length;
}
/** The constraint that drives a wall, if one does. */
export const constraintOn = (p: ArchitectProject, wallId: string): Constraint | undefined => (p.constraints ?? []).find((c) => (c.kind === "rectangle" ? c.wallIds.includes(wallId) : c.wallId === wallId));
/** The room that carries a floor slab or a roof, if one does. */
export const roomOf = (p: ArchitectProject, outlineId: string): RectangleConstraint | undefined => (p.constraints ?? []).find((c): c is RectangleConstraint => c.kind === "rectangle" && (c.slabId === outlineId || c.roofId === outlineId));
const carried = (c: RectangleConstraint) => [c.slabId && "floor slab", c.roofId && "roof"].filter(Boolean).join(" and ");
/** A constraint in words: "a rectangle room: Width by Depth", "a rectangle room: Width by Depth, with its floor slab and roof", "an offset wall: Gap to the left". */
/** A wall's name in a description of a constraint, from the design when it is given. */
const wallName = (p: ArchitectProject | undefined, id: string) => p?.walls.find((w) => w.id === id)?.name ?? "a wall";
export const describeConstraint = (c: Constraint, p?: ArchitectProject) => (c.kind === "rectangle" ? `a rectangle room: ${c.widthParam} by ${c.depthParam}${carried(c) ? `, with its ${carried(c)}` : ""}` : c.kind === "wallLength" ? `a wall length: ${c.lengthParam}` : c.kind === "wallRelation" ? `a wall relation: ${wallName(p, c.wallId)} ${relationPhrase(c, wallName(p, c.baseWallId))}` : `an offset wall: ${c.distanceParam} to the ${c.side}`);

export function addParameter(p: ArchitectProject, name: string, value: number, makeId: () => string = uuid): ArchitectProject {
  const n = name.trim();
  checkName(n);
  checkValue(n, value);
  if (parameterNamed(p, n)) throw Error(`There is already a parameter called ${n}.`);
  if ((p.parameters ?? []).length >= PARAMETER_LIMIT) throw Error(`A design can have at most ${PARAMETER_LIMIT} parameters.`);
  const q = structuredClone(p);
  (q.parameters ??= []).push({ id: makeId(), revision: 1, name: n, value });
  return revise(p, q);
}
/** Give a parameter another value: every wall it drives is regenerated in the same step. */
export function setParameter(p: ArchitectProject, name: string, value: number): ArchitectProject {
  const param = parameterNamed(p, name.trim());
  if (!param) throw Error(`There is no parameter called ${name.trim()}.`);
  if (param.formula !== undefined) throw Error(`${param.name} is worked out from "${param.formula}": change the parameters it uses, or take its formula off to type a value.`);
  checkValue(param.name, value);
  const q = structuredClone(p);
  q.parameters!.find((x) => x.id === param.id)!.value = value;
  regenerate(q);
  const because = `Making ${param.name} ${mm(value)}`;
  refuseBeyondLimit(q, because, `Choose a smaller ${param.name}.`);
  refuseDisplacedOpenings(q, because);
  return revise(p, q);
}
export function deleteParameter(p: ArchitectProject, name: string): ArchitectProject {
  const param = parameterNamed(p, name.trim());
  if (!param) throw Error(`There is no parameter called ${name.trim()}.`);
  const users = formulaUsers(p, param.name);
  if (users.length) throw Error(`${param.name} is used by the formula of ${users.join(", ").replace(/, ([^,]*)$/, " and $1")}: change or take off ${users.length === 1 ? "that formula" : "those formulas"} first.`);
  const uses = parameterUse(p, param.name);
  if (uses) throw Error(`${param.name} drives ${uses} ${uses === 1 ? "constraint" : "constraints"}: remove ${uses === 1 ? "it" : "them"} first.`);
  const q = structuredClone(p);
  q.parameters = q.parameters!.filter((x) => x.id !== param.id);
  if (!q.parameters.length) delete q.parameters;
  return revise(p, q);
}
/** A new parameter that is a formula of other parameters: its value is what the formula gives (the text is refused, in a sentence, when it is not a formula, uses a name that is not a parameter or gives a value outside 1 to 1,000,000 mm). */
export function addFormulaParameter(p: ArchitectProject, name: string, formula: string, makeId: () => string = uuid): ArchitectProject {
  const n = name.trim(), f = formula.trim();
  checkName(n);
  if (!f) throw Error("Give the formula of the new parameter.");
  if (parameterNamed(p, n)) throw Error(`There is already a parameter called ${n}.`);
  if ((p.parameters ?? []).length >= PARAMETER_LIMIT) throw Error(`A design can have at most ${PARAMETER_LIMIT} parameters.`);
  const q = structuredClone(p);
  // The value is a placeholder until the formula is worked out: settleFormulas puts what it gives in its place.
  (q.parameters ??= []).push({ id: makeId(), revision: 1, name: n, value: PARAMETER_MIN, formula: f });
  settleFormulas(q);
  return revise(p, q);
}
/**
 * Give a parameter a formula, or (with an empty text or null) take its formula off: it keeps the value it has now, as a plain number. Everything that depends on the parameter follows in the same step; a formula that is refused
 * (not a formula, an unknown name, a circle, a value out of range) or that would put a door or window outside its wall changes nothing.
 */
export function setParameterFormula(p: ArchitectProject, name: string, text: string | null): ArchitectProject {
  const param = parameterNamed(p, name.trim());
  if (!param) throw Error(`There is no parameter called ${name.trim()}.`);
  const formula = (text ?? "").trim(), q = structuredClone(p), target = q.parameters!.find((x) => x.id === param.id)!;
  if (!formula) {
    if (target.formula === undefined) throw Error(`${param.name} has no formula to take off.`);
    delete target.formula;
    return revise(p, q);
  }
  target.formula = formula;
  regenerate(q);
  const because = `Giving ${param.name} the formula ${formula}`;
  refuseBeyondLimit(q, because, "Change the formula or the parameters it uses.");
  refuseDisplacedOpenings(q, because);
  return revise(p, q);
}
/** The parameter a constraint is to use: an existing one as it stands (so two rooms can share a width), or a new one with the value given. */
function parameterFor(q: ArchitectProject, name: string, value: number, makeId: () => string): string {
  const n = name.trim();
  checkName(n);
  const existing = parameterNamed(q, n);
  if (existing) return existing.name;
  checkValue(n, value);
  if ((q.parameters ?? []).length >= PARAMETER_LIMIT) throw Error(`A design can have at most ${PARAMETER_LIMIT} parameters.`);
  (q.parameters ??= []).push({ id: makeId(), revision: 1, name: n, value });
  return n;
}

export type RoomInput = { levelId: string; origin: Point; widthName: string; width: number; depthName: string; depth: number };
/** Four walls in a rectangle at the origin, whose width and depth are parameters. An existing parameter is used as it is (its value, not the one given). */
export function addRectangleRoom(p: ArchitectProject, input: RoomInput, makeId: () => string = uuid): { project: ArchitectProject; constraintId: string; wallIds: string[] } {
  if (!p.levels.some((l) => l.id === input.levelId)) throw Error("Choose a level of the design to put the room on.");
  if (input.origin.length !== 2 || !input.origin.every(Number.isFinite)) throw Error("Give the room's corner as two numbers.");
  if (input.widthName.trim().toLowerCase() === input.depthName.trim().toLowerCase()) throw Error("The width and the depth need two different parameters.");
  if ((p.constraints ?? []).length >= CONSTRAINT_LIMIT) throw Error(`A design can have at most ${CONSTRAINT_LIMIT} constraints.`);
  const q = structuredClone(p);
  const widthParam = parameterFor(q, input.widthName, input.width, makeId), depthParam = parameterFor(q, input.depthName, input.depth, makeId);
  const wallIds: string[] = [];
  for (let i = 0; i < 4; i++) {
    const w = newWall(q, input.levelId, [0, 0], [1, 0], defaultLayers());
    w.id = makeId();
    q.walls.push(w);
    wallIds.push(w.id);
  }
  const constraintId = makeId();
  (q.constraints ??= []).push({ id: constraintId, revision: 1, kind: "rectangle", levelId: input.levelId, origin: [input.origin[0], input.origin[1]], widthParam, depthParam, wallIds: wallIds as [string, string, string, string] });
  regenerate(q);
  refuseBeyondLimit(q, `Making the room ${widthParam} by ${depthParam}`, "Choose a smaller width or depth, or a corner nearer the origin.");
  return { project: revise(p, q), constraintId, wallIds };
}

export type OffsetInput = { baseWallId: string; distanceName: string; distance: number; side: "left" | "right" };
/** A new wall parallel to a base wall at the distance a parameter gives, on its left or right as seen on the plan from the base wall's start to its end. */
export function addOffsetWall(p: ArchitectProject, input: OffsetInput, makeId: () => string = uuid): { project: ArchitectProject; wallId: string; constraintId: string } {
  const base = p.walls.find((w) => w.id === input.baseWallId);
  if (!base) throw Error("Select the wall to offset from.");
  if (input.side !== "left" && input.side !== "right") throw Error("Choose the left or the right of the base wall.");
  if ((p.constraints ?? []).length >= CONSTRAINT_LIMIT) throw Error(`A design can have at most ${CONSTRAINT_LIMIT} constraints.`);
  const q = structuredClone(p);
  const distanceParam = parameterFor(q, input.distanceName, input.distance, makeId);
  const wall = newWall(q, base.levelId, [0, 0], [1, 0], base.layers.map((l) => ({ ...structuredClone(l), id: makeId() })));
  wall.id = makeId();
  wall.height = base.height;
  q.walls.push(wall);
  const constraintId = makeId();
  (q.constraints ??= []).push({ id: constraintId, revision: 1, kind: "offsetWall", levelId: base.levelId, baseWallId: base.id, wallId: wall.id, distanceParam, side: input.side });
  regenerate(q);
  refuseBeyondLimit(q, `Making ${distanceParam} ${mm(parameterNamed(q, distanceParam)!.value)}`, "Choose a smaller distance.");
  return { project: revise(p, q), wallId: wall.id, constraintId };
}
export type WallLengthInput = { wallId: string; lengthName: string; length: number };
/** A parameter drives the length of an existing wall (the wall's start and direction stay). An existing parameter is used as it stands, so the wall takes its value; a new one starts with the value given. */
export function addWallLength(p: ArchitectProject, input: WallLengthInput, makeId: () => string = uuid): { project: ArchitectProject; constraintId: string } {
  const w = p.walls.find((x) => x.id === input.wallId);
  if (!w) throw Error("Select the wall whose length the parameter is to drive.");
  const driver = constraintOn(p, w.id);
  if (driver) throw Error(`${w.name} is already driven by ${describeConstraint(driver)}: remove that constraint first.`);
  if ((p.constraints ?? []).length >= CONSTRAINT_LIMIT) throw Error(`A design can have at most ${CONSTRAINT_LIMIT} constraints.`);
  const q = structuredClone(p);
  const lengthParam = parameterFor(q, input.lengthName, input.length, makeId);
  const constraintId = makeId();
  (q.constraints ??= []).push({ id: constraintId, revision: 1, kind: "wallLength", levelId: w.levelId, wallId: w.id, lengthParam });
  regenerate(q);
  const because = `Making ${lengthParam} ${mm(parameterNamed(q, lengthParam)!.value)}`;
  refuseBeyondLimit(q, because, `Choose a smaller ${lengthParam}.`);
  refuseDisplacedOpenings(q, because);
  return { project: revise(p, q), constraintId };
}
export type RoomOutlineKind = "slab" | "roof";
const outlineWord = (kind: RoomOutlineKind) => (kind === "slab" ? "floor slab" : "roof");
function roomIn(p: ArchitectProject, constraintId: string): RectangleConstraint {
  const c = (p.constraints ?? []).find((x) => x.id === constraintId);
  if (!c || c.kind !== "rectangle") throw Error("That rectangle room is not in the design.");
  return c;
}
/**
 * A floor slab or a roof for a rectangle room: a new one lying on the room's four corners (a slab with the drawing tools' own defaults, 150 mm of concrete; a roof with theirs, 450 mm eaves, 22.5 degrees on every edge, at the
 * level's height), bound to the room so that it follows the room when a parameter changes. Only the outline is the room's: eaves, pitches, thickness and material stay the slab's and the roof's own.
 */
export function addRoomOutline(p: ArchitectProject, constraintId: string, kind: RoomOutlineKind, makeId: () => string = uuid): { project: ArchitectProject; id: string } {
  const room = roomIn(p, constraintId);
  if (kind === "slab" ? room.slabId : room.roofId) throw Error(`This room already has its ${outlineWord(kind)}: release it first to give the room another.`);
  const level = p.levels.find((l) => l.id === room.levelId);
  if (!level) throw Error("The room's level is not in the design.");
  const q = structuredClone(p), qroom = roomIn(q, constraintId);
  const width = parameterNamed(q, qroom.widthParam), depth = parameterNamed(q, qroom.depthParam);
  if (!width || !depth) throw Error(`A constraint uses the parameter ${!width ? qroom.widthParam : qroom.depthParam}, which is not in the design.`);
  const points = rectangleCorners(qroom, width.value, depth.value), id = makeId();
  const base = { id, revision: 1, levelId: qroom.levelId, name: unusedBoundaryName(q, kind), points };
  if (kind === "slab") {
    q.slabs.push({ ...base, thickness: 150, offset: 0, material: "Concrete" });
    qroom.slabId = id;
  } else {
    q.roofs.push({ ...base, offset: level.height, eaves: 450, fasciaHeight: 140, fasciaThickness: 20, gutterEnabled: true, gutterWidth: 125, gutterDepth: 90, gutterThickness: 1.2, edges: points.map(() => ({ pitch: 22.5, gable: false })) });
    qroom.roofId = id;
  }
  return { project: revise(p, q), id };
}
/** Let go of a room's floor slab or roof: it stays where it is, as an ordinary slab or roof that can be edited freely. */
export function releaseRoomOutline(p: ArchitectProject, constraintId: string, kind: RoomOutlineKind): ArchitectProject {
  const room = roomIn(p, constraintId);
  if (!(kind === "slab" ? room.slabId : room.roofId)) throw Error(`This room has no ${outlineWord(kind)} to release.`);
  const q = structuredClone(p), qroom = roomIn(q, constraintId);
  if (kind === "slab") delete qroom.slabId;
  else delete qroom.roofId;
  return revise(p, q);
}
export type WallRelationInput = { wallId: string; baseWallId: string; relation: WallRelation; end?: "a" | "b"; baseEnd?: "a" | "b" };
/** Whether a wall depends, through the constraints that drive it (an offset or a relation from a base wall, and that wall's own, and so on), on another wall. */
function dependsOn(p: ArchitectProject, wallId: string, targetId: string, seen = new Set<string>()): boolean {
  if (seen.has(wallId)) return false;
  seen.add(wallId);
  for (const c of p.constraints ?? []) {
    if ((c.kind !== "offsetWall" && c.kind !== "wallRelation") || c.wallId !== wallId) continue;
    if (c.baseWallId === targetId || dependsOn(p, c.baseWallId, targetId, seen)) return true;
  }
  return false;
}
/**
 * Keep a wall in a relation to another wall (its base wall): parallel or perpendicular (the wall keeps its start and its length and runs the way round it ran when the relation was made), the same length (it keeps its start and
 * direction), or joined (one end of it on one end of the base wall, its other end its own). The wall is put where the relation says in the same step, and the step is refused, in a sentence, when it is already driven, is on
 * another level, would depend on itself through the base wall, or would put a door or window outside it.
 */
export function addWallRelation(p: ArchitectProject, input: WallRelationInput, makeId: () => string = uuid): { project: ArchitectProject; constraintId: string } {
  const w = p.walls.find((x) => x.id === input.wallId);
  if (!w) throw Error("Select the wall that is to be kept in a relation.");
  const base = p.walls.find((x) => x.id === input.baseWallId);
  if (!base) throw Error("Choose the wall it is to be related to.");
  if (w.id === base.id) throw Error("A wall cannot be related to itself.");
  if (w.levelId !== base.levelId) throw Error(`${base.name} is on another level than ${w.name}: a relation is between two walls of one level.`);
  const driver = constraintOn(p, w.id);
  if (driver) throw Error(`${w.name} is already driven by ${describeConstraint(driver, p)}: remove that constraint first.`);
  if (!(["parallel", "perpendicular", "equalLength", "joined"] as const).includes(input.relation)) throw Error("Choose parallel, perpendicular, the same length or joined.");
  if (input.relation === "joined" && (!input.end || !input.baseEnd)) throw Error("Choose which end of each wall is to be joined.");
  if ((p.constraints ?? []).length >= CONSTRAINT_LIMIT) throw Error(`A design can have at most ${CONSTRAINT_LIMIT} constraints.`);
  if (dependsOn(p, base.id, w.id)) throw Error(`${w.name} cannot be kept in a relation to ${base.name}: ${base.name} already depends on ${w.name}, and they would depend on each other in a circle.`);
  const q = structuredClone(p), constraintId = makeId();
  const sensed = input.relation === "parallel" || input.relation === "perpendicular";
  (q.constraints ??= []).push({
    id: constraintId, revision: 1, kind: "wallRelation", relation: input.relation, levelId: w.levelId, wallId: w.id, baseWallId: base.id,
    ...(sensed ? { sense: relationSense(input.relation as "parallel" | "perpendicular", w, base) } : {}),
    ...(input.relation === "joined" ? { end: input.end, baseEnd: input.baseEnd } : {}),
  });
  regenerate(q);
  const because = `Keeping ${w.name} ${relationPhrase(q.constraints[q.constraints.length - 1] as Extract<Constraint, { kind: "wallRelation" }>, base.name)}`;
  refuseBeyondLimit(q, because, "Choose another wall or another relation.");
  refuseDisplacedOpenings(q, because);
  return { project: revise(p, q), constraintId };
}
/** Free the walls a constraint drives: they stay where they are, as ordinary walls. */
export function removeConstraint(p: ArchitectProject, constraintId: string): ArchitectProject {
  if (!(p.constraints ?? []).some((c) => c.id === constraintId)) throw Error("That constraint is not in the design.");
  const q = structuredClone(p);
  q.constraints = q.constraints!.filter((c) => c.id !== constraintId);
  if (!q.constraints.length) delete q.constraints;
  return revise(p, q);
}
