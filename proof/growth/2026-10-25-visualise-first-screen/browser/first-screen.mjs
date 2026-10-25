// Visualise first screen: after a plan is traced the 3D canvas must be what the first screen shows. Before, at 1280x800 the canvas started at y=562 and only about 193 px of its 480 showed;
// the plan summary line, the framing notes and the SHOW row (its own row since the kind toggles landed) sat between the header and the model.
// Target: at least 60 percent of the canvas height is visible without scrolling, at desktop 1280x800 and tablet 834x1112; the summary line still exists (under the canvas);
// on desktop the SHOW toggles share the row of the view buttons. Synthetic plan with a printed scale, real clicks. Run against a build WITHOUT the change (--expect-red).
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
const outName = (red ? "first-screen-red" : "first-screen") + ".json";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800, sameRow: true }, { name: "tablet-834x1112", width: 834, height: 1112, sameRow: false }];
const TARGET = 0.6;
const pdf = readFileSync(join(repoRoot, "proof", "growth", "2026-10-25-plan-trace-always-ask", "fixture", "Synthetic-Printed-Scale-Plan.pdf"));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.visualise.first-screen/v1", baseUrl, mode: red ? "red" : "green", target: TARGET, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src/studio/LiveWireframeViewer.tsx", "src/studio/SourceModelViewer.tsx", "src/studio/liveWireframe.css"]) ?? "" }, runs: [], screenshots: [] };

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
    await page.waitForSelector("section.live-wireframe canvas", { timeout: 60_000 }); await page.waitForTimeout(1800);

    const m = await page.evaluate(() => {
      const canvas = document.querySelector("section.live-wireframe canvas").getBoundingClientRect();
      const scroller = document.querySelector("section.live-wireframe").getBoundingClientRect();
      const edge = Math.min(scroller.bottom, innerHeight);
      const visible = Math.max(0, Math.min(canvas.bottom, edge) - Math.max(canvas.top, 0));
      const status = [...document.querySelectorAll("section.live-wireframe .live-wireframe-status")].map(e => ({ text: e.textContent.replace(/\s+/g, " ").trim().slice(0, 60), top: Math.round(e.getBoundingClientRect().top) }));
      const kinds = document.querySelector('[data-testid="trace-kinds"]')?.getBoundingClientRect();
      const iso = [...document.querySelectorAll("section.live-wireframe button")].find(b => b.textContent.trim() === "Isometric")?.getBoundingClientRect();
      return { canvasTop: Math.round(canvas.top), canvasHeight: Math.round(canvas.height), canvasBottom: Math.round(canvas.bottom), edge: Math.round(edge), visible: Math.round(visible), share: Math.round(visible / canvas.height * 100) / 100,
        status, kindsTop: kinds ? Math.round(kinds.top) : null, isoTop: iso ? Math.round(iso.top) : null };
    });
    const bytes = await page.screenshot({ path: join(dir, "01-first-screen.png") });
    evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/01-first-screen.png`, label: "Visualise after a plan is traced, nothing scrolled", bytes: bytes.length, sha256: sha(bytes) });
    run.checks.push({ id: "canvas-share-of-first-screen", pass: m.share >= TARGET, ...m });
    assert.ok(m.share >= TARGET, `at least ${TARGET * 100}% of the canvas shows on the first screen: ${JSON.stringify(m)}`);
    const statusBelow = m.status.length === 1 && /Plan sheet \d+/.test(m.status[0].text) && m.status[0].top >= m.canvasBottom - 2;
    run.checks.push({ id: "plan-summary-kept-under-the-canvas", pass: statusBelow, status: m.status, canvasBottom: m.canvasBottom });
    assert.ok(statusBelow, "the plan summary line still exists, under the canvas: " + JSON.stringify({ status: m.status, canvasBottom: m.canvasBottom }));
    if (vp.sameRow) {
      const same = m.kindsTop !== null && m.isoTop !== null && Math.abs(m.kindsTop - m.isoTop) < 30;
      run.checks.push({ id: "show-toggles-share-the-view-buttons-row", pass: same, kindsTop: m.kindsTop, isoTop: m.isoTop });
      assert.ok(same, "the SHOW toggles sit on the row of the view buttons: " + JSON.stringify({ kinds: m.kindsTop, iso: m.isoTop }));
    }
    // The page below still reaches the summary: scroll the viewer to its end and look for the line.
    await page.evaluate(() => { const s = document.querySelector("section.live-wireframe"); s.scrollTop = s.scrollHeight; });
    await page.waitForTimeout(300);
    const reach = await page.evaluate(() => { const e = document.querySelector("section.live-wireframe .live-wireframe-status"), s = document.querySelector("section.live-wireframe").getBoundingClientRect(); const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), edge: Math.round(Math.min(s.bottom, innerHeight)) }; });
    run.checks.push({ id: "summary-reachable-by-scrolling", pass: reach.bottom <= reach.edge + 2, ...reach });
    assert.ok(reach.bottom <= reach.edge + 2, "the summary line can be scrolled into view: " + JSON.stringify(reach));
    assert.deepEqual(errors, [], "no page errors");
    await context.close();
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log(`Visualise first screen ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
