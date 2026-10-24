// Takeoff (measure): the plan box was a fixed 360 px, so the plan was fitted by height and left blank space either side (a 596x360 box at 1280x800).
// The box now follows the window height (at least 360 px, 66% of the window, at most 640 px) so the plan can fill its width.
// Desktop 1280x800 and tablet 834x1112, a synthetic plan, real clicks. Run against a build WITHOUT the change (--expect-red).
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
const outName = (red ? "takeoff-room-red" : "takeoff-room") + ".json";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const pdf = readFileSync(join(repoRoot, "proof", "growth", "2026-10-25-plan-trace-always-ask", "fixture", "Synthetic-Printed-Scale-Plan.pdf"));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.takeoff.plan-room/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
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
    const m = await page.evaluate(() => {
      const box = document.querySelector(".measure-document-preview").getBoundingClientRect(), vpEl = document.querySelector(".measure-document-preview .document-preview-viewport").getBoundingClientRect(), img = document.querySelector(".measure-document-preview img.document-source-page").getBoundingClientRect();
      return { boxH: Math.round(box.height), boxW: Math.round(box.width), viewportW: Math.round(vpEl.width), viewportH: Math.round(vpEl.height), imgW: Math.round(img.width), imgH: Math.round(img.height), blankSides: Math.round(vpEl.width - img.width) };
    });
    const target = Math.min(640, Math.max(360, Math.round(vp.height * 0.66)));
    const boxOk = m.boxH >= target - 8;
    const fills = m.blankSides <= 60;
    run.checks.push({ id: "box-follows-the-window", pass: boxOk, ...m, target });
    run.checks.push({ id: "plan-fills-its-width", pass: fills, blankSides: m.blankSides });
    await page.evaluate(() => document.querySelector(".measure-document-preview").scrollIntoView({ block: "start" })); await page.waitForTimeout(500);
    const bytes = await page.screenshot({ path: join(dir, "01-takeoff-plan.png") });
    evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/01-takeoff-plan.png`, label: "Takeoff plan box scrolled into view: the plan fills its width", bytes: bytes.length, sha256: sha(bytes) });
    assert.ok(boxOk, "the plan box follows the window height: " + JSON.stringify({ ...m, target }));
    assert.ok(fills, "the plan fills the width of its box (blank " + m.blankSides + " px): " + JSON.stringify(m));
    assert.deepEqual(errors, [], "no page errors");
    await context.close();
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log(`Takeoff plan room ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
