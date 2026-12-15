#!/usr/bin/env node
/**
 * Comprehensive End-to-End Verification for X-Ray Piping, Service Routing & Plumbing.
 *
 * Exercises all 4 avenues:
 *   1. CLI: `python -B -m xray coordinate`, `coordinate-batch`, `service-protocol --batch`
 *   2. Browser: Design -> Coordinate services (Study example, Seed from design services,
 *      waypoint `via`, live routing, Save & reload parity)
 *   3. Browser: 8-storey office (`OfficeCoordination`) live `/api/service-batch` +
 *      Rev A -> Rev B comparison (`33/33` -> `32/33`, `+1,190 mm`, `L07-E/F1` blocked)
 *   4. Browser: Estimate -> Industry worksheets -> plumbing (`PlumbingDraftPanel`)
 *
 * Usage:
 *   node scripts/verify-piping-e2e.mjs [TARGET_URL] [--cli-only]
 *   Default TARGET_URL: http://127.0.0.1:8080/
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");
const require = createRequire(path.join(REPO_ROOT, "package.json"));

const rawArgs = process.argv.slice(2);
const cliOnly = rawArgs.includes("--cli-only");
const positionalArgs = rawArgs.filter((arg) => !arg.startsWith("--"));
const TARGET_URL = positionalArgs[0] || "http://127.0.0.1:8080/";

const BENIGN_CONSOLE = [
  /Download the React DevTools/i,
  /\[vite\]/i,
];

function isBenignConsole(text) {
  return BENIGN_CONSOLE.some((re) => re.test(text));
}

function runPython(args, options = {}) {
  const pythonCmd = process.env.PYTHON || "python";
  const env = {
    ...process.env,
    PYTHONPATH: path.join(REPO_ROOT, "engine", "python"),
    ...(options.env ?? {}),
  };
  return spawnSync(pythonCmd, ["-B", ...args], {
    cwd: REPO_ROOT,
    env,
    input: options.input,
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 32 * 1024 * 1024,
  });
}

function runCliChecks() {
  console.log("\n=== [Piping E2E] 1. Python CLI checks ===");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "xray-piping-e2e-"));
  try {
    // 1a. Single-zone `coordinate`
    const singleOut = path.join(tmpDir, "single-out");
    const singleRes = runPython([
      "-m",
      "xray",
      "coordinate",
      path.join("engine", "fixtures", "cad", "service-room.json"),
      "--out",
      singleOut,
    ]);
    assert.equal(singleRes.status, 0, `xray coordinate failed: ${singleRes.stderr || singleRes.stdout}`);
    for (const file of ["report.json", "schedule.csv", "sheet.svg", "coordination.dxf", "coordination.glb"]) {
      const p = path.join(singleOut, file);
      assert.ok(fs.existsSync(p) && fs.statSync(p).size > 0, `Missing or empty ${file} from coordinate`);
    }
    const singleReport = JSON.parse(fs.readFileSync(path.join(singleOut, "report.json"), "utf8"));
    assert.equal(singleReport.schema, "xray.service-report/v1");
    assert.equal(singleReport.status, "routed");
    assert.equal(singleReport.services.length, 4);
    assert.deepEqual(singleReport.blocked, []);
    console.log("  [PASS] CLI coordinate: 4/4 routed, all 5 artifacts written");

    // 1b. Generate office A & B fixtures, then run `coordinate-batch`
    const officeInputs = path.join(tmpDir, "office-inputs");
    const genRes = runPython(["-m", "xray.service_batch_office", "--out", officeInputs]);
    assert.equal(genRes.status, 0, `service_batch_office failed: ${genRes.stderr}`);
    const officeAPath = path.join(officeInputs, "office-A.json");
    const officeBPath = path.join(officeInputs, "office-B.json");

    const batchAOut = path.join(tmpDir, "batch-A");
    const batchARes = runPython([
      "-m",
      "xray",
      "coordinate-batch",
      "--project",
      officeAPath,
      "--out",
      batchAOut,
    ]);
    assert.equal(batchARes.status, 0, `coordinate-batch Rev A failed: ${batchARes.stderr || batchARes.stdout}`);
    for (const file of ["report.json", "schedule.csv", "coordination.dxf", "coordination.glb"]) {
      const p = path.join(batchAOut, file);
      assert.ok(fs.existsSync(p) && fs.statSync(p).size > 0, `Missing or empty ${file} from coordinate-batch`);
    }
    assert.equal(fs.existsSync(path.join(batchAOut, "sheet.svg")), false, "Batch must not emit top-level sheet.svg");
    assert.ok(fs.existsSync(path.join(batchAOut, "zone-L04-W", "sheet.svg")), "Expected zone-L04-W/sheet.svg");
    const batchAReport = JSON.parse(fs.readFileSync(path.join(batchAOut, "report.json"), "utf8"));
    assert.equal(batchAReport.schema, "xray.service-batch-report/v1");
    assert.equal(batchAReport.status, "routed");
    assert.equal(batchAReport.routedCount, 33);
    assert.equal(batchAReport.services.length, 33);
    assert.deepEqual(batchAReport.blocked, []);
    console.log("  [PASS] CLI coordinate-batch Rev A: exit 0, 33/33 routed");

    const batchBOut = path.join(tmpDir, "batch-B");
    const batchBRes = runPython([
      "-m",
      "xray",
      "coordinate-batch",
      "--project",
      officeBPath,
      "--compare",
      path.join(batchAOut, "report.json"),
      "--out",
      batchBOut,
    ]);
    assert.equal(batchBRes.status, 3, `coordinate-batch Rev B expected exit 3 (blocked), got ${batchBRes.status}: ${batchBRes.stderr}`);
    assert.ok(fs.existsSync(path.join(batchBOut, "delta.csv")), "Expected delta.csv in Rev B comparison output");
    const batchBReport = JSON.parse(fs.readFileSync(path.join(batchBOut, "report.json"), "utf8"));
    assert.equal(batchBReport.routedCount, 32);
    assert.deepEqual(batchBReport.blocked, ["L07-E/F1"]);
    assert.equal(batchBReport.comparison?.comparableCount, 32);
    assert.equal(batchBReport.comparison?.comparableDeltaMm, 1190);
    console.log("  [PASS] CLI coordinate-batch Rev A -> Rev B: exit 3, 32/33 routed, L07-E/F1 blocked, +1,190 mm delta");

    // 1c. `service-protocol --batch` (CLI + module parity)
    const officeAPayload = JSON.stringify({ project: JSON.parse(fs.readFileSync(officeAPath, "utf8")) });
    for (const modArgs of [["-m", "xray", "service-protocol", "--batch"], ["-m", "xray.service_protocol", "--batch"]]) {
      const protoRes = runPython(modArgs, { input: officeAPayload });
      assert.equal(protoRes.status, 0, `${modArgs.join(" ")} failed: ${protoRes.stderr}`);
      const parsed = JSON.parse(protoRes.stdout);
      assert.equal(parsed.ok, true);
      assert.equal(parsed.schema, "xray.service-batch-report/v1");
      assert.equal(parsed.report.routedCount, 33);
    }
    console.log("  [PASS] CLI service-protocol --batch: ok=true, 33/33 routed");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function launchBrowser() {
  const { chromium } = require("playwright");
  const args = [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ];
  if (process.platform === "win32") {
    try {
      return await chromium.launch({ headless: true, channel: "msedge", args });
    } catch {
      // fall through to bundled chromium
    }
  }
  return await chromium.launch({ headless: true, args });
}

async function ensureTopRowExpanded(page, rowId) {
  const collapsed = page.locator(`.adjustable-top-row[data-top-row="${rowId}"][data-collapsed="true"]`);
  if ((await collapsed.count()) > 0) {
    const expandBtn = collapsed.locator("button.top-row-expand").first();
    if (await expandBtn.isVisible()) {
      await expandBtn.click();
    }
  }
}

async function clickMainWorkflow(page, label) {
  await ensureTopRowExpanded(page, "navigation");
  const btn = page
    .locator('nav[aria-label="Main workflow"] button', {
      hasText: new RegExp(`^\\s*${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`),
    })
    .first();
  await btn.waitFor({ state: "visible", timeout: 20_000 });
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
}

async function openCoordinateServices(page) {
  await clickMainWorkflow(page, "Design");
  const archBtn = page.locator('nav[aria-label="Sketch workspaces"] button', {
    hasText: /^\s*Architectural workspace\s*$/,
  });
  await archBtn.waitFor({ state: "visible", timeout: 20_000 });
  await archBtn.click();
  await page.locator("section.architect-workspace").waitFor({ state: "visible", timeout: 20_000 });

  const servicesTab = page.locator('nav[aria-label="Architectural views"] button', {
    hasText: /^\s*Coordinate services\s*$/,
  });
  await servicesTab.waitFor({ state: "visible", timeout: 15_000 });
  await servicesTab.click();
  const panel = page.locator('[data-service-routing=""]');
  await panel.waitFor({ state: "visible", timeout: 20_000 });
  return panel;
}

function xpathLiteral(text) {
  if (!text.includes('"')) return `"${text}"`;
  if (!text.includes("'")) return `'${text}'`;
  return `concat(${text.split('"').map((part) => `"${part}"`).join(', \'"\', ')})`;
}

function fieldsetByLegend(scope, legendText) {
  return scope.locator(`xpath=.//fieldset[normalize-space(legend)=${xpathLiteral(legendText)}]`).first();
}

async function fillExactLabel(scope, label, value) {
  const input = scope.getByLabel(label, { exact: true }).first();
  await input.waitFor({ state: "visible", timeout: 15_000 });
  await input.scrollIntoViewIfNeeded();
  await input.fill(String(value));
  return input;
}

async function fillOperand(scope, label, value, sourceReference) {
  await fillExactLabel(scope, label, value);
  await fillExactLabel(scope, `${label} source reference`, sourceReference);
}

async function runBrowserChecks() {
  console.log(`\n=== [Piping E2E] 2-4. Browser checks against ${TARGET_URL} ===`);
  let browser = null;
  const consoleErrors = [];
  const pageErrors = [];

  try {
    browser = await launchBrowser();
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      acceptDownloads: true,
    });
    await context.addInitScript(() => {
      Element.prototype.requestPointerLock = function () {
        return Promise.reject(new DOMException("Pointer lock disabled in automated E2E", "NotSupportedError"));
      };
    });

    const page = await context.newPage();
    page.setDefaultTimeout(25_000);
    page.on("console", (msg) => {
      if (msg.type() === "error" && !isBenignConsole(msg.text())) {
        consoleErrors.push(msg.text().slice(0, 400));
      }
    });
    page.on("pageerror", (err) => {
      pageErrors.push(String(err?.message || err).slice(0, 400));
    });

    const resp = await page.goto(TARGET_URL, { waitUntil: "domcontentloaded", timeout: 90_000 });
    assert.ok(resp && resp.status() < 400, `Unexpected HTTP status loading ${TARGET_URL}: ${resp?.status()}`);
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60_000 });

    // --- Avenue 2: Design -> Coordinate services ---
    console.log("  [Step 2] Design -> Coordinate services (Study example, Seed from design services, waypoint via, Save & Reload)");
    await clickMainWorkflow(page, "Design");
    await page.locator('nav[aria-label="Sketch workspaces"] button', {
      hasText: /^\s*Architectural workspace\s*$/,
    }).click();
    await page.locator("section.architect-workspace").waitFor({ state: "visible", timeout: 20_000 });
    await ensureTopRowExpanded(page, "design-header");

    await page.locator("section.architect-workspace button", { hasText: /^\s*Load demonstration\s*$/ }).click();
    const confirmBtn = page.getByRole("button", { name: "Confirm design change", exact: true });
    if (await confirmBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      await confirmBtn.click();
    }
    await page.waitForFunction(
      () => /5 walls · 3 openings · 1 levels/.test(document.querySelector(".architect-header")?.textContent || ""),
      null,
      { timeout: 15_000 },
    );

    // Insert house services kit so project has servicePoints
    const addKitBtn = page.locator('[data-testid="add-services-kit-btn"]');
    await addKitBtn.click();
    await page.locator('.architect-header, [role="status"]').getByText(/service points/i).first().waitFor({ timeout: 10_000 }).catch(() => {});

    // Open Coordinate services tab
    const srPanel = await openCoordinateServices(page);

    // 2a. Study example routing
    await srPanel.getByRole("button", { name: "Study example", exact: true }).click();
    await srPanel.getByRole("button", { name: "Calculate routes", exact: true }).click();
    const studyResult = srPanel.locator('section[data-routing-result="routed"]');
    await studyResult.waitFor({ state: "visible", timeout: 30_000 });
    const studySummary = await studyResult.locator(".sr-summary").first().innerText();
    assert.match(studySummary, /Study example · detached · 4 of 4 routed · 0 blocked/);
    await studyResult.locator('img[alt="Route plan, elevation and service key"]').waitFor({ state: "visible" });
    console.log("    [PASS] Study example: 4/4 routed");

    // 2b. Current design -> Seed from design services -> waypoint via -> Calculate -> Save -> Reload parity
    await srPanel.getByRole("button", { name: "Current design", exact: true }).click();
    await srPanel.getByRole("button", { name: "Seed from design services", exact: true }).click();
    const seedNotice = await srPanel.locator('p[role="status"]').first().innerText();
    assert.match(seedNotice, /Seeded \d+ routes from \d+ design service points/i);

    const routeCards = srPanel.locator('div[role="group"][aria-label^="Route "]');
    const routeCount = await routeCards.count();
    assert.ok(routeCount >= 8, `Expected >= 8 seeded routes, got ${routeCount}`);

    // Add waypoint `via` on Route 1
    const route1 = srPanel.locator('div[role="group"][aria-label="Route 1"]');
    await route1.getByRole("button", { name: "+ Add waypoint", exact: true }).click();
    await route1.locator(".sr-pin").first().waitFor({ state: "visible", timeout: 5_000 });

    await srPanel.getByRole("button", { name: "Calculate routes", exact: true }).click();
    const designResult = srPanel.locator('section[data-routing-result="routed"]');
    await designResult.waitFor({ state: "visible", timeout: 30_000 });
    const designSummary = await designResult.locator(".sr-summary").first().innerText();
    assert.match(designSummary, new RegExp(`${routeCount} of ${routeCount} routed · 0 blocked`));

    // Save proposed routes
    await designResult.getByRole("button", { name: "Review changes", exact: true }).click();
    const comparisonBox = designResult.locator(".sr-comparison");
    await comparisonBox.waitFor({ state: "visible", timeout: 10_000 });
    await comparisonBox.getByRole("button", { name: "Save routes to project", exact: true }).click();

    const savedSection = srPanel.locator('section.sr-saved[data-saved-routes="current"]');
    await savedSection.waitFor({ state: "visible", timeout: 15_000 });
    const savedHeaderBeforeReload = await savedSection.locator(".sr-saved-header strong").innerText();
    assert.match(savedHeaderBeforeReload, new RegExp(`^Saved · ${routeCount} routes · [0-9,]+ mm$`));

    // Reload page and verify saved route parity
    await page.reload({ waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60_000 });
    const srPanelAfterReload = await openCoordinateServices(page);
    const savedAfterReload = srPanelAfterReload.locator('section.sr-saved[data-saved-routes="current"]');
    await savedAfterReload.waitFor({ state: "visible", timeout: 20_000 });
    const savedHeaderAfterReload = await savedAfterReload.locator(".sr-saved-header strong").innerText();
    assert.equal(
      savedHeaderAfterReload,
      savedHeaderBeforeReload,
      `Saved routes diverged after reload: "${savedHeaderAfterReload}" vs "${savedHeaderBeforeReload}"`,
    );
    const firstChip = savedAfterReload.locator(".sr-chips details").first();
    await firstChip.locator("summary").click();
    const chipPointsCount = await firstChip.locator("ol li").count();
    assert.ok(chipPointsCount >= 3, `Expected saved waypoint route to keep >= 3 points after reload, got ${chipPointsCount}`);
    console.log(`    [PASS] Seeded ${routeCount} routes + via waypoint + saved & reloaded (${savedHeaderAfterReload})`);

    // --- Avenue 3: 8-storey office (OfficeCoordination.tsx) ---
    console.log("  [Step 3] 8-storey office -> live /api/service-batch + Compare Rev A -> Rev B");
    await srPanelAfterReload.getByRole("button", { name: "8-storey office", exact: true }).click();
    const officeSection = srPanelAfterReload.locator('section.of-study[aria-label="Synthetic office revision review"]');
    await officeSection.waitFor({ state: "visible", timeout: 15_000 });

    await officeSection.getByRole("button", { name: "Run live in Python (/api/service-batch)", exact: true }).click();
    await officeSection.locator('[data-live-parity="verified"]').waitFor({ state: "visible", timeout: 45_000 });
    assert.equal(await officeSection.getAttribute("data-office-source"), "live");
    const parityText = await officeSection.locator('[data-live-parity="verified"]').innerText();
    assert.match(parityText, /Parity verified/);
    assert.match(parityText, /Rev A 33\/33 routed/);
    assert.match(parityText, /Rev B 32\/33 routed/);
    assert.match(parityText, /Blocked: L07-E\/F1/);
    assert.match(parityText, /\+1,190 mm/);

    await officeSection.getByRole("button", { name: "Compare Rev A → Rev B", exact: true }).click();
    await officeSection.locator("[data-live-batch-summary]").waitFor({ state: "visible", timeout: 45_000 });
    const summaryText = await officeSection.locator("[data-live-batch-summary]").innerText();
    assert.match(summaryText, /schedule\.csv \(33 routes/);
    assert.match(summaryText, /delta\.csv \(33 rows/);
    await officeSection.getByRole("button", { name: "L07 · Terminal blocked", exact: true }).click();
    const findingText = await officeSection.locator(".of-finding").innerText();
    assert.match(findingText, /L07-E\/F1/);
    console.log("    [PASS] 8-storey office live batch parity verified (33/33 -> 32/33, +1,190 mm, L07-E/F1 blocked)");

    // --- Avenue 4: Estimate -> Industry worksheets -> plumbing ---
    console.log("  [Step 4] Estimate -> Industry worksheets -> plumbing");
    await clickMainWorkflow(page, "Estimate");
    const details = page.locator("details.industry-workbench").first();
    await details.waitFor({ state: "visible", timeout: 25_000 });
    if (!(await details.evaluate((el) => el.hasAttribute("open")))) {
      await details.locator('summary[data-topic-control-id="RBL.TOP.004.WORKSHEET.TOGGLE"]').click();
    }
    const picker = details.locator('select[data-topic-control-id="RBL.TOP.004.WORKSHEET.SELECT"]');
    await picker.selectOption("plumbing");
    const host = page.locator('.industry-draft-host[data-draft-industry="plumbing"]:not([data-draft-save="loading"])').first();
    await host.waitFor({ state: "visible", timeout: 20_000 });

    const pipeRun1 = fieldsetByLegend(host, "Pipe run 1");
    await fillExactLabel(pipeRun1, "Run id", "CW-1");
    await fillExactLabel(pipeRun1, "Material", "Copper Type B (AS 1432)");
    await fillOperand(pipeRun1, "Nominal diameter (mm)", "25", "H-101 Water Reticulation");
    await fillOperand(pipeRun1, "Length (m)", "18.4", "H-101 Scaled Takeoff");
    await fillOperand(pipeRun1, "Fitting count", "6", "H-101 Isometric");
    await fillOperand(pipeRun1, "Insulation length (m)", "18.4", "NCC PCA Thermal Lagging");

    const fxSection = fieldsetByLegend(host, "Fixture demand");
    await fxSection.getByRole("button", { name: "Add fixture", exact: true }).click();
    const fx1 = fieldsetByLegend(fxSection, "Fixture 1");
    await fillExactLabel(fx1, "Fixture id", "FX-1");
    await fillExactLabel(fx1, "Branch", "CW-L1");
    await fillExactLabel(fx1, "Riser", "R1");
    await fillOperand(fx1, "Loading units", "6", "AS/NZS 3500.1:2021 Table 3.2.1");
    await fillOperand(fx1, "Simultaneous-demand factor", "0.5", "AS/NZS 3500.1:2021 Fig 3.2");

    const flowSection = fieldsetByLegend(host, "Velocity and pressure-loss check");
    await flowSection.getByRole("button", { name: "Add flow run", exact: true }).click();
    const fl1 = fieldsetByLegend(flowSection, "Flow run 1");
    await fillExactLabel(fl1, "Run id", "CW-MAIN");
    await fillOperand(fl1, "Flow (L/s)", "0.8", "AS/NZS 3500.1 Peak Flow");
    await fillOperand(fl1, "Internal diameter (mm)", "25", "AS 1432 DN25 Bore");
    await fillOperand(fl1, "Length (m)", "20", "H-101 Plan Run");
    await fillOperand(fl1, "Pressure loss per metre (kPa/m)", "0.65", "Copper Headloss Chart");
    await fillOperand(fl1, "Maximum velocity (m/s)", "2.0", "AS/NZS 3500.1:2021 Cl 3.4");
    await fillOperand(fl1, "Fitting equivalent length (m)", "4", "AS/NZS 3500.1 Appendix C");
    await fillOperand(fl1, "Maximum pressure loss (kPa)", "20", "Hydraulic Calc H-01");

    const drainSection = fieldsetByLegend(host, "Drainage falls and levels");
    await drainSection.getByRole("button", { name: "Add drainage run", exact: true }).click();
    const dr1 = fieldsetByLegend(drainSection, "Drainage run 1");
    await fillExactLabel(dr1, "Run id", "SEW-1");
    await fillOperand(dr1, "Upstream invert (m)", "12.50", "H-201 Sewer Longsection");
    await fillOperand(dr1, "Downstream invert (m)", "12.00", "H-201 Sewer Longsection");
    await fillOperand(dr1, "Length (m)", "30", "H-201 Chainage 0-30m");
    await fillOperand(dr1, "Minimum gradient (1 in N)", "60", "AS/NZS 3500.2:2021 Table 3.4.1 DN100");

    const stormSection = fieldsetByLegend(host, "Roof catchment and stormwater");
    await fillOperand(stormSection, "Design rainfall intensity (mm/h)", "180", "BOM IFD 5-min 1% AEP / AS/NZS 3500.3:2021");
    await stormSection.getByRole("button", { name: "Add catchment", exact: true }).click();
    const cat1 = fieldsetByLegend(stormSection, "Catchment 1");
    await fillExactLabel(cat1, "Catchment id", "RC-1");
    await fillExactLabel(cat1, "Outlet id (optional)", "DP-1");
    await fillOperand(cat1, "Roof area (m2)", "200", "H-301 Roof Drainage Plan");

    await host.getByRole("button", { name: "Calculate plumbing draft", exact: true }).click();
    const plmResult = host.locator('section[aria-label="Plumbing draft result"]');
    await plmResult.waitFor({ state: "visible", timeout: 15_000 });
    const plmText = await plmResult.innerText();
    for (const needle of ["18.4", "19", "CW-L1", "15.6", "1 in 60", "0.01"]) {
      assert.ok(plmText.includes(needle), `Plumbing result missing "${needle}"`);
    }

    // Verify NZ standards reference toggle
    await host.getByRole("button", { name: "New Zealand (NZBC G12-G13-E1 / PGDB)", exact: true }).click();
    assert.equal(
      await host.locator('section[aria-label="Plumbing standards and authority reference"]').getAttribute("data-jurisdiction-reference"),
      "NZ",
    );
    await host.getByRole("button", { name: "Australia (NCC PCA / AS/NZS 3500)", exact: true }).click();
    console.log("    [PASS] Plumbing worksheet calculation & jurisdiction toggle verified");

    assert.equal(consoleErrors.length, 0, `Browser console errors detected: ${consoleErrors.join(" | ")}`);
    assert.equal(pageErrors.length, 0, `Browser page errors detected: ${pageErrors.join(" | ")}`);
    console.log("  [PASS] 0 console errors, 0 page errors");
  } finally {
    await browser?.close();
  }
}

async function main() {
  runCliChecks();
  if (!cliOnly) {
    await runBrowserChecks();
  }
  console.log("\nALL PIPING E2E CHECKS PASSED.");
}

main().catch((err) => {
  console.error("\nPiping E2E failed:", err instanceof Error ? err.stack || err.message : String(err));
  process.exit(1);
});
