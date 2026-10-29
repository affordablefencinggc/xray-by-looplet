// B-11: a backup restore cut short by a forced process kill. Real headless Chromium that this script spawns itself on a throwaway
// profile, killed with taskkill /F while the page is stopped inside the restore: the restore journal (IndexedDB) says "writing", at
// least one restored record has been written to localStorage, and the restore has not committed. The same profile folder is then
// opened by a new browser process, which must put the workspace back exactly as it was before the restore and say so.
//
//   node b11-killed-restore.mjs <base url> [--expect-red] [--tag=name] [--viewport=desktop|tablet]
//
// Everything the person does goes through the screen: rename the project (Project name dialog), save a backup (Backups > Save project
// backup), rename again, then Backups > Inspect > Review restore impact > Restore this snapshot and reload. The stop is a debugger
// statement in a localStorage write hook installed before the app loads; it fires right after the restore writes the backup's project
// record. What is on disk at the kill is read back from the profile's own localStorage database (SQLite) with node:sqlite.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { launchKillable, freshProfile, removeProfile, makeEvidence, shotWriter, finish, clean, sha, selectedViewports, viewportFilter, watchErrors } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8126/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `b11-killed-restore${red ? "-red" + (tag ? "-" + tag : "") : ""}${vpSuffix}.json`);
const evidence = makeEvidence({ schema: "xray.b11.killed-restore/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/workspaceRestore.ts", "src/studio/workspaceRestoreStorage.ts", "src/studio/WorkspaceStartup.tsx", "src/studio/ProjectBackups.tsx", "src/studio/BackupRestoreReview.tsx"] });
const shot = shotWriter({ packageDir, evidence, red });
const suffix = () => Math.random().toString(36).slice(2, 7).toUpperCase();
const JOB_KEY = "xray:fencing-job:v2";
const t0 = Date.now(); const step = (name) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${name}`);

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

/** The profile's localStorage as it is on disk (Chromium 151 keeps it in SQLite: Default/LocalStorage plus its write-ahead log). */
function diskLocalStorage(userDataDir, wantedKey) {
  const source = join(userDataDir, "Default", "LocalStorage");
  if (!existsSync(source)) return { found: false, note: "no LocalStorage database" };
  const copy = mkdtempSync(join(tmpdir(), "xray-b11-disk-"));
  let db = null;
  try {
    // Read, not copied: Windows refuses a file copy while the browser holds the database open, but allows a shared read.
    writeFileSync(join(copy, "LocalStorage"), readFileSync(source));
    if (existsSync(source + "-wal")) writeFileSync(join(copy, "LocalStorage-wal"), readFileSync(source + "-wal"));
    db = new DatabaseSync(join(copy, "LocalStorage"));
    const tables = db.prepare("select name from sqlite_master where type='table'").all().map((r) => r.name);
    const decode = (v) => v instanceof Uint8Array ? [Buffer.from(v).toString("utf16le"), Buffer.from(v).toString("latin1"), Buffer.from(v.subarray(1)).toString("latin1"), Buffer.from(v.subarray(1)).toString("utf16le")] : [String(v)];
    for (const table of tables) {
      const statement = db.prepare(`select * from "${table}"`); statement.setReadBigInts(true);
      for (const row of statement.all()) {
        const cols = Object.values(row);
        const keyIndex = cols.findIndex((c) => decode(c).some((d) => d === wantedKey || d.endsWith(wantedKey)));
        if (keyIndex === -1) continue;
        const values = cols.filter((_, i) => i !== keyIndex).flatMap(decode).filter((d) => d.startsWith("{") || d.includes('"name"'));
        return { found: true, table, value: values.find((d) => { try { JSON.parse(d); return true; } catch { return false; } }) ?? values[0] ?? null };
      }
    }
    return { found: false, tables };
  } finally {
    try { db?.close(); } catch { /* already closed */ }
    try { rmSync(copy, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* a temporary copy left behind */ }
  }
}

async function armHook(browser) {
  // Right AFTER a localStorage write whose value carries the marker the run put in sessionStorage, stop the page.
  await browser.context.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      const result = original.call(this, key, value);
      try {
        if (this === window.localStorage) {
          const marker = window.sessionStorage.getItem("b11.stop-after-write-containing");
          if (marker && key === "xray:fencing-job:v2" && String(value).includes(marker)) { window.sessionStorage.removeItem("b11.stop-after-write-containing"); window.__b11StoppedAfter = key; debugger; }
        }
      } catch { /* storage blocked */ }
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
    const dir = freshProfile("b11");
    const markA = suffix(), markB = suffix();
    const backedUpName = `Backed up state ${markA}`, laterName = `Later state ${markB}`;
    step(vp.name + " start");
    let b = await launch({ userDataDir: dir, viewport: vp });
    watchErrors(b.page, errors);
    const hook = await armHook(b);
    await b.page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
    await ready(b.page);

    // ---- 1. a backup of the project named "Backed up state", then later work ("Later state")
    await renameAndSave(b.page, backedUpName);
    const backedUpRaw = await slot(b.page, JOB_KEY);
    await openBackups(b.page);
    await b.page.getByLabel("Backup name", { exact: true }).fill(`Before the kill ${markA}`);
    await b.page.getByRole("button", { name: "Save project backup" }).click();
    await b.page.getByText("saved and verified on this device").waitFor({ timeout: 60000 });
    await b.page.keyboard.press("Escape"); await b.page.waitForTimeout(500);
    await renameAndSave(b.page, laterName);
    const beforeRestore = await slot(b.page, JOB_KEY);
    assert.equal(JSON.parse(beforeRestore).name, laterName);
    found.beforeRestore = { name: laterName, revision: JSON.parse(beforeRestore).revision, sha256: sha(beforeRestore) };
    step("backup saved, later state saved");

    // ---- 2. start the restore through the screen; the page stops right after the restored project record is written
    await openBackups(b.page);
    await b.page.getByRole("button", { name: "Inspect" }).first().click();
    await b.page.getByRole("button", { name: "Review restore impact" }).click();
    const restore = b.page.getByRole("button", { name: "Restore this snapshot and reload" });
    await restore.waitFor({ timeout: 60000 });
    assert.equal(await restore.isEnabled(), true, "the restore is allowed after the review");
    await shot(b.page, vp.name, "01-restore-reviewed-before-the-kill.png", "the restore impact review, just before Restore this snapshot and reload is pressed", '[aria-label="Restore impact review"]');
    await b.page.evaluate((m) => window.sessionStorage.setItem("b11.stop-after-write-containing", m), markA);
    void restore.click().catch(() => "page reloaded or stopped");
    assert.ok(await waitPaused(hook, 60000), "the page stopped inside the restore, right after a restored record was written");
    found.stoppedAfterWriting = await hook.inspect("window.__b11StoppedAfter");
    const rawAtStop = await hook.inspect(`localStorage.getItem(${JSON.stringify(JOB_KEY)})`);
    found.storedAtStop = { name: JSON.parse(rawAtStop).name, sameBytesAsTheBackedUpSave: rawAtStop === backedUpRaw, sha256: sha(rawAtStop) };
    step("stopped inside the restore after writing " + found.stoppedAfterWriting);
    // The browser writes localStorage to disk on its own timer (Z-10 measured 0.3 to 51 s). The database is locked while the browser
    // runs, so the run watches the database files change after the stop, then reads the profile on disk after the kill (below): that
    // read decides.
    const files = () => ["LocalStorage", "LocalStorage-wal"].map((f) => { try { const st = statSync(join(dir, "Default", f)); return f + ":" + st.size + ":" + st.mtimeMs; } catch { return f + ":none"; } }).join("|");
    const atStop = files(), flushStart = Date.now();
    while (files() === atStop && Date.now() - flushStart < 90000) await new Promise((r) => setTimeout(r, 200));
    await new Promise((r) => setTimeout(r, 1000));
    found.flushMs = Date.now() - flushStart;
    const pid = b.pid;
    await b.kill(); live.delete(b);
    assert.notEqual(b.child.exitCode, null, "the browser process is gone");
    // Read again with the browser gone: this is exactly what the next start will find.
    const deadDisk = diskLocalStorage(dir, JOB_KEY);
    found.diskAfterKill = { found: deadDisk.found, table: deadDisk.table ?? null, tables: deadDisk.tables ?? null, head: clean(String(deadDisk.value ?? "").slice(0, 60)), name: (() => { try { return JSON.parse(deadDisk.value).name; } catch { return null; } })() };
    assert.equal(found.diskAfterKill.name, backedUpName, "after the kill the profile on disk holds the half-restored project record");
    found.killed = `process ${pid} tree killed with taskkill /F while the page was stopped inside the restore`;
    step("killed");

    // ---- 3. a new browser process on the same profile
    b = await launch({ userDataDir: dir, viewport: vp });
    watchErrors(b.page, errors);
    await b.page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
    // Startup finds the interrupted restore and puts the previous workspace back before the editor opens.
    let screenText = "";
    for (let i = 0; i < 120; i++) {
      screenText = clean(await b.page.evaluate(() => document.body.innerText).catch(() => "")).replace(/\s+/g, " ");
      if (/Previous saved workspace recovered|earlier restore was interrupted/i.test(screenText) || await b.page.locator('[data-hydration-status="ready"]').count()) break;
      await b.page.waitForTimeout(500);
    }
    found.screenAfterRestart = screenText.slice(0, 600);
    await shot(b.page, vp.name, "02-after-restart-restore-rolled-back.png", "after the restart: the interrupted restore is rolled back and the screen says so");
    assert.match(screenText, /earlier restore was interrupted/i, "the screen says the earlier restore was interrupted");
    assert.match(screenText, /Previous saved workspace recovered/i, "and that the previous workspace was recovered");
    const after = await slot(b.page, JOB_KEY);
    found.afterRestart = { name: JSON.parse(after).name, sha256: sha(after) };
    assert.equal(after, beforeRestore, "the project record is byte for byte the one from before the restore");
    // Continue into the workspace the way the screen offers.
    const proceed = b.page.getByRole("button", { name: /Open the workspace|Continue|Open workspace/i }).first();
    if (await proceed.count()) { await proceed.click().catch(() => {}); }
    await ready(b.page).catch(() => {});
    found.headerName = clean(await b.page.locator(".project-name span").first().innerText().catch(() => ""));
    assert.equal(found.headerName, laterName, "the workspace opens at the state from before the restore");
    await shot(b.page, vp.name, "03-workspace-open-at-the-state-before-the-restore.png", "the workspace open at the project state from before the restore");
    // The backup is still in the library, so the restore can simply be run again.
    await openBackups(b.page);
    found.backupStillListed = await b.page.getByText(`Before the kill ${markA}`).count() > 0;
    assert.equal(found.backupStillListed, true, "the backup is still in the library to try again");
    await b.page.keyboard.press("Escape");
    step("restart checked");
    await b.close(); live.delete(b); removeProfile(dir);
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] " + JSON.stringify(found));
  }
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally { for (const b of live) await b.close(); for (const dir of profiles) removeProfile(dir); }
if (red) { console.log(evidence.result === "FAIL" ? `B-11 red run failed as expected: ${evidence.failure}` : "B-11 red run PASSED: the build under test is not the broken one"); process.exitCode = evidence.result === "FAIL" ? 0 : 1; }
else if (evidence.result === "FAIL") { console.error("B-11 FAIL: " + evidence.failure); process.exitCode = 1; }
else console.log(`B-11 PASS: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures`);
process.exit(process.exitCode ?? 0);
