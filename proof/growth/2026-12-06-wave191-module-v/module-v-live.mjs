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
  schema: "xray.wave191.module-v-live/v1",
  rows: ["V-02", "V-04", "V-09", "V-11", "V-12"],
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

async function openChangeControl(page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Administration", exact: true }).click();
  const panel = page.locator('[data-change-control-panel="true"]');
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
  const panel = await openChangeControl(page);

  // V-02: Change comparison
  await panel.getByRole("button", { name: "Compare Rev 1 vs Rev 2", exact: true }).click();
  const diffList = panel.locator("[data-change-comparison-count]");
  await diffList.waitFor({ timeout: 10000 });
  assert.equal(await diffList.getAttribute("data-change-comparison-count"), "5");
  run.checks.push({ id: "V-02-change-comparison", pass: true });

  // V-04: Selective packaging excludes private rates & unrelated documents
  const pkgStatus = panel.locator("[data-package-included]");
  assert.equal(await pkgStatus.getAttribute("data-package-included"), "1");
  assert.equal(await pkgStatus.getAttribute("data-package-excluded"), "2");
  assert.match(await pkgStatus.innerText(), /Private rate excluded/i);
  await diffList.scrollIntoViewIfNeeded();
  await capture(page, run, spec, "01-v02-v04-comparison-and-package.png", "V-02/V-04: 5 revision changes across objects/quantities/docs/rates + private rates excluded");
  run.checks.push({ id: "V-04-selective-package-exclusion", pass: true });

  // V-09: Review comments retain author & revision
  await panel.getByLabel("Review decision note", { exact: true }).fill("Verified quantities against A102");
  await panel.getByRole("button", { name: "Record approval comment", exact: true }).click();
  const commentList = panel.locator("[data-review-comments]");
  await commentList.waitFor({ timeout: 10000 });
  assert.match(await commentList.innerText(), /Lead Estimator \(Rev 2, approved\): Verified quantities against A102/);
  run.checks.push({ id: "V-09-review-comment-recorded", pass: true });

  // V-11: Conflict resolution keeps both versions visible
  const conflictEl = panel.locator("[data-conflict-status]");
  assert.equal(await conflictEl.getAttribute("data-conflict-status"), "unresolved");
  await panel.getByRole("button", { name: "Resolve conflict (accept incoming)", exact: true }).click();
  assert.equal(await conflictEl.getAttribute("data-conflict-status"), "accept-incoming");
  assert.match(await conflictEl.innerText(), /4200 mm.*4500 mm/);
  run.checks.push({ id: "V-11-conflict-both-versions-recoverable", pass: true });

  // V-12: WIP cannot jump directly to approved-for-construction; requires Review first
  await panel.getByRole("button", { name: "Issue for construction", exact: true }).click();
  const errEl = panel.locator('[data-approval-error="true"]');
  await errEl.waitFor({ timeout: 10000 });
  assert.match(await errEl.innerText(), /WIP.*Approved for Construction/i);
  assert.equal(await panel.locator("[data-construction-issue]").getAttribute("data-construction-issue"), "false");

  await panel.getByRole("button", { name: "Submit for review", exact: true }).click();
  await panel.getByRole("button", { name: "Issue for construction", exact: true }).click();
  assert.equal(await panel.locator("[data-approval-stage]").getAttribute("data-approval-stage"), "approved-for-construction");
  assert.equal(await panel.locator("[data-construction-issue]").getAttribute("data-construction-issue"), "true");
  await conflictEl.scrollIntoViewIfNeeded();
  await capture(page, run, spec, "02-v09-v11-v12-review-conflict-approval.png", "V-09/V-11/V-12: Review decision, conflict resolution, and WIP -> Review -> Approved for Construction gate");
  run.checks.push({ id: "V-12-approval-stage-gate", pass: true });

  // Reload persistence for V-09 comments
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  const panelAfter = await openChangeControl(page);
  assert.match(await panelAfter.locator("[data-review-comments]").innerText(), /Verified quantities against A102/);
  run.checks.push({ id: "V-09-persists-after-reload", pass: true });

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
  writeFileSync(join(scriptDir, "module-v-live.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({
    result: evidence.result,
    failure: evidence.failure,
    runs: evidence.runs.map((r) => ({ viewport: r.viewport.name, checks: r.checks.length, screenshots: r.screenshots.length })),
    browserErrors: evidence.browserErrors.length,
  }, null, 2));
}
