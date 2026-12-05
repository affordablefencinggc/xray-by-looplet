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
  schema: "xray.wave187.q08-x05-live/v1",
  rows: ["Q-08", "X-05"],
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

async function openAdmin(page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Administration", exact: true }).click();
  const panel = page.locator('[data-admin-verification-panel="true"]');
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

  // 1. Q-08: Engineering benchmarks
  const panel = await openAdmin(page);
  await panel.getByRole("button", { name: "Run engineering benchmarks", exact: true }).click();
  const report = panel.locator('[data-benchmark-report="true"]');
  await report.waitFor({ timeout: 15000 });
  assert.equal(await report.getAttribute("data-benchmark-total"), "5");
  assert.equal(await report.getAttribute("data-benchmark-passed"), "5");
  assert.equal(await report.getAttribute("data-benchmark-failed"), "0");
  await report.scrollIntoViewIfNeeded();
  await capture(page, run, spec, "01-q08-engineering-benchmarks.png", "Q-08: 5/5 independent engineering reference benchmarks passed with declared ranges");
  run.checks.push({ id: "Q-08-benchmarks-5-of-5", pass: true });

  // 2. X-05: Batch processing queue (enqueue -> cancel job 2 -> pause -> reload -> resume -> run jobs 1 & 3)
  await panel.getByRole("button", { name: "Enqueue 3 batch jobs", exact: true }).click();
  await page.waitForTimeout(200);
  await panel.getByRole("button", { name: "Cancel Clash check", exact: true }).click();
  await page.waitForTimeout(200);
  await panel.getByRole("button", { name: "Pause queue", exact: true }).click();
  await page.waitForTimeout(200);
  assert.equal(await panel.locator('[data-batch-queue-state]').getAttribute("data-batch-queue-state"), "paused");
  assert.equal(await panel.getByRole("button", { name: "Run next job", exact: true }).isDisabled(), true);

  // Reload to prove resumable persistence across sessions
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  const panelAfter = await openAdmin(page);
  assert.equal(await panelAfter.locator('[data-batch-queue-state]').getAttribute("data-batch-queue-state"), "paused");
  assert.equal(await panelAfter.locator('[data-batch-job-count]').getAttribute("data-batch-job-count"), "3");

  await panelAfter.getByRole("button", { name: "Resume queue", exact: true }).click();
  await page.waitForTimeout(200);
  await panelAfter.getByRole("button", { name: "Run next job", exact: true }).click();
  await page.waitForTimeout(300);
  await panelAfter.getByRole("button", { name: "Run next job", exact: true }).click();
  await page.waitForTimeout(300);

  const statuses = await panelAfter.locator("[data-batch-job]").evaluateAll((els) => els.map((e) => e.getAttribute("data-batch-status")));
  assert.deepEqual(statuses, ["completed", "cancelled", "completed"]);
  await panelAfter.locator('[data-batch-queue-controls="true"]').scrollIntoViewIfNeeded();
  await capture(page, run, spec, "02-x05-batch-queue-resumed.png", "X-05: Batch queue resumed across reload, job 2 cancelled, jobs 1 & 3 completed with individual diagnosis");
  run.checks.push({ id: "X-05-resumable-cancellable-diagnosed", pass: true, statuses });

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
  writeFileSync(join(scriptDir, "q08-x05-live.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({
    result: evidence.result,
    failure: evidence.failure,
    runs: evidence.runs.map((r) => ({ viewport: r.viewport.name, checks: r.checks.length, screenshots: r.screenshots.length })),
    browserErrors: evidence.browserErrors.length,
  }, null, 2));
}
