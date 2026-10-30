import { revise, uuid, type ArchitectProject, type Point } from "./model.ts";
import { ATTRIBUTE_TAG, BLOCK_ATTRIBUTE_MAX, BLOCK_SCALE_MAX, BLOCK_SCALE_MIN, type BlockDefinition, type BlockInstance, type BlockMember } from "./blockSchema.ts";
import { KIND_NAMES, kindOf, type EntityKind } from "./selection.ts";

/**
 * C-10: blocks (reusable symbols), the operations. A block is defined from drafted shapes around a base point; an instance puts it on a level at a place, a turn and a scale, with attribute values
 * of its own; redefining the block changes every instance and each instance keeps the values it was given for the tags that remain; an instance can be exploded back into drafted shapes.
 * Every function returns a new design (it never changes the one it was given) that has been through `revise`, so the design's own rules and its layers' locks apply.
 */
export const blockableKinds: readonly EntityKind[] = ["line", "circle", "arc", "polyline", "spline"];
const finite = (p: readonly number[]) => p.length === 2 && p.every((x) => Number.isFinite(x));
export { attributeValue, instanceMembers, placePoint } from "./blockGeometry.ts";
import { instanceMembers } from "./blockGeometry.ts";

type Attr = { tag: string; defaultValue: string };
function checkAttributes(list: readonly Attr[]): Attr[] {
  if (list.length > BLOCK_ATTRIBUTE_MAX) throw Error(`A block can have at most ${BLOCK_ATTRIBUTE_MAX} attributes.`);
  for (const a of list) {
    if (!ATTRIBUTE_TAG.test(a.tag)) throw Error(`The attribute tag "${a.tag}" is not allowed: an attribute tag starts with a letter and holds letters, digits and underscores (at most 30).`);
    if (a.defaultValue.length > 120) throw Error("An attribute value can be at most 120 characters.");
  }
  if (new Set(list.map((a) => a.tag.toLowerCase())).size !== list.length) throw Error("A block cannot use an attribute tag twice.");
  return list.map((a) => ({ tag: a.tag, defaultValue: a.defaultValue }));
}

type Taken = { members: BlockMember[]; levelId: string; ids: Set<string> };
/** The shapes of the selected objects, relative to the base point. Refuses anything a block cannot hold, naming it. */
function take(p: ArchitectProject, ids: readonly string[], base: Point): Taken {
  if (!finite(base)) throw Error("Give the block's base point as two numbers.");
  const chosen = [...new Set(ids)].filter((id) => kindOf(p, id) !== null);
  if (!chosen.length) throw Error("Select the reference lines, circles, curves, polylines or splines to make a block of.");
  const refused = new Map<EntityKind, number>();
  for (const id of chosen) { const k = kindOf(p, id)!; if (!blockableKinds.includes(k)) refused.set(k, (refused.get(k) ?? 0) + 1); }
  if (refused.size) {
    const words = [...refused].map(([k, n]) => `${n} ${KIND_NAMES[k][n === 1 ? 0 : 1]}`).join(", ");
    throw Error(`${words} cannot be part of a block. A block holds drafted shapes only: reference lines, circles, curves, polylines and splines.`);
  }
  const at = (pt: Point): Point => [pt[0] - base[0], pt[1] - base[1]];
  const members: BlockMember[] = [], levels = new Set<string>();
  for (const id of chosen) {
    const line = p.lines.find((e) => e.id === id), circle = p.circles.find((e) => e.id === id), arc = p.arcs.find((e) => e.id === id), poly = (p.polylines ?? []).find((e) => e.id === id), spline = (p.splines ?? []).find((e) => e.id === id);
    if (line) { levels.add(line.levelId); members.push({ kind: "line", a: at(line.a), b: at(line.b) }); }
    else if (circle) { levels.add(circle.levelId); members.push({ kind: "circle", center: at(circle.center), radius: circle.radius }); }
    else if (arc) { levels.add(arc.levelId); members.push({ kind: "arc", center: at(arc.center), radius: arc.radius, startAngle: arc.startAngle, endAngle: arc.endAngle, ...(arc.clockwise === undefined ? {} : { clockwise: arc.clockwise }) }); }
    else if (poly) { levels.add(poly.levelId); members.push({ kind: "polyline", points: poly.points.map(at), closed: poly.closed }); }
    else if (spline) { levels.add(spline.levelId); members.push({ kind: "spline", controlPoints: spline.controlPoints.map(at), tolerance: spline.tolerance }); }
  }
  if (levels.size > 1) throw Error("A block is made from shapes on one level. The selection is on more than one.");
  return { members, levelId: [...levels][0]!, ids: new Set(chosen) };
}
function withoutObjects(q: ArchitectProject, ids: ReadonlySet<string>) {
  q.lines = q.lines.filter((e) => !ids.has(e.id));
  q.circles = q.circles.filter((e) => !ids.has(e.id));
  q.arcs = q.arcs.filter((e) => !ids.has(e.id));
  if (q.polylines) q.polylines = q.polylines.filter((e) => !ids.has(e.id));
  if (q.splines) q.splines = q.splines.filter((e) => !ids.has(e.id));
}
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export type DefineInput = { name: string; ids: readonly string[]; base: Point; attributes: readonly Attr[]; keepOriginals?: boolean };
/** Make a block of the selected shapes around a base point. By default the shapes are replaced by one instance at the base point, turned 0 and scaled 1, so the plan looks as it did. */
export function defineBlock(p: ArchitectProject, input: DefineInput, makeId: () => string = uuid): { project: ArchitectProject; definitionId: string; instanceId: string | null } {
  const name = input.name.trim();
  if (!name) throw Error("A block needs a name.");
  if ((p.blockDefinitions ?? []).some((d) => sameName(d.name, name))) throw Error(`There is already a block called ${name}.`);
  const attributes = checkAttributes(input.attributes), taken = take(p, input.ids, input.base);
  const q = structuredClone(p), definitionId = makeId();
  (q.blockDefinitions ??= []).push({ id: definitionId, revision: 1, name, members: taken.members, attributes });
  let instanceId: string | null = null;
  if (!input.keepOriginals) {
    const first = [...taken.ids].map((id) => (p.lines.find((e) => e.id === id) ?? p.circles.find((e) => e.id === id) ?? p.arcs.find((e) => e.id === id) ?? (p.polylines ?? []).find((e) => e.id === id) ?? (p.splines ?? []).find((e) => e.id === id)) as { layerId?: string } | undefined).find(Boolean);
    withoutObjects(q, taken.ids);
    instanceId = makeId();
    (q.blockInstances ??= []).push({ id: instanceId, revision: 1, ...(first?.layerId ? { layerId: first.layerId } : {}), levelId: taken.levelId, definitionId, at: [input.base[0], input.base[1]], rotation: 0, scale: 1, values: {} });
  }
  return { project: revise(p, q), definitionId, instanceId };
}

export type RedefineInput = { definitionId: string; ids: readonly string[]; base: Point; attributes: readonly Attr[]; keepOriginals?: boolean };
/** Replace a block's shapes and attributes: every instance draws the new shapes at its own place, keeps the values it was given for the tags that remain, and shows a new tag's default. */
export function redefineBlock(p: ArchitectProject, input: RedefineInput): ArchitectProject {
  const def = (p.blockDefinitions ?? []).find((d) => d.id === input.definitionId);
  if (!def) throw Error("That block is not in the design.");
  const attributes = checkAttributes(input.attributes), taken = take(p, input.ids, input.base);
  const q = structuredClone(p), target = q.blockDefinitions!.find((d) => d.id === input.definitionId)!;
  target.members = taken.members;
  target.attributes = attributes;
  const tags = new Set(attributes.map((a) => a.tag));
  for (const i of q.blockInstances ?? []) if (i.definitionId === input.definitionId) i.values = Object.fromEntries(Object.entries(i.values).filter(([tag]) => tags.has(tag)));
  if (!input.keepOriginals) withoutObjects(q, taken.ids);
  return revise(p, q);
}

export type InsertInput = { definitionId: string; levelId: string; at: Point; rotation?: number; scale?: number; values?: Record<string, string> };
/** Put an instance of a block on a level. */
export function insertBlock(p: ArchitectProject, input: InsertInput, makeId: () => string = uuid): { project: ArchitectProject; instanceId: string } {
  const def = (p.blockDefinitions ?? []).find((d) => d.id === input.definitionId);
  if (!def) throw Error("That block is not in the design.");
  if (!p.levels.some((l) => l.id === input.levelId)) throw Error("Choose a level of the design to put the block on.");
  if (!finite(input.at)) throw Error("Give the place of the block as two numbers.");
  const scale = input.scale ?? 1, rotation = input.rotation ?? 0;
  if (!Number.isFinite(scale) || scale < BLOCK_SCALE_MIN || scale > BLOCK_SCALE_MAX) throw Error(`The scale of a block must be between ${BLOCK_SCALE_MIN} and ${BLOCK_SCALE_MAX}.`);
  if (!Number.isFinite(rotation)) throw Error("Give the turn of the block in degrees.");
  const q = structuredClone(p), instanceId = makeId();
  (q.blockInstances ??= []).push({ id: instanceId, revision: 1, levelId: input.levelId, definitionId: def.id, at: [input.at[0], input.at[1]], rotation, scale, values: { ...(input.values ?? {}) } });
  return { project: revise(p, q), instanceId };
}

/** Give one attribute of one instance a value of its own. */
export function setBlockAttribute(p: ArchitectProject, instanceId: string, tag: string, value: string): ArchitectProject {
  const inst = (p.blockInstances ?? []).find((i) => i.id === instanceId);
  if (!inst) throw Error("That is not a block instance.");
  const def = (p.blockDefinitions ?? []).find((d) => d.id === inst.definitionId)!;
  if (!def.attributes.some((a) => a.tag === tag)) throw Error(`The block ${def.name} does not define the attribute ${tag}.`);
  if (value.length > 120) throw Error("An attribute value can be at most 120 characters.");
  const q = structuredClone(p);
  q.blockInstances!.find((i) => i.id === instanceId)!.values[tag] = value;
  return revise(p, q);
}

/** Turn an instance back into drafted shapes at its place, turn and scale (new identities, its level and layer). Its attribute values are not kept. */
export function explodeBlock(p: ArchitectProject, instanceId: string, makeId: () => string = uuid): { project: ArchitectProject; created: string[]; note: string } {
  const inst = (p.blockInstances ?? []).find((i) => i.id === instanceId);
  if (!inst) throw Error("That is not a block instance.");
  const def = (p.blockDefinitions ?? []).find((d) => d.id === inst.definitionId)!;
  const q = structuredClone(p), created: string[] = [], own = { revision: 1, levelId: inst.levelId, ...(inst.layerId ? { layerId: inst.layerId } : {}) };
  q.blockInstances = q.blockInstances!.filter((i) => i.id !== instanceId);
  for (const m of instanceMembers(def, inst)) {
    const id = makeId();
    created.push(id);
    switch (m.kind) {
      case "line": q.lines.push({ id, ...own, a: m.a, b: m.b }); break;
      case "circle": q.circles.push({ id, ...own, center: m.center, radius: m.radius }); break;
      case "arc": q.arcs.push({ id, ...own, center: m.center, radius: m.radius, startAngle: m.startAngle, endAngle: m.endAngle, clockwise: m.clockwise ?? false }); break;
      case "polyline": (q.polylines ??= []).push({ id, ...own, points: m.points, closed: m.closed }); break;
      case "spline": (q.splines ??= []).push({ id, ...own, controlPoints: m.controlPoints, tolerance: m.tolerance }); break;
    }
  }
  const values = Object.keys(inst.values).length;
  const note = `Exploded ${def.name} into ${created.length} ${created.length === 1 ? "shape" : "shapes"}.${def.attributes.length ? ` Its attribute value${values === 1 ? " was" : "s were"} not kept: drafted shapes hold no attributes.` : ""}`;
  return { project: revise(p, q), created, note };
}

/** Delete a block's definition. Refused while any instance uses it. */
export function deleteBlockDefinition(p: ArchitectProject, definitionId: string): ArchitectProject {
  const def = (p.blockDefinitions ?? []).find((d) => d.id === definitionId);
  if (!def) throw Error("That block is not in the design.");
  const uses = (p.blockInstances ?? []).filter((i) => i.definitionId === definitionId).length;
  if (uses) throw Error(`${uses} ${uses === 1 ? "instance uses" : "instances use"} the block ${def.name}: explode or delete ${uses === 1 ? "it" : "them"} first.`);
  const q = structuredClone(p);
  q.blockDefinitions = q.blockDefinitions!.filter((d) => d.id !== definitionId);
  if (!q.blockDefinitions.length) delete q.blockDefinitions;
  return revise(p, q);
}
