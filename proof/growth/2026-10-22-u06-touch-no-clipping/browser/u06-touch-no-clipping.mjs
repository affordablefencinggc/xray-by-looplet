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
const resultPath = join(browserDir, "u06-touch-no-clipping.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-u06-touch-no-clipping/fixtures/";
const fixtures = { aud: "proof/growth/2026-10-22-e14-cost-control/fixtures/e14-aud.csv" };
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.u06.touch-no-clipping/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/workspacePanels.css",
  "src/studio/WorkspaceRails.tsx"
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
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '"><title>Synthetic touch source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/><line x1="20" y1="100" x2="120" y2="100" stroke="#173b38" stroke-width="2"/><line x1="20" y1="20" x2="220" y2="20" stroke="#173b38" stroke-width="2"/></svg>';

// Every visible control must sit inside the screen and inside any clipping container, and be at least 24 x 24 CSS px (WCAG 2.2 AA minimum target size;
// a checkbox or radio is measured by its label when it has one, because the label is what a finger lands on).
const SCAN = () => {
  const vis = (el) => !!(el.offsetParent || el.getClientRects().length) && getComputedStyle(el).visibility !== "hidden" && !el.closest("details:not([open])") && !el.closest("[aria-hidden=true]");
  const clipped = [], small = [];
  for (const el of document.querySelectorAll("button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab]")) {
    if (!vis(el) || el.disabled) continue;
    const label = (el.getAttribute("aria-label") || el.textContent || el.placeholder || el.tagName).trim().slice(0, 28);
    const r = el.getBoundingClientRect(); if (r.width === 0 || r.height === 0) continue;
    let bad = r.right > innerWidth + 1 || r.left < -1;
    for (let anc = el.parentElement; !bad && anc && anc !== document.body; anc = anc.parentElement) {
      const cs = getComputedStyle(anc);
      if (/(hidden|clip)/.test(cs.overflowX) && anc.clientWidth > 0) { const ar = anc.getBoundingClientRect(); if (r.right > ar.right + 1 || r.left < ar.left - 1) bad = true; }
    }
    if (bad) clipped.push(label + " [" + Math.round(r.left) + "," + Math.round(r.right) + "]");
    const target = (el.type === "checkbox" || el.type === "radio") && el.closest("label") ? el.closest("label").getBoundingClientRect() : r;
    if (target.width < 24 || target.height < 24) small.push(label + " " + Math.round(target.width) + "x" + Math.round(target.height));
  }
  return { clipped: [...new Set(clipped)], small: [...new Set(small)], overflow: document.documentElement.scrollWidth - innerWidth };
};
const SEQ = [["Drawings"], ["Takeoff"], ["Takeoff", "Quantities & components"], ["Design"], ["Design", "Architectural workspace"], ["Visualise"], ["Estimate"], ["Checks"], ["Settings"]];

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, hasTouch: true });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};
    const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, W, H]);
    const focusSheet = async () => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); };
    const touchTap = async (pt) => { const p = await toScreen(pt); await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(300); };
    const tap = async (name, opts = {}) => { const t = page.getByRole("button", { name, ...opts }).first(); await t.scrollIntoViewIfNeeded(); await t.tap(); await page.waitForTimeout(500); };

    // 1. Touch journey: open a drawing, calibrate and trace a run, all by tapping.
    await openSyntheticDrawing(page, "u06-touch.svg", SVG);
    await tap("Takeoff", { exact: true });
    await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor({ timeout: 30_000 });
    await page.waitForTimeout(1500);
    await focusSheet();
    await page.getByPlaceholder("e.g. 5.4").fill("10");
    await tap("Pick two points", { exact: true });
    await focusSheet();
    await touchTap([20, 100]); await touchTap([120, 100]);
    await tap("Lock scale", { exact: true });
    await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked, null, { timeout: 15_000 });
    await tap(/^Run/);
    await focusSheet();
    await touchTap([20, 20]); await touchTap([220, 20]);
    await tap("Finish trace", { exact: true });
    await page.waitForTimeout(800);
    const length = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.map((r) => r.lengthM));
    assert.equal(length.length, 1, "one run was traced by touch");
    assert.ok(Math.abs(length[0] - 20) <= 0.4, "the touch-traced run measures about 20 m: " + length[0]);
    await shot(page, vp.name, "01-measured-by-touch.png", "a drawing calibrated and a run traced by touch taps only: about 20 m");
    found["measure by touch"] = "scale locked and a " + length[0] + " m run traced with taps";

    // 2. Price sheet by touch: import, review, save.
    await tap("Estimate", { exact: true });
    const section = page.locator('section[aria-label="Project price books"]');
    await section.getByRole("button", { name: "Import price sheet" }).tap();
    await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, fixtures.aud));
    await page.waitForTimeout(700);
    await section.getByLabel("Price book name", { exact: true }).fill("Touch price book");
    await section.getByLabel("Supplier", { exact: true }).fill("Touch supplier");
    await section.getByLabel("Currency code", { exact: true }).fill("AUD");
    await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
    await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
    await section.getByLabel("Effective date", { exact: true }).fill("2026-10-22");
    await section.getByLabel("Source reference", { exact: true }).fill("Synthetic touch walk");
    const review = section.getByRole("button", { name: "Review import" });
    await review.scrollIntoViewIfNeeded(); await review.tap(); await page.waitForTimeout(600);
    const save = section.getByRole("button", { name: "Save reviewed price book" });
    await save.scrollIntoViewIfNeeded(); await save.tap(); await page.waitForTimeout(1000);
    await section.getByRole("button", { name: /^Library \(1\)/ }).waitFor({ timeout: 10_000 });
    found["price sheet by touch"] = "import, review and save with taps; Library (1)";

    // 3. Every screen: no overflow, nothing clipped, every target at least 24 px.
    const report = [];
    for (const path of SEQ) {
      for (const l of path) { await tap(l, { exact: true }); }
      const r = await page.evaluate(SCAN);
      report.push({ path: path.join(" > "), overflow: r.overflow, clipped: r.clipped, small: r.small });
      assert.ok(r.overflow <= 0, path.join(" > ") + ": no horizontal page overflow (" + r.overflow + ")");
      assert.deepEqual(r.clipped, [], path.join(" > ") + ": no control is clipped by the screen or its container");
      assert.deepEqual(r.small, [], path.join(" > ") + ": every touch target is at least 24 x 24 px");
      if (path[0] === "Settings") { await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
    }
    found["no clipping, targets >= 24px"] = report.length + " screens clean";
    evidence.scan = evidence.scan ?? [];
    evidence.scan.push({ viewport: vp.name, screens: report });
    await tap("Estimate", { exact: true });
    await shot(page, vp.name, "02-estimate-after-touch-import.png", "Estimate after the price sheet was imported by touch");

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + Object.keys(found).length + " checks");
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("U-06 PASS");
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
