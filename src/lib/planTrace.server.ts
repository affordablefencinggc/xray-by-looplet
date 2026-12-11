import { z } from "zod";
import { AssistantServiceError, allowAssistantRequest } from "./assistantAi.server.ts";
import { parseSourceBuilding, type SourceBuilding } from "../studio/sourceBuilding.ts";
import { plainFailureText, PLAN_TRACE_UNAVAILABLE_TEXT } from "../studio/plainFailureText.ts";
import type { ChildProcessWithoutNullStreams } from "node:child_process";

/** A scale the person locked in Takeoff for one source page: millimetres per PDF point. Verified by the person, not guessed. */
const lockedScaleSchema = z
  .object({
    page: z.number().int().min(1).max(2000),
    mmPerPt: z.number().min(0.01).max(5000),
    value: z.string().min(1).max(80).optional(),
  })
  .strict();

export const planTraceRequestSchema = z
  .object({
    pdfBase64: z
      .string()
      .min(4)
      .max(40 * 1024 * 1024)
      .regex(/^[A-Za-z0-9+/]*={0,2}$/),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    name: z.string().min(1).max(300),
    page: z.number().int().min(1).max(2000).optional(),
    scales: z.array(lockedScaleSchema).max(2000).optional(),
    /** How thick the walls are, for a sheet that draws them as single lines. Supplied by the person; never defaulted or read from a line weight. */
    wallThicknessMm: z.number().min(60).max(400).optional(),
    /** The pages the person says are floors, ground floor first (two to four different pages). Nothing is stacked without it. */
    storeyPages: z.array(z.number().int().min(1).max(2000)).min(2).max(4).refine((pages) => new Set(pages).size === pages.length).optional(),
  })
  .strict();
const requestSchema = planTraceRequestSchema;

const outputSchema = z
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

/** The drawing has no scale the engine verified and none was locked in Takeoff. Expected, not a fault, so it is an ordinary answer. */
export type PlanTraceNeedsScale = { schema: "xray.plan-trace-needs-scale/v1"; message: string };

/** The sheet draws its walls as single lines, which carry no thickness. Also an ordinary answer: the person is asked how thick the walls are. */
export type PlanTraceNeedsWallThickness = {
  schema: "xray.plan-trace-needs-wall-thickness/v1";
  message: string;
  strokedLines: number;
  /** The drawn line weight at the sheet's scale when that is a thickness the reader can use; only ever a suggestion for the person to confirm. */
  suggestedThicknessMm: number | null;
};

export type PlanTraceOutlineAxisComparison = {
  axis: "width" | "depth";
  sheetMm: number;
  modelMm: number;
  centrelineMm: number;
  sizeDiffMm: number;
  sizeDiffPct: number;
  withinTarget: boolean;
};

export type PlanTraceOutlineMetadata = {
  outlineBasis: "outside-face" | "centreline";
  outsideSizeMm: { width: number; depth: number };
  centrelineSizeMm: { width: number; depth: number };
  comparisons: PlanTraceOutlineAxisComparison[];
  maxDiffMm: number | null;
  maxDiffPct: number | null;
  withinTarget: boolean | null;
  tolerancesUsed: {
    axisTolDeg: number;
    collinearTolMm: number;
    cornerSnapTolMm: number;
    targetDiffMm: number;
    targetDiffPct: number;
  };
};

export type PlanTraceResult = {
  schema: "xray.plan-trace-result/v1";
  selection: z.infer<typeof outputSchema>["selection"];
  scene: SourceBuilding;
};

function wallExtentsFromScene(scene: SourceBuilding): {
  outsideWidthMm: number;
  outsideDepthMm: number;
} {
  const unitToMm = scene.units === "m" ? 1000 : scene.units === "cm" ? 10 : 1;
  const walls = scene.objects.filter((part) => part.category === "wall" && part.positions.length >= 3);
  if (walls.length === 0) {
    return {
      outsideWidthMm: Math.round((scene.bounds.max[0] - scene.bounds.min[0]) * unitToMm * 10) / 10,
      outsideDepthMm: Math.round((scene.bounds.max[2] - scene.bounds.min[2]) * unitToMm * 10) / 10,
    };
  }
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;
  for (const wall of walls) {
    for (let i = 0; i < wall.positions.length; i += 3) {
      const x = wall.positions[i]!;
      const z = wall.positions[i + 2]!;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
  }
  return {
    outsideWidthMm: Math.round((maxX - minX) * unitToMm * 10) / 10,
    outsideDepthMm: Math.round((maxZ - minZ) * unitToMm * 10) / 10,
  };
}

export function extractPlanTraceOutlineMetadata(scene: SourceBuilding): PlanTraceOutlineMetadata {
  const diagOutline = (scene.diagnostics as { outlineCheck?: Record<string, unknown> } | undefined)?.outlineCheck;
  const fallback = wallExtentsFromScene(scene);
  const rawOutside = diagOutline?.outsideSizeMm as { width?: number; depth?: number } | undefined;
  const rawCentre = diagOutline?.centrelineSizeMm as { width?: number; depth?: number } | undefined;
  const rawTol = diagOutline?.tolerancesUsed as
    | { axisTolDeg?: number; collinearTolMm?: number; cornerSnapTolMm?: number }
    | undefined;
  const outlineBasis =
    diagOutline?.outlineBasis === "centreline" ? "centreline" : "outside-face";
  const outsideSizeMm = {
    width: typeof rawOutside?.width === "number" ? rawOutside.width : fallback.outsideWidthMm,
    depth: typeof rawOutside?.depth === "number" ? rawOutside.depth : fallback.outsideDepthMm,
  };
  const centrelineSizeMm = {
    width: typeof rawCentre?.width === "number" ? rawCentre.width : outsideSizeMm.width,
    depth: typeof rawCentre?.depth === "number" ? rawCentre.depth : outsideSizeMm.depth,
  };
  const tolerancesUsed = {
    axisTolDeg: typeof rawTol?.axisTolDeg === "number" ? rawTol.axisTolDeg : 3.0,
    collinearTolMm: typeof rawTol?.collinearTolMm === "number" ? rawTol.collinearTolMm : 45.0,
    cornerSnapTolMm: typeof rawTol?.cornerSnapTolMm === "number" ? rawTol.cornerSnapTolMm : 25.0,
    targetDiffMm: 10.0,
    targetDiffPct: 0.1,
  };

  const comparisons: PlanTraceOutlineAxisComparison[] = [];
  const agree = scene.summary.dimensionCheck?.agree ?? [];
  for (const item of agree) {
    const isWidth = item.axis === "width";
    const sheetMm = Number(item.sheetMm);
    if (!Number.isFinite(sheetMm) || sheetMm <= 0) continue;
    const modelMm = isWidth ? outsideSizeMm.width : outsideSizeMm.depth;
    const centrelineMm = isWidth ? centrelineSizeMm.width : centrelineSizeMm.depth;
    const sizeDiffMm = Math.round((modelMm - sheetMm) * 10) / 10;
    const sizeDiffPct = Math.round((Math.abs(sizeDiffMm) / sheetMm) * 10000) / 100;
    const allowedMm = Math.max(tolerancesUsed.targetDiffMm, sheetMm * (tolerancesUsed.targetDiffPct / 100));
    comparisons.push({
      axis: isWidth ? "width" : "depth",
      sheetMm,
      modelMm,
      centrelineMm,
      sizeDiffMm,
      sizeDiffPct,
      withinTarget: Math.abs(sizeDiffMm) <= allowedMm,
    });
  }

  return {
    outlineBasis,
    outsideSizeMm,
    centrelineSizeMm,
    comparisons,
    maxDiffMm:
      comparisons.length > 0
        ? Math.max(...comparisons.map((entry) => Math.abs(entry.sizeDiffMm)))
        : null,
    maxDiffPct:
      comparisons.length > 0
        ? Math.max(...comparisons.map((entry) => entry.sizeDiffPct))
        : null,
    withinTarget:
      comparisons.length > 0 ? comparisons.every((entry) => entry.withinTarget) : null,
    tolerancesUsed,
  };
}

export function validatePlanTraceResult(
  raw: unknown,
  input: z.infer<typeof requestSchema>,
): PlanTraceResult {
  const output = outputSchema.parse(raw);
  const scene = parseSourceBuilding(output.scene);
  // A stacked result is of the floors the person named, in that order; each object belongs to the sheet of its own floor.
  const floors = input.storeyPages;
  const stackedWrong =
    floors !== undefined &&
    (output.selection.mode !== "stacked" ||
      JSON.stringify(output.selection.storeyPages) !== JSON.stringify(floors) ||
      scene.storeys?.length !== floors.length ||
      scene.objects.some((part) => {
        const index = scene.storeys?.findIndex((storey) => storey.id === part.storey) ?? -1;
        return index < 0 || part.sourceRefs[0]?.page !== floors[index];
      }));
  const singleWrong =
    floors === undefined &&
    (scene.objects.some((part) => part.sourceRefs[0]?.page !== output.selection.page) ||
      (input.page !== undefined && (output.selection.mode !== "selected" || output.selection.page !== input.page)) ||
      (input.page === undefined && output.selection.mode !== "automatic"));
  if (
    scene.source.sha256 !== input.sha256 ||
    !scene.sourceSheets.some((sheet) => sheet.page === output.selection.page) ||
    // An object belongs to the selected plan sheet: its first reference is there. Further references may cite a supporting sheet the scene itself declares
    // (a roof whose pitch note is on a notes or elevations sheet), never one it does not.
    scene.objects.some((part) => part.sourceRefs.some((ref) => !scene.sourceSheets.some((sheet) => sheet.page === ref.page))) ||
    stackedWrong ||
    singleWrong
  ) {
    throw new AssistantServiceError(
      "The trace result does not match the active document and selected sheet.",
      422,
    );
  }
  const outlineMetadata = extractPlanTraceOutlineMetadata(scene);
  const enrichedScene: SourceBuilding = {
    ...scene,
    diagnostics: {
      ...(scene.diagnostics ?? {}),
      outlineMetadata,
    },
  };
  return { ...output, scene: enrichedScene };
}

export function planTraceAccess(
  request: Request,
  env: Record<string, string | undefined> = process.env,
) {
  const localAllowed = env.NODE_ENV === "development" || env.XRAY_LOCAL_PLAN_TRACE === "true";
  if (
    !localAllowed ||
    !["localhost", "127.0.0.1", "[::1]"].includes(new URL(request.url).hostname)
  )
    return "host-unavailable" as const;
  if (!allowAssistantRequest(request)) return "cross-site-refused" as const;
  return null;
}

/** What the person is told when the tracer is still working after the time allowed (the tracer itself stops checking more sheets after 70 seconds, so this means one sheet alone took longer). */
export const PLAN_TRACE_TIMEOUT_MESSAGE = "Plan tracing took longer than the time allowed, and the drawing and takeoff were not changed. A very detailed sheet can take this long: choose one plan sheet in Source page to read just that sheet, or measure it in Takeoff.";
let busy = false;
export async function runPlanTrace(
  raw: unknown,
  signal?: AbortSignal,
): Promise<PlanTraceResult | PlanTraceNeedsScale | PlanTraceNeedsWallThickness> {
  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) throw new AssistantServiceError("Invalid plan trace request.", 400);
  if (busy)
    throw new AssistantServiceError(
      "A source model is already being traced. Wait for it to finish, then retry.",
      409,
    );
  signal?.throwIfAborted();
  busy = true;
  let childOwned = false;
  let workDir: string | null = null;
  try {
    const { spawn } = await import("node:child_process");
    const { mkdtemp, rm } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const { resolve, delimiter, join } = await import("node:path");
    workDir = await mkdtemp(join(tmpdir(), "xray-plan-trace-"));
    return await new Promise<PlanTraceResult | PlanTraceNeedsScale | PlanTraceNeedsWallThickness>((resolveResult, rejectResult) => {
      const child: ChildProcessWithoutNullStreams = spawn(
        process.env.XRAY_PYTHON_EXECUTABLE || "python",
        ["-B", "-m", "xray.plan_trace_protocol"],
        {
          cwd: process.cwd(),
          windowsHide: true,
          shell: false,
          env: {
            ...process.env,
            PYTHONPATH: [resolve("engine/python"), process.env.PYTHONPATH]
              .filter(Boolean)
              .join(delimiter),
            XRAY_PLAN_TRACE_TMPDIR: workDir!,
          },
          stdio: ["pipe", "pipe", "pipe"],
        },
      );
      childOwned = true;
      const chunks: Buffer[] = [];
      let bytes = 0,
        finished = false;
      const finish = (error?: Error, value?: PlanTraceResult | PlanTraceNeedsScale | PlanTraceNeedsWallThickness) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
        if (error) {
          child.kill();
          rejectResult(error);
        } else resolveResult(value!);
      };
      const abort = () =>
        finish(
          new AssistantServiceError(
            "Plan tracing was cancelled; no partial scene was returned.",
            499,
          ),
        );
      const timer = setTimeout(
        () =>
          finish(
            new AssistantServiceError(
              PLAN_TRACE_TIMEOUT_MESSAGE,
              504,
            ),
          ),
        120_000,
      );
      signal?.addEventListener("abort", abort, { once: true });
      child.on("error", () =>
        finish(new AssistantServiceError("The local plan tracer is unavailable.", 503)),
      );
      child.stdin.on("error", () =>
        finish(new AssistantServiceError("The plan tracer could not read this PDF.", 502)),
      );
      child.stderr.resume();
      child.stdout.on("data", (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > 14 * 1024 * 1024)
          finish(
            new AssistantServiceError(
              "The traced scene exceeds its safe result size; no partial model was returned.",
              413,
            ),
          );
        else chunks.push(chunk);
      });
      child.on("close", (code) => {
        void (async () => {
          if (workDir) await rm(workDir, { recursive: true, force: true }).catch(() => {});
          busy = false;
          if (finished) return;
          try {
            const rawResult = JSON.parse(Buffer.concat(chunks).toString("utf8"));
            if (rawResult.code === "needs-scale" && typeof rawResult.error === "string") {
              finish(undefined, { schema: "xray.plan-trace-needs-scale/v1", message: rawResult.error.slice(0, 500) });
              return;
            }
            if (rawResult.code === "needs-wall-thickness" && typeof rawResult.error === "string") {
              const lines = Number(rawResult.strokedLines), suggested = rawResult.suggestedThicknessMm;
              finish(undefined, {
                schema: "xray.plan-trace-needs-wall-thickness/v1",
                message: rawResult.error.slice(0, 500),
                strokedLines: Number.isInteger(lines) && lines >= 0 && lines <= 1_000_000 ? lines : 0,
                suggestedThicknessMm: Number.isInteger(suggested) && suggested >= 60 && suggested <= 400 ? suggested : null,
              });
              return;
            }
            if (code !== 0 || rawResult.error) {
              const detail = typeof rawResult.error === "string" ? rawResult.error : "";
              const failureClass = typeof rawResult.errorClass === "string" ? rawResult.errorClass : "";
              // #255: the library or exception class is kept for the server log only. The browser is
              // told plain words, never the engine's or the library's own text.
              if (detail || failureClass)
                console.error(`[plan-trace] ${failureClass || "failed"}: ${detail}`.slice(0, 600));
              throw new AssistantServiceError(
                detail ? plainFailureText(detail, PLAN_TRACE_UNAVAILABLE_TEXT) : PLAN_TRACE_UNAVAILABLE_TEXT,
                422,
              );
            }
            finish(undefined, validatePlanTraceResult(rawResult, parsed.data));
          } catch (error) {
            finish(
              error instanceof AssistantServiceError
                ? error
                : new AssistantServiceError(
                    error instanceof Error ? error.message : "Invalid plan trace result.",
                    422,
                  ),
            );
          }
        })();
      });
      if (signal?.aborted) abort();
      else child.stdin.end(JSON.stringify(parsed.data));
    });
  } finally {
    if (!childOwned) {
      if (workDir) {
        const { rm } = await import("node:fs/promises");
        await rm(workDir, { recursive: true, force: true }).catch(() => {});
      }
      busy = false;
    }
  }
}
