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
const outputRoot = join(scriptDir, "q06", "runs");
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
  schema: "xray.wave186.q06-clash-clearance/v1",
  row: "Q-06",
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
  run.screenshots.push({ file: `q06/runs/${relPath}`, width: spec.width, height: spec.height, bytes: bytes.length, sha256: sha256(bytes), caption });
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
  await page.getByLabel("Main workflow").getByRole("button", { name: "Design", exact: true }).click();
  await page.locator('[data-clash-check-panel="true"]').waitFor({ timeout: 30000 });

  // Seed a deterministic 4-wall architectural model in the active project:
  // First read the active project's real architect storage key
  await page.evaluate(async () => {
    const storeMod = await import("/src/studio/store.ts");
    const jobId = storeMod.useStudio.getState().job.id;
    const mod = await import("/src/studio/architect/model.ts");
    const base = mod.emptyProject(jobId);
    const lvl = base.levels[0].id;
    const layer = [{ id: "l-1", name: "Core", kind: "solid", hatch: "timber", thickness: 100, densityKgM3: 600, wastePercent: 5, rateM2: 0, supplierReference: "ref", rateRevision: "rev1" }];
    const mkWall = (id, name, ax, ay, bx, by) => ({
      id,
      revision: 1,
      lifecycle: { status: "new", reference: "ref" },
      levelId: lvl,
      name,
      a: [ax, ay],
      b: [bx, by],
      height: 2700,
      layers: layer,
    });
    const project = mod.validateProject({
      ...base,
      revision: base.revision + 1,
      walls: [
        mkWall("wall-a", "Wall A (North)", 0, 0, 4000, 0),
        mkWall("wall-b", "Wall B (East Corner)", 4000, 0, 4000, 3000),
        mkWall("wall-c", "Wall C (Crossing Hard Clash)", 2000, -500, 2000, 500),
        mkWall("wall-d", "Wall D (40mm Clearance)", 0, 140, 1000, 140),
      ],
    });
    localStorage.setItem(`xray:architect:v1:${jobId}`, JSON.stringify(project));
  });

  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  await page.getByLabel("Main workflow").getByRole("button", { name: "Design", exact: true }).click();
  const panel = page.locator('[data-clash-check-panel="true"]');
  await panel.waitFor({ timeout: 30000 });
  await panel.scrollIntoViewIfNeeded();
  await panel.locator("summary").click();
  const report = panel.locator('[data-clash-report="true"]');
  await report.waitFor({ timeout: 15000 });

  assert.equal(await report.getAttribute("data-clash-checked"), "4");
  assert.equal(await report.getAttribute("data-clash-hard-count"), "1");
  assert.equal(await report.getAttribute("data-clash-clearance-count"), "1");
  const rows = report.locator("tbody tr");
  assert.equal(await rows.count(), 2, "exactly 2 unique findings (no duplicates)");
  const pairs = await rows.evaluateAll((els) => els.map((e) => ({ pair: e.getAttribute("data-clash-pair"), kind: e.getAttribute("data-clash-kind") })));
  assert.deepEqual(pairs, [
    { pair: "wall-a::wall-c", kind: "hard" },
    { pair: "wall-a::wall-d", kind: "clearance" },
  ]);
  await panel.scrollIntoViewIfNeeded();
  await capture(page, run, spec, "01-q06-hard-and-clearance-clashes.png", "Q-06: 1 hard clash (wall-a::wall-c) and 1 clearance clash (wall-a::wall-d, 40mm < 100mm), 0 duplicates, corner excluded");
  run.checks.push({ id: "hard-and-clearance-detected-without-duplicates", pass: true, pairs });

  // Lower clearance threshold to 20mm -> clearance clash disappears, hard clash remains
  await panel.getByLabel("Clearance threshold (mm)").fill("20");
  await page.waitForTimeout(300);
  assert.equal(await report.getAttribute("data-clash-hard-count"), "1");
  assert.equal(await report.getAttribute("data-clash-clearance-count"), "0");
  await capture(page, run, spec, "02-q06-threshold-20mm.png", "Q-06: Clearance threshold lowered to 20mm -> 1 hard clash, 0 clearance clashes");
  run.checks.push({ id: "clearance-threshold-updates-live", pass: true });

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
  writeFileSync(join(scriptDir, "q06", "q06-live.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({
    result: evidence.result,
    failure: evidence.failure,
    runs: evidence.runs.map((r) => ({ viewport: r.viewport.name, checks: r.checks.length, screenshots: r.screenshots.length })),
    browserErrors: evidence.browserErrors.length,
  }, null, 2));
}
