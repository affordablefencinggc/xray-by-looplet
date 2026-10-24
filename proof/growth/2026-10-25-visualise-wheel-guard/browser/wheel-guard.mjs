// Visualise > 3D viewer: the canvas fills the width of a scrolling page, so a plain mouse wheel zoomed the model and the person could not scroll
// past it (found in the Chrome re-walk 15; on tablet the model shrank to a speck). In the plan trace and framing views the wheel now only zooms
// with Ctrl (or Cmd, or a trackpad pinch, which arrives as Ctrl+wheel); a plain wheel scrolls the page.
// Desktop 1280x800 and tablet 834x1112, real mouse wheel. Run against a build WITHOUT the change (--expect-red).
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
const outName = (red ? "wheel-guard-red" : "wheel-guard") + ".json";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const pdf = readFileSync(join(repoRoot, "proof", "growth", "2026-10-25-plan-trace-always-ask", "fixture", "Synthetic-Printed-Scale-Plan.pdf"));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.visualise.wheel-guard/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src/studio/SourceModelViewer.tsx"]) ?? "" }, runs: [], screenshots: [] };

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
    // Put the whole canvas in view, take a picture of it, then wheel over it with and without Ctrl.
    const place = () => page.evaluate(() => {
      const canvas = document.querySelector("section.live-wireframe canvas"), sc = document.querySelector(".workspace-central-content").getBoundingClientRect();
      const scroller = (() => { for (let el = canvas; el; el = el.parentElement) { if (el.scrollHeight > el.clientHeight + 1 && ["auto", "scroll"].includes(getComputedStyle(el).overflowY)) return el; } return null; })();
      if (scroller) { const r = canvas.getBoundingClientRect(); scroller.scrollTop += r.bottom - sc.bottom + 4; }
      const r = canvas.getBoundingClientRect();
      return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), top: scroller ? scroller.scrollTop : null };
    });
    const picture = async rect => sha(await page.screenshot({ clip: { x: rect.x, y: Math.max(0, rect.y), width: rect.w, height: Math.min(rect.h, vp.height - Math.max(0, rect.y) - 60) } }));
    const scrollTopOf = () => page.evaluate(() => { const canvas = document.querySelector("section.live-wireframe canvas"); for (let el = canvas; el; el = el.parentElement) { if (el.scrollHeight > el.clientHeight + 1 && ["auto", "scroll"].includes(getComputedStyle(el).overflowY)) return el.scrollTop; } return null; });
    // scroll back up a little so a plain wheel still has room to scroll the page
    await page.evaluate(() => { const canvas = document.querySelector("section.live-wireframe canvas"); for (let el = canvas; el; el = el.parentElement) { if (el.scrollHeight > el.clientHeight + 1 && ["auto", "scroll"].includes(getComputedStyle(el).overflowY)) { el.scrollTop = 0; break; } } });
    await page.waitForTimeout(400);
    const r0 = await place(); await page.waitForTimeout(500);
    const shotBefore = await picture(r0), topBefore = await scrollTopOf();
    await page.mouse.move(r0.x + r0.w / 2, Math.max(r0.y, 200) + 60);
    await page.mouse.wheel(0, -240); await page.waitForTimeout(500);
    const topPlain = await scrollTopOf();
    const r1 = await place(); await page.waitForTimeout(500);
    const shotPlain = await picture(r1);
    await page.mouse.move(r1.x + r1.w / 2, Math.max(r1.y, 200) + 60);
    await page.keyboard.down("Control"); await page.mouse.wheel(0, -400); await page.keyboard.up("Control"); await page.waitForTimeout(800);
    const topCtrl = await scrollTopOf();
    const r2 = await place(); await page.waitForTimeout(500);
    const shotCtrl = await picture(r2);
    const plainDidNotZoom = shotPlain === shotBefore;
    const ctrlZoomed = shotCtrl !== shotPlain;
    run.checks.push({ id: "plain-wheel-scrolls-and-does-not-zoom", pass: plainDidNotZoom, topBefore, topPlain, scrolled: topPlain !== topBefore });
    run.checks.push({ id: "ctrl-wheel-zooms", pass: ctrlZoomed });
    const bytes = await page.screenshot({ path: join(dir, "01-after-wheel.png") });
    evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/01-after-wheel.png`, label: "After a plain wheel (page scrolled, model unchanged) and a Ctrl+wheel (model zoomed in)", bytes: bytes.length, sha256: sha(bytes) });
    assert.ok(plainDidNotZoom, "a plain wheel over the canvas does not zoom the model");
    assert.ok(ctrlZoomed, "Ctrl+wheel zooms the model");
    assert.deepEqual(errors, [], "no page errors");
    await context.close();
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log(`Visualise wheel guard ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
