import type { ArchitectProject, Point } from "./model.ts";
import type { BlockDefinition, BlockInstance, BlockMember } from "./blockSchema.ts";
import { ATTRIBUTE_TAG, BLOCK_ATTRIBUTE_MAX, BLOCK_DEFINITION_MAX, BLOCK_INSTANCE_MAX, BLOCK_MEMBER_MAX } from "./blockSchema.ts";
import { curveEntities, readSpline } from "./dxfCurves.ts";
import { uniqueSafeNames } from "./dxfLayers.ts";
import type { Shift } from "./dxfOrigins.ts";

/**
 * C-10 in a DXF file.
 *
 * Out: every block definition is a BLOCK in the BLOCKS section (its shapes on layer 0, and one ATTDEF for each attribute), and every instance is an INSERT with its insertion point, its scale (the same in x
 * and y), its turn and an ATTRIB for each attribute value. The DXF's y axis points up and the design's down, so a block is written mirrored in y exactly as every other entity is, and an instance's turn is
 * written in the opposite sense. The block names are made safe for a CAD reader and kept apart without regard to case.
 * In (a file that is X-Ray's own and unchanged, the design is restored from it, blocks included; any other file): each BLOCK that an INSERT uses is read as a definition (lines, circles, arcs, polylines
 * and splines; an ATTDEF is an attribute) and each INSERT as an instance with its ATTRIB values. An INSERT with different scales in x and y, a mirrored one, one of a block the file does not define, and
 * a nested block are named and left out.
 */
type Entities = { type: string; [key: string]: any }[];

/** The DXF name of each block definition, by id. */
export function blockNames(p: Pick<ArchitectProject, "blockDefinitions">): Map<string, string> {
  const defs = p.blockDefinitions ?? [], unique = uniqueSafeNames(defs.map((d) => d.name), { reserved: ["0"] });
  return new Map(defs.map((d, i) => [d.id, unique[i]!]));
}

const TEXT_HEIGHT = 130;
const rowsOf = (...values: (string | number)[]) => values.map(String);
const deg = (radians: number) => (radians * 180) / Math.PI;
const mod360 = (degrees: number) => ((degrees % 360) + 360) % 360;
const flat = (pt: Point): Point => [pt[0], -pt[1]];

function memberEntities(def: BlockDefinition): string[] {
  const out: string[] = [], put = (...values: (string | number)[]) => out.push(...rowsOf(...values));
  const polylines: { id: string; levelId: string; points: Point[]; closed: boolean }[] = [], splines: { id: string; levelId: string; controlPoints: Point[]; tolerance: number }[] = [];
  for (const m of def.members) {
    if (m.kind === "line") put(0, "LINE", 100, "AcDbEntity", 8, "0", 100, "AcDbLine", 10, m.a[0], 20, -m.a[1], 30, 0, 11, m.b[0], 21, -m.b[1], 31, 0);
    else if (m.kind === "circle") put(0, "CIRCLE", 100, "AcDbEntity", 8, "0", 100, "AcDbCircle", 10, m.center[0], 20, -m.center[1], 30, 0, 40, m.radius);
    else if (m.kind === "arc") {
      let start = -deg(m.endAngle), end = -deg(m.startAngle);
      if (m.clockwise) [start, end] = [end, start];
      put(0, "ARC", 100, "AcDbEntity", 8, "0", 100, "AcDbCircle", 10, m.center[0], 20, -m.center[1], 30, 0, 40, m.radius, 100, "AcDbArc", 50, mod360(start), 51, mod360(end));
    } else if (m.kind === "polyline") polylines.push({ id: "m", levelId: "b", points: m.points, closed: m.closed });
    else splines.push({ id: "m", levelId: "b", controlPoints: m.controlPoints, tolerance: m.tolerance });
  }
  // The polylines and splines are written by the same code as the design's own, on a one-level stand-in at elevation 0 and layer 0.
  const stand = { levels: [{ id: "b", name: "b", elevation: 0 }], polylines, splines } as unknown as ArchitectProject;
  out.push(...curveEntities(stand, () => "0", { dx: 0, dy: 0, dz: 0 }));
  return out;
}

/** The BLOCKS section (empty when the design has no blocks). */
export function blocksSection(p: ArchitectProject): string[] {
  const defs = p.blockDefinitions ?? [];
  if (!defs.length) return [];
  const names = blockNames(p), out: string[] = rowsOf(0, "SECTION", 2, "BLOCKS");
  for (const def of defs) {
    const name = names.get(def.id)!;
    out.push(...rowsOf(0, "BLOCK", 100, "AcDbEntity", 8, "0", 100, "AcDbBlockBegin", 2, name, 70, def.attributes.length ? 2 : 0, 10, 0, 20, 0, 30, 0, 3, name, 1, ""));
    out.push(...memberEntities(def));
    def.attributes.forEach((a, k) => out.push(...rowsOf(0, "ATTDEF", 100, "AcDbEntity", 8, "0", 100, "AcDbText", 10, 0, 20, -(160 + k * 190), 30, 0, 40, TEXT_HEIGHT, 1, a.defaultValue.replace(/[\r\n]/g, " "), 100, "AcDbAttributeDefinition", 3, a.tag, 2, a.tag, 70, 0)));
    out.push(...rowsOf(0, "ENDBLK", 100, "AcDbEntity", 8, "0", 100, "AcDbBlockEnd"));
  }
  out.push(...rowsOf(0, "ENDSEC"));
  return out;
}

/** The INSERT of every instance (with its ATTRIBs), as rows for the ENTITIES section. */
export function insertEntities(p: ArchitectProject, layerFor: (id: string | undefined, level: { name: string }) => string, shift: Shift): string[] {
  const out: string[] = [], names = blockNames(p);
  for (const i of p.blockInstances ?? []) {
    const def = (p.blockDefinitions ?? []).find((d) => d.id === i.definitionId);
    if (!def) continue;
    const level = p.levels.find((l) => l.id === i.levelId)!, layer = layerFor(i.id, level), z = shift.dz + level.elevation;
    const hasAttributes = def.attributes.length > 0;
    out.push(...rowsOf(0, "INSERT", 100, "AcDbEntity", 8, layer, 100, "AcDbBlockReference", ...(hasAttributes ? [66, 1] : []), 2, names.get(def.id)!, 10, shift.dx + i.at[0], 20, shift.dy - i.at[1], 30, z, 41, i.scale, 42, i.scale, 43, i.scale, 50, mod360(-i.rotation)));
    if (hasAttributes) {
      def.attributes.forEach((a, k) => {
        const value = (i.values[a.tag] ?? a.defaultValue).replace(/[\r\n]/g, " ");
        out.push(...rowsOf(0, "ATTRIB", 100, "AcDbEntity", 8, layer, 100, "AcDbText", 10, shift.dx + i.at[0], 20, shift.dy - (i.at[1] + 160 + k * 190), 30, z, 40, TEXT_HEIGHT, 1, value, 100, "AcDbAttribute", 2, a.tag, 70, 0));
      });
      out.push(...rowsOf(0, "SEQEND", 100, "AcDbEntity", 8, layer));
    }
  }
  return out;
}

// ---- in ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------

/** The ATTRIB values of each INSERT of the ENTITIES section, in the order the INSERTs appear: the parser does not keep them. */
export function readInsertAttributes(text: string): Record<string, string>[] {
  const rows = text.replace(/\r/g, "").split("\n"), out: Record<string, string>[] = [];
  let inEntities = false, current: Record<string, string> | null = null, tag: string | null = null, value: string | null = null, reading: "none" | "attrib" = "none";
  const close = () => { if (reading === "attrib" && current && tag !== null) current[tag] = value ?? ""; tag = null; value = null; };
  for (let i = 0; i + 1 < rows.length; i += 2) {
    const code = rows[i]!.trim(), v = rows[i + 1]!;
    if (code === "0" && v === "SECTION" && rows[i + 2]?.trim() === "2" && rows[i + 3] === "ENTITIES") { inEntities = true; continue; }
    if (!inEntities) continue;
    if (code === "0") {
      close();
      if (v === "ENDSEC") break;
      if (v === "INSERT") { current = {}; out.push(current); reading = "none"; }
      else if (v === "ATTRIB") reading = "attrib";
      else reading = "none";
    } else if (reading === "attrib") {
      if (code === "2") tag = v;
      else if (code === "1") value = v;
    }
  }
  return out;
}

export type BlockImport = {
  definitions: BlockDefinition[];
  instances: (BlockInstance & { dxfLayer: unknown })[];
  warnings: string[];
};
type Ctx = { factor: number; pt: (v: { x: number; y: number }) => Point; newId: () => string; levelId: string };

function readMembers(entities: Entities, base: Point, ctx: Ctx, warnings: Set<string>): { members: BlockMember[]; attributes: { tag: string; defaultValue: string }[] } {
  const members: BlockMember[] = [], attributes: { tag: string; defaultValue: string }[] = [];
  const rel = (v: { x: number; y: number }): Point => { const a = ctx.pt(v); return [a[0] - base[0], a[1] - base[1]]; };
  for (const e of entities) {
    if (e.type === "LINE") { const [a, b] = e.vertices ?? []; if (a && b) members.push({ kind: "line", a: rel(a), b: rel(b) }); }
    else if (e.type === "CIRCLE") members.push({ kind: "circle", center: rel(e.center), radius: e.radius * ctx.factor });
    else if (e.type === "ARC") members.push({ kind: "arc", center: rel(e.center), radius: e.radius * ctx.factor, startAngle: -e.endAngle, endAngle: -e.startAngle, clockwise: false });
    else if (e.type === "LWPOLYLINE" || e.type === "POLYLINE") {
      if (e.vertices?.some((v: any) => v.bulge)) { warnings.add("Bulged polylines inside a block were left out; explode these curves in CAD before importing."); continue; }
      const points = (e.vertices ?? []).map(rel);
      if (points.length >= 2) members.push({ kind: "polyline", points, closed: Boolean(e.shape) && points.length >= 3 });
    } else if (e.type === "SPLINE") {
      const curve = readSpline(e as never, ctx.factor);
      if (typeof curve === "string") warnings.add(curve);
      else { const points = curve.map((c) => [c[0] - base[0], c[1] - base[1]] as Point); if (points.length >= 2) members.push({ kind: "polyline", points, closed: false }); }
    } else if (e.type === "ATTDEF") {
      if (typeof e.tag === "string" && ATTRIBUTE_TAG.test(e.tag) && attributes.length < BLOCK_ATTRIBUTE_MAX && !attributes.some((a) => a.tag.toLowerCase() === e.tag.toLowerCase())) attributes.push({ tag: e.tag, defaultValue: String(e.text ?? "").slice(0, 120) });
      else warnings.add(`An attribute of a block (${String(e.tag ?? "no tag")}) was left out: a tag starts with a letter, holds letters, digits and underscores, and is used once.`);
    } else if (e.type === "INSERT") warnings.add("A block inside a block was left out: blocks are read one level deep.");
    else warnings.add(`${e.type} entities inside a block are not drafted shapes and were left out.`);
  }
  return { members: members.slice(0, BLOCK_MEMBER_MAX), attributes };
}

/**
 * The blocks of a parsed drawing: a definition for each BLOCK an INSERT uses (named as the file names it, made unique without regard to case), and an instance for each INSERT it can hold.
 * The INSERT points are returned in the file's design coordinates (the caller moves them back with the shapes when the drawing lies far from the origin).
 */
export function readDxfBlocks(doc: { blocks?: Record<string, { name?: string; position?: { x: number; y: number }; entities?: Entities }>; entities: Entities }, attributes: Record<string, string>[], ctx: Ctx): BlockImport {
  const warnings = new Set<string>(), definitions = new Map<string, BlockDefinition>(), instances: BlockImport["instances"] = [];
  const inserts = doc.entities.filter((e) => e.type === "INSERT");
  inserts.forEach((e, index) => {
    const name = String(e.name ?? ""), block = doc.blocks?.[name];
    if (!block || name.startsWith("*")) { warnings.add(`An INSERT of ${name || "a block with no name"} was left out: the file does not define a block of that name.`); return; }
    const sx = Number(e.xScale ?? 1), sy = Number(e.yScale ?? 1), sz = Number(e.zScale ?? sx);
    if (!(sx > 0 && sy > 0)) { warnings.add(`An INSERT of ${name} was left out: a mirrored block (a negative scale) is not read.`); return; }
    if (Math.abs(sx - sy) > 1e-9 * Math.max(1, sx) || (e.zScale !== undefined && Math.abs(sz - sx) > 1e-9 * Math.max(1, sx))) { warnings.add(`An INSERT of ${name} was left out: it has different scales in x and y, which a block instance does not hold (one scale).`); return; }
    let def = definitions.get(name);
    if (!def) {
      const base = ctx.pt(block.position ?? { x: 0, y: 0 });
      const read = readMembers(block.entities ?? [], base, ctx, warnings);
      if (!read.members.length) { warnings.add(`An INSERT of ${name} was left out: the block holds no drafted shapes.`); return; }
      if (definitions.size >= BLOCK_DEFINITION_MAX) { warnings.add(`More than ${BLOCK_DEFINITION_MAX} blocks: the rest were left out.`); return; }
      const taken = [...definitions.values()].map((d) => d.name.toLowerCase());
      let unique = name, n = 1;
      while (taken.includes(unique.toLowerCase())) unique = `${name}_${++n}`;
      def = { id: ctx.newId(), revision: 1, name: unique.slice(0, 60), members: read.members, attributes: read.attributes };
      definitions.set(name, def);
    }
    if (instances.length >= BLOCK_INSTANCE_MAX) { warnings.add(`More than ${BLOCK_INSTANCE_MAX} block instances: the rest were left out.`); return; }
    const values: Record<string, string> = {}, mine = attributes[index] ?? {};
    for (const a of def.attributes) if (mine[a.tag] !== undefined) values[a.tag] = mine[a.tag]!.slice(0, 120);
    const at = ctx.pt(e.position);
    const rotation = mod360(-(Number(e.rotation ?? 0)));
    instances.push({ id: ctx.newId(), revision: 1, levelId: ctx.levelId, definitionId: def.id, at, rotation: Math.round(rotation * 1e6) / 1e6, scale: Math.min(1000, Math.max(0.001, sx)), values, dxfLayer: e.layer });
  });
  if (definitions.size) warnings.add(`Blocks were read: ${definitions.size} ${definitions.size === 1 ? "block" : "blocks"} and ${instances.length} ${instances.length === 1 ? "instance" : "instances"}. Nested blocks, mirrored or unevenly scaled INSERTs and entities that are not drafted shapes are left out.`);
  return { definitions: [...definitions.values()], instances, warnings: [...warnings] };
}
