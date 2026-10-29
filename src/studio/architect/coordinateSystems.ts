import { z } from "zod";
import type { ArchitectProject, Point } from "./model.ts";

/**
 * C-05: coordinate systems. The design is drawn in millimetres from its own origin: x runs east and y runs south (down the plan), and a point may be at most a kilometre from it.
 *
 * - The project origin says where the design's (0, 0) is in the world: an easting and a northing in metres (a survey grid such as MGA) and a height in metres. It does not turn the design:
 *   the design's x axis is east. With it set, a DXF is written in those world coordinates, and a DXF whose drawing is far from the origin is brought back to the origin on import with
 *   the project origin set to where it was, so the drawing returns to the same place.
 * - A local origin is a named user coordinate system: a point of the design, and the direction of its x axis in degrees anticlockwise on the plan. Its coordinates (u, v) are in millimetres
 *   with v up the plan (north), as in CAD. It is written to a DXF as a UCS.
 * Conversions are plain arithmetic on doubles: the world frame holds metres to better than a micrometre and the design and local frames millimetres to better than a nanometre.
 */
const world = z.number().finite().min(-1e8).max(1e8), height = z.number().finite().min(-1e5).max(1e5), design = z.number().finite().min(-1e6).max(1e6);
export const MAX_LOCAL_ORIGINS = 50;
export const MAX_ORIGIN_NAME = 60;

export const projectOriginSchema = z.object({ easting: world, northing: world, height }).strict();
export const localOriginSchema = z
  .object({ id: z.string().min(1).max(100), name: z.string().trim().min(1).max(MAX_ORIGIN_NAME), x: design, y: design, rotation: z.number().finite().min(-360).max(360) })
  .strict();
export const coordinateSystemsSchema = z.object({ project: projectOriginSchema.optional(), local: z.array(localOriginSchema).max(MAX_LOCAL_ORIGINS) }).strict();
export type ProjectOrigin = z.infer<typeof projectOriginSchema>;
export type LocalOrigin = z.infer<typeof localOriginSchema>;

export const projectOriginOf = (p: Pick<ArchitectProject, "coordinateSystems">): ProjectOrigin | undefined => p.coordinateSystems?.project;
export const localOriginsOf = (p: Pick<ArchitectProject, "coordinateSystems">): LocalOrigin[] => p.coordinateSystems?.local ?? [];

// ---- conversions -------------------------------------------------------------------------------------------------------------------------------------------------------------

/** Sine and cosine of an angle in degrees, exact at the quarter turns (so a 90 degree origin has no 1e-17 left over). */
export function trig(degrees: number): { c: number; s: number } {
  const turns = ((degrees % 360) + 360) % 360;
  if (turns === 0) return { c: 1, s: 0 };
  if (turns === 90) return { c: 0, s: 1 };
  if (turns === 180) return { c: -1, s: 0 };
  if (turns === 270) return { c: 0, s: -1 };
  const a = (degrees * Math.PI) / 180;
  return { c: Math.cos(a), s: Math.sin(a) };
}

/** A design point (millimetres) in the world: metres east and north. */
export const toWorld = (origin: ProjectOrigin, [x, y]: Point): { easting: number; northing: number } => ({ easting: origin.easting + x / 1000, northing: origin.northing - y / 1000 });
/** The design point (millimetres) at a world position (metres). */
export const fromWorld = (origin: ProjectOrigin, easting: number, northing: number): Point => [(easting - origin.easting) * 1000, (origin.northing - northing) * 1000];

/** A design point in a local origin: millimetres along its x axis (u) and its y axis (v, up the plan). */
export function toLocal(o: LocalOrigin, [x, y]: Point): { u: number; v: number } {
  const dx = x - o.x, dy = o.y - y, { c, s } = trig(o.rotation);
  return { u: dx * c + dy * s + 0, v: -dx * s + dy * c + 0 }; // + 0 turns a -0 into 0
}
/** The design point (millimetres) at the coordinates (u, v) of a local origin. */
export function fromLocal(o: LocalOrigin, u: number, v: number): Point {
  const { c, s } = trig(o.rotation);
  return [o.x + (u * c - v * s) + 0, o.y - (u * s + v * c) + 0];
}

// ---- validation and changes --------------------------------------------------------------------------------------------------------------------------------------------------

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The names and ids of the local origins are each used once (a name without regard to case). */
export function validateCoordinateSystems(p: Pick<ArchitectProject, "coordinateSystems">): void {
  const local = localOriginsOf(p);
  if (new Set(local.map((o) => o.id)).size !== local.length) throw Error("Local origin identities must be unique.");
  if (new Set(local.map((o) => o.name.trim().toLowerCase())).size !== local.length) throw Error("Local origin names must be unique.");
}

/** A number the person typed: finite and within the limits, with a sentence that says which and how far. */
function number(label: string, value: unknown, min: number, max: number, unit: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw Error(`${label} must be a number.`);
  if (value < min || value > max) throw Error(`${label} must be between ${min.toLocaleString("en-AU")} and ${max.toLocaleString("en-AU")} ${unit}.`);
  return value;
}
/** Drop the table when it holds nothing, so a design that never used coordinate systems is stored as it always was. */
function tidy(p: ArchitectProject): ArchitectProject {
  if (p.coordinateSystems && !p.coordinateSystems.project && !p.coordinateSystems.local.length) delete p.coordinateSystems;
  return p;
}
const edit = (p: ArchitectProject, change: (systems: { project?: ProjectOrigin; local: LocalOrigin[] }) => void): ArchitectProject => {
  const q = structuredClone(p), systems = q.coordinateSystems ?? { local: [] };
  change(systems);
  q.coordinateSystems = systems;
  return tidy(q);
};
function checkName(p: ArchitectProject, name: string, except?: string): string {
  const clean = name.trim();
  if (!clean) throw Error("Give the local origin a name.");
  if (clean.length > MAX_ORIGIN_NAME) throw Error(`A local origin name is at most ${MAX_ORIGIN_NAME} characters.`);
  if (localOriginsOf(p).some((o) => o.id !== except && sameName(o.name, clean))) throw Error(`A local origin called "${clean}" already exists.`);
  return clean;
}

export function setProjectOrigin(p: ArchitectProject, origin: { easting: number; northing: number; height: number }): ArchitectProject {
  const next: ProjectOrigin = {
    easting: number("Easting", origin.easting, -1e8, 1e8, "metres"),
    northing: number("Northing", origin.northing, -1e8, 1e8, "metres"),
    height: number("Height", origin.height, -1e5, 1e5, "metres"),
  };
  return edit(p, (systems) => { systems.project = next; });
}
export const clearProjectOrigin = (p: ArchitectProject): ArchitectProject => edit(p, (systems) => { delete systems.project; });

export function addLocalOrigin(p: ArchitectProject, name: string, x: number, y: number, rotation: number, makeId: () => string = () => globalThis.crypto.randomUUID()): { draft: ArchitectProject; originId: string } {
  if (localOriginsOf(p).length >= MAX_LOCAL_ORIGINS) throw Error(`A design has at most ${MAX_LOCAL_ORIGINS} local origins.`);
  const origin: LocalOrigin = {
    id: makeId(),
    name: checkName(p, name),
    x: number("X", x, -1e6, 1e6, "mm"),
    y: number("Y", y, -1e6, 1e6, "mm"),
    rotation: number("Rotation", rotation, -360, 360, "degrees"),
  };
  return { draft: edit(p, (systems) => { systems.local.push(origin); }), originId: origin.id };
}
export function updateLocalOrigin(p: ArchitectProject, id: string, change: Partial<Pick<LocalOrigin, "name" | "x" | "y" | "rotation">>): ArchitectProject {
  const found = localOriginsOf(p).find((o) => o.id === id);
  if (!found) throw Error("That local origin is not in the design.");
  const next: LocalOrigin = {
    ...found,
    name: change.name === undefined ? found.name : checkName(p, change.name, id),
    x: change.x === undefined ? found.x : number("X", change.x, -1e6, 1e6, "mm"),
    y: change.y === undefined ? found.y : number("Y", change.y, -1e6, 1e6, "mm"),
    rotation: change.rotation === undefined ? found.rotation : number("Rotation", change.rotation, -360, 360, "degrees"),
  };
  return edit(p, (systems) => { systems.local = systems.local.map((o) => (o.id === id ? next : o)); });
}
export function removeLocalOrigin(p: ArchitectProject, id: string): ArchitectProject {
  if (!localOriginsOf(p).some((o) => o.id === id)) throw Error("That local origin is not in the design.");
  return edit(p, (systems) => { systems.local = systems.local.filter((o) => o.id !== id); });
}

// ---- what the cursor readout shows -----------------------------------------------------------------------------------------------------------------------------------------

/** A number for the readout without a minus sign on a zero: a point on an axis reads 0.0, not -0.0. */
const fixed = (value: number, digits: number) => {
  const text = value.toFixed(digits);
  return /^-0(\.0+)?$/.test(text) ? text.slice(1) : text;
};
export type ReadoutLine = { id: "design" | "world" | "local"; label: string; text: string };
/** The cursor in each system that applies: always the design, the world when the project origin is set, and the local origin picked for the readout. */
export function cursorReadout(p: ArchitectProject, cursor: Point, localId?: string): ReadoutLine[] {
  const lines: ReadoutLine[] = [{ id: "design", label: "Design", text: `X ${cursor[0].toFixed(1)} · Y ${cursor[1].toFixed(1)} mm` }];
  const origin = projectOriginOf(p), local = localOriginsOf(p).find((o) => o.id === localId);
  if (origin) {
    const w = toWorld(origin, cursor);
    lines.push({ id: "world", label: "World", text: `E ${fixed(w.easting, 3)} · N ${fixed(w.northing, 3)} m` });
  }
  if (local) {
    const l = toLocal(local, cursor);
    lines.push({ id: "local", label: local.name, text: `U ${fixed(l.u, 1)} · V ${fixed(l.v, 1)} mm` });
  }
  return lines;
}
