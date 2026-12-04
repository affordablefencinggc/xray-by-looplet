import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "u01-role-presets-2026-10-22-unchanged.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-u01-role-presets/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.u01.role-presets/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/rolePreset.ts",
  "src/studio/rolePreset.test.ts",
  "src/studio/SettingsRail.tsx",
  "src/studio/Studio.tsx"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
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

const JOB_KEY = "xray:fencing-job:v2";
const current = (page) => page.locator('nav[aria-label="Workspace tools"] button[aria-current="page"]').first().innerText();
const main = (page) => page.locator('nav[aria-label="Main workflow"] button[aria-current="page"]').first().innerText();
const boot = async (page, url) => {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2800);
};

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await boot(page, baseUrl);
    const found = {};
    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    const jobRaw = () => page.evaluate((k) => localStorage.getItem(k), JOB_KEY);
    const rawBefore = await jobRaw();
    assert.equal(await main(page), "Drawings", "with no preset the app opens on Drawings");
    const choose = async (label) => {
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      await page.waitForTimeout(700);
      await page.getByRole("button", { name: "Layout", exact: true }).click();
      await page.waitForTimeout(400);
      await page.getByRole("group", { name: "Role preset" }).getByRole("button", { name: label, exact: true }).click();
      await page.waitForTimeout(400);
    };

    // 1. Choose Architect in Settings > Layout; the next open starts on Design.
    await choose("Architect");
    assert.match(await page.locator("[role=status]").filter({ hasText: "Opens on Design" }).first().innerText(), /Opens on Design > Sketch & redesign/);
    await shot(page, vp.name, "01-role-preset-architect.png", "Settings > Layout > Where the app opens: Architect chosen, with what it does said in words");
    await boot(page, baseUrl);
    assert.equal(await main(page), "Design", "the architect preset opens on Design");
    assert.equal(await current(page), "Sketch & redesign");
    await shot(page, vp.name, "02-opens-on-design.png", "after a reload the app opens on Design > Sketch & redesign");

    // 2. Estimator: the same project opens on Estimate.
    await choose("Estimator");
    await boot(page, baseUrl);
    assert.equal(await main(page), "Estimate", "the estimator preset opens on Estimate");
    assert.equal(await current(page), "Costs & pricing");
    await shot(page, vp.name, "03-opens-on-estimate.png", "after a reload the app opens on Estimate > Costs & pricing");

    // 3. One project record: the same job id and the same saved record, however the app was opened. Nothing is hidden: every main screen is still reachable.
    assert.equal(await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id), jobId, "the same project is open under every preset");
    assert.equal(await jobRaw(), rawBefore, "the saved project record is byte-identical after switching presets");
    for (const tab of ["Drawings", "Takeoff", "Design", "Visualise", "Estimate", "Checks"]) {
      await page.getByRole("button", { name: tab, exact: true }).first().click();
      await page.waitForTimeout(500);
      assert.equal(await main(page), tab, tab + " is reachable under the estimator preset");
    }
    const libraries = await page.evaluate(() => Object.keys(localStorage).filter((k) => /^xray:fencing-job:v2/.test(k)).length);
    assert.equal(libraries, 1, "no second project record was created");

    // 4. An explicit link wins over a preset, and Everyone returns to Drawings.
    await boot(page, baseUrl + "?pane=model");
    assert.equal(await main(page), "Visualise", "a link to the 3D viewer is not overridden by the preset");
    await boot(page, baseUrl);
    await choose("Everyone");
    await boot(page, baseUrl);
    assert.equal(await main(page), "Drawings", "Everyone opens on Drawings again");
    found["role presets"] = "Architect -> Design, Estimator -> Estimate, ?pane=model wins, Everyone -> Drawings; same job id and byte-identical record; every main screen reachable";

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + Object.keys(found).length + " checks");
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("U-01 PASS");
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
