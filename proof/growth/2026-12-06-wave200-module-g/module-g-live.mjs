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
  try {
    return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim();
  } catch {
    return null;
  }
};

const evidence = {
  schema: "xray.wave200.module-g-live/v1",
  rows: [
    "G-01",
    "G-02",
    "G-03",
    "G-04",
    "G-05",
    "G-06",
    "G-07",
    "G-08",
    "G-09",
    "G-10",
    "G-11",
    "G-12",
    "G-13",
    "G-14",
  ],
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
  run.screenshots.push({
    file: `runs/${relPath}`,
    width: spec.width,
    height: spec.height,
    bytes: bytes.length,
    sha256: sha256(bytes),
    caption,
  });
}

async function openModuleG(page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Administration", exact: true }).click();
  const admin = page.locator('[data-admin-verification-panel="true"]');
  await admin.waitFor({ timeout: 15000 });
  const hub = admin.locator('[data-discipline-hub="true"]');
  await hub.waitFor({ timeout: 15000 });
  await hub.locator('[data-discipline-tab="G"]').click();
  const panel = hub.locator('[data-geospatial-survey-panel="true"]');
  await panel.waitFor({ timeout: 15000 });
  return { admin, hub, panel };
}

async function runViewport(spec, browser) {
  const run = { viewport: spec, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await browser.newContext({
    viewport: { width: spec.width, height: spec.height },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  page.on("pageerror", (err) => evidence.browserErrors.push(`${spec.name} pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error" && !/pricing-research|Failed to load resource/.test(msg.text())) {
      evidence.browserErrors.push(`${spec.name} console: ${msg.text()}`);
    }
  });

  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  const { admin, panel } = await openModuleG(page);

  // G-01: Helmert + geoid CRS transform within tolerance
  const g01 = panel.locator('[data-g01-panel="true"]');
  assert.equal(await g01.locator("[data-g01-status]").getAttribute("data-g01-status"), "within-tolerance");
  assert.equal(await g01.locator("[data-g01-ahd]").getAttribute("data-g01-ahd"), "14.820");
  await g01.getByLabel("Geoid undulation N in metres", { exact: true }).fill("41.400");
  assert.equal(await g01.locator("[data-g01-status]").getAttribute("data-g01-status"), "out-of-tolerance");
  assert.equal(await g01.locator("[data-g01-ahd]").getAttribute("data-g01-ahd"), "14.670");
  await g01.getByLabel("Geoid undulation N in metres", { exact: true }).fill("41.250");
  assert.equal(await g01.locator("[data-g01-status]").getAttribute("data-g01-status"), "within-tolerance");
  run.checks.push({ id: "G-01-helmert-geoid-crs", pass: true });

  // G-02: Survey CSV import preserving IDs, descriptions, and units
  const g02 = panel.locator('[data-g02-panel="true"]');
  assert.equal(await g02.locator("[data-g02-status]").getAttribute("data-g02-status"), "ok");
  assert.equal(await g02.locator("[data-g02-count]").getAttribute("data-g02-count"), "3");
  assert.match(await g02.innerText(), /BM-01\[BM\]: "Brass plaque, north kerb"/);
  await g02.getByRole("button", { name: "Unit: mm", exact: true }).click();
  assert.match(await g02.innerText(), /Imported 3 points \(mm\): .*500\.100 m E/);
  await g02.getByRole("button", { name: "Unit: m", exact: true }).click();
  assert.match(await g02.innerText(), /Imported 3 points \(m\): .*500100\.250 m E/);
  run.checks.push({ id: "G-02-survey-csv-import-units", pass: true });

  // G-03: Bowditch traverse closure & residuals
  const g03 = panel.locator('[data-g03-panel="true"]');
  assert.equal(await g03.locator("[data-g03-misclosure]").getAttribute("data-g03-misclosure"), "0.0300");
  await g03.getByLabel("Traverse leg 1 distance m", { exact: true }).fill("100.00");
  assert.equal(await g03.locator("[data-g03-misclosure]").getAttribute("data-g03-misclosure"), "0.0000");
  const prec = await g03.locator("[data-g03-precision]").getAttribute("data-g03-precision");
  assert.ok(prec === "Inf" || Number(prec) > 1e12, `Expected precision >= 1e12 for closed loop, got ${prec}`);
  await g03.getByLabel("Traverse leg 1 distance m", { exact: true }).fill("100.03");
  assert.equal(await g03.locator("[data-g03-misclosure]").getAttribute("data-g03-misclosure"), "0.0300");
  run.checks.push({ id: "G-03-bowditch-traverse-closure", pass: true });

  // G-04: GNSS/total-station quality flags & exchange persistence
  const g04 = panel.locator('[data-g04-panel="true"]');
  assert.equal(await g04.locator("[data-g04-accepted]").getAttribute("data-g04-accepted"), "2");
  assert.equal(await g04.locator("[data-g04-roundtrip]").getAttribute("data-g04-roundtrip"), "true");
  await g04.getByLabel("Maximum PDOP limit", { exact: true }).fill("1.2");
  assert.equal(await g04.locator("[data-g04-accepted]").getAttribute("data-g04-accepted"), "1");
  assert.equal(await g04.locator("[data-g04-roundtrip]").getAttribute("data-g04-roundtrip"), "true");
  run.checks.push({ id: "G-04-gnss-quality-roundtrip", pass: true });

  // G-05: COGO bearing/distance closure & Shoelace area
  const g05 = panel.locator('[data-g05-panel="true"]');
  assert.equal(await g05.locator("[data-g05-closed]").getAttribute("data-g05-closed"), "true");
  assert.equal(await g05.locator("[data-g05-area]").getAttribute("data-g05-area"), "1000.00");
  await g05.getByRole("button", { name: "Self-intersecting bowtie", exact: true }).click();
  assert.equal(await g05.locator("[data-g05-area]").getAttribute("data-g05-area"), "null");
  assert.match(await g05.innerText(), /Self-intersecting: true/);
  await g05.getByRole("button", { name: "Closed rectangle", exact: true }).click();
  assert.equal(await g05.locator("[data-g05-area]").getAttribute("data-g05-area"), "1000.00");
  run.checks.push({ id: "G-05-cogo-closure-shoelace", pass: true });

  // G-06: Constrained TIN respecting boundary, hole & breaklines
  const g06 = panel.locator('[data-g06-panel="true"]');
  assert.equal(await g06.locator("[data-g06-kept]").getAttribute("data-g06-kept"), "7");
  assert.equal(await g06.locator("[data-g06-breaklines]").getAttribute("data-g06-breaklines"), "true");
  await g06.getByRole("button", { name: "Drop triangle with breakline [0,4]", exact: true }).click();
  assert.equal(await g06.locator("[data-g06-kept]").getAttribute("data-g06-kept"), "5");
  assert.equal(await g06.locator("[data-g06-breaklines]").getAttribute("data-g06-breaklines"), "false");
  await g06.getByRole("button", { name: "Restore breakline [0,4]", exact: true }).click();
  assert.equal(await g06.locator("[data-g06-kept]").getAttribute("data-g06-kept"), "7");
  assert.equal(await g06.locator("[data-g06-breaklines]").getAttribute("data-g06-breaklines"), "true");
  run.checks.push({ id: "G-06-constrained-tin-holes-breaklines", pass: true });

  // G-07: Contours + barycentric spot elevation (inside TIN vs hole null)
  const g07 = panel.locator('[data-g07-panel="true"]');
  const segments = Number(await g07.locator("[data-g07-segments]").getAttribute("data-g07-segments"));
  assert.ok(segments > 0);
  const spotInside = await g07.locator("[data-g07-spot]").getAttribute("data-g07-spot");
  assert.ok(spotInside && spotInside !== "null");
  await g07.getByLabel("Spot query Y m", { exact: true }).fill("10");
  assert.equal(await g07.locator("[data-g07-spot]").getAttribute("data-g07-spot"), "null");
  assert.match(await g07.innerText(), /off-surface \/ inside hole \(null\)/);
  await g07.getByLabel("Spot query Y m", { exact: true }).fill("4");
  assert.equal(await g07.locator("[data-g07-spot]").getAttribute("data-g07-spot"), spotInside);
  run.checks.push({ id: "G-07-contours-spot-elevation", pass: true, segments, spotInside });

  await g05.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "01-module-g-01-to-07.png",
    "G-01..G-07: CRS/geoid, survey CSV, Bowditch closure, GNSS round-trip, COGO area, constrained TIN & spot contours",
  );

  // G-08: Streaming voxel point-cloud indexer
  const g08 = panel.locator('[data-g08-panel="true"]');
  const voxInitial = Number(await g08.locator("[data-g08-voxels]").getAttribute("data-g08-voxels"));
  assert.ok(voxInitial > 0);
  assert.match(await g08.innerText(), /Points: 48 · Chunks: 3.*Retained: 0/);
  await g08.getByRole("button", { name: "Mode: indexOnly (streamed)", exact: true }).click();
  assert.match(await g08.innerText(), /Retained: 48/);
  await g08.getByLabel("Voxel size m", { exact: true }).fill("2.0");
  const voxCoarse = Number(await g08.locator("[data-g08-voxels]").getAttribute("data-g08-voxels"));
  assert.ok(voxCoarse < voxInitial);
  run.checks.push({ id: "G-08-point-cloud-voxel-streaming", pass: true, voxInitial, voxCoarse });

  // G-09: Control registration RMSE & outlier exclusion
  const g09 = panel.locator('[data-g09-panel="true"]');
  assert.equal(await g09.locator("[data-g09-excluded]").getAttribute("data-g09-excluded"), "CP-BAD");
  assert.equal(await g09.locator("[data-g09-rmse]").getAttribute("data-g09-rmse"), "0.00000");
  await g09.getByLabel("Registration outlier threshold m", { exact: true }).fill("1.0");
  assert.equal(await g09.locator("[data-g09-excluded]").getAttribute("data-g09-excluded"), "");
  assert.ok(Number(await g09.locator("[data-g09-rmse]").getAttribute("data-g09-rmse")) > 0);
  await g09.getByLabel("Registration outlier threshold m", { exact: true }).fill("0.15");
  assert.equal(await g09.locator("[data-g09-excluded]").getAttribute("data-g09-excluded"), "CP-BAD");
  run.checks.push({ id: "G-09-control-registration-outliers", pass: true });

  // G-10: Scan-to-model region & uncertainty provenance
  const g10 = panel.locator('[data-g10-panel="true"]');
  assert.equal(await g10.locator("[data-g10-accepted]").getAttribute("data-g10-accepted"), "true");
  assert.match(await g10.innerText(), /from SCAN-2026-12-A/);
  await g10.getByLabel("Scan-to-model fit RMSE mm", { exact: true }).fill("7.5");
  assert.equal(await g10.locator("[data-g10-accepted]").getAttribute("data-g10-accepted"), "false");
  run.checks.push({ id: "G-10-scan-to-model-uncertainty", pass: true });

  // G-11: Drone GSD & GCP residual
  const g11 = panel.locator('[data-g11-panel="true"]');
  assert.equal(await g11.locator("[data-g11-gsd]").getAttribute("data-g11-gsd"), "1.64");
  assert.equal(await g11.locator("[data-g11-width]").getAttribute("data-g11-width"), "90.00");
  await g11.getByLabel("Drone flight altitude AGL m", { exact: true }).fill("120");
  assert.equal(await g11.locator("[data-g11-gsd]").getAttribute("data-g11-gsd"), "3.29");
  assert.equal(await g11.locator("[data-g11-width]").getAttribute("data-g11-width"), "180.00");
  run.checks.push({ id: "G-11-drone-gsd-gcp-traceability", pass: true });

  // G-12: GIS attribute & bbox spatial query
  const g12 = panel.locator('[data-g12-panel="true"]');
  assert.equal(await g12.locator("[data-g12-count]").getAttribute("data-g12-count"), "1");
  assert.equal(await g12.locator("[data-g12-ids]").getAttribute("data-g12-ids"), "GIS-101");
  await g12.getByRole("button", { name: "Layer: all", exact: true }).click();
  assert.equal(await g12.locator("[data-g12-count]").getAttribute("data-g12-count"), "2");
  assert.equal(await g12.locator("[data-g12-ids]").getAttribute("data-g12-ids"), "GIS-101,GIS-201");
  run.checks.push({ id: "G-12-gis-bbox-spatial-query", pass: true });

  // G-13: Stakeout export + independent readback parity
  const g13 = panel.locator('[data-g13-panel="true"]');
  assert.equal(await g13.locator("[data-g13-verified]").getAttribute("data-g13-verified"), "true");
  assert.equal(await g13.locator("[data-g13-unit]").getAttribute("data-g13-unit"), "m");
  await g13.getByRole("button", { name: "Export unit: mm", exact: true }).click();
  assert.equal(await g13.locator("[data-g13-verified]").getAttribute("data-g13-verified"), "true");
  assert.equal(await g13.locator("[data-g13-unit]").getAttribute("data-g13-unit"), "mm");
  await g13.getByRole("button", { name: "Simulate readback ID tamper", exact: true }).click();
  assert.equal(await g13.locator("[data-g13-verified]").getAttribute("data-g13-verified"), "false");
  await g13.getByRole("button", { name: "Restore clean export", exact: true }).click();
  assert.equal(await g13.locator("[data-g13-verified]").getAttribute("data-g13-verified"), "true");
  run.checks.push({ id: "G-13-stakeout-export-readback", pass: true });

  // G-14: Multi-epoch deformation vs registration noise
  const g14 = panel.locator('[data-g14-panel="true"]');
  assert.equal(await g14.locator("[data-g14-movement]").getAttribute("data-g14-movement"), "1");
  assert.equal(await g14.locator("[data-g14-threshold]").getAttribute("data-g14-threshold"), "0.0100");
  await g14.getByLabel("Deformation confidence k", { exact: true }).fill("5.0");
  assert.equal(await g14.locator("[data-g14-threshold]").getAttribute("data-g14-threshold"), "0.0250");
  assert.equal(await g14.locator("[data-g14-movement]").getAttribute("data-g14-movement"), "0");
  await g14.getByLabel("Deformation confidence k", { exact: true }).fill("2.0");
  assert.equal(await g14.locator("[data-g14-movement]").getAttribute("data-g14-movement"), "1");
  run.checks.push({ id: "G-14-deformation-vs-reg-noise", pass: true });

  await g10.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "02-module-g-08-to-14.png",
    "G-08..G-14: Point-cloud voxels, outlier registration, scan RMSE, drone GSD, GIS bbox, stakeout readback & deformation",
  );

  // Q-08 & X-05 sanity check in AdminVerificationPanel
  await admin.getByRole("button", { name: "Run engineering benchmarks", exact: true }).click();
  const bmReport = admin.locator('[data-benchmark-report="true"]');
  await bmReport.waitFor({ timeout: 10000 });
  assert.equal(await bmReport.getAttribute("data-benchmark-total"), "5");
  assert.equal(await bmReport.getAttribute("data-benchmark-passed"), "5");
  assert.equal(await bmReport.getAttribute("data-benchmark-failed"), "0");

  await admin.getByRole("button", { name: "Enqueue 3 batch jobs", exact: true }).click();
  await page.waitForTimeout(150);
  await admin.getByRole("button", { name: "Run next job", exact: true }).click();
  await page.waitForTimeout(150);
  const jobStatuses = await admin
    .locator("[data-batch-job]")
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-batch-status")));
  assert.deepEqual(jobStatuses, ["completed", "queued", "queued"]);
  await bmReport.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "03-admin-q08-x05-sanity.png",
    "Q-08 benchmarks (5/5 pass) & X-05 batch queue sanity inside AdminVerificationPanel",
  );
  run.checks.push({ id: "Q-08-and-X-05-admin-sanity", pass: true, jobStatuses });

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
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
  writeFileSync(join(scriptDir, "module-g-live.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(
    JSON.stringify(
      {
        result: evidence.result,
        failure: evidence.failure,
        runs: evidence.runs.map((r) => ({
          viewport: r.viewport.name,
          checks: r.checks.length,
          screenshots: r.screenshots.length,
        })),
        browserErrors: evidence.browserErrors.length,
      },
      null,
      2,
    ),
  );
}
