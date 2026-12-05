import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "../../..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8129/";
const outputRoot = join(scriptDir, "runs");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (args) => {
  try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); }
  catch { return null; }
};

const evidence = {
  schema: "xray.wave192.module-k-live/v1",
  rows: ["K-01", "K-02", "K-03", "K-04", "K-05", "K-06", "K-07", "K-08", "K-09", "K-10"],
  baseUrl,
  host: hostname(),
  node: process.version,
  startedAt: new Date().toISOString(),
  commit: git(["rev-parse", "HEAD"]),
  branch: git(["branch", "--show-current"]),
  runs: [],
  browserErrors: [],
  result: "RUNNING",
};

async function capture(page, run, spec, file, caption) {
  const relPath = join(spec.name, file).replace(/\\/g, "/");
  const fullPath = join(outputRoot, relPath);
  mkdirSync(dirname(fullPath), { recursive: true });
  await page.waitForTimeout(200);
  const bytes = await page.screenshot({ path: fullPath, fullPage: false });
  assert.equal(bytes.readUInt32BE(16), spec.width);
  assert.equal(bytes.readUInt32BE(20), spec.height);
  run.screenshots.push({ file: `runs/${relPath}`, width: spec.width, height: spec.height, bytes: bytes.length, sha256: sha256(bytes), caption });
}

async function openKnowledge(page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Administration", exact: true }).click();
  const panel = page.locator('[data-knowledge-library-panel="true"]');
  await panel.waitFor({ timeout: 15000 });
  return panel;
}

async function runViewport(spec, browser) {
  const run = { viewport: spec, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on("pageerror", (err) => evidence.browserErrors.push(`${spec.name} pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error" && !/pricing-research|Failed to load resource/.test(msg.text())) {
      evidence.browserErrors.push(`${spec.name} console: ${msg.text()}`);
    }
  });

  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  const beforeProject = await page.evaluate(() => localStorage.getItem("xray:fencing-job:v2"));
  const panel = await openKnowledge(page);

  assert.match(await panel.locator("[data-k01-assembly]").innerText(), /AFGC Standard.*unit m.*rev R3/);
  assert.match(await panel.locator("[data-k02-product]").innerText(), /Lysaght Neetascreen 1800/);
  assert.match(await panel.locator("[data-k03-detail]").innerText(), /fencing.*AFGC Drafting Std/);
  assert.equal(await panel.locator("[data-k04-valid]").getAttribute("data-k04-valid"), "false");
  await panel.getByLabel("Asset name check", { exact: true }).fill("ARC-A101-R01");
  assert.equal(await panel.locator("[data-k04-valid]").getAttribute("data-k04-valid"), "true");

  await panel.getByLabel("Classification system", { exact: true }).selectOption("NATSPEC");
  assert.match(await panel.locator("[data-k05-mapped]").innerText(), /0221-FENCING-POST/);
  assert.match(await panel.locator("[data-k06-clause]").innerText(), /NATSPEC 0221 \(2026-A\)/);
  assert.equal(await panel.locator("[data-k07-result]").getAttribute("data-k07-result"), "5");
  assert.match(await panel.locator("[data-k08-props]").innerText(), /FRL 60\/60\/60/);
  assert.equal(await panel.locator("[data-k09-hits]").getAttribute("data-k09-hits"), "1");
  assert.doesNotMatch(await panel.locator("[data-k09-hits]").innerText(), /Admin Margin/);

  // K-10: toggle Gate tool -> persists across reload with project data byte-identical
  await panel.locator("[data-k10-palette]").getByRole("button", { name: "Gate", exact: true }).click();
  await page.waitForTimeout(200);
  assert.match(await panel.locator("[data-k10-palette]").getAttribute("data-k10-palette"), /Gate/);
  assert.equal(await page.evaluate(() => localStorage.getItem("xray:fencing-job:v2")), beforeProject);
  await panel.scrollIntoViewIfNeeded();
  await capture(page, run, spec, "01-module-k-k01-to-k10.png", "K-01..K-10: Knowledge library, naming validation, NATSPEC classification, templates, search & favourite palette");
  run.checks.push({ id: "K-01-to-K-10-live-checks", pass: true });

  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  const panelAfter = await openKnowledge(page);
  assert.match(await panelAfter.locator("[data-k10-palette]").getAttribute("data-k10-palette"), /Gate/);
  assert.equal(await page.evaluate(() => localStorage.getItem("xray:fencing-job:v2")), beforeProject);
  run.checks.push({ id: "K-10-palette-persists-reload", pass: true });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 1, `${spec.name} horizontal overflow: ${overflow}px`);
  run.checks.push({ id: "no-horizontal-overflow", pass: true, overflowPx: overflow });

  await context.close();
}

mkdirSync(outputRoot, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  for (const spec of viewports) await runViewport(spec, browser);
  assert.deepEqual(evidence.browserErrors, [], `Browser errors: ${evidence.browserErrors.join(" | ")}`);
  evidence.result = "PASS";
} catch (err) {
  evidence.result = "FAIL";
  evidence.failure = String(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await browser.close();
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(scriptDir, "module-k-live.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({
    result: evidence.result,
    failure: evidence.failure,
    runs: evidence.runs.map((r) => ({ viewport: r.viewport.name, checks: r.checks.length, screenshots: r.screenshots.length })),
    browserErrors: evidence.browserErrors.length,
  }, null, 2));
}
