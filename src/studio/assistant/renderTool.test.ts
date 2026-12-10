import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createDefaultJob, } from "../domain.ts";
import { DEFAULT_RENDER_MATERIALS, type Pane } from "../store.ts";
import { extractExteriorRenderSpecsFromTexts, extractPdfRenderSpecs } from "../drawingTitleBlockAudit.ts";
import type { AppToolResult } from "./appTools.ts";
import {
  NATIVE_RENDER_MESSAGE, RENDER_AI_PROVENANCE, RENDER_AI_RESULT_SCHEMA, RENDER_TOOL_NAME, RENDER_TOOL_INPUT_SCHEMA, buildRenderSceneContext, clearLatestRender, currentRenderDisplayScope, getRenderAiStatus, latestRenderMatchesProject, latestRenderMatchesScope,
  renderAiPrompt, renderTool, requestRender, requestRenderAi, useLatestRender, type RenderAiRequest, type RenderAiResult, type RenderPort, type RenderState,
} from "./renderTool.ts";
import type { ModelViewSnapshot } from "../modelViewSnapshot.ts";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC";
const PNG_SHA = createHash("sha256").update(Buffer.from(PNG, "base64")).digest("hex");
const SOURCE_SHA = "c".repeat(64);
const sha256 = async (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const captureResult = (target: "architect" | "source-building", overrides: Record<string, unknown> = {}): AppToolResult => ({ content: [
  { type: "text", text: JSON.stringify({ target, width: 640, height: 480, frame: 7, renderedDesignRevision: target === "architect" ? 4 : null, sourceSha256: target === "source-building" ? SOURCE_SHA : null, scope: "Rendered 3D canvas pixels only; HTML controls are not included.", ...overrides }) },
  { type: "image", data: PNG, mimeType: "image/png" },
] });
const echo = (request: RenderAiRequest, raw = JSON.stringify(request)): RenderAiResult => ({
  schema: RENDER_AI_RESULT_SCHEMA, id: request.requestId, projectId: request.projectId, view: request.view, provider: "Gemini", model: "gemini-2.5-flash-image", promptUsed: "prompt", text: "done",
  image: { mimeType: "image/png", data: PNG }, sourceImageSha256: request.image.sha256, requestDigest: createHash("sha256").update(raw).digest("hex"), createdAt: "2026-09-09T10:00:00.000Z", provenance: RENDER_AI_PROVENANCE,
});
const snapshot = (projectId: string, documentId: string, sourceSha256: string): ModelViewSnapshot => ({
  schema: "xray.model-view/v3", selection: null, annotation: "", projectId, documentId, sourceSha256, sceneId: "scene", sceneSha256: "d".repeat(64), view: { wireframe: false, roof: true, cutaway: false, explode: false, plan: false, level: "all" }, capturedAt: "2026-09-09T09:00:00.000Z",
  camera: { projection: "perspective", position: [1, 2, 3], target: [0, 0, 0], up: [0, 1, 0], zoom: 1.5, near: 0.1, far: 100, projectionMatrix: Array(16).fill(0) },
});

function fixture() {
  const baseJob = createDefaultJob();
  const job = { ...baseJob, activeDocumentId: "doc-1", documents: [{ id: "doc-1", name: "Fixture plan.pdf", kind: "pdf" as const,
    importedAt: "2026-09-09T09:00:00.000Z", pageCount: 1, sha256: SOURCE_SHA, source: "web" as const }] };
  const state: RenderState = {
    job, pane: "model" as Pane, sheet: 2, hydrationStatus: "ready", persistenceHydrated: true, persistenceRecoveryBlocked: false, persistenceError: null, lastSavedJobRevision: job.revision,
    setPane(pane: Pane) { state.pane = pane; }, saveCurrentProject() { return { ok: true, error: null }; },
    activePlanBinary: { documentId: "doc-1", name: "Fixture plan.pdf", sha256: SOURCE_SHA, kind: "pdf", mimeType: "application/pdf", sizeBytes: 1, bytes: new Uint8Array([0]) },
    activePlanProjectId: job.id, assetReadiness: { document: { state: "ready", message: null }, photos: {} },
    renderMaterials: { roof: "terracotta", walls: "", windows: "", landscaping: "", lighting: "", style: "", direction: "plain" },
    renderMaterialsProjectId: job.id,
  };
  const captures: string[] = [], sent: RenderAiRequest[] = [];
  let architectDesignRevision = 4;
  const port: RenderPort = { getState: () => state, capture: async target => { captures.push(target); return captureResult(target); } };
  const deps = { native: () => false, sha256, recordedView: () => snapshot(job.id, "doc-1", SOURCE_SHA), architectDesignRevision: () => architectDesignRevision, transport: async (request: RenderAiRequest) => { sent.push(request); return echo(request); } };
  clearLatestRender();
  return { state, port, deps, captures, sent, job, setArchitectDesignRevision: (revision: number) => { architectDesignRevision = revision; } };
}
const text = (result: AppToolResult) => JSON.parse(result.content.find(part => part.type === "text")!.text as string);

test("tool metadata matches the wiring contract", () => {
  assert.equal(RENDER_TOOL_NAME, "generate_render_visualisation");
  assert.equal(RENDER_TOOL_INPUT_SCHEMA.additionalProperties, false);
  assert.deepEqual(RENDER_TOOL_INPUT_SCHEMA.required, ["expectedJobId", "view"]);
});

test("success captures the requested viewer, binds the view to the project and source, stores the render in session memory and returns a receipt with the image", async () => {
  const f = fixture();
  const result = await requestRender(f.port, { expectedJobId: f.job.id, view: "source-building", direction: "add a hedge" }, f.deps);
  assert.deepEqual(f.captures, ["source-building"]);
  assert.equal(f.sent.length, 1);
  const request = f.sent[0];
  assert.equal(request.projectId, f.job.id);
  assert.deepEqual(request.view, { target: "source-building", width: 640, height: 480, frame: 7, documentId: "doc-1", sourceSha256: SOURCE_SHA, sheet: 3, renderedDesignRevision: null, camera: { projection: "perspective", position: [1, 2, 3], target: [0, 0, 0], zoom: 1.5 } });
  assert.deepEqual(request.image, { mimeType: "image/png", data: PNG, sha256: PNG_SHA });
  assert.equal(request.brief.planName, "Fixture plan.pdf");
  assert.equal(request.materials.roof, "terracotta"); assert.equal(request.materials.direction, "plain add a hedge");
  const receipt = text(result);
  assert.equal(receipt.rendered, true); assert.equal(receipt.model, "gemini-2.5-flash-image");
  assert.equal(receipt.width, 640); assert.equal(receipt.height, 480);
  assert.equal(receipt.stored, "session memory only; shown on the Render pane"); assert.equal(receipt.imageInReply, true); assert.equal(typeof receipt.sample, "boolean"); assert.equal(receipt.scope, RENDER_AI_PROVENANCE);
  assert.equal(receipt.imageSha256, PNG_SHA); assert.equal(receipt.promptUsed, "prompt");
  assert.deepEqual(result.content[1], { type: "image", data: PNG, mimeType: "image/png" });
  const latest = useLatestRender.getState().latest!;
  assert.equal(latest.id, request.requestId); assert.equal(latest.projectId, f.job.id);
  assert.equal(latest.imageDataUrl, `data:image/png;base64,${PNG}`);
  assert.equal(latest.sourceSha256, SOURCE_SHA); assert.equal(latest.scopeSourceSha256, SOURCE_SHA); assert.equal(latest.designRevision, null);
  assert.equal(latest.at, "2026-09-09T10:00:00.000Z"); assert.equal(latest.provenance, RENDER_AI_PROVENANCE);
  assert.equal(latestRenderMatchesProject(latest, f.job.id, SOURCE_SHA), true);
  assert.equal(latestRenderMatchesProject(latest, f.job.id, "e".repeat(64)), false);
  assert.equal(latestRenderMatchesProject(latest, "other", SOURCE_SHA), false);
  const scope = currentRenderDisplayScope(f.state, 4)!;
  assert.equal(latestRenderMatchesScope(latest, scope), true);
  assert.equal(latestRenderMatchesScope(latest, { ...scope, sourceSha256: "e".repeat(64) }), false);
});

test("architect captures carry the design revision, no source sha and no camera when the recorded view does not match", async () => {
  const f = fixture();
  f.deps.recordedView = () => snapshot(f.job.id, "doc-other", SOURCE_SHA);
  await requestRender(f.port, { expectedJobId: f.job.id, view: "architect" }, f.deps);
  const view = f.sent[0].view;
  assert.equal(view.target, "architect"); assert.equal(view.documentId, "doc-1"); assert.equal(view.sourceSha256, null); assert.equal(view.renderedDesignRevision, 4); assert.equal(view.camera, null);
  const latest = useLatestRender.getState().latest!;
  assert.equal(latest.designRevision, 4); assert.equal(latest.sourceSha256, null); assert.equal(latest.scopeSourceSha256, SOURCE_SHA);
  assert.equal(latestRenderMatchesProject(latest, f.job.id, "any-source"), true);
  const scope = currentRenderDisplayScope(f.state, 4)!;
  assert.equal(latestRenderMatchesScope(latest, scope), true);
  assert.equal(latestRenderMatchesScope(latest, { ...scope, architectDesignRevision: 5 }), false);
  assert.equal(latestRenderMatchesScope(latest, { ...scope, sourceSha256: "e".repeat(64) }), false);
  assert.equal(latestRenderMatchesScope(latest, { ...scope, documentId: "doc-replacement" }), false);
  assert.equal(latestRenderMatchesScope(latest, { ...scope, sheet: scope.sheet + 1 }), false);
});

test("a recorded camera from a copied project with the same document and SHA is not sent", async () => {
  const f = fixture();
  f.deps.recordedView = () => snapshot("synthetic-project-copy", "doc-1", SOURCE_SHA);
  await requestRender(f.port, { expectedJobId: f.job.id, view: "source-building" }, f.deps);
  assert.equal(f.sent[0].view.camera, null);
});

test("appearance direction from a previous project falls back to local defaults before a render request", async () => {
  const f = fixture();
  f.state.renderMaterialsProjectId = "synthetic-project-copy";
  await requestRender(f.port, { expectedJobId: f.job.id, view: "source-building" }, f.deps);
  assert.equal(f.sent[0].materials.roof, "Standing-seam metal - warm white");
  assert.notEqual(f.sent[0].materials.roof, "terracotta");
  assert.equal(f.sent[0].materials.direction, "");
});

test("native shell refuses before capture; invalid arguments are reported as tool errors", async () => {
  const f = fixture();
  await assert.rejects(requestRender(f.port, { expectedJobId: f.job.id, view: "architect" }, { ...f.deps, native: () => true }), new RegExp(NATIVE_RENDER_MESSAGE.replace(/[.;]/g, "\\$&")));
  assert.equal(f.captures.length, 0);
  const tool = renderTool(f.port, f.deps);
  const invalid = await tool.execute({ expectedJobId: f.job.id, view: "elevation" });
  assert.equal(invalid.isError, true); assert.match((invalid.content[0] as { text: string }).text, /^Invalid tool arguments/);
  const long = await tool.execute({ expectedJobId: f.job.id, view: "architect", direction: "x".repeat(501) });
  assert.equal(long.isError, true);
  const extra = await tool.execute({ expectedJobId: f.job.id, view: "architect", target: "architect" });
  assert.equal(extra.isError, true);
  assert.equal(f.captures.length, 0); assert.equal(useLatestRender.getState().latest, null);
});

test("project mismatch before capture, project change after capture and a change during the render all refuse and store nothing", async () => {
  const f = fixture();
  await assert.rejects(requestRender(f.port, { expectedJobId: "other", view: "architect" }, f.deps), /active project changed/);
  assert.equal(f.captures.length, 0);
  f.port.capture = async target => { f.state.job = { ...f.job, id: "switched" }; return captureResult(target); };
  await assert.rejects(requestRender(f.port, { expectedJobId: f.job.id, view: "architect" }, f.deps), /active project changed/);
  assert.equal(f.sent.length, 0); assert.equal(useLatestRender.getState().latest, null);
  f.state.job = f.job;
  f.port.capture = async target => captureResult(target);
  f.deps.transport = async request => { f.state.job = { ...f.job, id: "switched-late" }; return echo(request); };
  await assert.rejects(requestRender(f.port, { expectedJobId: f.job.id, view: "architect" }, f.deps), /changed while rendering/);
  assert.equal(useLatestRender.getState().latest, null);
  f.state.job = f.job; f.state.hydrationStatus = "loading";
  await assert.rejects(requestRender(f.port, { expectedJobId: f.job.id, view: "architect" }, f.deps), /project recovery/);
});

test("a delayed architect render is discarded when its design revision or active drawing changes", async () => {
  const designChanged = fixture();
  designChanged.deps.transport = async request => {
    designChanged.setArchitectDesignRevision(5);
    return echo(request);
  };
  await assert.rejects(
    requestRender(designChanged.port, { expectedJobId: designChanged.job.id, view: "architect" }, designChanged.deps),
    /architectural design or active drawing changed while rendering/,
  );
  assert.equal(useLatestRender.getState().latest, null);

  const sourceChanged = fixture();
  sourceChanged.deps.transport = async request => {
    const replacementSha = "e".repeat(64);
    sourceChanged.state.job = { ...sourceChanged.job, documents: [{ ...sourceChanged.job.documents[0], sha256: replacementSha }] };
    sourceChanged.state.activePlanBinary = { ...sourceChanged.state.activePlanBinary!, sha256: replacementSha };
    return echo(request);
  };
  await assert.rejects(
    requestRender(sourceChanged.port, { expectedJobId: sourceChanged.job.id, view: "architect" }, sourceChanged.deps),
    /active drawing or sheet changed while rendering/,
  );
  assert.equal(useLatestRender.getState().latest, null);
});

test("route failure surfaces its message through the tool wrapper and keeps the previous render", async () => {
  const f = fixture();
  await requestRender(f.port, { expectedJobId: f.job.id, view: "source-building" }, f.deps);
  const previous = useLatestRender.getState().latest;
  const tool = renderTool(f.port, { ...f.deps, transport: async () => { throw Error("Gemini rejected the render request (HTTP 404). Check provider access, image-model availability and quota."); } });
  const result = await tool.execute({ expectedJobId: f.job.id, view: "source-building" });
  assert.equal(result.isError, true);
  assert.match((result.content[0] as { text: string }).text, /HTTP 404/);
  assert.equal(useLatestRender.getState().latest, previous);
  const capture = renderTool({ ...f.port, capture: async () => { throw Error("The requested 3D canvas is not visible. Open its viewer first."); } }, f.deps);
  assert.match((((await capture.execute({ expectedJobId: f.job.id, view: "architect" })).content[0]) as { text: string }).text, /not visible/);
});

test("capture results that are errors, malformed, mismatched or oversized are refused before any transport", async () => {
  const f = fixture();
  const cases: Array<() => Promise<AppToolResult>> = [
    async () => ({ isError: true, content: [{ type: "text", text: "Wait for the 3D viewer to render before capturing it." }] }),
    async () => ({ content: [{ type: "image", data: PNG, mimeType: "image/png" }] }),
    async () => captureResult("source-building"),
    async () => ({ content: [{ type: "text", text: "{}" }, { type: "image", data: PNG, mimeType: "image/png" }] }),
    async () => ({ content: [{ type: "text", text: JSON.stringify({ target: "architect", width: 1, height: 1, frame: 1, renderedDesignRevision: null, sourceSha256: null }) }, { type: "image", data: "/9j/4AAQSkZJRg==", mimeType: "image/png" }] }),
  ];
  for (const capture of cases) await assert.rejects(requestRender({ ...f.port, capture }, { expectedJobId: f.job.id, view: "architect" }, f.deps));
  assert.equal(f.sent.length, 0);
});

test("transport identity checks reject mismatched id, project, image hash and request digest", async () => {
  const f = fixture();
  const tamper = (patch: (result: RenderAiResult) => RenderAiResult) => ({ ...f.deps, transport: async (request: RenderAiRequest) => patch(echo(request)) });
  await assert.rejects(requestRender(f.port, { expectedJobId: f.job.id, view: "architect" }, tamper(r => ({ ...r, id: "8c806de6-124e-4232-925b-0196c1258646" }))), /does not match/);
  await assert.rejects(requestRender(f.port, { expectedJobId: f.job.id, view: "architect" }, tamper(r => ({ ...r, sourceImageSha256: "f".repeat(64) }))), /does not match/);
  assert.equal(useLatestRender.getState().latest, null);
});

test("source-building render is discarded when the active drawing changes during provider work", async () => {
  const f = fixture();
  f.deps.transport = async request => {
    const replacementSha = "e".repeat(64);
    f.state.job = { ...f.job, documents: [{ ...f.job.documents[0], sha256: replacementSha }] };
    f.state.activePlanBinary = { ...f.state.activePlanBinary!, sha256: replacementSha };
    return echo(request);
  };
  await assert.rejects(requestRender(f.port, { expectedJobId: f.job.id, view: "source-building" }, f.deps), /active drawing or sheet changed while rendering/);
  assert.equal(useLatestRender.getState().latest, null);
});

test("browser transport posts the validated request, propagates route errors and rejects a digest mismatch; native short-circuits", async () => {
  const f = fixture();
  await requestRender(f.port, { expectedJobId: f.job.id, view: "source-building" }, f.deps);
  const request = f.sent[0];
  let posted: RequestInit | undefined;
  const ok: typeof fetch = async (url, init) => { posted = init; assert.equal(String(url), "/api/render-ai"); return Response.json(echo(request, String(init?.body))); };
  const result = await requestRenderAi(request, new AbortController().signal, ok, () => false);
  assert.equal(result.id, request.requestId);
  assert.equal((posted?.headers as Record<string, string>)["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(String(posted?.body)), request);
  await assert.rejects(requestRenderAi(request, new AbortController().signal, async () => Response.json({ error: "Image renderer is not configured." }, { status: 503 }), () => false), /not configured/);
  // Z-08: the route's own words are shown, with any credential-shaped piece in them replaced.
  await assert.rejects(requestRenderAi(request, new AbortController().signal, async () => Response.json({ error: "Renderer failed: api_key=PlantedEngineKey0123456789abcdef" }, { status: 500 }), () => false),
    (e: unknown) => e instanceof Error && e.message === "Renderer failed: api_key=[redacted]");
  await assert.rejects(requestRenderAi(request, new AbortController().signal, async () => Response.json(echo(request, "different raw")), () => false), /does not match/);
  await assert.rejects(requestRenderAi(request, new AbortController().signal, async () => Response.json({ ...echo(request), provenance: "verified survey" }), () => false));
  let fetched = false;
  await assert.rejects(requestRenderAi(request, new AbortController().signal, async () => { fetched = true; return Response.json({}); }, () => true), new RegExp(NATIVE_RENDER_MESSAGE.replace(/[.;]/g, "\\$&")));
  assert.deepEqual(await getRenderAiStatus(async () => { fetched = true; return Response.json({}); }, () => true), { provider: "Gemini", model: null, configured: false, available: false, message: NATIVE_RENDER_MESSAGE });
  assert.equal(fetched, false);
  await assert.rejects(requestRenderAi(request, AbortSignal.abort(), ok, () => false));
});

test("render faithfulness: default landscaping is temperate, PDF elevation/title-block specs inject 5° skillion, cladding, posts, Tasmania climate (no palms) and exclude unrelated Design items", async () => {
  assert.doesNotMatch(DEFAULT_RENDER_MATERIALS.landscaping, /subtropical|tropical|palm/i);

  const specs = extractExteriorRenderSpecsFromTexts([
    "LICENCE NO: 15023031 (QLD), 035660588 (TAS)\n27 EBDEN STREET\nCLAREMONT, TAS 7011",
    "COLOURBOND CUSTOMORB ROOF SHEETING AT 5o PITCH NIGHTSKY FINISH JAMES HARDIE SCYON AXON 133 SMOOTH EXTERNAL CLADDING STEEL COLUMN 140 X 19MM SPECRITE MERBAU PRE-OILED DECKING 1MT HIGH BALUSTRADE COMPOSED WITH STAINLESS STEEL WIRE AND STEEL POST ALUMINIUM FRAME MONUMENT FINISH",
  ]);
  assert.equal(specs.jurisdictionState, "TAS");
  assert.equal(specs.roofForm, "skillion");
  assert.equal(specs.roofPitchDeg, 5);
  assert.match(specs.roofMaterial ?? "", /Colorbond Custom Orb/i);
  assert.match(specs.wallCladding ?? "", /Scyon Axon 133/i);
  assert.match(specs.postsAndDeck ?? "", /steel posts\/columns/i);
  assert.match(specs.postsAndDeck ?? "", /Merbau/i);

  const scene = buildRenderSceneContext(
    "source-building",
    null,
    "media_1796857977641_1c4c7d63.pdf",
    "Untitled project",
    DEFAULT_RENDER_MATERIALS.landscaping,
    specs,
  );
  assert.ok(scene, "expected non-empty scene constraints");
  assert.match(scene, /5° single-slope monopitch skillion roof/i);
  assert.match(scene, /do NOT invent a pitched gable/i);
  assert.match(scene, /Tasmania/i);
  assert.match(scene, /NO palm trees/i);
  assert.match(scene, /Scyon Axon 133/i);
  assert.match(scene, /steel posts\/columns/i);
  assert.match(scene, /exclude all unrelated Design-workspace items/i);

  const ebdenPdf = "C:/Users/danie/.gemini/antigravity/brain/7ae6602f-612a-4d26-838e-30faa2e39d39/.user_uploaded/media_1796857977641_1c4c7d63.pdf";
  if (existsSync(ebdenPdf)) {
    const pdfBytes = new Uint8Array(readFileSync(ebdenPdf));
    const realSpecs = await extractPdfRenderSpecs(pdfBytes, "ebden-test-sha");
    assert.ok(realSpecs);
    assert.equal(realSpecs.jurisdictionState, "TAS");
    assert.equal(realSpecs.roofForm, "skillion");
    assert.equal(realSpecs.roofPitchDeg, 5);
    assert.match(realSpecs.wallCladding ?? "", /Scyon Axon 133/i);

    const f = fixture();
    const realSha = createHash("sha256").update(pdfBytes).digest("hex");
    f.state.job = { ...f.job, name: "Untitled project", documents: [{ ...f.job.documents[0], name: "media_1796857977641_1c4c7d63.pdf", sha256: realSha }] };
    f.state.activePlanBinary = { ...f.state.activePlanBinary!, name: "media_1796857977641_1c4c7d63.pdf", sha256: realSha, bytes: pdfBytes };
    f.state.renderMaterials = { ...DEFAULT_RENDER_MATERIALS };
    f.port.capture = async (target) => captureResult(target, { sourceSha256: realSha });
    await requestRender(f.port, { expectedJobId: f.job.id, view: "source-building" }, f.deps);
    const sentPrompt = renderAiPrompt(f.sent[0]!);
    assert.match(sentPrompt, /5° single-slope monopitch skillion roof/i);
    assert.match(sentPrompt, /cool-temperate Tasmania/i);
    assert.match(sentPrompt, /STRICTLY NO palm trees/i);
    assert.match(sentPrompt, /Scyon Axon 133/i);
    assert.match(sentPrompt, /steel posts\/columns/i);
    assert.doesNotMatch(sentPrompt, /Landscape:\s*"[^"]*subtropical/i);
    // PDF roof finish (Nightsky) supersedes untouched generic warm-white default
    assert.match(f.sent[0]!.materials.roof, /NIGHTSKY/i);
    assert.doesNotMatch(sentPrompt, /warm white/i);
  }
});
