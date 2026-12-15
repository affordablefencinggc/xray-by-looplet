#!/usr/bin/env node
/**
 * Standalone Playwright E2E QA script for:
 *   1. Structural Engineer (Visualise -> 3D viewer -> Engineering 3D -> Structural 3D & P-Delta
 *      + Estimate -> Industry worksheets -> structural: schedules, frame-analysis, steel)
 *   2. Electrical Engineer / Estimator (Estimate -> Industry worksheets -> electrical)
 *   3. Hydraulic / Plumbing Engineer (Estimate -> Industry worksheets -> plumbing)
 *   4. HVAC / Mechanical Engineer (Estimate -> Industry worksheets -> hvac)
 *   5. Fire Protection Engineer (Estimate -> Industry worksheets -> fire)
 *
 * Audits Desktop (1440x900) and Phone (390x844) with strict verification of:
 *   - Live computed engineering outputs & input-mutation recalculations
 *   - 0 consoleErrors, 0 pageErrors, 0px horizontal overflow
 *
 * Usage:
 *   node C:\repos\xray-engine-codex-t1\scripts\e2e-industries\e2e-structural-mep-fire.mjs [url]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { createRequire } from "node:module";

const require = createRequire("C:/repos/xray-engine-codex-t1/package.json");
const { chromium } = require("playwright");

const url = process.argv[2] || "http://127.0.0.1:8129/";
const REPORT_PATH =
  "C:/Users/danie/.gemini/antigravity/brain/7ae6602f-612a-4d26-838e-30faa2e39d39/industry-qa/report-02-structural-mep-fire.json";

const report = {
  timestamp: new Date().toISOString(),
  url,
  ok: false,
  summary: {
    totalSteps: 0,
    passedSteps: 0,
    failedSteps: 0,
    consoleErrorCount: 0,
    pageErrorCount: 0,
    maxOverflowPx: 0,
  },
  viewports: [],
  steps: [],
  consoleErrors: [],
  pageErrors: [],
};

function xpathLiteral(text) {
  if (!text.includes('"')) return `"${text}"`;
  if (!text.includes("'")) return `'${text}'`;
  return `concat(${text
    .split('"')
    .map((part) => `"${part}"`)
    .join(', \'"\', ')})`;
}

/** Match the exact <fieldset> whose direct child <legend> equals legendText (avoids matching outer ancestor fieldsets). */
function fieldsetByLegend(scope, legendText) {
  return scope
    .locator(`xpath=.//fieldset[normalize-space(legend)=${xpathLiteral(legendText)}]`)
    .first();
}

async function fillExactLabel(scope, label, value) {
  const input = scope.getByLabel(label, { exact: true }).first();
  await input.waitFor({ state: "visible", timeout: 15_000 });
  await input.scrollIntoViewIfNeeded();
  await input.fill(String(value));
  return input;
}

/**
 * Select an option from a <select> wrapped inside <label>LabelText<select>...</select></label>.
 * Playwright's getByLabel(..., { exact: true }) concatenates child <option> texts into the <label>
 * accessible text, so matching the direct text node before <select> via XPath is exact and unambiguous.
 */
async function selectByLabel(scope, labelText, optionValue) {
  const select = scope
    .locator(`xpath=.//label[normalize-space(text()[1])=${xpathLiteral(labelText)}]/select`)
    .first();
  await select.waitFor({ state: "visible", timeout: 15_000 });
  await select.scrollIntoViewIfNeeded();
  await select.selectOption(optionValue);
  return select;
}

async function fillOperand(scope, label, value, sourceReference, sourceSuffix = "source reference") {
  await fillExactLabel(scope, label, value);
  await fillExactLabel(scope, `${label} ${sourceSuffix}`, sourceReference);
}

async function setRangeSlider(rail, rowText, numericValue) {
  const row = rail.locator(".engineering-control-row", { hasText: rowText }).first();
  const slider = row.locator('input[type="range"]').first();
  await slider.waitFor({ state: "visible", timeout: 15_000 });
  await slider.scrollIntoViewIfNeeded();
  await slider.fill(String(numericValue));
  const committed = Number(await slider.inputValue());
  if (Math.abs(committed - Number(numericValue)) > 1e-6) {
    await slider.evaluate((el, val) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      setter.call(el, String(val));
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }, numericValue);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertContains(text, needle, context) {
  const hay = String(text ?? "");
  if (!hay.includes(needle)) {
    throw new Error(`${context}: expected output to include "${needle}", got: ${hay.slice(0, 400)}`);
  }
}

function parseFirstNumber(text, context) {
  const m = String(text ?? "").match(/-?\d+(?:\.\d+)?/);
  if (!m) throw new Error(`${context}: could not parse number from "${text}"`);
  return Number(m[0]);
}

function assertClose(actual, expected, tolerance, context) {
  if (!Number.isFinite(actual) || Math.abs(actual - expected) > tolerance) {
    throw new Error(`${context}: expected ${expected} ± ${tolerance}, got ${actual}`);
  }
}

async function recordOverflow(page, viewportName, label) {
  await page.waitForTimeout(250);
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
  }));
  report.viewports.push({ viewport: viewportName, label, ...metrics });
  if (metrics.overflowPx > report.summary.maxOverflowPx) {
    report.summary.maxOverflowPx = metrics.overflowPx;
  }
  if (metrics.overflowPx > 0) {
    throw new Error(
      `Horizontal overflow on ${viewportName} (${label}): scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth} (+${metrics.overflowPx}px)`
    );
  }
  return metrics;
}

async function clickMainWorkflow(page, label) {
  const collapsedNav = page.locator('[data-top-row="navigation"][data-collapsed="true"]');
  if (await collapsedNav.count()) {
    await page.locator('button[aria-label="Expand navigation"]').click();
  }
  const btn = page
    .locator('nav[aria-label="Main workflow"] button', {
      hasText: new RegExp(`^\\s*${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`),
    })
    .first();
  await btn.waitFor({ state: "visible", timeout: 20_000 });
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
}

async function openStructural3D(page) {
  await clickMainWorkflow(page, "Visualise");
  const toolsCollapsed = page.locator('[data-top-row="mode"][data-collapsed="true"]');
  if (await toolsCollapsed.count()) {
    await page.locator('button[aria-label="Expand workspace tools"]').click();
  }
  const viewerBtn = page
    .locator('nav[aria-label="Workspace tools"] button', { hasText: /^\s*3D viewer\s*$/ })
    .first();
  if ((await viewerBtn.count()) && (await viewerBtn.getAttribute("aria-current")) !== "page") {
    await viewerBtn.scrollIntoViewIfNeeded();
    await viewerBtn.click();
  }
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
  await engTab.waitFor({ state: "visible", timeout: 20_000 });
  await engTab.scrollIntoViewIfNeeded();
  await engTab.click();

  await page.locator('[data-engineering-studio-3d="true"]').waitFor({ state: "visible", timeout: 20_000 });
  const structTab = page.locator('button[data-engineering-discipline="structural"]').first();
  await structTab.scrollIntoViewIfNeeded();
  await structTab.click();
  await page.locator('[data-engineering-3d-viewport="structural-3d"]').waitFor({ state: "visible", timeout: 20_000 });
  await page.locator('[data-frame-diagrams="true"]').waitFor({ state: "visible", timeout: 20_000 });
}

async function openIndustryWorksheet(page, industryId) {
  await clickMainWorkflow(page, "Estimate");
  const details = page.locator("details.industry-workbench").first();
  await details.waitFor({ state: "visible", timeout: 25_000 });
  const isOpen = await details.evaluate((el) => el.hasAttribute("open"));
  if (!isOpen) {
    const toggle = page.locator('summary[data-topic-control-id="RBL.TOP.004.WORKSHEET.TOGGLE"]').first();
    await toggle.scrollIntoViewIfNeeded();
    await toggle.click();
  }
  const picker = page.locator('select[data-topic-control-id="RBL.TOP.004.WORKSHEET.SELECT"]').first();
  await picker.waitFor({ state: "visible", timeout: 15_000 });
  await picker.scrollIntoViewIfNeeded();
  await picker.selectOption(industryId);

  const host = page.locator(`.industry-draft-host[data-draft-industry="${industryId}"]`).first();
  await host.waitFor({ state: "visible", timeout: 20_000 });
  await page
    .locator(`.industry-draft-host[data-draft-industry="${industryId}"]:not([data-draft-save="loading"])`)
    .first()
    .waitFor({ state: "visible", timeout: 20_000 });
  return host;
}

async function readStructuralKpis(page) {
  const rail = page.locator(".engineering-studio-rail").first();
  const baseShear = await rail.locator('.engineering-kpi:has-text("Base Shear V") .engineering-kpi-value').innerText();
  const m2Val = await rail.locator('.engineering-kpi:has-text("2nd-Order M₂") .engineering-kpi-value').innerText();
  const m1Sub = await rail.locator('.engineering-kpi:has-text("2nd-Order M₂") .engineering-kpi-sub').innerText();
  const d2Val = await rail.locator('.engineering-kpi:has-text("Tip Sway δ₂") .engineering-kpi-value').innerText();
  const d1Sub = await rail.locator('.engineering-kpi:has-text("Tip Sway δ₂") .engineering-kpi-sub').innerText();
  const pcrVal = await rail.locator('.engineering-kpi:has-text("Euler P_cr / B₂") .engineering-kpi-value').innerText();
  const b2Sub = await rail.locator('.engineering-kpi:has-text("Euler P_cr / B₂") .engineering-kpi-sub').innerText();
  return {
    baseShearKn: parseFirstNumber(baseShear, "Base Shear V"),
    m2KnM: parseFirstNumber(m2Val, "2nd-Order M2"),
    m1KnM: parseFirstNumber(m1Sub.replace("M₁", ""), "1st-Order M1"),
    d2Mm: parseFirstNumber(d2Val, "Tip Sway d2"),
    d1Mm: parseFirstNumber(d1Sub.replace("δ₁", ""), "1st-Order d1"),
    pcrKn: parseFirstNumber(pcrVal, "Euler P_cr"),
    b2: parseFirstNumber(b2Sub.replace("B₂", ""), "Amplification B2"),
  };
}

async function runStep(id, discipline, viewport, name, fn) {
  const t0 = Date.now();
  try {
    const details = (await fn()) ?? {};
    report.steps.push({ id, discipline, viewport, name, passed: true, durationMs: Date.now() - t0, details });
    console.log(`[PASS] ${id} (${viewport} | ${discipline}) ${name}`);
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    report.steps.push({ id, discipline, viewport, name, passed: false, durationMs: Date.now() - t0, error: message });
    console.error(`[FAIL] ${id} (${viewport} | ${discipline}) ${name}: ${message}`);
    return false;
  }
}

async function launchBrowser() {
  const args = [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ];
  try {
    return await chromium.launch({ headless: true, args });
  } catch (err) {
    if (process.platform === "win32") {
      return await chromium.launch({ headless: true, channel: "msedge", args });
    }
    throw err;
  }
}

async function bootPage(browser, viewport) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    acceptDownloads: true,
  });
  await context.addInitScript(() => {
    Element.prototype.requestPointerLock = function () {
      return Promise.reject(new DOMException("Pointer lock disabled in automated QA", "NotSupportedError"));
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      report.consoleErrors.push({
        viewport: `${viewport.width}x${viewport.height}`,
        text: msg.text().slice(0, 500),
      });
    }
  });
  page.on("pageerror", (err) => {
    report.pageErrors.push({
      viewport: `${viewport.width}x${viewport.height}`,
      message: String(err?.message || err).slice(0, 500),
    });
  });

  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.locator('nav[aria-label="Main workflow"]').waitFor({ state: "visible", timeout: 30_000 });
  return { context, page };
}

async function main() {
  let browser = null;
  try {
    browser = await launchBrowser();

    // =========================================================================
    // VIEWPORT 1: DESKTOP (1440 x 900) — FULL 5-DISCIPLINE INTERACTIVE QA
    // =========================================================================
    const desktopVp = { width: 1440, height: 900 };
    const desktopName = "desktop-1440x900";
    const { context: desktopCtx, page: dPage } = await bootPage(browser, desktopVp);

    await runStep("BOOT-DESKTOP", "platform", desktopName, "Hydrate Studio shell with 0px overflow", async () => {
      return await recordOverflow(dPage, desktopName, "initial-load");
    });

    // --- 1A. STRUCTURAL 3D & P-DELTA (AS 4100:2020 AU / AS/NZS 1170.0) ---
    await runStep(
      "STR-3D-01",
      "structural",
      desktopName,
      "Open Structural 3D & P-Delta (310UB40), verify WebGL canvas, style modes, cameras, initial P-Delta KPIs & SVG SFD/BMD",
      async () => {
        await openStructural3D(dPage);
        const vp = dPage.locator('[data-engineering-3d-viewport="structural-3d"]');
        const canvas = vp.locator("canvas").first();
        await canvas.waitFor({ state: "visible", timeout: 20_000 });
        const box = await canvas.boundingBox();
        assert(box && box.width > 200 && box.height > 200, `Structural 3D canvas box invalid: ${JSON.stringify(box)}`);

        // Cycle viewport render styles & camera presets
        for (const style of ["xray", "wireframe", "solid"]) {
          const btn = vp.locator(`button[data-viewport-style="${style}"]`);
          await btn.click();
          assert((await btn.getAttribute("aria-pressed")) === "true", `Style button ${style} did not become pressed`);
        }
        for (const preset of ["plan", "side", "iso"]) {
          await vp.getByRole("button", { name: new RegExp(`^${preset}$`, "i") }).click();
        }

        // Verify baseline 310UB40.4 P-Delta outputs (H=14, P=180, L=3.6, EI=17280)
        const base = await readStructuralKpis(dPage);
        assertClose(base.baseShearKn, 14, 0.01, "Baseline V");
        assertClose(base.m1KnM, 50.4, 0.05, "Baseline M1");
        assertClose(base.m2KnM, 52.799, 0.05, "Baseline M2");
        assertClose(base.d1Mm, 12.6, 0.05, "Baseline d1");
        assertClose(base.d2Mm, 13.329, 0.05, "Baseline d2");
        assertClose(base.pcrKn, 3289.87, 1.5, "Baseline P_cr");
        assertClose(base.b2, 1.0579, 0.001, "Baseline B2");

        // Verify FrameDiagrams SVG structure (Deflected shape, SFD, BMD)
        const svg = dPage.locator(
          '[data-frame-diagrams="true"] svg[aria-label="Structural deflected shape, shear force diagram, and bending moment diagram"]'
        );
        await svg.waitFor({ state: "visible" });
        const svgText = await svg.textContent();
        assertContains(svgText, "1. Deflected Shape (P-Δ)", "FrameDiagrams");
        assertContains(svgText, "2. Shear Force V(x)", "FrameDiagrams");
        assertContains(svgText, "3. Bending Moment M(x)", "FrameDiagrams");
        assertContains(svgText, "52.80 kN·m", "FrameDiagrams baseline M2");
        assert((await svg.locator("polyline").count()) >= 2, "Expected >= 2 deflection polylines in SVG");
        assert((await svg.locator("polygon").count()) >= 2, "Expected >= 2 bending moment polygons in SVG");

        const ov = await recordOverflow(dPage, desktopName, "structural-3d-baseline");
        return { base, overflowPx: ov.overflowPx };
      }
    );

    await runStep(
      "STR-3D-02",
      "structural",
      desktopName,
      "Adjust H, P, L, EI sliders -> verify live P-Delta M2/d2/B2 recalculation, SVG update & buckling stability guard",
      async () => {
        const rail = dPage.locator(".engineering-studio-rail").first();
        await setRangeSlider(rail, "Lateral Load H", 28);
        await setRangeSlider(rail, "Axial Compression P", 600);
        await setRangeSlider(rail, "Column Height L", 4.8);
        await rail.locator('select[data-structural-section-select="true"]').selectOption("custom");
        await setRangeSlider(rail, "Custom Flexural Rigidity EI (Ix strong axis)", 12000);

        const updated = await readStructuralKpis(dPage);
        assertClose(updated.baseShearKn, 28, 0.01, "Updated V");
        assertClose(updated.m1KnM, 134.4, 0.05, "Updated M1");
        assertClose(updated.pcrKn, 1285, 1.5, "Updated P_cr");
        assertClose(updated.b2, 1.8758, 0.002, "Updated B2");
        assertClose(updated.d2Mm, 161.347, 0.1, "Updated d2");
        assertClose(updated.m2KnM, 231.208, 0.1, "Updated M2");

        const svgText = await dPage.locator('[data-frame-diagrams="true"] svg').textContent();
        assertContains(svgText, "231.21 kN·m", "Updated SVG M2");
        assertContains(svgText, "161.35 mm", "Updated SVG d2");
        assertContains(svgText, "H = 28 kN", "Updated SVG H");
        assertContains(svgText, "P = 600 kN", "Updated SVG P");

        // Trigger elastic Euler buckling refusal (P = 1400 > P_cr = 1285.1 kN)
        await setRangeSlider(rail, "Axial Compression P", 1400);
        const alert = dPage.locator('.engineering-studio-main [role="alert"]').first();
        await alert.waitFor({ state: "visible", timeout: 10_000 });
        assertContains(await alert.innerText(), "Buckling / Instability Limit Reached", "Buckling guard");

        // Restore P to 600 kN and confirm clean recovery
        await setRangeSlider(rail, "Axial Compression P", 600);
        await dPage.locator('[data-frame-diagrams="true"]').waitFor({ state: "visible", timeout: 10_000 });
        const ov = await recordOverflow(dPage, desktopName, "structural-3d-mutated");
        return { updated, bucklingGuardVerified: true, overflowPx: ov.overflowPx };
      }
    );

    // --- 1B. STRUCTURAL WORKSHEET (Estimate -> Industry worksheets -> structural) ---
    await runStep(
      "STR-WS-01",
      "structural",
      desktopName,
      "Structural worksheet (schedules): Member schedule, Bar schedule, AS/NZS 1170.0 Load combinations, Model connectivity & live recalculation",
      async () => {
        const host = await openIndustryWorksheet(dPage, "structural");
        const studySelect = host.locator('select[aria-label="Structural worksheet"]');
        await studySelect.selectOption("schedules");

        // Member schedule: Section 1 + Member 1
        const sec1 = fieldsetByLegend(host, "Section 1");
        await fillExactLabel(sec1, "Section", "310UB40.4");
        await fillExactLabel(sec1, "Description", "Universal Beam Grade 300PLUS (AS/NZS 3679.1)");
        await fillOperand(sec1, "Mass per metre (kg/m, optional)", "40.4", "OneSteel Hot Rolled Catalogue p.14");

        await host.getByRole("button", { name: "Add member", exact: true }).click();
        const mem1 = fieldsetByLegend(host, "Member 1");
        await fillExactLabel(mem1, "Member", "COL-1");
        await fillExactLabel(mem1, "Section used", "310UB40.4");
        await fillOperand(mem1, "Length (m)", "4.5", "S-04 Portal Grid A1");

        // Bar schedule: N16 bar size + B1 mark
        await host.getByRole("button", { name: "Add bar size", exact: true }).click();
        const barSize1 = fieldsetByLegend(host, "Bar size 1");
        await fillExactLabel(barSize1, "Bar size diameter (mm)", "16");
        await fillOperand(barSize1, "Bar size mass per metre (kg/m)", "1.58", "AS/NZS 4671:2019 Table 2 N16");

        await host.getByRole("button", { name: "Add bar", exact: true }).click();
        const bar1 = fieldsetByLegend(host, "Bar 1");
        await fillExactLabel(bar1, "Bar mark", "B1");
        await fillExactLabel(bar1, "Bar diameter (mm)", "16");
        await fillExactLabel(bar1, "Bar count", "12");
        await fillOperand(bar1, "Cut length (m)", "3.2", "S-10 Footing Detail");

        // Load combinations: AS/NZS 1170.0 1.2G + 1.5Q
        await host.getByRole("button", { name: "Add load case", exact: true }).click();
        const lc1 = fieldsetByLegend(host, "Load case 1");
        await fillExactLabel(lc1, "Load case", "G");
        await fillExactLabel(lc1, "Load case description", "Permanent action");
        await fillExactLabel(lc1, "Load case unit", "kN");
        await fillExactLabel(lc1, "Load case magnitude", "100");
        await fillExactLabel(lc1, "Load case source reference", "AS/NZS 1170.1 Calc S-01");

        await host.getByRole("button", { name: "Add load case", exact: true }).click();
        const lc2 = fieldsetByLegend(host, "Load case 2");
        await fillExactLabel(lc2, "Load case", "Q");
        await fillExactLabel(lc2, "Load case description", "Imposed action");
        await fillExactLabel(lc2, "Load case unit", "kN");
        await fillExactLabel(lc2, "Load case magnitude", "60");
        await fillExactLabel(lc2, "Load case source reference", "AS/NZS 1170.1 Table 3.1");

        await host.getByRole("button", { name: "Add combination", exact: true }).click();
        const combo1 = fieldsetByLegend(host, "Combination 1");
        await fillExactLabel(combo1, "Combination", "ULS-1.2G+1.5Q");
        await fillExactLabel(combo1, "Combination description", "AS/NZS 1170.0 Cl 4.2.2(b)");

        await host.getByRole("button", { name: "Add factor", exact: true }).click();
        const f1 = fieldsetByLegend(host, "Factor 1");
        await fillExactLabel(f1, "Factor combination", "ULS-1.2G+1.5Q");
        await fillExactLabel(f1, "Factor load case", "G");
        await fillOperand(f1, "Factor value", "1.2", "AS/NZS 1170.0:2002 Cl 4.2.2");

        await host.getByRole("button", { name: "Add factor", exact: true }).click();
        const f2 = fieldsetByLegend(host, "Factor 2");
        await fillExactLabel(f2, "Factor combination", "ULS-1.2G+1.5Q");
        await fillExactLabel(f2, "Factor load case", "Q");
        await fillOperand(f2, "Factor value", "1.5", "AS/NZS 1170.0:2002 Cl 4.2.2");

        // Model connectivity: N1 -> N2
        await host.getByRole("button", { name: "Add node", exact: true }).click();
        const n1 = fieldsetByLegend(host, "Node 1");
        await fillExactLabel(n1, "Node", "N1");
        await fillExactLabel(n1, "Node x", "0");
        await fillExactLabel(n1, "Node y", "0");
        await fillExactLabel(n1, "Node z", "0");

        await host.getByRole("button", { name: "Add node", exact: true }).click();
        const n2 = fieldsetByLegend(host, "Node 2");
        await fillExactLabel(n2, "Node", "N2");
        await fillExactLabel(n2, "Node x", "0");
        await fillExactLabel(n2, "Node y", "0");
        await fillExactLabel(n2, "Node z", "4.5");

        await host.getByRole("button", { name: "Add model member", exact: true }).click();
        const mm1 = fieldsetByLegend(host, "Model member 1");
        await fillExactLabel(mm1, "Model member", "M1");
        await fillExactLabel(mm1, "Model member start node", "N1");
        await fillExactLabel(mm1, "Model member end node", "N2");

        await host.getByRole("button", { name: "Calculate structural draft", exact: true }).click();
        const result = host.locator('[data-structural-result="true"]');
        await result.waitFor({ state: "visible" });
        assert((await host.locator('[data-structural-error="true"]').count()) === 0, "Unexpected structural error");

        const memberText = await result.locator('[data-structural-section="member-schedule"]').innerText();
        assertContains(memberText, "310UB40.4", "Member schedule section");
        assertContains(memberText, "181.8", "Member schedule mass (4.5 * 40.4)");

        const barText = await result.locator('[data-structural-section="bar-schedule"]').innerText();
        assertContains(barText, "38.4", "Bar schedule total length");
        assertContains(barText, "60.672", "Bar schedule mass");

        const comboText = await result.locator('[data-structural-section="load-combinations"]').innerText();
        assertContains(comboText, "ULS-1.2G+1.5Q", "Load combo id");
        assertContains(comboText, "210", "Load combo total (1.2*100 + 1.5*60)");

        const connText = await result.locator('[data-structural-section="model-connectivity"]').innerText();
        assertContains(connText, "2 nodes, 1 members, 1 connected part", "Connectivity count");

        // Mutate Member 1 length 4.5 -> 6.0 and confirm live recalculation
        await fillExactLabel(mem1, "Length (m)", "6.0");
        await host.getByRole("button", { name: "Calculate structural draft", exact: true }).click();
        await result.waitFor({ state: "visible" });
        const mutatedMemberText = await result.locator('[data-structural-section="member-schedule"]').innerText();
        assertContains(mutatedMemberText, "242.4", "Recalculated member mass (6.0 * 40.4)");

        return { initialMassKg: 181.8, updatedMassKg: 242.4, barMassKg: 60.672, ulsComboKn: 210 };
      }
    );

    await runStep(
      "STR-WS-02",
      "structural",
      desktopName,
      "Structural worksheet (frame-analysis + steel): P-Delta tabular solver, SVG diagrams & AS 4100 steel utilization",
      async () => {
        const host = dPage.locator('.industry-draft-host[data-draft-industry="structural"]').first();
        const studySelect = host.locator('select[aria-label="Structural worksheet"]');

        // Frame analysis panel
        await studySelect.selectOption("frame-analysis");
        const framePanel = host.locator('[data-frame-analysis-panel="true"]');
        await framePanel.waitFor({ state: "visible" });
        await framePanel.locator('input[aria-label="Frame member ID"]').fill("COL-310UB40");
        await framePanel.locator('input[aria-label="Lateral load H (kN)"]').fill("18");
        await framePanel.locator('input[aria-label="Axial load P (kN)"]').fill("240");
        await framePanel.locator('input[aria-label="Height L (m)"]').fill("4.0");
        await framePanel.locator('input[aria-label="Flexural rigidity EI"]').fill("10000");
        await framePanel
          .locator('input[aria-label="Frame source reference"]')
          .fill("AS 4100:2020 Portal Sheet S-04");
        await framePanel.getByRole("button", { name: "Run frame analysis", exact: true }).click();

        const frameRes = framePanel.locator('[data-frame-analysis-result="true"]');
        await frameRes.waitFor({ state: "visible" });
        assertContains(await frameRes.innerText(), "82.915 kN·m", "Frame analysis M2 (H=18)");
        await frameRes.locator('[data-frame-diagrams="true"] svg').waitFor({ state: "visible" });

        // Live mutation: H = 18 -> 24 kN
        await framePanel.locator('input[aria-label="Lateral load H (kN)"]').fill("24");
        await framePanel.getByRole("button", { name: "Run frame analysis", exact: true }).click();
        assertContains(await frameRes.innerText(), "110.553 kN·m", "Frame analysis M2 (H=24)");

        // Steel member utilization panel (AS 4100:2020)
        await studySelect.selectOption("steel");
        const steelPanel = host.locator('[data-steel-member-check="true"]');
        await steelPanel.waitFor({ state: "visible" });
        await fillExactLabel(steelPanel, "Member ID", "COL-310UB40");
        await fillExactLabel(steelPanel, "Section designation", "310UB40.4");
        await selectByLabel(steelPanel, "Steel family", "Hot-rolled steel");
        await fillExactLabel(steelPanel, "Load case or combination", "1.2G+1.5Q+Wu");
        await fillExactLabel(steelPanel, "Supplied method reference", "AS 4100:2020 Section 5 & 8");
        await fillExactLabel(steelPanel, "Method revision", "2020 Amd 1");

        const chk1 = fieldsetByLegend(steelPanel, "Steel check 1");
        await fillExactLabel(chk1, "Check name", "Major-axis bending");
        await selectByLabel(chk1, "Action", "Bending");
        await fillExactLabel(chk1, "Demand magnitude", "126");
        await selectByLabel(chk1, "Demand unit", "kN m");
        await fillExactLabel(chk1, "Demand source", "Frame Analysis S-04");
        await fillExactLabel(chk1, "Supplied capacity", "168");
        await selectByLabel(chk1, "Capacity unit", "kN m");
        await fillExactLabel(chk1, "Capacity source", "OneSteel Design Capacity Tables p.42");

        await steelPanel.getByRole("button", { name: "Calculate steel utilization", exact: true }).click();
        const steelRes = steelPanel.locator('section[aria-label="Steel utilization result"]');
        await steelRes.waitFor({ state: "visible" });
        assertContains(await steelRes.innerText(), "0.75", "Steel bending utilization");
        assertContains(await steelRes.innerText(), "below supplied capacity", "Steel capacity pass");

        // Mutate demand above capacity: 126 -> 184.8 (util = 1.1)
        await fillExactLabel(chk1, "Demand magnitude", "184.8");
        await steelPanel.getByRole("button", { name: "Calculate steel utilization", exact: true }).click();
        await steelRes.waitFor({ state: "visible" });
        assertContains(await steelRes.innerText(), "1.1", "Steel over-utilized ratio");
        assertContains(await steelRes.innerText(), "above supplied capacity", "Steel over-capacity verdict");

        const ov = await recordOverflow(dPage, desktopName, "structural-worksheet");
        return { frameM2Initial: 82.915, frameM2Updated: 110.553, steelUtilInitial: 0.75, steelUtilUpdated: 1.1, overflowPx: ov.overflowPx };
      }
    );

    // --- 2. ELECTRICAL WORKSHEET (AS/NZS 3000:2018 AU / AS/NZS 3008.1.1:2017 AU) ---
    await runStep(
      "ELC-WS-01",
      "electrical",
      desktopName,
      "Electrical worksheet: Circuit schedule, switchboard sizing, AS/NZS 3008 CSV cable sizing, protection, SLD SVG & live voltage-drop mutation",
      async () => {
        const host = await openIndustryWorksheet(dPage, "electrical");

        // 1) One row per circuit: add C1 & C2 on DB-01
        const entryFs = host.locator("fieldset.electrical-circuit-entry").first();
        for (const c of [
          { id: "C1", board: "DB-01", kw: "4.6", ref: "E-101 Power Schedule Rev B", way: "1", phase: "L1" },
          { id: "C2", board: "DB-01", kw: "3.45", ref: "E-101 Lighting Schedule Rev B", way: "2", phase: "L2" },
        ]) {
          await entryFs.getByRole("button", { name: "Add circuit row", exact: true }).click();
          const draftRow = entryFs.locator("tr[data-circuit-entry-draft]");
          await draftRow.locator('[data-circuit-entry-draft-field="circuitId"]').fill(c.id);
          await draftRow.locator('[data-circuit-entry-draft-field="boardId"]').fill(c.board);
          await draftRow.locator('[data-circuit-entry-draft-field="connectedKw"]').fill(c.kw);
          await draftRow.locator('[data-circuit-entry-draft-field="loadSourceReference"]').fill(c.ref);
          await draftRow.locator('[data-circuit-entry-draft-field="wayNumber"]').fill(c.way);
          await draftRow.locator('[data-circuit-entry-draft-field="phase"]').selectOption(c.phase);
          await draftRow.getByRole("button", { name: "Save circuit row", exact: true }).click();
        }
        assert((await entryFs.locator("tr[data-electrical-circuit-entry-row]").count()) === 2, "Expected 2 circuit entry rows");

        // 2) Load schedule diversity factors (so demand kW computes cleanly)
        const loadSection = fieldsetByLegend(host, "Load schedule");
        for (const idx of [1, 2]) {
          const cl = fieldsetByLegend(loadSection, `Circuit load ${idx}`);
          await fillOperand(cl, "Diversity factor (0 to 1, optional)", "0.8", "AS/NZS 3000:2018 Appendix C");
        }

        // 3) Board ways and spares (switchboard sizing + supply path)
        const boardSection = fieldsetByLegend(host, "Board ways and spares");
        await boardSection.getByRole("button", { name: "Add board", exact: true }).click();
        const b1 = fieldsetByLegend(boardSection, "Board 1");
        await fillExactLabel(b1, "Board", "DB-01");
        await fillExactLabel(b1, "Total ways", "24");
        await fillExactLabel(b1, "Source reference for the number of ways", "E-001 Switchboard Schedule Rev B");
        await fillOperand(
          b1,
          "Largest connected-phase imbalance limit (%, 0 to 100)",
          "30",
          "Project Electrical Spec Cl 4.2"
        );
        await selectByLabel(b1, "Fed from", "supply");

        // 4) Voltage drop Run 1 (AS/NZS 3000 Cl 3.6.2 5% max drop)
        const vdSection = fieldsetByLegend(host, "Voltage drop");
        const run1 = fieldsetByLegend(vdSection, "Run 1");
        await fillExactLabel(run1, "Source for the figures on this run", "AS/NZS 3008.1.1:2017 Table 42 & E-101");
        await fillExactLabel(run1, "Circuit", "C1");
        await fillExactLabel(run1, "Supply nominal voltage (V)", "230");
        await fillExactLabel(run1, "Load current (A)", "20");
        await fillExactLabel(run1, "Route length (m)", "32");
        await fillExactLabel(run1, "Cable drop (mV per amp per metre)", "16.5");
        await fillExactLabel(run1, "Allowed drop (% of nominal)", "5");

        // 5) Cable sizing from CSV table (AS/NZS 3008.1.1)
        const cableFs = host.locator('fieldset[data-electrical-cable-sizing="true"]');
        const csvBox = cableFs.locator("[data-cable-sizing-import]");
        await csvBox
          .locator("textarea")
          .fill(
            [
              "size_mm2,installation_method,capacity_a,mv_per_a_m,source,edition",
              "2.5,Unenclosed in air,26,16.5,AS/NZS 3008.1.1 Table 10 & 42,2017",
              "4,Unenclosed in air,34,10.4,AS/NZS 3008.1.1 Table 10 & 42,2017",
              "6,Unenclosed in air,44,6.92,AS/NZS 3008.1.1 Table 10 & 42,2017",
            ].join("\n")
          );
        await csvBox.getByRole("button", { name: "Import or replace cable table", exact: true }).click();
        await cableFs.locator("[data-cable-sizing-table]").waitFor({ state: "visible" });
        await selectByLabel(cableFs, "Installation method from your table", "Unenclosed in air");
        await fillOperand(cableFs, "Design current (A)", "20", "E-101 Circuit C1", "source text");
        await fillOperand(cableFs, "Route length (m)", "45", "E-102 Floor Plan", "source text");
        await fillOperand(cableFs, "Supply voltage (V)", "230", "AS 60038 Nominal Voltage", "source text");
        await selectByLabel(cableFs, "Number of phases", "1");
        await fillExactLabel(cableFs, "Number of phases source text", "E-101 Single Phase");
        await fillOperand(cableFs, "Allowed voltage drop (%)", "5", "AS/NZS 3000:2018 Cl 3.6.2", "source text");
        await fillOperand(cableFs, "Installation derating factor", "0.9", "AS/NZS 3008.1.1 Table 22", "source text");
        await cableFs.getByRole("button", { name: "Calculate cable sizing from supplied table", exact: true }).click();
        const cableRes = cableFs.locator("[data-electrical-cable-sizing-result]");
        await cableRes.waitFor({ state: "visible" });
        assertContains(await cableRes.innerText(), "4 mm2", "Cable sizing selects 4 mm2");

        // 6) Protection (AS/NZS 3000:2018 Cl 2.5)
        const protSection = fieldsetByLegend(host, "Protection");
        await protSection.getByRole("button", { name: "Add protected circuit", exact: true }).click();
        const pc1 = fieldsetByLegend(protSection, "Protected circuit 1");
        await fillExactLabel(pc1, "Circuit", "C1");
        await fillOperand(pc1, "Design current (A)", "20", "E-101 Load Schedule");
        await fillOperand(pc1, "Cable capacity (A)", "30.6", "AS/NZS 3008.1.1 4mm2 derated");
        await fillOperand(pc1, "Fault level (kA)", "6", "Fault Study FS-01");

        await protSection.getByRole("button", { name: "Add device", exact: true }).click();
        const pd1 = fieldsetByLegend(protSection, "Device 1");
        await fillExactLabel(pd1, "Device", "RCBO-1");
        await fillExactLabel(pd1, "Protects circuit", "C1");
        await fillOperand(pd1, "Rating (A)", "25", "AS/NZS 3000:2018 Cl 2.5");
        await fillOperand(pd1, "Breaking capacity (kA)", "10", "Breaker Datasheet Rev A");

        // Attach version-bound supplied fault assumption set (required for consistent version-bound protection review)
        await protSection.getByRole("button", { name: "Add supplied fault assumption set", exact: true }).click();
        const fasBox = protSection.locator("[data-electrical-protection-fault-assumption-set]");
        await fasBox.waitFor({ state: "visible" });
        await fasBox.locator("#protection-fault-assumption-set-id").fill("FS-2026-01");
        await fasBox.locator("#protection-fault-assumption-set-revision").fill("Rev B");
        await fasBox.locator("#protection-fault-assumption-set-source").fill("Fault Study FS-01 Sec 4");

        // 7) Circuit identity -> generates Single-Line Diagram SVG
        const idSection = host.locator("fieldset[data-electrical-circuit-identity]");
        for (const [idx, c] of [
          [1, { id: "C1", desc: "General Power Level 1" }],
          [2, { id: "C2", desc: "LED Lighting Level 1" }],
        ]) {
          await idSection.getByRole("button", { name: "Add listed circuit", exact: true }).click();
          const lc = fieldsetByLegend(idSection, `Listed circuit ${idx}`);
          const idInput = await fillExactLabel(lc, "Listed circuit", c.id);
          await idInput.blur();
          await fillExactLabel(lc, "Listed circuit board", "DB-01");
          await fillExactLabel(lc, "Listed circuit description", c.desc);
          await fillExactLabel(lc, "Listed circuit source reference", "E-101 Rev B");
        }

        // Full electrical calculation
        await host.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
        const result = host.locator('[data-electrical-result="true"]');
        await result.waitFor({ state: "visible" });
        assert((await host.locator('[data-electrical-error="true"]').count()) === 0, "Unexpected electrical calculation error");

        const vdText = await result.locator('[data-electrical-section="voltage-drop"]').innerText();
        assertContains(vdText, "10.56", "Voltage drop V (32m)");
        assertContains(vdText, "4.5913%", "Voltage drop % (32m)");
        assertContains(vdText, "Yes", "Voltage drop within 5% limit");

        const loadText = await result.locator('[data-electrical-section="load-schedule"]').innerText();
        assertContains(loadText, "8.05 kW", "Connected load total");
        assertContains(loadText, "6.44 kW", "Diversified demand total");

        const boardText = await result.locator('[data-electrical-section="board-schedule"]').innerText();
        assertContains(boardText, "24", "Board total ways");
        assertContains(boardText, "22", "Board spare ways");

        const protText = await result.locator('[data-electrical-section="protection"]').innerText();
        assertContains(protText, "sits between its circuit design current and cable capacity", "Protection consistency");

        await result.locator('[data-electrical-section="single-line-diagram"] [data-electrical-single-line] svg').waitFor({ state: "visible" });

        // Warm Studio check on .electrical-summary-svg (not #f6f8fb / rgb(246, 248, 251))
        const summarySvgCount = await dPage.locator(".electrical-summary-svg").count();
        assert(summarySvgCount > 0, "Expected .electrical-summary-svg in DOM after electrical calculation");
        const elecBg = await dPage.locator(".electrical-summary-svg").first().evaluate((el) => ({
          bg: getComputedStyle(el).backgroundColor,
          html: el.innerHTML.toLowerCase(),
        }));
        assert(
          elecBg.bg !== "rgb(246, 248, 251)" && !elecBg.html.includes("#f6f8fb"),
          `Expected Warm Studio background on .electrical-summary-svg, got bg=${elecBg.bg}`
        );

        // Live mutation: increase Run 1 route length 32m -> 45m -> fails 5% limit (6.4565%)
        await fillExactLabel(run1, "Route length (m)", "45");
        await vdSection.getByRole("button", { name: "Calculate voltage drop", exact: true }).click();
        await result.locator('[data-electrical-section="voltage-drop"]').waitFor({ state: "visible" });
        const mutatedVdText = await result.locator('[data-electrical-section="voltage-drop"]').innerText();
        assertContains(mutatedVdText, "14.85", "Mutated voltage drop V (45m)");
        assertContains(mutatedVdText, "6.4565%", "Mutated voltage drop % (45m)");
        assertContains(mutatedVdText, "No", "Mutated voltage drop exceeds 5% limit");

        const ov = await recordOverflow(dPage, desktopName, "electrical-worksheet");
        return { selectedCableMm2: 4, drop32mV: 10.56, drop45mV: 14.85, connectedKw: 8.05, demandKw: 6.44, overflowPx: ov.overflowPx };
      }
    );

    // --- 3. PLUMBING / HYDRAULIC WORKSHEET (AS/NZS 3500 AU) ---
    await runStep(
      "PLM-WS-01",
      "plumbing",
      desktopName,
      "Plumbing worksheet: Pipe schedule, fixture loading units, pipe velocity/head loss, drainage falls, roof stormwater & live mutation",
      async () => {
        const host = await openIndustryWorksheet(dPage, "plumbing");

        // 1) Pipe schedule (Pipe run 1 exists by default)
        const pipeRun1 = fieldsetByLegend(host, "Pipe run 1");
        await fillExactLabel(pipeRun1, "Run id", "CW-1");
        await fillExactLabel(pipeRun1, "Material", "Copper Type B (AS 1432)");
        await fillOperand(pipeRun1, "Nominal diameter (mm)", "25", "H-101 Water Reticulation");
        await fillOperand(pipeRun1, "Length (m)", "18.4", "H-101 Scaled Takeoff");
        await fillOperand(pipeRun1, "Fitting count", "6", "H-101 Isometric");
        await fillOperand(pipeRun1, "Insulation length (m)", "18.4", "NCC PCA Thermal Lagging");

        // 2) Fixture demand (AS/NZS 3500.1)
        const fxSection = fieldsetByLegend(host, "Fixture demand");
        await fxSection.getByRole("button", { name: "Add fixture", exact: true }).click();
        const fx1 = fieldsetByLegend(fxSection, "Fixture 1");
        await fillExactLabel(fx1, "Fixture id", "FX-1");
        await fillExactLabel(fx1, "Branch", "CW-L1");
        await fillExactLabel(fx1, "Riser", "R1");
        await fillOperand(fx1, "Loading units", "6", "AS/NZS 3500.1:2021 Table 3.2.1");
        await fillOperand(fx1, "Simultaneous-demand factor", "0.5", "AS/NZS 3500.1:2021 Fig 3.2");

        // 3) Velocity & pressure loss (AS/NZS 3500.1 Cl 3.4)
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

        // 4) Drainage falls (AS/NZS 3500.2 Table 3.4.1)
        const drainSection = fieldsetByLegend(host, "Drainage falls and levels");
        await drainSection.getByRole("button", { name: "Add drainage run", exact: true }).click();
        const dr1 = fieldsetByLegend(drainSection, "Drainage run 1");
        await fillExactLabel(dr1, "Run id", "SEW-1");
        await fillOperand(dr1, "Upstream invert (m)", "12.50", "H-201 Sewer Longsection");
        await fillOperand(dr1, "Downstream invert (m)", "12.00", "H-201 Sewer Longsection");
        await fillOperand(dr1, "Length (m)", "30", "H-201 Chainage 0-30m");
        await fillOperand(dr1, "Minimum gradient (1 in N)", "60", "AS/NZS 3500.2:2021 Table 3.4.1 DN100");

        // 5) Roof catchment & stormwater (AS/NZS 3500.3)
        const stormSection = fieldsetByLegend(host, "Roof catchment and stormwater");
        await fillOperand(
          stormSection,
          "Design rainfall intensity (mm/h)",
          "180",
          "BOM IFD 5-min 1% AEP / AS/NZS 3500.3:2021"
        );
        await stormSection.getByRole("button", { name: "Add catchment", exact: true }).click();
        const cat1 = fieldsetByLegend(stormSection, "Catchment 1");
        await fillExactLabel(cat1, "Catchment id", "RC-1");
        await fillExactLabel(cat1, "Outlet id (optional)", "DP-1");
        await fillOperand(cat1, "Roof area (m2)", "200", "H-301 Roof Drainage Plan");

        await host.getByRole("button", { name: "Calculate plumbing draft", exact: true }).click();
        const result = host.locator('section[aria-label="Plumbing draft result"]');
        await result.waitFor({ state: "visible" });
        const txt = await result.innerText();
        assertContains(txt, "18.4", "Pipe total length");
        assertContains(txt, "19", "Pipe order length");
        assertContains(txt, "CW-L1", "Fixture branch");
        assertContains(txt, "15.6", "Flow total pressure loss kPa");
        assertContains(txt, "1 in 60", "Drainage gradient 1:60");
        assertContains(txt, "0.01", "Roof catchment flow m3/s");

        // Live mutation: flatten drainage slope (12.00 -> 12.25 => 1 in 120 fail) & expand roof catchment (200 -> 360 => 0.018 m3/s)
        await fillExactLabel(dr1, "Downstream invert (m)", "12.25");
        await fillExactLabel(cat1, "Roof area (m2)", "360");
        await host.getByRole("button", { name: "Calculate plumbing draft", exact: true }).click();
        await result.waitFor({ state: "visible" });
        const mutatedTxt = await result.innerText();
        assertContains(mutatedTxt, "1 in 120", "Mutated drainage gradient 1:120");
        assertContains(mutatedTxt, "below-minimum-gradient", "Drainage minimum gradient issue");
        assertContains(mutatedTxt, "0.018", "Mutated roof catchment flow m3/s");

        const ov = await recordOverflow(dPage, desktopName, "plumbing-worksheet");
        return { pipeOrderM: 19, lossKpa: 15.6, gradientInitial: "1 in 60", gradientUpdated: "1 in 120", stormUpdatedM3s: 0.018, overflowPx: ov.overflowPx };
      }
    );

    // --- 4. HVAC / MECHANICAL WORKSHEET (AS 1668.2:2024 AU / AS 4254.2:2012 AU / NCC Section J) ---
    await runStep(
      "HVC-WS-01",
      "hvac",
      desktopName,
      "HVAC worksheet: Duct sizing + insulation wrap, 3D coordination & velocity/pressure loss, heating/cooling loads + AS 1668.2 ventilation & live mutation",
      async () => {
        const host = await openIndustryWorksheet(dPage, "hvac");

        // 1) Straight duct material & external insulation wrap
        await host.getByRole("button", { name: "Add straight section", exact: true }).click();
        const sec1 = fieldsetByLegend(host, "Section 1");
        await fillExactLabel(sec1, "Section name", "SA-01");
        await selectByLabel(sec1, "Shape", "rectangular");
        await fillOperand(sec1, "Length (m)", "10", "M-101 Supply Air Plan");
        await fillOperand(sec1, "Width (m)", "0.6", "M-101 Duct Schedule");
        await fillOperand(sec1, "Height (m)", "0.4", "M-101 Duct Schedule");

        await sec1.getByLabel("Include supplied sheet mass per area", { exact: true }).check();
        await fillOperand(sec1, "Sheet mass (kg/m²)", "6.28", "AS 4254.2:2012 0.8mm Galv Steel");

        await sec1.getByLabel("Include external insulation wrap", { exact: true }).check();
        await fillOperand(sec1, "Insulation thickness (m)", "0.025", "AS/NZS 4859.1:2018 R1.5");
        await fillOperand(sec1, "Longitudinal overlap (m)", "0.05", "Spec M-01 Cl 3.4");

        await host.getByRole("button", { name: "Calculate duct draft", exact: true }).click();
        const ductRes = host.locator('section[aria-label="Duct draft result"]');
        await ductRes.waitFor({ state: "visible" });
        assertContains(await ductRes.innerText(), "20 m²", "Developed duct area");
        assertContains(await ductRes.innerText(), "125.6 kg", "Sheet metal mass");
        const wrapRes = ductRes.locator('section[aria-label="External wrap draft result"]');
        await wrapRes.waitFor({ state: "visible" });
        assertContains(await wrapRes.innerText(), "22.5 m²", "External wrap area");

        // Live mutation: duct length 10 -> 15 m
        await fillExactLabel(sec1, "Length (m)", "15");
        await host.getByRole("button", { name: "Calculate duct draft", exact: true }).click();
        await ductRes.waitFor({ state: "visible" });
        assertContains(await ductRes.innerText(), "30 m²", "Mutated developed duct area");
        assertContains(await ductRes.innerText(), "188.4 kg", "Mutated sheet metal mass");

        // 2) HVAC 3D network coordination & velocity/pressure loss review
        const coord = host.locator('section[aria-label="HVAC network coordination"]');
        const startSample = coord.getByRole("button", { name: "Start with labelled sample network", exact: true });
        if (await startSample.count()) {
          await startSample.click();
        }
        await selectByLabel(coord, "Occupancy threshold", "commercial");
        await coord.getByRole("button", { name: "Review network and schedules", exact: true }).click();
        const coordRes = coord.locator('section[aria-label="HVAC coordination result"]');
        await coordRes.waitFor({ state: "visible" });
        assertContains(await coordRes.innerText(), "S-1", "Airflow run S-1");
        assertContains(await coordRes.innerText(), "AHU-1", "Equipment commissioning AHU-1");
        await coord.locator('section[aria-label="Pressure loss estimates"]').waitFor({ state: "visible" });

        // Warm Studio check on .hvac-preview (not #1e293b / rgb(30, 41, 59))
        const hvacPreview = coord.locator(".hvac-preview").first();
        await hvacPreview.waitFor({ state: "visible", timeout: 10_000 });
        const hvacBg = await hvacPreview.evaluate((el) => getComputedStyle(el).backgroundColor);
        assert(
          hvacBg !== "rgb(30, 41, 59)" && hvacBg !== "#1e293b",
          `Expected Warm Studio background on .hvac-preview (not #1e293b), got ${hvacBg}`
        );

        // 3) Heating & cooling loads + AS 1668.2 ventilation
        const loads = host.locator('section[aria-label="Heating and cooling loads"]');
        const weather = fieldsetByLegend(loads, "Weather input and air property");
        await fillOperand(weather, "Winter outdoor design temperature (C)", "6", "AIRAH DA09 Sydney Winter");
        await fillOperand(weather, "Summer outdoor design temperature (C)", "34", "AIRAH DA09 Sydney Summer");
        await fillOperand(weather, "Air heat capacity (J per litre per K)", "1.21", "AIRAH Fundamentals");

        await loads.getByRole("button", { name: "Add load zone", exact: true }).click();
        const z1 = fieldsetByLegend(loads, "Load zone 1");
        await fillExactLabel(z1, "Load zone 1 name", "OFFICE-L1");
        await fillOperand(z1, "Load zone 1 winter indoor (C)", "21", "NCC 2022 Section J5");
        await fillOperand(z1, "Load zone 1 summer indoor (C)", "24", "NCC 2022 Section J5");

        const el1 = fieldsetByLegend(z1, "Load zone 1 element 1");
        await fillExactLabel(el1, "Load zone 1 element 1 name", "Glazed Facade");
        await fillOperand(el1, "Load zone 1 element 1 area (m2)", "40", "A-201 Facade Schedule");
        await fillOperand(el1, "Load zone 1 element 1 U-value (W/m2K)", "2.5", "NCC 2022 J1.5 Glazing");

        await fillOperand(
          z1,
          "Load zone 1 ventilation (L/s, optional)",
          "100",
          "AS 1668.2:2024 Table A1 (10 L/s/p x 10)"
        );
        await fillOperand(z1, "Load zone 1 internal gains (W, optional)", "1500", "Lighting & Equipment Schedule");
        await fillOperand(z1, "Load zone 1 solar gains (W, optional)", "2200", "SHGC Calc M-04");

        await loads.getByRole("button", { name: "Calculate loads", exact: true }).click();
        const loadsRes = loads.locator('section[aria-label="Heating and cooling load result"]');
        await loadsRes.waitFor({ state: "visible" });
        const loadsTxt = await loadsRes.innerText();
        assertContains(loadsTxt, "OFFICE-L1", "Load zone name");
        assertContains(loadsTxt, "3315", "Heating total W");
        assertContains(loadsTxt, "5910", "Cooling total W");

        // Live mutation: ventilation 100 -> 150 L/s => cooling +605 W -> 6515 W
        await fillExactLabel(z1, "Load zone 1 ventilation (L/s, optional)", "150");
        await loads.getByRole("button", { name: "Calculate loads", exact: true }).click();
        await loadsRes.waitFor({ state: "visible" });
        assertContains(await loadsRes.innerText(), "6515", "Mutated cooling total W");

        const ov = await recordOverflow(dPage, desktopName, "hvac-worksheet");
        return { ductAreaM2: 30, ductMassKg: 188.4, heatingW: 3315, coolingInitialW: 5910, coolingUpdatedW: 6515, overflowPx: ov.overflowPx };
      }
    );

    // --- 5. FIRE PROTECTION WORKSHEET (AS 2118.1:2017 AU / AS 2419.1:2021 AU / AS 1670.1:2018 AU) ---
    await runStep(
      "FIR-WS-01",
      "fire",
      desktopName,
      "Fire worksheet: Sprinkler/hydrant zone coverage, AU design basis, OH2 demand vs supply, review fingerprint & live shortfall/staleness check",
      async () => {
        const host = await openIndustryWorksheet(dPage, "fire");

        // 1) Sprinkler & hydrant schedule (Zone 1 exists by default)
        const zone1 = fieldsetByLegend(host, "Zone 1");
        await fillExactLabel(zone1, "Zone", "Z-OH2-L1");
        await fillOperand(zone1, "Zone area (m2)", "216", "FP-101 Sprinkler Layout Rev A");
        await fillOperand(zone1, "Zone pipe length (m, optional)", "84.4", "FP-101 Pipe Takeoff");

        await host.getByRole("button", { name: "Add head", exact: true }).click();
        const h1 = fieldsetByLegend(host, "Head 1");
        await fillExactLabel(h1, "Head", "SH-01");
        await fillExactLabel(h1, "Head zone", "Z-OH2-L1");
        await fillOperand(h1, "Head coverage (m2)", "120", "AS 2118.1:2017 Table 5.4.2 OH2");

        await host.getByRole("button", { name: "Add head", exact: true }).click();
        const h2 = fieldsetByLegend(host, "Head 2");
        await fillExactLabel(h2, "Head", "SH-02");
        await fillExactLabel(h2, "Head zone", "Z-OH2-L1");
        await fillOperand(h2, "Head coverage (m2)", "108", "AS 2118.1:2017 Table 5.4.2 OH2");

        await host.getByRole("button", { name: "Add hydrant", exact: true }).click();
        const hyd1 = fieldsetByLegend(host, "Hydrant 1");
        await fillExactLabel(hyd1, "Hydrant", "HYD-01");
        await fillExactLabel(hyd1, "Hydrant zone", "Z-OH2-L1");

        // 2) Design basis (verify AU & NZ quick-presets, then set AS 2118.1 / AS 2419.1 / AS 1670.1 AU)
        const basisFs = fieldsetByLegend(host, "Design basis");
        const presetsGroup = basisFs.locator('[role="group"][aria-label="Fire design basis presets"]');
        await presetsGroup.getByRole("button", { name: /Apply New Zealand preset/i }).click();
        const nzRef = basisFs.locator('[data-jurisdiction-reference="NZ"]');
        await nzRef.waitFor({ state: "visible", timeout: 10_000 });
        const nzRefTxt = await nzRef.innerText();
        assertContains(nzRefTxt, "NZS 4541:2020", "Fire NZ preset reference");
        assertContains(nzRefTxt, "NZBC", "Fire NZ preset NZBC reference");
        assert(
          (await basisFs.getByLabel("Standard", { exact: true }).inputValue()).includes("NZS 4541"),
          "Fire NZ preset did not populate Standard field"
        );

        await presetsGroup.getByRole("button", { name: /Apply Australia preset/i }).click();
        const auRef = basisFs.locator('[data-jurisdiction-reference="AU"]');
        await auRef.waitFor({ state: "visible", timeout: 10_000 });
        assertContains(await auRef.innerText(), "AS 1670.1:2024", "Fire AU preset reference");
        assert(
          (await basisFs.getByLabel("Standard", { exact: true }).inputValue()).includes("AS 1670.1"),
          "Fire AU preset did not populate Standard field"
        );

        await fillExactLabel(basisFs, "Standard", "AS 2118.1 / AS 2419.1 / AS 1670.1");
        await fillExactLabel(basisFs, "Edition", "2017 / 2021 / 2018");
        await fillExactLabel(basisFs, "Jurisdiction", "Australia (NCC Volume One)");

        // 3) Sprinkler & hose demand (OH2: 5 mm/min x 144 m2 = 720 L/min = 12 L/s + 10 L/s hose = 22 L/s vs 25 L/s)
        const demandFs = fieldsetByLegend(host, "Sprinkler and hose demand");
        await fillOperand(demandFs, "Design density (mm/min)", "5", "AS 2118.1:2017 Table 2.1 OH2");
        await fillOperand(demandFs, "Area of operation (m2)", "144", "AS 2118.1:2017 Table 2.1 OH2");
        await fillOperand(demandFs, "Hose allowance (L/s, optional)", "10", "AS 2419.1:2021 Cl 2.3");
        await fillOperand(demandFs, "Available flow (L/s, optional)", "25", "Town Main Flow Test FT-2026");

        await host.getByRole("button", { name: "Calculate fire draft", exact: true }).click();
        const result = host.locator('[data-fire-result="true"]');
        await result.waitFor({ state: "visible" });
        assert((await host.locator('[data-fire-error="true"]').count()) === 0, "Unexpected fire calculation error");

        const schedTxt = await result.locator('[data-fire-section="sprinkler-hydrant"]').innerText();
        assertContains(schedTxt, "Z-OH2-L1", "Fire zone id");
        assertContains(schedTxt, "228", "Covered m2");
        assertContains(schedTxt, "Yes", "Zone covered");
        assertContains(schedTxt, "85", "Pipe order length");

        const demandTxt = await result.locator('[data-fire-section="demand"]').innerText();
        assertContains(demandTxt, "720 L/min (12 L/s)", "Sprinkler demand");
        assertContains(demandTxt, "22 L/s", "Total demand");
        assertContains(demandTxt, "Covers the demand", "Adequate water supply");
        assertContains(
          await result.locator('[data-fire-basis="true"]').innerText(),
          "AS 2118.1 / AS 2419.1 / AS 1670.1",
          "AU Design basis"
        );

        // 4) Record chartered engineer review
        const reviewFs = fieldsetByLegend(host, "Review");
        await fillExactLabel(reviewFs, "Reviewer (typed, not verified)", "A. Patel CPEng FIEAust");
        await fillExactLabel(reviewFs, "Review date", "2026-12-06");
        await reviewFs.getByRole("button", { name: "Record review of these figures", exact: true }).click();
        await host.locator('[data-fire-review-record="true"]').waitFor({ state: "visible" });
        assertContains(
          await result.locator('[data-fire-review="true"]').innerText(),
          "Reviewed by A. Patel CPEng FIEAust on 2026-12-06",
          "Fire review active"
        );

        // 5) Live mutation: drop available flow 25 -> 18 L/s => Short of the demand + Review out of date
        await fillExactLabel(demandFs, "Available flow (L/s, optional)", "18");
        await host.getByRole("button", { name: "Calculate fire draft", exact: true }).click();
        await result.waitFor({ state: "visible" });
        assertContains(await result.locator('[data-fire-section="demand"]').innerText(), "Short of the demand", "Supply shortfall");
        assertContains(await result.locator('[data-fire-review="true"]').innerText(), "Review out of date", "Review staleness detection");

        const ov = await recordOverflow(dPage, desktopName, "fire-worksheet");
        return { coveredM2: 228, sprinklerLpm: 720, totalDemandLs: 22, shortfallVerified: true, reviewStalenessVerified: true, overflowPx: ov.overflowPx };
      }
    );

    await desktopCtx.close();

    // =========================================================================
    // VIEWPORT 2: PHONE (390 x 844) — MULTI-VIEW RESPONSIVE & LIVE ACTION QA
    // =========================================================================
    const phoneVp = { width: 390, height: 844 };
    const phoneName = "phone-390x844";
    const { context: phoneCtx, page: pPage } = await bootPage(browser, phoneVp);

    await runStep("PHONE-STR-3D", "structural", phoneName, "Phone 390x844: Structural 3D & P-Delta live slider + SVG + 0px overflow", async () => {
      await openStructural3D(pPage);
      const rail = pPage.locator(".engineering-studio-rail").first();
      await setRangeSlider(rail, "Lateral Load H", 22);
      const kpis = await readStructuralKpis(pPage);
      assertClose(kpis.baseShearKn, 22, 0.01, "Phone H slider V");
      assert(kpis.m2KnM > 80, `Expected phone M2 > 80 kN·m after H=22, got ${kpis.m2KnM}`);
      await pPage.locator('[data-frame-diagrams="true"] svg').waitFor({ state: "visible" });
      const ov = await recordOverflow(pPage, phoneName, "structural-3d");
      return { kpis, overflowPx: ov.overflowPx };
    });

    for (const discipline of ["structural", "electrical", "plumbing", "hvac", "fire"]) {
      await runStep(
        `PHONE-WS-${discipline.toUpperCase()}`,
        discipline,
        phoneName,
        `Phone 390x844: Open ${discipline} worksheet & verify interactive layout + 0px horizontal overflow`,
        async () => {
          const host = await openIndustryWorksheet(pPage, discipline);
          let extra = {};
          if (discipline === "structural") {
            await host.locator('select[aria-label="Structural worksheet"]').selectOption("frame-analysis");
            const panel = host.locator('[data-frame-analysis-panel="true"]');
            await panel.getByRole("button", { name: "Run frame analysis", exact: true }).click();
            await panel.locator('[data-frame-analysis-result="true"]').waitFor({ state: "visible" });
            extra = { frameAnalysisVerifiedOnPhone: true };
          } else if (discipline === "fire") {
            const demandFs = fieldsetByLegend(host, "Sprinkler and hose demand");
            await fillOperand(demandFs, "Design density (mm/min)", "5", "AS 2118.1:2017 OH2");
            await fillOperand(demandFs, "Area of operation (m2)", "144", "AS 2118.1:2017 OH2");
            await host.getByRole("button", { name: "Calculate fire draft", exact: true }).click();
            const res = host.locator('[data-fire-result="true"]');
            await res.waitFor({ state: "visible" });
            assertContains(await res.innerText(), "720 L/min (12 L/s)", "Phone fire demand");
            extra = { fireDemandVerifiedOnPhone: true };
          }
          const ov = await recordOverflow(pPage, phoneName, `worksheet-${discipline}`);
          return { ...extra, overflowPx: ov.overflowPx };
        }
      );
    }

    await phoneCtx.close();
  } catch (fatal) {
    report.steps.push({
      id: "FATAL",
      discipline: "platform",
      viewport: "all",
      name: "Unhandled execution error",
      passed: false,
      durationMs: 0,
      error: fatal instanceof Error ? fatal.stack || fatal.message : String(fatal),
    });
    console.error("[FATAL]", fatal);
  } finally {
    if (browser) await browser.close().catch(() => {});

    report.summary.totalSteps = report.steps.length;
    report.summary.passedSteps = report.steps.filter((s) => s.passed).length;
    report.summary.failedSteps = report.steps.filter((s) => !s.passed).length;
    report.summary.consoleErrorCount = report.consoleErrors.length;
    report.summary.pageErrorCount = report.pageErrors.length;
    report.ok =
      report.summary.totalSteps > 0 &&
      report.summary.failedSteps === 0 &&
      report.summary.consoleErrorCount === 0 &&
      report.summary.pageErrorCount === 0 &&
      report.summary.maxOverflowPx === 0;

    mkdirSync(dirname(REPORT_PATH), { recursive: true });
    writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), "utf8");
    console.log(
      JSON.stringify(
        {
          reportPath: REPORT_PATH,
          ok: report.ok,
          summary: report.summary,
        },
        null,
        2
      )
    );
    process.exit(report.ok ? 0 : 1);
  }
}

main();
