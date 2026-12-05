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
  schema: "xray.wave197.module-w-live/v1",
  rows: [
    "W-01",
    "W-02",
    "W-03",
    "W-04",
    "W-05",
    "W-06",
    "W-07",
    "W-08",
    "W-09",
    "W-10",
    "W-11",
    "W-12",
    "W-13",
    "W-14",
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

async function openModuleW(page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Administration", exact: true }).click();
  const admin = page.locator('[data-admin-verification-panel="true"]');
  await admin.waitFor({ timeout: 15000 });
  const hub = admin.locator('[data-discipline-hub="true"]');
  await hub.waitFor({ timeout: 15000 });
  await hub.locator('[data-discipline-tab="W"]').click();
  const panel = hub.locator('[data-whole-life-panel="true"]');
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
  const { admin, panel } = await openModuleW(page);

  // W-01: Energy modeling exchange (match vs discrepancy)
  const w01 = panel.locator('[data-w01-panel="true"]');
  assert.equal(await w01.locator("[data-w01-status]").getAttribute("data-w01-status"), "ok");
  assert.equal(await w01.locator("[data-w01-zones]").getAttribute("data-w01-zones"), "1");
  await w01.getByRole("button", { name: "Simulate zone mismatch", exact: true }).click();
  assert.equal(await w01.locator("[data-w01-status]").getAttribute("data-w01-status"), "mismatch");
  assert.match(await w01.innerText(), /Discrepancies: 2 \(windowAreaM2, uWindow\)/);
  await w01.getByRole("button", { name: "Load matching zone exchange", exact: true }).click();
  assert.equal(await w01.locator("[data-w01-status]").getAttribute("data-w01-status"), "ok");
  run.checks.push({ id: "W-01-energy-exchange-match-mismatch", pass: true });

  // W-02: Thermal & operational simulation EUI
  const w02 = panel.locator('[data-w02-panel="true"]');
  const initialEui = Number(await w02.locator("[data-w02-eui]").getAttribute("data-w02-eui"));
  assert.ok(Number.isFinite(initialEui) && initialEui > 0);
  await w02.getByLabel("Wall U-value", { exact: true }).fill("0.85");
  const updatedEui = Number(await w02.locator("[data-w02-eui]").getAttribute("data-w02-eui"));
  assert.ok(updatedEui > initialEui, `Expected EUI to rise with higher U-value (${initialEui} -> ${updatedEui})`);
  assert.match(await w02.innerText(), /Weather: Brisbane Airport RMY/);
  run.checks.push({ id: "W-02-thermal-eui", pass: true, initialEui, updatedEui });

  // W-03: Daylight factor (BRE Digest 310 <= 100%) & glare risk toggle
  const w03 = panel.locator('[data-w03-panel="true"]');
  const dfMatch = (await w03.innerText()).match(/DF (\d+\.\d+)%/);
  assert.ok(dfMatch, "Daylight factor percentage must be displayed");
  const dfPct = Number(dfMatch[1]);
  assert.ok(dfPct > 0 && dfPct <= 100, `BRE Digest 310 DF% must be <= 100%, got ${dfPct}`);
  assert.equal(await w03.locator("[data-w03-glare]").getAttribute("data-w03-glare"), "false");
  const luxLow = Number(await w03.locator("[data-w03-lux]").getAttribute("data-w03-lux"));
  await w03.getByLabel("External illuminance lux", { exact: true }).fill("60000");
  assert.equal(await w03.locator("[data-w03-glare]").getAttribute("data-w03-glare"), "true");
  const luxHigh = Number(await w03.locator("[data-w03-lux]").getAttribute("data-w03-lux"));
  assert.ok(luxHigh > luxLow && luxHigh > 2000);
  run.checks.push({ id: "W-03-daylight-glare-toggle", pass: true, dfPct, luxLow, luxHigh });

  // W-04: Natural ventilation ACH & target
  const w04 = panel.locator('[data-w04-panel="true"]');
  const initialLps = Number(await w04.locator("[data-w04-lps]").getAttribute("data-w04-lps"));
  assert.ok(initialLps > 180);
  assert.match(await w04.innerText(), /ACH.*vs target 180 L\/s/);
  await w04.getByLabel("Ventilation opening area m2", { exact: true }).fill("0.1");
  const reducedLps = Number(await w04.locator("[data-w04-lps]").getAttribute("data-w04-lps"));
  assert.ok(reducedLps < initialLps && reducedLps < 180);
  run.checks.push({ id: "W-04-natural-ventilation", pass: true, initialLps, reducedLps });

  // W-05: Sabine RT60 & declared model
  const w05 = panel.locator('[data-w05-panel="true"]');
  assert.equal(await w05.locator("[data-w05-rt60]").getAttribute("data-w05-rt60"), "0.84");
  assert.match(await w05.innerText(), /Sabine \+ ISO 3382-2:2008 \(international; draft model\) \(125-4000 Hz\)/);
  await w05.getByLabel("Acoustic mean alpha 500 Hz", { exact: true }).fill("0.44");
  assert.equal(await w05.locator("[data-w05-rt60]").getAttribute("data-w05-rt60"), "0.42");
  run.checks.push({ id: "W-05-acoustic-sabine-model", pass: true });

  // W-06: EN 15978:2011 A1-A3 + Module D credit kept separate
  const w06 = panel.locator('[data-w06-panel="true"]');
  const acTotal = Number(await w06.locator("[data-w06-ac-total]").getAttribute("data-w06-ac-total"));
  const moduleD = Number(await w06.locator("[data-w06-module-d]").getAttribute("data-w06-module-d"));
  assert.equal(acTotal, 5776);
  assert.equal(moduleD, -1496);
  assert.match(await w06.innerText(), /EN 15978:2011 international/);
  assert.match(await w06.innerText(), /Separate Module D credit: -1496\.0 kgCO2e/);
  assert.match(await w06.innerText(), /AusLCI \/ EPD Australasia S-P-04112 \(2025\)/);
  run.checks.push({ id: "W-06-embodied-carbon-epd-separate-d", pass: true, acTotal, moduleD });

  // W-07: Lifecycle NPV winner & discount rate toggle
  const w07 = panel.locator('[data-w07-panel="true"]');
  assert.equal(await w07.locator("[data-w07-winner]").getAttribute("data-w07-winner"), "OPT-STEEL");
  await w07.getByLabel("LCC discount rate pct", { exact: true }).fill("20");
  assert.equal(await w07.locator("[data-w07-winner]").getAttribute("data-w07-winner"), "OPT-TIMBER");
  run.checks.push({ id: "W-07-lifecycle-npv-discount-toggle", pass: true });

  await w05.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "01-module-w-01-to-07.png",
    "W-01..W-07: Energy exchange, thermal EUI, daylight glare, ventilation, Sabine acoustics, EN 15978:2011 separate D & LCC NPV",
  );

  // W-08: Circularity & material reuse mass
  const w08 = panel.locator('[data-w08-panel="true"]');
  const reusableKg = Number(await w08.locator("[data-w08-reusable-kg]").getAttribute("data-w08-reusable-kg"));
  assert.equal(reusableKg, 6177.6);
  assert.match(await w08.innerText(), /Avoided carbon:/);
  run.checks.push({ id: "W-08-circularity-reuse-mass", pass: true, reusableKg });

  // W-09: Water consumption & reuse mass balance
  const w09 = panel.locator('[data-w09-panel="true"]');
  const mainsInitial = Number(await w09.locator("[data-w09-mains]").getAttribute("data-w09-mains"));
  assert.match(await w09.innerText(), /Balanced: true/);
  await w09.getByLabel("Rainwater catchment m2", { exact: true }).fill("50");
  const mainsSmallerCatchment = Number(await w09.locator("[data-w09-mains]").getAttribute("data-w09-mains"));
  assert.ok(mainsSmallerCatchment > mainsInitial);
  assert.match(await w09.innerText(), /Balanced: true/);
  run.checks.push({ id: "W-09-water-mass-balance", pass: true, mainsInitial, mainsSmallerCatchment });

  // W-10: Climate resilience horizon freeboard
  const w10 = panel.locator('[data-w10-panel="true"]');
  assert.equal(await w10.locator("[data-w10-freeboard]").getAttribute("data-w10-freeboard"), "0.69");
  assert.match(await w10.innerText(), /SSP2-4\.5-2050 \(IPCC AR6 Regional Atlas\)/);
  await w10.getByRole("button", { name: "Horizon 2090", exact: true }).click();
  assert.equal(await w10.locator("[data-w10-freeboard]").getAttribute("data-w10-freeboard"), "0.13");
  assert.match(await w10.innerText(), /SSP5-8\.5-2090 \(IPCC AR6 Regional Atlas\)/);
  run.checks.push({ id: "W-10-climate-resilience-horizon", pass: true });

  // W-11: Design risk register unresolved-assumptions blocking mitigated
  const w11 = panel.locator('[data-w11-panel="true"]');
  assert.equal(await w11.locator("[data-w11-blocked]").getAttribute("data-w11-blocked"), "RSK-01");
  assert.match(await w11.innerText(), /Max inherent score: 12/);
  run.checks.push({ id: "W-11-risk-register-blocked-mitigation", pass: true });

  // W-12: Hazard & emergency planning professional review gating
  const w12 = panel.locator('[data-w12-panel="true"]');
  assert.equal(await w12.locator("[data-w12-review-status]").getAttribute("data-w12-review-status"), "1/2");
  assert.match(await w12.innerText(), /Reviewed proposals: 1, Draft unreviewed: 1/);
  run.checks.push({ id: "W-12-emergency-review-gating", pass: true });

  // W-13: Performance targets & attributable measured/calculated dashboard
  const w13 = panel.locator('[data-w13-panel="true"]');
  assert.equal(await w13.locator("[data-w13-within-count]").getAttribute("data-w13-within-count"), "2");
  assert.match(await w13.innerText(), /calculated \[W-02 Thermal Simulation \(TMY2025\)\]/);
  assert.match(await w13.innerText(), /measured \[Sub-meter pulse telemetry log Q4\]/);
  run.checks.push({ id: "W-13-performance-targets-attributable", pass: true });

  // W-14: As-designed vs in-use revision mismatch refusal & matched comparison
  const w14 = panel.locator('[data-w14-panel="true"]');
  assert.equal(await w14.locator("[data-w14-status]").getAttribute("data-w14-status"), "revision-mismatch");
  assert.match(await w14.innerText(), /does not match design model revision "MOD-01@R2"/);
  await w14.getByRole("button", { name: "Compare R2 evidence (matched)", exact: true }).click();
  assert.equal(await w14.locator("[data-w14-status]").getAttribute("data-w14-status"), "matched");
  assert.match(await w14.innerText(), /Matched MOD-01@R2 \(2026-Q4\): EUI gap \+4\.3 kWh\/m²\/yr, Water gap \+8\.0 kL\/yr/);
  run.checks.push({ id: "W-14-as-designed-vs-in-use-revision", pass: true });

  await w10.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "02-module-w-08-to-14.png",
    "W-08..W-14: Circularity, water balance, 2090 climate horizon, risk blocks, emergency review, attributable targets & R2 delta",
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
  writeFileSync(join(scriptDir, "module-w-live.json"), JSON.stringify(evidence, null, 2) + "\n");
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
