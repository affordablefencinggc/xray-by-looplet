import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "u11-preferences-keep-geometry.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-u11-preferences-keep-geometry/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.u11.preferences-keep-geometry/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/SettingsRail.tsx"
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

const W = 240, H = 120;
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '"><title>Synthetic preference source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/><line x1="20" y1="100" x2="120" y2="100" stroke="#173b38" stroke-width="2"/><line x1="20" y1="20" x2="220" y2="20" stroke="#173b38" stroke-width="2"/></svg>';
const JOB_KEY = "xray:fencing-job:v2";

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};
    const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, W, H]);
    const focusSheet = async () => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); };
    const tap = async (pt) => { const p = await toScreen(pt); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(250); };
    const tapAll = async (pts) => { await focusSheet(); for (const pt of pts) await tap(pt); };
    const geometry = () => page.evaluate(async () => {
      const s = (await import("/src/studio/store.ts")).useStudio.getState(), j = s.job;
      return { runs: j.runs.map((r) => ({ sheet: r.sheet, lengthM: r.lengthM, points: r.points?.length ?? null })), locked: j.calibrations.filter((c) => c.locked).map((c) => ({ sheet: c.sheet, metresPerUnit: c.metresPerUnit })), revision: j.revision };
    });
    const jobRaw = () => page.evaluate((k) => localStorage.getItem(k), JOB_KEY);

    // 1. A drawing, a calibrated scale and one measured run, made with real pointer events.
    await openSyntheticDrawing(page, "u11-preferences.svg", SVG);
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor({ timeout: 30_000 });
    await page.waitForTimeout(1500);
    await focusSheet();
    await page.getByPlaceholder("e.g. 5.4").fill("10");
    await page.getByRole("button", { name: "Pick two points", exact: true }).click();
    await tapAll([[20, 100], [120, 100]]);
    await page.getByRole("button", { name: "Lock scale", exact: true }).click();
    await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked, null, { timeout: 15_000 });
    await page.getByRole("button", { name: /^Run/ }).first().click();
    await tapAll([[20, 20], [220, 20]]);
    await page.getByRole("button", { name: "Finish trace", exact: true }).click();
    await page.waitForTimeout(800);
    const before = await geometry();
    assert.equal(before.runs.length, 1, "one run is measured");
    assert.ok(Math.abs(before.runs[0].lengthM - 20) <= 0.4, "the run measures about 20 m: " + before.runs[0].lengthM);
    assert.equal(before.locked.length, 1);
    await page.waitForFunction(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.lastSavedJobRevision === s.job.revision; }, null, { timeout: 15_000 });
    const rawBefore = await jobRaw();
    assert.ok(rawBefore && rawBefore.includes("lengthM"), "the saved project record holds the run");
    await shot(page, vp.name, "01-measured-before-preferences.png", "a calibrated drawing with one measured run of about 20 m, before any preference is changed");

    // 2. Change every preference the Settings drawer offers that could plausibly touch geometry.
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.waitForTimeout(900);
    const drawer = page.locator("aside, .settings-rail, [class*=settings]").first();
    await page.getByRole("button", { name: "Charcoal", exact: true }).click();
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Layout", exact: true }).click();
    await page.waitForTimeout(500);
    await page.getByLabel("left menu width").fill("300");
    await page.getByLabel("right menu width").fill("360");
    await page.waitForTimeout(500);
    assert.equal(await page.getByLabel("left menu width").inputValue(), "300", "the left menu width preference was changed");
    await page.getByRole("button", { name: "Measurement", exact: true }).click();
    await page.waitForTimeout(500);
    const toggled = [];
    for (const name of ["Snap to vectors", "Show source vectors", "Show manual markups"]) {
      const box = page.getByLabel(name, { exact: true });
      if (await box.count()) { await box.first().click(); toggled.push(name); await page.waitForTimeout(300); }
    }
    assert.ok(toggled.length >= 1, "at least one measurement preference was toggled: " + toggled.join(", "));
    await shot(page, vp.name, "02-preferences-changed.png", "Settings after the theme, menu widths and measurement display preferences were changed");
    await page.getByRole("button", { name: "Appearance", exact: true }).click();
    await page.getByRole("button", { name: "Cream", exact: true }).click();
    await page.waitForTimeout(500);

    // 3. The measured geometry and the saved project record are exactly as they were, now and after a reload.
    const after = await geometry();
    assert.deepEqual(after.runs, before.runs, "measured runs are unchanged by the preferences");
    assert.deepEqual(after.locked, before.locked, "the locked scale is unchanged by the preferences");
    assert.equal(after.revision, before.revision, "no preference bumped the project revision");
    assert.equal(await jobRaw(), rawBefore, "the saved project record is byte-identical");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const reloaded = await geometry();
    assert.deepEqual(reloaded.runs, before.runs, "measured runs are unchanged after a reload");
    assert.deepEqual(reloaded.locked, before.locked, "the locked scale is unchanged after a reload");
    assert.equal(await jobRaw(), rawBefore, "the saved project record is byte-identical after a reload");
    found["preferences"] = "theme, menu widths and " + toggled.length + " measurement toggles changed: run " + before.runs[0].lengthM + " m, scale and the saved record unchanged, also after reload";
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await page.waitForTimeout(1500);
    await shot(page, vp.name, "03-after-reload.png", "after changing preferences and reloading, the measured drawing is the same");

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((m) => vp.name + ": " + clean(m)));
    console.log("[" + vp.name + "] " + Object.keys(found).length + " checks");
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("U-11 PASS");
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
