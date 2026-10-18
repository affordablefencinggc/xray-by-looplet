import { AssistantServiceError } from "./assistantAi.server.ts";
import { planTraceAccess } from "./planTrace.server.ts";
import { wallFramingRequestSchema, wallFramingResultSchema, type WallFramingResult } from "../studio/wallFraming.ts";
import type { ChildProcessWithoutNullStreams } from "node:child_process";

/** Same posture as the plan-trace bridge: local development and loopback only, cross-site requests refused. */
export const wallFramingAccess = planTraceAccess;

const TIMEOUT_MS = 20_000;
const MAX_OUTPUT_BYTES = 2 * 1024 * 1024;
const MAX_CONCURRENT = 4;
let running = 0;

/**
 * Run the Python wall framing protocol for one validated request. The Python engine does the arithmetic and the cut
 * optimisation; this only validates what goes in and what comes out, bounds the process, and never returns a partial result.
 */
export async function runWallFraming(raw: unknown, signal?: AbortSignal): Promise<WallFramingResult> {
  const parsed = wallFramingRequestSchema.safeParse(raw);
  if (!parsed.success) throw new AssistantServiceError(`Invalid wall framing request: ${parsed.error.issues[0]?.message ?? "check the inputs"}.`, 400);
  if (running >= MAX_CONCURRENT) throw new AssistantServiceError("The framing calculator is busy. Try again in a moment.", 409);
  signal?.throwIfAborted();
  running += 1;
  try {
    const { spawn } = await import("node:child_process");
    const { resolve, delimiter } = await import("node:path");
    return await new Promise<WallFramingResult>((resolveResult, rejectResult) => {
      const child: ChildProcessWithoutNullStreams = spawn(process.env.XRAY_PYTHON_EXECUTABLE || "python", ["-B", "-m", "xray.wall_framing_protocol"], {
        cwd: process.cwd(),
        windowsHide: true,
        shell: false,
        env: { ...process.env, PYTHONPATH: [resolve("engine/python"), process.env.PYTHONPATH].filter(Boolean).join(delimiter) },
        stdio: ["pipe", "pipe", "pipe"],
      });
      const chunks: Buffer[] = [];
      let bytes = 0;
      let finished = false;
      const finish = (error?: Error, value?: WallFramingResult) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
        if (error) {
          child.kill();
          rejectResult(error);
        } else resolveResult(value!);
      };
      const abort = () => finish(new AssistantServiceError("The framing calculation was cancelled.", 499));
      const timer = setTimeout(() => finish(new AssistantServiceError("The framing calculation timed out; nothing was changed.", 504)), TIMEOUT_MS);
      signal?.addEventListener("abort", abort, { once: true });
      child.on("error", () => finish(new AssistantServiceError("The local Python engine is unavailable.", 503)));
      child.stdin.on("error", () => finish(new AssistantServiceError("The Python engine could not read the request.", 502)));
      child.stderr.resume();
      child.stdout.on("data", (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > MAX_OUTPUT_BYTES) finish(new AssistantServiceError("The framing result exceeds its safe size; nothing was returned.", 413));
        else chunks.push(chunk);
      });
      child.on("close", (code) => {
        if (finished) return;
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as { error?: unknown };
          if (code !== 0 || typeof body.error === "string")
            throw new AssistantServiceError(typeof body.error === "string" ? body.error : "The framing calculation failed; nothing was returned.", 422);
          const checked = wallFramingResultSchema.safeParse(body);
          if (!checked.success) throw new AssistantServiceError("The Python engine returned an unexpected framing result; nothing was used.", 422);
          finish(undefined, checked.data);
        } catch (error) {
          finish(error instanceof AssistantServiceError ? error : new AssistantServiceError("The framing calculation returned unreadable output.", 422));
        }
      });
      if (signal?.aborted) abort();
      else child.stdin.end(JSON.stringify(parsed.data));
    });
  } finally {
    running -= 1;
  }
}
