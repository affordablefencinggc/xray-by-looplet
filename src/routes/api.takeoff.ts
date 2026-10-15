import { createFileRoute } from "@tanstack/react-router";

const MAX_UPLOAD_BYTES = 30 * 1024 * 1024;
const MAX_VIEW_PDF_BYTES = 24 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set([".pdf", ".dxf", ".svg", ".ifc"]);

export const Route = createFileRoute("/api/takeoff")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const pageUrl = new URL(request.url);
        const origin = request.headers.get("origin");
        const localHost = /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(pageUrl.hostname);
        if (process.env.NODE_ENV !== "development" || !localHost) {
          return Response.json({ error: "Plan processing is available in the local desktop workspace." }, { status: 404 });
        }
        if (!origin || origin !== pageUrl.origin) {
          return Response.json({ error: "The upload must come from this local workspace." }, { status: 403 });
        }

        const declaredLength = Number(request.headers.get("content-length") || 0);
        if (declaredLength > MAX_UPLOAD_BYTES) {
          return Response.json({ error: "This plan is larger than the 30 MB local upload limit." }, { status: 413 });
        }
        const filename = pageUrl.searchParams.get("name") || "plan.pdf";
        const extension = (await import("node:path")).extname(filename).toLowerCase();
        if (!ALLOWED_EXTENSIONS.has(extension)) {
          return Response.json({ error: "Choose a PDF, DXF, SVG, or IFC plan." }, { status: 415 });
        }

        const reader = request.body?.getReader();
        if (!reader) return Response.json({ error: "No plan data was received." }, { status: 400 });
        const chunks: Uint8Array[] = [];
        let totalBytes = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          totalBytes += value.byteLength;
          if (totalBytes > MAX_UPLOAD_BYTES) {
            await reader.cancel();
            return Response.json({ error: "This plan is larger than the 30 MB local upload limit." }, { status: 413 });
          }
          chunks.push(value);
        }
        if (totalBytes === 0) return Response.json({ error: "The selected plan is empty." }, { status: 400 });
        const data = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));

        const [{ mkdir, mkdtemp, readFile, rm, writeFile }, { tmpdir }, { join, resolve }, { spawn }] = await Promise.all([
          import("node:fs/promises"), import("node:os"), import("node:path"), import("node:child_process"),
        ]);
        const root = process.cwd();
        const engineRoot = resolve(root, "engine");
        const tempRoot = await mkdtemp(join(tmpdir(), "xray-local-"));
        const sourcePath = join(tempRoot, `plan${extension}`);
        const outputDir = join(tempRoot, "out");
        await mkdir(outputDir);
        try {
          await writeFile(sourcePath, data, { flag: "wx" });
          const python = process.env.XRAY_PYTHON || (process.platform === "win32" ? "python" : "python3");
          const child = spawn(python, ["-B", "-m", "xray", "run", sourcePath, "--out", outputDir, "--model", "--view"], {
            cwd: root,
            env: {
              ...process.env,
              PYTHONPATH: [join(engineRoot, "python"), process.env.PYTHONPATH].filter(Boolean).join(process.platform === "win32" ? ";" : ":"),
              PYTHONDONTWRITEBYTECODE: "1",
              NEEDLE_TELEMETRY: "0",
              DO_NOT_TRACK: "1",
            },
            windowsHide: true,
            stdio: ["ignore", "pipe", "pipe"],
          });
          const run = await new Promise<{ code: number | null; text: string }>((resolveRun, rejectRun) => {
            let stdout = "";
            let stderr = "";
            let settled = false;
            const timer = setTimeout(() => child.kill(), 120_000);
            const collect = (current: string, chunk: Buffer) => current + chunk.toString("utf8");
            child.stdout.on("data", (chunk: Buffer) => { stdout = collect(stdout, chunk).slice(-200_000); });
            child.stderr.on("data", (chunk: Buffer) => { stderr = collect(stderr, chunk).slice(-200_000); });
            child.once("error", (error) => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              rejectRun(error);
            });
            child.once("close", (code) => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              resolveRun({ code, text: `${stderr}\n${stdout}` });
            });
            request.signal.addEventListener("abort", () => child.kill(), { once: true });
          });
          if (run.code !== 0) {
            const detail = /\b(unsupported|encrypted|too large|empty|could not be parsed|unreadable)\b/i.exec(run.text)?.[0];
            return Response.json({ error: detail ? `The engine rejected this file: ${detail}.` : "The engine could not read this plan. Check that it is a valid PDF, DXF, SVG, or IFC file." }, { status: 422 });
          }

          const [takeoffText, modelText] = await Promise.all([
            readFile(join(outputDir, "plan.xray.json"), "utf8"),
            readFile(join(outputDir, "plan.model.json"), "utf8"),
          ]);
          const takeoff = JSON.parse(takeoffText) as { document?: { path?: string } };
          const model = JSON.parse(modelText) as { source?: { name?: string } };
          const displayName = filename.replace(/[\\/\0\r\n]/g, "_").slice(0, 160) || "plan";
          if (takeoff.document) takeoff.document.path = displayName;
          if (model.source) model.source.name = displayName;
          // A CAD source also yields a PDF view of its sheet (engine viewpdf.py).
          // It is optional: a missing or oversized view just means no page viewer.
          let view: { map: unknown; pdf: string } | null = null;
          try {
            const [mapText, pdfBytes] = await Promise.all([
              readFile(join(outputDir, "plan.view.json"), "utf8"),
              readFile(join(outputDir, "plan.view.pdf")),
            ]);
            if (pdfBytes.byteLength > 0 && pdfBytes.byteLength <= MAX_VIEW_PDF_BYTES) {
              const map = JSON.parse(mapText) as { source?: string };
              map.source = displayName;
              view = { map, pdf: pdfBytes.toString("base64") };
            }
          } catch {
            view = null;
          }
          return Response.json({
            schema: "xray.model-result/v1",
            takeoff,
            model,
            view,
          }, { headers: { "Cache-Control": "no-store" } });
        } catch (error) {
          if (request.signal.aborted) return new Response(null, { status: 499 });
          console.error("Local X-Ray engine request failed", error instanceof Error ? error.message : "unknown error");
          return Response.json({ error: "The local plan engine failed while processing this file." }, { status: 500 });
        } finally {
          await rm(tempRoot, { recursive: true, force: true });
        }
      },
    },
  },
});
