// Visualise > 3D viewer: the model was cut off. The canvas was a fixed 320 px tall and started around y=550 in an 800 px window, under a
// four-line description that is now inside "How this model was generated". The canvas now follows the window height (at least 320 px).
// Desktop 1280x800 and tablet 834x1112, a synthetic plan with a printed scale, real clicks. Run against a build WITHOUT the change (--expect-red).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.find(a => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const outName = (red ? "canvas-room-red" : "canvas-room") + ".json";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const pdf = readFileSync(join(repoRoot, "proof", "growth", "2026-10-25-plan-trace-always-ask", "fixture", "Synthetic-Printed-Scale-Plan.pdf"));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.visualise.canvas-room/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src/studio/SourceModelViewer.tsx", "src/studio/LiveWireframeViewer.tsx"]) ?? "" }, runs: [], screenshots: [] };
const INTRO = /Python scans calibrated sheets, traces wall bands and openings/;

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of viewports) {
    const dir = join(packageDir, red ? "runs-red" : "runs", vp.name); mkdirSync(dir, { recursive: true });
    const run = { name: vp.name, checks: [] }; evidence.runs.push(run);
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(); page.setDefaultTimeout(60_000);
    const errors = []; page.on("pageerror", e => errors.push(e.message));
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await page.waitForTimeout(2000);
    const [c] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await c.setFiles({ name: "Synthetic-Printed-Scale-Plan.pdf", mimeType: "application/pdf", buffer: pdf });
    await page.waitForTimeout(3500);
    await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
    await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
    await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120_000 });
    await page.waitForSelector("section.live-wireframe canvas", { timeout: 60_000 });
    await page.waitForTimeout(1500);
    const m = await page.evaluate(() => {
      const c = document.querySelector("section.live-wireframe canvas").getBoundingClientRect();
      const intro = [...document.querySelectorAll("section.live-wireframe p")].find(p => /Python scans calibrated sheets/.test(p.textContent));
      const introVisible = !!intro && intro.getBoundingClientRect().height > 0 && !intro.closest("details:not([open])");
      const sc = document.querySelector(".workspace-central-content").getBoundingClientRect();
      return { canvasTop: Math.round(c.top), canvasH: Math.round(c.height), canvasW: Math.round(c.width), introVisible, windowH: innerHeight, scrollerBottom: Math.round(sc.bottom) };
    });
    const target = Math.round(vp.height * 0.6);
    const roomy = m.canvasH >= Math.min(target, 768) - 8;
    run.checks.push({ id: "canvas-follows-the-window", pass: roomy, ...m, target });
    run.checks.push({ id: "description-not-above-the-canvas", pass: !m.introVisible, introVisible: m.introVisible });
    const bytes = await page.screenshot({ path: join(dir, "01-visualise-canvas.png") });
    evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/01-visualise-canvas.png`, label: "Visualise 3D viewer: the canvas is taller and the description no longer sits above it", bytes: bytes.length, sha256: sha(bytes) });
    // the description is still one click away
    await page.locator("details.live-wireframe-notice summary").first().click().catch(() => {});
    await page.waitForTimeout(300);
    const intoDetails = await page.evaluate(() => { const d = document.querySelector("details.live-wireframe-notice"); return !!d && /Python scans calibrated sheets/.test(d.textContent) && d.open; });
    run.checks.push({ id: "description-kept-in-details", pass: intoDetails });
    assert.ok(roomy, "the canvas follows the window height: " + JSON.stringify({ ...m, target }));
    assert.ok(!m.introVisible, "the four-line description is not above the canvas");
    assert.ok(intoDetails, "the description is kept under How this model was generated");
    assert.deepEqual(errors, [], "no page errors");
    await context.close();
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log(`Visualise canvas room ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
