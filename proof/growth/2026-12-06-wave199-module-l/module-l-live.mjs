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
  schema: "xray.wave199.module-l-live/v1",
  rows: [
    "L-01",
    "L-02",
    "L-03",
    "L-04",
    "L-05",
    "L-06",
    "L-07",
    "L-08",
    "L-09",
    "L-10",
    "L-11",
    "L-12",
    "L-13",
    "L-14",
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

async function openModuleL(page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Administration", exact: true }).click();
  const admin = page.locator('[data-admin-verification-panel="true"]');
  await admin.waitFor({ timeout: 15000 });
  const hub = admin.locator('[data-discipline-hub="true"]');
  await hub.waitFor({ timeout: 15000 });
  await hub.locator('[data-discipline-tab="L"]').click();
  const panel = hub.locator('[data-landscape-design-panel="true"]');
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
  const { admin, panel } = await openModuleL(page);

  // L-01: Setback encroachment + design & issue sheet visibility
  const l01 = panel.locator('[data-l01-panel="true"]');
  const l01Result = l01.locator('[data-l01-result="true"]');
  assert.equal(await l01Result.getAttribute("data-l01-within"), "true");
  assert.equal(await l01Result.getAttribute("data-l01-out-of-lot"), "false");
  assert.equal(await l01.locator("[data-l01-design-sheet]").getAttribute("data-l01-design-sheet"), "true");
  assert.equal(await l01.locator("[data-l01-issue-sheet]").getAttribute("data-l01-issue-sheet"), "true");
  await l01.getByLabel("Footprint max X (m)", { exact: true }).fill("19.0");
  assert.equal(await l01Result.getAttribute("data-l01-out-of-lot"), "true");
  await l01.getByLabel("Footprint max X (m)", { exact: true }).fill("17.0");
  assert.equal(await l01Result.getAttribute("data-l01-within"), "false");
  assert.equal(await l01Result.getAttribute("data-l01-out-of-lot"), "false");
  run.checks.push({ id: "L-01-setback-encroachment-and-sheets", pass: true });

  // L-02: Grading slope & Rational runoff
  const l02 = panel.locator('[data-l02-panel="true"]');
  const l02Status = l02.locator("[data-l02-slope]");
  assert.equal(await l02Status.getAttribute("data-l02-slope"), "1.50");
  assert.equal(await l02Status.getAttribute("data-l02-ponding"), "false");
  assert.equal(await l02Status.getAttribute("data-l02-runoff"), "6.09");
  await l02.getByLabel("Grading high point (m)", { exact: true }).fill("12.2");
  assert.equal(await l02Status.getAttribute("data-l02-slope"), "0.50");
  assert.equal(await l02Status.getAttribute("data-l02-ponding"), "true");
  run.checks.push({ id: "L-02-grading-slope-rational-runoff", pass: true });

  // L-03: Grid cut/fill earthworks reconciliation
  const l03 = panel.locator('[data-l03-panel="true"]');
  const l03Status = l03.locator("[data-l03-cut]");
  assert.equal(await l03Status.getAttribute("data-l03-cut"), "17.50");
  assert.equal(await l03Status.getAttribute("data-l03-fill"), "17.50");
  assert.equal(await l03Status.getAttribute("data-l03-bulked"), "21.00");
  await l03.getByLabel("Earthworks swell factor", { exact: true }).fill("1.3");
  assert.equal(await l03Status.getAttribute("data-l03-bulked"), "22.75");
  await l03.getByLabel("Proposed cell [0][0] (m)", { exact: true }).fill("10.7");
  assert.equal(await l03Status.getAttribute("data-l03-fill"), "22.50");
  run.checks.push({ id: "L-03-grid-cut-fill-reconciliation", pass: true });

  // L-04: Planting schedule counts, spacing, maturity rollup
  const l04 = panel.locator('[data-l04-panel="true"]');
  const triCount = Number(await l04.locator("[data-l04-total]").getAttribute("data-l04-total"));
  assert.ok(triCount > 216);
  await l04.getByLabel("Planting layout", { exact: true }).selectOption("square");
  assert.equal(await l04.locator("[data-l04-total]").getAttribute("data-l04-total"), "216");
  assert.match(await l04.innerText(), /Lomandra longifolia 'Tanika'.*0\.6 m.*140mm pot/);
  run.checks.push({ id: "L-04-planting-schedule-rollup", pass: true, triCount, squareCount: 216 });

  // L-05: Irrigation demand, head & pressure
  const l05 = panel.locator('[data-l05-panel="true"]');
  const l05Status = l05.locator("[data-l05-flow]");
  assert.equal(await l05Status.getAttribute("data-l05-flow"), "32.50");
  assert.equal(await l05Status.getAttribute("data-l05-pressure-ok"), "true");
  assert.equal(await l05Status.getAttribute("data-l05-capacity-ok"), "true");
  await l05.getByLabel("Irrigation supply pressure (kPa)", { exact: true }).fill("280");
  assert.equal(await l05Status.getAttribute("data-l05-pressure-ok"), "false");
  run.checks.push({ id: "L-05-irrigation-hydraulics", pass: true });

  // L-06: Hardscape running vs stack bond cuts & net area
  const l06 = panel.locator('[data-l06-panel="true"]');
  const l06Status = l06.locator("[data-l06-full]");
  assert.equal(await l06Status.getAttribute("data-l06-net"), "3.78");
  const runningCuts = Number(await l06Status.getAttribute("data-l06-cut"));
  assert.ok(runningCuts > 0);
  await l06.getByLabel("Paving pattern", { exact: true }).selectOption("stack");
  assert.equal(await l06Status.getAttribute("data-l06-full"), "42");
  assert.equal(await l06Status.getAttribute("data-l06-cut"), "0");
  await l06.getByLabel("Paving pattern", { exact: true }).selectOption("running");
  assert.equal(Number(await l06Status.getAttribute("data-l06-cut")), runningCuts);
  run.checks.push({ id: "L-06-hardscape-running-vs-stack", pass: true, runningCuts });

  // L-07: Retaining wall height change updating quantities + SVG section profile
  const l07 = panel.locator('[data-l07-panel="true"]');
  const l07Wrap = l07.locator("[data-l07-height]");
  assert.equal(await l07Wrap.getAttribute("data-l07-height"), "1.80");
  assert.equal(await l07Wrap.getAttribute("data-l07-total-vol"), "11.69");
  const svgRectHeightBefore = await l07.locator("svg rect").nth(1).getAttribute("height");
  await l07.getByLabel("Retaining wall top elevation (m)", { exact: true }).fill("12.4");
  assert.equal(await l07Wrap.getAttribute("data-l07-height"), "2.40");
  assert.equal(await l07Wrap.getAttribute("data-l07-total-vol"), "13.79");
  const svgRectHeightAfter = await l07.locator("svg rect").nth(1).getAttribute("height");
  assert.notEqual(svgRectHeightAfter, svgRectHeightBefore);
  assert.match((await l07.locator("svg").textContent()) ?? "", /Top 12\.40 m/);
  run.checks.push({ id: "L-07-retaining-wall-quantities-svg", pass: true });

  await l05.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "01-module-l-01-to-07.png",
    "L-01..L-07: Setbacks, grading, earthworks, planting, irrigation, running paving & retaining wall SVG section",
  );

  // L-08: Accessible path criteria switching AS 1428.1:2021 (1:14) vs ISO 21542:2021 (1:12) + kinds
  const l08 = panel.locator('[data-l08-panel="true"]');
  const l08Status = l08.locator("[data-l08-criteria]");
  assert.equal(await l08Status.getAttribute("data-l08-criteria"), "AS-1428.1-2021-AU");
  assert.equal(await l08Status.getAttribute("data-l08-within"), "false");
  assert.match(await l08.innerText(), /AS 1428\.1:2021 \(Australia\)/);
  await l08.getByLabel("Accessible criteria preset", { exact: true }).selectOption("ISO-21542-2021-INT");
  assert.equal(await l08Status.getAttribute("data-l08-criteria"), "ISO-21542-2021-INT");
  assert.equal(await l08Status.getAttribute("data-l08-within"), "true");
  assert.match(await l08.innerText(), /ISO 21542:2021 \(international\)/);
  await l08.getByLabel("Accessible segment kind", { exact: true }).selectOption("walkway");
  assert.equal(await l08Status.getAttribute("data-l08-within"), "false");
  await l08.getByLabel("Accessible segment kind", { exact: true }).selectOption("landing");
  assert.equal(await l08Status.getAttribute("data-l08-within"), "false");
  await l08.getByLabel("Accessible segment kind", { exact: true }).selectOption("ramp");
  run.checks.push({ id: "L-08-accessible-criteria-au-iso", pass: true });

  // L-09: Street furniture & lighting schedule reconciliation
  const l09 = panel.locator('[data-l09-panel="true"]');
  const l09Status = l09.locator("[data-l09-reconciled]");
  assert.equal(await l09Status.getAttribute("data-l09-reconciled"), "true");
  assert.equal(await l09Status.getAttribute("data-l09-watts"), "80");
  await l09.getByRole("button", { name: "Add unscheduled bollard", exact: true }).click();
  assert.equal(await l09Status.getAttribute("data-l09-reconciled"), "false");
  assert.match(await l09.innerText(), /Unscheduled: BOL-99/);
  run.checks.push({ id: "L-09-street-furniture-schedule", pass: true });

  // L-10: Arboriculture AS 4970:2009 (Australia) 12*DBH TPZ & decision history
  const l10 = panel.locator('[data-l10-panel="true"]');
  const l10Wrap = l10.locator("[data-l10-tpz]");
  assert.equal(await l10Wrap.getAttribute("data-l10-tpz"), "7.80");
  assert.equal(await l10Wrap.getAttribute("data-l10-encroached"), "true");
  assert.match(await l10.innerText(), /AS 4970:2009 \(Australia\)/);
  assert.match(await l10.innerText(), /2026-10-14: Retain; install protective fencing outside TPZ \(M\. Chen\)/);
  await l10.getByLabel("Nearest works distance (m)", { exact: true }).fill("8.5");
  assert.equal(await l10Wrap.getAttribute("data-l10-encroached"), "false");
  run.checks.push({ id: "L-10-arboriculture-tpz-history", pass: true });

  // L-11: Sediment & WSUD staging assumptions
  const l11 = panel.locator('[data-l11-panel="true"]');
  const l11Status = l11.locator("[data-l11-basin]");
  assert.equal(await l11Status.getAttribute("data-l11-basin"), "504.0");
  assert.equal(await l11Status.getAttribute("data-l11-wsud"), "154.0");
  await l11.getByLabel("Erosion stage", { exact: true }).selectOption("stabilised-landscape");
  assert.equal(await l11Status.getAttribute("data-l11-basin"), "346.5");
  run.checks.push({ id: "L-11-sediment-wsud-staging", pass: true });

  // L-12: Playground clearances
  const l12 = panel.locator('[data-l12-panel="true"]');
  const l12Wrap = l12.locator("[data-l12-all-within]");
  assert.equal(await l12Wrap.getAttribute("data-l12-all-within"), "false");
  assert.equal(await l12Wrap.getAttribute("data-l12-deficits"), "1");
  await l12.getByLabel("Swing actual clearance (m)", { exact: true }).fill("2.4");
  assert.equal(await l12Wrap.getAttribute("data-l12-all-within"), "true");
  assert.equal(await l12Wrap.getAttribute("data-l12-deficits"), "0");
  run.checks.push({ id: "L-12-playground-clearances", pass: true });

  // L-13: Habitat & biodiversity schedule
  const l13 = panel.locator('[data-l13-panel="true"]');
  const l13Status = l13.locator("[data-l13-total-ha]");
  assert.equal(await l13Status.getAttribute("data-l13-total-ha"), "3.60");
  assert.equal(await l13Status.getAttribute("data-l13-habitat-ha"), "2.735");
  assert.match(await l13.innerText(), /BAM 2020 \(NSW, Australia\)/);
  await l13.getByLabel("Habitat patch 1 area (ha)", { exact: true }).fill("3.0");
  assert.equal(await l13Status.getAttribute("data-l13-total-ha"), "4.10");
  assert.equal(await l13Status.getAttribute("data-l13-habitat-ha"), "3.095");
  run.checks.push({ id: "L-13-habitat-biodiversity-schedule", pass: true });

  // L-14: Landscape maintenance handover linked to installed assets
  const l14 = panel.locator('[data-l14-panel="true"]');
  const l14Status = l14.locator("[data-l14-complete]");
  assert.equal(await l14Status.getAttribute("data-l14-complete"), "false");
  assert.equal(await l14Status.getAttribute("data-l14-uncovered"), "IRR-ZONE-2");
  await l14.getByRole("button", { name: "Link IRR-ZONE-2 warranty record", exact: true }).click();
  assert.equal(await l14Status.getAttribute("data-l14-complete"), "true");
  assert.equal(await l14Status.getAttribute("data-l14-uncovered"), "");
  assert.match(await l14.innerText(), /Covered assets: 3\/3/);
  run.checks.push({ id: "L-14-maintenance-handover-assets", pass: true });

  await l10.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "02-module-l-08-to-14.png",
    "L-08..L-14: Accessible ISO/AU presets, furniture, TPZ AS 4970:2009, WSUD staging, playground, habitat & handover",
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
  writeFileSync(join(scriptDir, "module-l-live.json"), JSON.stringify(evidence, null, 2) + "\n");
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
