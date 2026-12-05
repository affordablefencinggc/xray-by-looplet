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
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8128/";
const outputRoot = join(scriptDir, "u12", "runs");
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
  schema: "xray.wave186.u12-terminology/v1",
  row: "U-12",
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
  run.screenshots.push({ file: `u12/runs/${relPath}`, width: spec.width, height: spec.height, bytes: bytes.length, sha256: sha256(bytes), caption });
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
  const beforeProjectJson = await page.evaluate(() => localStorage.getItem("xray:fencing-job:v2"));

  // Open Settings -> Discipline -> Terminology & localization
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Discipline", exact: true }).click();
  const group = page.locator('[role="group"][aria-label="Terminology dialect"]');
  await group.waitFor({ timeout: 15000 });
  assert.equal(await group.getAttribute("data-terminology-profile"), "standard");
  await group.scrollIntoViewIfNeeded();
  await capture(page, run, spec, "01-u12-standard-terminology.png", "U-12: Default Standard (AU/NZ) terminology");
  run.checks.push({ id: "default-standard-profile", pass: true });

  // Switch to Commercial QS -> verify mapped labels + underlying project JSON byte-identical
  await group.getByRole("button", { name: "Commercial QS", exact: true }).click();
  await page.waitForTimeout(300);
  assert.equal(await group.getAttribute("data-terminology-profile"), "quantity-surveying");
  const previewText = await page.locator('[data-terminology-preview="quantity-surveying"]').innerText();
  assert.match(previewText, /Tender drawings/);
  assert.match(previewText, /Cost plan & BOQ/);
  assert.match(previewText, /Tender summary/);
  const afterQsProjectJson = await page.evaluate(() => localStorage.getItem("xray:fencing-job:v2"));
  assert.equal(afterQsProjectJson, beforeProjectJson, "Switching terminology dialect must leave stored project JSON byte-identical");
  await capture(page, run, spec, "02-u12-commercial-qs-terminology.png", "U-12: Commercial QS dialect active; stored project data byte-identical");
  run.checks.push({ id: "commercial-qs-dialect-and-data-invariance", pass: true });

  // Reload and confirm selected terminology dialect persists
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Discipline", exact: true }).click();
  const groupAfter = page.locator('[role="group"][aria-label="Terminology dialect"]');
  await groupAfter.waitFor({ timeout: 15000 });
  assert.equal(await groupAfter.getAttribute("data-terminology-profile"), "quantity-surveying");
  assert.equal(await page.evaluate(() => localStorage.getItem("xray:fencing-job:v2")), beforeProjectJson);
  await capture(page, run, spec, "03-u12-persisted-after-reload.png", "U-12: Commercial QS dialect persisted across reload with project data unchanged");
  run.checks.push({ id: "terminology-persists-across-reload", pass: true });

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
  writeFileSync(join(scriptDir, "u12", "u12-live.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({
    result: evidence.result,
    failure: evidence.failure,
    runs: evidence.runs.map((r) => ({ viewport: r.viewport.name, checks: r.checks.length, screenshots: r.screenshots.length })),
    browserErrors: evidence.browserErrors.length,
  }, null, 2));
}
