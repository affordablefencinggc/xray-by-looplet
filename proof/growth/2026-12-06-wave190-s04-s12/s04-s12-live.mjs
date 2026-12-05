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
  schema: "xray.wave190.s04-s12-live/v1",
  rows: ["S-04", "S-12"],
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

async function openStructural(page) {
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor({ timeout: 30000 });
  if (!(await workbench.evaluate((el) => el.hasAttribute("open")))) {
    await workbench.locator(":scope > summary").click();
  }
  const chooser = workbench.getByLabel("Industry worksheet", { exact: true });
  if (await chooser.inputValue() !== "structural") await chooser.selectOption("structural");
  await workbench.getByLabel("Structural worksheet", { exact: true }).waitFor({ timeout: 15000 });
  return workbench;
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
  const wb = await openStructural(page);

  // 1. S-04: Linear and second-order (P-Delta) frame analysis
  await wb.getByLabel("Structural worksheet", { exact: true }).selectOption("frame-analysis");
  const framePanel = wb.locator('[data-frame-analysis-panel="true"]');
  await framePanel.waitFor({ timeout: 15000 });
  await framePanel.getByRole("button", { name: "Run frame analysis", exact: true }).click();
  const res = framePanel.locator('[data-frame-analysis-result="true"]');
  await res.waitFor({ timeout: 10000 });
  const resText = await res.innerText();
  assert.match(resText, /10 kN/);
  assert.match(resText, /30 kN·m/);
  assert.match(resText, /9 mm/);
  assert.match(resText, /9\.341 mm/);
  assert.match(resText, /30\.934 kN·m/);
  await res.scrollIntoViewIfNeeded();
  await capture(page, run, spec, "01-s04-frame-analysis.png", "S-04: 1st-order & 2nd-order P-Delta frame results (9 mm -> 9.341 mm, 30 -> 30.934 kN·m)");
  run.checks.push({ id: "S-04-exact-p-delta-results", pass: true });

  // S-04: Unstable axial load above P_cr is explicitly refused
  await framePanel.getByLabel("Axial load P (kN)", { exact: true }).fill("3000");
  await framePanel.getByRole("button", { name: "Run frame analysis", exact: true }).click();
  const errBox = framePanel.locator('[data-frame-analysis-error="true"]');
  await errBox.waitFor({ timeout: 10000 });
  assert.match(await errBox.innerText(), /buckling load/i);
  run.checks.push({ id: "S-04-buckling-refusal", pass: true });

  // 2. S-12: Specialty assets (Bridge) explicitly refused by modal solver scope
  await wb.getByLabel("Structural worksheet", { exact: true }).selectOption("modal");
  const assetSelect = wb.locator("[data-modal-asset]");
  await assetSelect.waitFor({ timeout: 15000 });
  await assetSelect.selectOption("bridge");
  const modalErr = wb.locator("[data-modal-error]");
  await modalErr.waitFor({ timeout: 10000 });
  const modalErrText = await modalErr.innerText();
  assert.match(modalErrText, /Bridge/i);
  assert.match(modalErrText, /outside this solver's scope/i);
  assert.equal(await wb.locator("[data-modal-result]").count(), 0);
  await modalErr.scrollIntoViewIfNeeded();
  await capture(page, run, spec, "02-s12-specialty-asset-scope-refusal.png", "S-12: Specialty asset Bridge explicitly refused outside solver scope");
  run.checks.push({ id: "S-12-bridge-explicitly-refused", pass: true });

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
  writeFileSync(join(scriptDir, "s04-s12-live.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({
    result: evidence.result,
    failure: evidence.failure,
    runs: evidence.runs.map((r) => ({ viewport: r.viewport.name, checks: r.checks.length, screenshots: r.screenshots.length })),
    browserErrors: evidence.browserErrors.length,
  }, null, 2));
}
