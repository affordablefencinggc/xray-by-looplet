// B-11: a backup restore that replaces SEVERAL records, killed for real between two of its record writes.
// Extends ../../2026-10-29-b11-killed-restore/browser/b11-killed-restore.mjs (copied here unchanged as b11-killed-restore.mjs). Same engine:
// a real headless Chromium that this script spawns itself on a throwaway profile, killed with taskkill /F (whole process tree, no chance
// to flush or run page code) while the page is stopped inside the restore; a new browser process then opens the SAME profile folder.
//
//   node b11-multirecord.mjs <base url> [--expect-red] [--discover] [--stop-after=N] [--tag=name] [--viewport=desktop|tablet]
//
// Through the screen: a drawing is opened (file chooser) and its sheet renamed, the demonstration design is loaded, a supplier price
// book is imported, the project is named and saved, Backups > Save project backup. Then LATER work changes the same three records
// (the sheet is renamed again, a design parameter is added, a second price book is imported) and the project is renamed and saved.
// Backups > Inspect > Review restore impact lists those records as "replace"; Restore this snapshot and reload.
//
// The stop is a page-level wrapper on Storage.prototype.setItem / removeItem installed by this script before the app loads (no source
// change): it counts the localStorage record writes of the restore that really change a value and stops the page with a debugger
// statement right after the Nth. The profile's own localStorage database (SQLite, node:sqlite) is polled until it holds those records,
// the browser process tree is killed, and the dead profile is read: restored records for the first N, the old project record still.
// A new browser opens the same profile: on the start screen, BEFORE the workspace opens, every localStorage key and every IndexedDB
// record (SHA-256 per key) is compared with what it was just before the restore, and the recovery notice is read.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { zstdDecompressSync } from "node:zlib";
import { launchKillable, freshProfile, removeProfile, makeEvidence, finish, clean, sha, selectedViewports, viewportFilter, watchErrors } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8123/";
const red = process.argv.includes("--expect-red");
const discover = process.argv.includes("--discover");
const stopAfter = Number((process.argv.find((a) => a.startsWith("--stop-after=")) ?? "--stop-after=3").slice(13));
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const mode = discover ? "discover" : red ? "red" : "green";
const runLabel = `${mode}-stop${stopAfter}${tag ? "-" + tag : ""}`;
const resultPath = join(import.meta.dirname, `b11-multirecord-${runLabel}${vpSuffix}.json`);
const RATES = "proof/growth/2026-10-22-b03-duplicate-price-books/fixtures/b03-rates.csv";
const LATER_RATES = "proof/growth/2026-11-04-b11-killed-multirecord/fixtures/b11-later-rates.csv";
const PLAN = "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf";
const evidence = makeEvidence({ schema: "xray.b11.killed-multirecord/v1", baseUrl, mode, repoRoot, fixtures: { rates: RATES, laterRates: LATER_RATES, plan: PLAN },
  sourcePaths: ["src/studio/workspaceRestore.ts", "src/studio/workspaceRestoreStorage.ts", "src/studio/workspaceRestorePlan.ts", "src/studio/WorkspaceStartup.tsx", "src/studio/ProjectBackups.tsx", "src/studio/BackupRestoreReview.tsx"] });
evidence.stopAfterChangedRecordWrites = stopAfter;
const suffix = () => Math.random().toString(36).slice(2, 7).toUpperCase();
const JOB_KEY = "xray:fencing-job:v2", REGISTRY_KEY = "xray:projects:v1";
const t0 = Date.now(); const step = (name) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${name}`);

/**
 * Viewport-sized capture into runs-multi/<mode>-stop<N>/<viewport>/, size asserted, hash recorded. `selector` scrolls a CSS match to the middle of its scroller (a sticky header hides the top);
 * `{ text }` does the same for the first leaf element that starts with that text.
 */
async function shot(page, run, file, kind, selector) {
  if (typeof selector === "string") await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "center" }), selector);
  else if (selector?.text) await page.evaluate((wanted) => {
    const leaf = [...document.querySelectorAll('[aria-label="Restore impact review"] *')].find((e) => e.children.length === 0 && (e.textContent ?? "").trim().startsWith(wanted));
    leaf?.scrollIntoView({ block: "center" });
  }, selector.text);
  await page.waitForTimeout(300);
  const relative = `runs-multi/${runLabel}/${run}/${file}`, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width, "capture width");
  assert.equal(bytes.readUInt32BE(20), vp.height, "capture height");
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}
const checks = [];
function check(name, ok, detail) { checks.push({ name, ok: Boolean(ok), detail: detail === undefined ? undefined : detail }); evidence.checks.push({ name, ok: Boolean(ok), detail: detail === undefined ? undefined : clean(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600) }); console.log(`  [${ok ? "ok" : "FAILED"}] ${name}`); }

const ready = async (page) => { await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 }); await page.waitForTimeout(1500); };
const slot = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const waitSaved = (page) => page.waitForSelector('.save-chip[data-save-state="saved"]', { timeout: 30000 });
async function renameAndSave(page, name) {
  await page.locator(".project-name").click();
  const input = page.getByLabel("Project name", { exact: true });
  await input.waitFor(); await input.fill(name);
  await page.getByRole("button", { name: "Save project name" }).click();
  await page.waitForTimeout(500); await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  await waitSaved(page);
}
async function openBackups(page) {
  const direct = page.locator("button.backup-trigger").first();
  if (!(await direct.isVisible().catch(() => false))) { await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(400); }
  await page.locator("button.backup-trigger").first().click();
  await page.getByText("Keep a named copy of this project").waitFor();
}
async function openSheets(page) {
  const visible = () => page.locator('button[aria-label^="Rename "]').first().isVisible().catch(() => false);
  if (await visible()) return;
  await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(600);
  const controls = page.getByRole("button", { name: "Sheet controls", exact: true });
  if (await controls.count()) await controls.first().click();
  await page.locator('button[aria-label^="Rename "]').first().waitFor({ state: "visible" });
}
async function renameSheet(page, from, to) {
  await openSheets(page);
  await page.getByRole("button", { name: `Rename ${from}`, exact: true }).click();
  await page.getByLabel("Sheet name", { exact: true }).fill(to);
  await page.getByRole("button", { name: "Save name", exact: true }).click(); await page.waitForTimeout(800);
}
async function importPriceBook(page, csv, { name, supplier, date, reference }) {
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
  await page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60000 });
  const section = page.locator('section[aria-label="Project price books"]');
  await section.getByRole("button", { name: "Import price sheet" }).click();
  await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, csv));
  await page.waitForTimeout(600);
  await section.getByLabel("Price book name", { exact: true }).fill(name);
  await section.getByLabel("Supplier", { exact: true }).fill(supplier);
  await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
  await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
  await section.getByLabel("Effective date", { exact: true }).fill(date);
  await section.getByLabel("Source reference", { exact: true }).fill(reference);
  await section.getByRole("button", { name: "Review import" }).click(); await page.waitForTimeout(500);
  await section.getByRole("button", { name: "Save reviewed price book" }).click(); await page.waitForTimeout(900);
}
async function openDesign(page) {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
}

/** Every localStorage key of the page with the SHA-256 of its value (raw values stay in memory only, for a diagnosis). */
const lsDump = (page) => page.evaluate(async () => {
  const hex = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const out = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), v = localStorage.getItem(k); out[k] = { sha256: await hex(v), length: v.length, raw: v }; }
  return out;
});
/** Every IndexedDB database, object store and record (key -> SHA-256 of a canonical form of the stored value). */
const idbDump = (page) => page.evaluate(async () => {
  const hexOf = async (buffer) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", buffer))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const canon = async (v) => {
    if (v === null || typeof v !== "object") return JSON.stringify(v) ?? "undefined";
    if (v instanceof ArrayBuffer) return "ab:" + await hexOf(v);
    if (ArrayBuffer.isView(v)) return "ta:" + await hexOf(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength));
    if (v instanceof Blob) return "blob:" + v.type + ":" + await hexOf(await v.arrayBuffer());
    if (v instanceof Date) return "date:" + v.toISOString();
    if (Array.isArray(v)) return "[" + (await Promise.all(v.map(canon))).join(",") + "]";
    const parts = [];
    for (const k of Object.keys(v).sort()) parts.push(JSON.stringify(k) + ":" + await canon(v[k]));
    return "{" + parts.join(",") + "}";
  };
  const out = {};
  for (const name of (await indexedDB.databases()).map((d) => d.name).filter(Boolean).sort()) {
    const db = await new Promise((resolve, reject) => { const r = indexedDB.open(name); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); r.onblocked = () => reject(Error("blocked")); });
    out[name] = {};
    for (const store of [...db.objectStoreNames]) {
      const entries = await new Promise((resolve) => { const rows = []; const req = db.transaction(store, "readonly").objectStore(store).openCursor(); req.onsuccess = () => { const c = req.result; if (c) { rows.push([c.key, c.value]); c.continue(); } else resolve(rows); }; req.onerror = () => resolve([]); });
      out[name][store] = {};
      for (const [key, value] of entries) { const canonical = await canon(value); out[name][store][JSON.stringify(key)] = { sha256: await hexOf(new TextEncoder().encode(canonical)), length: canonical.length }; }
    }
    db.close();
  }
  return out;
});
const diffLocal = (before, after) => ({
  missing: Object.keys(before).filter((k) => !(k in after)).sort(),
  added: Object.keys(after).filter((k) => !(k in before)).sort(),
  changed: Object.keys(before).filter((k) => k in after && before[k].sha256 !== after[k].sha256).sort(),
});
const diffIdb = (before, after) => {
  const out = { missing: [], added: [], changed: [] };
  for (const db of new Set([...Object.keys(before), ...Object.keys(after)])) for (const store of new Set([...Object.keys(before[db] ?? {}), ...Object.keys(after[db] ?? {})])) {
    const b = before[db]?.[store] ?? {}, a = after[db]?.[store] ?? {};
    for (const key of Object.keys(b)) { if (!(key in a)) out.missing.push(`${db}/${store}/${key}`); else if (b[key].sha256 !== a[key].sha256) out.changed.push(`${db}/${store}/${key}`); }
    for (const key of Object.keys(a)) if (!(key in b)) out.added.push(`${db}/${store}/${key}`);
  }
  return out;
};
const idbCounts = (dump) => Object.fromEntries(Object.entries(dump).map(([db, stores]) => [db, Object.fromEntries(Object.entries(stores).map(([s, rows]) => [s, Object.keys(rows).length]))]));
const withoutRaw = (dump) => Object.fromEntries(Object.entries(dump).map(([k, v]) => [k, { sha256: v.sha256, length: v.length }]));
/** The key with the project id taken out, to name a record family. */
const family = (key, id) => key.split(encodeURIComponent(id)).join("<id>").split(id).join("<id>").replace(/\[\\?"<id>\\?".*$/, "[<id>,...]").replace(/<id>:.*$/, "<id>:...");

/**
 * The profile's localStorage as it is on disk (Chromium 151 keeps it in SQLite: Default/LocalStorage plus its write-ahead log; table
 * map_entries holds key and value as BLOBs: a first byte says Latin-1 (1) or UTF-16 (0), and value_compression_type 1 means the value is
 * zstd-compressed first, which the larger records are). Returns every key with its value. The database is locked while the browser
 * runs (reads fail with EBUSY): this is read after the kill.
 */
function diskLocalStorageAll(userDataDir) {
  const source = join(userDataDir, "Default", "LocalStorage");
  const out = {};
  if (!existsSync(source)) return out;
  const copy = mkdtempSync(join(tmpdir(), "xray-b11m-disk-"));
  let db = null;
  try {
    writeFileSync(join(copy, "LocalStorage"), readFileSync(source));
    if (existsSync(source + "-wal")) writeFileSync(join(copy, "LocalStorage-wal"), readFileSync(source + "-wal"));
    db = new DatabaseSync(join(copy, "LocalStorage"));
    const text = (bytes) => bytes.length === 0 ? "" : bytes[0] === 1 ? Buffer.from(bytes.subarray(1)).toString("latin1") : Buffer.from(bytes.subarray(1)).toString("utf16le");
    const statement = db.prepare("select map_id, value_compression_type, key, value from map_entries");
    statement.setReadBigInts(true);
    for (const row of statement.all()) {
      const value = Number(row.value_compression_type) === 1 ? zstdDecompressSync(Buffer.from(row.value)) : Buffer.from(row.value);
      out[text(Buffer.from(row.key))] = text(value);
    }
    return out;
  } finally {
    try { db?.close(); } catch { /* already closed */ }
    try { rmSync(copy, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* a temporary copy left behind */ }
  }
}

/**
 * Armed from sessionStorage "b11.stop" = {"after": N}: every localStorage setItem/removeItem is logged (key, whether it changed the stored
 * value, bytes); right after the Nth write that really changed a value the page stops with a debugger statement. The log lives in
 * sessionStorage so it survives the reload the restore starts with. Page-level wrapper only: no application source is touched.
 */
async function armHook(browser) {
  await browser.context.addInitScript(() => {
    const proto = Storage.prototype, setOriginal = proto.setItem, removeOriginal = proto.removeItem;
    const armed = () => { try { return JSON.parse(window.sessionStorage.getItem("b11.stop") ?? "null"); } catch { return null; } };
    const record = (op, key, previous, next) => {
      const config = armed(); if (!config) return;
      let log = []; try { log = JSON.parse(window.sessionStorage.getItem("b11.write-log") ?? "[]"); } catch { log = []; }
      const changed = previous !== next;
      log.push({ n: log.length + 1, op, key, changed, bytes: next === null ? 0 : String(next).length });
      window.sessionStorage.setItem("b11.write-log", JSON.stringify(log));
      const changedCount = log.filter((entry) => entry.changed).length;
      if (changed && config.after && changedCount === config.after) { window.sessionStorage.removeItem("b11.stop"); window.__b11Stopped = { changedCount, key, log }; debugger; }
    };
    proto.setItem = function (key, value) {
      const local = this === window.localStorage && armed();
      const previous = local ? this.getItem(key) : null;
      const result = setOriginal.call(this, key, value);
      if (local) { try { record("set", key, previous, String(value)); } catch { /* sessionStorage blocked: the hook then logs nothing */ } }
      return result;
    };
    proto.removeItem = function (key) {
      const local = this === window.localStorage && armed();
      const previous = local ? this.getItem(key) : null;
      const result = removeOriginal.call(this, key);
      if (local) record("remove", key, previous, null);
      return result;
    };
  });
  const cdp = await browser.context.newCDPSession(browser.page);
  await cdp.send("Debugger.enable");
  const state = { paused: false, frame: null, inspect: async (expression) => (await cdp.send("Debugger.evaluateOnCallFrame", { callFrameId: state.frame, expression, returnByValue: true })).result.value };
  cdp.on("Debugger.paused", (event) => { state.paused = true; state.frame = event.callFrames[0].callFrameId; });
  return state;
}
async function waitPaused(state, ms) { const end = Date.now() + ms; while (!state.paused && Date.now() < end) await new Promise((r) => setTimeout(r, 100)); return state.paused; }

const live = new Set(), profiles = new Set();
const launch = async (opts) => { profiles.add(opts.userDataDir); const b = await launchKillable(opts); live.add(b); evidence.browserVersion ??= b.browser.version(); return b; };
try {
  for (const vp of selectedViewports()) {
    const errors = [], found = {};
    checks.length = 0;
    const dir = freshProfile("b11m");
    const markA = suffix(), markB = suffix();
    const backedUpName = `Backed up state ${markA}`, laterName = `Later state ${markB}`;
    const sheetA = `Garden site plan ${markA}`, sheetB = `Later sheet ${markB}`, parameterB = `Later${markB}`;
    step(vp.name + " start");
    let b = await launch({ userDataDir: dir, viewport: vp });
    watchErrors(b.page, errors);
    const hook = await armHook(b);
    await b.page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
    await ready(b.page);
    const jobIdentity = await b.page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const j = useStudio.getState().job; return { id: j.id }; });
    const projectId = jobIdentity.id;

    // ---- 1. the state that gets backed up: drawing + renamed sheet, demonstration design, one price book, a named project
    const [chooser] = await Promise.all([b.page.waitForEvent("filechooser"), b.page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles({ name: "Garden-plan.pdf", mimeType: "application/pdf", buffer: readFileSync(join(repoRoot, PLAN)) });
    await b.page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.documents.some((d) => d.source !== "sample"); }, null, { timeout: 60000 });
    await b.page.waitForTimeout(2500);
    await renameSheet(b.page, "Sheet 1", sheetA);
    await openDesign(b.page);
    await b.page.getByRole("button", { name: "Load demonstration" }).click(); await b.page.waitForTimeout(3500);
    await importPriceBook(b.page, RATES, { name: "QA supplier rates", supplier: "QA synthetic supplier", date: "2026-10-29", reference: "Synthetic B-11 fixture A" });
    await renameAndSave(b.page, backedUpName);
    const stateA = await lsDump(b.page);
    const familiesOf = (dump) => Object.fromEntries(Object.keys(dump).map((k) => [family(k, projectId), k]));
    const keyOf = (dump, prefix) => Object.keys(dump).find((k) => k.startsWith(prefix));
    const architectKey = keyOf(stateA, "xray:architect:v1:" + projectId), priceKey = keyOf(stateA, "xray:price-books:v1:" + projectId), sheetKey = keyOf(stateA, "xray.sheet-lifecycle.v1:");
    assert.ok(architectKey && priceKey && sheetKey, "the design, price book and sheet records exist before the backup: " + JSON.stringify([architectKey, priceKey, sheetKey]));
    assert.ok(stateA[sheetKey].raw.includes(sheetA), "the sheet record holds the first sheet name");
    assert.ok(stateA[priceKey].raw.includes("QA supplier rates"), "the price book record holds the first book");
    await openBackups(b.page);
    await b.page.getByLabel("Backup name", { exact: true }).fill(`Before the kill ${markA}`);
    await b.page.getByRole("button", { name: "Save project backup" }).click();
    await b.page.getByText("saved and verified on this device").waitFor({ timeout: 60000 });
    await b.page.keyboard.press("Escape"); await b.page.waitForTimeout(500);
    step("backup saved");

    // ---- 2. later work changes the same three records and the project record
    await renameSheet(b.page, sheetA, sheetB);
    await openDesign(b.page);
    const panel = b.page.locator('[data-testid="parameters-panel"]');
    await panel.scrollIntoViewIfNeeded();
    await panel.locator("summary").click();
    await panel.getByLabel("New parameter name", { exact: true }).fill(parameterB);
    await panel.getByLabel("New parameter value mm", { exact: true }).fill("1234");
    await panel.getByRole("button", { name: "Add parameter" }).click(); await b.page.waitForTimeout(1500);
    await importPriceBook(b.page, LATER_RATES, { name: "Later supplier rates", supplier: "Later synthetic supplier", date: "2026-11-04", reference: "Synthetic B-11 fixture B" });
    await renameAndSave(b.page, laterName);
    await b.page.waitForTimeout(2500); await waitSaved(b.page);
    const beforeLocal = await lsDump(b.page), beforeIdb = await idbDump(b.page);
    assert.equal(JSON.parse(beforeLocal[JOB_KEY].raw).name, laterName);
    assert.ok(beforeLocal[architectKey].raw.includes(parameterB), "the design record holds the later parameter");
    assert.ok(beforeLocal[priceKey].raw.includes("Later supplier rates"), "the price book record holds the later book");
    assert.ok(beforeLocal[sheetKey].raw.includes(sheetB), "the sheet record holds the later sheet name");
    for (const [label, key] of [["design", architectKey], ["price books", priceKey], ["sheet organisation", sheetKey], ["project", JOB_KEY]])
      assert.notEqual(beforeLocal[key].sha256, stateA[key].sha256, `the ${label} record at the restore differs from the backed-up one`);
    found.recordsAtBackupAndAtRestore = Object.fromEntries([["design", architectKey], ["priceBooks", priceKey], ["sheetOrganisation", sheetKey], ["project", JOB_KEY]].map(([label, key]) => [label, { key: family(key, projectId), backedUpSha256: stateA[key].sha256, beforeRestoreSha256: beforeLocal[key].sha256 }]));
    found.beforeRestore = { localStorageKeys: Object.keys(beforeLocal).length, indexedDbRecords: idbCounts(beforeIdb), projectName: laterName, revision: JSON.parse(beforeLocal[JOB_KEY].raw).revision };
    step("later state saved; " + found.beforeRestore.localStorageKeys + " localStorage keys");

    // ---- 3. start the restore through the screen
    await openBackups(b.page);
    await b.page.getByRole("button", { name: "Inspect" }).first().click();
    await b.page.getByRole("button", { name: "Review restore impact" }).click();
    const restore = b.page.getByRole("button", { name: "Restore this snapshot and reload" });
    await restore.waitFor({ timeout: 60000 });
    assert.equal(await restore.isEnabled(), true, "the restore is allowed after the review");
    const review = clean(await b.page.locator('[aria-label="Restore impact review"]').innerText()).replace(/\s+/g, " ");
    found.reviewText = review.slice(0, 2600);
    // The screen's own wording: "<record> replace" for what differs, "unchanged" or "nothing saved" for the rest.
    for (const [label, pattern] of [["Architectural design", /Architectural design replace/], ["Supplier price books and worksheet", /Supplier price books and worksheet replace/],
      ["Sheet organisation", /Sheet organisation: [^ ]+ replace/], ["Active editing project", /Active editing project replace/]])
      assert.match(review, pattern, `the review lists "${label}" as replace (review: ${review.slice(0, 3000)})`);
    found.recordsTheReviewReplaces = ["Architectural design", "Supplier price books and worksheet", "Sheet organisation", "Active editing project"];
    await shot(b.page, vp.name, "01a-review-design-replace.png", "the restore impact review: Architectural design replace", { text: "Architectural design" });
    await shot(b.page, vp.name, "01b-review-price-books-replace.png", "the restore impact review: Supplier price books and worksheet replace", { text: "Supplier price books and worksheet" });
    await shot(b.page, vp.name, "01c-review-sheet-organisation-replace.png", "the restore impact review: Sheet organisation replace", { text: "Sheet organisation:" });
    await shot(b.page, vp.name, "01d-review-project-replace.png", "the restore impact review: Active editing project replace", { text: "Active editing project" });
    // The state just before the restore, captured again at the last moment (the review changes no record).
    const lastLocal = await lsDump(b.page);
    assert.deepEqual(diffLocal(beforeLocal, lastLocal), { missing: [], added: [], changed: [] }, "nothing changed between the saved state and the moment the restore is pressed");
    await b.page.evaluate((n) => { window.sessionStorage.setItem("b11.stop", JSON.stringify({ after: n })); window.sessionStorage.removeItem("b11.write-log"); }, discover ? 100000 : stopAfter);
    void restore.click().catch(() => "page reloaded or stopped");

    if (discover) {
      await b.page.waitForSelector("text=Restored project and original files verified", { timeout: 90000 }).catch(() => {});
      await b.page.waitForTimeout(3000);
      found.writeLog = await b.page.evaluate(() => JSON.parse(window.sessionStorage.getItem("b11.write-log") ?? "[]"));
      found.writeLogFamilies = found.writeLog.map((w) => ({ n: w.n, op: w.op, family: family(w.key, projectId), changed: w.changed }));
      found.screen = clean(await b.page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 400);
      const afterLocal = await lsDump(b.page);
      found.localDiffAfterCompletedRestore = Object.fromEntries(Object.entries(diffLocal(beforeLocal, afterLocal)).map(([k, v]) => [k, v.map((key) => family(key, projectId))]));
      found.idbDiffAfterCompletedRestore = diffIdb(beforeIdb, await idbDump(b.page));
      console.log(JSON.stringify(found, null, 1));
      await b.close(); live.delete(b); removeProfile(dir);
      evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.map(clean) });
      continue;
    }

    assert.ok(await waitPaused(hook, 60000), "the page stopped inside the restore, right after a restored record was written");
    const stopped = await hook.inspect("window.__b11Stopped");
    found.restoreWritesUntilTheStop = stopped.log.map((w) => ({ n: w.n, op: w.op, family: family(w.key, projectId), changed: w.changed }));
    found.stoppedAfterChangedRecordWrite = { count: stopped.changedCount, family: family(stopped.key, projectId) };
    const changedKeys = stopped.log.filter((w) => w.changed).map((w) => w.key);
    assert.equal(changedKeys.length, stopAfter, "the stop came after exactly the requested number of changed record writes");
    step(`stopped inside the restore after record write ${stopped.changedCount} of the restore: ${found.stoppedAfterChangedRecordWrite.family}`);
    // What the page holds at the stop, read from the stopped page's own call frame.
    const raws = {};
    for (const key of [...new Set([architectKey, priceKey, sheetKey, JOB_KEY, REGISTRY_KEY, ...changedKeys])]) raws[key] = await hook.inspect(`localStorage.getItem(${JSON.stringify(key)})`);
    found.inPageAtTheStop = Object.fromEntries(Object.entries(raws).map(([key, raw]) => [family(key, projectId), { sha256: raw === null ? null : sha(raw), sameAsBeforeRestore: raw === beforeLocal[key]?.raw, sameAsBackedUp: raw === stateA[key]?.raw }]));
    // The records the restore had written by the stop are no longer the ones from before; the project record has not been written yet.
    for (const key of changedKeys) assert.notEqual(raws[key], beforeLocal[key]?.raw ?? null, "a record written before the stop differs from the one before the restore");
    assert.equal(raws[JOB_KEY], beforeLocal[JOB_KEY].raw, "the project record has not been written yet at the stop");
    // The browser writes localStorage to disk on its own timer (Z-10 measured 0.3 to 51 s). Its database is locked while it runs (reads fail
    // with EBUSY), so the run watches the database files change after the stop, then reads the dead profile after the kill (below): that
    // read decides, and the run fails if the restored records are not on disk then.
    const files = () => ["LocalStorage", "LocalStorage-wal"].map((f) => { try { const st = statSync(join(dir, "Default", f)); return f + ":" + st.size + ":" + st.mtimeMs; } catch { return f + ":none"; } }).join("|");
    const atStop = files(), flushStart = Date.now();
    while (files() === atStop && Date.now() - flushStart < 120000) await new Promise((r) => setTimeout(r, 200));
    await new Promise((r) => setTimeout(r, 1000));
    found.flushMs = Date.now() - flushStart;
    const pid = b.pid;
    await b.kill(); live.delete(b);
    assert.notEqual(b.child.exitCode, null, "the browser process is gone");
    found.killed = `process ${pid} tree killed with taskkill /F while the page was stopped inside the restore`;
    // Read again with the browser gone: exactly what the next start will find.
    const dead = diskLocalStorageAll(dir);
    const deadHash = Object.fromEntries(Object.entries(dead).map(([k, v]) => [k, { sha256: sha(v), length: v.length }]));
    const onDisk = diffLocal(beforeLocal, deadHash);
    const nameOf = (keys) => keys.map((k) => family(k, projectId));
    found.diskAfterKill = { keysOnDisk: Object.keys(dead).length, keysBeforeRestore: Object.keys(beforeLocal).length,
      differFromBeforeRestore: nameOf(onDisk.changed), notInBeforeRestore: nameOf(onDisk.added), missingFromDisk: nameOf(onDisk.missing),
      projectRecordStillBeforeRestore: dead[JOB_KEY] === beforeLocal[JOB_KEY].raw, projectRegistryOnDisk: dead[REGISTRY_KEY] !== undefined };
    // The half-restored state on disk is exactly: every key as it was before the restore, except the records the restore had written by the stop.
    for (const key of changedKeys) assert.equal(dead[key], raws[key], "after the kill the profile on disk holds the restored record: " + family(key, projectId));
    assert.equal(dead[JOB_KEY], beforeLocal[JOB_KEY].raw, "after the kill the profile on disk still holds the project record from before the restore");
    assert.deepEqual([...onDisk.changed, ...onDisk.added].sort(), [...changedKeys].sort(), "the dead profile differs from the pre-restore profile in exactly the records the restore wrote before the stop");
    assert.deepEqual(onDisk.missing, [], "no key is missing from the dead profile");
    found.halfRestoredOnDisk = { restoredRecords: nameOf(changedKeys), stillOldAtTheKill: ["Active editing project (xray:fencing-job:v2)", "the rest of the restore's records"] };
    step("killed; the dead profile holds " + changedKeys.length + " restored records and the old project record: " + nameOf(changedKeys).join(", "));

    // ---- 4. a new browser process on the same profile folder
    b = await launch({ userDataDir: dir, viewport: vp });
    watchErrors(b.page, errors);
    await b.page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
    let screenText = "";
    for (let i = 0; i < 120; i++) {
      screenText = clean(await b.page.evaluate(() => document.body.innerText).catch(() => "")).replace(/\s+/g, " ");
      if (/Previous saved workspace recovered|earlier restore was interrupted|Restoring saved project records/i.test(screenText) || await b.page.locator('[data-hydration-status="ready"]').count()) break;
      await b.page.waitForTimeout(500);
    }
    await b.page.waitForTimeout(1500);
    screenText = clean(await b.page.evaluate(() => document.body.innerText).catch(() => "")).replace(/\s+/g, " ");
    found.screenAfterRestart = screenText.slice(0, 600);
    await shot(b.page, vp.name, "02-after-restart-restore-rolled-back.png", "after the restart, before the workspace opens: the start screen's recovery notice", null);
    // Read BEFORE the workspace opens: nothing but start-up recovery has run.
    const afterLocal = await lsDump(b.page), afterIdb = await idbDump(b.page);
    const local = diffLocal(beforeLocal, afterLocal);
    found.localStorageAfterRestart = { keys: Object.keys(afterLocal).length, keysBefore: Object.keys(beforeLocal).length, missing: local.missing.map((k) => family(k, projectId)), added: local.added.map((k) => family(k, projectId)), changed: local.changed.map((k) => family(k, projectId)) };
    check(`every localStorage key (${Object.keys(beforeLocal).length}) is byte-identical to before the restore (SHA-256 per key; none missing, none added, none changed)`,
      local.missing.length === 0 && local.added.length === 0 && local.changed.length === 0 && Object.keys(beforeLocal).length > 10, found.localStorageAfterRestart);
    for (const [label, key] of [["design", architectKey], ["price books", priceKey], ["sheet organisation", sheetKey], ["project", JOB_KEY]])
      check(`the ${label} record is byte for byte the one from before the restore`, afterLocal[key]?.sha256 === beforeLocal[key].sha256, { before: beforeLocal[key].sha256, after: afterLocal[key]?.sha256 ?? null });
    const idb = diffIdb(beforeIdb, afterIdb);
    // By design the restore saves a recovery copy of the workspace into the backup library BEFORE it writes anything, and the journal records the outcome:
    // those are the only two stores that may differ, named here and nothing else.
    const recoveryAdded = idb.added.filter((k) => k.startsWith("xray-workspace-backups-v1/"));
    const recoveryIds = new Set(recoveryAdded.map((k) => k.split("/").slice(2).join("/")));
    const idbOutsideJournal = { missing: idb.missing.filter((k) => !k.startsWith("xray-workspace-restore-v1/")), changed: idb.changed.filter((k) => !k.startsWith("xray-workspace-restore-v1/")), added: idb.added.filter((k) => !k.startsWith("xray-workspace-restore-v1/") && !k.startsWith("xray-workspace-backups-v1/")) };
    found.indexedDbAfterRestart = { countsBefore: idbCounts(beforeIdb), countsAfter: idbCounts(afterIdb), addedToTheBackupLibrary: recoveryAdded.map((k) => k.split("/").slice(0, 2).join("/")), journalRecordsAdded: idb.added.filter((k) => k.startsWith("xray-workspace-restore-v1/")).length, journalRecordsChanged: idb.changed.filter((k) => k.startsWith("xray-workspace-restore-v1/")).length, otherDifferences: idbOutsideJournal };
    check("every IndexedDB record outside the restore journal is byte-identical to before the restore, apart from the one recovery copy (package and summary) the restore saves to the backup library before it writes anything",
      idbOutsideJournal.missing.length === 0 && idbOutsideJournal.changed.length === 0 && idbOutsideJournal.added.length === 0 && recoveryAdded.length === 2 && recoveryIds.size === 1, found.indexedDbAfterRestart);
    check("the screen says the earlier restore was interrupted", /earlier restore was interrupted/i.test(screenText), screenText.slice(0, 300));
    check("the screen says the previous workspace was recovered", /Previous saved workspace recovered/i.test(screenText), screenText.slice(0, 300));

    // ---- 5. the workspace opens at the state from before the restore (a red run, whose start screen already failed, stops after step 4)
    if (!red) {
    const proceed = b.page.getByRole("button", { name: /Open the workspace|Continue|Open workspace/i }).first();
    if (await proceed.count()) { await proceed.click().catch(() => {}); }
    await ready(b.page).catch(() => {});
    found.headerName = clean(await b.page.locator(".project-name span").first().innerText().catch(() => ""));
    check("the workspace opens at the state from before the restore (project name)", found.headerName === laterName, found.headerName);
    await shot(b.page, vp.name, "03-workspace-open-at-the-state-before-the-restore.png", "the workspace open at the project state from before the restore", null);
    const openedLocal = await lsDump(b.page);
    found.recordsAfterWorkspaceOpened = Object.fromEntries([["design", architectKey], ["priceBooks", priceKey], ["sheetOrganisation", sheetKey]].map(([label, key]) => [label, openedLocal[key]?.sha256 === beforeLocal[key].sha256]));
    await openSheets(b.page).catch(() => {});
    found.sheetNamesOnScreen = (await b.page.locator('button[aria-label^="Rename "]').evaluateAll((nodes) => nodes.map((n) => n.getAttribute("aria-label")))).map(clean);
    check("the Drawings sheet list shows the later sheet name, not the backed-up one", found.sheetNamesOnScreen.includes(`Rename ${sheetB}`) && !found.sheetNamesOnScreen.includes(`Rename ${sheetA}`), found.sheetNamesOnScreen);
    // The other two restored-over records, read through the screen as well: the price book library (both books) and the design's parameters (the later one).
    await b.page.getByRole("button", { name: "Estimate", exact: true }).first().click();
    await b.page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60000 });
    found.priceBookTabs = clean(await b.page.locator('section[aria-label="Project price books"]').getByRole("button", { name: /^Library/ }).first().innerText());
    check("the price book library shows both price books (the later one is still there)", /Library \(2\)/.test(found.priceBookTabs), found.priceBookTabs);
    await openDesign(b.page);
    const panelAfter = b.page.locator('[data-testid="parameters-panel"]');
    await panelAfter.scrollIntoViewIfNeeded();
    found.parametersSummary = clean(await panelAfter.locator("summary").innerText());
    await panelAfter.locator("summary").click(); await b.page.waitForTimeout(400);
    check("the design's Parameters panel shows the later parameter (1 parameter)", /1 parameter\b/.test(found.parametersSummary) && await b.page.getByLabel(`Parameter ${parameterB} mm`, { exact: true }).count() === 1, found.parametersSummary);
    await shot(b.page, vp.name, "04-design-parameter-after-recovery.png", "the Design inspector's Parameters panel after the recovery: the later parameter is still there", '[data-testid="parameters-panel"]');
    await openBackups(b.page);
    // DIAGNOSTIC (not part of the original harness): the count of the backup's name at 0, 50, 200 and 1000 ms after the Backups panel opened, and the time (polled every 10 ms for up to 3 s)
    // at which it first appeared. The check itself keeps its original meaning: it uses the 0 ms count.
    const t0 = Date.now(), sample = {};
    sample.at0 = await b.page.getByText(`Before the kill ${markA}`).count();
    for (const ms of [50, 200, 1000]) { const wait = ms - (Date.now() - t0); if (wait > 0) await b.page.waitForTimeout(wait); sample["at" + ms] = { count: await b.page.getByText(`Before the kill ${markA}`).count(), elapsedMs: Date.now() - t0 }; }
    let firstSeenMs = sample.at0 > 0 ? 0 : null;
    for (let i = 0; firstSeenMs === null && i < 300; i += 1) { if (await b.page.getByText(`Before the kill ${markA}`).count() > 0) firstSeenMs = Date.now() - t0; else await b.page.waitForTimeout(10); }
    found.listingLatency = { ...sample, firstSeenMs };
    found.backupStillListed = sample.at0 > 0;
    check("the backup is still in the library to try again", found.backupStillListed);
    await b.page.keyboard.press("Escape");
    }
    step("restart checked");
    await b.close(); live.delete(b); removeProfile(dir);
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] " + JSON.stringify({ ...found, reviewText: undefined }));
    const failed = checks.filter((c) => !c.ok);
    if (failed.length) throw new Error(`${failed.length} of ${checks.length} checks failed: ` + failed.map((c) => c.name).join(" | "));
  }
  finish(evidence, resultPath, null);
} catch (error) {
  if (!evidence.runs.some((r) => r.name === selectedViewports().at(-1)?.name)) evidence.partialChecks = checks;
  finish(evidence, resultPath, error);
}
finally { for (const b of live) await b.close(); for (const dir of profiles) removeProfile(dir); }
if (red) { console.log(evidence.result === "FAIL" ? `B-11 multi-record red run failed as expected: ${evidence.failure}` : "B-11 multi-record red run PASSED: the build under test is not the broken one"); process.exitCode = evidence.result === "FAIL" ? 0 : 1; }
else if (evidence.result === "FAIL") { console.error("B-11 multi-record FAIL: " + evidence.failure); process.exitCode = 1; }
else console.log(`B-11 multi-record ${discover ? "DISCOVER ok" : "PASS"}: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures, ${evidence.checks.length} checks`);
process.exit(process.exitCode ?? 0);
