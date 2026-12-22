import { safeErrorText } from "../lib/credentialShapes.ts";
import { detectHost } from "./engine.ts";
import { plainFailureText } from "./plainFailureText.ts";
import { z } from "zod";
import type { PlanBinary } from "./documentContract.ts";
import { MAX_LIVE_TRACE_SOURCE_BYTES, pdfTooBigForTracingText } from "./liveWireframe.ts";
import { SCALE_NEEDED_MESSAGE, type LockedTraceScale } from "./planTraceGate.ts";
import { parseSourceBuilding, type SourceBuilding } from "./sourceBuilding.ts";
import { parsePresentationModel, type PresentationModel } from "./sourceModel.ts";

const resultSchema = z
  .object({
    schema: z.literal("xray.plan-trace-result/v1"),
    selection: z
      .object({
        mode: z.enum(["automatic", "selected", "stacked"]),
        page: z.number().int().min(1).max(2000),
        checkedPages: z.number().int().positive().max(20),
        traceablePages: z.number().int().positive().max(20),
        failedPages: z.number().int().nonnegative().max(20),
        /** How many sheets the drawing has and how many of them were not read for want of a verified or locked scale (absent in an older result). */
        sheets: z.number().int().positive().max(2000).optional(),
        withoutScale: z.number().int().nonnegative().max(2000).optional(),
        /** Sheets that have a scale but were not checked, because the set was too big to read in one go (absent when every one was checked). */
        notChecked: z.number().int().positive().max(2000).optional(),
        /** The sheets that read as plans, in page order (absent in an older result): the ones the person can say are floors. */
        planSheets: z.array(z.object({ page: z.number().int().min(1).max(2000), wallRuns: z.number().int().nonnegative() }).strict()).max(8).optional(),
        /** Set for a stacked result: the pages the person said are the floors, ground floor first. */
        storeyPages: z.array(z.number().int().min(1).max(2000)).min(2).max(4).optional(),
      })
      .strict(),
    scene: z.unknown(),
  })
  .strict();

/** The tracer found no page with a scale. An expected state: the person is told to lock a scale in Takeoff. */
export class PlanTraceNeedsScale extends Error {
  constructor() {
    super(SCALE_NEEDED_MESSAGE);
    this.name = "PlanTraceNeedsScale";
  }
}

/** The sheet draws its walls as single lines and has no thickness to read. An expected state: the person is asked how thick the walls are. */
export class PlanTraceNeedsWallThickness extends Error {
  readonly strokedLines: number;
  readonly suggestedThicknessMm: number | null;
  constructor(message: string, strokedLines: number, suggestedThicknessMm: number | null) {
    super(message);
    this.name = "PlanTraceNeedsWallThickness";
    this.strokedLines = strokedLines;
    this.suggestedThicknessMm = suggestedThicknessMm;
  }
}

const needsWallThicknessSchema = z
  .object({
    schema: z.literal("xray.plan-trace-needs-wall-thickness/v1"),
    message: z.string().max(500),
    strokedLines: z.number().int().nonnegative().max(1_000_000),
    suggestedThicknessMm: z.number().int().min(60).max(400).nullable(),
  })
  .strict();

/** The wall thicknesses the reader can use, in millimetres: what the person may type for walls drawn as single lines. */
export const WALL_THICKNESS_MIN_MM = 60;
export const WALL_THICKNESS_MAX_MM = 400;

const needsScaleSchema = z
  .object({ schema: z.literal("xray.plan-trace-needs-scale/v1"), message: z.string().max(500) })
  .strict();

export type PlanTraceSelection = z.infer<typeof resultSchema>["selection"];
export type LivePlanTrace = {
  selection: PlanTraceSelection;
  scene: SourceBuilding;
  model: PresentationModel;
};

/**
 * Wind every triangle of a part so that its normal points away from the part. The viewer lights a face by its winding and the tracer's meshes are not wound alike (its boxes face
 * inward, the faces of its roof face either way), so a face wound the wrong way draws black. A box is judged from its own centre; a roof is open underneath, so its own centre
 * lies above its slopes and it is judged from a point well below it. A triangle with no area keeps its order.
 */
export function windOutward(positions: readonly number[], indices: readonly number[], inside: readonly [number, number, number]): number[] {
  const wound: number[] = [];
  for (let offset = 0; offset + 2 < indices.length; offset += 3) {
    const [a, b, c] = [indices[offset]!, indices[offset + 1]!, indices[offset + 2]!];
    const [ax, ay, az] = [positions[a * 3]!, positions[a * 3 + 1]!, positions[a * 3 + 2]!];
    const [ux, uy, uz] = [positions[b * 3]! - ax, positions[b * 3 + 1]! - ay, positions[b * 3 + 2]! - az];
    const [vx, vy, vz] = [positions[c * 3]! - ax, positions[c * 3 + 1]! - ay, positions[c * 3 + 2]! - az];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const [gx, gy, gz] = [(ax + positions[b * 3]! + positions[c * 3]!) / 3, (ay + positions[b * 3 + 1]! + positions[c * 3 + 1]!) / 3, (az + positions[b * 3 + 2]! + positions[c * 3 + 2]!) / 3];
    const outward = nx * (gx - inside[0]) + ny * (gy - inside[1]) + nz * (gz - inside[2]);
    wound.push(a, outward < 0 ? c : b, outward < 0 ? b : c);
  }
  return wound;
}

/**
 * Convert traced source meshes into the interactive viewer while preserving source links. The tracer's page points run right and DOWN the sheet (z), the viewer's plan runs right and
 * UP (y, north): page down becomes plan south, so the 3D plan view matches the drawing instead of mirroring it top to bottom.
 */
export function sourceBuildingToPresentationModel(scene: SourceBuilding): PresentationModel {
  const counts: Record<string, number> = {};
  const objects = scene.objects.map((part) => {
    const minimum = [Infinity, Infinity, Infinity],
      maximum = [-Infinity, -Infinity, -Infinity];
    for (let offset = 0; offset < part.positions.length; offset += 3) {
      for (let axis = 0; axis < 3; axis++) {
        minimum[axis] = Math.min(minimum[axis], part.positions[offset + axis]);
        maximum[axis] = Math.max(maximum[axis], part.positions[offset + axis]);
      }
    }
    const [x0, y0, z0, x1, y1, z1] = [
      minimum[0],
      minimum[1],
      minimum[2],
      maximum[0],
      maximum[1],
      maximum[2],
    ];
    const ref = part.sourceRefs[0]!;
    counts[part.category] = (counts[part.category] ?? 0) + 1;
    const meshPositions: number[] = [];
    for (let offset = 0; offset < part.positions.length; offset += 3) {
      meshPositions.push(part.positions[offset]!, 0 - part.positions[offset + 2]!, part.positions[offset + 1]!);
    }
    // The part's box in the viewer's axes: x right, y up the plan (the page's z, turned round), z vertical.
    const box = [x0, 0 - z1, y0, x1, 0 - z0, y1] as [number, number, number, number, number, number];
    const inside: [number, number, number] =
      part.category === "roof"
        ? [(box[0] + box[3]) / 2, (box[1] + box[4]) / 2, box[2] - (box[5] - box[2]) - 1]
        : [(box[0] + box[3]) / 2, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2];
    return {
      nodeId: part.id,
      type: part.category,
      trade: "plan-trace",
      heightTier: "needs-human" as const,
      mesh: { positions: meshPositions, indices: windOutward(meshPositions, part.indices, inside) },
      // PresentationModel's viewer uses X/Y as plan axes and Z as vertical.
      box,
      source: {
        id: `page-${ref.page}:${part.id}`,
        layer: part.category,
        path: [],
        attributes: {
          page: ref.page,
          region: ref.region,
          evidenceState: part.evidenceState,
          note: part.sourceRefs.map((reference) => `Sheet ${reference.page}: ${reference.note}`).join(" "),
          sourceLabel: part.label,
        },
      },
    };
  });
  const model = parsePresentationModel({
    schema: "xray.presentation-model/v1",
    source: { sha256: scene.source.sha256, name: scene.source.name, units: scene.units },
    coordinateSystem:
      "Viewer Z-up mapping of the automatic source-building Y-up scene (page down is plan south); source page points remain linked in each part.",
    presentationOnly: true,
    heightBasis: "assumed",
    heightNote:
      "Wall/opening heights and any estimated roof pitch/form are presentation geometry. No geometry changes takeoff quantities.",
    bounds: {
      min: [scene.bounds.min[0], 0 - scene.bounds.max[2], scene.bounds.min[1]],
      max: [scene.bounds.max[0], 0 - scene.bounds.min[2], scene.bounds.max[1]],
    },
    objects,
    byType: counts,
    roundtrip: { ok: true, byType: counts, mismatches: {} },
  });
  if (!model)
    throw Error(
      "The automatic plan trace could not be converted into a safe interactive 3D model.",
    );
  return model;
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 16_384)
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 16_384));
  return btoa(binary);
}

/** Session-only in-memory cache of the latest traced source building per PDF SHA-256 (never persisted to localStorage). */
const lastPlanTraceCache = new Map<string, LivePlanTrace>();

export function recordLastPlanTrace(sourceSha256: string, trace: LivePlanTrace): void {
  if (!sourceSha256) return;
  if (lastPlanTraceCache.size >= 8 && !lastPlanTraceCache.has(sourceSha256)) {
    const oldest = lastPlanTraceCache.keys().next().value;
    if (oldest) lastPlanTraceCache.delete(oldest);
  }
  lastPlanTraceCache.set(sourceSha256, trace);
}

export function getLastPlanTrace(sourceSha256: string | null | undefined): LivePlanTrace | null {
  if (!sourceSha256) return null;
  return lastPlanTraceCache.get(sourceSha256) ?? null;
}

/** Run a bounded, deterministic local-Python trace on this source; null page discovers the plan sheet. */
export async function generatePlanTrace(
  source: PlanBinary,
  page: number | null,
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
  lockedScales: readonly LockedTraceScale[] = [],
  wallThicknessMm?: number,
  storeyPages?: readonly number[],
): Promise<LivePlanTrace> {
  signal?.throwIfAborted();
  if (
    wallThicknessMm !== undefined &&
    !(Number.isFinite(wallThicknessMm) && wallThicknessMm >= WALL_THICKNESS_MIN_MM && wallThicknessMm <= WALL_THICKNESS_MAX_MM)
  )
    throw Error(`The wall thickness must be between ${WALL_THICKNESS_MIN_MM} and ${WALL_THICKNESS_MAX_MM} mm.`);
  if (source.kind !== "pdf") throw Error("Automatic 3D plan tracing reads PDF drawings only.");
  if (source.bytes.length > MAX_LIVE_TRACE_SOURCE_BYTES) throw Error(pdfTooBigForTracingText(source.bytes.length));
  if (source.bytes.length === 0) throw Error("The drawing has no bytes to read.");
  if (page !== null && (!Number.isInteger(page) || page < 1 || page > 2000))
    throw Error("Choose a supported source page (1–2000).");
  const bytes = Uint8Array.from(source.bytes);
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (value) =>
    value.toString(16).padStart(2, "0"),
  ).join("");
  if (digest !== source.sha256 || bytes.length !== source.sizeBytes)
    throw Error("PDF bytes do not match the current document identity.");
  signal?.throwIfAborted();
  const payload = {
    pdfBase64: encodeBase64(bytes),
    sha256: source.sha256,
    name: source.name,
    ...(page === null ? {} : { page }),
    ...(lockedScales.length === 0 ? {} : { scales: lockedScales }),
    ...(wallThicknessMm === undefined ? {} : { wallThicknessMm }),
    ...(storeyPages === undefined || storeyPages.length < 2 ? {} : { storeyPages }),
  };

  let raw: unknown;
  if (fetcher === fetch && detectHost() === "tauri") {
    const { invoke } = await import("@tauri-apps/api/core");
    const onAbort = () => {
      void invoke("xray_plan_trace_cancel").catch(() => {});
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      raw = await invoke<unknown>("xray_plan_trace", { requestJson: JSON.stringify(payload) });
    } catch (error) {
      signal?.throwIfAborted();
      const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
      throw Error(
        plainFailureText(
          safeErrorText(message, ""),
          "Automatic plan tracing failed; no example model was substituted.",
        ),
      );
    } finally {
      signal?.removeEventListener("abort", onAbort);
    }
    signal?.throwIfAborted();
  } else {
    const deadline = AbortSignal.timeout(125_000);
    const response = await fetcher("/api/plan-trace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
      body: JSON.stringify(payload),
    });
    const text = await response.text();
    signal?.throwIfAborted();
    if (text.length > 14 * 1024 * 1024)
      throw Error("The automatic model exceeds its safe result size.");
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("text/html") || /^\s*</.test(text)) {
      throw Error(
        "Automatic 3D plan tracing is unavailable in standalone desktop mode because no local X-Ray web server is running on this page. Use the local X-Ray server or draft directly in Design.",
      );
    }
    try {
      raw = JSON.parse(text);
    } catch {
      throw Error("The local plan tracer returned no valid scene.");
    }
    if (!response.ok) {
      const error = z.object({ error: z.string().max(1000) }).safeParse(raw);
      // #255: plain words only; a library or exception name in the answer is replaced, never shown.
      throw Error(
        plainFailureText(
          error.success ? safeErrorText(error.data.error, "") : "",
          "Automatic plan tracing failed; no example model was substituted.",
        ),
      );
    }
  }
  if (needsScaleSchema.safeParse(raw).success) throw new PlanTraceNeedsScale();
  const needsThickness = needsWallThicknessSchema.safeParse(raw);
  if (needsThickness.success)
    throw new PlanTraceNeedsWallThickness(needsThickness.data.message, needsThickness.data.strokedLines, needsThickness.data.suggestedThicknessMm);
  const parsedOutput = resultSchema.safeParse(raw);
  if (!parsedOutput.success) {
    throw Error("The local plan tracer returned an unreadable scene for this sheet. No example model was substituted.");
  }
  const output = parsedOutput.data;
  const scene = parseSourceBuilding(output.scene);
  if (
    scene.source.sha256 !== source.sha256 ||
    scene.source.pageCount > 2000 ||
    !scene.sourceSheets.some((sheet) => sheet.page === output.selection.page) ||
    (storeyPages !== undefined && storeyPages.length >= 2
      ? output.selection.mode !== "stacked" || JSON.stringify(output.selection.storeyPages) !== JSON.stringify(storeyPages)
      : (page === null && output.selection.mode !== "automatic") ||
        (page !== null && (output.selection.mode !== "selected" || output.selection.page !== page)))
  )
    throw Error("The generated scene does not belong to this drawing and page.");
  const trace: LivePlanTrace = { selection: output.selection, scene, model: sourceBuildingToPresentationModel(scene) };
  recordLastPlanTrace(source.sha256, trace);
  return trace;
}
