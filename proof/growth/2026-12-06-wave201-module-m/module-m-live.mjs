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
  schema: "xray.wave201.module-m-live/v1",
  rows: [
    "M-01",
    "M-02",
    "M-03",
    "M-04",
    "M-05",
    "M-06",
    "M-07",
    "M-08",
    "M-09",
    "M-10",
    "M-11",
    "M-12",
    "M-13",
    "M-14",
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

async function openModuleM(page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Administration", exact: true }).click();
  const admin = page.locator('[data-admin-verification-panel="true"]');
  await admin.waitFor({ timeout: 15000 });
  const hub = admin.locator('[data-discipline-hub="true"]');
  await hub.waitFor({ timeout: 15000 });
  await hub.locator('[data-discipline-tab="M"]').click();
  const panel = hub.locator('[data-manufacturing-cad-panel="true"]');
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
  const { admin, panel } = await openModuleM(page);

  // M-01: Parametric plate valid vs hole & corner-fillet failures
  const m01 = panel.locator('[data-m01-panel="true"]');
  assert.equal(await m01.locator("[data-m01-ok]").getAttribute("data-m01-ok"), "true");
  await m01.getByRole("button", { name: "Trigger hole failure", exact: true }).click();
  assert.equal(await m01.locator("[data-m01-ok]").getAttribute("data-m01-ok"), "false");
  assert.match(await m01.innerText(), /failed \(through-hole\)/);
  await m01.getByLabel("Parametric hole diameter mm", { exact: true }).fill("24");
  await m01.getByLabel("Parametric fillet radius mm", { exact: true }).fill("60");
  assert.equal(await m01.locator("[data-m01-ok]").getAttribute("data-m01-ok"), "false");
  assert.match(await m01.innerText(), /failed \(corner-fillet\)/);
  await m01.getByRole("button", { name: "Restore valid plate", exact: true }).click();
  assert.equal(await m01.locator("[data-m01-ok]").getAttribute("data-m01-ok"), "true");
  run.checks.push({ id: "M-01-parametric-plate-features", pass: true });

  // M-02: Assembly slide AABB collision vs Euclidean clearance
  const m02 = panel.locator('[data-m02-panel="true"]');
  assert.equal(await m02.locator("[data-m02-colliding]").getAttribute("data-m02-colliding"), "false");
  assert.equal(await m02.locator("[data-m02-clearance]").getAttribute("data-m02-clearance"), "30.000");
  await m02.getByRole("button", { name: "Test collision (40 mm)", exact: true }).click();
  assert.equal(await m02.locator("[data-m02-colliding]").getAttribute("data-m02-colliding"), "true");
  assert.equal(await m02.locator("[data-m02-clearance]").getAttribute("data-m02-clearance"), "0.000");
  await m02.getByRole("button", { name: "Test clearance (110 mm)", exact: true }).click();
  assert.equal(await m02.locator("[data-m02-colliding]").getAttribute("data-m02-colliding"), "false");
  assert.equal(await m02.locator("[data-m02-clearance]").getAttribute("data-m02-clearance"), "30.000");
  run.checks.push({ id: "M-02-assembly-aabb-clearance", pass: true });

  // M-03: GD&T datum/feature binding validation
  const m03 = panel.locator('[data-m03-panel="true"]');
  assert.equal(await m03.locator("[data-m03-valid]").getAttribute("data-m03-valid"), "true");
  await m03.getByRole("button", { name: "Inject invalid datum binding", exact: true }).click();
  assert.equal(await m03.locator("[data-m03-valid]").getAttribute("data-m03-valid"), "false");
  await m03.getByRole("button", { name: "Use valid GD&T bindings", exact: true }).click();
  assert.equal(await m03.locator("[data-m03-valid]").getAttribute("data-m03-valid"), "true");
  run.checks.push({ id: "M-03-gdt-datum-validation", pass: true });

  // M-04: Sheet-metal bend allowance & flat pattern length (90° & obtuse 135°)
  const m04 = panel.locator('[data-m04-panel="true"]');
  const flat90 = await m04.locator("[data-m04-flat]").getAttribute("data-m04-flat");
  assert.ok(Number(flat90) > 90);
  await m04.getByRole("button", { name: "Obtuse 135°", exact: true }).click();
  const flat135 = await m04.locator("[data-m04-flat]").getAttribute("data-m04-flat");
  assert.notEqual(flat135, flat90);
  await m04.getByRole("button", { name: "90°", exact: true }).click();
  assert.equal(await m04.locator("[data-m04-flat]").getAttribute("data-m04-flat"), flat90);
  run.checks.push({ id: "M-04-sheet-metal-flat-pattern", pass: true, flat90, flat135 });

  // M-05: Weldment mitre cut-list consolidated BOM
  const m05 = panel.locator('[data-m05-panel="true"]');
  const baseTotal = Number(await m05.locator("[data-m05-total]").getAttribute("data-m05-total"));
  assert.match(await m05.innerText(), /Members: 3 · BOM groups: 2/);
  await m05.getByRole("button", { name: "Add matching brace", exact: true }).click();
  const addedTotal = Number(await m05.locator("[data-m05-total]").getAttribute("data-m05-total"));
  assert.ok(addedTotal > baseTotal);
  assert.match(await m05.innerText(), /Members: 4 · BOM groups: 2/);
  run.checks.push({ id: "M-05-weldment-mitre-cut-list", pass: true, baseTotal, addedTotal });

  // M-06: Joinery cabinet panel, edge tape, hardware & 32 mm drilling BOM
  const m06 = panel.locator('[data-m06-panel="true"]');
  assert.equal(await m06.locator("[data-m06-panels]").getAttribute("data-m06-panels"), "10");
  assert.match(await m06.innerText(), /Hinges: 6 · Shelf pins: 12 · 32 mm drill holes:/);
  await m06.getByLabel("Cabinet shelf count", { exact: true }).fill("4");
  assert.equal(await m06.locator("[data-m06-panels]").getAttribute("data-m06-panels"), "11");
  assert.match(await m06.innerText(), /Shelf pins: 16/);
  run.checks.push({ id: "M-06-cabinet-joinery-32mm-bom", pass: true });

  // M-07: Variant BOM filtering
  const m07 = panel.locator('[data-m07-panel="true"]');
  assert.equal(await m07.locator("[data-m07-lines]").getAttribute("data-m07-lines"), "4");
  assert.match(await m07.innerText(), /PN-FINISH-GALV.*PN-DRIVE-AUTO/);
  await m07.getByLabel("BOM finish option", { exact: true }).selectOption("powder");
  await m07.getByLabel("BOM drive option", { exact: true }).selectOption("manual");
  assert.equal(await m07.locator("[data-m07-lines]").getAttribute("data-m07-lines"), "4");
  assert.match(await m07.innerText(), /PN-FINISH-POWDER.*PN-DRIVE-MANUAL/);
  assert.doesNotMatch(await m07.innerText(), /PN-FINISH-GALV/);
  run.checks.push({ id: "M-07-variant-bom-filtering", pass: true });

  await m05.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "01-module-m-01-to-07.png",
    "M-01..M-07: Parametric plate, assembly clearance, GD&T, sheet metal, weldments, cabinet 32mm BOM & variant BOM",
  );

  // M-08: Multi-sheet grain-locked nesting with kerf & remnants
  const m08 = panel.locator('[data-m08-panel="true"]');
  const initialYield = Number(await m08.locator("[data-m08-yield]").getAttribute("data-m08-yield"));
  const initialSheets = Number(await m08.locator("[data-m08-sheets]").getAttribute("data-m08-sheets"));
  assert.ok(initialYield > 0 && initialYield < 100);
  assert.equal(await m08.locator("tbody tr").count(), 4);
  const kerfBeforeMatch = (await m08.innerText()).match(/Kerf:\s*(\d+)\s*mm/);
  await m08.getByLabel("Nesting kerf mm", { exact: true }).fill("12");
  const kerfAfterMatch = (await m08.innerText()).match(/Kerf:\s*(\d+)\s*mm/);
  assert.ok(kerfBeforeMatch && kerfAfterMatch && kerfAfterMatch[1] !== kerfBeforeMatch[1]);
  await m08.getByLabel("Nesting kerf mm", { exact: true }).fill("150");
  const multiSheets = Number(await m08.locator("[data-m08-sheets]").getAttribute("data-m08-sheets"));
  const updatedYield = Number(await m08.locator("[data-m08-yield]").getAttribute("data-m08-yield"));
  assert.ok(multiSheets > initialSheets && updatedYield < initialYield);
  run.checks.push({ id: "M-08-grain-locked-nesting", pass: true, initialSheets, multiSheets, initialYield, updatedYield });

  // M-09: Fanuc G-code post & independent simulator collision/feed/machineId verification
  const m09 = panel.locator('[data-m09-panel="true"]');
  assert.equal(await m09.locator("[data-m09-ok]").getAttribute("data-m09-ok"), "true");
  assert.match(await m09.innerText(), /Machine ID: HAAS-VF2-01/);
  await m09.getByRole("button", { name: "Inject rapid plunge (Z < safeZ)", exact: true }).click();
  assert.equal(await m09.locator("[data-m09-ok]").getAttribute("data-m09-ok"), "false");
  await m09.locator("[data-m09-violations]").waitFor({ timeout: 5000 });
  await m09.getByRole("button", { name: "Restore safe rapid height", exact: true }).click();
  assert.equal(await m09.locator("[data-m09-ok]").getAttribute("data-m09-ok"), "true");
  run.checks.push({ id: "M-09-fanuc-cam-independent-sim", pass: true });

  // M-10: Additive build orientation (flat-XY vs upright-Z) & wall/overhang prep
  const m10 = panel.locator('[data-m10-panel="true"]');
  assert.equal(await m10.locator("[data-m10-fits]").getAttribute("data-m10-fits"), "false");
  assert.match(await m10.innerText(), /Supports required: true/);
  await m10.getByLabel("Additive build orientation", { exact: true }).selectOption("upright-Z");
  assert.equal(await m10.locator("[data-m10-fits]").getAttribute("data-m10-fits"), "true");
  await m10.getByLabel("Additive min wall mm", { exact: true }).fill("0.8");
  assert.match(await m10.innerText(), /Wall ok: false/);
  await m10.getByLabel("Additive min wall mm", { exact: true }).fill("1.5");
  assert.match(await m10.innerText(), /Wall ok: true/);
  run.checks.push({ id: "M-10-additive-orientation-wall-prep", pass: true });

  // M-11: 3-2-1 fixture locator triangle & clamp clearance
  const m11 = panel.locator('[data-m11-panel="true"]');
  assert.equal(await m11.locator("[data-m11-ok]").getAttribute("data-m11-ok"), "true");
  await m11.getByRole("button", { name: "Test collinear datum points", exact: true }).click();
  assert.equal(await m11.locator("[data-m11-ok]").getAttribute("data-m11-ok"), "false");
  assert.match(await m11.innerText(), /Datum triangle area: 0\.0 mm²/);
  await m11.getByRole("button", { name: "Restore non-collinear locators", exact: true }).click();
  assert.equal(await m11.locator("[data-m11-ok]").getAttribute("data-m11-ok"), "true");
  run.checks.push({ id: "M-11-fixture-321-clearances", pass: true });

  // M-12: Weld map WPS/NDT/heat-number serial release gate
  const m12 = panel.locator('[data-m12-panel="true"]');
  assert.equal(await m12.locator("[data-m12-release]").getAttribute("data-m12-release"), "true");
  await m12.getByRole("button", { name: "Flag W-02 UT rejected", exact: true }).click();
  assert.equal(await m12.locator("[data-m12-release]").getAttribute("data-m12-release"), "false");
  assert.match(await m12.innerText(), /Rejected: W-02/);
  await m12.getByRole("button", { name: "Mark W-02 UT accepted", exact: true }).click();
  assert.equal(await m12.locator("[data-m12-release]").getAttribute("data-m12-release"), "true");
  run.checks.push({ id: "M-12-weld-map-ndt-gate", pass: true });

  // M-13: CMM metrology nominal vs measured tolerance check
  const m13 = panel.locator('[data-m13-panel="true"]');
  assert.equal(await m13.locator("[data-m13-passed]").getAttribute("data-m13-passed"), "true");
  await m13.getByLabel("Measured bore mm", { exact: true }).fill("25.045");
  assert.equal(await m13.locator("[data-m13-passed]").getAttribute("data-m13-passed"), "false");
  assert.match(await m13.innerText(), /Pass count: 1\/2/);
  await m13.getByLabel("Measured bore mm", { exact: true }).fill("25.018");
  assert.equal(await m13.locator("[data-m13-passed]").getAttribute("data-m13-passed"), "true");
  run.checks.push({ id: "M-13-cmm-metrology-tolerances", pass: true });

  // M-14: Frozen SHA-256 ECO release reproducibility across working draft changes
  const m14 = panel.locator('[data-m14-panel="true"]');
  assert.equal(await m14.locator("[data-m14-rev]").getAttribute("data-m14-rev"), "Rev A");
  assert.equal(await m14.locator("[data-m14-valid]").getAttribute("data-m14-valid"), "true");
  const digestA = await m14.locator("[data-m14-digest]").getAttribute("data-m14-digest");
  assert.ok(digestA && digestA.length === 64);
  await m14.getByLabel("Working draft revision", { exact: true }).fill("Rev C");
  assert.equal(await m14.locator("[data-m14-rev]").getAttribute("data-m14-rev"), "Rev A");
  assert.equal(await m14.locator("[data-m14-digest]").getAttribute("data-m14-digest"), digestA);
  await m14.getByRole("button", { name: "Release snapshot", exact: true }).click();
  assert.equal(await m14.locator("[data-m14-rev]").getAttribute("data-m14-rev"), "Rev C");
  assert.equal(await m14.locator("[data-m14-valid]").getAttribute("data-m14-valid"), "true");
  const digestC = await m14.locator("[data-m14-digest]").getAttribute("data-m14-digest");
  assert.ok(digestC && digestC.length === 64 && digestC !== digestA);
  run.checks.push({ id: "M-14-frozen-eco-release-sha256", pass: true });

  await m10.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "02-module-m-08-to-14.png",
    "M-08..M-14: Nesting, Fanuc CAM simulator, upright-Z additive, 3-2-1 fixture, weld NDT, metrology & ECO release",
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
  writeFileSync(join(scriptDir, "module-m-live.json"), JSON.stringify(evidence, null, 2) + "\n");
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
