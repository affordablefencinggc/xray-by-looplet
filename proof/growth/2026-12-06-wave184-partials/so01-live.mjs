import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "../../..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8127/";
const outputRoot = join(scriptDir, "so01", "runs");
const fixturePdf = readFileSync(join(repoRoot, "proof/growth/2026-10-18-audit-to-az/fixtures/rotation-calibration-two-sheet-synthetic.pdf"));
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
  schema: "xray.wave184.so01-bay-setout/v1",
  row: "SO-01",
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
  run.screenshots.push({ file: `so01/runs/${relPath}`, width: spec.width, height: spec.height, bytes: bytes.length, sha256: sha256(bytes), caption });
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

  // Open drawing PDF, calibrate 4.00 m, and trace a 4.00 m run
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Open drawing", exact: true }).first().click(),
  ]);
  await chooser.setFiles({ name: "synthetic-two-sheet.pdf", mimeType: "application/pdf", buffer: fixturePdf });
  await page.waitForTimeout(1000);
  await page.getByLabel("Main workflow").getByRole("button", { name: "Takeoff", exact: true }).click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').first().waitFor({ timeout: 30000 });

  const img = page.locator(".measure-document-preview img.document-source-page").first();
  const pickEnds = async () => {
    await img.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const b = await img.boundingBox();
    const a = { x: b.x + b.width * (100 / 600), y: b.y + b.height * (400 / 800) };
    const c = { x: b.x + b.width * (500 / 600), y: b.y + b.height * (400 / 800) };
    await page.mouse.click(a.x, a.y);
    await page.waitForTimeout(250);
    await page.mouse.click(c.x, c.y);
    await page.waitForTimeout(250);
  };

  await page.getByLabel("Known distance", { exact: true }).fill("4");
  await page.getByRole("button", { name: "Pick two points", exact: true }).first().click();
  await pickEnds();
  await page.getByRole("button", { name: "Lock scale", exact: true }).first().click();
  await page.waitForTimeout(300);

  await page.getByRole("button", { name: /^Run/ }).first().click();
  await pickEnds();
  await page.getByRole("button", { name: "Finish trace", exact: true }).first().click();
  await page.waitForTimeout(600);

  // Ensure the traced run is a fencing run matching a candidate fencing recipe
  await page.evaluate(async () => {
    const mod = await import("/src/studio/store.ts");
    const rec = await import("/src/studio/fencingRecipes.ts");
    const candidateSet = await rec.createCandidateFencingRecipeSet();
    const firstRecipe = candidateSet.recipes[0];
    const st = mod.useStudio.getState();
    const first = st.job.runs[0];
    if (!first) throw Error("Expected a traced run before opening Estimate");
    st.updateRunSpecification(first.id, first.revision, {
      constructionEnabled: false,
      system: firstRecipe.system,
      profile: firstRecipe.profile,
    });
  });
  await page.waitForTimeout(500);

  // Open Estimate -> Fencing bay layout
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  const baySection = page.locator('section[aria-label="Fencing bay layout"]');
  await baySection.waitFor({ timeout: 30000 });
  await baySection.scrollIntoViewIfNeeded();

  // Verify bay division select is disabled until Responsible estimator is named
  const select = baySection.locator("select").first();
  await select.waitFor({ timeout: 15000 });
  assert.equal(await select.isDisabled(), true, "bay division select must stay disabled until estimator is named");
  run.checks.push({ id: "disabled-without-estimator", pass: true });

  const estimatorInput = page.locator(".cost-reviewer-field input").first();
  await estimatorInput.scrollIntoViewIfNeeded();
  await estimatorInput.fill("QA estimator");
  await page.waitForTimeout(400);

  await baySection.scrollIntoViewIfNeeded();
  assert.equal(await select.isDisabled(), false, "bay division select unlocks once estimator is named");
  const initialVal = await select.inputValue();
  const toggledVal = initialVal === "equal" ? "full-bays-terminal-cut" : "equal";
  await select.selectOption(toggledVal);
  await page.waitForTimeout(800);
  assert.equal(await select.inputValue(), toggledVal);
  await capture(page, run, spec, "01-so01-bay-layout-toggled.png", `SO-01 bay division switched from ${initialVal} to ${toggledVal}`);
  run.checks.push({ id: "bay-layout-switched", pass: true, from: initialVal, to: toggledVal });

  // Reload persistence check
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  const bayAfter = page.locator('section[aria-label="Fencing bay layout"]');
  await bayAfter.waitFor({ timeout: 30000 });
  await bayAfter.scrollIntoViewIfNeeded();
  assert.equal(await bayAfter.locator("select").first().inputValue(), toggledVal);
  await capture(page, run, spec, "02-so01-bay-layout-after-reload.png", `SO-01 bay division ${toggledVal} persisted across reload`);
  run.checks.push({ id: "bay-layout-persists-after-reload", pass: true, value: toggledVal });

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
  writeFileSync(join(scriptDir, "so01", "so01-live.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({
    result: evidence.result,
    failure: evidence.failure,
    runs: evidence.runs.map((r) => ({ viewport: r.viewport.name, checks: r.checks.length, screenshots: r.screenshots.length })),
    browserErrors: evidence.browserErrors.length,
  }, null, 2));
}
