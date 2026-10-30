import { MAX_LOCAL_ORIGINS, MAX_ORIGIN_NAME, localOriginsOf, projectOriginOf, trig, type LocalOrigin } from "./coordinateSystems.ts";
import { uniqueSafeNames } from "./dxfLayers.ts";
import type { ArchitectProject, Point } from "./model.ts";

/**
 * C-05: the project origin and the local origins in a DXF file.
 *
 * Out: with a project origin the drawing is written in world coordinates (the file's millimetres are the world's metres times 1000, east for X and north for Y, and the height in Z); without one it is
 * written as it always was. Each local origin is written as a named UCS (the DXF's user coordinate system).
 * In: a UCS becomes a local origin, and a drawing that lies farther from the origin than a design can reach (a survey DXF: a kilometre is the most) is brought back to the origin with the project
 * origin set to where it was, so that exporting it again puts every object back at the coordinates it came in at.
 */

/** Millimetres added to a design point when it is written: east to X, north to the file's Y (which is dy minus the design's y), and up to Z. All zero without a project origin. */
export type Shift = { dx: number; dy: number; dz: number };
export function dxfShift(p: Pick<ArchitectProject, "coordinateSystems">): Shift {
  const origin = projectOriginOf(p);
  return origin ? { dx: origin.easting * 1000, dy: origin.northing * 1000, dz: origin.height * 1000 } : { dx: 0, dy: 0, dz: 0 };
}

/** The UCS table of the file: one named coordinate system for each local origin, or nothing when there are none. */
export function ucsTable(p: ArchitectProject, shift: Shift): string[] {
  const local = localOriginsOf(p);
  if (!local.length) return [];
  const names = uniqueSafeNames(local.map((o) => o.name));
  return [
    "0", "TABLE", "2", "UCS", "100", "AcDbSymbolTable", "70", String(local.length),
    ...local.flatMap((o, i) => {
      const { c, s } = trig(o.rotation);
      return ["0", "UCS", "100", "AcDbSymbolTableRecord", "100", "AcDbUCSTableRecord", "2", names[i]!, "70", "0",
        "10", String(shift.dx + o.x), "20", String(shift.dy - o.y), "30", String(shift.dz),
        "11", String(c), "21", String(s), "31", "0", "12", String(-s), "22", String(c), "32", "0"];
    }),
    "0", "ENDTAB",
  ];
}

export type DxfUcs = { name: string; origin: [number, number]; xaxis: [number, number] };
/** The UCS table of a DXF file, read from its text: each record's name, origin (groups 10, 20) and x axis direction (groups 11, 21). */
export function readDxfUcsTable(text: string): DxfUcs[] {
  const rows = text.split(/\r\n|\r|\n/), out: DxfUcs[] = [];
  let inTable = false, tableNext = false, current: { name?: string; origin: [number, number]; xaxis: [number, number] } | null = null;
  const finish = () => {
    if (current?.name !== undefined) out.push({ name: current.name, origin: current.origin, xaxis: current.xaxis });
    current = null;
  };
  for (let i = 0; i + 1 < rows.length; i += 2) {
    const code = rows[i]!.trim(), value = rows[i + 1]!.trim();
    if (tableNext) {
      inTable = code === "2" && value === "UCS";
      tableNext = false;
      continue;
    }
    if (code === "0") {
      finish();
      if (value === "TABLE") tableNext = true;
      else if (value === "ENDTAB" || value === "ENDSEC") inTable = false;
      else if (value === "UCS" && inTable) current = { origin: [0, 0], xaxis: [1, 0] };
      continue;
    }
    if (!inTable || !current) continue;
    const number = Number(value);
    if (code === "2") current.name = value;
    else if (code === "10" && Number.isFinite(number)) current.origin[0] = number;
    else if (code === "20" && Number.isFinite(number)) current.origin[1] = number;
    else if (code === "11" && Number.isFinite(number)) current.xaxis[0] = number;
    else if (code === "21" && Number.isFinite(number)) current.xaxis[1] = number;
  }
  finish();
  return out;
}

/** How far from the origin a design point may be, in millimetres (the bound the design's schema holds). */
export const DESIGN_REACH = 1e6;

export type Rebase = { easting: number; northing: number; moveX: number; moveY: number };
/**
 * When any of the points (design millimetres, as read from the file) is beyond the design's reach: the project origin, in whole metres, that brings the drawing back to the origin with every
 * coordinate non-negative (the drawing hangs from the top left like one drawn there), and the move in millimetres that does it. Null when the drawing is within reach.
 */
export function rebaseFor(points: readonly Point[]): Rebase | null {
  if (!points.length || points.every(([x, y]) => Math.abs(x) <= DESIGN_REACH && Math.abs(y) <= DESIGN_REACH)) return null;
  const minX = Math.min(...points.map((q) => q[0])), minY = Math.min(...points.map((q) => q[1]));
  const easting = Math.floor(minX / 1000), northing = Math.ceil(-minY / 1000);
  return { easting, northing, moveX: -easting * 1000, moveY: northing * 1000 };
}

/** The local origins for the UCS records of a file: positions moved with the drawing, at most MAX_LOCAL_ORIGINS, names made fit to hold; `skipped` counts the records left out. */
export function localOriginsFromUcs(records: readonly DxfUcs[], factor: number, move: { moveX: number; moveY: number }, makeId: () => string): { origins: LocalOrigin[]; skipped: number } {
  const origins: LocalOrigin[] = [], taken = new Set<string>();
  let skipped = 0;
  for (const record of records) {
    const name = record.name.trim().slice(0, MAX_ORIGIN_NAME).trim();
    // "*ACTIVE" and "*NO NAME" are CAD's own, not a coordinate system a person made.
    if (!name || name.startsWith("*") || taken.has(name.toLowerCase()) || origins.length >= MAX_LOCAL_ORIGINS) {
      skipped++;
      continue;
    }
    const x = record.origin[0] * factor + move.moveX, y = -record.origin[1] * factor + move.moveY;
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > DESIGN_REACH || Math.abs(y) > DESIGN_REACH) {
      skipped++;
      continue;
    }
    const degrees = (Math.atan2(record.xaxis[1], record.xaxis[0]) * 180) / Math.PI;
    taken.add(name.toLowerCase());
    origins.push({ id: makeId(), name, x, y, rotation: Number.isFinite(degrees) ? Math.round(degrees * 1e9) / 1e9 : 0 });
  }
  return { origins, skipped };
}
