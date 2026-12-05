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
  schema: "xray.wave188.x01-x03-x04-live/v1",
  rows: ["X-01", "X-03", "X-04"],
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

async function openExtensions(page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Administration", exact: true }).click();
  const panel = page.locator('[data-extensions-panel="true"]');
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

  const panel = await openExtensions(page);

  // X-01: Isolated adapter failure leaves project store byte-identical
  await panel.getByRole("button", { name: "Test isolated adapter failure", exact: true }).click();
  const outcome = panel.locator('[data-extension-outcome="contained"]');
  await outcome.waitFor({ timeout: 10000 });
  assert.match(await outcome.innerText(), /project store intact/i);
  assert.equal(await page.evaluate(() => localStorage.getItem("xray:fencing-job:v2")), beforeProject);
  await outcome.scrollIntoViewIfNeeded();
  await capture(page, run, spec, "01-x01-adapter-contained.png", "X-01: Faulty adapter contained; project store byte-identical");
  run.checks.push({ id: "X-01-adapter-failure-contained", pass: true });

  // X-03: Custom stage + custom field added, filled and persisted across reload
  await panel.getByLabel("New custom stage", { exact: true }).fill("Council Sign-off");
  await panel.getByRole("button", { name: "Add custom stage", exact: true }).click();
  await panel.getByLabel("New custom field", { exact: true }).fill("Permit Number");
  await panel.getByRole("button", { name: "Add custom field", exact: true }).click();
  await panel.getByLabel("Custom field Permit Number", { exact: true }).fill("GC-2026-881");
  await page.waitForTimeout(300);

  // X-04: Bounded versioned rule evaluates with version tag & refuses out-of-range input
  await panel.getByLabel("Rule input (m)", { exact: true }).fill("40");
  await panel.getByRole("button", { name: "Evaluate versioned rule", exact: true }).click();
  const ruleOk = panel.locator('[data-rule-outcome="ok"]');
  await ruleOk.waitFor({ timeout: 10000 });
  assert.equal(await ruleOk.getAttribute("data-rule-version"), "v1.2.0");
  assert.match(await ruleOk.innerText(), /40 -> 44 m \[bounded\]/);
  await ruleOk.scrollIntoViewIfNeeded();
  await capture(page, run, spec, "02-x03-x04-custom-workflow-and-rule.png", "X-03/X-04: Custom stage & field + bounded versioned rule v1.2.0 (40 -> 44 m)");
  run.checks.push({ id: "X-04-bounded-versioned-rule", pass: true });

  // Reload to verify X-03 custom workflow persistence
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  const panelAfter = await openExtensions(page);
  assert.match(await panelAfter.locator("[data-custom-stages]").innerText(), /Council Sign-off/);
  assert.equal(await panelAfter.getByLabel("Custom field Permit Number", { exact: true }).inputValue(), "GC-2026-881");
  run.checks.push({ id: "X-03-custom-workflow-persists-reload", pass: true });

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
  writeFileSync(join(scriptDir, "x01-x03-x04-live.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({
    result: evidence.result,
    failure: evidence.failure,
    runs: evidence.runs.map((r) => ({ viewport: r.viewport.name, checks: r.checks.length, screenshots: r.screenshots.length })),
    browserErrors: evidence.browserErrors.length,
  }, null, 2));
}
