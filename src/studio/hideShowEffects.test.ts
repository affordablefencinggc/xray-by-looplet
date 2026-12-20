import { after, afterEach, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { fire, findAll, findButton, findByLabel, h, hooks, loadComponentModule, mount, pageText, settle } from "./hideShowModel.fixture.ts";

/**
 * React can run an effect's cleanup without unmounting the component: it HIDES a tree (<Activity mode="hidden">) and SHOWS it again by running every cleanup and then every
 * setup, with the component's state and refs kept. An effect whose setup does nothing and whose cleanup clears or spends something (`useEffect(() => () => { ... }, [])`) leaves
 * that cleared for good: the C-13 worker found AlterationIssueHistory's mounted guard stuck false that way, so "Download Issued PDF" did nothing (fixed in f3ef23c8b).
 *
 * This suite is about the eight other cleanup-only effects and the class itself. Each real component is compiled from its own source and run against a model of the hide and the
 * show (hideShowModel.fixture.ts), which is itself held to what React 19.2.8 did in a real browser, development and production builds. The README of
 * proof/growth/2026-11-06-cleanup-only-effects/ says what the app does today (it never hides a tree; the web entry's StrictMode runs one cleanup at mount in development only).
 */
const here = dirname(fileURLToPath(import.meta.url));
const at = (path: string) => join(here, path);

// ---- the model against what React really did (browser/mechanism.json and browser/mechanism-prod.json, React 19.2.8) ----
function probe() {
  const log: string[] = [];
  const guards: { cleanupOnly?: { current: boolean }; rearmed?: { current: boolean } } = {};
  function Probe() {
    const cleanupOnly = hooks.useRef(true), rearmed = hooks.useRef(true);
    guards.cleanupOnly = cleanupOnly; guards.rearmed = rearmed;
    hooks.useEffect(() => () => { cleanupOnly.current = false; log.push("passive cleanup (cleanup-only effect)"); }, []);
    hooks.useEffect(() => { rearmed.current = true; return () => { rearmed.current = false; log.push("passive cleanup (re-armed effect)"); }; }, []);
    hooks.useEffect(() => { log.push("passive setup"); return () => { log.push("passive cleanup"); }; }, []);
    hooks.useLayoutEffect(() => { log.push("layout setup"); return () => { log.push("layout cleanup"); }; }, []);
    return h("span", null, "probe");
  }
  return { log, guards, Probe };
}
const CLEANUPS = ["layout cleanup", "passive cleanup (cleanup-only effect)", "passive cleanup (re-armed effect)", "passive cleanup"];
const SETUPS = ["layout setup", "passive setup"];

describe("the hide and show model matches what React 19.2.8 did in a browser", () => {
  it("mount, hide, show: cleanups in declaration order (layout first), then only the setups; the cleanup-only guard stays false, the re-armed one comes back", () => {
    const { log, guards, Probe } = probe();
    const view = mount(Probe, {});
    assert.deepEqual(log, SETUPS);
    log.length = 0; view.hide();
    assert.deepEqual(log, CLEANUPS);
    assert.equal(guards.cleanupOnly?.current, false); assert.equal(guards.rearmed?.current, false);
    log.length = 0; view.show();
    assert.deepEqual(log, SETUPS);
    assert.equal(guards.cleanupOnly?.current, false, "the effect that only cleans up never arms its guard again");
    assert.equal(guards.rearmed?.current, true);
  });
  it("StrictMode in development, at mount: setup, cleanup, setup (the production build does not do this)", () => {
    const { log, guards, Probe } = probe();
    const view = mount(Probe, {}); view.strictRemount();
    assert.deepEqual(log, [...SETUPS, ...CLEANUPS, ...SETUPS]);
    assert.equal(guards.cleanupOnly?.current, false); assert.equal(guards.rearmed?.current, true);
  });
  it("unmount runs the cleanups once", () => {
    const { log, Probe } = probe();
    const view = mount(Probe, {}); log.length = 0; view.unmount();
    assert.deepEqual(log, CLEANUPS);
  });
});

// ---- useDesignConfirmation ----
describe("useDesignConfirmation across a hide and a show", () => {
  const module = loadComponentModule(at("architect/useDesignConfirmation.tsx"), { "../WorkspaceDialog": { WorkspaceDialog: "WorkspaceDialog" } });
  let api: { confirmDesign: (text: string) => Promise<boolean>; confirmation: unknown };
  const Host = () => { api = module.useDesignConfirmation(); return h("div", null, api.confirmation); };
  const confirmButton = (view: { output: unknown }) => findButton(view.output, "Confirm design change");

  it("control: a question is answered yes with Confirm design change and no with Cancel change", async () => {
    const view = mount(Host, {});
    const yes = api.confirmDesign("Replace the roof?"); await settle();
    assert.ok(confirmButton(view), "the question is on screen");
    await fire(confirmButton(view), "onClick");
    assert.equal(await yes, true);
    assert.equal(confirmButton(view), undefined, "the dialog closes once answered");
    const no = api.confirmDesign("Replace the walls?"); await settle();
    await fire(findButton(view.output, "Cancel change"), "onClick");
    assert.equal(await no, false);
  });
  it("control: removing the component while a question is open answers it no", async () => {
    const view = mount(Host, {});
    const answer = api.confirmDesign("Replace the roof?"); await settle();
    view.unmount();
    assert.equal(await answer, false);
  });
  it("a question open while the tree is hidden is not left on screen with a Confirm that can no longer confirm", async () => {
    const view = mount(Host, {});
    const answer = api.confirmDesign("Replace the roof?"); await settle();
    assert.ok(confirmButton(view));
    view.hideAndShow(); await settle();
    assert.equal(await answer, false, "hiding answered the question no (the caller treated it as cancelled)");
    assert.equal(confirmButton(view), undefined, "so the dialog is gone: a Confirm shown now would resolve nothing and the change would silently not be made");
    const again = api.confirmDesign("Replace the roof again?"); await settle();
    await fire(confirmButton(view), "onClick");
    assert.equal(await again, true, "a question asked after the show works as before");
  });
});

// ---- TakeoffTransferPanel ----
describe("TakeoffTransferPanel across a hide and a show", () => {
  const stubs = {
    "./construction/altitudeTakeoff": { TAKEOFF_DEFINITIONS: [], takeoffKey: (projectId: string) => `takeoff:${projectId}` },
    "./construction/materialRegister": { materialErrorMessage: (error: unknown) => (error instanceof Error ? error.message : String(error)), MATERIAL_UNITS: {} },
    "./construction/takeoffTransfer": {
      TRANSFER_LIMIT_BYTES: 5 * 1024 * 1024, BACKUP_LIMIT_BYTES: 25 * 1024 * 1024, materialCsvTemplate: () => "", takeoffBackup: () => "{}",
      parseMaterialCsv: () => [{ id: "m1", code: "A1", description: "Stud 90", quantity: 4 }],
      parseTakeoffBackup: () => ({}), previewBackupRestore: () => { throw Error("not used"); },
      previewMaterialImport: () => ({ kind: "csv", changes: [{ action: "Add", code: "A1", after: { description: "Stud 90", quantity: 4, unit: "ea" } }], value: { materials: [] }, fromProject: "p1" }),
    },
  };
  const module = loadComponentModule(at("TakeoffTransferPanel.tsx"), stubs);
  const session = { value: { projectId: "p1", rows: [], materials: [], revision: 1 }, raw: null, blocked: false, error: null };
  function setup() {
    const busy: boolean[] = [];
    const view = mount(module.TakeoffTransferPanel, { session, disabled: false, sourceReady: true, onBusyChange: (value: boolean) => busy.push(value), onApply: () => null });
    let finish!: (text: string) => void;
    const text = new Promise<string>((resolve) => { finish = resolve; });
    const file = { name: "materials.csv", size: 24, text: () => text };
    const choose = () => fire(findByLabel(view.output, "Materials CSV file"), "onChange", { target: { files: [file], value: "" } });
    return { view, busy, choose, finish };
  }

  it("control: a CSV chosen and read shows its preview; the panel stays busy (the person must apply or cancel) and Cancel import ends it", async () => {
    const { view, busy, choose, finish } = setup();
    await choose();
    assert.match(pageText(view.output), /Reading file/);
    assert.equal(busy.at(-1), true);
    finish("code,description\nA1,Stud 90\n"); await settle();
    assert.match(pageText(view.output), /Preview material import/);
    assert.doesNotMatch(pageText(view.output), /Reading file/);
    await fire(findAll(view.output, (n) => n.type === "button" && /Cancel import/.test(pageText(n))).at(-1), "onClick");
    assert.equal(busy.at(-1), false);
    assert.doesNotMatch(pageText(view.output), /Preview material import/);
  });
  it("a file still being read when the tree is hidden does not leave Reading file... on screen, and the parent's busy flag on, for good", async () => {
    const { view, busy, choose, finish } = setup();
    await choose();
    assert.equal(busy.at(-1), true);
    view.hideAndShow();
    finish("code,description\nA1,Stud 90\n"); await settle();
    assert.doesNotMatch(pageText(view.output), /Reading file/, "the read was cancelled by the hide and can no longer report back: nothing may keep saying it is reading");
    assert.equal(busy.at(-1), false, "the parent was told the transfer is no longer busy (it disables saving, exporting and the inventory tabs while busy)");
    const importButton = findButton(view.output, "Import materials CSV");
    assert.equal(importButton?.props.disabled, false, "a new import can be started");
  });
  it("control: the panel mounted fresh, with nothing in flight, is idle and a hide and show leaves it idle without telling the parent anything is busy", async () => {
    const { view, busy } = setup();
    view.hideAndShow(); await settle();
    assert.ok(!busy.includes(true));
    assert.doesNotMatch(pageText(view.output), /Reading file/);
  });
});

// ---- ProjectPortableArchive ----
describe("ProjectPortableArchive across a hide and a show", () => {
  const state = { job: { id: "p1", name: "Synthetic house", revision: 4 }, persistenceHydrated: true, hydrationStatus: "ready", persistenceRecoveryBlocked: false, persistenceError: null, bomPersistenceError: null, inventoryPersistenceError: null };
  const useStudio = Object.assign((selector: (value: typeof state) => unknown) => selector(state), { getState: () => state });
  let heldBackup: Promise<unknown> = Promise.resolve(null);
  const stubs = {
    "../../lib/credentialShapes": { safeErrorText: (text: string) => text },
    "lucide-react": { Download: "svg", Upload: "svg" },
    "../store": { useStudio },
    "../documents": { createBrowserPlanStore: () => ({ get: async () => null }) },
    "../evidence": { createBrowserPhotoStore: () => ({ get: async () => null }) },
    "../projectBackup": { BACKUP_EXCLUSIONS: [], backupContents: () => ({ plans: 0, photos: 0 }), captureProjectBackup: () => heldBackup, parseProjectBackup: async () => ({}) },
    "../projectBackupStorage": { readBackupRecords: () => null },
    "../BackupRestoreReview": { BackupRestoreReview: "BackupRestoreReview" },
    "../projectActivity.ts": { withProjectActivity: <T,>(action: () => Promise<T>) => action() },
    "./projectArchive": { createProjectArchive: async () => ({ bytes: new Uint8Array(8) }), MAX_ARCHIVE_BYTES: 200 * 1024 * 1024, parseProjectArchive: async () => ({}) },
  };
  const module = loadComponentModule(at("persistence/ProjectPortableArchive.tsx"), stubs);
  const clicks: string[] = [];
  let realDocument: unknown;
  const realSetTimeout = globalThis.setTimeout;
  before(() => {
    realDocument = (globalThis as { document?: unknown }).document;
    (globalThis as { document?: unknown }).document = {
      createElement: () => ({ click() { clicks.push("download"); }, remove() {} }),
      body: { append() {} },
    };
    // A delivered export schedules the release of its object URL 30 s ahead; that timer must not keep the test process alive for 30 s.
    globalThis.setTimeout = ((callback: () => void, delay?: number, ...rest: unknown[]) => {
      const timer = realSetTimeout(callback, delay, ...rest);
      if (typeof delay === "number" && delay >= 10000) (timer as unknown as { unref?: () => void }).unref?.();
      return timer;
    }) as typeof setTimeout;
  });
  after(() => { (globalThis as { document?: unknown }).document = realDocument; globalThis.setTimeout = realSetTimeout; });
  afterEach(() => { clicks.length = 0; });
  // Wait for something to happen by turns of the event loop, not by a fixed time: a loaded machine can stall for longer than any fixed wait. The wall-clock cap only bounds a test that is going to fail.
  async function until(condition: () => boolean, what: string) {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) { if (condition()) return; await new Promise((resolve) => setImmediate(resolve)); }
    assert.fail(`still waiting for: ${what}`);
  }
  const exportOver = (view: { output: unknown }) => !/Exporting the archive|Preparing and verifying/.test(pageText(view.output));
  // The parent (ProjectLibrary) owns `busy` and passes it down with the setter; the model plays the parent.
  function setup() {
    let release!: (backup: unknown) => void;
    heldBackup = new Promise((resolve) => { release = resolve; });
    const parent = { busy: false, told: [] as boolean[] };
    const props = { busy: false, ready: true, onBusyChange: (value: boolean) => { parent.busy = value; parent.told.push(value); view.rerender({ ...props, busy: value }); } };
    const view = mount(module.ProjectPortableArchive, props);
    const exportButton = () => findButton(view.output, /Export Portable Archive/);
    return { view, parent, release, exportButton, backup: { job: { name: "Synthetic house", revision: 4 } } };
  }

  it("control: an export that is not interrupted raises the parent's busy flag, delivers the file and lowers the flag", async () => {
    const { view, parent, release, exportButton, backup } = setup();
    await fire(exportButton(), "onClick");
    assert.equal(parent.busy, true);
    release(backup); await until(() => clicks.length > 0 && exportOver(view), "the export is delivered and its status line is gone");
    assert.deepEqual(clicks, ["download"]);
    assert.equal(parent.busy, false);
  });
  it("an export under way when the tree is hidden does not leave the parent busy, and the Export and Import buttons disabled, for good", async () => {
    const { view, parent, release, exportButton, backup } = setup();
    await fire(exportButton(), "onClick");
    assert.equal(parent.busy, true);
    view.hideAndShow(); await settle();
    release(backup); await until(() => exportOver(view), "the cancelled export finishes (its status line is gone)");
    assert.deepEqual(clicks, [], "the hide cancelled the export: nothing may be delivered after it");
    assert.equal(parent.busy, false, "nothing else would ever lower the flag the cancelled export raised");
    assert.equal(exportButton()?.props.disabled, false);
    assert.equal(findButton(view.output, /Import Archive/)?.props.disabled, false);
  });
  it("after that hide and show a new export works end to end", async () => {
    const first = setup();
    await fire(first.exportButton(), "onClick");
    first.view.hideAndShow(); await settle();
    first.release(first.backup); await until(() => exportOver(first.view), "the cancelled export finishes (its status line is gone)");
    heldBackup = Promise.resolve(first.backup);
    await fire(first.exportButton(), "onClick"); await until(() => clicks.length > 0 && exportOver(first.view), "the second export is delivered and its status line is gone");
    assert.deepEqual(clicks, ["download"]);
    assert.equal(first.parent.busy, false);
  });
  it("control: hiding and showing with no export under way tells the parent nothing", async () => {
    const { view, parent } = setup();
    view.hideAndShow(); await settle();
    assert.deepEqual(parent.told, []);
  });
});

// ---- NccLibrary (NccLibraryPanel.tsx) ----
describe("NccLibrary across a hide and a show", () => {
  const documents = [{ id: "d1", name: "NCC Volume Two", edition: "2022", pageCount: 40, passages: [] }];
  const matches = [
    { id: "d1:3:0", documentId: "d1", documentName: "NCC Volume Two", edition: "2022", page: 3, section: "H1D2", text: "Footings and slabs", score: 1 },
    { id: "library:l1:7:0", documentId: "l1", documentName: "Housing Provisions", edition: "2022", page: 7, section: null, text: "Stairways", score: 1 },
  ];
  const stubs = {
    "../../lib/credentialShapes": { safeErrorText: (text: string) => text },
    "./CopyAction": { CopyAction: "CopyAction" },
    "./nccLibrary": { importNccPdf: async () => { throw Error("not used"); }, listNccDocuments: async () => documents, nccOriginal: async () => new Blob(["%PDF-1.4 synthetic"]) },
    "./nccReferences": { nccReferencePrompt: () => "", searchNcc: (docs: unknown[]) => (docs.length ? matches : []) },
    "./standardsLibrary": { listStandardsLibrary: async () => [], searchStandardsLibrary: async () => [], standardsOriginalUrl: (id: string, page?: number) => `/api/standards/${id}${page ? `#page=${page}` : ""}`, checkStandardsPublisher: async () => ({ status: "unavailable" }) },
  };
  const module = loadComponentModule(at("assistant/NccLibraryPanel.tsx"), stubs);
  const revoked: string[] = [];
  const realRevoke = URL.revokeObjectURL;
  before(() => { URL.revokeObjectURL = (url: string) => { revoked.push(url); realRevoke.call(URL, url); }; });
  afterEach(() => { revoked.length = 0; });
  after(() => { URL.revokeObjectURL = realRevoke; });

  async function open() {
    const view = mount(module.NccLibrary, { onAttach: () => {} });
    await settle(); await settle();
    return view;
  }
  const viewButtons = (view: { output: unknown }) => findAll(view.output, (n) => n.type === "button" && pageText(n) === "View original page");
  const previewLink = (view: { output: unknown }) => findAll(view.output, (n) => n.type === "a" && /^Open .*PDF page \d+$/.test(pageText(n))).at(0);
  const urlOf = (link: { props: Record<string, any> } | undefined) => String(link?.props.href ?? "").split("#")[0];

  it("control: View original page on an uploaded document shows a live link to that page; closing it, or viewing another page, revokes the old object URL", async () => {
    const view = await open();
    assert.equal(viewButtons(view).length, 2);
    await fire(viewButtons(view)[0], "onClick");
    const first = previewLink(view);
    assert.match(String(first?.props.href), /^blob:.*#page=3$/);
    assert.deepEqual(revoked, []);
    await fire(viewButtons(view)[0], "onClick");
    assert.deepEqual(revoked, [urlOf(first)], "the first page's object URL is released when a second page replaces it");
    await fire(findButton(view.output, "Close page link"), "onClick");
    assert.equal(previewLink(view), undefined);
    assert.equal(revoked.length, 2);
  });
  it("an uploaded page's link open when the tree is hidden is not left on screen pointing at an object URL that was released", async () => {
    const view = await open();
    await fire(viewButtons(view)[0], "onClick");
    const link = previewLink(view);
    assert.ok(link, "the page link is on screen");
    view.hideAndShow(); await settle();
    const shown = previewLink(view);
    assert.ok(!shown || !revoked.includes(urlOf(shown)), `the link on screen points at ${urlOf(shown)}, which the hide released: opening it shows nothing`);
    await fire(viewButtons(view)[0], "onClick");
    const again = previewLink(view);
    assert.ok(again && !revoked.includes(urlOf(again)), "viewing the page again after the show gives a live link");
  });
  it("control: a library page's link (a server URL, nothing to release) stays on screen across a hide and a show", async () => {
    const view = await open();
    await fire(viewButtons(view)[1], "onClick");
    const link = previewLink(view);
    assert.equal(link?.props.href, "/api/standards/l1#page=7");
    view.hideAndShow(); await settle();
    assert.equal(previewLink(view)?.props.href, "/api/standards/l1#page=7");
  });
});

// ---- the three whose cleanup is harmless: BackupRestoreReview, AssistantFiles, WorkPacketPanel (they must stay that way) ----
describe("BackupRestoreReview across a hide and a show", () => {
  const state = { persistenceHydrated: true, hydrationStatus: "ready", persistenceError: null, bomPersistenceError: null, inventoryPersistenceError: null, job: { id: "p1" } };
  const review = { fingerprint: "f1", blockingIssues: [], warnings: [], project: { current: { name: "Current", revision: 2 }, target: { name: "Snapshot", revision: 3 } } };
  let held: Promise<unknown> = Promise.resolve(review);
  const stubs = {
    "../lib/credentialShapes": { safeErrorText: (text: string) => text },
    "./backupRestorePreflight": { assessBackupRestore: () => held },
    "./projectBackup": { isRestorableBackupFormat: () => true },
    "./documents": { createBrowserPlanStore: () => ({ get: async () => null }) },
    "./evidence": { createBrowserPhotoStore: () => ({ get: async () => null }) },
    "./projectMaterialsPersistence": { restoreMaterialDatabase: async () => ({ raw: null }) },
    "./store": { useStudio: { getState: () => state } },
    "./workspaceRestoreStorage": { stageWorkspaceRestore: async () => {} },
    "./restoreImpactWords": { restoreActionWords: () => "", restoreImpactGroups: () => [] },
  };
  const module = loadComponentModule(at("BackupRestoreReview.tsx"), stubs);
  const backup = { format: "x-ray-project-backup", createdAt: "2026-11-06T00:00:00Z", job: { id: "p1", name: "Snapshot", revision: 3 } };
  const reviewButton = (view: { output: unknown }) => findButton(view.output, /^(Review restore impact|Recheck current workspace)$/);

  it("control: Review restore impact shows the integrity review", async () => {
    held = Promise.resolve(review);
    const view = mount(module.BackupRestoreReview, { backup }); await settle();
    await fire(reviewButton(view), "onClick");
    assert.match(pageText(view.output), /Integrity review complete/);
  });
  it("a review still being made when the tree is hidden is dropped, and the panel is not left busy: its other effect resets it when the tree is shown, and a new review works", async () => {
    let finish!: (value: unknown) => void;
    held = new Promise((resolve) => { finish = resolve; });
    const view = mount(module.BackupRestoreReview, { backup }); await settle();
    await fire(reviewButton(view), "onClick");
    assert.equal((view.output as { props: Record<string, unknown> }).props["aria-busy"], true);
    view.hideAndShow(); await settle();
    finish(review); await settle();
    assert.equal((view.output as { props: Record<string, unknown> }).props["aria-busy"], false, "not stuck busy");
    assert.doesNotMatch(pageText(view.output), /Integrity review complete/, "the dropped review is not shown as if it had finished after a reset");
    assert.equal(reviewButton(view)?.props.disabled, false);
    held = Promise.resolve(review);
    await fire(reviewButton(view), "onClick");
    assert.match(pageText(view.output), /Integrity review complete/);
  });
});

describe("AssistantFiles across a hide and a show", () => {
  const file = { id: "f1", name: "Boundary survey.pdf", size: 2 * 1024 * 1024, projectId: "p1" };
  let listed = 0;
  const stubs = {
    "./attachmentFiles": { getAssistantFile: async () => ({ blob: new Blob(["x"]) }), listAssistantFiles: async () => { listed++; return [file]; } },
    "../store": { useStudio: { getState: () => ({ job: { id: "p1" } }) } },
  };
  const module = loadComponentModule(at("assistant/AssistantFiles.tsx"), stubs);
  it("the file list is read again when the tree is shown and Attach works afterwards", async () => {
    const attached: unknown[] = [];
    const view = mount(module.AssistantFiles, { projectId: "p1", refresh: 0, disabled: false, onAttach: (value: unknown) => attached.push(value) });
    await settle();
    assert.match(pageText(view.output), /Project files · 1/);
    await fire(findByLabel(view.output, "Attach Boundary survey.pdf"), "onClick");
    assert.equal(attached.length, 1);
    view.hideAndShow(); await settle();
    assert.equal(listed, 2, "the list effect ran its setup again on show");
    assert.match(pageText(view.output), /Project files · 1/);
    await fire(findByLabel(view.output, "Attach Boundary survey.pdf"), "onClick");
    assert.equal(attached.length, 2, "an operation started after the show is current, not cancelled by the hide");
  });
});

describe("WorkPacketPanel across a hide and a show", () => {
  const packet = {
    id: "wp1", projectId: "p1", sequence: 3, state: "ready-for-review", objective: "Check the footing layout", nextAction: "Review", decisionOwner: "", createdAt: "2026-11-06T00:00:00Z",
    snapshot: { projectName: "Synthetic house", projectRevision: 4, designRevision: null, sources: [] }, provenance: null, tokenUsage: null,
  };
  let listed = 0;
  const clicks: string[] = [];
  const stubs = {
    "./workPacketStore": { listWorkPackets: async () => { listed++; return [packet]; }, readWorkEvents: async () => [] },
    "./usageCost": { COST_RATE_EVENT: "xray:cost-rate", describeCost: () => "No cost recorded", operationCost: () => ({ status: "unknown" }), readCostRate: () => null },
    "../store": { useStudio: { getState: () => ({ job: { id: "p1" } }) } },
  };
  const module = loadComponentModule(at("assistant/WorkPacketPanel.tsx"), stubs);
  const globals = globalThis as { window?: unknown; document?: unknown };
  let realWindow: unknown, realDocument: unknown;
  before(() => {
    realWindow = globals.window; realDocument = globals.document;
    globals.window = { addEventListener() {}, removeEventListener() {} };
    globals.document = { createElement: () => ({ click() { clicks.push("export"); } }) };
  });
  after(() => { globals.window = realWindow; globals.document = realDocument; });
  it("the task records are read again when the tree is shown and Export task record works afterwards", async () => {
    const view = mount(module.WorkPacketPanel, { projectId: "p1" });
    await settle();
    await fire(findButton(view.output, "Export task record"), "onClick");
    assert.deepEqual(clicks, ["export"]);
    view.hideAndShow(); await settle();
    assert.equal(listed, 2, "the list effect ran its setup again on show");
    await fire(findButton(view.output, "Export task record"), "onClick");
    assert.deepEqual(clicks, ["export", "export"], "an export started after the show is current, not cancelled by the hide");
  });
});

// ---- the class itself: every effect in src that only cleans up, or clears a guard its setup never sets, is named and classified here ----
const EFFECT_HOOKS = new Set(["useEffect", "useLayoutEffect", "useInsertionEffect"]);
const isFunctionNode = (node: ts.Node): node is ts.ArrowFunction | ts.FunctionExpression => ts.isArrowFunction(node) || ts.isFunctionExpression(node);
const unwrap = (node: ts.Node): ts.Node => (ts.isParenthesizedExpression(node) ? unwrap(node.expression) : node);

function scanEffects() {
  const srcRoot = join(here, "..");
  const files = readdirSync(srcRoot, { recursive: true }).map((file) => String(file).replaceAll("\\", "/"))
    .filter((file) => /\.tsx?$/.test(file) && !/\.(test|fixture)\.ts$/.test(file) && !file.startsWith("vendor/"));
  const cleanupOnly = new Map<string, number>(), clearsGuard = new Map<string, string[]>();
  let effects = 0;
  for (const file of files) {
    const text = readFileSync(join(srcRoot, file), "utf8");
    if (!text.includes("Effect(")) continue; // only a file that calls an effect hook is parsed (the whole tree takes half a minute otherwise)
    const sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && node.arguments.length) {
        const callee = node.expression;
        const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : "";
        if (EFFECT_HOOKS.has(name)) {
          effects++;
          const callback = unwrap(node.arguments[0]);
          if (isFunctionNode(callback)) {
            let cleanup: ts.ArrowFunction | ts.FunctionExpression | null = null, setup: ts.Statement[] = [];
            if (!ts.isBlock(callback.body)) { const value = unwrap(callback.body); if (isFunctionNode(value)) cleanup = value; }
            else {
              const last = callback.body.statements.at(-1);
              if (last && ts.isReturnStatement(last) && last.expression && isFunctionNode(unwrap(last.expression))) { cleanup = unwrap(last.expression) as ts.ArrowFunction | ts.FunctionExpression; setup = callback.body.statements.slice(0, -1); }
              else setup = [...callback.body.statements];
            }
            if (cleanup && setup.length === 0) cleanupOnly.set(`src/${file}`, (cleanupOnly.get(`src/${file}`) ?? 0) + 1);
            if (cleanup) {
              const cleared: string[] = [];
              const scan = (inner: ts.Node) => {
                if (ts.isBinaryExpression(inner) && inner.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(inner.left) && inner.left.name.text === "current"
                  && (inner.right.kind === ts.SyntaxKind.FalseKeyword || inner.right.kind === ts.SyntaxKind.NullKeyword)) cleared.push(inner.left.expression.getText(sourceFile));
                ts.forEachChild(inner, scan);
              };
              scan(cleanup.body);
              const setupText = setup.map((statement) => statement.getText(sourceFile)).join("\n").split(" ").join("");
              for (const ref of cleared) if (!setupText.includes(`${ref}.current=`)) clearsGuard.set(`src/${file}`, [...(clearsGuard.get(`src/${file}`) ?? []), ref]);
            }
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
  }
  return { effects, cleanupOnly, clearsGuard };
}

// What each one does, and why a hide and a show leaves it working (or what was done about it). A new cleanup-only effect has to be added here, with its reason, to pass.
const CLEANUP_ONLY: Record<string, { count: number; reason: string }> = {
  "src/studio/BackupRestoreReview.tsx": { count: 1, reason: "bumps a ticket so a review still being made is dropped; the [backup] effect's setup resets the panel when the tree is shown (tested)" },
  "src/studio/RenderStudio.tsx": { count: 1, reason: "aborts an in-flight render request if the Render pane unmounts while rendering" },
  "src/studio/SourceBuildingViewer.tsx": { count: 1, reason: "cancels any in-flight Present Mode walkthrough video recording or camera glide animation frame on unmount" },
  "src/studio/StudyViewer.tsx": { count: 1, reason: "clears any pending parameter-regeneration debounce timer and aborts any in-flight /api/facade-study request on unmount" },
  "src/studio/TakeoffTransferPanel.tsx": { count: 1, reason: "ends a file read still under way exactly as Cancel import does, and tells the parent it is no longer busy (tested)" },
  "src/studio/WorkspaceRails.tsx": { count: 2, reason: "cancels a pending resize frame and clears portaled root assistant-rail CSS/attributes on shell unmount" },
  "src/studio/architect/OfficeCoordination.tsx": { count: 1, reason: "aborts any in-flight /api/service-batch preview request on unmount; resets busy state cleanly without storing project records." },
  "src/studio/architect/ServiceRoutingPanel.tsx": { count: 2, reason: "aborts the old routing preview (pending) and live Python routing preview (livePending) on cleanup. Each finally handler releases its controller and busy flag even when a hidden tree retains state, and each new run creates a fresh controller." },
  "src/studio/architect/useDesignConfirmation.tsx": { count: 1, reason: "answers an open question no and closes its dialog, so no dialog is left whose Confirm resolves nothing (tested)" },
  "src/studio/assistant/AssistantFiles.tsx": { count: 1, reason: "cancels reads and downloads under way; the listing effect sets up again on show and operations started later are current (tested)" },
  "src/studio/assistant/WorkPacketPanel.tsx": { count: 1, reason: "cancels exports under way; the listing effect sets up again on show and exports started later are current (tested)" },
  "src/studio/persistence/ProjectPortableArchive.tsx": { count: 1, reason: "cancels the operation under way and lowers the parent's busy flag that operation raised and, cancelled, would never lower (tested)" },
};
// A guard or handle cleared in the cleanup while the setup never assigns it. ArchitectCadExchange's `pending` is the running conversion: clearing it is the reset to idle, and its `mounted` guard is armed in the setup.
const CLEARS_WITHOUT_SETUP: Record<string, string[]> = { "src/studio/architect/ArchitectCadExchange.tsx": ["pending"] };

describe("every cleanup-only effect in src is classified", () => {
  const scan = scanEffects();
  it("scans the whole source tree (a sanity floor, so an empty scan cannot pass)", () => { assert.ok(scan.effects > 250, `scanned ${scan.effects} effects`); });
  it("the cleanup-only effects are exactly the classified ones, with expected counts per file", () => {
    assert.deepEqual(Object.fromEntries([...scan.cleanupOnly].sort()), Object.fromEntries(Object.keys(CLEANUP_ONLY).sort().map((file) => [file, CLEANUP_ONLY[file]!.count])));
  });
  it("the guards cleared in a cleanup without being set in the setup are exactly the classified ones (the C-13 pattern: `mounted.current = false` with nothing arming it)", () => {
    assert.deepEqual(Object.fromEntries([...scan.clearsGuard].sort()), CLEARS_WITHOUT_SETUP);
  });
});
