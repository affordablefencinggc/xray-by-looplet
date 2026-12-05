import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../2026-10-22-x-assistant-fixture/fixture.mjs";

const browserDir = import.meta.dirname;
const packageDir = join(browserDir, "u03");
const repoRoot = resolve(browserDir, "..", "..", "..");
const resultPath = join(packageDir, "u03-live.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-u03-saved-layout-on-smaller-screen/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.u03.saved-layout-on-smaller-screen/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/railLayout.ts",
  "src/studio/WorkspaceRails.tsx",
  "src/studio/railLayout.test.ts"
];
evidence.source = (() => {
  const repoRootDir = resolve(browserDir, "..", "..", "..");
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

const LAYOUT_KEY = "xray.rail-layout.v1";
const SAVED = { left: 440, right: 600 };
const metrics = (page) => page.evaluate(() => {
  const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { left: Math.round(r.left), width: Math.round(r.width) }; };
  return { overflow: document.documentElement.scrollWidth - innerWidth, left: box(".studio-left-rail"), central: box(".measure-main-column"), vw: innerWidth };
});

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  // 1. On a large monitor (1920x1080) set the widest layout the Settings drawer allows, and keep the browser storage.
  const big = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const bigPage = await big.newPage();
  await bigPage.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await bigPage.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await bigPage.waitForTimeout(2500);
  await bigPage.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await bigPage.waitForTimeout(800);
  await bigPage.getByRole("button", { name: "Settings", exact: true }).click();
  await bigPage.waitForTimeout(800);
  await bigPage.getByRole("button", { name: "Layout", exact: true }).click();
  await bigPage.waitForTimeout(500);
  await bigPage.getByLabel("left menu width").fill(String(SAVED.left));
  await bigPage.getByLabel("right menu width").fill(String(SAVED.right));
  await bigPage.waitForTimeout(700);
  const savedRaw = await bigPage.evaluate((k) => localStorage.getItem(k), LAYOUT_KEY);
  assert.deepEqual(JSON.parse(savedRaw), SAVED, "the wide layout is saved");
  const state = await big.storageState();
  await big.close();
  evidence.savedLayout = { monitor: "1920x1080", ...SAVED };

  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, storageState: state });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await page.waitForTimeout(800);
    const measureBtn = page.getByRole("button", { name: "Measure", exact: true }).first();
    if (await measureBtn.isVisible().catch(() => false)) { await measureBtn.click(); await page.waitForTimeout(800); }

    // 2. The saved wide layout restores on this smaller screen without squeezing out the drawing area or hiding actions.
    const m = await metrics(page);
    assert.equal(m.overflow <= 0, true, "no horizontal overflow: " + m.overflow);
    assert.ok(m.central.width >= 540, "the drawing column keeps at least 540 px: " + JSON.stringify(m));
    for (const name of m.left && m.left.width > 0 ? ["Open plans", "Fit sheet"] : ["Settings"]) {
      const target = page.getByRole("button", { name }).first();
      await target.scrollIntoViewIfNeeded();
      const box = await target.boundingBox();
      assert.ok(box && box.x >= 0 && box.x + box.width <= vp.width, String(name) + " is inside the screen horizontally: " + JSON.stringify(box));
    }
    await page.getByRole("button", { name: "Settings", exact: true }).scrollIntoViewIfNeeded();
    assert.ok(await page.getByRole("button", { name: "Commands", exact: false }).first().isVisible(), "header actions are visible");
    const bar = await page.evaluate(() => { const toolbar = [...document.querySelectorAll("button")].find((b) => /Snap (ON|OFF)/.test(b.textContent || "") && b.closest(".measure-main-column")); const col = document.querySelector(".measure-main-column"); if (!toolbar || !col) return null; return { toolbarRight: Math.round(toolbar.getBoundingClientRect().right), columnRight: Math.round(col.getBoundingClientRect().right) }; });
    assert.ok(bar && bar.toolbarRight <= bar.columnRight + 1, "the plan toolbar is not clipped by the column: " + JSON.stringify(bar));
    await shot(page, vp.name, "01-wide-layout-restored-on-this-screen.png", "the 440/600 layout saved on a 1920 monitor, restored here: the centre keeps its width and the tools are reachable");
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), LAYOUT_KEY), savedRaw, "restoring did not rewrite the saved layout");
    found["smaller screen"] = "drawing column " + m.central.width + " px of " + m.vw + "; no overflow; tools inside the screen; saved layout untouched";

    // 3. Back on a large screen, the same saved layout applies in full.
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.waitForTimeout(1200);
    const wide = await metrics(page);
    assert.equal(wide.left && wide.left.width, SAVED.left, "the left rail is its saved width again at 1920: " + JSON.stringify(wide));
    found["large screen again"] = "left rail " + wide.left.width + " px at 1920";

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("U-03 PASS");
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
