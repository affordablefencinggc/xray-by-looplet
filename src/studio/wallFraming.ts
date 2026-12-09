// Wall framing list: studs, plates, noggins and fixings for the walls a user measured, plus one pooled stock order.
// The arithmetic and the cut optimiser live in Python (engine/python/xray/assemblies.py and orders.py), reached through
// /api/wall-framing. This file holds what the browser and the server both need: the request/response shapes, picking walls out of
// the takeoff, the client call, and the CSV. It is a recipe estimate for ordering discussion and never enters a quote or a total.
import { safeErrorText } from "../lib/credentialShapes.ts";
import { z } from "zod";
import type { TakeoffMeasurement } from "./takeoffItems.ts";

/** Spreadsheet-safe local CSV encoding; the source takeoff helper is intentionally private. */
function csvCell(value: unknown): string {
  let text = String(value ?? "");
  if (/^[\s]*[=+@'-]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export const WALL_FRAMING_REQUEST_SCHEMA = "xray.wall-framing-request/v2";
export const WALL_FRAMING_RESPONSE_SCHEMA = "xray.wall-framing/v2";
export const MAX_FRAMING_WALLS = 500;
export const MIN_WALL_LENGTH_M = 0.1;           // shorter than this has no room for two studs and a noggin

/** The builder's rule, shown before calculating. The Python side owns it and a test keeps the two equal. */
export const STUD_SIZES = [
  { id: "90x45", label: "90 × 45 mm", centreMm: 600, thicknessMm: 45, depthMm: 90, plateWidthMm: 140 },
  { id: "70x35", label: "70 × 35 mm", centreMm: 450, thicknessMm: 35, depthMm: 70, plateWidthMm: 120 },
] as const;
export type StudSizeId = (typeof STUD_SIZES)[number]["id"];

/** One door, window or carport-size opening in a wall: where it starts along the wall (m), how wide, head and sill height above the floor, jack studs each side. */
export const requestOpeningSchema = z
  .object({
    label: z.string().min(1).max(80),
    atM: z.number().finite().min(0).max(200),
    widthM: z.number().finite().min(0.3).max(12),
    headM: z.number().finite().min(0.6).max(6),
    sillM: z.number().finite().min(0).max(6),
    jacksPerSide: z.number().int().min(1).max(3),
  })
  .strict();

export const wallFramingRequestSchema = z
  .object({
    schema: z.literal(WALL_FRAMING_REQUEST_SCHEMA),
    walls: z
      .array(
        z
          .object({
            id: z.string().min(1).max(160),
            label: z.string().min(1).max(200),
            lengthM: z.number().finite().min(MIN_WALL_LENGTH_M).max(200),
            /** The display plate width; inferred from source thickness with a 140 mm (90x45) or 120 mm (70x35) minimum for staggered walls, or stud depth (90/70 mm) for single-plate drawing-schedule framing. */
            frameDepthM: z.number().finite().min(0.07).max(0.5),
            /** The ends of this wall that turn a corner (each carries the corner studs). */
            corners: z.array(z.enum(["start", "end"])).max(2).optional(),
            /** Where other walls join this one, in metres along it. */
            junctions: z.array(z.number().finite().min(0).max(200)).max(50).optional(),
            openings: z.array(requestOpeningSchema).max(50).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(MAX_FRAMING_WALLS),
    heightM: z.number().finite().min(1.8).max(6),
    studSize: z.enum(["90x45", "70x35"]),
    /** Optional framing plate style: defaults to "staggered" (140/120 mm plate); "single" follows an explicit 90/70 mm drawing wall schedule. */
    plateStyle: z.enum(["staggered", "single"]).optional(),
    // These settings are locked user rules unless plateStyle is explicitly "single" from a drawing wall schedule.
    doubleTopPlate: z.literal(true),
    staggerStuds: z.boolean(),
    staggerNoggings: z.literal(true),
    noggingRows: z.number().int().min(0).max(4),
    kerfM: z.number().finite().min(0).max(0.01),
    cornerStuds: z.number().int().min(0).max(6).optional(),
    junctionStuds: z.number().int().min(0).max(6).optional(),
  })
  .strict()
  .superRefine((request, context) => {
    const isSingle = request.plateStyle === "single";
    if (!isSingle && request.staggerStuds !== true) {
      context.addIssue({
        code: "custom",
        path: ["staggerStuds"],
        message: "Staggered stud rows are a fixed framing rule unless following a single-plate drawing wall schedule.",
      });
    }
    const studEntry = STUD_SIZES.find((entry) => entry.id === request.studSize)!;
    const minimumPlateWidthM = (isSingle ? studEntry.depthMm : studEntry.plateWidthMm) / 1000;
    request.walls.forEach((wall, index) => {
      if (wall.frameDepthM + 1e-9 < minimumPlateWidthM) {
        context.addIssue({
          code: "custom",
          path: ["walls", index, "frameDepthM"],
          message: `${request.studSize} ${isSingle ? "single-plate walls" : "staggered rows"} require an inferred plate at least ${minimumPlateWidthM * 1000} mm wide.`,
        });
      }
    });
  });
export type WallFramingRequest = z.infer<typeof wallFramingRequestSchema>;

const row = z
  .object({
    item: z.string(),
    qty: z.number(),
    unit: z.string(),
    formula: z.string(),
    tier: z.enum(["reconciled", "single-source", "needs-human"]),
    /** The running tags of the parts counted in this row, e.g. "s1-s16" (empty when none). */
    ids: z.string(),
  })
  .strict();

const openingSchema = z
  .object({
    label: z.string(),
    atM: z.number(),
    widthM: z.number(),
    headM: z.number(),
    sillM: z.number(),
    jacksPerSide: z.number().int().min(1).max(3),
  })
  .strict();

/** One generated part: a running tag, what it is, and where it sits on its wall (x along the wall, z up from the underside of the studs). */
const partSchema = z
  .object({
    id: z.string(),
    kind: z.enum(["stud", "corner", "junction", "king", "jack", "crip_over", "crip_under", "sill", "lintel", "plate", "noggin", "fixing"]),
    face: z.enum(["near", "far", "both"]),
    x0M: z.number(),
    x1M: z.number(),
    z0M: z.number(),
    z1M: z.number(),
    lengthM: z.number(),
    fixings: z.tuple([z.string(), z.string()]).optional(),
    opening: z.string().optional(),
    sku: z.string().optional(),
    depthM: z.number().optional(),
    engineered: z.boolean().optional(),
  })
  .strict();

export const wallFramingResultSchema = z
  .object({
    schema: z.literal(WALL_FRAMING_RESPONSE_SCHEMA),
    status: z.literal("recipe-estimate"),
    recipe: z
      .object({
        name: z.string(),
        defaultsDate: z.string(),
        heightM: z.number(),
        studSize: z.enum(["90x45", "70x35"]),
        studCentreM: z.number(),
        studThicknessM: z.number(),
        centreRule: z.string(),
        plateStyle: z.enum(["staggered", "single"]).optional(),
        doubleTopPlate: z.literal(true),
        staggerStuds: z.boolean(),
        staggerNoggings: z.literal(true),
        noggingRows: z.number().int(),
        kerfM: z.number(),
        stockLengthsM: z.array(z.number()),
        cornerStuds: z.number().int(),
        junctionStuds: z.number().int(),
        fullHeightStudsPerSide: z.number().int(),
      })
      .strict(),
    /** The tag prefix of each kind of part (stud s, jack jk, noggin n, fixing f…). */
    tags: z.record(z.string(), z.string()),
    walls: z.array(
      z
        .object({
          id: z.string(),
          label: z.string(),
          lengthM: z.number(),
          frameDepthM: z.number(),
          corners: z.array(z.enum(["start", "end"])),
          junctions: z.array(z.number()),
          openings: z.array(openingSchema),
          rows: z.array(row),
          components: z.array(partSchema),
          componentsOmitted: z.boolean(),
        })
        .strict(),
    ),
    totals: z.array(z.object({ item: z.string(), qty: z.number(), unit: z.string(), walls: z.number().int(), ids: z.string() }).strict()),
    order: z.array(
      z
        .object({
          item: z.string(),
          unit: z.literal("stock lengths"),
          orderQty: z.number().int(),
          method: z.string(),
          yieldPct: z.number(),
          purchase: z.array(z.object({ stockLengthM: z.number(), count: z.number().int(), orderedM: z.number(), offcutM: z.number() }).strict()),
          notes: z.string(),
        })
        .strict(),
    ),
    assumptions: z.array(z.string()),
  })
  .strict();
export type WallFramingResult = z.infer<typeof wallFramingResultSchema>;

export type FramingWall = WallFramingRequest["walls"][number];

/**
 * The walls of one takeoff item: every counted length measurement assigned to it is one wall. Runs too short to frame
 * (or not counted yet) are reported, not silently dropped.
 */
export function wallsForItem(
  measurements: readonly TakeoffMeasurement[],
  itemId: string,
): { walls: FramingWall[]; tooShort: number; notCounted: number; overLimit: number; ignored: number } {
  const walls: FramingWall[] = [];
  let tooShort = 0;
  let notCounted = 0;
  let ignored = 0;
  for (const m of measurements) {
    if (m.itemId !== itemId || m.kind !== "length") continue;
    // A run or a sketched line is a wall. A gate is not, and a perimeter is a closed loop with corners and openings, so say so instead of framing it.
    if (m.entityType !== "run" && m.entityType !== "sketch") {
      ignored += 1;
      continue;
    }
    if (m.quantity === null) {
      notCounted += 1;
      continue;
    }
    const lengthM = roundUp(m.quantity, 3);           // spacings are maximums: a measured length is rounded UP to the next millimetre, never down
    if (!(lengthM >= MIN_WALL_LENGTH_M)) {
      tooShort += 1;
      continue;
    }
    walls.push({ id: `${m.entityType}:${m.entityId}`, label: `${m.label} · sheet ${m.sheet + 1}`, lengthM, frameDepthM: 0.14 });
  }
  return { walls: walls.slice(0, MAX_FRAMING_WALLS), tooShort, notCounted, overLimit: Math.max(0, walls.length - MAX_FRAMING_WALLS), ignored };
}

export class WallFramingError extends Error {
  readonly reason: "unreachable" | "unavailable" | "refused" | "invalid";
  constructor(message: string, reason: WallFramingError["reason"]) {
    super(message);
    this.name = "WallFramingError";
    this.reason = reason;
  }
}

/** Ask the local Python engine. Every failure becomes a WallFramingError with words a person can act on. */
export async function requestWallFraming(
  request: WallFramingRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<WallFramingResult> {
  const checked = wallFramingRequestSchema.safeParse(request);
  if (!checked.success)
    throw new WallFramingError(`Those inputs cannot be used: ${checked.error.issues[0]?.message ?? "invalid request"}.`, "invalid");
  let response: Response;
  try {
    response = await fetchImpl("/api/wall-framing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(checked.data),
    });
  } catch {
    throw new WallFramingError("The local Python engine could not be reached.", "unreachable");
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    /* handled below */
  }
  if (!response.ok) {
    const message = typeof (body as { error?: unknown } | null)?.error === "string" ? safeErrorText((body as { error: string }).error, "") : `The engine answered with HTTP ${response.status}.`;
    throw new WallFramingError(message, response.status === 503 || response.status === 403 ? "unavailable" : "refused");
  }
  const parsed = wallFramingResultSchema.safeParse(body);
  if (!parsed.success) throw new WallFramingError("The engine returned a result this version of the studio does not understand.", "invalid");
  return parsed.data;
}

/**
 * Materials are only ever rounded UP. The 1e-9 absorbs binary floating-point dust (14.000000000000002 is 14), far below a
 * thousandth of the last decimal place, so it can never hide a real shortfall.
 */
export function roundUp(value: number, places: number): number {
  const factor = 10 ** places;
  const up = Math.ceil(value * factor - 1e-9) / factor;
  return up === 0 ? 0 : up;                            // never -0
}
const round = (n: number) => roundUp(n, 3);

/** One CSV with the walls, totals, order and the assumptions, so the caveats travel with the numbers. The last column names the running tags each quantity was counted from. */
export function wallFramingCsv(result: WallFramingResult, context: { drawingName: string; itemName: string }): string {
  const r = result.recipe;
  const rows: unknown[][] = [["Drawing", "Item", "Section", "Wall", "Component", "Quantity", "Unit", "Detail", "Tags"]];
  const base = [context.drawingName, context.itemName];
  for (const wall of result.walls) {
    const label = `${wall.label} (${round(wall.lengthM)} m)`;
    for (const line of wall.rows) rows.push([...base, "Wall", label, line.item, round(line.qty), line.unit, line.formula, line.ids]);
    // what the drawing told the engine about this wall, so the list can be checked against the plan
    for (const end of wall.corners) rows.push([...base, "Wall detail", label, "corner", 1, "end", `the ${end} of this wall carries a corner: ${r.cornerStuds} studs beside its end stud`, ""]);
    for (const at of wall.junctions) rows.push([...base, "Wall detail", label, "junction", 1, "ea", `another wall joins at ${round(at)} m: ${r.junctionStuds} extra studs`, ""]);
    for (const o of wall.openings)
      rows.push([...base, "Wall detail", label, o.label, 1, "ea", `starts ${round(o.atM)} m along, ${round(o.widthM)} m wide, head ${round(o.headM)} m, sill ${round(o.sillM)} m, ${o.jacksPerSide} jack stud(s) each side`, ""]);
  }
  for (const total of result.totals) rows.push([...base, "Total", `${total.walls} walls`, total.item, round(total.qty), total.unit, "", total.ids]);
  for (const order of result.order)
    for (const p of order.purchase)
      rows.push([...base, "Order", "", order.item, p.count, `× ${p.stockLengthM} m`, `ordered ${round(p.orderedM)} m, offcut ${round(p.offcutM)} m`, ""]);
  rows.push([...base, "Recipe", "", `${r.studSize} studs at ${r.studCentreM * 1000} mm`, r.heightM, "m high", `${r.name}, defaults ${r.defaultsDate}; ${r.centreRule}`, ""]);
  for (const text of result.assumptions) rows.push([...base, "Assumption", "", "", "", "", text, ""]);
  return "\uFEFF" + rows.map((line) => line.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
