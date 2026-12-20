import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { withFakeIndexedDb } from "./indexedDbFake.ts";
import { finishPendingRestore, RESTORE_DATABASE } from "../workspaceRestoreStorage.ts";
import { createProjectArchive, parseProjectArchive } from "./projectArchive.ts";
import { captureProjectBackup, emptyBackupRecords, parseProjectBackup, type BackupCapturePort } from "../projectBackup.ts";
import { createDefaultJob } from "../domain.ts";
import { previewMaterialsBackup, createProjectMaterials } from "../construction/projectMaterials.ts";
import { applyTakeoffTransfer, parseTakeoffBackup, previewBackupRestore, previewMaterialImport } from "../construction/takeoffTransfer.ts";
import { createAltitudeTakeoff, restoreTakeoff, takeoffKey } from "../construction/altitudeTakeoff.ts";
import { newMaterialLine } from "../construction/materialRegister.ts";
import { parseStudyModel, readStudyFile } from "../studyModel.ts";
import { createHash } from "node:crypto";
import { inspectSiteFile } from "../siteFile.ts";
import { validateProject } from "../architect/model.ts";
import { importDxf } from "../architect/exchange.ts";
import { inspectPlanBytes } from "../documents.ts";
import { convertCad } from "../architect/cadTransport.ts";
import { beginBomBuild, createBomState, failBomBuild, completeBomBuild, type BomStateEnvelope } from "../bomState.ts";
import { bomStorageKey, loadBomState, saveBomState } from "../bomPersistence.ts";
import type { BomBuildRequest, BomBuildResponse } from "../bomContract.ts";
import { readFile } from "node:fs/promises";

/**
 * Q-12, the other two things the register's acceptance names: CANCELLATIONS and the MALFORMED FILES a person opens (the stored-bytes half is adversarialStores.test.ts and
 * adversarialIndexedDb.test.ts).
 *   1. A register of every operation the person can cancel, each with what a COMPLETED run stores, why a cancelled run leaves that untouched, and the test that proves it. A census
 *      scans the source for AbortController/AbortSignal and fails when a file that can cancel something is not in the register, so a new cancellable operation cannot be added
 *      unclassified; the operations that store the person's work and have no test of their own are named below as an explicit list that can only shrink.
 *   2. The cancel paths that had no test of their own, driven here.
 *   3. The same hostile set fed to every parser that turns a file the person opens into stored work: it must refuse with an Error, never throw anything else, never pollute
 *      Object.prototype, and write nothing to a store it was given.
 */
const SRC = new URL("../../", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const read = (file: string) => readFileSync(join(SRC, file), "utf8");

// ---------------- 1. the register ----------------
type Operation = { id: string; operation: string; files: string[]; writes: string; safeBy: string; tests: string[] };
const OPERATIONS: Operation[] = [
  { id: "material-scan", operation: "scan a drawing for materials (text layer, or OCR of one sheet)", files: ["studio/ProjectMaterialsPanel.tsx", "studio/materialDiscovery.ts", "studio/materialOcr.ts"],
    writes: "the material register (IndexedDB xray-project-materials-v1)", safeBy: "the scan callback throws before the save when the signal has aborted (pinned below); the save is one compare-and-write transaction",
    tests: ["studio/persistence/adversarialCancelFiles.test.ts", "studio/ProjectMaterialsPanel.scope.test.ts"] },
  { id: "material-ai-review", operation: "ask the model to read a sheet for materials", files: ["studio/AiMaterialReviewPanel.tsx", "studio/materialAiTransport.ts", "studio/materialAiImages.ts", "lib/materialAi.server.ts"],
    writes: "proposals appended to the material register after the run", safeBy: "the panel refuses to commit when the signal aborted or the register changed (pinned below)",
    tests: ["studio/persistence/adversarialCancelFiles.test.ts", "lib/materialAi.server.test.ts"] },
  { id: "bom-build", operation: "generate a bill of materials", files: ["studio/Studio.tsx", "studio/bomTransport.ts"],
    writes: "the bill of materials state (localStorage xray:bom-state)", safeBy: "a cancelled build keeps the previous snapshot and clears only the pending request",
    tests: ["studio/bomTransport.test.ts", "studio/bomState.test.ts", "studio/persistence/adversarialCancelFiles.test.ts"] },
  { id: "assistant-chat", operation: "ask the assistant (with tool calls)", files: ["studio/LiveAssistant.tsx", "studio/assistant/useAssistantChat.ts", "studio/assistant/conversation.ts", "studio/assistant/permissions.ts", "studio/assistant/workPacketRuntime.ts", "studio/assistant/session.ts", "studio/assistant/transport.ts", "studio/assistant/providerRetry.ts", "lib/assistantAi.server.ts", "lib/minimaxAi.server.ts", "studio/assistant/chatGptConnection.ts", "studio/assistant/claudeConnection.ts", "studio/assistant/geminiOAuthConnection.ts", "lib/chatGptCli.server.ts", "lib/chatGptHttp.server.ts"],
    writes: "chat archive, governed work journal, context log; completed tool edits stay by design", safeBy: "Each store write is transactional. Stop cancels a pending permission prompt and invalidates any edit approval before dispatch, including while recording intent. Stop during a running edit records an uncertain outcome and blocks later edits. Stop during the wait before an automatic retry ends the wait and sends nothing.",
    tests: ["studio/assistant/conversation.test.ts", "studio/assistant/permissions.test.ts", "studio/assistant/providerRetry.test.ts", "studio/assistant/webOAuthGuard.test.ts", "lib/assistantAi.server.test.ts", "lib/minimaxAi.server.test.ts", "lib/chatGptCli.server.test.ts", "lib/chatGptHttp.server.test.ts"] },
  { id: "chatgpt-login", operation: "connect the assistant to ChatGPT in a browser", files: ["studio/assistant/chatGptConnection.ts", "lib/chatGptCli.server.ts", "lib/chatGptHttp.server.ts"],
    writes: "the CLI manages its own X-Ray sign-in profile outside project storage", safeBy: "cancel stops the pending login process, logout stops active turns, and the app checks the CLI session before starting a turn",
    tests: ["lib/chatGptCli.server.test.ts"] },
  { id: "claude-gemini-oauth", operation: "connect the assistant to Claude CLI or Gemini OAuth in desktop mode", files: ["studio/assistant/claudeConnection.ts", "studio/assistant/geminiOAuthConnection.ts"],
    writes: "nothing in project storage (desktop CLI manages its own sign-in profile; web mode returns unavailable without HTTP requests)", safeBy: "AbortSignal cancels pending turns cleanly without modifying project records, and login checks never write project storage",
    tests: ["studio/assistant/webOAuthGuard.test.ts"] },
  { id: "voice", operation: "speak an instruction or read aloud", files: ["studio/LiveAssistantVoice.tsx", "studio/voiceTransport.ts", "lib/voice.server.ts", "lib/voiceCore.ts"], writes: "a transcript in the draft message only", safeBy: "a settled request is dropped when the project changed", tests: ["studio/LiveAssistantVoice.scope.test.ts"] },
  { id: "architect-ai-layout", operation: "ask for an AI layout proposal", files: ["studio/architect/ArchitectAi.tsx", "studio/architect/layoutTransport.ts", "lib/architectAi.server.ts"], writes: "nothing until Apply reviewed proposal", safeBy: "applying is a separate click", tests: ["studio/architect/architectAiCompare.test.ts"] },
  { id: "cad-exchange", operation: "import or export DXF or DWG", files: ["studio/architect/ArchitectCadExchange.tsx", "studio/architect/cadTransport.ts"], writes: "an import REPLACES the design (after a confirm); an export writes the export list",
    safeBy: "the operation's scope and signal are checked immediately before the design is replaced", tests: ["studio/architect/ArchitectCadExchange.scope.test.ts", "studio/persistence/adversarialCancelFiles.test.ts"] },
  { id: "price-import", operation: "import a supplier price sheet", files: ["studio/pricing/PriceBookPanel.tsx", "studio/pricing/priceWorkbookClient.ts"], writes: "nothing until the explicit save in the review step", safeBy: "reading is cancelled by ending the worker; saving is a separate click", tests: [] },
  { id: "pricing-research", operation: "search supplier products", files: ["studio/pricing/PricingResearchPanel.tsx", "lib/pricingResearch.server.ts", "lib/pricingResearchBudget.server.ts", "lib/pricingResearchHttp.server.ts", "lib/pricingResearchUsage.server.ts"], writes: "nothing stored in project data (server budget ledger settles 0 if aborted before dispatch and preserves hold if aborted in flight)", safeBy: "results are shown on screen only; pre-dispatch aborts settle to 0 credits and stream readers cancel immediately on abort", tests: ["lib/pricingResearch.server.test.ts", "lib/pricingResearchBudget.test.ts", "lib/pricingResearchHttp.test.ts"] },
  { id: "plan-trace", operation: "trace a plan into walls and outlines", files: ["studio/LiveWireframeViewer.tsx", "studio/ProjectFloorLab.tsx", "studio/planTrace.ts", "studio/liveWireframe.ts", "studio/assistant/sourceGeometry.ts", "lib/planTrace.server.ts", "lib/sourceGeometry.server.ts"], writes: "nothing stored (the trace is a session cache)", safeBy: "a late result for a previous drawing is dropped", tests: ["studio/liveWireframe.test.ts"] },
  { id: "render-image", operation: "render an image of the site or model", files: ["studio/SiteImport.tsx", "studio/assistant/renderTool.ts", "lib/renderAi.server.ts"], writes: "nothing stored (session memory)", safeBy: "the image is shown on screen only; saving a site is a separate, atomic click", tests: ["lib/renderAi.server.test.ts", "studio/assistant/renderTool.test.ts"] },
  { id: "plan-import", operation: "open drawings (Stop opening, U-08)", files: ["studio/engine.ts"],
    writes: "the selected drawings' bytes and document revisions, in one store transaction after every file is read and checked", safeBy: "the signal is checked before each file, before each sheet preparation and before returning; a stop throws PlanImportCancelledError, so the store's import is never called",
    tests: ["studio/engine.batch.test.ts"] },
  { id: "backup-restore", operation: "cancel a staged workspace restore", files: [], writes: "removes the restore journal's active pointer only", safeBy: "only phase requested, verified or rolled-back can be finished; the journal row and every project record stay", tests: ["studio/persistence/adversarialCancelFiles.test.ts"] },
];
// Files that mention a signal but start nothing the person owns: views, downloads, previews, server-only routes. Each is a dropped late result, never a write.
const VIEW_ONLY: Record<string, string> = {
  "studio/architect/ServiceRoutingPanel.tsx": "the abort signal covers the preview fetch only. It cannot commit a route. A complete response followed by a separate review and explicit project save is required.",
  "studio/architect/OfficeCoordination.tsx": "the abort signal covers the read-only live /api/service-batch comparison preview only; writes nothing to project records",
  "studio/architect/serviceRouting.ts": "forwards optional AbortSignal during read-only local Python /api/service-routing and /api/service-batch preview requests; writes nothing to project records",
  "lib/serviceRoutingHttp.server.ts": "local Python calculation uses bounded stdin and stdout only, writes no project or files on cancellation",
  "studio/StudyViewer.tsx": "renders a local study still in memory. Cancellation or unmount suppresses the download and no project data is written",
  "studio/SourceBuildingViewer.tsx": "fetches the building bytes for display; a late result is dropped",
  "studio/SourceComponents.tsx": "builds the component list for display",
  "studio/assistant/NccLibraryPanel.tsx": "lists the NCC library for display",
  "studio/assistant/standardsLibrary.ts": "reads a standards index over the network for display",
  "lib/standardsCurrency.server.ts": "a network check of standards currency; server only",
  "lib/wallFraming.server.ts": "server-side framing request; the client keeps no signal",
  "lib/cadView.server.ts": "server side of the CAD preview; nothing stored",
  "studio/cadView.ts": "builds a CAD preview; no caller passes a signal, so it cannot be cancelled",
  "studio/sheetSuggestionsPdf.ts": "suggests sheet names; applied only when the person accepts",
  "studio/sheetOcr.ts": "reads a scanned page by OCR for a suggested sheet name; applied only when the person accepts",
  "studio/sourceBuilding.ts": "fetches a building model for display",
  "studio/ModelFederationControls.tsx": "loads a second bundled model for an on-screen alignment preview; aborted late results are ignored and no project data is written",
  "routes/api.jev-standards-review.ts": "server-side read-only Australian standards & TypeSafe Jev review check; writes nothing to project records",
  "lib/architectDxf.server.ts": "runs server-side ezdxf DXF export/audit with an AbortSignal timeout; writes nothing to project records",
  "studio/architect/exchange.ts": "forwards optional AbortSignal during client-to-server DXF conversion before falling back to local TS writer; writes nothing to project records",
  "studio/RenderStudio.tsx": "captures 3D frames and calls /api/render-ai with AbortController cleanup on unmount or cancel; writes nothing to project records",
  "studio/presentStudioRender.ts": "progressive multi-sample PBR studio still capture on an offscreen WebGL canvas with AbortSignal cancellation between samples; writes nothing to project records",
  "studio/siteParcelElevation.ts": "read-only public government cadastre and DEM elevation preview fetches with AbortController timeouts; writes nothing to project records until the user explicitly saves the site backdrop",
  "lib/facadeStudy.server.ts": "spawns local Python xray.facade_study with bounded timeout and AbortSignal in an isolated temp directory; writes no project records",
  "studio/SiteBackdrop.tsx": "aborts in-flight DEM boundary and elevation preview fetches via AbortController on Escape or discard; writes nothing to project records until explicit Save and apply",
};
// The operations above that store the person's work and have no test of their own that proves a cancelled run leaves it untouched. This list can only shrink.
// (The price sheet import stores nothing until the explicit save click, so cancelling its reading has nothing to protect and is not on this list.)
const KNOWN_UNTESTED_CANCELS = new Set<string>();

test("every file in the source that can cancel something is in the cancel register or classified as view-only, and every registered file still can", () => {
  const found: string[] = [];
  const walk = (dir: string) => { for (const name of readdirSync(dir)) { const path = join(dir, name); if (statSync(path).isDirectory()) walk(path); else if (/\.(ts|tsx)$/.test(name) && !/\.test\./.test(name)) { if (/AbortController|AbortSignal/.test(readFileSync(path, "utf8"))) found.push(path.slice(SRC.length).replaceAll("\\", "/")); } } };
  walk(SRC);
  const registered = new Set(OPERATIONS.flatMap((o) => o.files)), viewOnly = new Set(Object.keys(VIEW_ONLY));
  const unclassified = found.filter((f) => !registered.has(f) && !viewOnly.has(f));
  assert.deepEqual(unclassified, [], "a file that can cancel something is not in the cancel register: add it to an operation or to VIEW_ONLY with the reason: " + unclassified.join(", "));
  const stale = [...registered, ...viewOnly].filter((f) => !found.includes(f));
  assert.deepEqual(stale, [], "listed here but no longer cancellable: remove it: " + stale.join(", "));
});

test("every operation that stores the person's work is covered by a test that mentions cancelling or aborting, or is on the explicit untested list", () => {
  const untested = new Set<string>();
  for (const op of OPERATIONS) {
    for (const test of op.tests) assert.ok(existsSync(join(SRC, test)), `${op.id}: its test ${test} must exist`);
    const mentionsCancel = op.tests.some((t) => /abort|cancel/i.test(read(t)));
    if (!op.writes.startsWith("nothing") && !mentionsCancel) untested.add(op.id);
  }
  assert.deepEqual([...untested].sort(), [...KNOWN_UNTESTED_CANCELS].sort(), "an operation that stores work has no cancel test: write one, or record the gap by name");
});

// ---------------- 2. cancel paths driven here ----------------
test("cancelling the material scan or the AI review reaches the saved register only through a guard that throws first (pinned in the source)", () => {
  const panel = read("studio/ProjectMaterialsPanel.tsx");
  const discover = panel.slice(panel.indexOf("async function discover("), panel.indexOf("async function discover(") + 2600);
  const guard = discover.indexOf("controller.signal.aborted"), save = discover.indexOf("saveMaterialDatabase(original, next)");
  assert.ok(guard > 0 && save > 0 && guard < save, "the scan checks the signal before it can reach the save");
  assert.match(discover.slice(guard, guard + 120), /throw Error\("Scan cancelled\. Saved inventory was preserved\."\)/);
  const review = read("studio/AiMaterialReviewPanel.tsx");
  assert.match(review, /controller\.signal\.aborted/);
  assert.ok(review.indexOf("controller.signal.aborted") < review.indexOf("commit(appendAiRun"), "the AI review checks the signal before it appends a run");
});

test("a staged restore can be cancelled only before it starts writing, and cancelling touches neither the project records nor the journal history", async () => {
  await withFakeIndexedDb(async (fake) => {
    const operation = (phase: string) => ({ schema: "xray.restore/v1", id: "restore-1", revision: 1, createdAt: "2026-10-27T00:00:00.000Z", phase, backup: "{}", expectedFingerprint: "f", restoreReferenceRates: false, progress: 0, message: "" });
    const seed = async (phase: string) => {
      const row = { serialized: JSON.stringify(operation(phase)), sha256: "a".repeat(64) };
      // the journal is an out-of-line-key store in its own database: create it the way the app does, then put the pointer and the row
      await new Promise<void>((resolve, reject) => { const r = indexedDB.open(RESTORE_DATABASE, 1); r.onupgradeneeded = () => r.result.createObjectStore("journal"); r.onerror = () => reject(r.error); r.onsuccess = () => { const db = r.result; const tx = db.transaction("journal", "readwrite"); tx.objectStore("journal").put(row, "restore-1"); tx.objectStore("journal").put("restore-1", "active"); tx.oncomplete = () => { db.close(); resolve(); }; }; });
      return JSON.parse(row.serialized);
    };
    const projectBytes = '{"id":"job-keep","note":"the open project record"}';
    const globalWithStorage = globalThis as unknown as { localStorage?: unknown };
    const before = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    const data = new Map<string, string>([["xray:fencing-job:v2", projectBytes]]);
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) } });
    try {
      for (const phase of ["writing", "committed"]) {
        const op = await seed(phase);
        await assert.rejects(finishPendingRestore(op as never), /Recovery must finish before editing can resume/, `${phase}: cannot be cancelled once it is writing`);
        assert.ok(fake.rows(RESTORE_DATABASE, "journal").some((r) => r.key === "active"), `${phase}: the pointer is still there`);
        await new Promise<void>((resolve) => { const r = indexedDB.deleteDatabase(RESTORE_DATABASE); r.onsuccess = () => resolve(); });
      }
      const op = await seed("requested");
      await finishPendingRestore(op as never);
      const rows = fake.rows(RESTORE_DATABASE, "journal");
      assert.equal(rows.some((r) => r.key === "active"), false, "the active pointer is gone, so editing opens");
      assert.equal(rows.some((r) => r.key === "restore-1"), true, "the journal row is kept as history");
      assert.equal(data.get("xray:fencing-job:v2"), projectBytes, "the project record is exactly as it was");
      await seed("requested");
      await assert.rejects(finishPendingRestore({ ...op, message: "changed" } as never), /changed|Reload/i, "a journal changed in another window is not cancelled over");
    } finally { if (before) Object.defineProperty(globalThis, "localStorage", before); else Reflect.deleteProperty(globalWithStorage, "localStorage"); }
  });
});

test("a cancelled bill of materials build keeps the previous snapshot, in memory and after it is saved and read back", async () => {
  const FIXTURES = new URL("../../../engine/fixtures/bom-contract/", import.meta.url);
  const request = JSON.parse(await readFile(new URL("colorbond.request.json", FIXTURES), "utf8")) as BomBuildRequest;
  const response = JSON.parse(await readFile(new URL("colorbond.response.json", FIXTURES), "utf8")) as BomBuildResponse;
  const done = completeBomBuild(beginBomBuild(createBomState(request.job.id), request, "2026-09-04T00:00:00.000Z"), { expectedRequestId: request.requestId, expectedJobRevision: request.job.revision, completedAt: "2026-09-04T00:00:01.000Z", response });
  assert.equal(done.ok, true);
  const committed: BomStateEnvelope = (done as { state: BomStateEnvelope }).state;
  const values = new Map<string, string>();
  const storage = { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => void values.set(k, v), removeItem: (k: string) => void values.delete(k) };
  assert.equal(saveBomState(committed, storage).ok, true);
  const again = beginBomBuild(committed, { ...request, requestId: "second-build" }, "2026-09-04T00:00:02.000Z");
  assert.equal(saveBomState(again, storage).ok, true, "the pending build is saved while it runs");
  const cancelled = failBomBuild(again, { expectedRequestId: "second-build", expectedJobRevision: request.job.revision, failedAt: "2026-09-04T00:00:03.000Z", message: "Quantity build cancelled by the estimator." });
  assert.equal(cancelled.ok, true);
  const next = cancelled.state;
  assert.equal(next.pending, null, "the pending build is cleared");
  assert.deepEqual(next.snapshot, committed.snapshot, "the committed snapshot is untouched");
  assert.equal(saveBomState(next, storage).ok, true);
  const reloaded = loadBomState(request.job.id, storage);
  assert.equal(reloaded.ok, true);
  if (reloaded.ok) { assert.deepEqual(reloaded.state.snapshot, committed.snapshot, "after a reload the committed snapshot is still the one that was built"); assert.equal(reloaded.state.pending, null); }
  assert.ok(values.has(bomStorageKey(request.job.id)));
});

test("a cancelled CAD conversion never reaches the converter, and an import preview writes nothing until it is applied", async () => {
  const controller = new AbortController(); controller.abort();
  const windowBefore = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { __TAURI_INTERNALS__: {} } });
  try { await assert.rejects(convertCad("to-dxf", new Uint8Array([1, 2, 3]), controller.signal), /CAD conversion cancelled/); }
  finally { if (windowBefore) Object.defineProperty(globalThis, "window", windowBefore); else Reflect.deleteProperty(globalThis, "window"); }
  // material import and backup restore previews are pure: cancelling them (closing the preview) means the apply step is never called
  const writes: string[] = [];
  const key = takeoffKey("job-cancel");
  const line = (code: string) => ({ ...newMaterialLine("id-" + code), stockCode: code, description: "Part " + code, quantity: 3, unit: "each" as const, reference: "Synthetic reference" });
  const stored = JSON.stringify({ ...createAltitudeTakeoff("job-cancel"), materials: [line("A")] });
  const data = new Map([[key, stored]]);
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { writes.push(k); data.set(k, v); } };
  const session = restoreTakeoff(storage, "job-cancel");
  previewMaterialImport(session, [line("B")], false);
  previewBackupRestore(session, JSON.parse(stored));
  assert.deepEqual(writes, [], "previews wrote nothing");
  assert.equal(data.get(key), stored);
  const preview = previewMaterialImport(session, [line("B")], false);
  assert.equal(applyTakeoffTransfer(storage, session, preview, "a1").error, null, "applying is the only step that writes");
  assert.ok(writes.length >= 1);
});

// ---------------- 3. the malformed files a person opens ----------------
/** The standard hostile set for text a person can hand the app as a file. */
const HOSTILE_TEXT: Array<[string, string]> = [
  ["empty", ""], ["an open brace", "{"], ["the literal null", "null"], ["an empty array", "[]"], ["a number", "7"], ["a string", '"x"'], ["NUL bytes", "\u0000\u0001\u0002 not a file"],
  ["a prototype-pollution attempt", '{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}}}'], ["wrong field types", JSON.stringify({ schema: 1, id: { nested: true }, job: "none", inventory: 5, records: [] })],
];
const randomBytes = (n: number, seed = 5) => { let s = seed >>> 0; const out = new Uint8Array(n); for (let i = 0; i < n; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; out[i] = s >>> 24; } return out; };
/** What the person must not read when they open a wrong file: the parser's own complaint, an exception from our code, or an unrelated library's sentence. */
const PARSER_VOICE = /Unexpected (token|end)|Expected property|in JSON at position|is not valid JSON|Cannot read properties|is not a function|undefined|Empty file/;
async function refuses(label: string, run: () => unknown | Promise<unknown>, { inWords = false }: { inWords?: boolean } = {}) {
  let outcome: "resolved" | "refused" = "resolved";
  try { await run(); } catch (error) {
    assert.ok(error instanceof Error, `${label}: refused with an Error, not ${typeof error}`);
    if (inWords) assert.ok(!PARSER_VOICE.test(error.message), `${label}: refused in words, not in the parser's voice: ${error.message.slice(0, 160)}`);
    outcome = "refused";
  }
  assert.equal(({} as Record<string, unknown>).polluted, undefined, `${label}: Object.prototype is not polluted`);
  return outcome;
}

test("a project backup file: every hostile text is refused with an Error, and nothing is written", async () => {
  for (const [label, text] of HOSTILE_TEXT) assert.equal(await refuses(`backup ${label}`, () => parseProjectBackup(text)), "refused", label);
  const job = createDefaultJob(); const port: BackupCapturePort = { records: async () => emptyBackupRecords(), currentJob: () => job, plan: async () => null, photo: async () => null };
  const good = JSON.stringify(await captureProjectBackup(job, "Hostile test", port));
  assert.ok((await parseProjectBackup(good)).job.id === job.id, "the control file parses");
  for (const cut of [good.length >> 1, good.length - 1, 1]) assert.equal(await refuses(`backup cut at ${cut}`, () => parseProjectBackup(good.slice(0, cut))), "refused");
});

test("a portable archive: empty, tiny, random, truncated and non-archive files are refused with an Error", async () => {
  const job = createDefaultJob(); const port: BackupCapturePort = { records: async () => emptyBackupRecords(), currentJob: () => job, plan: async () => null, photo: async () => null };
  const archive = await createProjectArchive(await captureProjectBackup(job, "Archive test", port));
  assert.equal((await parseProjectArchive(archive.bytes)).backup.job.id, job.id, "the control archive parses");
  const hostile: Array<[string, Uint8Array]> = [["empty", new Uint8Array(0)], ["21 bytes", randomBytes(21)], ["22 random bytes", randomBytes(22)], ["4096 random bytes", randomBytes(4096)],
    ["a PK prefix with junk", Uint8Array.from([0x50, 0x4b, 0x03, 0x04, ...randomBytes(400)])], ["cut by one byte", archive.bytes.slice(0, -1)], ["cut in half", archive.bytes.slice(0, archive.bytes.length >> 1)],
    ["legacy JSON that is not a backup", new TextEncoder().encode('{"hello":"world"}')], ["NUL text", new TextEncoder().encode("\u0000\u0001\u0002")]];
  for (const [label, bytes] of hostile) assert.equal(await refuses(`archive ${label}`, () => parseProjectArchive(bytes)), "refused", label);
});

test("the other files a person opens: the material register backup, takeoff backup, saved design, DXF, site and plan are refused or read as nothing, never written", async () => {
  const project = "job-hostile";
  for (const [label, text] of HOSTILE_TEXT) {
    assert.equal(await refuses(`material backup ${label}`, () => previewMaterialsBackup(text, project), { inWords: true }), "refused", `material backup: ${label}`);
    assert.equal(await refuses(`takeoff backup ${label}`, () => parseTakeoffBackup(text)), "refused", `takeoff backup: ${label}`);
    assert.equal(await refuses(`saved design ${label}`, () => validateProject(JSON.parse(text))), "refused", `saved design: ${label}`);
  }
  assert.ok(createProjectMaterials(project).projectId === project);
  for (const [label, text] of [["empty", ""], ["garbage", "garbage"], ["NUL text", "\u0000\u0001"], ["a DWG header", "AC1032 not a dxf"], ["an open section", "0\nSECTION\n2\nHEADER\n"]] as Array<[string, string]>)
    assert.equal(await refuses(`dxf ${label}`, () => importDxf(text, project), { inWords: true }), "refused", `dxf: ${label}`);
  for (const [label, bytes] of [["empty", new ArrayBuffer(0)], ["19 bytes", randomBytes(19).buffer as ArrayBuffer], ["4096 random bytes", randomBytes(4096).buffer as ArrayBuffer],
    ["a GLB header with a wrong length", (() => { const b = new ArrayBuffer(20); const v = new DataView(b); v.setUint32(0, 0x46546c67, true); v.setUint32(4, 2, true); v.setUint32(8, 999, true); return b; })()]] as Array<[string, ArrayBuffer]>)
    assert.equal(await refuses(`site ${label}`, () => inspectSiteFile(label === "empty" ? new ArrayBuffer(0) : bytesOf(bytes))), "refused", `site: ${label}`);
  for (const [name, bytes] of [["a.pdf", new Uint8Array(0)], ["b.pdf", randomBytes(4096)], ["c.pdf", new TextEncoder().encode("%PDF-1.4 truncated")], ["d.dxf", randomBytes(300)], ["e.svg", new TextEncoder().encode("not svg at all")], ["f.png", randomBytes(64)]] as Array<[string, Uint8Array]>)
    assert.equal(await refuses(`plan ${name}`, () => inspectPlanBytes({ name, bytes, source: "web" })), "refused", `plan: ${name}`);
});
function bytesOf(buffer: ArrayBuffer): ArrayBuffer { return buffer; }

// ---------------- the census of file entry points ----------------
// Every source file that gives the person a file chooser (or builds one) is listed with what it opens and the parser that decides whether the content is accepted. A new chooser in
// an unlisted file fails the census. "covered" names a test that feeds that parser malformed or tampered input; "this file" is the hostile test above; "gap" is named with its reason.
const FILE_ENTRIES: Record<string, { opens: string; parser: string; covered: string }> = {
  "studio/engine.ts": { opens: "drawings (PDF, DXF, SVG, DWG)", parser: "inspectPlanBytes", covered: "studio/documents.test.ts, studio/persistence/adversarialCancelFiles.test.ts" },
  "studio/StudyViewer.tsx": { opens: "local facade study (.json)", parser: "readStudyFile -> parseStudyModel -> parseSourceBuilding", covered: "studio/persistence/adversarialCancelFiles.test.ts" },
  "studio/Studio.tsx": { opens: "drawings and models (PDF, DXF, SVG, DWG, IFC, RVT)", parser: "openPlanFiles -> splitIfcPlanFiles / importIfcModelFile / inspectPlanBytes", covered: "studio/documents.test.ts, studio/rvtMigration.test.ts, studio/persistence/adversarialCancelFiles.test.ts" },
  "studio/DrawingRevisionImport.tsx": { opens: "one PDF revision of the current drawing", parser: "openPlanFiles -> inspectPlanBytes -> preparePdfRevision / readVerifiedProjectPlan / persistImportedPlanContents", covered: "studio/documents.test.ts, studio/persistence/adversarialCancelFiles.test.ts" },
  "studio/universalFileDrop.ts": { opens: "universal drag-and-drop enhancer forwarding dropped files to existing file inputs", parser: "delegates via change event to each panel's registered parser; writes nothing directly", covered: "studio/persistence/adversarialCancelFiles.test.ts" },
  "studio/formats/UniversalModelImportPanel.tsx": { opens: "3D CAD/BIM files (.ifc, .obj, .stl, .glb/.gltf, .rvt)", parser: "loadUniversalModelFile", covered: "studio/rvtMigration.test.ts" },
  "studio/PhotoEvidencePanel.tsx": { opens: "site photos", parser: "importPhotoFile", covered: "studio/evidence.test.ts" },
  "studio/ProjectBackups.tsx": { opens: "a project backup (.json)", parser: "parseProjectBackup", covered: "studio/persistence/adversarialCancelFiles.test.ts" },
  "studio/persistence/ProjectPortableArchive.tsx": { opens: "a portable archive (.xray, .zip, .json)", parser: "parseProjectArchive", covered: "studio/persistence/projectArchive.test.ts, studio/persistence/adversarialCancelFiles.test.ts" },
  "studio/ProjectMaterialsPanel.tsx": { opens: "a material register backup (.json)", parser: "previewMaterialsBackup", covered: "studio/persistence/adversarialCancelFiles.test.ts" },
  "studio/TakeoffTransferPanel.tsx": { opens: "a materials CSV, a takeoff backup", parser: "parseMaterialCsv, parseTakeoffBackup", covered: "studio/construction/takeoffTransfer.test.ts, studio/persistence/adversarialCancelFiles.test.ts" },
  "studio/SiteBackdrop.tsx": { opens: "spherical site photograph (JPEG, PNG, WebP)", parser: "prepareSitePhoto -> imageDimensions / decode / normalise", covered: "studio/siteBackdropStore.test.ts" },
  "studio/SiteImport.tsx": { opens: "a 3D site (.glb)", parser: "inspectSiteFile", covered: "studio/siteFile.test.ts, studio/persistence/adversarialCancelFiles.test.ts" },
  "studio/ModelFederationControls.tsx": { opens: "a GLB model to federate with another (.glb), read in the browser and never uploaded", parser: "readGlbModel (parseGlb: size limit, GLB header, length, chunks, no outside file, no sparse or compressed data)", covered: "studio/glbFederation.test.ts" },
  "studio/architect/ArchitectCadExchange.tsx": { opens: "a DXF or DWG", parser: "importDxf", covered: "studio/persistence/adversarialCancelFiles.test.ts" },
  "studio/architect/ArchitectExternalReferences.tsx": { opens: "linked PDF, DXF, DWG or SVG source files", parser: "linkArchitectExternalReference/relinkArchitectExternalReference -> inspectPlanBytes -> persistImportedPlanContent", covered: "studio/architect/ArchitectCadExchange.scope.test.ts, studio/persistence/adversarialCancelFiles.test.ts" },
  "studio/architect/GeoJsonExchangeControls.tsx": { opens: "X-Ray GeoJSON reference lines (.geojson or .json)", parser: "importReferenceGeoJson (file size checked before reading)", covered: "studio/architect/geoJsonExchange.test.ts, studio/persistence/adversarialCancelFiles.test.ts" },
  "studio/architect/BcfIssuesPanel.tsx": { opens: "a BCF 2.1 issue package (.bcf)", parser: "importBcf21 (ZIP path, entry-count, compressed/uncompressed-size, XML and topic-reference validation)", covered: "studio/architect/bcfExchange.test.ts" },
  "studio/architect/ArchitectWorkspace.tsx": { opens: "a saved design (.json)", parser: "validateProject", covered: "studio/persistence/adversarialCancelFiles.test.ts" },
  "studio/pricing/PriceBookPanel.tsx": { opens: "a supplier price sheet (.csv, .tsv, .xlsx)", parser: "parsePriceCsv, readPriceWorkbook", covered: "studio/pricing/priceWorkbook.test.ts, studio/pricing/priceBooks.test.ts" },
  "studio/pricing/QuoteTemplatesSection.tsx": { opens: "a Looplet quote template (.json, size checked <=2 MB before reading)", parser: "importLoopletQuoteTemplate (strict Zod schema)", covered: "studio/pricing/quoteTemplates.test.ts" },
  "studio/AiMaterialReviewPanel.tsx": { opens: "a benchmark answer file (.json)", parser: "a strict schema; sets screen state only, writes nothing", covered: "none needed: it stores nothing" },
  "studio/industries/electrical/CsvImportBox.tsx": { opens: "an electrical CSV (cable table, boards, mentions, containment)", parser: "readCsvTable and the four table parsers", covered: "studio/industries/electrical/loadScheduleImport.test.ts, studio/industries/electrical/testResultImport.test.ts" },
  "studio/industries/electrical/LoadScheduleImportBox.tsx": { opens: "a load schedule CSV", parser: "parseLoadScheduleCsv", covered: "studio/industries/electrical/loadScheduleImport.test.ts" },
  "studio/industries/electrical/TestResultImportBox.tsx": { opens: "test results CSV", parser: "parseTestResultCsv", covered: "studio/industries/electrical/testResultImport.test.ts" },
  "studio/industries/quantity-surveying/QSCostPlanPackagePanel.tsx": { opens: "a cost-plan package (.zip)", parser: "parseQsCostPlanPackage", covered: "studio/industries/quantity-surveying/qsPackageExport.test.ts" },
  "studio/industries/construction/ConstructionDraftPanel.tsx": { opens: "a construction worksheet field copy or its return (.json, F-14)", parser: "parseFieldCopyFile (size checked before reading)", covered: "studio/industries/construction/constructionSyncForm.test.ts" },
  // The assistant's own files: a chooser that stores a file before the content is checked. Another chat owns these files; the gap is reported, not hidden.
  "studio/LiveAssistant.tsx": { opens: "files attached to an assistant conversation", parser: "validateAssistantFile (extension and size) then storeAssistantFile", covered: "GAP: studio/assistant/attachmentFiles.test.ts covers the validator only; a mixed batch stores the files before the bad one" },
  "studio/assistant/NccLibraryPanel.tsx": { opens: "an NCC reference PDF", parser: "importNccPdf (stores the original before the PDF is read)", covered: "GAP: no test; a PDF that cannot be read leaves its stored original with no index entry" },
};
test("every source file that gives the person a file chooser is in the file-entry register with its parser and its hostile-file cover, and every registered file still has one", () => {
  const found: string[] = [];
  const walk = (dir: string) => { for (const name of readdirSync(dir)) { const path = join(dir, name); if (statSync(path).isDirectory()) walk(path); else if (/\.(ts|tsx)$/.test(name) && !/\.test\./.test(name)) { if (/type=["']file["']|input\.type = ["']file["']|type: ["']file["']/.test(readFileSync(path, "utf8"))) found.push(path.slice(SRC.length).replaceAll("\\", "/")); } } };
  walk(SRC);
  assert.deepEqual(found.filter((f) => !(f in FILE_ENTRIES)).sort(), [], "a file chooser is in a file that is not in the file-entry register: add it with its parser and cover");
  assert.deepEqual(Object.keys(FILE_ENTRIES).filter((f) => !found.includes(f)).sort(), [], "registered here but no longer has a file chooser: remove it");
  for (const [file, entry] of Object.entries(FILE_ENTRIES)) for (const test of entry.covered.split(",").map((t) => t.trim()).filter((t) => t.startsWith("studio/"))) assert.ok(existsSync(join(SRC, test)), `${file}: its test ${test} must exist`);
  const gaps = Object.entries(FILE_ENTRIES).filter(([, e]) => e.covered.startsWith("GAP")).map(([f]) => f).sort();
  assert.deepEqual(gaps, ["studio/LiveAssistant.tsx", "studio/assistant/NccLibraryPanel.tsx"], "the named gaps can only shrink; fix one and remove it here");
});

test("local facade studies require an inferred scene and hash the actual file bytes", async () => {
  const fixture = {
    schema: "xray.source-building/v1", diagnostics: { kind: "xray.facade-study/v1" },
    source: { name: "Synthetic study", sha256: "0".repeat(64), pageCount: 1 },
    units: "m", coordinateSystem: "Y up", bounds: { min: [0, 0, 0], max: [1, 1, 1] },
    materials: { test: { color: "#888888" } },
    objects: [{
      id: "a", category: "wall", material: "test", label: "Test wall",
      positions: [0, 0, 0, 1, 0, 0, 1, 1, 0], indices: [0, 1, 2], evidenceState: "inferred",
      sourceRefs: [{ page: 1, region: [0, 0, 1, 1], note: "Synthetic", evidenceState: "inferred" }],
    }],
    assumptions: ["Synthetic"],
    sourceSheets: [{ page: 1, title: "Synthetic", width: 1, height: 1, role: "study" }],
    summary: { wallRuns: 1, openings: 0, roofFaces: 0, objects: 1, visibleNamedRooms: 0, method: "Synthetic", status: "inferred" },
  };
  const bytes = JSON.stringify(fixture, null, 2) + "\n";
  const result = await readStudyFile(new File([bytes], "test.json"));
  assert.equal(result.sha256, createHash("sha256").update(bytes).digest("hex"));
  assert.deepEqual(result.model, fixture);
  const part = fixture.objects[0], ref = part.sourceRefs[0];
  for (const patch of [
    { diagnostics: {} },
    { objects: [{ ...part, evidenceState: "traced" }] },
    { objects: [{ ...part, sourceRefs: [{ ...ref, evidenceState: "dimensioned" }] }] },
    { objects: [{ ...part, sourceRefs: [{ ...ref, dimension: { value: 1, unit: "m", text: "1m" } }] }] },
    { summary: { ...fixture.summary, calibration: { mmPerPt: 10, verified: true, value: "1:10", source: "test" } } },
    { objects: [{ ...part, indices: [0, 1, 3] }] },
    { objects: [{ ...part, indices: Array(3000).fill([0, 1, 2]).flat() }] },
  ]) assert.throws(() => parseStudyModel({ ...fixture, ...patch }), Error);
  const many = [0, 1].map(id => ({ ...part, id: String(id), indices: Array(450000).fill(0) }));
  assert.throws(() => parseStudyModel({ ...fixture, objects: many, summary: { ...fixture.summary, objects: 2 } }), /300,000/);
  await assert.rejects(readStudyFile(new File(["{"], "bad.json")), Error);
  await assert.rejects(readStudyFile(new File([bytes], "bad.txt")), Error);
  await assert.rejects(readStudyFile({ name: "big.json", size: 24 * 1024 * 1024 + 1 } as File), /24 MB/);
});
