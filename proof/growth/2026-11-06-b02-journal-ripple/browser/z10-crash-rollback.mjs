// Z-10: a save that is cut short by a forced process kill. Real headless Chromium, killed with taskkill /F while the page is stopped
// at the one place a save is half done (the new project bytes and the recovery journal's in-flight entry are on disk, the journal
// commit has not happened). The same profile folder is then opened by a new browser process.
//
//   node z10-crash-rollback.mjs <base url> [--expect-red] [--tag=name]
//
// Journey A: a later save of an upgraded (schema 2) project is killed. The next start must show the last confirmed save and say so.
// Journey B: the very first save of an older (schema 1) project record, the upgrade itself, is killed. The next start must show the
//            older record byte for byte, say the upgrade did not happen, list it as not confirmed, and complete it on the next save.
import assert from "node:assert/strict";
import { join } from "node:path";
import { launchKillable, freshProfile, removeProfile, waitForDiskMarker, makeEvidence, shotWriter, finish, clean, sha, viewports, selectedViewports, viewportFilter, watchErrors } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8121/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `z10-crash-rollback${red ? "-red" + (tag ? "-" + tag : "") : ""}${vpSuffix}.json`);
const evidence = makeEvidence({ schema: "xray.z10.crash-rollback/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/persistence.ts", "src/studio/persistence/recoveryJournal.ts", "src/studio/persistence/interruptedSave.ts", "src/studio/persistence/InterruptedSaveNotice.tsx", "src/studio/WorkspaceStartup.tsx", "src/studio/persistence/migrationAudit.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const suffix = () => Math.random().toString(36).slice(2, 7).toUpperCase();

let lastStep = "start";
// A reload straight after a load can land on the app's own "open in another window (Read-Only Mode)" screen while the old document's
// lock is still being released (seen under load). A person presses Retry there; so does this harness, and it counts every time.
const ready = async (page) => {
  for (let attempt = 0; ; attempt += 1) {
    try { await page.waitForSelector('[data-hydration-status="ready"]', { timeout: attempt === 0 ? 60000 : 30000 }); break; }
    catch (error) {
      const body = clean(await page.evaluate(() => document.body.innerText).catch(() => "")).slice(0, 800);
      if (attempt < 2 && /Read-Only Mode/.test(body)) {
        (evidence.retryPressed ??= []).push({ step: lastStep, viewport: page.viewportSize() });
        await page.getByRole("button", { name: "Retry", exact: true }).click().catch(() => {});
        continue;
      }
      evidence.notReady = { step: lastStep, body };
      throw error;
    }
  }
  await page.waitForTimeout(2200);
};
const slot = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const headerName = async (page) => clean(await page.locator(".project-name span").first().innerText());
const waitSaved = (page) => page.waitForSelector('.save-chip[data-save-state="saved"]', { timeout: 30000 });
const inFlight = (journalRaw) => (journalRaw ? JSON.parse(journalRaw).entries.filter((e) => e.committedAt === null).length : 0);

/** Rename through the header: click the project name, type, press Save project name. Returns without waiting for the save. */
async function openRename(page, name) {
  await page.locator(".project-name").click();
  const input = page.getByLabel("Project name", { exact: true });
  await input.waitFor();
  await input.fill(name);
}
async function renameAndSave(page, name) {
  await openRename(page, name);
  await page.getByRole("button", { name: "Save project name" }).click();
  await page.waitForTimeout(500);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  await waitSaved(page);
}

/** Install the stop-at-commit hook before the app loads and attach a debugger so the page really stops there. */
async function armHook(browser) {
  await browser.context.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (window.__stopAtCommit && key === "xray.recovery-journal/v1" && !String(value).includes('"committedAt":null')) { window.__stopAtCommit = false; debugger; }
      return original.call(this, key, value);
    };
  });
  const cdp = await browser.context.newCDPSession(browser.page);
  await cdp.send("Debugger.enable");
  const state = { paused: false, frame: null, inspect: async (expression) => (await cdp.send("Debugger.evaluateOnCallFrame", { callFrameId: state.frame, expression, returnByValue: true })).result.value };
  cdp.on("Debugger.paused", (event) => { state.paused = true; state.frame = event.callFrames[0].callFrameId; });
  return state;
}
async function waitPaused(state, ms = 15000) { const end = Date.now() + ms; while (!state.paused && Date.now() < end) await new Promise((r) => setTimeout(r, 100)); return state.paused; }

async function crashDuringSave({ browser, dir, hook, page, newName, marker }) {
  await page.evaluate(() => { window.__stopAtCommit = true; });
  const clicking = page.getByRole("button", { name: "Save project name" }).click().catch(() => "page stopped before the click returned");
  assert.ok(await waitPaused(hook), "the page stopped inside the save, between its data write and its journal commit");
  const flushStart = Date.now();
  const onDisk = await waitForDiskMarker(dir, marker, 90000);
  (evidence.flushMs ??= []).push(Date.now() - flushStart);
  if (!onDisk) evidence.diskDiagnostics = await hook.inspect("JSON.stringify({ name: (JSON.parse(localStorage.getItem('xray:fencing-job:v2') || 'null') || {}).name, v1: !!localStorage.getItem('xray:fencing-job:v1'), journal: localStorage.getItem('xray.recovery-journal/v1'), audit: Object.keys(localStorage).filter(k => k.includes('migration')) })");
  assert.ok(onDisk, "the half-finished save reached the profile on disk before the kill");
  const pid = browser.pid;
  await browser.kill();
  assert.notEqual(browser.child.exitCode, null, "the browser process is gone");
  void clicking;
  return pid;
}

const live = new Set(), profiles = new Set();
const launch = async (opts) => { profiles.add(opts.userDataDir); const b = await launchKillable(opts); live.add(b); evidence.browserVersion ??= b.browser.version(); return b; };
try {
  for (const vp of selectedViewports()) {
    const errors = [], found = {};
    // ------------------------------------------------------------ Journey A: a later save is killed
    {
      const dir = freshProfile("z10a");
      const markA = suffix(), markB = suffix();
      const confirmedName = `Confirmed save ${markA}`, unconfirmedName = `Unconfirmed save ${markB}`;
      let b = await launch({ userDataDir: dir, viewport: vp });
      watchErrors(b.page, errors);
      const hook = await armHook(b);
      await b.page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
      await ready(b.page);
      await renameAndSave(b.page, confirmedName);
      const confirmedRaw = await slot(b.page, "xray:fencing-job:v2");
      const confirmedRevision = JSON.parse(confirmedRaw).revision;
      assert.equal(JSON.parse(confirmedRaw).name, confirmedName);
      await openRename(b.page, unconfirmedName);
      await shot(b.page, vp.name, "01-a-new-name-typed-before-the-kill.png", "the rename dialog with the new name typed, just before Save project name is pressed and the process is killed");
      await crashDuringSave({ browser: b, dir, hook, page: b.page, newName: unconfirmedName, marker: markB });
      found.killed = "process tree killed with taskkill /F while the page was stopped inside the save";

      b = await launch({ userDataDir: dir, viewport: vp });
      watchErrors(b.page, errors);
      await b.page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
      await ready(b.page);
      const nameAfter = await headerName(b.page);
      assert.equal(nameAfter, confirmedName, "the project shows its last confirmed save, not the unconfirmed rename (shows: " + nameAfter + ")");
      assert.equal(await slot(b.page, "xray:fencing-job:v2"), confirmedRaw, "the stored project record is byte for byte the last confirmed save");
      assert.equal(inFlight(await slot(b.page, "xray.recovery-journal/v1")), 0, "no save is left in flight in the journal");
      const notice = b.page.locator('[aria-label="Interrupted save recovered"]');
      await notice.waitFor({ timeout: 10000 });
      const text = clean(await notice.innerText()).replace(/\s+/g, " ");
      assert.match(text, /Your last save did not finish/);
      assert.match(text, new RegExp(`last confirmed save: "${confirmedName}", revision ${confirmedRevision}`));
      assert.match(text, /change that was being saved was not kept/);
      assert.doesNotMatch(text, new RegExp(unconfirmedName), "the notice does not claim the unconfirmed name");
      await shot(b.page, vp.name, "02-a-after-restart-last-confirmed.png", "after the restart the project is at its last confirmed save and says why");
      found.restart = `shows "${nameAfter}" revision ${confirmedRevision}; record bytes identical (${sha(confirmedRaw).slice(0, 12)}); journal clean; notice says so`;

      lastStep = "A reload with the note"; // The note survives a reload of the same tab until dismissed, then is gone.
      await b.page.reload({ waitUntil: "domcontentloaded" }); await ready(b.page);
      assert.equal(await notice.count(), 1, "the note is still there after a reload in the same tab");
      lastStep = "A dismissed, reloading"; await notice.getByRole("button", { name: "Got it" }).click();
      assert.equal(await notice.count(), 0, "dismissed");
      await b.page.reload({ waitUntil: "domcontentloaded" }); await ready(b.page);
      assert.equal(await notice.count(), 0, "stays gone after a reload");
      // Work carries on from the confirmed save.
      const afterName = `After the crash ${suffix()}`;
      await renameAndSave(b.page, afterName);
      assert.equal(JSON.parse(await slot(b.page, "xray:fencing-job:v2")).revision, confirmedRevision + 1, "the next save is the next revision after the confirmed one");
      found.carryOn = "note survives one reload, dismisses, and the next save is revision " + (confirmedRevision + 1);
      await b.close(); removeProfile(dir);
    }
    // ------------------------------------------------------------ Journey B: the upgrade save of an older record is killed
    {
      const foundB = {}; found.journeyB = foundB;
      const dir = freshProfile("z10b");
      const markC = suffix(), markD = suffix();
      const legacyName = `Legacy garden wall ${markC}`, upgradeName = `Upgrade attempt ${markD}`;
      let b = await launch({ userDataDir: dir, viewport: vp });
      watchErrors(b.page, errors);
      const hook = await armHook(b);
      await b.page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
      await ready(b.page);
      const projectId = await b.page.evaluate((name) => {
        const good = JSON.parse(localStorage.getItem("xray:fencing-job:v2"));
        localStorage.setItem("xray:fencing-job:v1", JSON.stringify({ ...good, schemaVersion: 1, name }));
        localStorage.removeItem("xray:fencing-job:v2");
        localStorage.removeItem("xray:migration-audit:v1:" + encodeURIComponent(good.id));
        return good.id;
      }, legacyName);
      const legacyRaw = await slot(b.page, "xray:fencing-job:v1");
      await b.page.reload({ waitUntil: "domcontentloaded" }); await ready(b.page);
      assert.equal(await headerName(b.page), legacyName, "the older record is read through the upgrade path");
      assert.equal(await slot(b.page, "xray:fencing-job:v2"), null, "no upgraded record exists yet");
      await openRename(b.page, upgradeName);
      await crashDuringSave({ browser: b, dir, hook, page: b.page, newName: upgradeName, marker: markD });
      foundB.killed = "process tree killed with taskkill /F inside the first save of the older record";

      b = await launch({ userDataDir: dir, viewport: vp });
      watchErrors(b.page, errors);
      await b.page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
      await ready(b.page);
      assert.equal(await headerName(b.page), legacyName, "the project is its older record again");
      assert.equal(await slot(b.page, "xray:fencing-job:v1"), legacyRaw, "the older record is byte for byte unchanged");
      assert.equal(await slot(b.page, "xray:fencing-job:v2"), null, "the half-written upgraded record was removed");
      assert.equal(inFlight(await slot(b.page, "xray.recovery-journal/v1")), 0, "no save is left in flight in the journal");
      const notice = b.page.locator('[aria-label="Interrupted save recovered"]');
      await notice.waitFor({ timeout: 10000 });
      const text = clean(await notice.innerText()).replace(/\s+/g, " ");
      assert.match(text, /older saved project record/);
      assert.match(text, /upgrade runs again at your next save/);
      await shot(b.page, vp.name, "03-b-after-restart-older-record.png", "after the restart the older record is back untouched and the notice says the upgrade did not happen");
      await notice.getByRole("button", { name: "Got it" }).click();
      // The audit history keeps the interrupted attempt, said as not confirmed.
      await b.page.getByRole("button", { name: "Project", exact: true }).click();
      await b.page.getByRole("button", { name: "Project library", exact: true }).click();
      await b.page.waitForSelector(".project-library");
      const panel = b.page.locator('[aria-label="Project record upgrades"]');
      await panel.waitFor();
      const panelText = clean(await panel.innerText()).replace(/\s+/g, " ");
      assert.match(panelText, /Upgrade started, not confirmed/);
      await panel.scrollIntoViewIfNeeded();
      await shot(b.page, vp.name, "04-b-upgrade-listed-as-not-confirmed.png", "the project library lists the interrupted upgrade as started, not confirmed", ".project-library");
      await b.page.keyboard.press("Escape"); await b.page.waitForTimeout(400);
      // The next save completes the upgrade, reusing the pending audit entry.
      const retryName = `Upgrade finished ${suffix()}`;
      await renameAndSave(b.page, retryName);
      const entries = await b.page.evaluate((id) => JSON.parse(localStorage.getItem("xray:migration-audit:v1:" + encodeURIComponent(id))).entries, projectId);
      assert.deepEqual(entries.map((e) => e.status), ["applied"], "one audit entry, now applied");
      assert.equal(entries[0].originalSha256, sha(legacyRaw), "the audit holds the SHA-256 of the exact original");
      assert.equal(await slot(b.page, "xray:fencing-job:v1"), legacyRaw, "the original is still untouched");
      foundB.restart = "older record byte-identical (" + sha(legacyRaw).slice(0, 12) + "), upgraded record removed, notice and 'not confirmed' history shown";
      foundB.retry = "next save completed the upgrade; one audit entry, applied, original sha " + entries[0].originalSha256.slice(0, 12);
      await b.close(); removeProfile(dir);
    }
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    evidence.checks.push({ viewport: vp.name, found });
    console.log("[" + vp.name + "] " + JSON.stringify(found));
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally { for (const b of live) await b.close(); for (const dir of profiles) removeProfile(dir); }
if (red) { console.log(evidence.result === "FAIL" ? `Z-10 red run failed as expected: ${evidence.failure}` : "Z-10 red run PASSED: the build under test is not the broken one"); process.exitCode = evidence.result === "FAIL" ? 0 : 1; }
else if (evidence.result === "FAIL") { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`Z-10 PASS: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures`);
