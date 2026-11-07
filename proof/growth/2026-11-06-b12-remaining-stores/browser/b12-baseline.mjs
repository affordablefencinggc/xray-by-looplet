import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { createHash as hash } from "node:crypto";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "b12-concurrent-edit-protection.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-b12-concurrent-edit-protection/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.b12.concurrent-edit-protection/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/persistence/workspaceSessionManager.ts",
  "src/studio/persistence.ts",
  "src/studio/persistence/workspaceLock.ts"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind, selector) {
  if (selector) await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "start" }), selector);
  await page.waitForTimeout(250);
  const relative = "runs/" + run + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width);
  assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}

// B-12 acceptance: "Stale writer cannot silently overwrite a newer revision." Two layers, both exercised with two windows on one browser profile (they share storage):
//  1. The workspace session lease: a second window opens read-only; Take Over Session moves editing to it and the first window becomes read-only; the old window cannot change what is stored.
//  2. Compare-and-swap on the saved bytes, for a writer that has no lease: a newer revision appears in storage, the window's next edit is refused, the newer bytes survive, and the unsaved
//     revision can be downloaded or the latest reloaded.
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic concurrency source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const JOB_KEY = "xray:fencing-job:v2";
const boot = async (page) => { await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 }); };
const ready = (page) => page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
const addItem = async (page, name) => {
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.waitForTimeout(900);
  await page.getByPlaceholder("e.g. Boundary fence").fill(name);
  await page.getByRole("button", { name: "Add item" }).click();
  await page.waitForTimeout(1500);
};

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
    const A = await context.newPage(), B = await context.newPage(), errors = [];
    for (const page of [A, B]) {
      page.setDefaultTimeout(60_000);
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    }
    const found = {};
    const slot = (page) => page.evaluate((k) => localStorage.getItem(k), JOB_KEY);

    // 1. Window A edits; window B opens read-only.
    await boot(A); await ready(A); await A.waitForTimeout(2500);
    await openSyntheticDrawing(A, "b12-concurrency.svg", SVG);
    await addItem(A, "Item from window A");
    assert.ok((await slot(A)).includes("Item from window A"), "window A's edit is stored");
    await boot(B);
    await B.getByText("Project is currently open in another window (Read-Only Mode)").waitFor({ timeout: 30_000 });
    const readOnly = await B.evaluate(() => document.body.innerText);
    assert.match(readOnly, /Editing tools stay closed in this window/);
    assert.equal(await B.getByRole("button", { name: "Takeoff", exact: true }).count(), 0, "the second window offers no editing tools");
    await B.getByRole("button", { name: "Take Over Session" }).waitFor();
    await shot(B, vp.name, "01-second-window-read-only.png", "the second window says the project is open in another window and offers no editing tools");
    found["second window"] = "read-only with a plain message, no editing tools, Take Over Session offered";

    // 2. Take over: B edits, A is read-only and cannot change what is stored.
    await B.getByRole("button", { name: "Take Over Session" }).click();
    await ready(B);
    await B.waitForTimeout(2500);
    await addItem(B, "Item from window B");
    const afterB = await slot(B);
    assert.ok(afterB.includes("Item from window A") && afterB.includes("Item from window B"), "window B edits the latest record, with A's item and its own");
    await A.getByText("Project is currently open in another window (Read-Only Mode)").waitFor({ timeout: 30_000 });
    await shot(A, vp.name, "02-first-window-now-read-only.png", "after the takeover the first window is read-only");
    const attempt = await A.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); const before = s.job.name; s.updateJobName("Edit attempted by the old window"); return before; });
    await A.waitForTimeout(2500);
    assert.equal(await slot(A), afterB, "the old window cannot change the stored record");
    assert.ok(!(await slot(A)).includes("Edit attempted by the old window"));
    found["takeover"] = "B edits the latest record; A becomes read-only and a programmatic edit attempt changes nothing in storage";

    // 3. A writer with no lease puts a newer revision in storage: this window's next edit is refused.
    const rogue = await B.evaluate((k) => { const j = JSON.parse(localStorage.getItem(k)); j.revision += 5; j.name = "Newer revision from another writer"; const t = JSON.stringify(j); localStorage.setItem(k, t); return t; }, JOB_KEY);
    await addItem(B, "Item that must not overwrite");
    await B.getByText("A newer revision of this project was saved by another window").first().waitFor({ timeout: 15_000 });
    assert.equal(await slot(B), rogue, "the newer revision in storage is byte-for-byte untouched");
    const notice = await B.evaluate(() => document.body.innerText);
    assert.match(notice, /This window's change was not written so the newer revision is preserved\./);
    await B.getByRole("button", { name: "Reload latest revision" }).waitFor();
    await shot(B, vp.name, "03-newer-revision-refused.png", "a newer revision in storage: this window's edit is refused, the newer revision is preserved, reload and download are offered");
    const [download] = await Promise.all([B.waitForEvent("download", { timeout: 10_000 }), B.getByRole("button", { name: "Download unsaved revision from this window" }).click()]);
    const downloaded = readFileSync(await download.path(), "utf8");
    assert.ok(downloaded.includes("Item that must not overwrite"), "the unsaved revision downloads with this window's edit");
    found["newer revision"] = "edit refused; newer bytes byte-identical; unsaved revision downloadable";
    await B.getByRole("button", { name: "Reload latest revision" }).click();
    await ready(B);
    await B.waitForTimeout(2000);
    assert.equal(await B.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.name), "Newer revision from another writer", "reload adopts the newer revision");
    found["reload"] = "adopts the newer revision";

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 500));
    void attempt;
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("B-12 PASS");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
