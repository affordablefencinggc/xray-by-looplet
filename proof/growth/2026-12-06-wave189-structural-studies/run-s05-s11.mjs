import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { industryDraftKey, updateIndustryDraft } from "../../../src/studio/industries/draftStorage.ts";
import { studyFixture } from "../2026-12-04-structural-studies/fixtures.mjs";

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

const cases = [
  { row: "S-05", study: "modal", selector: "[data-modal-result]", texts: ["0.3183099", "0.2546479", "One horizontal direction"] },
  { row: "S-06", study: "steel", selector: '[aria-label="Steel utilization result"]', texts: ["Bending", "0.75", "0.25", "ST-24"] },
  { row: "S-07", study: "concrete", selector: "[data-s07-result]", texts: ["38.25 kN", "PC-14", "300 mm²", "Synthetic detail drawing"] },
  { row: "S-08", study: "materials", selector: "[data-material-method-result]", texts: ["Timber", "TM-2", "R3", "0.66666667", "Applies to this dry assembly"] },
  { row: "S-09", study: "connections", selector: "[data-connection-result]", texts: ["CON-1", "M-1", "L-1", "-3.25 kN", "R6"] },
  { row: "S-10", study: "foundation", selector: "[data-s10-result]", texts: ["SYN-F1", "100 kPa", "20 kPa", "10 mm", "SYN-GEO-17"] },
  { row: "S-11", study: "retaining", selector: '[aria-label="Staged groundwater results"]', texts: ["Cut A", "Cut B", "21 kPa", "-25 kPa", "Synthetic benchmark"] },
];

const evidence = {
  schema: "xray.wave189.structural-s05-s11/v1",
  rows: cases.map((c) => c.row),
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
  const project = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
  const form = studyFixture("shear-building", project);
  const raw = JSON.stringify(updateIndustryDraft(null, project, "structural", 0, form));
  const key = industryDraftKey(project);

  await page.evaluate(({ key, raw }) => {
    localStorage.setItem(key, raw);
    localStorage.setItem("xray:industry-worksheet:v1", JSON.stringify({ industry: "structural", open: true }));
  }, { key, raw });

  const openStructural = async () => {
    await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
    await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
    await page.locator('[data-draft-industry="structural"][data-draft-save="saved"]').waitFor({ timeout: 30000 });
  };

  await openStructural();
  for (let i = 0; i < cases.length; i++) {
    const item = cases[i];
    await page.getByLabel("Structural worksheet", { exact: true }).selectOption(item.study);
    const result = page.locator(item.selector);
    await result.waitFor({ state: "visible", timeout: 25000 });
    const content = (await result.innerText()).replace(/\s+/g, " ");
    for (const val of item.texts) assert.ok(content.includes(val), `${item.row}: "${val}" missing in "${content.slice(0, 300)}"`);
    await result.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
    await capture(page, run, spec, `0${i + 1}-${item.row.toLowerCase()}-${item.study}.png`, `${item.row}: ${item.study} structural study verified`);
    run.checks.push({ id: `${item.row}-${item.study}`, pass: true });
  }

  // Reload persistence check across all 7 studies
  await openStructural();
  for (const item of cases) {
    await page.getByLabel("Structural worksheet", { exact: true }).selectOption(item.study);
    const result = page.locator(item.selector);
    await result.waitFor({ state: "visible", timeout: 25000 });
    const content = (await result.innerText()).replace(/\s+/g, " ");
    for (const val of item.texts) assert.ok(content.includes(val), `${item.row} after reload: "${val}" missing`);
  }
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), raw, "Stored draft bytes unchanged after read-only reload");
  run.checks.push({ id: "reload-persists-all-7-studies", pass: true });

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
  writeFileSync(join(scriptDir, "s05-s11-live.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({
    result: evidence.result,
    failure: evidence.failure,
    runs: evidence.runs.map((r) => ({ viewport: r.viewport.name, checks: r.checks.length, screenshots: r.screenshots.length })),
    browserErrors: evidence.browserErrors.length,
  }, null, 2));
}
