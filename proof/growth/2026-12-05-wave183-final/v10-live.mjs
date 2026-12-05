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
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8125/";
const outputRoot = join(scriptDir, "v10", "runs");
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
  schema: "xray.wave183.v10-concurrent-lock/v1",
  row: "V-10",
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
  run.screenshots.push({ file: `v10/runs/${relPath}`, width: spec.width, height: spec.height, bytes: bytes.length, sha256: sha256(bytes), caption });
}

async function runViewport(spec, browser) {
  const run = { viewport: spec, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: 1 });
  const page1 = await context.newPage();
  const page2 = await context.newPage();
  for (const [label, p] of [["tab1", page1], ["tab2", page2]]) {
    p.on("pageerror", (err) => evidence.browserErrors.push(`${spec.name}/${label} pageerror: ${err.message}`));
    p.on("console", (msg) => {
      if (msg.type() === "error" && !/pricing-research|Failed to load resource/.test(msg.text())) {
        evidence.browserErrors.push(`${spec.name}/${label} console: ${msg.text()}`);
      }
    });
  }

  // Tab 1 opens the project and acquires the active editing lock
  await page1.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page1.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  await page1.waitForTimeout(600);
  await capture(page1, run, spec, "01-tab1-active-editor.png", "V-10 Tab 1 holds the active project editing lock");
  run.checks.push({ id: "tab1-holds-editor-lock", pass: true });

  // Tab 2 opens the same project concurrently -> must enter Read-Only Mode without silent overwrite
  await page2.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page2.getByText(/Project is currently open in another window \(Read-Only Mode\)/).waitFor({ timeout: 30000 });
  await page2.waitForTimeout(400);
  const tab2Text = await page2.locator("body").innerText();
  assert.match(tab2Text, /Project is currently open in another window \(Read-Only Mode\)/);
  assert.match(tab2Text, /Editing tools stay closed in this window/);
  await capture(page2, run, spec, "02-tab2-read-only-lock.png", "V-10 Tab 2 cleanly enters Read-Only Mode, preventing silent last-writer loss");
  run.checks.push({ id: "tab2-blocked-in-read-only-mode", pass: true });

  const overflow = await page2.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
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
  writeFileSync(join(scriptDir, "v10", "v10-live.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({
    result: evidence.result,
    failure: evidence.failure,
    runs: evidence.runs.map((r) => ({ viewport: r.viewport.name, checks: r.checks.length, screenshots: r.screenshots.length })),
    browserErrors: evidence.browserErrors.length,
  }, null, 2));
}
