import { test } from "node:test";
import assert from "node:assert/strict";
import { createDefaultJob, createGateSpecification, createReviewDecision, createRunSpecification, type FencingJob } from "../domain.ts";
import { createTwoPointCalibrationCandidate, createUnverifiedCalibration, lockCalibration } from "../calibration.ts";
import type { Pane } from "../store.ts";
import { readSheetLifecycle, saveSheetLifecycle, sheetLifecycleStorageKey, sheetSourceIdentity, type SheetStorage } from "../sheetLifecycle.ts";
import { appendPriceBookRevision, emptyPriceBookLibrary, priceImportSchema } from "../pricing/priceBooks.ts";
import { createAppTools, type AppToolPort } from "./appTools.ts";
import { applySheetAction, describePriceBooks, describeSourceSheets, describeTakeoffEvidence } from "./workbenchTools.ts";
import { assistantToolAllowed } from "./skills.ts";

function storage(): SheetStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: key => map.get(key) ?? null, setItem: (key, value) => { map.set(key, value); } };
}
function importedJob(): FencingJob {
  const job = createDefaultJob();
  job.documents = [{ id: "plan-1", name: "Architectural.pdf", kind: "pdf", source: "web", importedAt: "2026-09-07T00:00:00.000Z", sha256: "b".repeat(64), pageCount: 4 }];
  job.activeDocumentId = "plan-1";
  return job;
}
function sheetActionContext(job: FencingJob, store: SheetStorage) {
  const sheets = describeSourceSheets(job, store);
  if (!sheets.available) throw new Error("Synthetic imported fixture must have a source sheet register.");
  return { expectedJobId: job.id, documentId: sheets.documentId, expectedSourceSha256: sheets.sourceSha256,
    expectedSourceImportedAt: sheets.sourceImportedAt, expectedSourcePageCount: sheets.pageCount, expectedLifecycleRevision: sheets.lifecycleRevision };
}

test("sample sources are reported as not organisable; imported sources list pages with evidence counts", () => {
  const sample = createDefaultJob(), store = storage();
  const none = describeSourceSheets(sample, store);
  assert.equal(none.available, false); assert.match((none as { reason: string }).reason, /sample/);
  const job = importedJob();
  job.calibrations = [{ sheet: 1, coordinateSpace: "source-page-v1", metresPerUnit: 0.01, source: "manual", confidence: 1, locked: true, knownDistanceM: 5, points: null, transform: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }, inputDistance: null, candidates: [], selectedCandidateId: null, conflict: null } as unknown as FencingJob["calibrations"][number]];
  const value = describeSourceSheets(job, store);
  assert.equal(value.available, true);
  if (!value.available) return;
  assert.equal(value.pageCount, 4); assert.equal(value.documentId, "plan-1"); assert.equal(value.sourceSha256, "b".repeat(64));
  assert.deepEqual(value.pages.map(page => page.originalPage), [1, 2, 3, 4]);
  assert.equal(value.pages[1].evidence.calibrations, 1); assert.equal(value.pages[0].evidence.calibrations, 0);
  assert.ok(value.pages.every(page => !page.archived && page.name.startsWith("Sheet")));
});

test("sheet actions rename, archive and recover through the shared sidecar with identity and state checks", () => {
  const job = importedJob(), store = storage(), identity = sheetSourceIdentity(job.id, job.documents[0])!;
  const renamed = applySheetAction(job, { ...sheetActionContext(job, store), action: "rename", pageIndex: 1, name: "Ground floor plan", discipline: "Architecture" }, store);
  assert.equal(renamed.after.name, "Ground floor plan"); assert.equal(renamed.after.discipline, "Architecture"); assert.equal(renamed.before.name, "Sheet 2");
  assert.equal(renamed.storageKey, sheetLifecycleStorageKey(identity)); assert.equal(renamed.lifecycleRevision, 1);
  const saved = readSheetLifecycle(identity, store);
  assert.equal(saved.pages.find(page => page.pageIndex === 1)!.name, "Ground floor plan");
  const archived = applySheetAction(job, { ...sheetActionContext(job, store), action: "archive", pageIndex: 2 }, store);
  assert.equal(archived.after.archived, true); assert.deepEqual(archived.retained, { calibrations: 0, traces: 0, items: 0, annotations: 0, linkedPhotos: 0, savedViews: 0 });
  assert.throws(() => applySheetAction(job, { ...sheetActionContext(job, store), action: "archive", pageIndex: 2 }, store), /already archived/);
  const recovered = applySheetAction(job, { ...sheetActionContext(job, store), action: "recover", pageIndex: 2 }, store);
  assert.equal(recovered.after.archived, false); assert.equal(recovered.lifecycleRevision, 3);
  assert.throws(() => applySheetAction(job, { ...sheetActionContext(job, store), action: "recover", pageIndex: 2 }, store), /not archived/);
  assert.throws(() => applySheetAction(job, { ...sheetActionContext(job, store), documentId: "plan-9", action: "archive", pageIndex: 0 }, store), /changed/);
  assert.throws(() => applySheetAction(job, { ...sheetActionContext(job, store), action: "archive", pageIndex: 4 }, store), /not part of this source/);
  assert.throws(() => applySheetAction(job, { ...sheetActionContext(job, store), action: "rename", pageIndex: 0 }, store), /name/);
  assert.throws(() => applySheetAction(createDefaultJob(), { expectedJobId: "x", documentId: "doc-sample", expectedSourceSha256: "b".repeat(64), expectedSourceImportedAt: "2026-09-07T00:00:00.000Z", expectedSourcePageCount: 1, expectedLifecycleRevision: 0, action: "archive", pageIndex: 0 }, store), /Sample/);
  assert.equal(readSheetLifecycle(identity, store).pages.find(page => page.pageIndex === 1)!.name, "Ground floor plan");
});

test("sheet actions reject a stale source identity or lifecycle revision without overwriting the newer sidecar", () => {
  const job = importedJob(), store = storage(), readContext = sheetActionContext(job, store);
  const identity = sheetSourceIdentity(job.id, job.documents[0])!;
  const newer = saveSheetLifecycle(readSheetLifecycle(identity, store), { type: "rename", pageIndex: 0, name: "Concurrent update" }, store);
  assert.equal(newer.revision, 1);
  assert.throws(() => applySheetAction(job, { ...readContext, action: "rename", pageIndex: 0, name: "Stale overwrite" }, store), /changed since it was read/);
  const afterStaleLifecycle = readSheetLifecycle(identity, store);
  assert.equal(afterStaleLifecycle.revision, 1);
  assert.equal(afterStaleLifecycle.pages[0].name, "Concurrent update");

  const currentContext = sheetActionContext(job, store);
  job.documents[0] = { ...job.documents[0], sha256: "c".repeat(64) };
  assert.throws(() => applySheetAction(job, { ...currentContext, action: "archive", pageIndex: 0 }, store), /source drawing revision changed/);
  assert.equal(readSheetLifecycle(identity, store).pages[0].name, "Concurrent update");
});

test("sheet actions refuse the same document ID when its source identity changes", () => {
  const changes: Array<{ label: string; update: (job: FencingJob) => void }> = [
    { label: "bytes", update: job => { job.documents[0] = { ...job.documents[0], sha256: "c".repeat(64) }; } },
    { label: "import time", update: job => { job.documents[0] = { ...job.documents[0], importedAt: "2026-09-08T00:00:00.000Z" }; } },
    { label: "page count", update: job => { job.documents[0] = { ...job.documents[0], pageCount: 5 }; } },
  ];
  for (const change of changes) {
    const job = importedJob(), store = storage(), context = sheetActionContext(job, store);
    const identity = sheetSourceIdentity(job.id, job.documents[0])!;
    change.update(job);
    assert.throws(
      () => applySheetAction(job, { ...context, action: "rename", pageIndex: 0, name: "Stale source" }, store),
      /source drawing revision changed/,
      `changed ${change.label} under the same document ID`,
    );
    assert.equal(store.getItem(sheetLifecycleStorageKey(identity)), null, `no sidecar is written for changed ${change.label}`);
  }
});

test("takeoff evidence lists calibration, traces, items and blockers per sheet without inventing quantities", () => {
  const job = createDefaultJob();
  const value = describeTakeoffEvidence(job);
  assert.equal(value.projectId, job.id); assert.ok(Array.isArray(value.blockers)); assert.ok(value.blockers.length > 0);
  assert.equal(value.sheets.length, job.calibrations.length + job.runs.length + job.gates.length === 0 ? 0 : value.sheets.length);
  const single = describeTakeoffEvidence(job, 0);
  assert.equal(single.sheets.length, 1); assert.equal(single.sheets[0].originalPage, 1);
  assert.ok(single.sheets[0].calibration === null || typeof single.sheets[0].calibration.locked === "boolean");
  assert.ok(single.sheets[0].traces.every(trace => trace.lengthM === null && trace.netLengthM === null && /illustrative only/i.test(trace.quantityReason) && Array.isArray(trace.missingSpecification)));
  assert.ok(single.sheets[0].items.every(item => item.quantity === null && /illustrative only/i.test(item.quantityReason)));
  assert.match(value.scope, /illustrative, not a verified source takeoff/);
  assert.match(value.scope, /not a quote|Nothing here is a quote/);
});

test("takeoff evidence withholds a run whose stored length no longer matches its source geometry", () => {
  const job = importedJob();
  const calibration = { ...createUnverifiedCalibration(0), coordinateSpace: "source-page-v1" as const };
  const candidate = createTwoPointCalibrationCandidate({
    id: "synthetic-source-scale",
    source: "manual",
    points: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
    distance: { value: 5, unit: "m" },
    transform: calibration.transform,
    confidence: 1,
    provenance: {
      method: "test fixture",
      evidence: "Synthetic dimensions for an automated regression.",
      documentId: "plan-1",
      sourceSha256: "b".repeat(64),
    },
  });
  job.calibrations = [lockCalibration({ ...calibration, candidates: [candidate] })];
  job.runs = [{
    id: "synthetic-run",
    revision: 1,
    sourceRef: { documentId: "plan-1", sourceSha256: "b".repeat(64) },
    sheet: 0,
    label: "Synthetic line",
    points: [{ x: 0, y: 0 }, { x: 20, y: 0 }],
    lengthM: 5,
    grossLengthM: 5,
    gateDeductionM: 0,
    netLengthM: 5,
    specification: createRunSpecification(),
    photoIds: [],
    review: createReviewDecision(),
  }];

  const value = describeTakeoffEvidence(job, 0, true);
  assert.equal(value.sheets[0].traces[0].lengthM, null);
  assert.equal(value.sheets[0].traces[0].netLengthM, null);
  assert.match(value.sheets[0].traces[0].quantityReason, /stored run lengths do not match its current drawing geometry and linked gates/i);
});

test("price book summary reports books, revisions and worksheet lines but no rate rows", () => {
  const source = priceImportSchema.parse({ metadata: { supplier: "QA supplier", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: "2026-09-07", sourceReference: "QA fixture" },
    source: { fileName: "rates.csv", sha256: "c".repeat(64), sizeBytes: 100, delimiter: ",", headers: ["Code", "Description", "Unit", "Rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } },
    rows: [{ sourceLine: 2, stockCode: "P-1", description: "Post", unit: "each", rate: 12.5 }] });
  const library = appendPriceBookRevision(emptyPriceBookLibrary("job-one"), source, "Structural supplier", null, () => "11111111-1111-4111-8111-111111111111", "2026-09-08T00:00:00.000Z");
  const value = describePriceBooks(library, false, null);
  assert.equal(value.books.length, 1); assert.equal(value.books[0].revisions[0].rows, 1); assert.equal(value.books[0].revisions[0].metadata.supplier, "QA supplier");
  assert.equal(value.worksheetLines, 0); assert.ok(!JSON.stringify(value).includes("\"Post\""));
});

function fixture() {
  const job = importedJob();
  const store = storage();
  const state = { job, pane: "sheets" as Pane, sheet: 0, hydrationStatus: "ready", persistenceHydrated: true, persistenceRecoveryBlocked: false, persistenceError: null as string | null, lastSavedJobRevision: job.revision as number | null,
    setPane(pane: Pane) { state.pane = pane; }, saveCurrentProject() { return { ok: true, error: null as string | null }; } };
  const notified: string[] = []; let backups = 0;
  const port: AppToolPort = {
    getState: () => state, architect: async () => ({}), architectAvailable: () => false, capture: async () => ({ content: [] }),
    storage: store, sheetChanged: key => notified.push(key), priceBooks: jobId => ({ value: emptyPriceBookLibrary(jobId), raw: null, blocked: false, error: null }),
    backup: async name => { backups++; return { id: "22222222-2222-4222-8222-222222222222", name, createdAt: "2026-09-09T00:00:00.000Z", storedAt: "2026-09-09T00:00:00.000Z", archived: false, revision: 1, sha256: "d".repeat(64), sizeBytes: 100, jobName: job.name, jobId: job.id, jobRevision: job.revision, plans: 1, photos: 0, records: ["architecture"] }; },
  };
  const tools = createAppTools(port);
  return { state, port, store, notified, tools, get backups() { return backups; }, execute: (name: string, args: unknown) => tools.find(tool => tool.name === name)!.execute(args) };
}
const message = (result: { content: Array<{ type: string; text?: string }> }) => result.content.filter(row => row.type === "text").map(row => row.text).join("\n");

test("sheet tools bind to the project, notify the Sheets pane and fail closed without storage", async () => {
  const f = fixture(), id = f.state.job.id;
  const list = JSON.parse(message(await f.execute("read_source_sheets", { expectedJobId: id })));
  assert.equal(list.available, true); assert.equal(list.pages.length, 4);
  assert.equal(list.sourceImportedAt, f.state.job.documents[0].importedAt);
  assert.equal((await f.execute("read_source_sheets", { expectedJobId: "other" })).isError, true);
  const sourceContext = { expectedJobId: id, documentId: list.documentId, expectedSourceSha256: list.sourceSha256,
    expectedSourceImportedAt: list.sourceImportedAt, expectedSourcePageCount: list.pageCount, expectedLifecycleRevision: list.lifecycleRevision };
  const result = await f.execute("manage_source_sheet", { ...sourceContext, action: "rename", pageIndex: 0, name: "Cover" });
  assert.equal(result.isError, undefined); const value = JSON.parse(message(result));
  assert.equal(value.after.name, "Cover"); assert.equal("storageKey" in value, false); assert.equal(f.notified.length, 1);
  assert.equal((await f.execute("manage_source_sheet", { ...sourceContext, action: "delete", pageIndex: 0 })).isError, true);
  f.state.persistenceRecoveryBlocked = true;
  assert.equal((await f.execute("manage_source_sheet", { ...sourceContext, action: "archive", pageIndex: 0 })).isError, true);
  f.state.persistenceRecoveryBlocked = false; delete f.port.storage;
  assert.match(message(await f.execute("read_source_sheets", { expectedJobId: id })), /unavailable/);
  assert.equal(f.notified.length, 1);
  assert.equal(assistantToolAllowed("manage_source_sheet", false), false); assert.equal(assistantToolAllowed("manage_source_sheet", true), true);
  assert.equal(assistantToolAllowed("read_source_sheets", false), true);
});

test("source sheet assistant action waits for the exact exclusive lifecycle lock before writing", async () => {
  const f = fixture(), id = f.state.job.id;
  const listing = JSON.parse(message(await f.execute("read_source_sheets", { expectedJobId: id })));
  const identity = sheetSourceIdentity(id, f.state.job.documents[0])!;
  const key = sheetLifecycleStorageKey(identity);
  let enter!: () => void, release!: () => void;
  const acquired = new Promise<void>(resolve => { enter = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  const held = navigator.locks.request(key, { mode: "exclusive" }, async () => { enter(); await gate; });
  await acquired;
  const action = f.execute("manage_source_sheet", { expectedJobId: id, documentId: listing.documentId,
    expectedSourceSha256: listing.sourceSha256, expectedSourceImportedAt: listing.sourceImportedAt,
    expectedSourcePageCount: listing.pageCount, expectedLifecycleRevision: listing.lifecycleRevision,
    action: "rename", pageIndex: 0, name: "Locked edit" });
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(f.store.map.size, 0, "the tool must not write while the UI's source-key lock is held");
  assert.equal(f.notified.length, 0, "the tool must not notify before its locked write");
  release();
  await held;
  const result = await action;
  assert.equal(result.isError, undefined);
  assert.equal(readSheetLifecycle(identity, f.store).pages[0].name, "Locked edit");
  assert.equal(f.notified.length, 1);
});

test("source sheet assistant action rejects a changed source after waiting for the lifecycle lock", async () => {
  const changes: Array<{ label: string; update: (f: ReturnType<typeof fixture>) => void }> = [
    { label: "bytes", update: f => { f.state.job.documents[0] = { ...f.state.job.documents[0], sha256: "f".repeat(64) }; } },
    { label: "import time", update: f => { f.state.job.documents[0] = { ...f.state.job.documents[0], importedAt: "2026-09-08T00:00:00.000Z" }; } },
    { label: "page count", update: f => { f.state.job.documents[0] = { ...f.state.job.documents[0], pageCount: 5 }; } },
  ];
  for (const change of changes) {
    const f = fixture(), id = f.state.job.id;
    const listing = JSON.parse(message(await f.execute("read_source_sheets", { expectedJobId: id })));
    const identity = sheetSourceIdentity(id, f.state.job.documents[0])!;
    const key = sheetLifecycleStorageKey(identity);
    let enter!: () => void, release!: () => void;
    const acquired = new Promise<void>(resolve => { enter = resolve; });
    const gate = new Promise<void>(resolve => { release = resolve; });
    const held = navigator.locks.request(key, { mode: "exclusive" }, async () => { enter(); await gate; });
    await acquired;
    const action = f.execute("manage_source_sheet", { expectedJobId: id, documentId: listing.documentId,
      expectedSourceSha256: listing.sourceSha256, expectedSourceImportedAt: listing.sourceImportedAt,
      expectedSourcePageCount: listing.pageCount, expectedLifecycleRevision: listing.lifecycleRevision,
      action: "archive", pageIndex: 0 });
    await new Promise<void>(resolve => setImmediate(resolve));
    change.update(f);
    release();
    await held;
    const result = await action;
    assert.equal(result.isError, true, `changed ${change.label} while the action was waiting`);
    assert.match(message(result), /source drawing revision changed/);
    assert.equal(f.store.map.size, 0, `no sidecar is written for changed ${change.label}`);
    assert.equal(f.notified.length, 0, `no change event is sent for changed ${change.label}`);
  }
});

test("source sheet assistant action fails closed when Web Locks are unavailable", async () => {
  const f = fixture(), id = f.state.job.id;
  const listing = JSON.parse(message(await f.execute("read_source_sheets", { expectedJobId: id })));
  Object.defineProperty(navigator, "locks", { configurable: true, value: undefined });
  try {
    const result = await f.execute("manage_source_sheet", { expectedJobId: id, documentId: listing.documentId,
      expectedSourceSha256: listing.sourceSha256, expectedSourceImportedAt: listing.sourceImportedAt,
      expectedSourcePageCount: listing.pageCount, expectedLifecycleRevision: listing.lifecycleRevision,
      action: "rename", pageIndex: 0, name: "Must remain unchanged" });
    assert.equal(result.isError, true);
    assert.match(message(result), /does not support cross-tab locks/);
    assert.equal(f.store.map.size, 0);
    assert.equal(f.notified.length, 0);
  } finally {
    Reflect.deleteProperty(navigator, "locks");
  }
});

test("takeoff, price book and backup tools bind to the project and verify the backup identity", async () => {
  const f = fixture(), id = f.state.job.id;
  const takeoff = JSON.parse(message(await f.execute("read_takeoff_evidence", { expectedJobId: id, sheet: 0 })));
  assert.equal(takeoff.projectId, id); assert.equal(takeoff.sheets[0].sheet, 0);
  assert.equal((await f.execute("read_takeoff_evidence", { expectedJobId: id, sheet: -1 })).isError, true);
  const books = JSON.parse(message(await f.execute("read_price_books", { expectedJobId: id })));
  assert.deepEqual(books.books, []); assert.equal(books.blocked, false);
  assert.equal(assistantToolAllowed("read_takeoff_evidence", false), true); assert.equal(assistantToolAllowed("read_price_books", false), true);
  assert.equal(assistantToolAllowed("capture_project_backup", false), false); assert.equal(assistantToolAllowed("capture_project_backup", true), true);
  const args = { expectedJobId: id, expectedRevision: f.state.job.revision, name: "Assistant checkpoint" };
  assert.equal((await f.execute("capture_project_backup", { ...args, expectedRevision: args.expectedRevision + 1 })).isError, true); assert.equal(f.backups, 0);
  const saved = JSON.parse(message(await f.execute("capture_project_backup", args)));
  assert.equal(saved.saved, true); assert.equal(saved.name, "Assistant checkpoint"); assert.equal(f.backups, 1);
  f.port.backup = async () => ({ id: "33333333-3333-4333-8333-333333333333", name: "x", createdAt: "2026-09-09T00:00:00.000Z", storedAt: "2026-09-09T00:00:00.000Z", archived: false, revision: 1, sha256: "e".repeat(64), sizeBytes: 1, jobName: "", jobId: "other", jobRevision: 1, plans: 0, photos: 0, records: [] });
  assert.match(message(await f.execute("capture_project_backup", args)), /does not match/);
  delete f.port.backup;
  assert.match(message(await f.execute("capture_project_backup", args)), /unavailable/);
});

test("assistant takeoff evidence labels bundled sample data and withholds its quantities", async () => {
  const f = fixture();
  f.state.job = createDefaultJob();
  const sampleRun: FencingJob["runs"][number] = {
    id: "sample-run", revision: 1, sourceRef: null, sheet: 0, label: "Illustrative boundary",
    points: [{ x: 0, y: 0 }, { x: 10, y: 0 }], lengthM: 123.45, grossLengthM: 234.56, gateDeductionM: 1.11, netLengthM: 345.67,
    specification: createRunSpecification(), photoIds: [], review: createReviewDecision(),
  };
  const sampleGate: FencingJob["gates"][number] = {
    ...createGateSpecification(), id: "sample-gate", revision: 1, sourceRef: null, sheet: 0,
    label: "Illustrative gate", point: { x: 5, y: 0 }, runId: sampleRun.id, photoIds: [], review: createReviewDecision(),
  };
  f.state.job.runs = [sampleRun];
  f.state.job.gates = [sampleGate];
  const takeoff = JSON.parse(message(await f.execute("read_takeoff_evidence", { expectedJobId: f.state.job.id })));
  assert.doesNotMatch(JSON.stringify(takeoff), /123\.45|234\.56|1\.11|345\.67/, "the assistant must not disclose cached illustrative lengths");
  assert.match(takeoff.scope, /illustrative, not a verified source takeoff/);
  assert.equal(takeoff.sheets.flatMap((sheet: { traces: Array<unknown> }) => sheet.traces).length, 1);
  assert.equal(takeoff.sheets.flatMap((sheet: { items: Array<unknown> }) => sheet.items).length, 1);
  assert.ok(takeoff.sheets.flatMap((sheet: { traces: Array<{ lengthM: number | null; quantityReason: string }>; items: Array<{ quantity: number | null; quantityReason: string }> }) => sheet.traces)
    .every((trace: { lengthM: number | null; quantityReason: string }) => trace.lengthM === null && /illustrative only/i.test(trace.quantityReason)));
  assert.ok(takeoff.sheets.flatMap((sheet: { items: Array<{ quantity: number | null; quantityReason: string }> }) => sheet.items)
    .every((item: { quantity: number | null; quantityReason: string }) => item.quantity === null && /illustrative only/i.test(item.quantityReason)));
});
