// Visualise > 3D viewer, follow-up from the Chrome re-walk 14: the pane did not scroll (only the model panel, by about 50 px), so on desktop about
// 180 px of the taller canvas always sat under the fixed footer bars and the model was cut off. The whole viewer now scrolls: scrolling it to the
// end brings the whole canvas above the footer.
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
const outName = (red ? "scroll-reach-red" : "scroll-reach") + ".json";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const pdf = readFileSync(join(repoRoot, "proof", "growth", "2026-10-25-plan-trace-always-ask", "fixture", "Synthetic-Printed-Scale-Plan.pdf"));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.visualise.scroll-reach/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src/studio/liveWireframe.css", "src/studio/LiveWireframeViewer.tsx"]) ?? "" }, runs: [], screenshots: [] };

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
    // Scroll the viewer (whatever scrolls) to its end, then see whether the whole canvas is above the footer edge (the central area's bottom).
    const m = await page.evaluate(() => {
      const canvas = () => document.querySelector("section.live-wireframe canvas").getBoundingClientRect();
      const sc = document.querySelector(".workspace-central-content").getBoundingClientRect();
      const before = canvas();
      const scrollers = []; for (let el = document.querySelector("section.live-wireframe canvas"); el; el = el.parentElement) { if (el.scrollHeight > el.clientHeight + 1 && ["auto", "scroll"].includes(getComputedStyle(el).overflowY)) scrollers.push(el); }
      for (const el of scrollers) el.scrollTop = el.scrollHeight;
      const after = canvas();
      return { canvasH: Math.round(after.height), canvasTopBefore: Math.round(before.top), canvasBottomBefore: Math.round(before.bottom), canvasBottomAfterScroll: Math.round(after.bottom), canvasTopAfterScroll: Math.round(after.top), footerEdge: Math.round(sc.bottom), scrollers: scrollers.length };
    });
    const reachable = m.canvasBottomAfterScroll <= m.footerEdge + 1;
    run.checks.push({ id: "whole-canvas-reachable-above-the-footer", pass: reachable, ...m });
    const bytes = await page.screenshot({ path: join(dir, "01-canvas-scrolled-into-reach.png") });
    evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/01-canvas-scrolled-into-reach.png`, label: "Visualise 3D viewer scrolled to its end: the whole canvas sits above the footer bars", bytes: bytes.length, sha256: sha(bytes) });
    assert.ok(reachable, "scrolling the viewer to its end brings the whole canvas above the footer edge: " + JSON.stringify(m));
    assert.deepEqual(errors, [], "no page errors");
    await context.close();
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log(`Visualise scroll reach ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
