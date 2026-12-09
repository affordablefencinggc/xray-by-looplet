import { z } from "zod";
import { AssistantServiceError, allowAssistantRequest } from "./assistantAi.server.ts";
import { parseSourceBuilding, type SourceBuilding } from "../studio/sourceBuilding.ts";
import type { ChildProcessWithoutNullStreams } from "node:child_process";

/** A scale the person locked in Takeoff for one source page: millimetres per PDF point. Verified by the person, not guessed. */
const lockedScaleSchema = z
  .object({
    page: z.number().int().min(1).max(100),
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
    page: z.number().int().min(1).max(100).optional(),
    scales: z.array(lockedScaleSchema).max(100).optional(),
    /** How thick the walls are, for a sheet that draws them as single lines. Supplied by the person; never defaulted or read from a line weight. */
    wallThicknessMm: z.number().min(60).max(400).optional(),
    /** The pages the person says are floors, ground floor first (two to four different pages). Nothing is stacked without it. */
    storeyPages: z.array(z.number().int().min(1).max(100)).min(2).max(4).refine((pages) => new Set(pages).size === pages.length).optional(),
  })
  .strict();
const requestSchema = planTraceRequestSchema;

const outputSchema = z
  .object({
    schema: z.literal("xray.plan-trace-result/v1"),
    selection: z
      .object({
        mode: z.enum(["automatic", "selected", "stacked"]),
        page: z.number().int().min(1).max(100),
        checkedPages: z.number().int().positive().max(20),
        traceablePages: z.number().int().positive().max(20),
        failedPages: z.number().int().nonnegative().max(20),
        /** How many sheets the drawing has and how many of them were not read for want of a verified or locked scale (absent in an older result). */
        sheets: z.number().int().positive().max(100).optional(),
        withoutScale: z.number().int().nonnegative().max(100).optional(),
        /** Sheets that have a scale but were not checked, because the set was too big to read in one go (absent when every one was checked). */
        notChecked: z.number().int().positive().max(100).optional(),
        /** The sheets that read as plans, in page order (absent in an older result): the ones the person can say are floors. */
        planSheets: z.array(z.object({ page: z.number().int().min(1).max(100), wallRuns: z.number().int().nonnegative() }).strict()).max(8).optional(),
        /** Set for a stacked result: the pages the person said are the floors, ground floor first. */
        storeyPages: z.array(z.number().int().min(1).max(100)).min(2).max(4).optional(),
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

export type PlanTraceResult = {
  schema: "xray.plan-trace-result/v1";
  selection: z.infer<typeof outputSchema>["selection"];
  scene: SourceBuilding;
};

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
      "Python trace result does not match the active document and selected sheet.",
      422,
    );
  }
  return { ...output, scene };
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
        finish(new AssistantServiceError("The local Python plan tracer is unavailable.", 503)),
      );
      child.stdin.on("error", () =>
        finish(new AssistantServiceError("The Python tracer could not read this PDF.", 502)),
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
            if (code !== 0 || rawResult.error)
              throw new AssistantServiceError(
                typeof rawResult.error === "string"
                  ? rawResult.error
                  : "Python plan tracing failed; no scene was generated.",
                422,
              );
            finish(undefined, validatePlanTraceResult(rawResult, parsed.data));
          } catch (error) {
            finish(
              error instanceof AssistantServiceError
                ? error
                : new AssistantServiceError(
                    error instanceof Error ? error.message : "Invalid Python plan trace result.",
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
