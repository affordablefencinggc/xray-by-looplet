#!/usr/bin/env node
/**
 * Standalone ESM Playwright E2E QA Suite:
 *   1. Quantity Surveyor / Estimator (Estimate -> Costs & pricing, QS worksheet, Price Books, Quote Seal, Cost Control, Settings Price Sheets)
 *   2. Manufacturing / CNC Fabrication Engineer (Visualise -> 3D viewer -> Engineering 3D -> Manufacturing & CAM 3D + Settings -> Administration -> Discipline modules -> M)
 *   3. Commercial / Programme Manager (Engineering 3D -> Programme · Carbon · FM (J·W·O) + Settings -> Administration -> Discipline modules -> J)
 *   4. Sustainability / Carbon Assessor (Settings -> Administration -> Discipline modules -> W)
 *   5. Operations / Facilities Manager (Settings -> Administration -> Discipline modules -> O)
 *
 * Dual-viewport verification: Desktop 1440x900 & Phone 390x844
 * Checks: 0 consoleErrors, 0 pageErrors, 0px horizontal overflow at every step.
 *
 * Usage:
 *   node C:\repos\xray-engine-codex-t1\scripts\e2e-industries\e2e-qs-cam-programme-fm.mjs [url]
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { createRequire } from "node:module";

const require = createRequire("C:/repos/xray-engine-codex-t1/package.json");
const { chromium } = require("playwright");

const TARGET_URL = process.argv[2] || "http://127.0.0.1:8129/";
const REPORT_PATH =
  "C:\\Users\\danie\\.gemini\\antigravity\\brain\\7ae6602f-612a-4d26-838e-30faa2e39d39\\industry-qa\\report-04-qs-cam-programme-fm.json";

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "phone", width: 390, height: 844 },
];

const SUPPLIER_CSV = [
  "Stock code,Description,Unit,Rate,Pack,Stock,Delivery",
  "CONC-N32,32 MPa Ready-Mix Structural Concrete,m3,295.00,1 m3,In stock,Ex-batching plant",
  "STL-250PL,AS/NZS 3678 Gr250 Steel Plate 12mm,m2,188.50,2400x1200 sheet,3 days,Metro crane truck",
  "FNC-CB18,1800mm Colorbond Fence Supply & Install,m,185.00,2.35m bay,5 days,Site drop",
].join("\r\n");

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

async function launchBrowser() {
  const baseArgs = ["--no-sandbox", "--disable-dev-shm-usage"];
  const attempts =
    process.platform === "win32"
      ? [
          { headless: true, channel: "msedge", args: baseArgs },
          { headless: true, args: baseArgs },
          { headless: true, channel: "chrome", args: baseArgs },
        ]
      : [
          { headless: true, args: baseArgs },
          { headless: true, channel: "chrome", args: baseArgs },
        ];

  let lastErr;
  for (const opts of attempts) {
    try {
      const browser = await chromium.launch(opts);
      return { browser, launchChannel: opts.channel ?? "chromium-bundled" };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

async function measureOverflowPx(page) {
  return page.evaluate(() => {
    const doc = Math.max(0, Math.ceil(document.documentElement.scrollWidth - window.innerWidth));
    const body = Math.max(0, Math.ceil(document.body.scrollWidth - window.innerWidth));
    return Math.max(doc, body);
  });
}

async function setRangeValue(locator, value) {
  await locator.scrollIntoViewIfNeeded();
  await locator.fill(String(value));
  const actual = await locator.inputValue();
  if (actual !== String(value)) {
    await locator.evaluate((el, v) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
      setter?.call(el, String(v));
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }, value);
  }
}

async function waitPriceBookIdle(page) {
  const saving = page.locator('section[aria-label="Project price books"] [data-save-state="saving"]');
  if (await saving.count()) {
    await saving.waitFor({ state: "detached", timeout: 15_000 }).catch(() => {});
  }
  await page.waitForTimeout(150);
}

async function openMainTab(page, label) {
  const btn = page.locator('nav[aria-label="Main workflow"]').getByRole("button", { name: label, exact: true });
  await btn.scrollIntoViewIfNeeded();
  await btn.click({ timeout: 15_000 });
  await page.waitForTimeout(250);
}

async function openSettingsSection(page, sectionName) {
  const settingsAside = page.locator('aside.workspace-settings[aria-label="Settings"]');
  if (!(await settingsAside.isVisible().catch(() => false))) {
    const opener = page.locator("header.studio-header").getByRole("button", { name: "Settings", exact: true });
    if (!(await opener.isVisible().catch(() => false))) {
      const phoneMenu = page.locator('button[data-testid="phone-header-menu-toggle"]').first();
      if (await phoneMenu.isVisible().catch(() => false)) {
        await phoneMenu.click();
        await page.waitForTimeout(200);
      }
    }
    await opener.scrollIntoViewIfNeeded();
    await opener.click({ timeout: 15_000 });
    await settingsAside.waitFor({ state: "visible", timeout: 15_000 });
  }
  const secBtn = settingsAside
    .locator('nav[aria-label="Settings sections"]')
    .getByRole("button", { name: sectionName, exact: true });
  await secBtn.scrollIntoViewIfNeeded();
  await secBtn.click({ timeout: 15_000 });
  await page.waitForTimeout(200);
  return settingsAside;
}

async function closeSettings(page) {
  const settingsAside = page.locator('aside.workspace-settings[aria-label="Settings"]');
  if (await settingsAside.isVisible().catch(() => false)) {
    const closeBtn = settingsAside.getByRole("button", { name: "Close settings", exact: true });
    await closeBtn.scrollIntoViewIfNeeded();
    await closeBtn.click({ timeout: 15_000 });
    await settingsAside.waitFor({ state: "hidden", timeout: 15_000 });
  }
}

async function runViewportSuite(browser, vp) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 1,
    acceptDownloads: true,
  });
  await context.addInitScript(() => {
    Element.prototype.requestPointerLock = function () {
      return Promise.reject(new DOMException("Pointer lock disabled in automated QA", "NotSupportedError"));
    };
  });

  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(String(err?.message || err));
  });
  page.on("response", (res) => {
    if (res.status() >= 500) {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  const steps = [];

  async function step(id, role, title, fn) {
    const started = Date.now();
    const consoleBefore = consoleErrors.length;
    const pageErrBefore = pageErrors.length;
    let details = {};
    let error = null;
    try {
      details = (await fn()) || {};
    } catch (err) {
      error = String(err?.message || err);
    }
    const overflowPx = await measureOverflowPx(page).catch(() => -1);
    const stepConsoleErrors = consoleErrors.slice(consoleBefore);
    const stepPageErrors = pageErrors.slice(pageErrBefore);
    const passed =
      !error && overflowPx === 0 && stepConsoleErrors.length === 0 && stepPageErrors.length === 0;
    const entry = {
      id,
      role,
      title,
      passed,
      durationMs: Date.now() - started,
      overflowPx,
      consoleErrors: stepConsoleErrors,
      pageErrors: stepPageErrors,
      details,
      ...(error ? { error } : {}),
    };
    steps.push(entry);
    const tag = passed ? "PASS" : "FAIL";
    console.log(
      `[${vp.name} ${vp.width}x${vp.height}] [${tag}] ${id} — ${title} (overflow=${overflowPx}px, err=${error ? error.slice(0, 120) : "none"})`
    );
    return entry;
  }

  try {
    // 0. Boot & Hydration
    await step("BOOT-01", "Platform", "Load X-Ray workspace & wait for ready hydration", async () => {
      const resp = await page.goto(TARGET_URL, { waitUntil: "domcontentloaded", timeout: 60_000 });
      assert(resp && resp.status() < 400, `Expected HTTP < 400, got ${resp?.status()}`);
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60_000 });
      await page.waitForSelector('nav[aria-label="Main workflow"]', { timeout: 20_000 });
      return { httpStatus: resp.status() };
    });

    // =========================================================================
    // ROLE 1: QUANTITY SURVEYOR / ESTIMATOR
    // =========================================================================
    await step("QS-01", "Quantity Surveyor", "Open Estimate -> Costs & pricing & Quantity classification worksheet", async () => {
      await openMainTab(page, "Estimate");
      const toolsNav = page.locator('nav[aria-label="Workspace tools"]');
      const costTab = toolsNav.getByRole("button", { name: "Costs & pricing", exact: true });
      await costTab.waitFor({ state: "visible", timeout: 15_000 });
      await page.locator(".cost-workspace").waitFor({ state: "visible", timeout: 15_000 });

      const detailsEl = page.locator("details.industry-workbench");
      await detailsEl.waitFor({ state: "visible", timeout: 15_000 });
      const isOpen = await detailsEl.evaluate((el) => el.hasAttribute("open"));
      if (!isOpen) {
        await detailsEl.locator('summary[data-topic-control-id="RBL.TOP.004.WORKSHEET.TOGGLE"]').click();
      }
      const picker = detailsEl.locator('select[data-topic-control-id="RBL.TOP.004.WORKSHEET.SELECT"]');
      await picker.selectOption("quantity-surveying");
      await page.locator('[data-draft-industry="quantity-surveying"]').waitFor({ state: "visible", timeout: 15_000 });
      await page.locator('section[aria-label="Quantity surveying draft"]').waitFor({ state: "visible", timeout: 15_000 });
      return { worksheet: "quantity-surveying" };
    });

    await step("QS-02", "Quantity Surveyor", "Build AIQS/ANZSMM 2-level hierarchy, add BOQ rows, verify rollup & QS-03 provenance ledger", async () => {
      const qs = page.locator('section[aria-label="Quantity surveying draft"]');
      await qs.getByLabel("Hierarchy name", { exact: true }).fill("AIQS-ANZSMM-CostPlan");
      await qs.getByLabel("Hierarchy revision", { exact: true }).fill("Rev-1.0");

      const addClassBtn = qs.getByRole("button", { name: "Add classification", exact: true });
      await addClassBtn.click();
      await addClassBtn.click();

      await qs.getByLabel("Classification code 1", { exact: true }).fill("SB");
      await qs.getByLabel("Classification label 1", { exact: true }).fill("Substructure & Footings");
      await qs.getByLabel("Classification code 2", { exact: true }).fill("SB.01");
      await qs.getByLabel("Classification label 2", { exact: true }).fill("Strip & Pad Footings (32 MPa)");
      const parentSelect = qs.locator("label", { hasText: /^Parent classification 2/ }).locator("select");
      await parentSelect.selectOption({ label: "SB · Substructure & Footings" });

      const addQtyBtn = qs.getByRole("button", { name: "Add quantity", exact: true });
      await addQtyBtn.click();
      await addQtyBtn.click();

      await qs.getByLabel("Item reference 1", { exact: true }).fill("BOQ-SB-01");
      await qs.getByLabel("Quantity 1", { exact: true }).fill("42.5");
      await qs.getByLabel("Unit 1", { exact: true }).fill("m3");
      const assign1 = qs.locator("label", { hasText: /^Assign item 1/ }).locator("select");
      await assign1.selectOption({ label: "SB.01 · Strip & Pad Footings (32 MPa)" });

      await qs.getByLabel("Item reference 2", { exact: true }).fill("BOQ-SB-02");
      await qs.getByLabel("Quantity 2", { exact: true }).fill("18.0");
      await qs.getByLabel("Unit 2", { exact: true }).fill("m3");
      const assign2 = qs.locator("label", { hasText: /^Assign item 2/ }).locator("select");
      await assign2.selectOption({ label: "SB.01 · Strip & Pad Footings (32 MPa)" });

      await qs.getByRole("button", { name: "Calculate classification", exact: true }).click();

      const report = qs.locator('section[aria-label="Quantity classification report"]');
      await report.waitFor({ state: "visible", timeout: 15_000 });
      const reportText = await report.innerText();
      assert(reportText.includes("60.5"), `Expected exact BOQ sum 60.5 m3 in report`);
      assert(await report.locator(".qs-overlap-warning-banner").isVisible(), "Overlap double-counting warning banner missing");
      assert(
        await report.getByTestId("export-hierarchical-csv-btn").isEnabled(),
        "Hierarchical CSV export button should be enabled"
      );

      // Warm Studio check on .qs-hierarchy-section (not #0f172a / #1e293b)
      const qsHier = report.locator(".qs-hierarchy-section").first();
      await qsHier.waitFor({ state: "visible", timeout: 10_000 });
      const qsHierBg = await qsHier.evaluate((el) => getComputedStyle(el).backgroundColor);
      assert(
        qsHierBg !== "rgb(15, 23, 42)" && qsHierBg !== "rgb(30, 41, 59)" && qsHierBg !== "#0f172a" && qsHierBg !== "#1e293b",
        `Expected Warm Studio background on .qs-hierarchy-section, got ${qsHierBg}`
      );

      // Verify QS-03 binding ledger fails closed for unbound manual rows
      const ledger = qs.getByTestId("qs-item-binding-ledger");
      await ledger.waitFor({ state: "visible", timeout: 10_000 });
      const row1Status = await ledger.getByTestId("qs-binding-row-BOQ-SB-01").getAttribute("data-binding-status");
      const row2Status = await ledger.getByTestId("qs-binding-row-BOQ-SB-02").getAttribute("data-binding-status");
      assert(row1Status === "unbound" && row2Status === "unbound", `Expected unbound ledger rows, got ${row1Status}/${row2Status}`);
      assert(await ledger.getByTestId("qs-binding-withheld-notice").isVisible(), "Pricing withheld alert missing in ledger");

      // Verify QSWorksheet & measured-cost guard
      await qs.getByTestId("qs-cost-worksheet").waitFor({ state: "visible", timeout: 10_000 });
      const hintVisible = await qs.locator('[data-conditional-hint="measured-cost"]').isVisible();
      assert(hintVisible, "Expected measured-cost guard hint when no calibrated drawing is open");

      // Collapse industry workbench afterwards to keep scroll tight
      await page.locator('details.industry-workbench > summary[data-topic-control-id="RBL.TOP.004.WORKSHEET.TOGGLE"]').click();

      return { totalM3: "60.5", row1Status, row2Status, overlapWarningVisible: true, measuredCostGuarded: hintVisible };
    });

    await step("QS-03", "Quantity Surveyor", "Import Supplier Price Book CSV, apply supplier rate & add direct typed rate", async () => {
      const pb = page.locator('section[aria-label="Project price books"]');
      await pb.waitFor({ state: "visible", timeout: 15_000 });

      await pb.locator(".price-tabs").getByRole("button", { name: /Import price sheet/ }).click();
      await pb.locator('input[aria-label="Supplier price file"]').setInputFiles({
        name: "aus-qs-rates-2026.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(SUPPLIER_CSV, "utf8"),
      });

      await page.locator('section[aria-label="Project price books"][data-price-import-state="ready"]').waitFor({ timeout: 15_000 });
      const importFields = pb.locator(".price-fields").first();
      await importFields.locator("label", { hasText: /^Price book name/ }).locator("input").fill("Australian Concrete & Steel Q4");
      await importFields.locator("label", { hasText: /^Supplier/ }).locator("input").fill("Boral & BlueScope Trade");
      await importFields.locator("label", { hasText: /^Currency code/ }).locator("input").fill("AUD");
      await importFields.locator("label", { hasText: /^Tax basis/ }).locator("select").selectOption("exclusive");
      await importFields.locator("label", { hasText: /^Tax percent \(optional\)/ }).locator("input").fill("10");
      await importFields.locator("label", { hasText: /^Effective date/ }).locator("input").fill("2026-10-01");
      await importFields.locator("label", { hasText: /^Source reference/ }).locator("input").fill("BORAL-QLD-2026-Q4");

      await pb.getByRole("button", { name: "Review import", exact: true }).click();
      await pb.locator(".price-review", { hasText: "Review before saving" }).waitFor({ state: "visible", timeout: 10_000 });
      await pb.getByRole("button", { name: "Save reviewed price book", exact: true }).click();
      await waitPriceBookIdle(page);

      // Library tab should now show our imported price book
      const bookCard = pb.locator("article.price-book-card", { hasText: "Australian Concrete & Steel Q4" });
      await bookCard.waitFor({ state: "visible", timeout: 15_000 });
      await bookCard.locator("summary", { hasText: /Browse 3 rates/ }).click();
      await bookCard.getByRole("button", { name: "Use rate", exact: true }).first().click();

      // Review priced line on Priced worksheet tab
      const lineReview = pb.locator(".price-review", { hasText: "Review priced line" });
      await lineReview.waitFor({ state: "visible", timeout: 10_000 });
      await lineReview.locator("label", { hasText: /^Quantity \(/ }).locator("input").fill("42.5");
      const amountText = await lineReview.locator(".price-amount").innerText();
      assert(amountText.includes("12537.50"), `Expected 42.5 x 295.00 = 12537.50, got: ${amountText}`);
      await lineReview.getByRole("button", { name: /Add reviewed priced line/ }).click();
      await waitPriceBookIdle(page);

      const summary = pb.getByTestId("price-lines-summary");
      await summary.waitFor({ state: "visible", timeout: 10_000 });
      assert((await summary.innerText()).includes("1 priced line"), "Expected 1 priced line");

      // Add a direct estimator-typed rate
      const typedDetails = pb.locator("details.price-typed-details");
      if (!(await typedDetails.evaluate((el) => el.hasAttribute("open")))) {
        await typedDetails.locator("summary").first().click();
      }
      const typedForm = pb.locator("form[data-typed-rate]");
      await typedForm.locator("label", { hasText: /^What is it/ }).locator("input").fill("N16 Reinforcing Mesh & Bar Supply/Fix");
      await typedForm.locator("label", { hasText: /^Quantity/ }).locator("input").fill("3.5");
      await typedForm.locator("label", { hasText: /^Unit/ }).locator("input").fill("tonne");
      await typedForm.locator("label", { hasText: /^Your rate for one unit/ }).locator("input").fill("2650.00");
      await typedForm.locator("label", { hasText: /^Is tax in that rate\?/ }).locator("select").selectOption("exclusive");
      await typedForm.locator("label", { hasText: /^Tax percent \(optional\)/ }).locator("input").fill("10");
      await typedForm.getByRole("button", { name: /Add priced line/ }).click();
      await waitPriceBookIdle(page);

      await page.waitForFunction(
        () => document.querySelector('[data-testid="price-lines-summary"]')?.textContent?.includes("2 priced lines"),
        null,
        { timeout: 15_000 }
      );
      return { supplierLineAmount: "AUD 12537.50", pricedLinesCount: 2 };
    });

    await step("QS-04", "Quantity Surveyor", "Add Preliminaries, Escalation & Margin Adjustments, Seal Quote & run Cost Control", async () => {
      const pb = page.locator('section[aria-label="Project price books"]');
      const wsTab = pb.locator(".price-tabs").getByRole("button", { name: /^Priced worksheet/ });
      if ((await wsTab.getAttribute("aria-pressed")) !== "true") {
        await wsTab.click();
        await page.waitForTimeout(200);
      }

      // 1. Preliminaries
      const prelim = pb.locator('[aria-label="Preliminaries and site allowances"]');
      await prelim.locator('input[aria-label="Preliminary label"]').fill("Site Establishment & Supervision");
      await prelim.locator('select[aria-label="Preliminary kind"]').selectOption("time-related");
      await prelim.locator('input[aria-label="Preliminary currency"]').fill("AUD");
      await prelim.locator('select[aria-label="Preliminary tax basis"]').selectOption("exclusive");
      await prelim.locator('input[aria-label="Preliminary tax percent"]').fill("10");
      await prelim.locator('input[aria-label="Preliminary weekly rate"]').fill("2400.00");
      await prelim.locator('input[aria-label="Preliminary weeks"]').fill("4");
      await prelim.locator('input[aria-label="Preliminary source"]').fill("AIQS Preliminaries Schedule Sec 1");
      await prelim.locator('input[aria-label="Not already in measured rates"]').check();
      await prelim.getByRole("button", { name: "Add preliminary", exact: true }).click();
      await waitPriceBookIdle(page);
      const prelimCard = prelim.locator('[data-preliminary="Site Establishment & Supervision"]');
      await prelimCard.waitFor({ state: "visible", timeout: 10_000 });
      assert((await prelimCard.innerText()).includes("9600.00"), "Expected preliminary AUD 9600.00");

      // 2. Escalation
      const esc = pb.locator('[aria-label="Escalation"]');
      await esc.locator('input[aria-label="Escalation name"]').fill("AIQS BCI Q4 2026");
      await esc.locator('input[aria-label="Escalation percent"]').fill("3.5");
      await esc.locator('input[aria-label="Escalation rates dated on or before"]').fill("2026-12-31");
      await esc.locator('input[aria-label="Escalation effective date"]').fill("2026-12-01");
      await esc.locator('input[aria-label="Escalation source"]').fill("AIQS Building Cost Index");
      await esc.locator('input[aria-label="Escalation reviewed by"]').fill("A. Patel CQS");
      await esc.getByRole("button", { name: "Save reviewed escalation", exact: true }).click();
      await waitPriceBookIdle(page);
      await esc.getByText("Reviewed escalations (1)").waitFor({ state: "visible", timeout: 10_000 });

      // 3. Adjustments (Discount 0% / Contingency 5% / Margin 10%)
      const adj = pb.locator('[aria-label="Discount, contingency and margin"]');
      await adj.locator('input[aria-label="Discount percent"]').fill("0");
      await adj.locator('input[aria-label="Contingency percent"]').fill("5");
      await adj.locator('input[aria-label="Margin percent"]').fill("10");
      await adj.locator('input[aria-label="Adjustment basis"]').fill("AIQS Stage C Contingency 5% + Margin 10%");
      await adj.getByRole("button", { name: "Save adjustments", exact: true }).click();
      await waitPriceBookIdle(page);
      await adj.getByText("No adjustments saved.").waitFor({ state: "hidden", timeout: 10_000 });
      const adjText = await adj.innerText();
      assert(!adjText.includes("DOES NOT RECONCILE"), "Adjustments did not reconcile");

      // 4. Draft Quote -> Review -> Seal & Issue
      const draftQuote = pb.locator('details[aria-label="Draft quote"]');
      if (!(await draftQuote.evaluate((el) => el.hasAttribute("open")))) {
        await draftQuote.locator("summary").click();
      }
      await draftQuote.locator('input[aria-label="Quote from"]').fill("Pacific QS & Estimating Pty Ltd");
      await draftQuote.locator('input[aria-label="Quote customer"]').fill("Harbourline Developments");
      await draftQuote.locator('input[aria-label="Quote reference"]').fill(`Q-QS-${vp.name.toUpperCase()}-01`);
      await draftQuote.locator('input[aria-label="Quote site address"]').fill("42 Pacific Parade, Coolangatta QLD");
      await draftQuote.getByRole("button", { name: "Review quote for issue", exact: true }).click();

      const qReview = draftQuote.locator('[aria-label="Quote issue review"]');
      await qReview.waitFor({ state: "visible", timeout: 10_000 });
      assert(!(await qReview.innerText()).includes("DOES NOT RECONCILE"), "Quote breakdown failed reconciliation");
      await qReview.locator('input[aria-label="Approved by"]').fill("A. Patel CQS");
      await qReview.locator('input[aria-label="Revision label"]').fill("Rev A");
      await qReview.locator('textarea[aria-label="Quote exclusions"]').fill("Rock excavation and contaminated soil disposal");
      await qReview.getByRole("button", { name: "Mark quote as issued", exact: true }).click();
      await waitPriceBookIdle(page);

      const sealedApproval = pb.locator('[aria-label="Sealed approval"]');
      await sealedApproval.waitFor({ state: "visible", timeout: 15_000 });
      const sealText = await sealedApproval.innerText();
      assert(
        sealText.includes("Seal verified: the content still matches its hash and the total reconciles."),
        `Expected verified SHA-256 seal, got: ${sealText.slice(0, 200)}`
      );

      // 5. Post-contract Variations, Cost to Date & ETC Forecast (CostControlSection)
      const cc = pb.locator('[aria-label="Variations and cost to complete"]');
      await cc.waitFor({ state: "visible", timeout: 15_000 });
      await cc.locator('input[aria-label="Variation label"]').fill("VO-01 Pier Depth Increase");
      await cc.locator('input[aria-label="Variation amount"]').fill("3200.00");
      await cc.locator('input[aria-label="Variation reason"]').fill("Geotech latent rock shelf");
      await cc.locator('input[aria-label="Variation source"]').fill("SI-04 / Geotech Memo");
      await cc.getByRole("button", { name: "Propose variation", exact: true }).click();
      await waitPriceBookIdle(page);
      await cc.locator('article[data-variation-status="proposed"]').waitFor({ state: "visible", timeout: 10_000 });

      await cc.locator('input[aria-label="Decided by for VO-01 Pier Depth Increase"]').fill("Superintendent");
      await cc.locator('input[aria-label="Decision source for VO-01 Pier Depth Increase"]').fill("CO-01 Signed");
      await cc.getByRole("button", { name: "Approve VO-01 Pier Depth Increase", exact: true }).click();
      await waitPriceBookIdle(page);
      await cc.locator('article[data-variation-status="approved"]').waitFor({ state: "visible", timeout: 10_000 });

      await cc.locator('input[aria-label="Cost label"]').fill("Claim #1 Footings");
      await cc.locator('input[aria-label="Cost amount"]').fill("12500.00");
      await cc.locator('input[aria-label="Cost date"]').fill("2026-12-05");
      await cc.locator('input[aria-label="Cost source"]').fill("INV-4402");
      await cc.getByRole("button", { name: "Record cost", exact: true }).click();
      await waitPriceBookIdle(page);
      await cc.locator('[data-cost="Claim #1 Footings"]').waitFor({ state: "visible", timeout: 10_000 });

      await cc.locator('input[aria-label="Estimate to complete"]').fill("18000.00");
      await cc.locator('input[aria-label="Forecast as of"]').fill("2026-12-06");
      await cc.locator('input[aria-label="Forecast basis"]').fill("Subcontract claims & balance of footings");
      await cc.locator('input[aria-label="Forecast by"]').fill("A. Patel CQS");
      await cc.getByRole("button", { name: "Record forecast", exact: true }).click();
      await waitPriceBookIdle(page);
      await cc.locator("[data-forecast-basis]").waitFor({ state: "visible", timeout: 10_000 });
      assert(!(await cc.innerText()).includes("DOES NOT RECONCILE"), "Cost control reconciliation failed");

      const originalBudget = await cc.locator("[data-original-budget]").innerText();
      const forecastFinal = await cc.locator("[data-forecast-final]").innerText();
      return { preliminaryAud: "9600.00", sealVerified: true, originalBudget, forecastFinal };
    });

    await step("QS-05", "Quantity Surveyor", "Save device-local Reference Price Sheet in Settings -> Price sheets", async () => {
      const settings = await openSettingsSection(page, "Price sheets");
      const addRateBtn = settings.getByRole("button", { name: "Add rate", exact: true });
      await addRateBtn.waitFor({ state: "visible", timeout: 10_000 });
      await addRateBtn.click();
      await settings.locator('input[aria-label="Description 1"]').fill("32 MPa Concrete Benchmark");
      await settings.locator('input[aria-label="Unit 1"]').fill("m3");
      await settings.locator('input[aria-label="Rate 1"]').fill("295.00");
      await settings.getByRole("button", { name: "Save price sheet", exact: true }).click();
      await settings.getByText("Project reference rates saved on this device.").waitFor({ state: "visible", timeout: 10_000 });
      await closeSettings(page);
      return { referenceRateSaved: true };
    });

    // =========================================================================
    // ROLE 2: MANUFACTURING / CNC FABRICATION ENGINEER (3D STUDIO CAM)
    // =========================================================================
    await step("CAM-01", "Manufacturing / CNC Engineer", "Open Visualise -> 3D viewer -> Engineering 3D -> Manufacturing & CAM 3D and verify live parameter updates", async () => {
      await openMainTab(page, "Visualise");
      const viewerBtn = page.locator('nav[aria-label="Workspace tools"]').getByRole("button", { name: "3D viewer", exact: true });
      await viewerBtn.click();
      const demoGateBtn = page.locator('button[data-testid="open-demo-folder-btn"]').first();
      if (await demoGateBtn.isVisible().catch(() => false)) {
        await demoGateBtn.click();
      } else if ((await page.locator('button[data-engineering-studio-tab="true"]').count()) === 0) {
        const demoTab = page.locator('button[data-testid="demo-folder-tab"]').first();
        if (await demoTab.isVisible().catch(() => false)) {
          await demoTab.click();
        } else {
          const phoneMenu = page.locator('button[data-testid="phone-header-menu-toggle"]').first();
          if (await phoneMenu.isVisible().catch(() => false)) {
            await phoneMenu.click();
            await page.waitForTimeout(200);
          }
          if (await demoTab.isVisible().catch(() => false)) {
            await demoTab.click();
          } else {
            await page.locator("header.studio-header button.project-menu-trigger").first().click();
            await page.locator('button[data-testid="project-menu-open-demo-folder"]').first().click();
          }
        }
      }
      const engTab = page.locator('button[data-engineering-studio-tab="true"]').first();
      if (!(await engTab.isVisible().catch(() => false))) {
        const menuToggle = page.locator('button[data-testid="model-view-menu-toggle"]').first();
        if (await menuToggle.isVisible().catch(() => false)) {
          await menuToggle.click();
        }
      }
      await engTab.click();
      await page.locator('[data-engineering-studio-3d="true"]').waitFor({ state: "visible", timeout: 15_000 });

      const camTab = page.locator('button[data-engineering-discipline="cam"]');
      await camTab.click();
      const viewport = page.locator('[data-engineering-3d-viewport="cam-3d"]');
      await viewport.waitFor({ state: "visible", timeout: 15_000 });
      await viewport.locator("canvas").waitFor({ state: "visible", timeout: 15_000 });

      // Test viewport style toggles (X-Ray, Wireframe, Solid) & camera presets
      await viewport.locator('button[data-viewport-style="xray"]').click();
      assert((await viewport.locator('button[data-viewport-style="xray"]').getAttribute("aria-pressed")) === "true", "X-Ray toggle failed");
      await viewport.locator('button[data-viewport-style="wireframe"]').click();
      await viewport.locator('button[data-viewport-style="solid"]').click();
      await viewport.getByRole("button", { name: "plan", exact: true }).click();
      await viewport.getByRole("button", { name: "iso", exact: true }).click();

      const rail = page.locator("aside.engineering-studio-rail");
      const gcodePre = rail.locator('pre[aria-label="Generated Fanuc G-Code"]');
      const svgPanel = page.locator('[data-cam-orthographic-drawing="true"]');
      await svgPanel.waitFor({ state: "visible", timeout: 10_000 });

      const readCamMetrics = async () => {
        const kpiText = await rail.locator(".engineering-kpi-grid").innerText();
        const volMatch = kpiText.match(/Net Volume\s+([\d.]+)\s*mm³/i);
        const massMatch = kpiText.match(/Steel Mass\s+([\d.]+)\s*kg/i);
        const auditMatch = kpiText.match(/G-Code Audit\s+(PASS|BLOCKED)/i);
        const gcode = (await gcodePre.textContent()) || "";
        const svgText = (await svgPanel.textContent()) || "";
        return {
          volumeMm3: volMatch ? Number(volMatch[1]) : NaN,
          massKg: massMatch ? Number(massMatch[1]) : NaN,
          audit: auditMatch ? auditMatch[1].toUpperCase() : "UNKNOWN",
          gcode,
          svgText,
        };
      };

      const before = await readCamMetrics();
      assert(Number.isFinite(before.volumeMm3) && before.volumeMm3 > 0, `Invalid initial CAM volume: ${before.volumeMm3}`);
      assert(before.audit === "PASS", `Expected initial G-Code audit PASS, got ${before.audit}`);
      assert(before.gcode.includes("HAAS-VF2-3AXIS"), "Expected HAAS-VF2-3AXIS post-processor header");
      assert(before.gcode.includes("Z-12.000"), "Expected initial bore plunge Z-12.000");
      assert(before.svgText.includes("AS/NZS 3678:2016 Gr250 STEEL"), "Expected AS/NZS 3678:2016 Gr250 STEEL title block in SVG");
      assert(before.svgText.includes("Ø32.0 THRU") && before.svgText.includes("T = 12"), "Initial SVG dims mismatch");

      // Adjust Through-Bore (32 -> 44), Corner Fillet (14 -> 20), Plate Thickness (12 -> 20)
      const boreSlider = rail.locator(".engineering-control-row", { hasText: "Through-Bore Diameter" }).locator('input[type="range"]');
      const filletSlider = rail.locator(".engineering-control-row", { hasText: "Corner Fillet Radius" }).locator('input[type="range"]');
      const thickSlider = rail.locator(".engineering-control-row", { hasText: "Plate Thickness" }).locator('input[type="range"]');

      await setRangeValue(boreSlider, 44);
      await setRangeValue(filletSlider, 20);
      await setRangeValue(thickSlider, 20);
      await page.waitForTimeout(250);

      const after = await readCamMetrics();
      assert(after.volumeMm3 > before.volumeMm3, `Expected volume increase (${before.volumeMm3} -> ${after.volumeMm3})`);
      assert(after.massKg > before.massKg, `Expected mass increase (${before.massKg} -> ${after.massKg})`);
      assert(after.audit === "PASS", `Expected G-Code audit PASS after resize, got ${after.audit}`);
      assert(after.gcode.includes("Z-20.000"), "Expected updated bore plunge Z-20.000 in Fanuc G-Code");
      assert(
        after.svgText.includes("200 × 100 × 20 mm") &&
          after.svgText.includes("Ø44.0 THRU") &&
          after.svgText.includes("4× R20.0") &&
          after.svgText.includes("T = 20"),
        `Orthographic Drawing E-E did not live-update: ${after.svgText.slice(0, 260)}`
      );

      // Test parametric edge-margin guardrail (Bore 76 > 70mm clear width -> blocked), then restore Bore 32
      await setRangeValue(boreSlider, 76);
      await page.waitForTimeout(200);
      await rail.locator('[role="alert"]', { hasText: "Feature regeneration blocked (through-hole)" }).waitFor({ state: "visible", timeout: 10_000 });
      assert(((await svgPanel.textContent()) || "").includes("Geometry Margin Violation"), "SVG should report Geometry Margin Violation");
      await setRangeValue(boreSlider, 32);
      await page.waitForTimeout(200);
      const restored = await readCamMetrics();
      assert(restored.audit === "PASS", "Expected G-Code audit PASS after restoring valid bore");

      // CAM-GAP-01: CNC Radial Stepover slider mutation (50% -> 25% -> 50%)
      const stepoverSlider = rail.locator('input[aria-label="CNC Radial Stepover"]');
      await stepoverSlider.waitFor({ state: "visible", timeout: 10_000 });
      const readCutDistance = async () => {
        const kpiText = await rail.locator(".engineering-kpi-grid").innerText();
        const m = kpiText.match(/Cut Distance\s+([\d.]+)\s*mm/i);
        return m ? Number(m[1]) : NaN;
      };
      const cut50 = await readCutDistance();
      await setRangeValue(stepoverSlider, 25);
      await page.waitForTimeout(250);
      const cut25 = await readCutDistance();
      const svgStep25 = (await svgPanel.textContent()) || "";
      assert(
        Number.isFinite(cut50) && Number.isFinite(cut25) && cut25 > cut50,
        `Expected tighter 25% stepover to increase Cut Distance (${cut50} -> ${cut25})`
      );
      assert(svgStep25.includes("25% / 2.5 mm"), `Expected 25% / 2.5 mm stepover in SVG, got: ${svgStep25.slice(0, 300)}`);
      await setRangeValue(stepoverSlider, 50);
      await page.waitForTimeout(200);

      return {
        beforeVolumeMm3: before.volumeMm3,
        beforeMassKg: before.massKg,
        afterVolumeMm3: after.volumeMm3,
        afterMassKg: after.massKg,
        gcodePlungeUpdatedTo: "Z-20.000",
        edgeMarginGuardVerified: true,
        stepoverCutDistanceMm: { at50Pct: cut50, at25Pct: cut25 },
      };
    });

    // =========================================================================
    // ROLE 3: COMMERCIAL / PROGRAMME MANAGER (ENGINEERING 3D COMMERCIAL TAB)
    // =========================================================================
    await step("PRG-01", "Commercial / Programme Manager", "Switch Engineering 3D to Programme · Carbon · FM (J·W·O) and verify J, W, O sub-tabs", async () => {
      const eng = page.locator('[data-engineering-studio-3d="true"]');
      await eng.locator('button[data-engineering-discipline="commercial"]').click();
      await eng.locator('[data-programme-commercial-panel="true"]').waitFor({ state: "visible", timeout: 10_000 });

      await eng.getByRole("button", { name: "Module W · Whole-life & Sustainability", exact: true }).click();
      await eng.locator('[data-whole-life-panel="true"]').waitFor({ state: "visible", timeout: 10_000 });

      await eng.getByRole("button", { name: "Module O · Operations & FM", exact: true }).click();
      await eng.locator('[data-operations-fm-panel="true"]').waitFor({ state: "visible", timeout: 10_000 });

      await eng.getByRole("button", { name: "Module J · Programme & Commercial", exact: true }).click();
      await eng.locator('[data-programme-commercial-panel="true"]').waitFor({ state: "visible", timeout: 10_000 });
      return { subTabsVerified: ["J", "W", "O"] };
    });

    // =========================================================================
    // SETTINGS -> ADMINISTRATION -> DISCIPLINE ENGINEERING MODULES (J, W, O, M)
    // =========================================================================
    await step("MOD-J", "Commercial / Programme Manager", "Settings -> Administration -> Discipline modules -> J (Programme & Commercial J-01..J-14)", async () => {
      const settings = await openSettingsSection(page, "Administration");
      const hub = settings.locator('[data-discipline-hub="true"]');
      await hub.scrollIntoViewIfNeeded();
      await hub.waitFor({ state: "visible", timeout: 15_000 });
      await hub.locator('button[data-discipline-tab="J"]').click();

      const panel = hub.locator('[data-programme-commercial-panel="true"]');
      await panel.waitFor({ state: "visible", timeout: 10_000 });

      // J-01 Contact update
      await panel.locator('input[aria-label="Contact email"]').fill("pm@harbourline.com.au");
      await panel.getByRole("button", { name: "Save contact", exact: true }).click();
      const linked = await panel.locator("[data-j01-linked-contact]").first().getAttribute("data-j01-linked-contact");
      assert(linked?.includes("pm@harbourline.com.au"), `J-01 email did not update: ${linked}`);

      // J-02 Orphans
      const orphans = await panel.locator("[data-j02-orphans]").getAttribute("data-j02-orphans");
      assert(orphans === "1", `Expected 1 orphan requirement in J-02, got ${orphans}`);

      // J-03 Scope freeze & Rev 2
      const rev1HashBefore = await panel.locator("[data-j03-rev1-hash]").getAttribute("data-j03-rev1-hash");
      await panel.getByRole("button", { name: "Attempt direct edit (blocked)", exact: true }).click();
      await panel.locator('[data-j03-error="true"]').waitFor({ state: "visible", timeout: 5_000 });
      await panel.getByRole("button", { name: "Create scope Rev 2", exact: true }).click();
      assert((await panel.locator("[data-j03-revision]").getAttribute("data-j03-revision")) === "2", "J-03 did not advance to Rev 2");
      const rev1HashAfter = await panel.locator("[data-j03-rev1-hash]").getAttribute("data-j03-rev1-hash");
      assert(rev1HashBefore === rev1HashAfter, "J-03 Rev 1 hash mutated after Rev 2");

      // J-04 WBS rollup
      assert((await panel.locator("[data-j04-total]").getAttribute("data-j04-total")) === "1230000", "J-04 WBS total mismatch");
      assert((await panel.locator("[data-j04-duplicates]").getAttribute("data-j04-duplicates")) === "0", "J-04 duplicates mismatch");

      // J-05 CPM schedule & deadline conflict
      const durInput = panel.locator('input[aria-label="Task A duration (days)"]');
      assert((await panel.locator("[data-j05-duration]").getAttribute("data-j05-duration")) === "16", "J-05 initial duration should be 16");
      await durInput.fill("8");
      assert((await panel.locator("[data-j05-duration]").getAttribute("data-j05-duration")) === "19", "J-05 duration should update to 19");
      assert((await panel.locator("[data-j05-conflicts]").getAttribute("data-j05-conflicts")) === "1", "J-05 should flag 1 deadline conflict");
      await durInput.fill("5");
      assert((await panel.locator("[data-j05-conflicts]").getAttribute("data-j05-conflicts")) === "0", "J-05 conflict should clear at 5d");

      // J-06 Deliverables audit day
      await panel.locator('input[aria-label="Audit current day"]').fill("20");
      const overdue = Number(await panel.locator("[data-j06-overdue-count]").getAttribute("data-j06-overdue-count"));
      assert(overdue >= 1, `J-06 expected >=1 overdue deliverable at day 20, got ${overdue}`);

      // J-07 Resource overallocations, J-08 Commitments, J-10 Procurement
      const overalloc = Number(await panel.locator("[data-j07-overallocations]").getAttribute("data-j07-overallocations"));
      assert(overalloc > 0, "J-07 should detect resource overallocations");
      assert((await panel.locator("[data-j08-committed]").getAttribute("data-j08-committed")) === "680000", "J-08 committed PO mismatch");
      const lateProc = Number(await panel.locator("[data-j10-late-count]").getAttribute("data-j10-late-count"));
      assert(lateProc >= 1, "J-10 should detect late-to-order procurement line");

      // J-11 Meeting decision
      await panel.locator('input[aria-label="Meeting decision summary"]').fill("Approve acoustic plinth variation");
      await panel.getByRole("button", { name: "Add linked decision", exact: true }).click();
      assert((await panel.locator("[data-j11-decisions]").getAttribute("data-j11-decisions")) === "2", "J-11 decision not added");

      // J-12 Progress claim over-claim refusal + valid claim
      await panel.getByRole("button", { name: "Attempt over-claim", exact: true }).click();
      await panel.locator('[data-j12-refusal="true"]').waitFor({ state: "visible", timeout: 5_000 });
      await panel.locator('input[aria-label="Claimed quantity"]').fill("30");
      await panel.getByRole("button", { name: "Validate claim line", exact: true }).click();
      assert((await panel.locator("[data-j12-total]").getAttribute("data-j12-total")) === "555000", "J-12 valid claim should be 555000 cents");

      // J-13 Portfolio role-scoped search
      await panel.locator('select[aria-label="Portfolio active user"]').selectOption("bob");
      await panel.locator('input[aria-label="Portfolio search query"]').fill("Byron");
      assert((await panel.locator("[data-j13-count]").getAttribute("data-j13-count")) === "1", "J-13 bob should see Byron job");
      await panel.locator('select[aria-label="Portfolio active user"]').selectOption("alice");
      assert((await panel.locator("[data-j13-count]").getAttribute("data-j13-count")) === "0", "J-13 alice must not see Byron job");
      await panel.locator('input[aria-label="Portfolio search query"]').fill("");

      // J-14 Closeout archive & reopen
      await panel.getByRole("button", { name: "Archive closeout", exact: true }).click();
      assert((await panel.locator("[data-j14-state]").getAttribute("data-j14-state")) === "archived", "J-14 failed to archive");
      await panel.getByRole("button", { name: "Reopen closeout", exact: true }).click();
      assert((await panel.locator("[data-j14-state]").getAttribute("data-j14-state")) === "active", "J-14 failed to reopen");
      assert((await panel.locator("[data-j14-issues-count]").getAttribute("data-j14-issues-count")) === "2", "J-14 issue history lost");

      // J-15 EVM & Cashflow S-Curve (PRG-GAP-01)
      const j15 = panel.locator('section[data-j15-panel="true"]');
      await j15.waitFor({ state: "visible", timeout: 10_000 });
      await j15.locator('svg[data-j15-scurve="true"]').waitFor({ state: "visible", timeout: 10_000 });
      const spiBefore = Number(await j15.locator("[data-j15-spi]").getAttribute("data-j15-spi"));
      const cpiBefore = Number(await j15.locator("[data-j15-cpi]").getAttribute("data-j15-cpi"));
      assert(Number.isFinite(spiBefore) && spiBefore > 0, `J-15 invalid initial SPI: ${spiBefore}`);
      assert(Number.isFinite(cpiBefore) && cpiBefore > 0, `J-15 invalid initial CPI: ${cpiBefore}`);
      const evInput = j15.locator('input[aria-label="EVM period earned value"]');
      const evBeforeVal = await evInput.inputValue();
      await evInput.fill("12000");
      await page.waitForTimeout(150);
      const spiAfter = Number(await j15.locator("[data-j15-spi]").getAttribute("data-j15-spi"));
      assert(spiAfter !== spiBefore, `J-15 SPI did not update after EV edit (${spiBefore} -> ${spiAfter})`);
      await evInput.fill(evBeforeVal);

      return { scopeRev: 2, cpmSensitivityTested: true, overClaimRefused: true, portfolioAclVerified: true, closeoutRoundTrip: true, j15EvmVerified: { spiBefore, cpiBefore, spiAfter } };
    });

    await step("MOD-W", "Sustainability / Carbon Assessor", "Settings -> Administration -> Discipline modules -> W (Whole-life & Sustainability W-01..W-14)", async () => {
      const hub = page.locator('aside.workspace-settings [data-discipline-hub="true"]');
      await hub.locator('button[data-discipline-tab="W"]').click();
      const panel = hub.locator('[data-whole-life-panel="true"]');
      await panel.waitFor({ state: "visible", timeout: 10_000 });

      // W-01 Zone mismatch
      assert((await panel.locator("[data-w01-status]").getAttribute("data-w01-status")) === "ok", "W-01 initial status should be ok");
      await panel.getByRole("button", { name: "Simulate zone mismatch", exact: true }).click();
      assert((await panel.locator("[data-w01-status]").getAttribute("data-w01-status")) === "mismatch", "W-01 should report mismatch");
      await panel.getByRole("button", { name: "Load matching zone exchange", exact: true }).click();
      assert((await panel.locator("[data-w01-status]").getAttribute("data-w01-status")) === "ok", "W-01 should restore ok");

      // W-02 Thermal EUI sensitivity
      const euiBefore = Number(await panel.locator("[data-w02-eui]").getAttribute("data-w02-eui"));
      await panel.locator('input[aria-label="Wall U-value"]').fill("0.85");
      const euiAfter = Number(await panel.locator("[data-w02-eui]").getAttribute("data-w02-eui"));
      assert(euiAfter > euiBefore, `W-02 expected EUI increase (${euiBefore} -> ${euiAfter})`);
      await panel.locator('input[aria-label="Wall U-value"]').fill("0.35");

      // W-03 Daylight glare, W-04 Natural ventilation, W-05 Acoustics
      await panel.locator('input[aria-label="External illuminance lux"]').fill("60000");
      assert((await panel.locator("[data-w03-glare]").getAttribute("data-w03-glare")) === "true", "W-03 should flag glare risk at 60000 lux");

      const lpsBefore = Number(await panel.locator("[data-w04-lps]").getAttribute("data-w04-lps"));
      await panel.locator('input[aria-label="Ventilation opening area m2"]').fill("8.0");
      const lpsAfter = Number(await panel.locator("[data-w04-lps]").getAttribute("data-w04-lps"));
      assert(lpsAfter > lpsBefore, `W-04 expected airflow increase (${lpsBefore} -> ${lpsAfter})`);

      const rt60Before = Number(await panel.locator("[data-w05-rt60]").getAttribute("data-w05-rt60"));
      await panel.locator('input[aria-label="Acoustic mean alpha 500 Hz"]').fill("0.45");
      const rt60After = Number(await panel.locator("[data-w05-rt60]").getAttribute("data-w05-rt60"));
      assert(rt60After < rt60Before, `W-05 expected RT60 drop (${rt60Before} -> ${rt60After})`);

      // W-06 Embodied Carbon (EN 15978:2011 A1-C4 & strictly separate Module D)
      const acTotal = Number(await panel.locator("[data-w06-ac-total]").getAttribute("data-w06-ac-total"));
      const modD = Number(await panel.locator("[data-w06-module-d]").getAttribute("data-w06-module-d"));
      assert(Math.abs(acTotal - 5776.0) < 0.2, `W-06 expected A-C total 5776.0 kgCO2e, got ${acTotal}`);
      assert(Math.abs(modD - -1496.0) < 0.2, `W-06 expected separate Module D -1496.0 kgCO2e, got ${modD}`);

      // W-07 LCC NPV discount rate, W-08 Circularity, W-09 Water balance
      await panel.locator('input[aria-label="LCC discount rate pct"]').fill("10");
      const lccWinner = await panel.locator("[data-w07-winner]").getAttribute("data-w07-winner");
      assert(Boolean(lccWinner), "W-07 missing lowest NPV option");

      const reusableKg = Number(await panel.locator("[data-w08-reusable-kg]").getAttribute("data-w08-reusable-kg"));
      assert(reusableKg > 0, "W-08 reusable mass must be > 0");

      const mainsBefore = Number(await panel.locator("[data-w09-mains]").getAttribute("data-w09-mains"));
      await panel.locator('input[aria-label="Rainwater catchment m2"]').fill("400");
      const mainsAfter = Number(await panel.locator("[data-w09-mains]").getAttribute("data-w09-mains"));
      assert(mainsAfter <= mainsBefore, `W-09 mains import should not rise with larger catchment (${mainsBefore} -> ${mainsAfter})`);

      // W-10 Climate resilience 2050 vs 2090
      const fb2050 = Number(await panel.locator("[data-w10-freeboard]").getAttribute("data-w10-freeboard"));
      await panel.getByRole("button", { name: "Horizon 2090", exact: true }).click();
      const fb2090 = Number(await panel.locator("[data-w10-freeboard]").getAttribute("data-w10-freeboard"));
      assert(fb2090 < fb2050, `W-10 expected freeboard drop under 2090 SSP5-8.5 (${fb2050} -> ${fb2090})`);
      await panel.getByRole("button", { name: "Horizon 2050", exact: true }).click();

      // W-11 Risk register, W-12 Emergency, W-13 Performance targets, W-14 As-designed vs in-use
      assert((await panel.locator("[data-w11-blocked]").getAttribute("data-w11-blocked")) === "RSK-01", "W-11 RSK-01 should be blocked");
      assert((await panel.locator("[data-w12-review-status]").getAttribute("data-w12-review-status")) === "1/2", "W-12 status mismatch");
      assert((await panel.locator("[data-w13-within-count]").getAttribute("data-w13-within-count")) === "2", "W-13 targets count mismatch");
      await panel.getByRole("button", { name: "Compare R2 evidence (matched)", exact: true }).click();
      assert((await panel.locator("[data-w14-status]").getAttribute("data-w14-status")) === "matched", "W-14 R2 should match");

      return { euiBefore, euiAfter, acTotalKgCo2e: acTotal, moduleDCreditKgCo2e: modD, fb2050, fb2090, w14Matched: true };
    });

    await step("MOD-O", "Operations / Facilities Manager", "Settings -> Administration -> Discipline modules -> O (Operations & FM O-01..O-14)", async () => {
      const hub = page.locator('aside.workspace-settings [data-discipline-hub="true"]');
      await hub.locator('button[data-discipline-tab="O"]').click();
      const panel = hub.locator('[data-operations-fm-panel="true"]');
      await panel.waitFor({ state: "visible", timeout: 10_000 });

      // O-01 Asset register filter
      assert((await panel.locator("[data-o01-count]").getAttribute("data-o01-count")) === "4", "O-01 should show 4 assets initially");
      await panel.locator('select[aria-label="Filter system"]').selectOption("HVAC");
      assert((await panel.locator("[data-o01-count]").getAttribute("data-o01-count")) === "1", "O-01 HVAC filter should show 1 asset");
      await panel.locator('select[aria-label="Filter system"]').selectOption("");

      // O-02 Warranties as-of date
      await panel.locator('input[aria-label="Warranty as-of date"]').fill("2027-01-10");
      const expiredCount = await panel.locator('[data-o02-status="expired"]').count();
      assert(expiredCount >= 2, `O-02 expected >=2 expired warranties on 2027-01-10, got ${expiredCount}`);
      await panel.locator('input[aria-label="Warranty as-of date"]').fill("2026-12-06");

      // O-03 Practical completion defect toggle (DEF-01 open + DEF-02 rectified -> both must be verified-closed)
      assert((await panel.locator("[data-o03-ready]").getAttribute("data-o03-ready")) === "false", "O-03 should initially not be ready");
      assert((await panel.locator("[data-o03-open-count]").getAttribute("data-o03-open-count")) === "2", "O-03 should start with 2 unclosed defects");
      await panel.getByRole("button", { name: /DEF-01/ }).click();
      assert((await panel.locator("[data-o03-ready]").getAttribute("data-o03-ready")) === "false", "O-03 should remain blocked while critical DEF-02 is rectified (not verified-closed)");
      await panel.getByRole("button", { name: /DEF-02/ }).click();
      assert((await panel.locator("[data-o03-open-count]").getAttribute("data-o03-open-count")) === "0", "O-03 should have 0 open defects after verifying DEF-01 and DEF-02");
      assert((await panel.locator("[data-o03-ready]").getAttribute("data-o03-ready")) === "true", "O-03 should be ready after verifying both DEF-01 and DEF-02");

      // O-04 Preventive maintenance work orders
      assert((await panel.locator("[data-o04-count]").getAttribute("data-o04-count")) === "4", "O-04 initial 30d/90d should generate 4 WOs");
      await panel.locator('input[aria-label="PM interval days"]').fill("45");
      assert((await panel.locator("[data-o04-count]").getAttribute("data-o04-count")) === "3", "O-04 45d/90d should generate 3 WOs");

      // O-05 Reactive work order state machine
      for (const nextState of ["assigned", "in-progress", "completed", "verified"]) {
        await panel.getByRole("button", { name: `Step: ${nextState}`, exact: true }).click();
        assert((await panel.locator("[data-o05-state]").getAttribute("data-o05-state")) === nextState, `O-05 failed step ${nextState}`);
      }

      // O-06 Condition history append
      assert((await panel.locator("[data-o06-count]").getAttribute("data-o06-count")) === "2", "O-06 initial count should be 2");
      await panel.getByRole("button", { name: "Append inspection", exact: true }).click();
      assert((await panel.locator("[data-o06-count]").getAttribute("data-o06-count")) === "3", "O-06 append failed");

      // O-07 Spare parts over-consumption refusal
      await panel.getByRole("button", { name: "Record consumption", exact: true }).click();
      assert((await panel.locator("[data-o07-refused]").getAttribute("data-o07-refused")) === "1", "O-07 should refuse negative inventory");
      await panel.locator('[data-o07-refusal-msg="true"]').waitFor({ state: "visible", timeout: 5_000 });

      // O-08 QR role masking & retired asset scan
      await panel.locator('select[aria-label="QR viewer role"]').selectOption("supervisor");
      assert((await panel.locator("[data-o08-role]").getAttribute("data-o08-role")) === "supervisor", "O-08 role switch failed");
      await panel.getByRole("button", { name: "Scan retired pump (QR-PMP-99)", exact: true }).click();
      assert((await panel.locator("[data-o08-status]").getAttribute("data-o08-status")) === "retired", "O-08 retired scan failed");

      // O-09 Space utilization
      const utilBefore = Number(await panel.locator("[data-o09-utilization]").getAttribute("data-o09-utilization"));
      await panel.locator('input[aria-label="Admin suite occupants"]').fill("10");
      const utilAfter = Number(await panel.locator("[data-o09-utilization]").getAttribute("data-o09-utilization"));
      assert(utilAfter < utilBefore, `O-09 utilization should fall (${utilBefore} -> ${utilAfter})`);

      // O-10 Metering calibration expiry
      assert((await panel.locator("[data-o10-calibration-expired]").getAttribute("data-o10-calibration-expired")) === "true", "O-10 should start expired");
      await panel.locator('input[aria-label="Meter calibration valid days"]').fill("400");
      assert((await panel.locator("[data-o10-calibration-expired]").getAttribute("data-o10-calibration-expired")) === "false", "O-10 should clear expiry");

      // O-11 BMS feed disconnect toggle
      await panel.getByRole("button", { name: "Toggle AHU-01 feed connection", exact: true }).click();
      assert((await panel.locator("[data-o11-current-count]").getAttribute("data-o11-current-count")) === "0", "O-11 current count should drop to 0");
      assert((await panel.locator("[data-o11-disconnected-count]").getAttribute("data-o11-disconnected-count")) === "2", "O-11 disconnected should rise to 2");

      // O-12 SLA escalation
      assert((await panel.locator("[data-o12-escalated-count]").getAttribute("data-o12-escalated-count")) === "1", "O-12 P1 should escalate");
      await panel.locator('select[aria-label="SLA priority"]').selectOption("P2");
      assert((await panel.locator("[data-o12-escalated-count]").getAttribute("data-o12-escalated-count")) === "0", "O-12 P2 should clear escalation");

      // O-13 Lifecycle renewal escalation sensitivity
      const renewBefore = Number(await panel.locator("[data-o13-total-aud]").getAttribute("data-o13-total-aud"));
      await panel.locator('input[aria-label="Renewal escalation pct"]').fill("5.0");
      const renewAfter = Number(await panel.locator("[data-o13-total-aud]").getAttribute("data-o13-total-aud"));
      assert(renewAfter > renewBefore, `O-13 renewal forecast should increase (${renewBefore} -> ${renewAfter})`);

      // O-14 Decommissioning & disposal
      await panel.getByRole("button", { name: "Decommission AST-ELEC-02", exact: true }).click();
      assert((await panel.locator("[data-o14-status]").getAttribute("data-o14-status")) === "retired", "O-14 should retire asset");
      const preserved = Number(await panel.locator("[data-o14-preserved-history]").getAttribute("data-o14-preserved-history"));
      assert(preserved > 0, "O-14 should preserve asset history");

      // O-15 COBie v2.4 Handover Spreadsheet Package Export (FM-GAP-01)
      const cobie = panel.locator('section[data-o-cobie-export="true"]');
      await cobie.waitFor({ state: "visible", timeout: 10_000 });
      const cobieStatusEl = cobie.locator("[data-o-cobie-status]");
      const cobieSheets = Number(await cobieStatusEl.getAttribute("data-o-cobie-sheets"));
      const cobieRows = Number(await cobieStatusEl.getAttribute("data-o-cobie-rows"));
      assert(cobieSheets >= 10 && cobieRows >= 10, `Expected COBie v2.4 >=10 sheets and >=10 rows, got sheets=${cobieSheets}, rows=${cobieRows}`);
      const [cobieDl] = await Promise.all([
        page.waitForEvent("download", { timeout: 15_000 }),
        cobie.locator('[data-o-cobie-download-xml="true"]').click(),
      ]);
      const cobieFileName = cobieDl.suggestedFilename();
      assert(cobieFileName.endsWith(".xml"), `Expected COBie .xml download, got ${cobieFileName}`);

      return { pcReady: true, woState: "verified", renewBefore, renewAfter, decommissionedPreservedHistory: preserved, cobieSheets, cobieRows, cobieFileName };
    });

    await step("MOD-M", "Manufacturing / CNC Engineer", "Settings -> Administration -> Discipline modules -> M (Manufacturing & CAM M-01..M-14) + 3D Studio launch", async () => {
      const hub = page.locator('aside.workspace-settings [data-discipline-hub="true"]');
      await hub.locator('button[data-discipline-tab="M"]').click();
      const panel = hub.locator('[data-manufacturing-cad-panel="true"]');
      await panel.waitFor({ state: "visible", timeout: 10_000 });

      // M-01 Parametric hole failure & restore
      await panel.getByRole("button", { name: "Trigger hole failure", exact: true }).click();
      assert((await panel.locator("[data-m01-ok]").getAttribute("data-m01-ok")) === "false", "M-01 should fail at 80mm hole");
      await panel.getByRole("button", { name: "Restore valid plate", exact: true }).click();
      assert((await panel.locator("[data-m01-ok]").getAttribute("data-m01-ok")) === "true", "M-01 should restore");

      // M-02 Assembly collision vs clearance
      await panel.getByRole("button", { name: "Test collision (40 mm)", exact: true }).click();
      assert((await panel.locator("[data-m02-colliding]").getAttribute("data-m02-colliding")) === "true", "M-02 should collide at 40mm");
      await panel.getByRole("button", { name: "Test clearance (110 mm)", exact: true }).click();
      assert((await panel.locator("[data-m02-colliding]").getAttribute("data-m02-colliding")) === "false", "M-02 should clear at 110mm");

      // M-03 GD&T invalid/valid
      await panel.getByRole("button", { name: "Inject invalid datum binding", exact: true }).click();
      assert((await panel.locator("[data-m03-valid]").getAttribute("data-m03-valid")) === "false", "M-03 should catch invalid datum");
      await panel.getByRole("button", { name: "Use valid GD&T bindings", exact: true }).click();
      assert((await panel.locator("[data-m03-valid]").getAttribute("data-m03-valid")) === "true", "M-03 should restore valid");

      // M-04 Sheet metal bend 135 -> 90
      const flat90 = await panel.locator("[data-m04-flat]").getAttribute("data-m04-flat");
      await panel.getByRole("button", { name: "Obtuse 135°", exact: true }).click();
      const flat135 = await panel.locator("[data-m04-flat]").getAttribute("data-m04-flat");
      assert(flat135 !== flat90, "M-04 flat pattern did not update for 135°");
      await panel.getByRole("button", { name: "90°", exact: true }).click();

      // M-05 Weldments, M-06 Cabinet, M-07 Variant BOM, M-08 Nesting kerf
      const cutBefore = Number(await panel.locator("[data-m05-total]").getAttribute("data-m05-total"));
      await panel.getByRole("button", { name: "Add matching brace", exact: true }).click();
      const cutAfter = Number(await panel.locator("[data-m05-total]").getAttribute("data-m05-total"));
      assert(cutAfter > cutBefore, "M-05 cut length should increase");

      await panel.locator('select[aria-label="Cabinet door count"]').selectOption("1");
      assert(Number(await panel.locator("[data-m06-panels]").getAttribute("data-m06-panels")) > 0, "M-06 panels invalid");

      await panel.locator('select[aria-label="BOM finish option"]').selectOption("powder");
      assert((await panel.locator("[data-m07-panel]").innerText()).includes("PN-FINISH-POWDER"), "M-07 variant BOM did not switch to powder");

      await panel.locator('input[aria-label="Nesting kerf mm"]').fill("6");
      assert(Number(await panel.locator("[data-m08-yield]").getAttribute("data-m08-yield")) > 0, "M-08 yield invalid");

      // M-09 CAM rapid plunge crash audit
      await panel.getByRole("button", { name: "Inject rapid plunge (Z < safeZ)", exact: true }).click();
      assert((await panel.locator("[data-m09-ok]").getAttribute("data-m09-ok")) === "false", "M-09 should flag rapid plunge crash");
      await panel.locator("[data-m09-violations]").waitFor({ state: "visible", timeout: 5_000 });
      await panel.getByRole("button", { name: "Restore safe rapid height", exact: true }).click();
      assert((await panel.locator("[data-m09-ok]").getAttribute("data-m09-ok")) === "true", "M-09 should restore verified");

      // M-10 Additive build orientation
      await panel.locator('select[aria-label="Additive build orientation"]').selectOption("upright-Z");
      assert((await panel.locator("[data-m10-fits]").getAttribute("data-m10-fits")) === "true", "M-10 upright-Z should fit build volume");

      // M-11 3-2-1 Fixture collinear check
      await panel.getByRole("button", { name: "Test collinear datum points", exact: true }).click();
      assert((await panel.locator("[data-m11-ok]").getAttribute("data-m11-ok")) === "false", "M-11 should fail collinear datums");
      await panel.getByRole("button", { name: "Restore non-collinear locators", exact: true }).click();
      assert((await panel.locator("[data-m11-ok]").getAttribute("data-m11-ok")) === "true", "M-11 should restore valid");

      // M-12 Weld NDT gate
      await panel.getByRole("button", { name: "Flag W-02 UT rejected", exact: true }).click();
      assert((await panel.locator("[data-m12-release]").getAttribute("data-m12-release")) === "false", "M-12 should block release on UT reject");
      await panel.getByRole("button", { name: "Mark W-02 UT accepted", exact: true }).click();
      assert((await panel.locator("[data-m12-release]").getAttribute("data-m12-release")) === "true", "M-12 should allow release");

      // M-13 Metrology tolerance check
      await panel.locator('input[aria-label="Measured bore mm"]').fill("25.080");
      assert((await panel.locator("[data-m13-passed]").getAttribute("data-m13-passed")) === "false", "M-13 should fail out-of-tolerance bore");
      await panel.locator('input[aria-label="Measured bore mm"]').fill("25.018");
      assert((await panel.locator("[data-m13-passed]").getAttribute("data-m13-passed")) === "true", "M-13 should pass nominal bore");

      // M-14 Immutable release SHA-256 snapshot
      await panel.locator('input[aria-label="Working draft revision"]').fill("Rev C");
      await panel.getByRole("button", { name: "Release snapshot", exact: true }).click();
      assert((await panel.locator("[data-m14-rev]").getAttribute("data-m14-rev")) === "Rev C", "M-14 did not release Rev C");
      assert((await panel.locator("[data-m14-valid]").getAttribute("data-m14-valid")) === "true", "M-14 digest invalid");
      const digest = await panel.locator("[data-m14-digest]").getAttribute("data-m14-digest");

      // Test deep-link "Open full-viewport Engineering 3D Studio" button from Hub -> CAM 3D
      await hub.locator('button[data-open-engineering-3d="true"]').click();
      await page.locator('[data-engineering-3d-viewport="cam-3d"]').waitFor({ state: "visible", timeout: 15_000 });

      return { releasedRev: "Rev C", digestPrefix: digest?.slice(0, 16), deepLinkToCam3dVerified: true };
    });
  } finally {
    await context.close();
  }

  const maxOverflowPx = steps.reduce((acc, s) => Math.max(acc, s.overflowPx), 0);
  const allStepsPassed =
    steps.length > 0 &&
    steps.every((s) => s.passed) &&
    consoleErrors.length === 0 &&
    pageErrors.length === 0 &&
    failedRequests.length === 0 &&
    maxOverflowPx === 0;

  return {
    viewport: vp.name,
    width: vp.width,
    height: vp.height,
    passed: allStepsPassed,
    stepCount: steps.length,
    passedCount: steps.filter((s) => s.passed).length,
    failedCount: steps.filter((s) => !s.passed).length,
    maxOverflowPx,
    consoleErrorCount: consoleErrors.length,
    pageErrorCount: pageErrors.length,
    failedRequestCount: failedRequests.length,
    consoleErrors,
    pageErrors,
    failedRequests,
    steps,
  };
}

async function main() {
  const startedAt = new Date().toISOString();
  const { browser, launchChannel } = await launchBrowser();
  const viewportResults = [];

  try {
    for (const vp of VIEWPORTS) {
      const res = await runViewportSuite(browser, vp);
      viewportResults.push(res);
    }
  } finally {
    await browser.close();
  }

  const allPassed = viewportResults.length === VIEWPORTS.length && viewportResults.every((v) => v.passed);
  const report = {
    suite: "04-qs-cam-programme-fm",
    url: TARGET_URL,
    launchChannel,
    startedAt,
    finishedAt: new Date().toISOString(),
    passed: allPassed,
    summary: {
      viewportsTested: viewportResults.map((v) => `${v.viewport} (${v.width}x${v.height})`),
      totalSteps: viewportResults.reduce((sum, v) => sum + v.stepCount, 0),
      passedSteps: viewportResults.reduce((sum, v) => sum + v.passedCount, 0),
      failedSteps: viewportResults.reduce((sum, v) => sum + v.failedCount, 0),
      totalConsoleErrors: viewportResults.reduce((sum, v) => sum + v.consoleErrorCount, 0),
      totalPageErrors: viewportResults.reduce((sum, v) => sum + v.pageErrorCount, 0),
      maxOverflowPx: viewportResults.reduce((max, v) => Math.max(max, v.maxOverflowPx), 0),
    },
    viewports: viewportResults,
  };

  mkdirSync(dirname(REPORT_PATH), { recursive: true });
  writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), "utf8");
  console.log(`\nWrote JSON report -> ${REPORT_PATH}`);
  console.log(JSON.stringify(report.summary, null, 2));

  process.exit(allPassed ? 0 : 1);
}

main().catch((err) => {
  console.error("Fatal QA runner error:", err);
  process.exit(1);
});
