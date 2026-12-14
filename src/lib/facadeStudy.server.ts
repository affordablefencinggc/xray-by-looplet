import { z } from "zod";
import { AssistantServiceError } from "./assistantAi.server.ts";
import { sourceGeometryAccess } from "./sourceGeometry.server.ts";
import { parseStudyModel } from "../studio/studyModel.ts";
import type { SourceBuilding } from "../studio/sourceBuilding.ts";
import type { ChildProcessWithoutNullStreams } from "node:child_process";

/** Preserve the local development & loopback guard for Python facade study generation. */
export const facadeStudyAccess = sourceGeometryAccess;

const TIMEOUT_MS = 30_000;
const MAX_OUTPUT_BYTES = 24 * 1024 * 1024;
const MAX_CONCURRENT = 2;
let running = 0;

export const FACADE_STUDY_BOUNDS = {
  slope: { min: 0, max: 0.2, step: 0.005, default: 0.168 },
  depth: { min: 6, max: 12, step: 0.5, default: 9 },
  corner_radius: { min: 0.45, max: 1.8, step: 0.05, default: 1.32 },
  fin_pitch: { min: 0.085, max: 0.28, step: 0.005, default: 0.145 },
  clump_spread: { min: 0.6, max: 1.5, step: 0.05, default: 1.0 },
  overhang: { min: 0.5, max: 1.5, step: 0.05, default: 1.0 },
  seed_density: { min: 0, max: 1.5, step: 0.1, default: 1.0 },
  seed: { min: 0, max: 999_999, step: 1, default: 42 },
} as const;

export const facadeStudyRequestSchema = z
  .object({
    slope: z.number().finite().min(0).max(0.2).default(0.168),
    depth: z.number().finite().min(6).max(12).default(9),
    corner_radius: z.number().finite().min(0.45).max(1.8).default(1.32),
    fin_pitch: z.number().finite().min(0.085).max(0.28).default(0.145),
    clump_spread: z.number().finite().min(0.6).max(1.5).default(1.0),
    overhang: z.number().finite().min(0.5).max(1.5).default(1.0),
    seed_density: z.number().finite().min(0).max(1.5).default(1.0),
    seed: z.number().int().min(0).max(999_999).default(42),
    backdrop: z.enum(["garden", "street", "none"]).default("garden"),
  })
  .strict();

export type FacadeStudyRequest = z.infer<typeof facadeStudyRequestSchema>;

/**
 * Spawns `python -B -m xray.facade_study` with validated parameters and bounded
 * timeout/output size, returning a verified `xray.facade-study/v1` scene JSON.
 */
export async function generateFacadeStudy(
  raw: unknown,
  signal?: AbortSignal,
): Promise<SourceBuilding> {
  const parsed = facadeStudyRequestSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AssistantServiceError(
      `Invalid facade study parameters: ${parsed.error.issues[0]?.message ?? "check parameter bounds"}.`,
      400,
    );
  }
  if (running >= MAX_CONCURRENT) {
    throw new AssistantServiceError(
      "Facade study generation is busy. Wait for the current study to finish.",
      409,
    );
  }
  signal?.throwIfAborted();
  running += 1;
  let workDir: string | null = null;
  try {
    const { spawn } = await import("node:child_process");
    const { mkdtemp, readFile, rm, stat } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const { delimiter, join, resolve } = await import("node:path");
    workDir = await mkdtemp(join(tmpdir(), "xray-facade-study-"));
    const outFile = join(workDir, "study.json");
    const p = parsed.data;
    const cliArgs = [
      "-B",
      "-m",
      "xray.facade_study",
      "--out",
      outFile,
      "--depth",
      String(p.depth),
      "--corner-radius",
      String(p.corner_radius),
      "--fin-pitch",
      String(p.fin_pitch),
      "--slope",
      String(p.slope),
      "--seed",
      String(p.seed),
      "--backdrop",
      p.backdrop,
      "--clump-spread",
      String(p.clump_spread),
      "--overhang",
      String(p.overhang),
      "--seed-density",
      String(p.seed_density),
    ];

    return await new Promise<SourceBuilding>((resolveStudy, rejectStudy) => {
      const child: ChildProcessWithoutNullStreams = spawn(
        process.env.XRAY_PYTHON_EXECUTABLE || "python",
        cliArgs,
        {
          cwd: process.cwd(),
          windowsHide: true,
          shell: false,
          env: {
            ...process.env,
            PYTHONPATH: [resolve("engine/python"), process.env.PYTHONPATH]
              .filter(Boolean)
              .join(delimiter),
          },
          stdio: ["pipe", "pipe", "pipe"],
        },
      );
      let finished = false;
      const finish = (error?: Error, value?: SourceBuilding) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
        if (error) {
          child.kill();
          rejectStudy(error);
        } else {
          resolveStudy(value!);
        }
      };
      const abort = () =>
        finish(new AssistantServiceError("Facade study generation was cancelled.", 499));
      const timer = setTimeout(
        () =>
          finish(
            new AssistantServiceError(
              "Facade study generation timed out; try lowering seed density.",
              504,
            ),
          ),
        TIMEOUT_MS,
      );
      signal?.addEventListener("abort", abort, { once: true });
      child.on("error", () =>
        finish(new AssistantServiceError("The local Python engine is unavailable.", 503)),
      );
      child.stdout.resume();
      child.stderr.resume();
      child.stdin.end();

      child.on("close", (code) => {
        void (async () => {
          if (finished) {
            if (workDir) await rm(workDir, { recursive: true, force: true }).catch(() => {});
            return;
          }
          if (code !== 0) {
            finish(
              new AssistantServiceError(
                "The Python facade study engine could not build those parameters.",
                422,
              ),
            );
            return;
          }
          try {
            const info = await stat(outFile);
            if (info.size <= 0 || info.size > MAX_OUTPUT_BYTES) {
              throw new AssistantServiceError(
                "Generated facade study exceeds the 24 MB safety limit.",
                413,
              );
            }
            const text = await readFile(outFile, "utf8");
            const json = JSON.parse(text) as unknown;
            const model = parseStudyModel(json);
            finish(undefined, model);
          } catch (error) {
            finish(
              error instanceof AssistantServiceError
                ? error
                : new AssistantServiceError(
                    error instanceof Error
                      ? error.message
                      : "Generated facade study could not be read.",
                    422,
                  ),
            );
          }
        })();
      });
      if (signal?.aborted) abort();
    });
  } finally {
    running -= 1;
    if (workDir) {
      const { rm } = await import("node:fs/promises");
      await rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}
