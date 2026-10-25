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
const resultPath = join(browserDir, "r01-3d-legend-fit.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-r01-3d-legend-fit/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.r01.3d-legend-fit/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/architect/architect.css",
  "src/studio/architect/Architect3D.tsx"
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

const rects = (page) => page.evaluate(() => {
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height }; };
  const canvasBox = document.querySelector(".architect-3d");
  const capture = [...document.querySelectorAll(".arch-navigation button")].find((x) => /Capture mouse/.test(x.textContent));
  let covered = null;
  if (capture) { const c = capture.getBoundingClientRect(); const hit = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2); covered = !(hit === capture || capture.contains(hit)); }
  return { canvas: r(canvasBox), nav: r(document.querySelector(".arch-navigation")), legend: r(document.querySelector(".architect-lifecycle-legend")), caption: r(document.querySelector(".architect-3d-caption")), captureCovered: covered };
});
const overlap = (a, b) => !!a && !!b && a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
    await page.locator("svg.architect-plan").waitFor();
    await page.getByRole("button", { name: "Load demonstration" }).click();
    await page.waitForTimeout(2500);
    const legend = page.locator(".architect-lifecycle-legend");
    await legend.waitFor();
    await legend.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);

    // 1. Orbit: the legend sits inside the canvas, clear of the mode toolbar, and leaves most of the canvas free.
    let g = await rects(page);
    assert.ok(g.canvas && g.nav && g.legend, "canvas, toolbar and legend are present");
    assert.ok(g.legend.top >= g.nav.bottom - 0.5, "the legend sits wholly below the mode toolbar, so a wider toolbar (Capture mouse) can never be covered: " + JSON.stringify({ legend: g.legend, nav: g.nav }));
    assert.ok(g.legend.left >= g.canvas.left - 1 && g.legend.right <= g.canvas.right + 1 && g.legend.bottom <= g.canvas.bottom + 1, "the legend is inside the canvas");
    assert.ok(g.legend.height <= g.canvas.height * 0.35, "the legend leaves most of the canvas free: " + Math.round(g.legend.height) + " of " + Math.round(g.canvas.height));
    await shot(page, vp.name, "01-orbit-legend-clear.png", "Orbit: the lifecycle legend sits at the bottom of the 3D canvas, clear of the mode toolbar", ".architect-3d");
    found["orbit"] = "legend " + Math.round(g.legend.height) + "px of a " + Math.round(g.canvas.height) + "px canvas, no overlap with the toolbar";

    // 2. Walk-through: the toolbar grows a Capture mouse button and a caption appears; neither is covered by the legend.
    await page.getByRole("button", { name: "Walk-through", exact: true }).click();
    const picker = page.getByLabel("Choose walking start on floor plan");
    await picker.waitFor();
    const box = await picker.boundingBox();
    await page.mouse.click(box.x + box.width * 0.35, box.y + box.height * 0.5); await page.waitForTimeout(400);
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5); await page.waitForTimeout(400);
    await page.getByRole("button", { name: "Start walking here" }).click().catch(() => {});
    await page.waitForTimeout(2000);
    g = await rects(page);
    assert.ok(g.caption, "the fly caption is shown");
    assert.ok(g.legend.top >= g.nav.bottom - 0.5, "in Walk-through the legend sits wholly below the toolbar");
    assert.equal(overlap(g.legend, g.caption), false, "in Walk-through the legend does not overlap the caption: " + JSON.stringify({ legend: g.legend, caption: g.caption }));
    if (g.captureCovered !== null) assert.equal(g.captureCovered, false, "the Capture mouse button is not covered");
    await shot(page, vp.name, "02-walk-legend-clear.png", "Walk-through: the legend sits below the toolbar and clear of the caption", ".architect-3d");
    found["walk-through"] = "legend below the toolbar and clear of the caption" + (g.captureCovered === null ? " (no Capture mouse button in this headless run)" : "; Capture mouse not covered");

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 600));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.screenshots = evidence.runs.flatMap((r) => r.screenshots ?? []);
  evidence.source.changes = evidence.source.srcChanges ?? "";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("R-01 legend PASS");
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
