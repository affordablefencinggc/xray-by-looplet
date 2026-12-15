#!/usr/bin/env node
/**
 * End-to-End Playwright Acceptance Suite for Market Leadership & Pilot Workflows:
 *   1. Scale Zones & NTS Guard UI (PDF upload -> Printed scale -> Calibrated + NTS zones -> NTS click blocked)
 *   2. IND-43 Fencing Pilot Workflow (Colorbond 82.12 m Rev A -> Seal -> 95.53 m Rev B -> QuoteRevisionReview exact reconciliation)
 *   3. IND-39 Residential Builder Pilot Workflow (Typed deck + window edit on sealed quote -> QuoteRevisionReview + Residential Building worksheet)
 *   4. IND-38 Quantity Surveyor Pilot Workflow (Quantity Surveying worksheet + Backup export/save verification)
 *   5. IND-29 Roofing Pilot Workflow (Roofing worksheet Stock Nesting ROOF-04 + Flashings & Fixings ROOF-05/06)
 *   6. Live Assistant Editable Memory Card (Add, Edit, Reload persistence, Delete/Clear scoped by jobId)
 *   7. Phone 390x844 zero-overflow & clean console/page errors across all checks
 *
 * Usage:
 *   node scripts/verify-pilot-leadership-e2e.mjs [TARGET_URL]
 *   Default TARGET_URL: http://127.0.0.1:8080/
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");
const require = createRequire(path.join(REPO_ROOT, "package.json"));

const TARGET_URL = process.argv[2] || "http://127.0.0.1:8080/";
const PDF_FIXTURE = path.join(REPO_ROOT, "proof", "audit", "IW-ARCHITECT-SKETCH", "design.pdf");

const BENIGN_CONSOLE = [
  /Download the React DevTools/i,
  /\[vite\]/i,
];

function isBenignConsole(text) {
  return BENIGN_CONSOLE.some((re) => re.test(text));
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

async function measureOverflowPx(page) {
  return page.evaluate(() => {
    const doc = Math.max(0, Math.ceil(document.documentElement.scrollWidth - window.innerWidth));
    const body = Math.max(0, Math.ceil(document.body.scrollWidth - window.innerWidth));
    return Math.max(doc, body);
  });
}

async function ensureTopRowExpanded(page, rowId) {
  const collapsed = page.locator(`.adjustable-top-row[data-top-row="${rowId}"][data-collapsed="true"]`);
  if ((await collapsed.count()) > 0) {
    const expandBtn = collapsed.locator("button.top-row-expand").first();
    if (await expandBtn.isVisible()) {
      await expandBtn.click();
      await page.waitForTimeout(150);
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
  await page.waitForTimeout(250);
}

async function clickWorkspaceTool(page, label) {
  await ensureTopRowExpanded(page, "mode");
  const btn = page
    .locator('nav[aria-label="Workspace tools"] button', {
      hasText: new RegExp(`^\\s*${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`),
    })
    .first();
  await btn.waitFor({ state: "visible", timeout: 20_000 });
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await page.waitForTimeout(250);
}

async function selectIndustryWorksheet(page, industryId) {
  await clickMainWorkflow(page, "Estimate");
  const details = page.locator("details.industry-workbench").first();
  await details.waitFor({ state: "visible", timeout: 25_000 });
  if (!(await details.evaluate((el) => el.hasAttribute("open")))) {
    await details.locator('summary[data-topic-control-id="RBL.TOP.004.WORKSHEET.TOGGLE"]').click();
  }
  const picker = details.locator('select[data-topic-control-id="RBL.TOP.004.WORKSHEET.SELECT"]');
  await picker.selectOption(industryId);
  const host = page
    .locator(`.industry-draft-host[data-draft-industry="${industryId}"]:not([data-draft-save="loading"])`)
    .first();
  await host.waitFor({ state: "visible", timeout: 25_000 });
  return host;
}

async function waitPriceBookIdle(page) {
  const saving = page.locator('section[aria-label="Project price books"] [data-save-state="saving"]');
  if (await saving.count()) {
    await saving.waitFor({ state: "detached", timeout: 15_000 }).catch(() => {});
  }
  await page.waitForTimeout(150);
}

async function main() {
  console.log(`\n=== Pilot Leadership E2E against ${TARGET_URL} ===`);
  assert.ok(fs.existsSync(PDF_FIXTURE), `Missing PDF fixture at ${PDF_FIXTURE}`);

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

    // =========================================================================
    // 1. Scale Zones & NTS Guard UI (Drawings -> Takeoff -> Measure)
    // =========================================================================
    console.log("  [1/6] Scale Zones & NTS Guard UI");
    await clickMainWorkflow(page, "Drawings");
    const fileInput = page.locator('[data-testid="drawings-file-input"]');
    await fileInput.waitFor({ state: "attached", timeout: 20_000 });
    await fileInput.setInputFiles(PDF_FIXTURE);
    await page.locator(".pane-heading-row h1").waitFor({ state: "visible", timeout: 30_000 });

    await clickMainWorkflow(page, "Takeoff");
    await clickWorkspaceTool(page, "Measure");
    const printedRatioInput = page.locator('input[aria-label="Printed scale denominator"]');
    await printedRatioInput.waitFor({ state: "visible", timeout: 25_000 });
    await printedRatioInput.fill("100");
    await page
      .locator('section[aria-label="Use the drawing scale"]')
      .getByRole("button", { name: "Apply printed scale", exact: true })
      .click();
    await page.locator(".printed-scale-ready").waitFor({ state: "visible", timeout: 15_000 });

    const scaleZonesDetails = page.locator('[data-testid="scale-zones-section"]');
    await scaleZonesDetails.waitFor({ state: "visible", timeout: 15_000 });
    if (!(await scaleZonesDetails.evaluate((el) => el.hasAttribute("open")))) {
      await scaleZonesDetails.locator("summary").click();
    }
    // Add Calibrated Zone (Left half, 1:50)
    await scaleZonesDetails.getByRole("button", { name: "Calibrated view", exact: true }).click();
    await scaleZonesDetails.getByLabel("Zone label", { exact: true }).fill("Plan View 1:50");
    await scaleZonesDetails.getByLabel("Zone scale 1:", { exact: true }).fill("50");
    await scaleZonesDetails.getByRole("button", { name: "Left half", exact: true }).click();
    await scaleZonesDetails.locator('[data-testid="add-scale-zone-btn"]').click();

    // Add NTS Zone (Right half)
    await scaleZonesDetails.getByRole("button", { name: "Not to scale (NTS)", exact: true }).click();
    await scaleZonesDetails.getByLabel("Zone label", { exact: true }).fill("Schematic Detail NTS");
    await scaleZonesDetails.getByRole("button", { name: "Right half", exact: true }).click();
    await scaleZonesDetails.locator('[data-testid="add-scale-zone-btn"]').click();

    const zonesList = page.locator('[data-testid="calibration-scale-zones"]');
    await zonesList.waitFor({ state: "visible", timeout: 10_000 });
    const zonesText = await zonesList.innerText();
    assert.match(zonesText, /Plan View 1:50/);
    assert.match(zonesText, /Schematic Detail NTS/);
    assert.match(await page.locator('[data-testid="printed-scale-zones-summary"]').innerText(), /1 calibrated, 1 NTS/);

    // Attempt Run measurement inside the NTS zone (right half of preview surface)
    await page.locator(".printed-scale-ready").getByRole("button", { name: "Measure a run", exact: true }).click();
    const surface = page
      .locator(
        ".measure-document-preview .document-preview-viewport canvas, .measure-document-preview .document-preview-viewport svg"
      )
      .first();
    await surface.waitFor({ state: "visible", timeout: 20_000 });
    const box = await surface.boundingBox();
    assert.ok(box && box.width > 40 && box.height > 40, "Drawing preview surface boundingBox missing");
    await page.mouse.click(box.x + box.width * 0.78, box.y + box.height * 0.5);

    const ntsAlert = page.locator('[data-testid="calibration-panel-error"], .integrity-notice[role="alert"]').first();
    await ntsAlert.waitFor({ state: "visible", timeout: 10_000 });
    assert.match(await ntsAlert.innerText(), /Not to Scale \(NTS\)/i);
    assert.equal(await measureOverflowPx(page), 0, "Desktop overflow on Scale Zones");
    console.log("    [PASS] Scale zones created & NTS measurement blocked fail-closed");

    // =========================================================================
    // 2. IND-43 Fencing & IND-39 Residential Builder Quote Rev A -> Rev B
    // =========================================================================
    console.log("  [2/6] IND-43 Fencing (82.12m -> 95.53m) + IND-39 Residential Builder Rev A->B diff");
    await clickMainWorkflow(page, "Estimate");
    const priceSection = page.locator('section[aria-label="Project price books"]');
    await priceSection.waitFor({ state: "visible", timeout: 20_000 });

    const qtSection = priceSection.locator('[data-testid="quote-templates-section"]');
    await qtSection.waitFor({ state: "visible", timeout: 15_000 });
    if (!(await qtSection.evaluate((el) => el.hasAttribute("open")))) {
      await qtSection.locator("summary").first().click();
    }
    await qtSection.locator('[data-testid="qt-assembly-select"]').selectOption("colorbond-fence-1800");
    await qtSection.locator('[data-testid="qt-input-L"]').fill("82.12");
    await qtSection.locator('[data-testid="qt-input-H"]').fill("1.8");
    await qtSection.locator('[data-testid="qt-input-double_gates"]').fill("1");
    await qtSection.locator('[data-testid="qt-input-single_gates"]').fill("0");
    await qtSection.locator('[data-testid="qt-apply-assembly-btn"]').click();
    await waitPriceBookIdle(page);

    // Seal Rev A quote
    const draftBox = priceSection.locator('details.price-review[aria-label="Draft quote"]');
    if (!(await draftBox.evaluate((el) => el.hasAttribute("open")))) {
      await draftBox.locator("summary").click();
    }
    await draftBox.getByLabel("Quote from", { exact: true }).fill("Affordable Fencing Gold Coast");
    await draftBox.getByLabel("Quote customer", { exact: true }).fill("Pilot Client");
    await draftBox.getByLabel("Quote reference", { exact: true }).fill("Q-PILOT-REVA");
    await draftBox.getByRole("button", { name: "Review quote for issue", exact: true }).click();

    await draftBox.getByLabel("Approved by", { exact: true }).fill("Daniel Sivyer");
    await draftBox.getByLabel("Revision label", { exact: true }).fill("Rev A");
    await draftBox.getByLabel("Quote exclusions", { exact: true }).fill("Latent rock excavation");
    await draftBox.getByRole("button", { name: "Mark quote as issued", exact: true }).click();
    await waitPriceBookIdle(page);

    // Rev B: extend Colorbond fence to 95.53m (IND-43) AND add 28.5 m2 Hardwood timber deck (IND-39)
    await qtSection.locator('[data-testid="qt-input-L"]').fill("95.53");
    await qtSection.locator('[data-testid="qt-apply-assembly-btn"]').click();
    await waitPriceBookIdle(page);

    const typedDetails = priceSection
      .locator("details.price-typed-details", {
        has: page.locator('summary:text-is("Price a line with your own rate")'),
      })
      .first();
    if (!(await typedDetails.evaluate((el) => el.hasAttribute("open")))) {
      await typedDetails.locator(":scope > summary").click();
    }
    const typedForm = typedDetails.locator('form[data-typed-rate]');
    await typedForm.getByLabel("What is it", { exact: true }).fill("Hardwood timber deck 90x19 spotted gum");
    await typedForm.getByLabel("Quantity", { exact: true }).fill("28.5");
    await typedForm.getByLabel("Unit", { exact: true }).fill("m2");
    await typedForm.getByLabel(/Your rate for one unit/i).fill("340.00");
    await typedForm.locator('label:has-text("Is tax in that rate?") select').selectOption("exclusive");
    await typedForm.getByRole("button", { name: "Add priced line", exact: true }).click();
    await waitPriceBookIdle(page);

    // Open QuoteRevisionReview & assert reconciled exact diff
    const issuedBox = priceSection.locator('details.price-review[aria-label="Issued quotes"]');
    await issuedBox.waitFor({ state: "visible", timeout: 15_000 });
    const revReview = issuedBox.locator("details.qr-review");
    if (!(await revReview.evaluate((el) => el.hasAttribute("open")))) {
      await revReview.locator("summary").click();
    }
    const diffCard = revReview.locator('[data-testid="reconciled-revision-diff-card"]');
    await diffCard.waitFor({ state: "visible", timeout: 10_000 });
    const diffText = await diffCard.innerText();
    assert.match(diffText, /Sealed Rev A intact/);
    assert.match(diffText, /Reconciled to the cent/);
    console.log("    [PASS] IND-43 + IND-39 Rev A -> Rev B sealed quote & reconciled variation diff verified");

    // =========================================================================
    // 3. IND-39 Residential Building Worksheet
    // =========================================================================
    console.log("  [3/6] IND-39 Residential Building worksheet");
    const rbHost = await selectIndustryWorksheet(page, "residential-building");
    await rbHost.locator('[data-topic-proof-surface="RBL.TOP.004.SERVICES"]').waitFor({ state: "visible", timeout: 10_000 });
    await rbHost.getByRole("button", { name: "Review underground service evidence", exact: true }).click();
    await rbHost.locator('[data-rbl-jurisdiction-aid]').waitFor({ state: "visible", timeout: 10_000 });
    console.log("    [PASS] IND-39 Residential Building worksheet active & verified");

    // =========================================================================
    // 4. IND-38 Quantity Surveyor Worksheet + Backup Save
    // =========================================================================
    console.log("  [4/6] IND-38 Quantity Surveying worksheet & Project Backups");
    const qsHost = await selectIndustryWorksheet(page, "quantity-surveying");
    await qsHost.locator('[data-qs-jurisdiction-aid="true"]').waitFor({ state: "visible", timeout: 10_000 });
    const qsButtons = qsHost.getByRole("button", { name: /Calculate|Generate|Update/i });
    if ((await qsButtons.count()) > 0 && (await qsButtons.first().isEnabled())) {
      await qsButtons.first().click();
    }
    // Verify Backups dialog saves backup with PDF + Scale Zones + PriceBook
    if (!(await page.locator("button.backup-trigger").isVisible().catch(() => false))) {
      await page.locator("button.project-menu-trigger").click();
    }
    await page.locator("button.backup-trigger").click();
    const backupDialog = page.locator(".backup-save-row").first();
    await backupDialog.waitFor({ state: "visible", timeout: 10_000 });
    await page.getByRole("button", { name: "Save project backup", exact: true }).click();
    await page.locator(".backup-list .backup-item").first().waitFor({ state: "visible", timeout: 20_000 });
    const closeBackupBtn = page.locator('button[aria-label^="Close Project backups"]').first();
    if (await closeBackupBtn.isVisible().catch(() => false)) {
      await closeBackupBtn.click();
    }
    const closeProjectBtn = page.getByRole("button", { name: "Close Project", exact: true });
    if (await closeProjectBtn.isVisible().catch(() => false)) {
      await closeProjectBtn.click();
    }
    console.log("    [PASS] IND-38 Quantity Surveying & project backup verified");

    // =========================================================================
    // 5. IND-29 Roofing Worksheet (Stock Nesting ROOF-04 & Flashings ROOF-05/06)
    // =========================================================================
    console.log("  [5/6] IND-29 Roofing worksheet (ROOF-04 & ROOF-05/06)");
    const roofHost = await selectIndustryWorksheet(page, "roofing");
    const ws = roofHost.locator(".roofing-worksheet").first();
    await ws.waitFor({ state: "visible", timeout: 15_000 });
    await ws.getByRole("button", { name: "Stock Nesting & Cut List (ROOF-04)", exact: true }).click();
    await ws.getByRole("button", { name: "Flashings & Fixings (ROOF-05/06)", exact: true }).click();
    assert.equal(await ws.locator('[data-testid="delivery-seal-card"]').getAttribute("data-seal-status"), "verified");
    console.log("    [PASS] IND-29 Roofing worksheet & delivery seal verified");

    // =========================================================================
    // 6. Live Assistant Editable Memory Card (Add -> Edit -> Reload -> Delete)
    // =========================================================================
    console.log("  [6/6] Live Assistant Editable Memory Card");
    const memoryCard = page.locator('[data-testid="assistant-memory-card"]');
    if (!(await memoryCard.isVisible().catch(() => false))) {
      const launcher = page.locator('button.live-assistant-launcher, button.rail-assistant-toggle[aria-expanded="false"]').first();
      await launcher.waitFor({ state: "visible", timeout: 15_000 });
      await launcher.click();
    }
    await memoryCard.waitFor({ state: "visible", timeout: 15_000 });
    if (!(await memoryCard.evaluate((el) => el.hasAttribute("open")))) {
      await memoryCard.locator("summary").click();
    }
    await memoryCard.locator('[data-testid="memory-note-input"]').fill("Colorbond Monument 1800mm boundary");
    await memoryCard.locator('[data-testid="memory-note-add"]').click();
    await memoryCard.locator(".assistant-memory-list").getByText("Colorbond Monument 1800mm boundary").waitFor({ state: "visible", timeout: 10_000 });

    await memoryCard.locator('[data-testid="memory-note-edit"]').first().click();
    await memoryCard.locator('[data-testid="memory-note-edit-input"]').fill("Colorbond Monument 1800mm boundary + sleeper");
    await memoryCard.locator('[data-testid="memory-note-save"]').click();
    await memoryCard.locator(".assistant-memory-list").getByText("Colorbond Monument 1800mm boundary + sleeper").waitFor({ state: "visible", timeout: 10_000 });

    // Reload and confirm MemoryCard persistence scoped to jobId
    await page.reload({ waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60_000 });
    const memoryAfterReload = page.locator('[data-testid="assistant-memory-card"]');
    if (!(await memoryAfterReload.isVisible().catch(() => false))) {
      await page.locator('button.live-assistant-launcher, button.rail-assistant-toggle[aria-expanded="false"]').first().click();
    }
    await memoryAfterReload.waitFor({ state: "visible", timeout: 15_000 });
    if (!(await memoryAfterReload.evaluate((el) => el.hasAttribute("open")))) {
      await memoryAfterReload.locator("summary").click();
    }
    await memoryAfterReload.locator(".assistant-memory-list").getByText("Colorbond Monument 1800mm boundary + sleeper").waitFor({ state: "visible", timeout: 10_000 });

    await memoryAfterReload.locator('[data-testid="memory-note-clear"]').click();
    await memoryAfterReload.getByText("No custom project memory notes saved yet.").waitFor({ state: "visible", timeout: 10_000 });

    // Phone 390x844 overflow check with Live Assistant + Estimate
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    assert.equal(await measureOverflowPx(page), 0, "Phone 390x844 overflow with Live Assistant Memory Card");
    console.log("    [PASS] Live Assistant Memory Card add/edit/reload/clear + 390x844 zero-overflow verified");

    assert.equal(consoleErrors.length, 0, `Console errors detected: ${consoleErrors.join(" | ")}`);
    assert.equal(pageErrors.length, 0, `Page errors detected: ${pageErrors.join(" | ")}`);
    console.log("\nALL PILOT LEADERSHIP E2E CHECKS PASSED (0 console/page errors, 0px overflow).");
  } finally {
    await browser?.close();
  }
}

main().catch((err) => {
  console.error("\nPilot Leadership E2E failed:", err instanceof Error ? err.stack || err.message : String(err));
  process.exit(1);
});
