import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import os from "node:os";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const SCALE = Number(process.env.U04_BUDGET_SCALE ?? 1);
const RED = SCALE < 1;
const resultPath = join(browserDir, RED ? "u04-heavy-plan-budget-expected-red.json" : "u04-heavy-plan-budget.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-u04-heavy-plan-budget/fixtures/";
const fixtures = { heavyPdf: "proof/growth/2026-10-22-u04-heavy-plan-budget/fixtures/synthetic-heavy-13-page.pdf" };
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.u04.heavy-plan-budget/v1", baseUrl, mode: RED ? "expected-red-tight-budget" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/DocumentPreview.tsx"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind, selector) {
  if (selector) await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "start" }), selector);
  await page.waitForTimeout(250);
  const relative = (RED ? "runs-red/" : "runs/") + run + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width);
  assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}

// The recorded budget. These numbers are this proof's own thresholds for a 13-page, ~1 MB vector drawing set on the machine below, in
// headless Chromium; they are not a promise about other hardware. They are generous on purpose: the point is that a threshold exists and is checked.
const BASE = {
  fixture: "synthetic 13-page vector drawing set, 3,200 line segments and two rectangles per page, about 1 MB",
  openToRegisteredMs: 3000,
  firstPageReadyMs: 3000,
  nextPageReadyMaxMs: 2500,
  nextPageReadyMedianMs: 1500,
  zoomStepMaxMs: 500,
  longTaskMaxMs: 200,
  calibrateAndMeasureActionMaxMs: 1500,
};
const BUDGET = Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, typeof v === "number" ? Math.round(v * SCALE) : v]));
evidence.budget = BUDGET;
evidence.machine = { cpu: os.cpus()[0]?.model, cores: os.cpus().length, memoryGiB: Math.round(os.totalmem() / 2 ** 30), node: process.version };
const PAGE = { w: 2384, h: 1684 };
const median = (list) => [...list].sort((x, y) => x - y)[Math.floor(list.length / 2)];

try {
  evidence.measurements = [];
  browser = await chromium.launch({ headless: true });
  evidence.machine.chromium = browser.version();
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.addInitScript(() => { window.__longTasks = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__longTasks.push(e.duration); }).observe({ type: "longtask", buffered: true }); } catch { /* not supported */ } });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const m = { viewport: vp.name };
    const ready = () => page.waitForFunction(() => { const i = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); return Boolean(i && i.complete && i.naturalWidth > 0); }, null, { timeout: 60_000 });
    const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, PAGE.w, PAGE.h]);
    const focusSheet = async () => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); };
    const tap = async (pt) => { const p = await toScreen(pt); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(200); };

    // 1. Open the 13-page set.
    const started = Date.now();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click({ force: true })]);
    await chooser.setFiles(join(repoRoot, fixtures.heavyPdf));
    await page.waitForFunction(() => document.body.innerText.includes("synthetic-heavy-13-page.pdf"), null, { timeout: 120_000 });
    m.openToRegisteredMs = Date.now() - started;
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    const t1 = Date.now();
    await ready();
    await page.waitForFunction(() => /page\s+1\s*\/\s*13/i.test(document.querySelector(".measure-document-preview")?.innerText ?? ""), null, { timeout: 30_000 });
    m.firstPageReadyMs = Date.now() - t1;
    const pages = await page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return s.job.documents.find((d) => d.id === s.job.activeDocumentId)?.pageCount; });
    assert.equal(pages, 13, "the set has 13 pages");
    await shot(page, vp.name, "01-page-1-of-13.png", "page 1 of the 13-page heavy set open in Takeoff > Measure");

    // 2. Move through every page.
    m.nextPageReadyMs = [];
    for (let i = 1; i < 13; i++) {
      await focusSheet();
      const t = Date.now();
      await page.getByTitle("Next Page", { exact: true }).first().click();
      await page.waitForFunction(async (n) => (await import("/src/studio/store.ts")).useStudio.getState().sheet === n, i, { timeout: 60_000 });
      await ready();
      m.nextPageReadyMs.push(Date.now() - t);
    }
    await shot(page, vp.name, "02-page-13-of-13.png", "page 13 of 13 reached by Next Page");

    // 3. Zoom in and out on page 13; record each step and any long task.
    await page.evaluate(() => { window.__longTasks.length = 0; });
    m.zoomStepMs = [];
    const label = () => page.locator(".measure-document-preview").first().evaluate((e) => (e.innerText.match(/(\d+)%/) ?? [])[1] ?? "");
    for (const title of ["Zoom In", "Zoom In", "Zoom In", "Zoom Out", "Zoom Out", "Zoom Out"]) {
      await focusSheet();
      const before = await label();
      const t = Date.now();
      await page.getByTitle(title, { exact: true }).first().click();
      await page.waitForFunction(async (b) => { const e = document.querySelector(".measure-document-preview"); return ((e?.innerText.match(/(\d+)%/) ?? [])[1] ?? "") !== b; }, before, { timeout: 10_000 });
      m.zoomStepMs.push(Date.now() - t);
    }
    m.longTasksMs = await page.evaluate(() => [...window.__longTasks]);

    // 4. Calibrate from the printed bar (100 to 1100 points at y 1650 in PDF space) and trace a run, on page 13.
    await page.getByTitle("Reset View", { exact: true }).first().click();
    await page.waitForTimeout(800);
    await focusSheet();
    m.calibrateActionsMs = [];
    const timed = async (fn) => { const t = Date.now(); await fn(); m.calibrateActionsMs.push(Date.now() - t); };
    await page.getByPlaceholder("e.g. 5.4").fill("10");
    await timed(() => page.getByRole("button", { name: "Pick two points", exact: true }).click());
    await focusSheet();
    await timed(async () => { await tap([100, PAGE.h - 1650]); await tap([1100, PAGE.h - 1650]); });
    await timed(async () => { await page.getByRole("button", { name: "Lock scale", exact: true }).click(); await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked, null, { timeout: 15_000 }); });
    await page.getByRole("button", { name: /^Run/ }).first().click();
    await focusSheet();
    await timed(async () => { await tap([200, 400]); await tap([1200, 400]); await page.getByRole("button", { name: "Finish trace", exact: true }).click(); await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.length === 1, null, { timeout: 15_000 }); });
    const run = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.map((r) => r.lengthM));
    m.runLengthM = run[0];
    assert.ok(Math.abs(run[0] - 10) <= 0.5, "a 1000-point run is about 10 m on this scale: " + run[0]);
    await shot(page, vp.name, "03-calibrated-and-measured-on-page-13.png", "page 13: scale locked from the printed bar and a run measured of about 10 m");

    // 5. The budget.
    const checks = [
      ["open to registered", m.openToRegisteredMs, BUDGET.openToRegisteredMs],
      ["first page ready", m.firstPageReadyMs, BUDGET.firstPageReadyMs],
      ["slowest next page", Math.max(...m.nextPageReadyMs), BUDGET.nextPageReadyMaxMs],
      ["median next page", median(m.nextPageReadyMs), BUDGET.nextPageReadyMedianMs],
      ["slowest zoom step", Math.max(...m.zoomStepMs), BUDGET.zoomStepMaxMs],
      ["longest long task", Math.max(0, ...m.longTasksMs), BUDGET.longTaskMaxMs],
      ["slowest calibrate or measure action", Math.max(...m.calibrateActionsMs), BUDGET.calibrateAndMeasureActionMaxMs],
    ];
    m.budgetChecks = checks.map(([name, measured, limit]) => ({ name, measuredMs: Math.round(measured), budgetMs: limit, pass: measured <= limit }));
    if (!RED) for (const c of m.budgetChecks) assert.ok(c.pass, c.name + " " + c.measuredMs + " ms is over the budget " + c.budgetMs + " ms");
    evidence.measurements.push(m);
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + m.budgetChecks.map((c) => c.name + " " + c.measuredMs + "/" + c.budgetMs).join("; "));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  const bothViewportsExceeded = evidence.measurements.length === 2 && evidence.measurements.every((m) => m.budgetChecks.some((c) => !c.pass));
  if (RED) assert.ok(bothViewportsExceeded, "the 5-percent budget should fail in both viewports");
  evidence.expectation = RED ? "expected-red" : "green";
  evidence.result = RED ? "EXPECTED-RED" : "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log(RED ? "U-04 expected-red PASS: tight budget failed in both viewports" : "U-04 PASS");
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
