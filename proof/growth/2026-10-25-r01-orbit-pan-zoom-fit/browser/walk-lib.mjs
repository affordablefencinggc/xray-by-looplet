// Shared helpers for the Topic 3 wave 1 browser walks (R-01, R-02, R-07, R-08, R-14): open each model the way a person does, measure what the 3D canvas shows,
// and write captures. Nothing here moves a camera or a model: movement is always real pointer and keyboard events on the page.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
export const sha = (b) => createHash("sha256").update(b).digest("hex");
export const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x").replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");

export const repoRootOf = (importMetaUrl) => resolve(dirname(fileURLToPath(importMetaUrl)), "..", "..", "..", "..");
export const SYNTHETIC_PDF = "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf";
export const RUFFLES_PDF = "public/models/ruffles/source.pdf";
export const SYNTHETIC_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic viewpoint source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';

export function makeEvidence({ schema, baseUrl, mode, repoRoot, sourcePaths, fixtures = {} }) {
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); } catch { return null; } };
  return { schema, baseUrl, mode, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
    fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
    source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...sourcePaths]) ?? "" },
    runs: [], exports: [], screenshots: [], browserErrors: [], checks: [], result: "RUNNING" };
}

export async function boot(browser, vp, baseUrl, errors) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  // Pointer lock confines the owner's real mouse (Chrome on Windows, even headless): it is refused in automated runs, and X-Ray falls back to its drag look.
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage(); page.setDefaultTimeout(60000);
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|status of 422/.test(m.text())) errors.push("console: " + m.text()); });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  await page.waitForTimeout(2200);
  return { context, page };
}
export async function openDrawing(page, name, mimeType, buffer, settle = 4000) {
  const [c] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
  await c.setFiles({ name, mimeType, buffer }); await page.waitForTimeout(settle);
}
/** Visualise > 3D viewer > Existing building visualisation with the synthetic printed-scale plan traced. Returns the canvas selector. */
export async function openPlanTrace(page, repoRoot) {
  await openDrawing(page, "Synthetic-Printed-Scale-Plan.pdf", "application/pdf", readFileSync(join(repoRoot, SYNTHETIC_PDF)), 3500);
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
  const mvToggle = page.locator('[data-testid="model-view-menu-toggle"]').first();
  if (await mvToggle.isVisible().catch(() => false)) await mvToggle.click().catch(() => {});
  await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
  await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
  await page.waitForSelector("section.live-wireframe canvas", { timeout: 60000 }); await page.waitForTimeout(1800);
  return "section.live-wireframe canvas";
}
/** Design > Architectural workspace with the demonstration design loaded. Returns the canvas selector. */
export async function openDesignWorkspace(page) {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(3500);
  return 'canvas[aria-label="Live architectural 3D model"]';
}
/** The demonstration design mounted in Visualise as "Authored design" (the app's own show_design_in_model tool function; there is no button for it). */
export async function openDesignInVisualise(page) {
  await openDrawing(page, "viewpoint-source.svg", "image/svg+xml", Buffer.from(SYNTHETIC_SVG), 3000);
  await openDesignWorkspace(page);
  const mounted = await page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts"); const { appTools } = await import("/src/studio/assistant/appTools.ts");
    const tool = appTools.find((t) => t.name === "show_design_in_model");
    const result = await tool.execute({ expectedJobId: useStudio.getState().job.id });
    return { isError: !!result.isError, text: result.content?.[0]?.text?.slice(0, 200) };
  });
  assert.equal(mounted.isError, false, "the design mounted in Model: " + mounted.text);
  await page.getByRole("button", { name: /^Authored design/ }).click();
  await page.locator(".building-canvas canvas").first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000);
  return ".building-canvas canvas";
}
/** The bundled Ruffles sample opened as a plan and shown as "Prepared reconstruction". */
export async function openRuffles(page, repoRoot) {
  await openDrawing(page, "source.pdf", "application/pdf", readFileSync(join(repoRoot, RUFFLES_PDF)), 5000);
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1200);
  const mvToggle = page.locator('[data-testid="model-view-menu-toggle"]').first();
  if (await mvToggle.isVisible().catch(() => false)) { await mvToggle.click(); await page.waitForTimeout(400); }
  await page.getByRole("tab", { name: "Existing building visualisation" }).click(); await page.waitForTimeout(1500);
  await page.getByRole("button", { name: /Prepared reconstruction/ }).click();
  await page.locator(".building-canvas canvas").first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3500);
  return ".building-canvas canvas";
}

/** What the canvas shows, read from its pixels: the box around everything that differs from the background (the four corners), how much of the canvas that covers, and a short image hash. */
export async function modelPixels(page, sel, { tolerance = 60 } = {}) {
  return page.evaluate(({ sel, tolerance }) => {
    const c = document.querySelector(sel); if (!c) return null;
    const w = c.width, h = c.height, o = document.createElement("canvas"); o.width = w; o.height = h;
    const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0);
    const d = x.getImageData(0, 0, w, h).data, px = (i, j) => { const k = (j * w + i) * 4; return [d[k], d[k + 1], d[k + 2]]; };
    const corners = [px(2, 2), px(w - 3, 2), px(2, h - 3), px(w - 3, h - 3)], bg = [0, 1, 2].map((ch) => Math.round(corners.reduce((a, p) => a + p[ch], 0) / 4));
    let x0 = w, y0 = h, x1 = -1, y1 = -1, count = 0, hash = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = (j * w + i) * 4, diff = Math.abs(d[k] - bg[0]) + Math.abs(d[k + 1] - bg[1]) + Math.abs(d[k + 2] - bg[2]);
      if (diff > tolerance) { count++; if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
      if ((i & 7) === 0 && (j & 7) === 0) hash = (hash * 31 + d[k] + d[k + 1] * 3 + d[k + 2] * 7) % 1000000007;
    }
    const rect = c.getBoundingClientRect();
    return { w, h, css: { w: Math.round(rect.width), h: Math.round(rect.height), top: Math.round(rect.top) }, bg, count, hash, box: count ? { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, bw: x1 - x0 + 1, bh: y1 - y0 + 1 } : null };
  }, { sel, tolerance });
}
export async function scrollCanvasIntoView(page, sel) { await page.locator(sel).first().evaluate((el) => el.scrollIntoView({ block: "center", inline: "center" })); await page.waitForTimeout(500); }
export async function canvasCentre(page, sel) { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, box: b }; }
export async function dragOn(page, sel, dx, dy, button = "left", { steps = 14 } = {}) {
  await scrollCanvasIntoView(page, sel);
  const { x, y } = await canvasCentre(page, sel);
  await page.mouse.move(x, y); await page.mouse.down({ button });
  for (let i = 1; i <= steps; i++) { await page.mouse.move(x + (dx * i) / steps, y + (dy * i) / steps); await page.waitForTimeout(12); }
  await page.mouse.up({ button }); await page.waitForTimeout(700);
}
export async function wheelOn(page, sel, deltaY, { ctrl = false, times = 1 } = {}) {
  await scrollCanvasIntoView(page, sel);
  const { x, y } = await canvasCentre(page, sel); await page.mouse.move(x, y);
  if (ctrl) await page.keyboard.down("Control");
  for (let i = 0; i < times; i++) { await page.mouse.wheel(0, deltaY); await page.waitForTimeout(40); }
  if (ctrl) await page.keyboard.up("Control");
  await page.waitForTimeout(800);
}
/** Tab from the top of the page until the canvas has focus; returns the number of Tab presses, or -1. */
export async function tabToCanvas(page, sel, max = 160) {
  await page.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0); });
  await page.locator("body").evaluate(() => { const s = document.createElement("span"); s.tabIndex = 0; s.id = "__tab-origin"; document.body.prepend(s); s.focus(); });
  for (let i = 1; i <= max; i++) { await page.keyboard.press("Tab"); if (await page.evaluate((s) => document.activeElement === document.querySelector(s), sel)) { await page.evaluate(() => document.getElementById("__tab-origin")?.remove()); return i; } }
  await page.evaluate(() => document.getElementById("__tab-origin")?.remove());
  return -1;
}
export function shotWriter({ packageDir, evidence, red, redDir = "runs-red" }) {
  return async function shot(page, run, file, kind, locator) {
    await page.waitForTimeout(250);
    const relative = (red ? redDir + "/" : "runs/") + run + "/" + file, path = join(packageDir, relative);
    mkdirSync(dirname(path), { recursive: true });
    const bytes = locator ? await locator.screenshot({ path }) : await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
    if (!locator) { assert.equal(bytes.readUInt32BE(16), vp.width); assert.equal(bytes.readUInt32BE(20), vp.height); }
    evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
  };
}
export function finish(evidence, resultPath, error) {
  // One run per viewport (what the pinned verifier counts); each carries the walks (one per model) with their named checks.
  const byViewport = new Map();
  for (const walk of evidence.runs) { const key = walk.viewport?.name ?? walk.name; if (!byViewport.has(key)) byViewport.set(key, { name: key, viewport: { width: walk.viewport?.width, height: walk.viewport?.height }, walks: [] }); byViewport.get(key).walks.push(walk); }
  evidence.walks = evidence.runs;
  if (evidence.runs.length && evidence.runs.every((w) => w.viewport)) evidence.runs = [...byViewport.values()];
  evidence.result = error ? "FAIL" : "PASS"; if (error) evidence.failure = clean(error instanceof Error ? error.message : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
}
