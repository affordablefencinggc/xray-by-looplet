// R-05 polish, from the Chrome re-walk 20 (steps by the Chrome-walk chat):
//  1. On desktop, with the viewer scrolled down so "Find a source element" is on screen, picking a wall and pressing "Show on the plan" scrolled the viewer from
//     scrollTop 405 to 88 and left the view's button row (Source page, Interactive 3D, 2D source lines, Zoom, Fit) with its top 21 px cut off. The row must be fully in view.
//  2. The search list named an opening "opening - opening". It must carry the object's own label (for example "900 mm opening").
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
const outName = (red ? "polish-red" : "polish") + ".json";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const pdf = readFileSync(join(repoRoot, "proof", "growth", "2026-10-25-plan-trace-always-ask", "fixture", "Synthetic-Printed-Scale-Plan.pdf"));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.r05.polish/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src/studio/SourceModelViewer.tsx", "src/studio/LiveWireframeViewer.tsx"]) ?? "" }, runs: [], screenshots: [] };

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
    await page.waitForSelector("section.live-wireframe canvas", { timeout: 60_000 }); await page.waitForTimeout(1500);

    // 2. The search list names an opening by its own label.
    const search = page.getByPlaceholder("Type a type, id, or layer");
    await search.scrollIntoViewIfNeeded(); await search.fill("opening"); await page.waitForTimeout(500);
    const names = await page.locator('[aria-label="Matching source components"] button').allInnerTexts();
    const named = names.length > 0 && names.every(n => /\d+ mm opening/.test(n));
    run.checks.push({ id: "search-list-names-the-opening", pass: named, names: names.map(n => n.replace(/\s+/g, " ")).slice(0, 4) });
    assert.ok(named, "the search list names openings by their own label: " + JSON.stringify(names));

    // 1. Scroll the viewer down so the search box is on screen, pick a wall, press Show on the plan, and look at the button row.
    await search.fill("wall"); await page.waitForTimeout(400);
    const before = await page.evaluate(() => { const s = document.querySelector("section.live-wireframe"); s.scrollTop = s.scrollHeight; return Math.round(s.scrollTop); });
    await page.waitForTimeout(300);
    await page.locator('[aria-label="Matching source components"] button').first().click(); await page.waitForTimeout(500);
    await page.getByTestId("show-on-plan").click(); await page.waitForTimeout(1500);
    const m = await page.evaluate(() => {
      const s = document.querySelector("section.live-wireframe").getBoundingClientRect();
      const buttons = [...document.querySelectorAll("section.live-wireframe button")].filter(b => /^(Interactive 3D|2D source lines|Zoom \+|Fit)$/.test(b.textContent.trim()));
      const cut = buttons.map(b => { const r = b.getBoundingClientRect(); return { text: b.textContent.trim(), cutAbove: Math.round(Math.max(0, s.top - r.top)) }; });
      const hl = document.querySelector('[data-testid="plan-highlight"]').getBoundingClientRect();
      const sc = document.querySelector(".workspace-central-content").getBoundingClientRect();
      return { viewerTop: Math.round(s.top), scrollTop: Math.round(document.querySelector("section.live-wireframe").scrollTop), cut, highlightInView: hl.top >= sc.top - 1 && hl.bottom <= sc.bottom + 1 };
    });
    const rowWhole = m.cut.length > 0 && m.cut.every(b => b.cutAbove <= 1);
    run.checks.push({ id: "button-row-is-not-cut", pass: rowWhole, scrollBefore: before, ...m });
    const bytes = await page.screenshot({ path: join(dir, "01-after-show-on-plan.png") });
    evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/01-after-show-on-plan.png`, label: "After Show on the plan from a scrolled viewer: the button row is whole and the highlight is in view", bytes: bytes.length, sha256: sha(bytes) });
    assert.ok(rowWhole, "the view's button row is not cut off after Show on the plan: " + JSON.stringify(m));
    assert.ok(m.highlightInView, "the highlight is still in view: " + JSON.stringify(m));
    assert.deepEqual(errors, [], "no page errors");
    await context.close();
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log(`R-05 polish ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
