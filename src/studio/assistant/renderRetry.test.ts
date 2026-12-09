import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createDefaultJob } from "../domain.ts";
import type { Pane } from "../store.ts";
import { captureCanvasImage, type AppToolResult } from "./appTools.ts";
import {
  MAX_CAPTURE_RETRIES,
  clearLatestRender,
  requestRender,
  type RenderAiRequest,
  type RenderAiResult,
  type RenderPort,
  type RenderState,
  RENDER_AI_PROVENANCE,
  RENDER_AI_RESULT_SCHEMA,
} from "./renderTool.ts";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC";
const SOURCE_SHA = "c".repeat(64);
const sha256 = async (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

function makeState(): RenderState {
  const baseJob = createDefaultJob();
  const job = {
    ...baseJob,
    activeDocumentId: "doc-1",
    documents: [
      {
        id: "doc-1",
        name: "Plan.pdf",
        kind: "pdf" as const,
        importedAt: "2026-12-09T00:00:00.000Z",
        pageCount: 1,
        sha256: SOURCE_SHA,
        source: "web" as const,
      },
    ],
  };
  const state: RenderState = {
    job,
    pane: "render" as Pane,
    sheet: 0,
    hydrationStatus: "ready",
    persistenceHydrated: true,
    persistenceRecoveryBlocked: false,
    persistenceError: null,
    lastSavedJobRevision: job.revision,
    setPane(pane: Pane) {
      state.pane = pane;
    },
    saveCurrentProject() {
      return { ok: true, error: null };
    },
    activePlanBinary: {
      documentId: "doc-1",
      name: "Plan.pdf",
      sha256: SOURCE_SHA,
      kind: "pdf",
      mimeType: "application/pdf",
      sizeBytes: 1,
      bytes: new Uint8Array([0]),
    },
    activePlanProjectId: job.id,
    assetReadiness: { document: { state: "ready", message: null }, photos: {} },
    renderMaterials: {},
    renderMaterialsProjectId: job.id,
  };
  return state;
}

const okCapture = (): AppToolResult => ({
  content: [
    {
      type: "text",
      text: JSON.stringify({
        target: "source-building",
        width: 1280,
        height: 720,
        frame: 1,
        renderedDesignRevision: null,
        sourceSha256: SOURCE_SHA,
      }),
    },
    { type: "image", data: PNG, mimeType: "image/png" },
  ],
});

const echo = (request: RenderAiRequest, raw = JSON.stringify(request)): RenderAiResult => ({
  schema: RENDER_AI_RESULT_SCHEMA,
  id: request.requestId,
  projectId: request.projectId,
  view: request.view,
  provider: "Gemini",
  model: "gemini-2.5-flash-image",
  promptUsed: "prompt",
  text: "done",
  image: { mimeType: "image/png", data: PNG },
  sourceImageSha256: request.image.sha256,
  requestDigest: createHash("sha256").update(raw).digest("hex"),
  createdAt: "2026-12-09T00:00:00.000Z",
  provenance: RENDER_AI_PROVENANCE,
});

test("#99: MAX_CAPTURE_RETRIES is 2, auto-opens viewer, retries once on transient failure, and stops after 2 failed captures", async () => {
  assert.equal(MAX_CAPTURE_RETRIES, 2);
  clearLatestRender();
  const state = makeState();
  let ensured = 0;
  let attempts = 0;
  let sent = 0;
  const port: RenderPort = {
    getState: () => state,
    ensureViewer: async () => {
      ensured++;
    },
    capture: async () => {
      attempts++;
      if (attempts === 1) throw Error("Transient blank frame");
      return okCapture();
    },
  };
  const deps = {
    native: () => false,
    sha256,
    recordedView: () => null,
    architectDesignRevision: () => null,
    transport: async (request: RenderAiRequest) => {
      sent++;
      return echo(request);
    },
  };
  await requestRender(port, { expectedJobId: state.job.id, view: "source-building" }, deps);
  assert.equal(attempts, 2);
  assert.equal(ensured, 2);
  assert.equal(sent, 1);

  // Two consecutive failures stop cleanly without calling transport
  let failedAttempts = 0;
  const failingPort: RenderPort = {
    getState: () => state,
    capture: async () => {
      failedAttempts++;
      return { isError: true, content: [{ type: "text", text: "Framebuffer empty" }] };
    },
  };
  await assert.rejects(
    requestRender(failingPort, { expectedJobId: state.job.id, view: "source-building" }, deps),
    /failed to produce a rendered frame after 2 attempts \(Framebuffer empty\)/,
  );
  assert.equal(failedAttempts, 2);
  assert.equal(sent, 1);
});

test("#99: captureCanvasImage falls back to RenderStudio offscreen capture stage canvas", async () => {
  const stageCanvas = {
    width: 1280,
    height: 720,
    dataset: {
      renderCaptureCanvas: "true",
      captureTarget: "source-building",
      modelReady: "true",
      frameCount: "1",
      sourceSha256: SOURCE_SHA,
    },
    getBoundingClientRect: () => ({ width: 1280, height: 720 }),
  };
  const output = {
    width: 0,
    height: 0,
    getContext: () => ({
      drawImage: () => {},
      getImageData: () => ({ data: new Uint8ClampedArray([10, 20, 30, 255]) }),
    }),
    toDataURL: () => "data:image/png;base64,iVBORw0KGgo=",
  };
  const doc = {
    querySelector: (selector: string) =>
      selector.includes("data-render-capture-canvas") ? stageCanvas : null,
    createElement: () => output,
  } as unknown as Document;

  const result = await captureCanvasImage("source-building", doc);
  assert.equal(result.content[1].type, "image");
  const meta = JSON.parse((result.content[0] as { text: string }).text);
  assert.equal(meta.sourceSha256, SOURCE_SHA);
});

test("R5: appTools.ts dynamically imports designedScene.ts instead of static top-level import", () => {
  const src = readFileSync(new URL("./appTools.ts", import.meta.url), "utf8");
  assert.doesNotMatch(src, /^import\s+\{\s*buildDesignedScene\s*\}\s+from\s+/m);
  assert.match(src, /await import\(["']\.\.\/architect\/designedScene\.ts["']\)/);
});
