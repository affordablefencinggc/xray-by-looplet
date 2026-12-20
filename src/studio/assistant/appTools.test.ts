import { test } from "node:test";
import assert from "node:assert/strict";
import { createDefaultJob } from "../domain.ts";
import type { Pane } from "../store.ts";
import { emptyProject, demonstration, revise } from "../architect/model.ts";
import { changeAuthoredSheets } from "../architect/authoredSheetSet.ts";
import { createAppTools, captureCanvasImage, readCatalogSourceBuilding, type AppToolPort } from "./appTools.ts";
import {
  hasPresentController,
  registerPresentController,
  requestPresentModeControl,
  requestStreetEffectsControl,
} from "../presentControllerBridge.ts";
import { prepareArchitectElements, registerArchitectController, requestArchitectTool, hasArchitectController } from "./architectBridge.ts";
import { buildDesignedScene } from "../architect/designedScene.ts";
import type { SourceBuilding } from "../sourceBuilding.ts";
import { hashAttachment } from "./attachmentFiles.ts";
import { generatePlanTrace } from "../planTrace.ts";

function fixture() {
  const job = createDefaultJob();
  let writes = 0;
  const state = { job, pane: "sheets" as Pane, sheet: 0, hydrationStatus: "ready", persistenceHydrated: true, persistenceRecoveryBlocked: false, persistenceError: null as string | null, lastSavedJobRevision: job.revision as number | null,
    setPane(pane: Pane) { state.pane = pane; }, saveCurrentProject() { writes++; state.lastSavedJobRevision = job.revision; return { ok: true, error: null as string | null }; } };
  const calls: Array<{ action: string; args: unknown; scope?: { projectId: string; documentId: string | null; sourceSha256: string | null } }> = [];
  const port: AppToolPort = {
    getState: () => state,
    architect: async (action, args) => { calls.push({ action, args }); return { pendingDraft: false, project: emptyProject(job.id) }; },
    architectAvailable: () => false,
    capture: async () => ({ content: [{ type: "image", mimeType: "image/png", data: "fixture" }] }),
    draftsman: async (scope, action, args) => { calls.push({ action: "draftsman:" + action, args, scope }); return { action, ok: true }; },
    draftsmanAvailable: () => true,
  };
  const tools = createAppTools(port);
  return { state, port, calls, tools, get writes() { return writes; }, execute: (name: string, args: unknown) => tools.find(tool => tool.name === name)!.execute(args) };
}
const message = (result: Awaited<ReturnType<ReturnType<typeof fixture>["execute"]>>) => result.content.filter(row => row.type === "text").map(row => row.text).join("\n");

test('new coverage and wrap tools bind calculations without saving project data', async () => {
  const f = fixture(), before = structuredClone(f.state.job);
  const source = (value: number) => ({ value, sourceReference: 'Explicit synthetic QA' });
  const cases = [
    { name: 'calculate_draft_roof_sheet_coverage', input: { developedWidthM: '8', developedRunM: '9', effectiveCoverM: '.8', orderLengthM: '5', endLapM: '.2', measurementReference: 'Synthetic rectangle', supplierReference: 'Synthetic cover/order/lap' } },
    { name: 'calculate_draft_duct_wrap', input: { duct: { sections: [{ id: 'd', shape: 'rectangular', lengthM: source(10), widthM: source(.5), heightM: source(.3) }] }, wraps: [{ sectionId: 'd', insulationThicknessM: source(.025), longitudinalOverlapM: source(.05) }] } },
  ];
  for (const entry of cases) {
    const result = await f.execute(entry.name, { expectedJobId: f.state.job.id, input: entry.input });
    assert.notEqual(result.isError, true);
    const body = JSON.parse(message(result));
    assert.equal(body.projectId, f.state.job.id);
    assert.equal(body.verifiedQuoteEligible, false);
    if (entry.name.includes('sheet')) { assert.equal(body.sheets, 20); assert.equal(body.orderedLinearM, 100); }
    else assert.ok(Math.abs(body.wrapAreaM2 - 18.5) < 1e-9);
    assert.equal((await f.execute(entry.name, { expectedJobId: 'foreign', input: entry.input })).isError, true);
    assert.equal((await f.execute(entry.name, { expectedJobId: f.state.job.id, input: { ...entry.input, verified: true } })).isError, true);
  }
  assert.deepEqual(f.state.job, before);
  assert.equal(f.writes, 0);
});

test('draft industry tools bind to the current project and preserve draft arithmetic without saving', async () => {
  const f = fixture();
  const before = structuredClone(f.state.job);
  const input = { planes: [{ id: 'qa-plane', grossPlanAreaM2: 80, measurementReference: 'User supplied synthetic 80m2',
    pitchDegrees: Math.atan(3 / 4) * 180 / Math.PI, pitchReference: 'User supplied 3:4 rise/run',
    openings: [{ id: 'qa-opening', planAreaM2: 4, measurementReference: 'User supplied synthetic 4m2' }] }] };
  const roof = JSON.parse(message(await f.execute('calculate_draft_roof_area', { expectedJobId: f.state.job.id, input })));
  assert.ok(Math.abs(roof.totals.netTrueAreaM2 - 95) < 1e-9);
  assert.equal(roof.projectId, f.state.job.id);
  assert.equal(roof.verifiedQuoteEligible, false);
  assert.equal(roof.status, 'draft-calculation');
  const operand = (value: number) => ({ value, sourceReference: 'Explicit synthetic user input' });
  const duct = JSON.parse(message(await f.execute('calculate_draft_duct_material', { expectedJobId: f.state.job.id,
    input: { sections: [{ id: 'qa-duct', shape: 'rectangular', lengthM: operand(10), widthM: operand(.5), heightM: operand(.3) }] } })));
  assert.equal(duct.developedAreaM2, 16);
  assert.equal(duct.sheetMassKg, null);
  assert.equal(duct.verifiedQuoteEligible, false);
  const classified = JSON.parse(message(await f.execute('classify_draft_quantities', { expectedJobId: f.state.job.id, input: {
    hierarchyId: 'qa', hierarchyRevision: '1', nodes: [{ id: 'roof', label: 'Roof', parentId: null }],
    items: [{ id: 'a', quantity: '0.1', unit: 'm2', evidence: 'sample', source: null }, { id: 'b', quantity: '0.2', unit: 'm2', evidence: 'sample', source: null }],
    assignments: [{ itemId: 'a', nodeId: 'roof' }],
  } })));
  assert.equal(classified.totals[0].quantity, '0.3');
  assert.deepEqual(classified.unclassifiedItemIds, ['b']);
  assert.equal(classified.verifiedQuoteEligible, false);
  assert.deepEqual(f.state.job, before);
  assert.equal(f.writes, 0);
  assert.equal((await f.execute('calculate_draft_roof_area', { expectedJobId: 'another-project', input })).isError, true);
  f.state.persistenceRecoveryBlocked = true;
  assert.equal((await f.execute('calculate_draft_roof_area', { expectedJobId: f.state.job.id, input })).isError, true);
});

test('imported source reads require project binding and refuse same-ID replacement during the read', async () => {
  const f = fixture(), textSource = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L10 10"/></svg>';
  const blob = new Blob([textSource], { type: "image/svg+xml" }), sourceSha = await hashAttachment(blob), replacementSha = "e".repeat(64);
  const binary = { documentId: "synthetic-source", name: "synthetic-plan.svg", kind: "svg" as const, mimeType: "image/svg+xml",
    sizeBytes: blob.size, sha256: sourceSha, bytes: new Uint8Array(await blob.arrayBuffer()) };
  const document = { id: binary.documentId, name: binary.name, kind: "svg" as const, importedAt: "2026-10-19T00:00:00.000Z",
    pageCount: 1, sha256: sourceSha, source: "web" as const };
  const initial = { ...f.state, job: { ...f.state.job, documents: [document], activeDocumentId: document.id },
    activePlanProjectId: f.state.job.id, activePlanBinary: binary,
    assetReadiness: { document: { state: "ready", message: null }, photos: {} } };
  f.port.getState = () => ({ ...initial, activePlanProjectId: "another-project" });
  const unbound = await f.execute("read_assistant_file", { expectedJobId: f.state.job.id, fileId: document.id });
  assert.equal(unbound.isError, true);
  assert.match(message(unbound), /not loaded with matching bytes in this project/);

  let stateReads = 0;
  f.port.getState = () => {
    stateReads++;
    if (stateReads === 1) return initial;
    return { ...initial, job: { ...initial.job, documents: [{ ...document, sha256: replacementSha }] },
      activePlanBinary: { ...binary, sha256: replacementSha } };
  };
  const staleRead = await f.execute("read_assistant_file", { expectedJobId: f.state.job.id, fileId: document.id });
  assert.equal(staleRead.isError, true);
  assert.match(message(staleRead), /active source changed while reading/);
});

test('listing assistant attachments does not depend on an active drawing finishing its load', async () => {
  const f = fixture(), document = { id: 'synthetic-loading-source', name: 'synthetic-plan.pdf', kind: 'pdf' as const,
    importedAt: '2026-10-19T00:00:00.000Z', pageCount: 1, sha256: 'a'.repeat(64), source: 'web' as const };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  const fakeRequest = (result: unknown) => {
    const request: { result?: unknown; onsuccess?: () => void } = {};
    queueMicrotask(() => { request.result = result; request.onsuccess?.(); });
    return request;
  };
  const fakeDatabase = { transaction: () => ({ objectStore: () => ({ index: () => ({ getAll: () => fakeRequest([]) }) }) }), close() {} };
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: { open: () => fakeRequest(fakeDatabase) } as unknown as IDBFactory });
  try {
    f.port.getState = () => ({ ...f.state, job: { ...f.state.job, activeDocumentId: document.id, documents: [document] },
      activePlanProjectId: null, activePlanBinary: null,
      assetReadiness: { document: { state: 'loading', message: null }, photos: {} } });
    const result = await f.execute('read_assistant_file', { expectedJobId: f.state.job.id });
    assert.equal(result.isError, undefined);
    assert.deepEqual(JSON.parse(message(result)), { files: [], total: 0, nextOffset: null,
      evidence: 'User attachments; governing revision and calibration not established.' });
  } finally {
    if (previous) Object.defineProperty(globalThis, 'indexedDB', previous);
    else Reflect.deleteProperty(globalThis, 'indexedDB');
  }
});

test("SDK-free tools expose strict schemas; project context reports real recovery and save state", async () => {
  const f = fixture();
  assert.deepEqual(f.tools.map(tool => tool.name), [
    "search_standards_library",
    "read_workflow_route",
    "read_assistant_file", "read_source_geometry", "prepare_source_room", "read_project_context", "navigate_workspace", "read_work_packet", "read_work_packet_event", "read_architect_design",
    "draw_architect_elements", "undo_architect_change", "capture_workspace_image",
    "save_project", "control_draftsman", "read_draftsman_status",
    "read_workbench_structure", "read_source_building",
    "read_source_sheets", "manage_source_sheet", "read_takeoff_evidence", "read_price_books", "capture_project_backup",
    "edit_architect_elements", "calibrate_source_sheet", "trace_takeoff_run", "review_takeoff_item", "remove_takeoff_trace", "import_price_book", "export_design_file", "generate_render_visualisation",
    "show_design_in_model", "hide_designed_model", "build_design_from_plan_trace",
    'calculate_draft_roof_area', 'calculate_draft_duct_material', 'classify_draft_quantities',
    'calculate_draft_plumbing',
    'calculate_draft_roof_sheet_coverage', 'calculate_draft_duct_wrap',
    'set_present_mode', 'set_street_effects',
    'read_gate_status', 'switch_stage',
    'update_site_survey', 'create_bcf_issue', 'add_priced_line', 'update_scope_checklist', 'add_project_memory_note',
    'run_mep_coordination',
    'generate_parametric_tower', 'run_structural_analysis', 'run_code_compliance_audit', 'run_qs_cost_plan',
    'xray_bootstrap', 'get_engineering_playbook', 'get_run_state', 'start_run', 'claim_step', 'complete_step', 'close_run',
  ]);
  for (const tool of f.tools) { assert.equal(tool.inputSchema.type, "object"); assert.equal(tool.inputSchema.additionalProperties, false); }
  f.state.hydrationStatus = "error"; f.state.persistenceRecoveryBlocked = true;
  const result = await f.execute("read_project_context", {}), value = JSON.parse(message(result));
  assert.equal(value.projectId, f.state.job.id); assert.equal(value.hydration, "error"); assert.equal(value.recoveryBlocked, true);
  assert.equal(f.writes, 0);
  assert.equal((await f.execute("read_project_context", { extra: true })).isError, true);
});


test("navigation selects only known panes and refuses changed or recovering projects", async () => {
  const f = fixture(), args = { expectedJobId: f.state.job.id, pane: "sketch" };
  assert.equal((await f.execute("navigate_workspace", args)).isError, undefined); assert.equal(f.state.pane, "sketch");
  assert.equal((await f.execute("navigate_workspace", { ...args, pane: "delete-all" })).isError, true);
  assert.equal((await f.execute("navigate_workspace", { ...args, expectedJobId: "other" })).isError, true);
  f.state.persistenceRecoveryBlocked = true;
  assert.equal((await f.execute("navigate_workspace", { ...args, pane: "model" })).isError, true);
  assert.equal(f.state.pane, "sketch"); assert.equal(f.writes, 0);
});

test("pending architectural gesture prevents navigation away", async () => {
  const f = fixture(); f.state.pane = "sketch"; f.port.architectAvailable = () => true;
  f.port.architect = async () => ({ pendingDraft: true });
  const result = await f.execute("navigate_workspace", { expectedJobId: f.state.job.id, pane: "model" });
  assert.equal(result.isError, true); assert.match(message(result), /Finish or cancel/); assert.equal(f.state.pane, "sketch");
});

test("pending source trace or calibration is preserved instead of navigating", async () => {
  const f = fixture();
  for (const pending of [{ pending: [{ x: 1, y: 2 }] }, { calibrationCapture: { points: [{ x: 1, y: 2 }] } }]) {
    f.port.getState = () => ({ ...f.state, ...pending });
    const result = await f.execute("navigate_workspace", { expectedJobId: f.state.job.id, pane: "sketch" });
    assert.equal(result.isError, true); assert.equal(f.state.pane, "sheets");
  }
});

test("save tool checks main revision and reports only confirmed readback success", async () => {
  const f = fixture(), args = { expectedJobId: f.state.job.id, expectedRevision: f.state.job.revision };
  assert.equal((await f.execute("save_project", { ...args, expectedRevision: args.expectedRevision + 1 })).isError, true); assert.equal(f.writes, 0);
  assert.equal((await f.execute("save_project", args)).isError, undefined); assert.equal(f.writes, 1);
  f.state.saveCurrentProject = () => ({ ok: false, error: "Quota refused" });
  assert.match(message(await f.execute("save_project", args)), /Quota refused/);
  f.state.lastSavedJobRevision = null;
  f.state.saveCurrentProject = () => ({ ok: true, error: null });
  assert.equal((await f.execute("save_project", args)).isError, true);
});

test("project switch during pending navigation inspection prevents any pane mutation", async () => {
  const f = fixture(), previousId = f.state.job.id; f.state.pane = "sketch";
  f.port.architectAvailable = () => true;
  f.port.architect = async () => { f.state.job = createDefaultJob(); return { pendingDraft: false }; };
  const result = await f.execute("navigate_workspace", { expectedJobId: previousId, pane: "model" });
  assert.equal(result.isError, true); assert.equal(f.state.pane, "sketch");
});

test("drawing and undo validation block malformed arguments before reaching the UI controller", async () => {
  const f = fixture(), args = { expectedJobId: f.state.job.id, expectedRevision: 1 };
  assert.equal((await f.execute("draw_architect_elements", { ...args, operations: [{ kind: "delete", id: "a" }] })).isError, true);
  assert.equal((await f.execute("undo_architect_change", { ...args, expectedRevision: 0 })).isError, true);
  assert.equal((await f.execute("read_architect_design", { expectedJobId: "wrong" })).isError, true);
  assert.equal(f.calls.length, 0);
  f.port.architect = async () => { throw Error("Saved design changed in another window"); };
  const result = await f.execute("undo_architect_change", args);
  assert.equal(result.isError, true); assert.match(message(result), /another window/);
});

test("capture does not return an image if the project changes while waiting for a rendered frame", async () => {
  const f = fixture(), previousId = f.state.job.id;
  f.port.capture = async () => { f.state.job = createDefaultJob(); return { content: [{ type: "image", mimeType: "image/png", data: "must-not-return" }] }; };
  const result = await f.execute("capture_workspace_image", { expectedJobId: previousId, target: "architect" });
  assert.equal(result.isError, true); assert.ok(result.content.every(part => part.type === "text"));
});

test("append batch creates real hosted geometry and retains existing authored sheet layouts", () => {
  const p = changeAuthoredSheets(emptyProject("tools"), { type: "add" }), before = structuredClone(p), levelId = p.levels[0].id;
  const result = prepareArchitectElements(p, { expectedJobId: p.id, expectedRevision: p.revision, operations: [
    { kind: "wall", ref: "north", levelId, a: [0, 0], b: [8000, 0], heightMm: 3000, name: "North wall" },
    { kind: "door", ref: "entry", wallRef: "north", offsetMm: 1500, widthMm: 900, heightMm: 2100, tag: "D-01", hinge: "left", swing: "in" },
    { kind: "window", wallRef: "north", offsetMm: 4500, widthMm: 1800, heightMm: 1200, sillMm: 900, tag: "W-01", hinge: "right", swing: "out" },
    { kind: "line", levelId, a: [0, 3000], b: [8000, 3000] },
    { kind: "room", levelId, point: [4000, 1500], name: "Workroom" },
  ] });
  assert.equal(result.draft.walls.length, 1); assert.equal(result.draft.openings.length, 2);
  assert.equal(result.draft.openings[0].wallId, result.draft.walls[0].id);
  assert.equal(result.created.find(row => row.ref === "entry")!.id, result.draft.openings[0].id);
  assert.equal(result.draft.lines.length, 1); assert.equal(result.draft.roomTags.length, 1);
  assert.equal(result.notices.length, 1); assert.ok(result.draft.walls[0].layers.every(layer => layer.rateM2 === null));
  assert.deepEqual(result.draft.sheetSet, p.sheetSet); assert.deepEqual(p, before);
  assert.equal(revise(p, result.draft).revision, p.revision + 1);
});

test("invalid hosted opening rejects the whole append batch without modifying the project", () => {
  const p = emptyProject("tools"), before = JSON.stringify(p);
  const args = { expectedJobId: p.id, expectedRevision: p.revision, operations: [
    { kind: "wall", ref: "short", levelId: p.levels[0].id, a: [0, 0], b: [1000, 0] },
    { kind: "door", wallRef: "short", offsetMm: 500, widthMm: 2000, heightMm: 2100, tag: "D-01", hinge: "left", swing: "in" },
  ] };
  assert.throws(() => prepareArchitectElements(p, args), /fit within/);
  assert.equal(JSON.stringify(p), before);
  assert.throws(() => prepareArchitectElements(p, { ...args, expectedRevision: 99 }), /revision changed/);
  assert.throws(() => prepareArchitectElements(p, { ...args, expectedJobId: "other" }), /project changed/);
  assert.throws(() => prepareArchitectElements(p, { ...args, operations: [args.operations[0], args.operations[0]] }), /references must be unique/);
});

test("wall template copies reviewed layer properties with independent layer identities", () => {
  const p = demonstration("tools"), wall = p.walls[0];
  wall.layers[0].rateM2 = 42; wall.layers[0].supplierReference = "Reviewed fixture"; wall.layers[0].rateRevision = "2026-09";
  const result = prepareArchitectElements(p, { expectedJobId: p.id, expectedRevision: p.revision, operations: [{ kind: "wall", levelId: p.levels[0].id, a: [12000, 0], b: [16000, 0], templateWallId: wall.id }] });
  const added = result.draft.walls.at(-1)!;
  assert.equal(added.layers[0].rateM2, 42); assert.equal(added.layers[0].supplierReference, "Reviewed fixture");
  assert.notEqual(added.layers[0].id, wall.layers[0].id); assert.deepEqual(result.notices, []);
});

test("active controller registration is lifecycle-safe and unmounted tools fail honestly", async () => {
  const old = registerArchitectController({ read: () => "old", draw: () => "old", undo: () => "old" });
  const newer = registerArchitectController({ read: () => "current", draw: () => { throw Error("Pending drawing"); }, undo: () => { throw Error("No history"); } });
  old(); assert.equal(hasArchitectController(), true);
  assert.equal(await requestArchitectTool("read", { expectedJobId: "tools" }), "current");
  await assert.rejects(requestArchitectTool("undo", { expectedJobId: "tools", expectedRevision: 1 }), /No history/);
  newer(); assert.equal(hasArchitectController(), false);
  await assert.rejects(requestArchitectTool("read", { expectedJobId: "tools" }), /Open Sketch/);
});

test("canvas capture exports real source draw pixels and refuses absent or transparent renders", async () => {
  let copied = false, alpha = 255;
  const source = { width: 2000, height: 1000, dataset: { frameCount: "12" }, getBoundingClientRect: () => ({ width: 500, height: 250 }) };
  const output = { width: 0, height: 0, getContext: () => ({ drawImage: (image: unknown) => { assert.equal(image, source); copied = true; }, getImageData: () => ({ data: new Uint8ClampedArray([10, 20, 30, alpha]) }) }), toDataURL: () => "data:image/png;base64,iVBORw0KGgo=" };
  const doc = { querySelector: () => source, createElement: () => output } as unknown as Document;
  const result = await captureCanvasImage("architect", doc);
  assert.equal(copied, true); assert.equal(output.width, 1536); assert.equal(output.height, 768);
  assert.equal(result.content[1].type, "image");
  alpha = 0; await assert.rejects(captureCanvasImage("architect", doc), /no visible pixels/);
  source.dataset.frameCount = "0"; await assert.rejects(captureCanvasImage("architect", doc), /render before capturing/);
  const absent = { querySelector: () => null } as unknown as Document;
  await assert.rejects(captureCanvasImage("source-building", absent), /not visible/);
});


test("draftsman controls require current ready project and mounted Model without navigation", async () => {
  const f=fixture(), args={expectedJobId:f.state.job.id,action:"play"};
  assert.equal((await f.execute("control_draftsman",args)).isError,true);
  assert.equal(f.state.pane,"sheets");assert.equal(f.calls.length,0);
  f.state.pane="model";
  assert.equal((await f.execute("control_draftsman",args)).isError,undefined);
  assert.equal(f.calls.at(-1)?.action,"draftsman:play");
  assert.deepEqual(f.calls.at(-1)?.scope,{projectId:f.state.job.id,documentId:f.state.job.activeDocumentId,sourceSha256:null});
  for(const input of [{...args,expectedJobId:"changed"},{...args,action:"seek"},{...args,action:"blueprint"},{...args,action:"section_cut"},{...args,action:"dimensions"},{...args,action:"plan_book"},{...args,action:"cancel"},{...args,action:"unknown"},{...args,action:"jump_storey",storey:-1}]) assert.equal((await f.execute("control_draftsman",input)).isError,true);
  assert.equal(f.calls.length,1);
  f.state.persistenceRecoveryBlocked=true;
  assert.equal((await f.execute("control_draftsman",args)).isError,true);assert.equal(f.calls.length,1);
  f.state.persistenceRecoveryBlocked=false;f.port.draftsmanAvailable=()=>false;
  assert.equal((await f.execute("control_draftsman",args)).isError,true);assert.equal(f.calls.length,1);
});
test("draftsman status validates inputs and exit is explicit animation cancellation",async()=>{
  const f=fixture();f.state.pane="model";
  assert.equal((await f.execute("read_draftsman_status",{expectedJobId:f.state.job.id})).isError,undefined);
  assert.equal(f.calls.at(-1)?.action,"draftsman:status");
  assert.equal((await f.execute("read_draftsman_status",{expectedJobId:f.state.job.id,extra:true})).isError,true);
  assert.equal((await f.execute("read_draftsman_status",{})).isError,true);
  assert.equal((await f.execute("control_draftsman",{expectedJobId:f.state.job.id,action:"exit"})).isError,undefined);
  assert.equal(f.calls.at(-1)?.action,"draftsman:exit");
});
test("draftsman async result is not credited to a switched project",async()=>{
  const f=fixture();f.state.pane="model";const id=f.state.job.id;
  f.port.draftsman=async()=>{f.state.job={...f.state.job,id:"changed"};return {active:true};};
  assert.equal((await f.execute("control_draftsman",{expectedJobId:id,action:"play"})).isError,true);
});

test("Model mode mounts the design as an inferred designed scene, selects Model and can be hidden again", async () => {
  const f = fixture(), design = demonstration(f.state.job.id);
  let mounted: SourceBuilding | null | undefined;
  f.port.architectAvailable = () => true;
  f.port.architect = async (action, args) => { f.calls.push({ action, args }); return { ready: true, pendingDraft: false, project: structuredClone(design) }; };
  f.port.mountDesignedModel = scene => { mounted = scene; };
  const result = await f.execute("show_design_in_model", { expectedJobId: f.state.job.id, expectedRevision: design.revision });
  assert.equal(result.isError, undefined, message(result));
  const receipt = JSON.parse(message(result));
  assert.equal(receipt.mounted, true); assert.equal(receipt.origin, "designed"); assert.equal(receipt.evidence, "inferred"); assert.equal(receipt.building, "designed");
  assert.equal(receipt.designRevision, design.revision); assert.equal(receipt.walls, 5); assert.equal(receipt.openings, 3); assert.equal(receipt.storeys, 1);
  assert.equal(f.state.pane, "model");
  assert.ok(mounted);
  assert.equal(mounted.objects.length, receipt.objects);
  assert.equal(mounted.source.sha256, receipt.sceneSha256);
  assert.ok(mounted.objects.every(part => part.evidenceState === "inferred" && part.sourceRefs.every(ref => ref.evidenceState === "inferred")));
  assert.deepEqual(f.calls.map(call => call.action), ["read"]);
  const summary = await readCatalogSourceBuilding({ expectedJobId: f.state.job.id, building: "designed", category: "wall" }, () => mounted ?? null) as { origin: string; sample: boolean; title: string; matched: number; evidence: { inferred: number; traced: number } };
  assert.equal(summary.origin, "designed"); assert.equal(summary.sample, false); assert.equal(summary.title, "Designed model");
  assert.equal(summary.matched, summary.evidence.inferred); assert.equal(summary.evidence.traced, 0);
  const hidden = await f.execute("hide_designed_model", { expectedJobId: f.state.job.id });
  assert.equal(hidden.isError, undefined, message(hidden)); assert.equal(mounted, null); assert.equal(JSON.parse(message(hidden)).mounted, false);
  await assert.rejects(readCatalogSourceBuilding({ expectedJobId: f.state.job.id, building: "designed" }, () => null), /show_design_in_model/);
  assert.equal(f.state.pane, "model"); assert.equal(f.writes, 0);
});

for (const displayMode of ['wireframe', 'solid'] as const) {
  test(`Model display ${displayMode} is reported only after the viewer confirms it`, async () => {
    const f = fixture(), design = demonstration(f.state.job.id);
    let mounts = 0;
    f.port.architectAvailable = () => true;
    f.port.architect = async () => ({ ready: true, project: design });
    f.port.mountDesignedModel = () => { mounts++; };
    const args = { expectedJobId: design.id, expectedRevision: design.revision, displayMode };
    assert.equal((await f.execute('show_design_in_model', args)).isError, true);
    assert.equal(mounts, 0);
    f.port.setModelDisplay = async (projectId, revision, mode) => {
      assert.equal(projectId, design.id); assert.equal(revision, design.revision); assert.equal(mode, displayMode);
      assert.equal(f.state.pane, 'model');
    };
    const receipt = await f.execute('show_design_in_model', args);
    assert.equal(receipt.isError, undefined, message(receipt));
    assert.equal(JSON.parse(message(receipt)).displayMode, displayMode);
    f.port.setModelDisplay = async () => { throw Error('Viewer confirmation failed'); };
    assert.equal((await f.execute('show_design_in_model', args)).isError, true);
    f.port.setModelDisplay = async () => { f.state.job = { ...f.state.job, id: 'other-project' }; };
    assert.equal((await f.execute('show_design_in_model', args)).isError, true);
  });
}

test("Model mode refuses a same-job source change during the awaited design read", async () => {
  const f = fixture(), design = demonstration(f.state.job.id);
  const original = f.state.job.activeDocumentId;
  let mounted = 0;
  f.port.architectAvailable = () => true;
  f.port.mountDesignedModel = () => { mounted++; };
  f.port.architect = async () => {
    f.state.job = { ...f.state.job, activeDocumentId: "new-source" };
    return { ready: true, project: design };
  };
  const result = await f.execute("show_design_in_model", { expectedJobId: design.id });
  assert.equal(result.isError, true);
  assert.match(message(result), /active drawing changed/);
  assert.equal(mounted, 0);
  assert.equal(f.state.pane, "sheets");
  assert.notEqual(f.state.job.activeDocumentId, original);
  assert.equal(f.writes, 0);
});

test("Model mount receives captured source scope for atomic live-store validation", async () => {
  const f = fixture(), design = demonstration(f.state.job.id);
  f.port.architectAvailable = () => true;
  f.port.architect = async () => ({ ready: true, project: design });
  f.port.mountDesignedModel = (_scene, scope) => {
    assert.deepEqual(scope, { jobId: f.state.job.id, documentId: f.state.job.activeDocumentId, sha256: null });
  };
  assert.equal((await f.execute("show_design_in_model", { expectedJobId: design.id })).isError, undefined);
});

test("Model mode refuses stale revisions, pending work, empty designs, changed projects and sessions without a viewer", async () => {
  const f = fixture(), design = demonstration(f.state.job.id), args = { expectedJobId: f.state.job.id, expectedRevision: design.revision };
  let mounted = 0;
  f.port.architectAvailable = () => true;
  f.port.architect = async () => ({ ready: true, pendingDraft: false, project: structuredClone(design) });
  assert.match(message(await f.execute("show_design_in_model", args)), /unavailable/);
  f.port.mountDesignedModel = () => { mounted++; };
  assert.match(message(await f.execute("show_design_in_model", { ...args, expectedRevision: design.revision + 1 })), /revision changed/);
  assert.equal((await f.execute("show_design_in_model", { ...args, extra: true })).isError, true);
  const getState = f.port.getState;
  f.port.getState = () => ({ ...f.state, pending: [{ x: 1, y: 2 }] });
  assert.match(message(await f.execute("show_design_in_model", args)), /pending trace/);
  f.port.getState = getState;
  f.port.architect = async () => ({ ready: true, pendingDraft: true, project: structuredClone(design) });
  assert.match(message(await f.execute("show_design_in_model", args)), /pending draft/);
  f.port.architect = async () => ({ ready: false, blocked: true, error: "Design recovery is still running", project: structuredClone(design) });
  assert.match(message(await f.execute("show_design_in_model", args)), /recovery is still running/);
  f.port.architect = async () => ({ ready: true, pendingDraft: false, project: emptyProject(f.state.job.id) });
  assert.match(message(await f.execute("show_design_in_model", { expectedJobId: f.state.job.id })), /no walls, slabs or roofs/);
  const previousId = f.state.job.id;
  f.port.architect = async () => { f.state.job = createDefaultJob(); return { ready: true, pendingDraft: false, project: structuredClone(design) }; };
  assert.equal((await f.execute("show_design_in_model", { expectedJobId: previousId, expectedRevision: design.revision })).isError, true);
  assert.equal(mounted, 0); assert.equal(f.state.pane, "sheets");
  assert.equal((await f.execute("hide_designed_model", { expectedJobId: previousId })).isError, true);
  f.state.persistenceRecoveryBlocked = true;
  assert.equal((await f.execute("hide_designed_model", { expectedJobId: f.state.job.id })).isError, true);
  assert.equal(f.writes, 0);
});

test("Model mode opens the Architectural workspace through the existing UI when its controller is not mounted", async () => {
  const f = fixture(), design = demonstration(f.state.job.id), panes: Pane[] = [];
  let opened: string | null = null, available = false, mounted: SourceBuilding | null = null;
  const setPane = f.state.setPane; f.state.setPane = pane => { panes.push(pane); setPane(pane); };
  f.port.architectAvailable = () => available;
  f.port.openArchitectWorkspace = async id => { opened = id; available = true; };
  f.port.architect = async () => { if (!available) throw Error("Open Sketch first"); return { ready: true, pendingDraft: false, project: structuredClone(design) }; };
  f.port.mountDesignedModel = scene => { mounted = scene; };
  const result = await f.execute("show_design_in_model", { expectedJobId: f.state.job.id });
  assert.equal(result.isError, undefined, message(result));
  assert.equal(opened, f.state.job.id); assert.deepEqual(panes, ["sketch", "model"]); assert.equal(f.state.pane, "model"); assert.ok(mounted);
  const g = fixture(); g.port.architectAvailable = () => false; g.port.mountDesignedModel = () => {};
  assert.match(message(await g.execute("show_design_in_model", { expectedJobId: g.state.job.id })), /Architectural workspace/);
  assert.equal(g.state.pane, "sheets");
});

test("designed scenes built for Model mode are the same pure geometry the scene builder produces", () => {
  const design = demonstration("job"), scene = buildDesignedScene(design);
  assert.equal(scene.summary.status, "designed"); assert.equal(scene.sourceSheets[0].role, "designed");
});

test("build_design_from_plan_trace returns persisted door/window schedule, room list, and closing no-mount guidance", async () => {
  const f = fixture();
  const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a]); // %PDF-1.4\n
  const sha256 = await hashAttachment(new Blob([pdfBytes], { type: "application/pdf" }));
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => ({
    positions: [x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1],
    indices: [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7],
  });
  const part = (id: string, category: SourceBuilding["objects"][number]["category"], label: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, note = ""): SourceBuilding["objects"][number] => ({
    id, category, label, level: category === "roof" ? "roof" : "ground", material: category, ...box(x0, y0, z0, x1, y1, z1),
    evidenceState: "traced", sourceRefs: [{ page: 8, region: [0, 0, 1, 1], evidenceState: "traced", note }],
  });
  const scene: SourceBuilding = {
    schema: "xray.source-building/v1",
    source: { name: "ebden.pdf", sha256, pageCount: 12, title: "Ebden Street" },
    units: "m",
    coordinateSystem: "right-handed Y-up metres",
    bounds: { min: [0, 0, 0], max: [14.51, 3.4, 8.41] },
    materials: { wall: { color: "#cccccc" }, door: { color: "#886644" }, window: { color: "#66aaff" }, room: { color: "#dddddd" }, roof: { color: "#555555" } },
    objects: [
      part("w-n", "wall", "North wall", 0, 0, 0, 14.51, 2.7, 0.09),
      part("w-s", "wall", "South wall", 0, 0, 8.32, 14.51, 2.7, 8.41),
      part("w-w", "wall", "West wall", 0, 0, 0, 0.09, 2.7, 8.41),
      part("w-e", "wall", "East wall", 14.42, 0, 0, 14.51, 2.7, 8.41),
      part("d1", "door", "D01 Entry 1390", 3.0, 0, 0, 4.39, 2.09, 0.09, "D01"),
      part("w1", "window", "W01 Living 2050", 8.0, 0.583, 0, 10.05, 2.04, 0.09, "W01"),
      part("rm1", "room", "Living", 4.0, 0, 2.0, 10.0, 0.1, 6.0),
      part("rf1", "roof", "5 deg skillion roof", 0, 2.7, 0, 14.51, 3.4, 8.41, "5 deg skillion"),
    ],
    assumptions: ["Skillion roof at 5 deg."],
    sourceSheets: [{ page: 8, title: "Floor plan", width: 841, height: 594, role: "plan" }],
    summary: { floors: 1, wallRuns: 4, openings: 2, roofFaces: 1, objects: 8, visibleNamedRooms: 1, method: "plan-trace", status: "traced" },
  };
  const binary = { documentId: "doc-ebden", name: "ebden.pdf", kind: "pdf" as const, mimeType: "application/pdf", sizeBytes: pdfBytes.length, sha256, bytes: pdfBytes };
  await generatePlanTrace(binary, 8, undefined, (async () => new Response(JSON.stringify({
    schema: "xray.plan-trace-result/v1",
    selection: { mode: "selected", page: 8, checkedPages: 1, traceablePages: 1, failedPages: 0 },
    scene,
  }), { status: 200, headers: { "content-type": "application/json" } })) as unknown as typeof fetch);

  let design = emptyProject(f.state.job.id);
  f.port.getState = () => ({ ...f.state, activePlanProjectId: f.state.job.id, activePlanBinary: binary });
  f.port.architect = async (action, args) => {
    if (action === "read") return { ready: true, pendingDraft: false, project: structuredClone(design) };
    if (action === "draw") {
      const prepared = prepareArchitectElements(design, args);
      design = revise(design, prepared.draft);
      return { saved: true, designRevision: design.revision };
    }
    throw Error(`Unexpected action ${action}`);
  };

  const result = await f.execute("build_design_from_plan_trace", { expectedJobId: f.state.job.id, page: 8, wallThicknessMm: 90 });
  assert.equal(result.isError, undefined, message(result));
  const receipt = JSON.parse(message(result));
  assert.equal(receipt.built, true);
  assert.equal(receipt.designRevision, 2);
  assert.deepEqual(receipt.footprintMm, { widthMm: 14510, depthMm: 8410 });
  assert.deepEqual(receipt.doorWindowSchedule, [
    { tag: "D01", typeMark: "D01", kind: "door", openingType: "hinged", widthMm: 1390, heightMm: 2090, sillMm: 0 },
    { tag: "W01", typeMark: "W01", kind: "window", openingType: "sliding-window", widthMm: 2050, heightMm: 1457, sillMm: 583 },
  ]);
  assert.deepEqual(receipt.rooms, ["Living"]);
  assert.deepEqual(receipt.roomNames, ["Living"]);
  assert.match(receipt.note, /Design is already built, validated, and saved/);
  assert.match(receipt.note, /do NOT call show_design_in_model or capture_workspace_image unless the user explicitly requested a 3D viewer render/i);

  // #204: Calling build_design_from_plan_trace a second time on an already-built project replaces cleanly instead of duplicating walls or bumping tags.
  const second = await f.execute("build_design_from_plan_trace", { expectedJobId: f.state.job.id, page: 8, wallThicknessMm: 90 });
  assert.equal(second.isError, undefined, message(second));
  const secondReceipt = JSON.parse(message(second));
  assert.equal(secondReceipt.built, true);
  assert.equal(secondReceipt.replacedExistingDesign, true);
  assert.equal(secondReceipt.previousCounts.walls, 4);
  assert.equal(design.walls.length, 4, "replaced existing walls cleanly rather than duplicating");
  assert.deepEqual(secondReceipt.doorWindowSchedule.map((o: { tag: string }) => o.tag), ["D01", "W01"]);

  // Attached-PDF fallback: even when no source PDF is open in Drawings, build_design_from_plan_trace traces the project's attached PDF directly.
  f.port.getState = () => ({ ...f.state, activePlanProjectId: null, activePlanBinary: null });
  f.port.resolveAttachedPdf = async (jobId) => (jobId === f.state.job.id ? { ...binary, documentId: "attached:att-1", name: "nangana-dd.pdf" } : null);
  const fromAttachment = await f.execute("build_design_from_plan_trace", { expectedJobId: f.state.job.id, page: 8, wallThicknessMm: 90 });
  assert.equal(fromAttachment.isError, undefined, message(fromAttachment));
  const attReceipt = JSON.parse(message(fromAttachment));
  assert.equal(attReceipt.built, true);
  assert.equal(attReceipt.sourceOrigin, "attached-pdf");
  assert.equal(attReceipt.sourceFile, "nangana-dd.pdf");

  // When neither an open source PDF nor an attached PDF exists, fail closed with clear guidance.
  f.port.resolveAttachedPdf = async () => null;
  const missing = await f.execute("build_design_from_plan_trace", { expectedJobId: f.state.job.id, page: 8 });
  assert.equal(missing.isError, true);
  assert.match(message(missing), /Open a source PDF drawing or attach a PDF plan/i);
});

test("targeted design reads page the current revision, recover the last roofs and isolate clash pairs without writing", async () => {
  const f = fixture(), project = demonstration(f.state.job.id);
  const expectedJobId = project.id, expectedRevision = project.revision;
  const roof = project.roofs[0];
  assert.ok(roof);
  project.roofs = Array.from({length: 42}, (_, i) => ({ ...roof, id: "roof-" + i }));
  const a = project.walls[0];
  project.walls = [a, { ...a, id: "clashing", a: [a.a[0] + 500, a.a[1]], b: [a.b[0] + 500, a.b[1]] }];
  const before = structuredClone(project);
  f.port.architect = async (action, input) => {
    assert.equal(action, "read");
    assert.deepEqual(input, { expectedJobId });
    return { project, pendingDraft: false, ready: true };
  };
  const read = async (opts: Record<string, unknown>) => f.execute("read_architect_design", { expectedJobId, ...opts });
  const page = JSON.parse(message(await read({ section: "roofs" })));
  assert.equal(page.total, 42);
  assert.equal(page.nextOffset, 40);
  assert.equal(page.designRevision, expectedRevision);
  assert.equal(page.project, undefined);
  const last = JSON.parse(message(await read({ section: "roofs", offset: page.nextOffset, expectedRevision })));
  assert.deepEqual(last.items.map((item: { id: string }) => item.id), ["roof-40", "roof-41"]);
  assert.equal(last.nextOffset, null);
  const checks = JSON.parse(message(await read({ section: "checks", expectedRevision })));
  assert.equal(checks.clearanceMm, 100);
  assert.ok(checks.hardCount >= 1);
  assert.deepEqual(new Set([checks.items[0].elementAId, checks.items[0].elementBId]), new Set([a.id, "clashing"]));
  assert.equal(JSON.parse(message(await read({ section: "stairs", expectedRevision }))).total, project.stairs?.length ?? 0);
  for (const bad of [{expectedJobId: "other"}, {section: "roofs", expectedRevision: expectedRevision + 1},
    {section: "roofs", offset: 40}, {section: "roofs", clearanceMm: 70}, {section: "checks", clearanceMm: -1},
    {section: "roofs", expectedRevision, offset: 80}, {section: "unknown"}]) {
    assert.equal((await read(bad)).isError, true);
  }
  assert.deepEqual(project, before);
  assert.equal(f.writes, 0);
});

test("set_present_mode and set_street_effects validate strictly, require Model pane, and stay view-only (#20)", async () => {
  const f = fixture();
  const before = structuredClone(f.state.job);
  const calls: Array<{ tool: string; args: unknown }> = [];
  let available = true;
  f.port.presentModeAvailable = () => available;
  f.port.setPresentMode = async (_scope, args) => {
    calls.push({ tool: "set_present_mode", args });
    return { enabled: true, ...(args as Record<string, unknown>), viewOnly: true };
  };
  f.port.setStreetEffects = async (_scope, args) => {
    calls.push({ tool: "set_street_effects", args });
    return { presentModeEnabled: true, settings: { shade: 40, gaps: 50, aggregate: 60, wear: 30 }, compare: true, viewOnly: true };
  };

  // Refused outside Model pane
  assert.equal((await f.execute("set_present_mode", { expectedJobId: f.state.job.id, timePreset: "golden" })).isError, true);
  assert.equal((await f.execute("set_street_effects", { expectedJobId: f.state.job.id, shade: 40 })).isError, true);
  assert.equal(calls.length, 0);

  f.state.pane = "model";
  // Rejects invalid / empty arguments
  assert.equal((await f.execute("set_present_mode", { expectedJobId: f.state.job.id })).isError, true);
  assert.equal((await f.execute("set_present_mode", { expectedJobId: f.state.job.id, timePreset: "midnight" })).isError, true);
  assert.equal((await f.execute("set_street_effects", { expectedJobId: f.state.job.id })).isError, true);
  assert.equal((await f.execute("set_street_effects", { expectedJobId: f.state.job.id, shade: 150 })).isError, true);
  assert.equal((await f.execute("set_street_effects", { expectedJobId: f.state.job.id, unknown: 1 })).isError, true);
  assert.equal(calls.length, 0);

  // Valid calls route cleanly without writing project data
  const presentRes = await f.execute("set_present_mode", {
    expectedJobId: f.state.job.id,
    enabled: true,
    timePreset: "golden",
    glassStyle: "warm-bronze",
    frameFinish: "brushed-bronze",
    reframe: true,
  });
  assert.equal(presentRes.isError, undefined, message(presentRes));
  const presentBody = JSON.parse(message(presentRes));
  assert.equal(presentBody.timePreset, "golden");
  assert.equal(presentBody.glassStyle, "warm-bronze");
  assert.equal(presentBody.viewOnly, true);

  const streetRes = await f.execute("set_street_effects", {
    expectedJobId: f.state.job.id,
    shade: 40,
    gaps: 50,
    aggregate: 60,
    wear: 30,
    compare: true,
  });
  assert.equal(streetRes.isError, undefined, message(streetRes));
  const streetBody = JSON.parse(message(streetRes));
  assert.equal(streetBody.compare, true);
  assert.equal(streetBody.viewOnly, true);

  // Refuses when recovery blocked or controller unavailable or project changed mid-call
  f.state.persistenceRecoveryBlocked = true;
  assert.equal((await f.execute("set_present_mode", { expectedJobId: f.state.job.id, enabled: false })).isError, true);
  f.state.persistenceRecoveryBlocked = false;
  available = false;
  assert.equal((await f.execute("set_street_effects", { expectedJobId: f.state.job.id, reset: true })).isError, true);
  available = true;
  assert.deepEqual(f.state.job, before);
  assert.equal(f.writes, 0);

  // Project switch mid-call is rejected cleanly
  const origId = f.state.job.id;
  f.port.setPresentMode = async () => {
    f.state.job = { ...f.state.job, id: "switched-project" };
    return { enabled: true };
  };
  assert.equal((await f.execute("set_present_mode", { expectedJobId: origId, enabled: true })).isError, true);
  assert.equal(f.writes, 0);
});

test("presentControllerBridge enforces scope identity and clean unregistration (#20)", async () => {
  const scopeA = { projectId: "p-a", documentId: null, sourceSha256: null, sceneId: "designed", sceneSha256: "sha-a" };
  let active = true;
  const unregister = registerPresentController(
    scopeA,
    {
      setPresentMode: (input) => ({
        enabled: input.enabled ?? true,
        timePreset: input.timePreset ?? "morning",
        glassStyle: input.glassStyle ?? "coastal-smoked",
        frameFinish: input.frameFinish ?? "monument-black",
        landscape: input.landscape ?? true,
        entourage: input.entourage ?? true,
        tiltShift: input.tiltShift ?? false,
        reframed: Boolean(input.reframe),
        activeSceneId: null,
        activeSceneName: null,
        availableScenes: [],
        viewOnly: true,
      }),
      setStreetEffects: (input) => ({
        presentModeEnabled: true,
        settings: {
          shade: input.shade ?? 45,
          gaps: input.gaps ?? 45,
          aggregate: input.aggregate ?? 55,
          wear: input.wear ?? 40,
        },
        compare: input.compare ?? false,
        viewOnly: true,
      }),
    },
    () => active,
  );
  try {
    assert.equal(hasPresentController({ projectId: "p-a", documentId: null, sourceSha256: null }), true);
    assert.equal(hasPresentController({ projectId: "p-b", documentId: null, sourceSha256: null }), false);
    const snap = await requestPresentModeControl({ timePreset: "dusk" }, { projectId: "p-a", documentId: null, sourceSha256: null });
    assert.equal(snap.timePreset, "dusk");
    const street = await requestStreetEffectsControl({ shade: 70, compare: true }, { projectId: "p-a", documentId: null, sourceSha256: null });
    assert.equal(street.settings.shade, 70);
    assert.equal(street.compare, true);
    active = false;
    await assert.rejects(
      requestPresentModeControl({ enabled: false }, { projectId: "p-a", documentId: null, sourceSha256: null }),
      /project, drawing or model changed|not currently active/i,
    );
  } finally {
    unregister();
    assert.equal(hasPresentController(), false);
  }
});

test("run_mep_coordination reads live design, seeds multi-trade spec, reports footing clashes and routing summary", async () => {
  const f = fixture();
  const base = emptyProject(f.state.job.id);
  const gId = base.levels[0]!.id;
  const project = prepareArchitectElements(base, {
    expectedJobId: base.id,
    expectedRevision: base.revision,
    operations: [
      { kind: "footprint", levelId: gId, points: [[0, 0], [8000, 0], [8000, 6000], [0, 6000]] },
      { kind: "footing", levelId: gId, footingKind: "pier-footing", center: [3000, 3000], shape: "round", widthMm: 450, depthMm: 450, heightMm: 2400, tag: "BP1" },
      { kind: "truss", levelId: gId, trussKind: "fink", a: [0, 0], b: [0, 6000], pitchDeg: 22.5, overhangMm: 450, spacingMm: 900, elevationMm: 2700, tag: "T1" },
      { kind: "service-point", levelId: gId, serviceType: "stormwater-outlet", hostKind: "free", point: [3050, 3000], heightMm: 0, tag: "SW1" },
    ],
  }).draft;
  f.port.architectAvailable = () => true;
  f.port.architect = async (action) => {
    assert.equal(action, "read");
    return { project, ready: true, blocked: false, error: null, pendingDraft: false };
  };
  let seenSpecCount = 0;
  f.port.runServiceRouting = async (spec) => {
    const typed = spec as { services: Array<{ id: string; trade: "hvac" | "plumbing" | "electrical" | "fire" }> };
    seenSpecCount = typed.services.length;
    return {
      report: {
        schema: "xray.service-report/v1",
        units: "mm",
        designSha256: "b".repeat(64),
        status: "routed",
        blocked: [],
        scope: "Mock MEP coordination run.",
        routedLengthMm: 18400,
        obstacles: [{ id: "BP1", box: [[2775, 2775, -2400], [3225, 3225, 0]] }],
        services: typed.services.map((s) => ({
          id: s.id,
          trade: s.trade,
          status: "routed" as const,
          lengthMm: 4600,
          bends: 2,
        })),
      },
      files: {
        "schedule.csv": "YQ==",
        "sheet.svg": "YQ==",
        "report.json": "YQ==",
      },
    };
  };
  const result = await f.execute("run_mep_coordination", { expectedJobId: f.state.job.id });
  assert.equal(result.isError, undefined);
  const parsed = JSON.parse(message(result));
  assert.equal(seenSpecCount, 4);
  assert.equal(parsed.status, "routed");
  assert.equal(parsed.routedCount, 4);
  assert.equal(parsed.blockedCount, 0);
  assert.equal(parsed.routedLengthMm, 18400);
  assert.equal(parsed.counts.footings, 1);
  assert.equal(parsed.counts.trusses, 1);
  assert.equal(parsed.counts.servicePoints, 1);
  assert.equal(parsed.clashCounts.footingClashes, 1);
  assert.equal(parsed.servicePointClashes[0].kind, "footing-clash");
});

test("run_mep_coordination auto-zones multi-storey towers into per-storey-batch when mode is omitted", async () => {
  const f = fixture();
  const base = emptyProject(f.state.job.id);
  const gId = base.levels[0]!.id;
  const tower = prepareArchitectElements(base, {
    expectedJobId: base.id,
    expectedRevision: base.revision,
    operations: [
      { kind: "extrude", baseLevelId: gId, points: [[0, 0], [18000, 0], [18000, 14000], [0, 14000]], storeys: 5, storeyHeightMm: 3400, levelNamePrefix: "Tower", slabs: true, roof: false },
    ],
  }).draft;
  f.port.architectAvailable = () => true;
  f.port.architect = async () => ({ project: tower, ready: true, blocked: false, error: null, pendingDraft: false });
  let seenZoneCount = 0;
  let savedStudyRoutes = 0;
  f.port.saveServiceStudy = (_proj, study) => {
    savedStudyRoutes = study.routes.length;
    return true;
  };
  f.port.runServiceBatch = async ({ project: batchSpec }) => {
    seenZoneCount = batchSpec.zones.length;
    return {
      ok: true,
      schema: "xray.service-batch-report/v1",
      report: {
        schema: "xray.service-batch-report/v1",
        id: batchSpec.id,
        revision: batchSpec.revision,
        units: "mm",
        designSha256: "c".repeat(64),
        bounds: [[0, 0, 0], [18000, 14000, 17000]],
        status: "routed",
        blocked: [],
        failed: [],
        routedCount: seenZoneCount * 4,
        routedLengthMm: seenZoneCount * 24000,
        routedLengthMmByTrade: { hvac: 30000, electrical: 30000, plumbing: 30000, fire: 30000 },
        scope: "Mock multi-storey batch coordination.",
        obstacles: [],
        zones: batchSpec.zones.map((z) => ({ id: z.id, status: "routed" as const, routedLengthMm: 24000 })),
        services: batchSpec.zones.flatMap((z) =>
          z.request.services.map((s) => ({
            id: s.id,
            zone: z.id,
            label: `${z.id}/${s.id}`,
            trade: s.trade,
            status: "routed" as const,
            size: s.size,
            points: [s.start, s.end],
            lengthMm: 6000,
            bends: 0,
          })),
        ),
      },
      files: { "report.json": "YQ==" },
    };
  };
  const result = await f.execute("run_mep_coordination", { expectedJobId: f.state.job.id });
  assert.equal(result.isError, undefined);
  const parsed = JSON.parse(message(result));
  assert.equal(seenZoneCount, 5);
  assert.equal(parsed.mode, "per-storey-batch");
  assert.equal(parsed.status, "routed");
  assert.equal(parsed.persistedTo3d, true);
  assert.equal(parsed.verticalRiserCount, 4);
  assert.equal(parsed.persistedRouteCount, 24);
  assert.equal(savedStudyRoutes, 24);
  assert.equal(parsed.mepPhysics.risers.length, 4);
  assert.ok(parsed.mepPhysics.summary.totalCoolingLoadKw > 0);
  assert.equal(parsed.zoneCount, 5);
  assert.equal(parsed.routedCount, 20);
  assert.equal(parsed.failedCount, 0);
  assert.equal(parsed.counts.levels, 5);
});

test("enterprise MCP suite: generate_parametric_tower -> run_structural_analysis (with autoSize + AUD delta) -> run_code_compliance_audit -> run_qs_cost_plan", async () => {
  const f = fixture();
  let liveProject = emptyProject(f.state.job.id);
  f.port.architectAvailable = () => true;
  f.port.architect = async (action, args) => {
    if (action === "read") {
      return { project: liveProject, ready: true, blocked: false, error: null, pendingDraft: false };
    }
    if (action === "replace") {
      const payload = args as { draft: typeof liveProject };
      liveProject = { ...payload.draft, revision: liveProject.revision + 1 };
      return { saved: true, designRevision: liveProject.revision };
    }
    throw Error(`Unexpected architect action: ${action}`);
  };

  // 1. Generate a 22-level tower (2 basement + 3 podium + 17 tower)
  const genRes = await f.execute("generate_parametric_tower", {
    expectedJobId: f.state.job.id,
    name: "Surfers Enterprise Tower",
    occupancy: "mixed-use",
    basementLevels: 2,
    podiumLevels: 3,
    towerLevels: 17,
  });
  assert.equal(genRes.isError, undefined, message(genRes));
  const gen = JSON.parse(message(genRes));
  assert.equal(gen.saved, true);
  assert.equal(gen.summary.totalLevels, 22);
  assert.equal(gen.summary.fireStairCores, 2);
  assert.ok(gen.summary.elevatorCount >= 4);
  assert.ok(gen.counts.columns > 200);
  assert.ok(gen.counts.footings > 10);

  // 2. Deliberately undersize Ground columns to 250x250 mm so tower load takedown fails axial capacity & autoSize fixes them with a real AUD cost delta
  const groundLevel = liveProject.levels.find(l => Math.abs(l.elevation) < 1)!;
  liveProject = {
    ...liveProject,
    columns: (liveProject.columns ?? []).map(c =>
      c.levelId === groundLevel.id ? { ...c, widthMm: 250, depthMm: 250 } : c,
    ),
  };

  const structFailRes = await f.execute("run_structural_analysis", {
    expectedJobId: f.state.job.id,
    windRegion: "B",
    autoSize: false,
  });
  assert.equal(structFailRes.isError, undefined, message(structFailRes));
  const structFail = JSON.parse(message(structFailRes));
  assert.equal(structFail.summary.overallStatus, "FAIL");
  assert.ok(structFail.failingColumns.length >= 1);

  const structFixRes = await f.execute("run_structural_analysis", {
    expectedJobId: f.state.job.id,
    windRegion: "B",
    autoSize: true,
  });
  assert.equal(structFixRes.isError, undefined, message(structFixRes));
  const structFix = JSON.parse(message(structFixRes));
  assert.equal(structFix.autoSized, true);
  assert.equal(structFix.saved, true);
  assert.equal(structFix.afterSummary.overallStatus, "PASS");
  assert.ok(structFix.changedMembersCount >= 1);
  assert.ok(structFix.costDelta.deltaExGstAud > 0, "Auto-sizing concrete column must reflect positive AUD cost delta");

  // 3. True 2D Dijkstra NCC egress & AS 1428.1 accessibility audit
  const codeRes = await f.execute("run_code_compliance_audit", {
    expectedJobId: f.state.job.id,
    occupancy: "mixed-use",
  });
  assert.equal(codeRes.isError, undefined, message(codeRes));
  const code = JSON.parse(message(codeRes));
  assert.equal(code.summary.overallStatus, "PASS");
  assert.equal(code.summary.floorsChecked, 22);
  assert.equal(code.summary.floorsFailed, 0);
  assert.equal(code.summary.accessibilityIssues, 0);

  // 4. Composite AIQS elemental cost plan & NLA efficiency
  const qsRes = await f.execute("run_qs_cost_plan", {
    expectedJobId: f.state.job.id,
    occupancy: "mixed-use",
  });
  assert.equal(qsRes.isError, undefined, message(qsRes));
  const qs = JSON.parse(message(qsRes));
  assert.equal(qs.currency, "AUD");
  assert.equal(qs.tradePackages.length, 5);
  assert.ok(qs.metrics.gfaM2 > 15000);
  assert.ok(qs.metrics.netToGrossPercent >= 65 && qs.metrics.netToGrossPercent <= 95);
  assert.ok(qs.metrics.costPerM2GfaExGst >= 1200 && qs.metrics.costPerM2GfaExGst <= 7500);
  assert.ok(qs.totals.totalIncGstAud > 20_000_000);
});
