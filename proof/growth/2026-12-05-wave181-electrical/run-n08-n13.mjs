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
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8126/";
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

const syntheticForm = {
  voltageRuns: [],
  loads: [],
  boards: [],
  assignments: [],
  fixtureTypes: [],
  fixtureTable: null,
  rooms: [],
  protectionCircuits: [],
  protectionDevices: [],
  protectionCurveTable: null,
  protectionCurveLastUsed: null,
  protectionFaultAssumptionSet: null,
  protectionFaultAssumptionLastUsed: null,
  earthingCriteriaDocuments: [],
  earthingCircuits: [],
  electrodes: [],
  earthingTestPoints: [],
  requiredBonds: [],
  recordedBonds: [],
  testRequirements: [],
  testResults: [],
  testInstruments: [],
  // N-12: Solar, battery & EV charging
  energyInverters: [
    {
      inverterId: "INV-SYN-1",
      maxDcInputV: { value: "600", sourceReference: "Synthetic inverter datasheet rev A" },
      maxDcInputKw: { value: "6", sourceReference: "Synthetic inverter datasheet rev A" },
      acRatedKw: { value: "5", sourceReference: "Synthetic inverter datasheet rev A" },
    },
  ],
  energyStrings: [
    {
      stringId: "STR-SYN-1",
      inverterId: "INV-SYN-1",
      modulesInSeries: "10",
      modulePowerW: { value: "400", sourceReference: "Synthetic module datasheet rev A" },
      moduleVocAtColdestV: { value: "42", sourceReference: "Synthetic module datasheet rev A" },
    },
  ],
  energyBatteries: [
    {
      batteryId: "BAT-SYN-1",
      nominalCapacityKwh: { value: "10", sourceReference: "Synthetic battery spec rev A" },
      usableFraction: { value: "0.9", sourceReference: "Synthetic battery spec rev A" },
    },
  ],
  energyChargers: [
    {
      chargerId: "EV-SYN-1",
      ratedKw: { value: "7.4", sourceReference: "Synthetic EV charger spec rev A" },
    },
  ],
  chargerSupplyKw: { value: "10", sourceReference: "Synthetic supply allocation" },
  chargerSimultaneity: { value: "1", sourceReference: "Synthetic demand basis" },
  // N-09: Controls & I/O schedule (includes deliberate terminal reuse clash on PLC-1 / T12)
  controlsIoEntries: [
    { tag: "AI-101", device: "PLC-1", terminal: "T12", channel: "CH01", sourceReference: "Synthetic I/O list line 1" },
    { tag: "AI-102", device: "PLC-1", terminal: "T12", channel: "CH02", sourceReference: "Synthetic I/O list line 2" },
    { tag: "DO-201", device: "PLC-1", terminal: "T14", channel: "CH03", sourceReference: "Synthetic I/O list line 3" },
  ],
  // N-10: Telecommunications & fibre loss budget
  telecomPorts: [
    { portId: "SW-A-01", deviceId: "SW-A", sourceReference: "Synthetic port schedule line 1" },
    { portId: "SW-B-01", deviceId: "SW-B", sourceReference: "Synthetic port schedule line 2" },
  ],
  telecomFibres: [
    {
      fibreId: "FIB-SYN-1",
      fromPortId: "SW-A-01",
      toPortId: "SW-B-01",
      lengthKm: { value: "2.5", sourceReference: "Synthetic route schedule line 1" },
      sourceReference: "Synthetic fibre schedule line 1",
    },
  ],
  telecomSplices: [
    { spliceId: "SP-01", fibreId: "FIB-SYN-1", sourceReference: "Synthetic splice log line 1" },
    { spliceId: "SP-02", fibreId: "FIB-SYN-1", sourceReference: "Synthetic splice log line 2" },
  ],
  telecomLossDbPerKm: { value: "0.35", sourceReference: "Synthetic fibre spec rev A" },
  telecomLossDbPerSplice: { value: "0.1", sourceReference: "Synthetic splice spec rev A" },
  // N-11: Security, CCTV & access coverage
  securityCoverageEntries: [
    {
      deviceId: "CAM-SYN-01",
      deviceType: "CCTV fixed dome",
      area: "Loading Dock North",
      coverageDescription: "Covers gate entry and apron approach as supplied",
      sourceReference: "Synthetic security schedule line 1",
    },
  ],
  restrictedCredentialRecordExistsElsewhere: true,
  // N-13: Instrumentation tags, loops & document lines
  instrumentationTags: [
    { tagId: "PT-101", device: "Pressure transmitter", area: "Pump room", sourceReference: "Synthetic instrument index line 1" },
    { tagId: "PIC-101", device: "Pressure controller", area: "Control room", sourceReference: "Synthetic instrument index line 2" },
  ],
  instrumentationLoops: [
    { loopId: "LOOP-101", fromTag: "PT-101", toTag: "PIC-101", description: "Discharge pressure loop", sourceReference: "Synthetic loop schedule line 1" },
  ],
  instrumentationDocumentReferences: [
    { tagId: "PT-101", documentId: "PID-001", revision: "A", lineNumber: "14", lineText: "PT-101 discharge header", sourceReference: "Synthetic P&ID index line 1" },
  ],
  // N-08: Containment routes, fill & clearances
  containmentRoutes: [
    {
      routeId: "RT-SYN-01",
      circuitIds: "C1, C2",
      allowanceM: { value: "2", sourceReference: "Synthetic allowance basis" },
      usableAreaMm2: { value: "4000", sourceReference: "Synthetic tray datasheet rev A" },
      maximumFillPercent: { value: "40", sourceReference: "Synthetic fill limit basis" },
      clearances: [
        {
          clearanceId: "CLR-01",
          label: "Separation from LV power",
          measuredMm: { value: "60", sourceReference: "Synthetic site measurement" },
          requiredMm: { value: "50", sourceReference: "Synthetic project spec" },
        },
      ],
    },
  ],
  containmentSegments: [
    { routeId: "RT-SYN-01", segmentId: "SEG-01", lengthM: { value: "15", sourceReference: "Synthetic containment run" } },
  ],
  containmentCableTable: {
    tableId: "SYN-CABLES",
    revision: "A",
    sourceReference: "Synthetic cable diameter table",
    cables: [
      { cableId: "CAB-1", circuitId: "C1", count: "4", diameterMm: { value: "12", sourceReference: "Synthetic cable spec" } },
      { cableId: "CAB-2", circuitId: "C2", count: "2", diameterMm: { value: "14", sourceReference: "Synthetic cable spec" } },
    ],
  },
  identityCircuits: [
    { circuitId: "C1", boardId: "DB-1", description: "Power circuit C1", sourceReference: "Synthetic circuit schedule" },
    { circuitId: "C2", boardId: "DB-1", description: "Lighting circuit C2", sourceReference: "Synthetic circuit schedule" },
  ],
  identityDocuments: [],
  identityAliases: [],
  identityReferences: [],
  calculated: false,
};

const evidence = {
  schema: "xray.wave181.electrical-n08-n13/v1",
  rows: ["N-08", "N-09", "N-10", "N-11", "N-12", "N-13"],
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

async function seedSyntheticProject(page) {
  await page.locator('[aria-label="Project name: Untitled project. Click to rename."]').click();
  await page.locator("section.project-details input").fill("Synthetic Electrical N08-N13");
  await page.locator("section.project-details form button:first-of-type").click();
  await page.waitForFunction(() => [...document.querySelectorAll(".project-details [role=status]")]
    .some((node) => node.textContent.includes("Project name saved on this device")));
  await page.locator('dialog[aria-label="Project"] button[aria-label="Close Project"]').click();
  await page.waitForFunction(() => !document.querySelector("dialog[open]"));
  return page.evaluate((form) => {
    const job = JSON.parse(localStorage.getItem("xray:fencing-job:v2") || "null");
    if (!job?.id) throw Error("Synthetic project was not saved.");
    const formKey = "xray.industry-drafts.v1:" + job.id;
    const library = {
      format: "xray.industry-drafts/1",
      projectId: job.id,
      revision: 1,
      drafts: { electrical: { revision: 1, form } },
    };
    localStorage.setItem(formKey, JSON.stringify(library));
    localStorage.setItem("xray:industry-worksheet:v1", JSON.stringify({ industry: "electrical", open: true }));
    return formKey;
  }, syntheticForm);
}

async function openElectrical(page) {
  const workflow = page.getByLabel("Main workflow");
  const estimateButton = workflow.getByRole("button", { name: "Estimate", exact: true });
  if (await page.locator('form[data-electrical-worksheet="true"]').count() === 0) await estimateButton.click();
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor({ timeout: 30000 });
  if (!(await workbench.evaluate((el) => el.hasAttribute("open")))) {
    await workbench.locator(":scope > summary").click();
  }
  const chooser = workbench.getByLabel("Industry worksheet", { exact: true });
  if (await chooser.inputValue() !== "electrical") await chooser.selectOption("electrical");
  const form = page.locator('form[data-electrical-worksheet="true"]');
  await form.waitFor({ timeout: 30000 });
  return form;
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
  const seededKey = await seedSyntheticProject(page);
  const form = await openElectrical(page);
  await form.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
  const result = form.locator('section.electrical-result[aria-label="Electrical draft result"]');
  await result.waitFor({ timeout: 30000 });

  // Verify each of the 6 sections (N-08, N-09, N-10, N-11, N-12, N-13)
  const checks = [
    {
      id: "N-08-containment",
      selector: '[data-electrical-section="containment"]',
      file: "01-n08-containment.png",
      caption: "N-08 containment route RT-SYN-01, fill calculation and clearance check",
      assertFn: (txt) => {
        assert.match(txt, /RT-SYN-01/);
        assert.match(txt, /17/); // 15m + 2m allowance
        assert.match(txt, /CLR-01|Separation from LV power/i);
      },
    },
    {
      id: "N-09-controls-io",
      selector: '[data-electrical-section="controls-io"]',
      file: "02-n09-controls-io.png",
      caption: "N-09 controls I/O schedule with terminal reuse clash detected on PLC-1 / T12",
      assertFn: (txt) => {
        assert.match(txt, /AI-101/);
        assert.match(txt, /AI-102/);
        assert.match(txt, /DO-201/);
        assert.match(txt, /T12/);
        assert.match(txt, /terminal|reused|duplicate|more than one/i);
      },
    },
    {
      id: "N-10-telecom",
      selector: '[data-electrical-section="telecom"]',
      file: "03-n10-telecom.png",
      caption: "N-10 telecom ports, fibre FIB-SYN-1 and traced 1.075 dB loss budget",
      assertFn: (txt) => {
        assert.match(txt, /SW-A-01/);
        assert.match(txt, /FIB-SYN-1/);
        assert.match(txt, /1\.075 dB/);
      },
    },
    {
      id: "N-11-security",
      selector: '[data-electrical-section="security-coverage"]',
      file: "04-n11-security.png",
      caption: "N-11 security device CAM-SYN-01 and restricted credential boundary",
      assertFn: (txt) => {
        assert.match(txt, /CAM-SYN-01/);
        assert.match(txt, /Loading Dock North/);
        assert.match(txt, /restricted credential record exists elsewhere: Yes/i);
      },
    },
    {
      id: "N-12-energy",
      selector: '[data-electrical-section="energy-system"]',
      file: "05-n12-energy.png",
      caption: "N-12 solar inverter INV-SYN-1 (4 kW, 0.8 DC/AC), battery BAT-SYN-1 (9 kWh usable) and 7.4 kW EV charger",
      assertFn: (txt) => {
        assert.match(txt, /INV-SYN-1/);
        assert.match(txt, /0\.8/);
        assert.match(txt, /BAT-SYN-1 9 kWh/);
        assert.match(txt, /7\.4 kW/);
      },
    },
    {
      id: "N-13-instrumentation",
      selector: '[data-electrical-section="instrumentation-loops"]',
      file: "06-n13-instrumentation.png",
      caption: "N-13 instrumentation tags PT-101/PIC-101, loop LOOP-101 and P&ID document line",
      assertFn: (txt) => {
        assert.match(txt, /PT-101/);
        assert.match(txt, /PIC-101/);
        assert.match(txt, /LOOP-101/);
        assert.match(txt, /PID-001/);
      },
    },
  ];

  for (const c of checks) {
    const loc = result.locator(c.selector);
    await loc.waitFor({ timeout: 15000 });
    const txt = await loc.innerText();
    c.assertFn(txt);
    await loc.evaluate((el) => el.scrollIntoView({ block: "start", inline: "nearest" }));
    await capture(page, run, spec, c.file, c.caption);
    run.checks.push({ id: c.id, pass: true });
  }

  // Reload persistence check across all 6 sections
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  const formAfter = await openElectrical(page);
  await formAfter.getByRole("button", { name: "Calculate electrical draft" }).click();
  const resultAfter = page.locator('section.electrical-result[aria-label="Electrical draft result"]');
  await resultAfter.waitFor({ timeout: 30000 });
  for (const c of checks) {
    const loc = resultAfter.locator(c.selector);
    await loc.waitFor({ timeout: 15000 });
    c.assertFn(await loc.innerText());
  }
  run.checks.push({ id: "reload-persists-all-6-sections", pass: true, seededKey });

  // Horizontal overflow check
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
  writeFileSync(join(scriptDir, "wave181-electrical-results.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({
    result: evidence.result,
    failure: evidence.failure,
    runs: evidence.runs.map((r) => ({ viewport: r.viewport.name, checks: r.checks.length, screenshots: r.screenshots.length })),
    browserErrors: evidence.browserErrors.length,
  }, null, 2));
}
