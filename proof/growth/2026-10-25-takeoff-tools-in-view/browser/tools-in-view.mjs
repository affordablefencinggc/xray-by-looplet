// Takeoff (measure): with the plan scrolled into view the tool row (Run, Area, Marker, ...) scrolled out of the window on desktop, so tools and plan could
// not be seen together (found in the Chrome re-walk 17). The tool row now stays at the top of the scrolling area.
// Desktop 1280x800 and tablet 834x1112, a synthetic plan, real mouse wheel and clicks. Run against a build WITHOUT the change (--expect-red).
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
const outName = (red ? "tools-in-view-red" : "tools-in-view") + ".json";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const pdf = readFileSync(join(repoRoot, "proof", "growth", "2026-10-25-plan-trace-always-ask", "fixture", "Synthetic-Printed-Scale-Plan.pdf"));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.takeoff.tools-in-view/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src/styles.css"]) ?? "" }, runs: [], screenshots: [] };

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
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await page.waitForSelector('.measure-document-preview[data-source-ready="true"] img.document-source-page', { timeout: 60_000 });
    await page.waitForTimeout(1500);
    // Scroll the plan box fully into view, then ask where the Run button is relative to the visible area.
    const m = await page.evaluate(() => {
      const sc = document.querySelector(".workspace-central-content");
      const box = document.querySelector(".measure-document-preview");
      const scr = sc.getBoundingClientRect();
      box.scrollIntoView({ block: "end" });
      const scroller = null;
      const run = [...document.querySelectorAll("button")].find(b => /^Run/.test(b.textContent.trim()));
      const rb = run ? run.getBoundingClientRect() : null, bb = box.getBoundingClientRect();
      return { scrolled: scroller ? Math.round(scroller.scrollTop) : null, scrollerTop: Math.round(scr.top), scrollerBottom: Math.round(scr.bottom), runTop: rb ? Math.round(rb.top) : null, runBottom: rb ? Math.round(rb.bottom) : null, boxTop: Math.round(bb.top), boxBottom: Math.round(bb.bottom) };
    });
    await page.waitForTimeout(400);
    const toolsVisible = m.runTop !== null && m.runTop >= m.scrollerTop - 1 && m.runBottom <= m.scrollerBottom + 1;
    const planVisible = m.boxBottom <= m.scrollerBottom + 8 && m.boxTop < m.scrollerBottom - 150;
    run.checks.push({ id: "tools-stay-in-view-with-the-plan", pass: toolsVisible && planVisible, toolsVisible, planVisible, ...m });
    const bytes = await page.screenshot({ path: join(dir, "01-tools-and-plan-together.png") });
    evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/01-tools-and-plan-together.png`, label: "The plan scrolled into view with the tool row still at the top", bytes: bytes.length, sha256: sha(bytes) });
    assert.ok(toolsVisible, "the tool row (Run) stays in view while the plan is scrolled into view: " + JSON.stringify(m));
    assert.ok(planVisible, "and the plan is in view too: " + JSON.stringify(m));
    assert.deepEqual(errors, [], "no page errors");
    await context.close();
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log(`Takeoff tools in view ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
