import { z } from "zod";
import { AssistantServiceError, allowAssistantRequest } from "./assistantAi.server.ts";
import { buildDxfExportSpec } from "../studio/architect/exchange.ts";
import { validateProject, type ArchitectProject } from "../studio/architect/model.ts";
import type { ChildProcessWithoutNullStreams } from "node:child_process";

const requestSchema = z.object({
  project: z.unknown(),
});

const resultSchema = z
  .object({
    schema: z.literal("xray.architect-dxf-result/v1"),
    dxf: z.string().min(1),
    auditErrors: z.number().int().nonnegative(),
    auditFixes: z.number().int().nonnegative(),
  })
  .strict();

export function architectDxfAccess(request: Request): "host-unavailable" | "cross-site-refused" | null {
  const hostname = new URL(request.url).hostname;
  if (!["localhost", "127.0.0.1", "[::1]"].includes(hostname)) {
    return "host-unavailable";
  }
  if (!allowAssistantRequest(request)) {
    return "cross-site-refused";
  }
  return null;
}

export async function generateArchitectDxfWithEzdxf(
  projectInput: unknown,
  signal?: AbortSignal,
): Promise<{ schema: "xray.architect-dxf-result/v1"; dxf: string; auditErrors: number; auditFixes: number }> {
  let project: ArchitectProject;
  try {
    project = validateProject(projectInput);
  } catch (error) {
    throw new AssistantServiceError(
      error instanceof Error ? error.message : "Invalid architectural project payload.",
      400,
    );
  }
  signal?.throwIfAborted();
  const spec = buildDxfExportSpec(project);

  const { spawn } = await import("node:child_process");
  const { resolve, delimiter } = await import("node:path");

  return await new Promise((resolveResult, rejectResult) => {
    const child: ChildProcessWithoutNullStreams = spawn(
      process.env.XRAY_PYTHON_EXECUTABLE || "python",
      ["-B", "-m", "xray.architect_dxf"],
      {
        cwd: process.cwd(),
        windowsHide: true,
        shell: false,
        env: {
          ...process.env,
          // Windows pipes default to cp1252, which garbles non-ASCII text and breaks the XRAY_MODEL checksum.
          PYTHONUTF8: "1",
          PYTHONPATH: [resolve("engine/python"), process.env.PYTHONPATH]
            .filter(Boolean)
            .join(delimiter),
        },
        stdio: ["pipe", "pipe", "pipe"],
      },
    );

    const chunks: Buffer[] = [];
    const errChunks: Buffer[] = [];
    let bytes = 0;
    let finished = false;

    const finish = (
      error?: Error,
      value?: { schema: "xray.architect-dxf-result/v1"; dxf: string; auditErrors: number; auditFixes: number },
    ) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      if (error) {
        child.kill();
        rejectResult(error);
      } else {
        resolveResult(value!);
      }
    };

    const abort = () =>
      finish(new AssistantServiceError("DXF export was cancelled.", 499));

    const timer = setTimeout(
      () => finish(new AssistantServiceError("Server-side ezdxf DXF generation timed out.", 504)),
      30_000,
    );

    signal?.addEventListener("abort", abort, { once: true });

    child.on("error", () =>
      finish(new AssistantServiceError("The local Python ezdxf generator is unavailable.", 503)),
    );
    child.stdin.on("error", () =>
      finish(new AssistantServiceError("Could not send DXF specification to Python ezdxf.", 502)),
    );
    child.stderr.on("data", (chunk: Buffer) => {
      if (errChunks.length < 16) errChunks.push(chunk);
    });
    child.stdout.on("data", (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > 24 * 1024 * 1024) {
        finish(new AssistantServiceError("Generated DXF exceeds maximum supported size.", 413));
      } else {
        chunks.push(chunk);
      }
    });
    child.on("close", (code) => {
      if (finished) return;
      try {
        const rawText = Buffer.concat(chunks).toString("utf8");
        const parsed = JSON.parse(rawText) as Record<string, unknown>;
        if (code !== 0 || typeof parsed.error === "string") {
          const detail = typeof parsed.error === "string"
            ? parsed.error
            : Buffer.concat(errChunks).toString("utf8").trim() || "ezdxf export failed.";
          throw new AssistantServiceError(detail, 422);
        }
        const validated = resultSchema.parse(parsed);
        finish(undefined, validated);
      } catch (error) {
        finish(
          error instanceof AssistantServiceError
            ? error
            : new AssistantServiceError(
                error instanceof Error ? error.message : "Invalid ezdxf output.",
                422,
              ),
        );
      }
    });

    if (signal?.aborted) abort();
    else child.stdin.end(JSON.stringify(spec));
  });
}

export function parseArchitectDxfRequest(raw: unknown): { project: unknown } {
  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AssistantServiceError("Invalid DXF export request.", 400);
  }
  return parsed.data;
}
