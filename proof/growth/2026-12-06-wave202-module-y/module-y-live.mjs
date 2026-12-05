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
  schema: "xray.wave202.module-y-live/v1",
  rows: [
    "Y-01",
    "Y-02",
    "Y-03",
    "Y-04",
    "Y-05",
    "Y-06",
    "Y-07",
    "Y-08",
    "Y-09",
    "Y-10",
    "Y-11",
    "Y-12",
    "Y-13",
    "Y-14",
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

async function openModuleY(page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Administration", exact: true }).click();
  const admin = page.locator('[data-admin-verification-panel="true"]');
  await admin.waitFor({ timeout: 15000 });
  const hub = admin.locator('[data-discipline-hub="true"]');
  await hub.waitFor({ timeout: 15000 });
  await hub.locator('[data-discipline-tab="Y"]').click();
  const panel = hub.locator('[data-specialist-assets-panel="true"]');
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

  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
  const { admin, panel } = await openModuleY(page);

  // Y-01: Road alignment corridor cut/fill with zero-crossing interpolation
  const y01 = panel.locator('[data-y01-panel="true"]');
  const initialCut = Number(await y01.locator("[data-y01-cut]").getAttribute("data-y01-cut"));
  const initialFill = Number(await y01.locator("[data-y01-fill]").getAttribute("data-y01-fill"));
  assert.ok(initialCut > 0 && initialFill > 0);
  await y01.getByLabel("Y-01 mid-station cut fill depth m", { exact: true }).fill("1.8");
  const allCut = Number(await y01.locator("[data-y01-cut]").getAttribute("data-y01-cut"));
  const allFill = Number(await y01.locator("[data-y01-fill]").getAttribute("data-y01-fill"));
  assert.ok(allCut > initialCut && allFill < initialFill);
  await y01.getByLabel("Y-01 mid-station cut fill depth m", { exact: true }).fill("-1.2");
  run.checks.push({ id: "Y-01-road-alignment-corridor", pass: true, initialCut, initialFill, allCut, allFill });

  // Y-02: Heavy vehicle swept path (unified centerline radius & steer lock check)
  const y02 = panel.locator('[data-y02-panel="true"]');
  assert.equal(await y02.locator("[data-y02-steer-ok]").getAttribute("data-y02-steer-ok"), "true");
  const sweptWidth14 = Number(await y02.locator("[data-y02-swept-width]").getAttribute("data-y02-swept-width"));
  await y02.getByLabel("Y-02 rear axle radius m", { exact: true }).fill("8");
  assert.equal(await y02.locator("[data-y02-steer-ok]").getAttribute("data-y02-steer-ok"), "false");
  const sweptWidth8 = Number(await y02.locator("[data-y02-swept-width]").getAttribute("data-y02-swept-width"));
  assert.ok(sweptWidth8 > sweptWidth14);
  await y02.getByLabel("Y-02 rear axle radius m", { exact: true }).fill("14");
  assert.equal(await y02.locator("[data-y02-steer-ok]").getAttribute("data-y02-steer-ok"), "true");
  run.checks.push({ id: "Y-02-vehicle-swept-path", pass: true, sweptWidth14, sweptWidth8 });

  // Y-03: Rail alignment cant deficiency with EN 13848-1:2019 (EU/International) + Rule TRK-V4.2
  const y03 = panel.locator('[data-y03-panel="true"]');
  const y03Text = await y03.innerText();
  assert.match(y03Text, /EN 13848-1:2019 \(EU\/International\)/);
  assert.match(y03Text, /Rule TRK-V4\.2/);
  assert.match(y03Text, /Gauge 1435 mm/);
  assert.equal(await y03.locator("[data-y03-cant-ok]").getAttribute("data-y03-cant-ok"), "false");
  await y03.getByLabel("Y-03 rail speed kmh", { exact: true }).fill("95");
  assert.equal(await y03.locator("[data-y03-cant-ok]").getAttribute("data-y03-cant-ok"), "true");
  await y03.getByLabel("Y-03 rail speed kmh", { exact: true }).fill("110");
  assert.equal(await y03.locator("[data-y03-cant-ok]").getAttribute("data-y03-cant-ok"), "false");
  run.checks.push({ id: "Y-03-rail-alignment-cant", pass: true });

  // Y-04: Aviation runway & marine berth discriminated asset modes
  const y04 = panel.locator('[data-y04-panel="true"]');
  assert.equal(await y04.locator("[data-y04-mode]").getAttribute("data-y04-mode"), "marine-berth");
  assert.equal(await y04.locator("[data-y04-criteria-met]").getAttribute("data-y04-criteria-met"), "true");
  await y04.getByLabel("Y-04 chart depth m", { exact: true }).fill("12.0");
  assert.equal(await y04.locator("[data-y04-criteria-met]").getAttribute("data-y04-criteria-met"), "false");
  await y04.getByRole("button", { name: "Airport runway mode", exact: true }).click();
  assert.equal(await y04.locator("[data-y04-mode]").getAttribute("data-y04-mode"), "airport-runway");
  assert.equal(await y04.locator("[data-y04-criteria-met]").getAttribute("data-y04-criteria-met"), "true");
  await y04.getByLabel("Y-04 runway length m", { exact: true }).fill("2200");
  assert.equal(await y04.locator("[data-y04-criteria-met]").getAttribute("data-y04-criteria-met"), "false");
  await y04.getByLabel("Y-04 runway length m", { exact: true }).fill("2450");
  assert.equal(await y04.locator("[data-y04-criteria-met]").getAttribute("data-y04-criteria-met"), "true");
  await y04.getByRole("button", { name: "Marine berth mode", exact: true }).click();
  await y04.getByLabel("Y-04 chart depth m", { exact: true }).fill("13.2");
  run.checks.push({ id: "Y-04-aviation-marine-modes", pass: true });

  // Y-05: Utility network reconciliation & Manning gravity flow
  const y05 = panel.locator('[data-y05-panel="true"]');
  assert.match(await y05.innerText(), /P-101 \(GIS-SW-501\)/);
  assert.equal(await y05.locator("[data-y05-positive-slope]").getAttribute("data-y05-positive-slope"), "true");
  const flowPos = Number(await y05.locator("[data-y05-flow-lps]").getAttribute("data-y05-flow-lps"));
  assert.ok(flowPos > 0);
  await y05.getByLabel("Y-05 downstream invert m", { exact: true }).fill("10.2");
  assert.equal(await y05.locator("[data-y05-positive-slope]").getAttribute("data-y05-positive-slope"), "false");
  assert.equal(await y05.locator("[data-y05-flow-lps]").getAttribute("data-y05-flow-lps"), "0.0");
  await y05.getByLabel("Y-05 downstream invert m", { exact: true }).fill("9.1");
  assert.equal(await y05.locator("[data-y05-positive-slope]").getAttribute("data-y05-positive-slope"), "true");
  run.checks.push({ id: "Y-05-utility-network-gravity", pass: true, flowPos });

  // Y-06: P&ID vs piping isometric reconciliation
  const y06 = panel.locator('[data-y06-panel="true"]');
  assert.equal(await y06.locator("[data-y06-reconciled]").getAttribute("data-y06-reconciled"), "true");
  assert.equal(await y06.locator("[data-y06-mismatches]").getAttribute("data-y06-mismatches"), "0");
  await y06.getByRole("button", { name: "Simulate ISO mismatch", exact: true }).click();
  assert.equal(await y06.locator("[data-y06-reconciled]").getAttribute("data-y06-reconciled"), "false");
  assert.equal(await y06.locator("[data-y06-mismatches]").getAttribute("data-y06-mismatches"), "1");
  await y06.getByRole("button", { name: "Reconciled ISO set", exact: true }).click();
  assert.equal(await y06.locator("[data-y06-reconciled]").getAttribute("data-y06-reconciled"), "true");
  run.checks.push({ id: "Y-06-pid-isometric-reconcile", pass: true });

  // Y-07: ASME B31.3:2022 (International) piping hoop stress & operating case traceability
  const y07 = panel.locator('[data-y07-panel="true"]');
  const y07Text = await y07.innerText();
  assert.match(y07Text, /ASME B31\.3:2022 \(International\)/);
  assert.match(y07Text, /OPE-MAX-TEMP \[Anchor-Guide-01\]/);
  assert.equal(await y07.locator("[data-y07-ok]").getAttribute("data-y07-ok"), "true");
  assert.equal(await y07.locator("[data-y07-hoop]").getAttribute("data-y07-hoop"), "32.14");
  await y07.getByLabel("Y-07 design pressure MPa", { exact: true }).fill("15.0");
  assert.equal(await y07.locator("[data-y07-ok]").getAttribute("data-y07-ok"), "false");
  const overHoop = Number(await y07.locator("[data-y07-hoop]").getAttribute("data-y07-hoop"));
  assert.ok(overHoop > 137.9);
  await y07.getByLabel("Y-07 design pressure MPa", { exact: true }).fill("2.4");
  assert.equal(await y07.locator("[data-y07-ok]").getAttribute("data-y07-ok"), "true");
  run.checks.push({ id: "Y-07-piping-hoop-stress", pass: true, overHoop });

  await y01.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "01-module-y-01-to-07.png",
    "Y-01..Y-07: Road corridor, swept path, EN 13848 rail cant, marine/aviation, utility gravity, P&ID/ISO & ASME B31.3 piping stress",
  );

  // Y-08: Mining stockpile frustum volume & real UTC calendar date guard
  const y08 = panel.locator('[data-y08-panel="true"]');
  assert.equal(await y08.locator("[data-y08-valid]").getAttribute("data-y08-valid"), "true");
  const volInitial = Number(await y08.locator("[data-y08-volume]").getAttribute("data-y08-volume"));
  assert.ok(volInitial > 0);
  await y08.getByLabel("Y-08 survey date", { exact: true }).fill("2026-02-30");
  assert.equal(await y08.locator("[data-y08-valid]").getAttribute("data-y08-valid"), "false");
  assert.equal(await y08.locator("[data-y08-volume]").getAttribute("data-y08-volume"), "invalid");
  await y08.getByLabel("Y-08 survey date", { exact: true }).fill("2026-11-28");
  assert.equal(await y08.locator("[data-y08-valid]").getAttribute("data-y08-valid"), "true");
  run.checks.push({ id: "Y-08-stockpile-calendar-guard", pass: true, volInitial });

  // Y-09: Transmission sag & ground clearance with reviewer + equipment ID
  const y09 = panel.locator('[data-y09-panel="true"]');
  assert.match(await y09.innerText(), /TX-33KV-NORTH \(Reviewer: M\. Chen \(RPEQ Elec\)\)/);
  assert.equal(await y09.locator("[data-y09-adequate]").getAttribute("data-y09-adequate"), "true");
  const clear180 = Number(await y09.locator("[data-y09-clearance]").getAttribute("data-y09-clearance"));
  await y09.getByLabel("Y-09 span m", { exact: true }).fill("300");
  assert.equal(await y09.locator("[data-y09-adequate]").getAttribute("data-y09-adequate"), "false");
  const clear300 = Number(await y09.locator("[data-y09-clearance]").getAttribute("data-y09-clearance"));
  assert.ok(clear300 < clear180);
  await y09.getByLabel("Y-09 span m", { exact: true }).fill("180");
  assert.equal(await y09.locator("[data-y09-adequate]").getAttribute("data-y09-adequate"), "true");
  run.checks.push({ id: "Y-09-transmission-sag-clearance", pass: true, clear180, clear300 });

  // Y-10: Telecom corridor crossing separation without compliance wording
  const y10 = panel.locator('[data-y10-panel="true"]');
  const y10Text = await y10.innerText();
  assert.equal(/\b(non-?)?compliant\b/i.test(y10Text), false, "Y-10 must not use compliant wording");
  assert.equal(await y10.locator("[data-y10-cleared]").getAttribute("data-y10-cleared"), "true");
  assert.equal(await y10.locator("[data-y10-conflicts]").getAttribute("data-y10-conflicts"), "0");
  await y10.getByLabel("Y-10 crossing separation mm", { exact: true }).fill("250");
  assert.equal(await y10.locator("[data-y10-cleared]").getAttribute("data-y10-cleared"), "false");
  assert.equal(await y10.locator("[data-y10-conflicts]").getAttribute("data-y10-conflicts"), "1");
  await y10.getByLabel("Y-10 crossing separation mm", { exact: true }).fill("350");
  assert.equal(await y10.locator("[data-y10-cleared]").getAttribute("data-y10-cleared"), "true");
  run.checks.push({ id: "Y-10-telecom-crossing-separation", pass: true });

  // Y-11: Warehouse racking storage & forklift/pedestrian clear widths
  const y11 = panel.locator('[data-y11-panel="true"]');
  assert.equal(await y11.locator("[data-y11-all-clear]").getAttribute("data-y11-all-clear"), "true");
  assert.equal(await y11.locator("[data-y11-storage-m2]").getAttribute("data-y11-storage-m2"), "1008");
  await y11.getByLabel("Y-11 forklift aisle m", { exact: true }).fill("2.8");
  assert.equal(await y11.locator("[data-y11-all-clear]").getAttribute("data-y11-all-clear"), "false");
  await y11.getByLabel("Y-11 forklift aisle m", { exact: true }).fill("3.4");
  assert.equal(await y11.locator("[data-y11-all-clear]").getAttribute("data-y11-all-clear"), "true");
  run.checks.push({ id: "Y-11-warehouse-logistics-yard", pass: true });

  // Y-12: Rural infrastructure fencing, sheds & irrigation reconciliation
  const y12 = panel.locator('[data-y12-panel="true"]');
  assert.equal(await y12.locator("[data-y12-reconciled]").getAttribute("data-y12-reconciled"), "true");
  assert.equal(await y12.locator("[data-y12-fence-km]").getAttribute("data-y12-fence-km"), "2.40");
  await y12.getByLabel("Y-12 recorded fencing km", { exact: true }).fill("2.9");
  assert.equal(await y12.locator("[data-y12-reconciled]").getAttribute("data-y12-reconciled"), "false");
  assert.match(await y12.innerText(), /recorded 2\.90 km/);
  assert.equal(await y12.locator("[data-y12-fence-km]").getAttribute("data-y12-fence-km"), "2.40");
  await y12.getByLabel("Y-12 recorded fencing km", { exact: true }).fill("2.4");
  assert.equal(await y12.locator("[data-y12-reconciled]").getAttribute("data-y12-reconciled"), "true");
  run.checks.push({ id: "Y-12-rural-infrastructure-reconcile", pass: true });

  // Y-13: Modular temporary stage ballast stability ratio
  const y13 = panel.locator('[data-y13-panel="true"]');
  assert.match(await y13.innerText(), /STR-WIND-2026-08, INST-SIGN-04/);
  assert.equal(await y13.locator("[data-y13-adequate]").getAttribute("data-y13-adequate"), "true");
  const ratioSafe = Number(await y13.locator("[data-y13-ratio]").getAttribute("data-y13-ratio"));
  assert.ok(ratioSafe >= 1.5);
  await y13.getByLabel("Y-13 ballast mass kg", { exact: true }).fill("2000");
  assert.equal(await y13.locator("[data-y13-adequate]").getAttribute("data-y13-adequate"), "false");
  const ratioLow = Number(await y13.locator("[data-y13-ratio]").getAttribute("data-y13-ratio"));
  assert.ok(ratioLow < 1.5);
  await y13.getByLabel("Y-13 ballast mass kg", { exact: true }).fill("4200");
  assert.equal(await y13.locator("[data-y13-adequate]").getAttribute("data-y13-adequate"), "true");
  run.checks.push({ id: "Y-13-modular-stage-ballast", pass: true, ratioSafe, ratioLow });

  // Y-14: Brownfield retrofit/decommissioning disjoint lifecycle partition
  const y14 = panel.locator('[data-y14-panel="true"]');
  assert.equal(await y14.locator("[data-y14-total]").getAttribute("data-y14-total"), "4");
  assert.equal(await y14.locator("[data-y14-disjoint]").getAttribute("data-y14-disjoint"), "true");
  assert.equal(await y14.locator("tbody tr").count(), 4);
  await y14.getByRole("button", { name: "Remove BF-04 retrofit", exact: true }).click();
  assert.equal(await y14.locator("[data-y14-total]").getAttribute("data-y14-total"), "3");
  assert.equal(await y14.locator("tbody tr").count(), 3);
  await y14.getByRole("button", { name: "Include BF-04 retrofit", exact: true }).click();
  assert.equal(await y14.locator("[data-y14-total]").getAttribute("data-y14-total"), "4");
  assert.equal(await y14.locator("tbody tr").count(), 4);
  run.checks.push({ id: "Y-14-brownfield-disjoint-partition", pass: true });

  await y08.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "02-module-y-08-to-14.png",
    "Y-08..Y-14: Stockpile calendar guard, transmission sag, telecom crossing, warehouse yard, rural infra, modular stage & brownfield register",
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
  writeFileSync(join(scriptDir, "module-y-live.json"), JSON.stringify(evidence, null, 2) + "\n");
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
