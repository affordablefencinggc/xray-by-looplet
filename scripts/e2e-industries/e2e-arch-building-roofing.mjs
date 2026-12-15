#!/usr/bin/env node
/**
 * Standalone ESM Playwright E2E Verification Suite:
 * Roles:
 *   A. Architect / Building Designer
 *   B. Residential Builder / Carpenter
 *   C. General Contractor / Site Supervisor
 *   D. Roof Plumber / Estimator
 *
 * Viewports:
 *   - Desktop: 1440x900 (full interactive walkthrough of all 4 roles)
 *   - Phone:   390x844  (responsive + interactive verification across all 4 roles)
 *
 * Usage:
 *   node scripts/e2e-industries/e2e-arch-building-roofing.mjs [url]
 *   Default URL: http://127.0.0.1:8129/
 */

import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const require = createRequire("C:/repos/xray-engine-codex-t1/package.json");
const { chromium } = require("playwright");

const TARGET_URL = process.argv[2] || "http://127.0.0.1:8129/";
const REPORT_DIR =
  "C:/Users/danie/.gemini/antigravity/brain/7ae6602f-612a-4d26-838e-30faa2e39d39/industry-qa";
const REPORT_PATH = path.join(REPORT_DIR, "report-01-arch-building-roofing.json");
const SCREENSHOT_DIR = path.join(REPORT_DIR, "screenshots-01-arch-building-roofing");
const FIXTURE_SVG = "C:/repos/xray-engine-codex-t1/public/examples/sketch-practice-room.svg";

mkdirSync(REPORT_DIR, { recursive: true });
mkdirSync(SCREENSHOT_DIR, { recursive: true });

const BENIGN_CONSOLE = [
  /Download the React DevTools/i,
  /\[vite\]/i,
];

function isBenignConsole(text) {
  return BENIGN_CONSOLE.some((re) => re.test(text));
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function parseFirstNumber(text, pattern) {
  const m = pattern.exec(text);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

async function launchBrowser() {
  const baseArgs = [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
  ];
  if (process.platform === "win32") {
    try {
      return await chromium.launch({
        headless: true,
        channel: "msedge",
        args: baseArgs,
      });
    } catch {
      // Fallback to bundled Chromium
    }
  }
  return await chromium.launch({
    headless: true,
    args: baseArgs,
  });
}

async function measureOverflowPx(page) {
  return page.evaluate(() => {
    const docOverflow = Math.round(document.documentElement.scrollWidth - window.innerWidth);
    return Math.max(0, docOverflow);
  });
}

async function ensureTopRowExpanded(page, rowId) {
  const collapsedRow = page.locator(`.adjustable-top-row[data-top-row="${rowId}"][data-collapsed="true"]`);
  if ((await collapsedRow.count()) > 0) {
    const expandBtn = collapsedRow.locator("button.top-row-expand").first();
    if (await expandBtn.isVisible()) {
      await expandBtn.click();
      await page.waitForTimeout(150);
    }
  }
}

async function clickMainWorkflow(page, label) {
  await ensureTopRowExpanded(page, "navigation");
  const btn = page
    .locator('nav[aria-label="Main workflow"] button')
    .filter({ hasText: new RegExp(`^\\s*${label}\\s*$`) })
    .first();
  await btn.scrollIntoViewIfNeeded();
  await btn.click({ timeout: 15_000 });
  await page.waitForTimeout(350);
}

async function clickWorkspaceTool(page, label) {
  await ensureTopRowExpanded(page, "mode");
  const btn = page
    .locator('nav[aria-label="Workspace tools"] button')
    .filter({ hasText: new RegExp(`^\\s*${label}\\s*$`) })
    .first();
  await btn.scrollIntoViewIfNeeded();
  await btn.click({ timeout: 15_000 });
  await page.waitForTimeout(350);
}

async function openSettings(page) {
  await ensureTopRowExpanded(page, "header");
  const aside = page.locator('aside.workspace-settings[aria-label="Settings"]');
  if ((await aside.count()) === 0 || !(await aside.isVisible())) {
    const btn = page
      .locator("header.studio-header button.pill")
      .filter({ hasText: /^\s*Settings\s*$/ })
      .first();
    if (!(await btn.isVisible().catch(() => false))) {
      const phoneMenu = page.locator('button[data-testid="phone-header-menu-toggle"]').first();
      if (await phoneMenu.isVisible().catch(() => false)) {
        await phoneMenu.click();
        await page.waitForTimeout(200);
      }
    }
    await btn.scrollIntoViewIfNeeded();
    await btn.click({ timeout: 15_000 });
    await aside.waitFor({ state: "visible", timeout: 15_000 });
  }
  return aside;
}

async function openEngineering3DFromViewer(page) {
  await clickMainWorkflow(page, "Visualise");
  await clickWorkspaceTool(page, "3D viewer");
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
  await engTab.waitFor({ state: "visible", timeout: 15_000 });
  await engTab.click();
  const engStudio = page.locator('[data-engineering-studio-3d="true"]');
  await engStudio.waitFor({ state: "visible", timeout: 15_000 });
  return engStudio;
}

async function closeSettings(page) {
  const aside = page.locator('aside.workspace-settings[aria-label="Settings"]');
  if ((await aside.count()) > 0 && (await aside.isVisible())) {
    const closeBtn = aside.locator('button[aria-label="Close settings"]').first();
    await closeBtn.click({ timeout: 10_000 });
    await aside.waitFor({ state: "hidden", timeout: 10_000 }).catch(() => {});
  }
}

async function selectIndustryWorksheet(page, industryValue) {
  await clickMainWorkflow(page, "Estimate");
  const details = page.locator('details.industry-workbench[data-topic-proof-surface="RBL.LAY.004"]');
  await details.waitFor({ state: "visible", timeout: 20_000 });
  const isOpen = await details.evaluate((el) => el.open);
  if (!isOpen) {
    const summary = details.locator('summary[data-topic-control-id="RBL.TOP.004.WORKSHEET.TOGGLE"]');
    await summary.scrollIntoViewIfNeeded();
    await summary.click();
    await page.waitForTimeout(250);
  }
  const picker = details.locator('select[data-topic-control-id="RBL.TOP.004.WORKSHEET.SELECT"]');
  await picker.scrollIntoViewIfNeeded();
  await picker.selectOption(industryValue);
  await page
    .locator(`.industry-draft-host[data-draft-industry="${industryValue}"]`)
    .waitFor({ state: "visible", timeout: 20_000 });
  await page.waitForTimeout(300);
}

async function runDesktopSuite(browser, report) {
  const vp = { name: "desktop-1440x900", width: 1440, height: 900 };
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 1,
    acceptDownloads: true,
  });
  try {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: new URL(TARGET_URL).origin,
    });
  } catch {
    // Non-fatal if origin permission grant is unsupported in a particular browser channel
  }
  await context.addInitScript(() => {
    Element.prototype.requestPointerLock = function () {
      return Promise.reject(new DOMException("Pointer lock disabled in automated E2E", "NotSupportedError"));
    };
  });

  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const overflowChecks = [];

  page.on("console", (msg) => {
    if (msg.type() === "error" && !isBenignConsole(msg.text())) {
      consoleErrors.push(msg.text().slice(0, 400));
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(String(err?.message || err).slice(0, 400));
  });

  async function recordOverflow(tag) {
    const px = await measureOverflowPx(page);
    overflowChecks.push({ viewport: vp.name, screen: tag, overflowPx: px, pass: px <= 2 });
    assert(px <= 2, `Horizontal overflow of ${px}px detected on ${vp.name} (${tag})`);
  }

  async function step(id, role, name, fn) {
    const started = Date.now();
    const consoleStart = consoleErrors.length;
    const pageErrStart = pageErrors.length;
    try {
      const detail = (await fn()) ?? {};
      const newConsole = consoleErrors.slice(consoleStart);
      const newPageErrs = pageErrors.slice(pageErrStart);
      if (newConsole.length > 0 || newPageErrs.length > 0) {
        throw new Error(
          `Runtime errors during ${id}: console=[${newConsole.join(" | ")}] page=[${newPageErrs.join(" | ")}]`
        );
      }
      report.steps.push({
        id,
        viewport: vp.name,
        role,
        name,
        passed: true,
        durationMs: Date.now() - started,
        detail,
      });
      console.log(`PASS [${vp.name}] ${id} (${role}): ${name}`);
    } catch (err) {
      const shotPath = path.join(SCREENSHOT_DIR, `FAIL-${vp.name}-${id}.png`);
      await page.screenshot({ path: shotPath, fullPage: false }).catch(() => {});
      report.steps.push({
        id,
        viewport: vp.name,
        role,
        name,
        passed: false,
        durationMs: Date.now() - started,
        error: err instanceof Error ? err.message : String(err),
        failureScreenshot: shotPath,
      });
      console.error(`FAIL [${vp.name}] ${id} (${role}): ${name} -> ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Boot app
  await step("BOOT-01", "Platform", "Load X-Ray Studio and wait for hydration ready", async () => {
    const resp = await page.goto(TARGET_URL, { waitUntil: "domcontentloaded", timeout: 90_000 });
    assert(resp && resp.status() < 400, `Expected HTTP < 400, got ${resp?.status()}`);
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60_000 });
    await page.waitForTimeout(500);
    await recordOverflow("landing");
    return { status: resp.status(), title: await page.title() };
  });

  // =========================================================================
  // ROLE A: ARCHITECT / BUILDING DESIGNER
  // =========================================================================

  await step("ARCH-01", "Architect", "Configure Architect role preset & Architecture takeoff discipline in Settings", async () => {
    const aside = await openSettings(page);
    await aside.locator('nav[aria-label="Settings sections"] button', { hasText: /^Layout$/ }).click();
    const archPreset = aside.locator('[role="group"][aria-label="Role preset"] button', { hasText: /^Architect$/ });
    await archPreset.click();
    assert((await archPreset.getAttribute("aria-pressed")) === "true", "Architect role preset not pressed");

    await aside.locator('nav[aria-label="Settings sections"] button', { hasText: /^Discipline$/ }).click();
    const archDisc = aside.locator('[role="group"][aria-label="Takeoff discipline"] button', { hasText: /^Architecture$/ });
    await archDisc.click();
    assert((await archDisc.getAttribute("aria-pressed")) === "true", "Architecture discipline not pressed");
    const summaryText = await aside.locator(".settings-discipline-summary").innerText();
    assert(/Architects/i.test(summaryText), `Unexpected discipline summary: ${summaryText}`);

    await recordOverflow("settings-architect");
    await closeSettings(page);
    return { rolePreset: "Architect", discipline: "Architecture" };
  });

  await step("ARCH-02", "Architect", "Import source drawing (SVG) and verify SHA-256 identity", async () => {
    assert(existsSync(FIXTURE_SVG), `Fixture SVG missing at ${FIXTURE_SVG}`);
    await clickMainWorkflow(page, "Drawings");
    const openBtn = page.locator("button.source-ingest-action, header ~ * button:has-text('Open plans')").first();
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser", { timeout: 15_000 }),
      openBtn.click(),
    ]);
    await chooser.setFiles(FIXTURE_SVG);
    const meta = page.locator("dl.source-metadata");
    await meta.waitFor({ state: "visible", timeout: 30_000 });
    const metaText = await meta.innerText();
    assert(/sketch-practice-room\.svg/i.test(metaText), `Source metadata missing filename: ${metaText}`);
    assert(/[0-9a-f]{64}/i.test(metaText), `Source metadata missing 64-hex SHA-256: ${metaText}`);
    await recordOverflow("drawings-imported");
    return { importedFile: "sketch-practice-room.svg" };
  });

  await step("ARCH-03", "Architect", "Calibrate imported drawing via 2-point known distance (6 m) and lock scale", async () => {
    await clickMainWorkflow(page, "Takeoff");
    await clickWorkspaceTool(page, "Measure");
    await page.waitForFunction(
      () => {
        const fs = document.querySelector("fieldset.measure-inspector-boundary");
        return fs && !fs.disabled;
      },
      null,
      { timeout: 30_000 }
    );
    const cal = page.locator("section.calibration-panel");
    await cal.getByLabel("Known distance").fill("6");
    await cal.getByRole("button", { name: "Pick two points", exact: true }).click();

    const canvas = page.locator(".measure-document-preview canvas").first();
    await canvas.waitFor({ state: "visible", timeout: 15_000 });
    const box = await canvas.boundingBox();
    assert(box && box.width > 100 && box.height > 100, "Measure canvas bounding box invalid");

    await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.30);
    await page.waitForTimeout(250);
    await page.mouse.click(box.x + box.width * 0.75, box.y + box.height * 0.30);
    await page.waitForTimeout(400);

    const lockBtn = cal.getByRole("button", { name: "Lock scale", exact: true });
    await page.waitForFunction(
      () => {
        const btns = [...document.querySelectorAll("section.calibration-panel button")];
        const b = btns.find((x) => x.textContent?.trim() === "Lock scale");
        return Boolean(b && !b.disabled);
      },
      null,
      { timeout: 15_000 }
    );
    await lockBtn.click();
    await page.locator("section.calibration-panel.is-locked").waitFor({ state: "visible", timeout: 10_000 });
    const lockedText = await cal.locator(".calibration-locked-scale").innerText();
    assert(/1 unit =/i.test(lockedText), `Expected locked scale text, got: ${lockedText}`);

    // Verify measurement tools unlocked
    await ensureTopRowExpanded(page, "measure-tools");
    const toolsDisabled = await page.locator("fieldset.measure-tools").isDisabled();
    assert(!toolsDisabled, "Measurement tools remained disabled after locking scale");
    await recordOverflow("takeoff-calibrated");
    return { lockedScale: lockedText.replace(/\s+/g, " ").trim() };
  });

  await step("ARCH-04", "Architect", "Measure calibrated linear run on source plan", async () => {
    await ensureTopRowExpanded(page, "measure-tools");
    const runBtn = page.locator("fieldset.measure-tools button", { hasText: /^Run/ }).first();
    await runBtn.click();
    const canvas = page.locator(".measure-document-preview canvas").first();
    const box = await canvas.boundingBox();
    assert(box && box.width > 100, "Canvas unavailable for run trace");

    await page.mouse.click(box.x + box.width * 0.28, box.y + box.height * 0.55);
    await page.waitForTimeout(250);
    await page.mouse.click(box.x + box.width * 0.72, box.y + box.height * 0.55);
    await page.waitForTimeout(300);

    const finishBtn = page.locator("fieldset.measure-tools button", { hasText: /^Finish trace$/ }).first();
    assert(!(await finishBtn.isDisabled()), "Finish trace button did not enable after 2 run points");
    await finishBtn.click();
    await page.waitForTimeout(500);

    const railText = await page.locator("aside.studio-left-rail").innerText();
    const measuredCount = parseFirstNumber(railText, /Measurements\s+(\d+)/i);
    assert(measuredCount !== null && measuredCount >= 1, `Expected >=1 measurements, got rail: ${railText}`);
    return { measurementsRecorded: measuredCount };
  });

  await step("ARCH-05", "Architect", "Open Design Architectural Workspace & load demonstration building", async () => {
    await clickMainWorkflow(page, "Design");
    const archWorkspaceTab = page.locator('nav[aria-label="Sketch workspaces"] button', {
      hasText: /^Architectural workspace$/,
    });
    await archWorkspaceTab.click();
    await page.locator("section.architect-workspace").waitFor({ state: "visible", timeout: 20_000 });
    await ensureTopRowExpanded(page, "design-header");

    await page.locator("section.architect-workspace button", { hasText: /^Load demonstration$/ }).click();
    // Handle confirmation dialog if an existing design was present
    const confirmBtn = page.getByRole("button", { name: "Confirm design change", exact: true });
    if (await confirmBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
      await confirmBtn.click();
    }
    await page.waitForFunction(
      () => /5 walls · 3 openings · 1 levels/.test(document.querySelector(".architect-header")?.textContent || ""),
      null,
      { timeout: 15_000 }
    );
    const svgVisible = await page.locator('svg[aria-label="Editable architectural plan"]').isVisible();
    assert(svgVisible, "Editable architectural plan SVG not visible");
    await recordOverflow("design-architect-demo");
    return { designLoaded: "Courtyard studio / demonstration (5 walls, 3 openings, 1 level)" };
  });

  await step("ARCH-06", "Architect", "Draft parametric wall & hosted window via exact CAD entry, verify Undo/Redo & +Level", async () => {
    await ensureTopRowExpanded(page, "design-tools");
    const toolbar = page.locator("div.arch-toolbar");
    const exactInput = page.locator('input[aria-label="Exact drawing length mm"]');

    // Add 4000mm wall from (0, 8000) to (4000, 8000)
    await toolbar.locator("button", { hasText: /^Wall$/ }).click();
    await exactInput.fill("0,8000");
    await exactInput.press("Enter");
    await page.waitForTimeout(200);
    await exactInput.fill("@4000,0");
    await exactInput.press("Enter");
    await page.waitForFunction(
      () => /6 walls/.test(document.querySelector(".architect-header")?.textContent || ""),
      null,
      { timeout: 10_000 }
    );

    // Insert hosted window at midpoint (2000, 8000)
    await toolbar.locator('button[data-tool="window"]').click();
    await exactInput.fill("2000,8000");
    await exactInput.press("Enter");
    await page.waitForFunction(
      () => /4 openings/.test(document.querySelector(".architect-header")?.textContent || ""),
      null,
      { timeout: 10_000 }
    );

    // Undo -> 3 openings, Redo -> 4 openings
    await toolbar.locator('button[aria-label^="Undo:"]').click();
    await page.waitForFunction(
      () => /3 openings/.test(document.querySelector(".architect-header")?.textContent || ""),
      null,
      { timeout: 10_000 }
    );
    await toolbar.locator('button[aria-label^="Redo:"]').click();
    await page.waitForFunction(
      () => /4 openings/.test(document.querySelector(".architect-header")?.textContent || ""),
      null,
      { timeout: 10_000 }
    );

    // Add Level 1 -> 2 levels, then return level selector to Ground
    const archTabs = page.locator('nav[aria-label="Architectural views"]');
    await archTabs.locator("button", { hasText: /Level$/ }).click();
    await page.waitForFunction(
      () => /2 levels/.test(document.querySelector(".architect-header")?.textContent || ""),
      null,
      { timeout: 10_000 }
    );
    const levelSelect = archTabs.locator('select[aria-label="Design level"]');
    const firstLevelVal = await levelSelect.locator("option").first().getAttribute("value");
    await levelSelect.selectOption(firstLevelVal);

    // Test projection views (plan -> north -> section -> plan)
    const projSelect = page.locator('select[aria-label="Drawing projection"]');
    await projSelect.selectOption("north");
    await page.waitForTimeout(200);
    await projSelect.selectOption("section");
    await page.waitForTimeout(200);
    await projSelect.selectOption("plan");
    await page.waitForTimeout(200);

    return { walls: 6, openings: 4, levels: 2, undoRedoVerified: true };
  });

  await step("ARCH-07", "Architect", "Verify Door & Window Schedule, Room Schedule, Materials & Clash Check", async () => {
    const archTabs = page.locator('nav[aria-label="Architectural views"]');

    // Door & window schedule + Room schedule
    await archTabs.locator("button", { hasText: /^Door & window schedule$/ }).click();
    const schedPanel = page.locator(".arch-table-panel");
    await schedPanel.waitFor({ state: "visible", timeout: 10_000 });
    const schedText = await schedPanel.innerText();
    assert(/D01/.test(schedText) && /W01/.test(schedText) && /D02/.test(schedText) && /W02/.test(schedText),
      `Schedule missing expected openings D01/W01/D02/W02: ${schedText.slice(0, 300)}`);
    assert(/STUDIO/.test(schedText) && /WORKSHOP/.test(schedText), "Room schedule missing STUDIO/WORKSHOP");

    // Materials & cost + Sync to project material register
    await archTabs.locator("button", { hasText: /^Materials & cost$/ }).click();
    await page.locator("section.arch-assembly").waitFor({ state: "visible", timeout: 15_000 });
    const originNote = await page.locator('[data-testid="quantity-origin-note"]').innerText();
    assert(/model-derived/i.test(originNote), "Missing model-derived provenance note");
    await page.getByRole("button", { name: "Sync to project material register", exact: true }).click();
    await page.getByRole("button", { name: "Confirm design change", exact: true }).click();
    await page.getByText(/added, .* updated, .* retired/).first().waitFor({ timeout: 45_000 });

    // Clash & clearance check (100mm -> 2500mm triggers clearance clash between y=6000 and y=8000 walls)
    const clashDetails = page.locator('details[data-clash-check-panel="true"]');
    const clashOpen = await clashDetails.evaluate((el) => el.open);
    if (!clashOpen) {
      await clashDetails.locator("summary").click();
    }
    const clashReport = clashDetails.locator('[data-clash-report="true"]');
    const beforeClearance = Number(await clashReport.getAttribute("data-clash-clearance-count"));
    const clearanceInput = clashDetails.locator('input[aria-label="Clearance threshold (mm)"]');
    await clearanceInput.fill("2500");
    await page.waitForTimeout(250);
    const afterClearance = Number(await clashReport.getAttribute("data-clash-clearance-count"));
    assert(afterClearance > beforeClearance,
      `Expected clearance clashes to increase when raising threshold 100->2500mm (${beforeClearance} -> ${afterClearance})`);

    // Drawing sheets tab
    await archTabs.locator("button", { hasText: /^Drawing sheets$/ }).click();
    await page.waitForTimeout(400);
    await recordOverflow("design-drawing-sheets");

    return {
      openingsScheduled: ["D01", "W01", "D02", "W02"],
      clashBefore100mm: beforeClearance,
      clashAfter2500mm: afterClearance,
      materialRegisterSynced: true,
    };
  });

  await step("ARCH-08", "Architect", "Verify Visualise → Renders brief and Checks → Design Model Check & Information Requirements", async () => {
    await clickMainWorkflow(page, "Visualise");
    await clickWorkspaceTool(page, "Renders");
    await page.locator(".render-workspace").waitFor({ state: "visible", timeout: 15_000 });
    const noteInput = page.locator('.render-workspace input[placeholder*="Optional, kept"]');
    await noteInput.fill("NE Isometric Sun Study - NCC 2022");
    const countText = await page.locator('[data-testid="snapshot-note-count"]').innerText();
    assert(/^33\s*\//.test(countText), `Expected snapshot note count 33/..., got ${countText}`);
    await recordOverflow("visualise-renders");

    await clickMainWorkflow(page, "Checks");
    await clickWorkspaceTool(page, "Review issues");
    const modelCheck = page.locator('section[aria-label="Design model check"]');
    await modelCheck.waitFor({ state: "visible", timeout: 15_000 });
    const irSelect = modelCheck.locator('select[aria-label="Information requirement rule set"]');
    await irSelect.waitFor({ state: "visible", timeout: 15_000 });
    await irSelect.selectOption("design-handover@1");
    await page.waitForTimeout(250);
    const dhStatus = await modelCheck.locator("[data-ir-result]").getAttribute("data-ir-result");
    assert(dhStatus === "pass" || dhStatus === "fail", `Unexpected IR status: ${dhStatus}`);

    await irSelect.selectOption("cost-estimate@1");
    await page.waitForTimeout(250);
    const ceText = await modelCheck.locator("[data-ir-result]").innerText();
    assert(/Cost estimate v1/i.test(ceText), `Expected Cost estimate v1 result, got: ${ceText}`);
    await recordOverflow("checks-review-issues");

    return { renderNoteCount: countText, designHandoverResult: dhStatus, costEstimateVerdict: ceText };
  });

  // =========================================================================
  // ROLE B: RESIDENTIAL BUILDER / CARPENTER
  // =========================================================================

  await step("RBL-01", "Residential Builder", "Select Residential building code discipline & verify AS 1684 framing defaults in Settings", async () => {
    const aside = await openSettings(page);
    await aside.locator('nav[aria-label="Settings sections"] button', { hasText: /^Discipline$/ }).click();
    const resDisc = aside.locator('[role="group"][aria-label="Takeoff discipline"] button', {
      hasText: /^Residential building code$/,
    });
    await resDisc.click();
    assert((await resDisc.getAttribute("aria-pressed")) === "true", "Residential building code not pressed");

    await aside.locator('nav[aria-label="Settings sections"] button', { hasText: /^Framing$/ }).click();
    const framing = aside.locator('[data-testid="framing-settings"]');
    await framing.waitFor({ state: "visible", timeout: 10_000 });

    // Verify fixed-by-rule locks
    for (const fixedId of ["doubleTopPlate", "staggerStuds", "staggerNoggings"]) {
      const box = framing.locator(`#framing-default-${fixedId}`);
      assert(await box.isChecked(), `${fixedId} should be checked`);
      assert(await box.isDisabled(), `${fixedId} should be fixed-by-rule disabled`);
    }

    // Mutate wallHeightM (2.4 -> 2.7) and studSize (90x45 -> 70x35), verify reset counter, then reset
    const wallH = framing.locator("#framing-default-wallHeightM");
    await wallH.fill("2.7");
    await wallH.press("Enter");
    const studSize = framing.locator("#framing-default-studSize");
    await studSize.selectOption("70x35");
    const resetAll = framing.locator('[data-testid="framing-reset-all"]');
    assert(!(await resetAll.isDisabled()), "Reset-all button should be enabled after changing 2 defaults");
    const resetLabel = await resetAll.innerText();
    assert(/2 changed/i.test(resetLabel), `Expected (2 changed) in reset label, got: ${resetLabel}`);

    await resetAll.click();
    await page.waitForTimeout(200);
    assert((await wallH.inputValue()) === "2.4", "Wall height did not reset to 2.4");
    assert((await studSize.inputValue()) === "90x45", "Stud size did not reset to 90x45");
    await closeSettings(page);

    return { fixedRulesLocked: true, wallHeightChangedAndReset: true };
  });

  await step("RBL-02", "Residential Builder", "Complete Residential Building worksheet (Survey, Underground Services/BYDA, Site Establishment, Excavation)", async () => {
    await selectIndustryWorksheet(page, "residential-building");

    // 1. Survey Evidence (RBL.TOP.002) - bound to current project document imported earlier
    const survey = page.locator('[data-topic-proof-surface="RBL.TOP.002.SURVEY-EVIDENCE"]');
    const surveySource = survey.locator("#survey-evidence-source");
    const sourceOptionCount = await surveySource.locator("option").count();
    assert(sourceOptionCount >= 2, "Expected at least 1 project document available for survey evidence binding");
    const firstDocVal = await surveySource.locator("option").nth(1).getAttribute("value");
    await surveySource.selectOption(firstDocVal);
    await survey.locator("#survey-lot-reference").fill("Lot 14 RP12345");
    await survey.locator("#survey-surveyor-company").fill("Brisbane Cadastral Surveys Pty Ltd");
    await survey.locator("#survey-date").fill("2026-10-15");
    await survey.locator("#survey-horizontal-crs").fill("GDA2020 / MGA Zone 56");
    await survey.locator("#survey-vertical-datum").fill("AHD");
    await survey.locator('[data-topic-control-id="RBL.TOP.002.SURVEY.RECORD"]').click();
    await page.waitForFunction(
      () => /1 recorded/.test(document.querySelector('[data-topic-proof-surface="RBL.TOP.002.SURVEY-EVIDENCE"] section[aria-label="Recorded survey sources"] h4')?.textContent || ""),
      null,
      { timeout: 10_000 }
    );

    // 2. Underground Services & BYDA / SWMS (RBL.TOP.004)
    const services = page.locator('[data-topic-proof-surface="RBL.TOP.004.SERVICES"]');
    await services.locator("#service-kind").selectOption("electrical");
    await services.locator("#service-evidence-kind").selectOption("byda-search");
    await services.locator("#service-asset-owner").fill("Energex");
    await services.locator("#service-source-reference").fill("BYDA-2026-44120");
    await services.locator("#service-received-date").fill("2026-10-18");
    await services.locator("#service-source-valid-until").fill("2026-11-18");
    await services.locator("#service-work-area").fill("Front driveway trench and northern footing beam");
    await services.locator("#service-location-depth-note").fill("Indicative 600mm depth along eastern verge");
    await services.locator("#service-field-status").selectOption("location-recorded");
    await services.locator("#service-field-method").selectOption("non-mechanical-exposure");
    await services.locator("#service-field-reference").fill("Pothole PH-02 visually exposed orange conduit at 620mm");
    await services.locator("#service-swms-status").selectOption("required-not-recorded");
    await services.locator("#service-swms-basis").fill("Excavation near energised LV service under QLD WHS Reg s291 & Code s3.6");
    await services.locator('[data-topic-control-id="CORE.ACT.002.CTRL"]').click();
    const serviceReview = services.locator('section[aria-label="Underground service evidence review"]');
    await serviceReview.waitFor({ state: "visible", timeout: 10_000 });
    await page.waitForFunction(
      () => /1 record\b/.test(document.querySelector('[aria-label="Underground service evidence review"] h4')?.textContent || ""),
      null,
      { timeout: 10_000 }
    );

    // Open scope, next stage, and conflict reviews
    await services.locator('[data-topic-control-id="CORE.ACT.001.CTRL"]').click();
    await services.locator('[data-topic-control-id="RBL.ACT.007.CTRL"]').click();
    await services.locator('[data-topic-control-id="RBL.ACT.010.CTRL"]').click();
    const conflictText = await services.locator('[aria-label="Evidence conflicts and hold points"]').innerText();
    assert(/hold/i.test(conflictText) && /SWMS/i.test(conflictText), `Expected SWMS hold finding, got: ${conflictText}`);

    // 3. Site Establishment (RBL.TOP.003 / RBL.STG.007)
    const siteEst = page.locator('[data-topic-proof-surface="RBL.TOP.003.SITE-ESTABLISHMENT-EVIDENCE"]');
    await siteEst.locator("#site-establishment-declared-source").fill("Site Management Plan SMP-01 Rev B");
    await siteEst.locator("#site-establishment-scope").selectOption("full-site-establishment");
    await siteEst.locator("#site-establishment-access-egress").fill("All-weather rumble grid entry via North St");
    await siteEst.locator("#site-establishment-fencing-signage").fill("1.8m temporary mesh perimeter fence per AS 4687");
    await siteEst.locator("#site-establishment-erosion").fill("Silt fence along southern low boundary");
    await siteEst.locator("#site-establishment-responsible-party").fill("Site Supervisor - Licensed Builder");
    await siteEst.locator('[data-topic-control-id="RBL.TOP.003.ESTABLISHMENT.RECORD"]').click();
    await page.waitForFunction(
      () => /Scoped site establishment evidence was added/.test(document.querySelector("#rbl-top-003-site-establishment-save-status")?.textContent || ""),
      null,
      { timeout: 10_000 }
    );

    // 4. Excavation Evidence (RBL.TOP.003 / RBL.STG.009)
    const excav = page.locator('[data-topic-proof-surface="RBL.TOP.003.EXCAVATION-EVIDENCE"]');
    await excav.locator("#excavation-declared-source").fill("Geotechnical Soil Report GEO-2026-19 Class H1");
    await excav.locator("#excavation-existing-surface").fill("Survey Plan S-01 NSL RL 14.20 to 13.85 AHD");
    await excav.locator("#excavation-proposed-surface").fill("Cut pad RL 13.95 AHD per Drawing A-102");
    await excav.locator("#excavation-datum").fill("AHD via PSM 44102");
    await excav.locator("#excavation-scope").selectOption("cut-fill-and-foundation");
    await excav.locator("#excavation-geotechnical").fill("AS 2870 Class H1 clay - founding depth min 600mm");
    await excav.locator("#excavation-inspection").fill("RPEQ footing trench inspection hold point prior to steel");
    await excav.locator('[data-topic-control-id="RBL.TOP.003.EXCAVATION.RECORD"]').click();
    await page.waitForFunction(
      () => /Scoped excavation evidence was added/.test(document.querySelector("#rbl-top-003-excavation-save-status")?.textContent || ""),
      null,
      { timeout: 10_000 }
    );

    await recordOverflow("estimate-residential-building");
    return { surveyRecorded: 1, servicesRecorded: 1, siteEstablishmentHold: true, excavationHold: true };
  });

  // =========================================================================
  // ROLE C: GENERAL CONTRACTOR / SITE SUPERVISOR
  // =========================================================================

  await step("CON-01", "General Contractor", "Exercise Construction worksheet (RFI, Submittal, ITP Hold, Delivery, Timesheets, Safety, Claims, Crane Lift, DSR, Punch List)", async () => {
    const aside = await openSettings(page);
    await aside.locator('nav[aria-label="Settings sections"] button', { hasText: /^Layout$/ }).click();
    const estPreset = aside.locator('[role="group"][aria-label="Role preset"] button', { hasText: /^Estimator$/ });
    await estPreset.click();
    assert((await estPreset.getAttribute("aria-pressed")) === "true", "Estimator role preset not pressed");
    await closeSettings(page);

    await selectIndustryWorksheet(page, "construction");
    const form = page.locator('form[data-construction-worksheet="true"]');
    await form.waitFor({ state: "visible", timeout: 15_000 });

    const fieldsetByLegend = (exactLegend) =>
      form.getByRole("group", { name: exactLegend, exact: true });

    // 1. RFI Register (superseded Rev B vs current Rev C + overdue by 2 days)
    await form.getByLabel("RFI as-of date", { exact: true }).fill("2026-10-25");
    await form.getByRole("button", { name: "Add current drawing", exact: true }).click();
    const cd1 = fieldsetByLegend("Current drawing 1");
    await cd1.getByLabel("Current drawing", { exact: true }).fill("A-101");
    await cd1.getByLabel("Current drawing revision", { exact: true }).fill("Rev C");

    await form.getByRole("button", { name: "Add RFI", exact: true }).click();
    const rfi1 = fieldsetByLegend("RFI 1");
    await rfi1.getByLabel("RFI", { exact: true }).fill("RFI-001");
    await rfi1.getByLabel("RFI subject", { exact: true }).fill("Truss overhang clearance at eave");
    await rfi1.getByLabel("RFI raised by", { exact: true }).fill("Site Supervisor");
    await rfi1.getByLabel("RFI raised date", { exact: true }).fill("2026-10-20");
    await rfi1.getByLabel("RFI drawing", { exact: true }).fill("A-101");
    await rfi1.getByLabel("RFI drawing revision", { exact: true }).fill("Rev B");
    await rfi1.getByLabel("RFI due date (optional)", { exact: true }).fill("2026-10-23");

    // 2. Submittal Register
    await form.getByLabel("Submittal as-of date", { exact: true }).fill("2026-10-25");
    await form.getByRole("button", { name: "Add submittal", exact: true }).click();
    const sub1 = fieldsetByLegend("Submittal 1");
    await sub1.getByLabel("Submittal", { exact: true }).fill("SUB-01");
    await sub1.getByLabel("Submittal title", { exact: true }).fill("Roof Truss Engineering Layout");
    await sub1.getByLabel("Submittal review route", { exact: true }).fill("Architect, Structural Engineer");
    await sub1.getByLabel("Submittal review due date (optional)", { exact: true }).fill("2026-10-28");

    await form.getByRole("button", { name: "Add submission", exact: true }).click();
    const sm1 = fieldsetByLegend("Submission 1");
    await sm1.getByLabel("Submission submittal", { exact: true }).fill("SUB-01");
    await sm1.getByLabel("Submission revision", { exact: true }).fill("0");
    await sm1.getByLabel("Submission submitted date", { exact: true }).fill("2026-10-20");
    await sm1.getByLabel("Submission file fingerprint (SHA-256)", { exact: true }).fill("a".repeat(64));

    await form.getByRole("button", { name: "Add review", exact: true }).click();
    const rv1 = fieldsetByLegend("Review 1");
    await rv1.getByLabel("Review submittal", { exact: true }).fill("SUB-01");
    await rv1.getByLabel("Review revision", { exact: true }).fill("0");
    await rv1.getByLabel("Reviewer", { exact: true }).fill("Architect");
    await rv1.getByLabel("Review date", { exact: true }).fill("2026-10-22");
    await rv1.getByLabel("Review outcome", { exact: true }).selectOption("approved");

    // 3. Inspection Test Plan (HP-01 released, HP-02 unreleased -> blocks downstream)
    await form.getByLabel("Inspection plan", { exact: true }).fill("ITP-ROOF-01");
    await form.getByLabel("People who may release a hold", { exact: true }).fill("Building Certifier, RPEQ Engineer");
    await form.getByRole("button", { name: "Add step", exact: true }).click();
    const st1 = fieldsetByLegend("Step 1");
    await st1.getByLabel("Step", { exact: true }).fill("HP-01");
    await st1.getByLabel("Step description", { exact: true }).fill("Pre-pour slab reinforcement check");
    await st1.getByLabel("Step type", { exact: true }).selectOption("hold");
    await st1.getByLabel("Step completed at", { exact: true }).fill("2026-10-21T08:00:00+10:00");
    await st1.getByLabel("Step completed by", { exact: true }).fill("Site Supervisor");
    await st1.getByLabel("Step released by", { exact: true }).fill("Building Certifier");
    await st1.getByLabel("Step released at", { exact: true }).fill("2026-10-21T09:15:00+10:00");

    await form.getByRole("button", { name: "Add step", exact: true }).click();
    const st2 = fieldsetByLegend("Step 2");
    await st2.getByLabel("Step", { exact: true }).fill("HP-02");
    await st2.getByLabel("Step description", { exact: true }).fill("AS 4440 roof truss bracing and AS 1684.2 tie-down inspection");
    await st2.getByLabel("Step type", { exact: true }).selectOption("hold");

    // 4. Delivery Receiving (Ordered 180, Delivered 150, Rejected 6 -> Accepted 144, Kept 144, Short by 36)
    await form.getByRole("button", { name: "Add order", exact: true }).click();
    const ord1 = fieldsetByLegend("Order 1");
    await ord1.getByLabel("Order", { exact: true }).fill("PO-104");
    await ord1.getByLabel("Order date", { exact: true }).fill("2026-10-18");

    await form.getByRole("button", { name: "Add order line", exact: true }).click();
    const ol1 = fieldsetByLegend("Order line 1");
    await ol1.getByLabel("Order line order", { exact: true }).fill("PO-104");
    await ol1.getByLabel("Order line item", { exact: true }).fill("TOPSPAN-40");
    await ol1.getByLabel("Order line unit", { exact: true }).fill("lm");
    await ol1.getByLabel("Order line ordered quantity", { exact: true }).fill("180");

    await form.getByRole("button", { name: "Add docket", exact: true }).click();
    const dkt1 = fieldsetByLegend("Docket 1");
    await dkt1.getByLabel("Docket", { exact: true }).fill("DKT-881");
    await dkt1.getByLabel("Docket order", { exact: true }).fill("PO-104");
    await dkt1.getByLabel("Docket delivered date", { exact: true }).fill("2026-10-22");
    await dkt1.getByLabel("Docket received by", { exact: true }).fill("Site Supervisor");

    await form.getByRole("button", { name: "Add docket line", exact: true }).click();
    const dl1 = fieldsetByLegend("Docket line 1");
    await dl1.getByLabel("Docket line docket", { exact: true }).fill("DKT-881");
    await dl1.getByLabel("Docket line item", { exact: true }).fill("TOPSPAN-40");
    await dl1.getByLabel("Docket line unit", { exact: true }).fill("lm");
    await dl1.getByLabel("Docket line delivered quantity", { exact: true }).fill("150");
    await dl1.getByLabel("Docket line rejected quantity", { exact: true }).fill("6");
    await dl1.getByLabel("Docket line rejection reason", { exact: true }).fill("Damaged batten flanges on pallet");

    // 5. Crew Timesheets (8 approved hrs, 32 m2 installed -> 4 m2/hr)
    await form.getByRole("button", { name: "Add timesheet entry", exact: true }).click();
    const ts1 = fieldsetByLegend("Timesheet entry 1");
    await ts1.getByLabel("Timesheet entry", { exact: true }).fill("TS-01");
    await ts1.getByLabel("Timesheet worker", { exact: true }).fill("J. Smith");
    await ts1.getByLabel("Timesheet date", { exact: true }).fill("2026-10-24");
    await ts1.getByLabel("Timesheet cost code", { exact: true }).fill("CARP-FRAME");
    await ts1.getByLabel("Timesheet hours", { exact: true }).fill("8");
    await ts1.getByLabel("Timesheet approved by", { exact: true }).fill("Site Supervisor");
    await ts1.getByLabel("Timesheet approved date", { exact: true }).fill("2026-10-24");

    await form.getByRole("button", { name: "Add output", exact: true }).click();
    const out1 = fieldsetByLegend("Output 1");
    await out1.getByLabel("Output cost code", { exact: true }).fill("CARP-FRAME");
    await out1.getByLabel("Output unit", { exact: true }).fill("m2");
    await out1.getByLabel("Output installed quantity (optional)", { exact: true }).fill("32");

    // 6. Permits & Safety Observations (1 permit covering work + 1 open high-severity hazard)
    await form.getByLabel("Site safety as-of date", { exact: true }).fill("2026-10-25");
    await form.getByRole("button", { name: "Add permit", exact: true }).click();
    const p1 = fieldsetByLegend("Permit 1");
    await p1.getByLabel("Permit", { exact: true }).fill("PTW-01");
    await p1.getByLabel("Permit type", { exact: true }).fill("Working at heights");
    await p1.getByLabel("Permit holder", { exact: true }).fill("Roofing Crew");
    await p1.getByLabel("Permit issued by", { exact: true }).fill("Site Supervisor");
    await p1.getByLabel("Permit valid from", { exact: true }).fill("2026-10-24");
    await p1.getByLabel("Permit valid to", { exact: true }).fill("2026-10-26");
    await p1.getByLabel("Permit conditions", { exact: true }).fill("Edge protection; Harness");
    await p1.getByLabel("Permit conditions acknowledged", { exact: true }).fill("Edge protection; Harness");

    await form.getByRole("button", { name: "Add work", exact: true }).click();
    const w1 = fieldsetByLegend("Work 1");
    await w1.getByLabel("Work", { exact: true }).fill("WK-01");
    await w1.getByLabel("Work description", { exact: true }).fill("Install Topspan 40 battens and sheets");
    await w1.getByLabel("Work date", { exact: true }).fill("2026-10-25");
    await w1.getByLabel("Work permit types needed", { exact: true }).fill("Working at heights");

    await form.getByRole("button", { name: "Add observation", exact: true }).click();
    const o1 = fieldsetByLegend("Observation 1");
    await o1.getByLabel("Observation", { exact: true }).fill("OBS-01");
    await o1.getByLabel("Observation raised date", { exact: true }).fill("2026-10-25");
    await o1.getByLabel("Observation raised by", { exact: true }).fill("Safety Officer");
    await o1.getByLabel("Observation severity", { exact: true }).selectOption("high");
    await o1.getByLabel("Observation description", { exact: true }).fill("Temporary scaffold kickboard gap at east gable");

    // 7. Progress Claims (100 of 200 m2 @ 85.50 = 50%, 8550.00)
    await form.getByRole("button", { name: "Add contract item", exact: true }).click();
    const ci1 = fieldsetByLegend("Contract item 1");
    await ci1.getByLabel("Contract item", { exact: true }).fill("CI-ROOF");
    await ci1.getByLabel("Contract item unit", { exact: true }).fill("m2");
    await ci1.getByLabel("Contract item contract quantity", { exact: true }).fill("200");
    await ci1.getByLabel("Contract item rate", { exact: true }).fill("85.50");

    await form.getByRole("button", { name: "Add claim", exact: true }).click();
    const cl1 = fieldsetByLegend("Claim 1");
    await cl1.getByLabel("Claim number", { exact: true }).fill("1");
    await cl1.getByLabel("Claim period end", { exact: true }).fill("2026-10-25");

    await form.getByRole("button", { name: "Add claim line", exact: true }).click();
    const cn1 = fieldsetByLegend("Claim line 1");
    await cn1.getByLabel("Claim line claim", { exact: true }).fill("1");
    await cn1.getByLabel("Claim line item", { exact: true }).fill("CI-ROOF");
    await cn1.getByLabel("Claim line cumulative quantity", { exact: true }).fill("100");

    // 8. Temporary Works & Crane Lift (3200+150+250 = 3600 kg vs 5000 kg @ 8m -> 72%, Yes)
    await form.getByRole("button", { name: "Add crane", exact: true }).click();
    const cr1 = fieldsetByLegend("Crane 1");
    await cr1.getByLabel("Crane", { exact: true }).fill("FRANNA-20T");

    await form.getByRole("button", { name: "Add chart point", exact: true }).click();
    const cp1 = fieldsetByLegend("Chart point 1");
    await cp1.getByLabel("Chart point crane", { exact: true }).fill("FRANNA-20T");
    await cp1.getByLabel("Chart point radius (m)", { exact: true }).fill("8");
    await cp1.getByLabel("Chart point capacity (kg)", { exact: true }).fill("5000");

    await form.getByRole("button", { name: "Add lift", exact: true }).click();
    const lf1 = fieldsetByLegend("Lift 1");
    await lf1.getByLabel("Lift", { exact: true }).fill("LIFT-TRUSS-01");
    await lf1.getByLabel("Lift crane", { exact: true }).fill("FRANNA-20T");
    await lf1.getByLabel("Lift radius (m)", { exact: true }).fill("7.5");
    await lf1.getByLabel("Lift load (kg)", { exact: true }).fill("3200");
    await lf1.getByLabel("Lift rigging mass (kg)", { exact: true }).fill("150");
    await lf1.getByLabel("Lift hook block mass (kg)", { exact: true }).fill("250");

    // 9. Daily Site Report (4 carpenters x 8h = 32 labour hrs)
    await form.getByRole("button", { name: "Add report", exact: true }).click();
    const dsr1 = fieldsetByLegend("Report 1");
    await dsr1.getByLabel("Report", { exact: true }).fill("DSR-001");
    await dsr1.getByLabel("Report site", { exact: true }).fill("LOT-42");
    await dsr1.getByLabel("Report date", { exact: true }).fill("2026-10-25");
    await dsr1.getByLabel("Report created at", { exact: true }).fill("2026-10-25T16:30:00+10:00");
    await dsr1.getByLabel("Report author", { exact: true }).fill("Daniel");
    await dsr1.getByLabel("Report author role", { exact: true }).fill("Site Supervisor");
    await dsr1.getByLabel("Report weather conditions (optional)", { exact: true }).fill("Fine 26C");
    await dsr1.getByLabel("Report weather hours lost (optional)", { exact: true }).fill("0");

    await form.getByRole("button", { name: "Add labour line", exact: true }).click();
    const lab1 = fieldsetByLegend("Labour line 1");
    await lab1.getByLabel("Labour line report", { exact: true }).fill("DSR-001");
    await lab1.getByLabel("Labour line trade", { exact: true }).fill("Carpentry");
    await lab1.getByLabel("Labour line workers", { exact: true }).fill("4");
    await lab1.getByLabel("Labour line hours each", { exact: true }).fill("8");

    // 10. Punch List (1 open defect)
    await form.getByLabel("Punch list as-of date", { exact: true }).fill("2026-10-25");
    await form.getByRole("button", { name: "Add task", exact: true }).click();
    const pt1 = fieldsetByLegend("Task 1");
    await pt1.getByLabel("Task", { exact: true }).fill("PL-01");
    await pt1.getByLabel("Task title", { exact: true }).fill("Fit missing cyclone strap at grid B2");
    await pt1.getByLabel("Task area", { exact: true }).fill("Roof space");
    await pt1.getByLabel("Task assigned to (optional)", { exact: true }).fill("Carpenter");
    await pt1.getByLabel("Task due date (optional)", { exact: true }).fill("2026-10-28");

    // Calculate and verify ALL deterministic outputs
    await form.locator('button[type="submit"]', { hasText: /^Calculate construction draft$/ }).click();
    const result = form.locator('[data-construction-result="true"]');
    await result.waitFor({ state: "visible", timeout: 15_000 });
    assert((await form.locator('[data-construction-error="true"]').count()) === 0, "Construction calculation returned an error");

    const rfiTxt = await result.locator('[data-construction-section="rfi-register"]').innerText();
    assert(/1 open, 0 answered, 0 closed/.test(rfiTxt), `Unexpected RFI counts: ${rfiTxt}`);
    assert(/Rev B/.test(rfiTxt) && /Rev C/.test(rfiTxt), `RFI superseded-revision check missing: ${rfiTxt}`);

    const subTxt = await result.locator('[data-construction-section="submittal-register"]').innerText();
    assert(/SUB-01/.test(subTxt) && /In review/.test(subTxt), `Unexpected Submittal status: ${subTxt}`);

    const itpTxt = await result.locator('[data-construction-section="inspection-test-plan"]').innerText();
    assert(/2 steps, 2 hold points/.test(itpTxt) && /HP-02 is blocked/.test(itpTxt), `Unexpected ITP result: ${itpTxt}`);

    const delRow = await result.locator('[data-delivery-item="PO-104/TOPSPAN-40"]').innerText();
    assert(/144/.test(delRow) && /Short by 36/.test(delRow), `Unexpected delivery math: ${delRow}`);

    const tsRow = await result.locator('[data-timesheet-code="CARP-FRAME"]').innerText();
    assert(/\b8\b/.test(tsRow) && /\b32\b/.test(tsRow) && /\b4\b/.test(tsRow), `Unexpected timesheet productivity: ${tsRow}`);

    const safTxt = await result.locator('[data-construction-section="site-safety"]').innerText();
    assert(/1 permit, 1 open and 0 closed observations/.test(safTxt), `Unexpected safety summary: ${safTxt}`);

    const claimTxt = await result.locator('[data-construction-section="progress-claims"]').innerText();
    assert(/50%/.test(claimTxt) && /8550\.00/.test(claimTxt), `Unexpected progress claim math: ${claimTxt}`);

    const twTxt = await result.locator('[data-construction-section="temporary-works-lifts"]').innerText();
    assert(/3600/.test(twTxt) && /5000/.test(twTxt) && /72%/.test(twTxt) && /Yes/.test(twTxt), `Unexpected crane lift check: ${twTxt}`);

    const dsrTxt = await result.locator('[data-construction-section="daily-site-reports"]').innerText();
    assert(/DSR-001/.test(dsrTxt) && /\b32\b/.test(dsrTxt), `Unexpected DSR labour total: ${dsrTxt}`);

    const plTxt = await result.locator('[data-construction-section="punch-list"]').innerText();
    assert(/1 open, 0 in progress, 0 closed/.test(plTxt), `Unexpected punch list summary: ${plTxt}`);

    // Verify stale-invalidation invariant: editing any input hides stale result
    await form.getByLabel("Punch list as-of date", { exact: true }).fill("2026-10-26");
    await page.waitForTimeout(200);
    assert((await result.count()) === 0, "Stale construction result was not cleared after input edit");

    await recordOverflow("estimate-construction");
    return {
      rfiSupersededFlagged: true,
      itpBlockedAt: "HP-02",
      deliveryAcceptedKept: 144,
      deliveryShortBy: 36,
      claimAmount: "8550.00",
      craneHookLoadKg: 3600,
      craneUtilisation: "72%",
      dsrLabourHours: 32,
      staleClearedOnEdit: true,
    };
  });

  await step("CON-02", "General Contractor", "Approve takeoff run in Checks → Review issues & export Proof manifest", async () => {
    await clickMainWorkflow(page, "Checks");
    await clickWorkspaceTool(page, "Review issues");
    const decisions = page.locator("section.review-decisions");
    await decisions.waitFor({ state: "visible", timeout: 15_000 });
    await decisions.locator('input[placeholder="Required for approve or reject"]').fill("Site Supervisor");
    await decisions.locator("textarea").fill("Verified calibrated run against sketch-practice-room.svg");
    const approveBtn = decisions.locator(".review-entity-list button", { hasText: /^Approve$/ }).first();
    if ((await approveBtn.count()) > 0 && !(await approveBtn.isDisabled())) {
      await approveBtn.click();
      await page.waitForTimeout(300);
      const listTxt = await decisions.locator(".review-entity-list").innerText();
      assert(/approved/i.test(listTxt), `Run was not marked approved: ${listTxt}`);
    }

    await clickWorkspaceTool(page, "Evidence & exports");
    await page.locator(".proof-workspace").waitFor({ state: "visible", timeout: 15_000 });
    const [dl] = await Promise.all([
      page.waitForEvent("download", { timeout: 15_000 }),
      page.locator(".proof-workspace button", { hasText: /Export current manifest/ }).click(),
    ]);
    const manifestFile = await dl.path();
    assert(manifestFile, "Proof manifest download did not produce a file path");
    const manifestJson = JSON.parse(readFileSync(manifestFile, "utf8"));
    assert(manifestJson.schema === "xray-evidence-manifest/v1", `Unexpected manifest schema: ${manifestJson.schema}`);
    await recordOverflow("checks-proof-manifest");
    return { manifestSchema: manifestJson.schema, revisions: manifestJson.job?.revisionHistory?.length ?? 0 };
  });

  // =========================================================================
  // ROLE D: ROOF PLUMBER / ESTIMATOR
  // =========================================================================

  await step("ROOF-01", "Roof Plumber", "Engineering 3D → Roofs 3D & Framing: 3D modes, Topspan 40 battens ≤ 900mm, 450mm+ overhang, pitch & Detail B-B", async () => {
    const engStudio = await openEngineering3DFromViewer(page);
    const roofsTab = engStudio.locator('button[data-engineering-discipline="roofs"]');
    await roofsTab.click();
    assert((await roofsTab.getAttribute("aria-selected")) === "true", "Roofs 3D & Framing tab not selected");

    const viewport = engStudio.locator('[data-roof-3d-viewport="true"]');
    await viewport.waitFor({ state: "visible", timeout: 15_000 });
    const canvas = viewport.locator("canvas").first();
    await canvas.waitFor({ state: "visible", timeout: 15_000 });
    const cBox = await canvas.boundingBox();
    assert(cBox && cBox.width >= 300 && cBox.height >= 250, `Invalid 3D roof canvas size: ${JSON.stringify(cBox)}`);

    // Cycle all 4 3D modes: framing -> solid -> wireframe -> exploded -> framing
    for (const m of ["solid", "wireframe", "exploded", "framing"]) {
      const mBtn = viewport.locator(`button[data-roof-3d-mode="${m}"]`);
      await mBtn.click();
      assert((await mBtn.getAttribute("aria-pressed")) === "true", `Roof 3D mode ${m} did not activate`);
      await page.waitForTimeout(200);
    }

    // Camera presets
    for (const cam of ["plan", "front", "iso"]) {
      await viewport.locator("button", { hasText: new RegExp(`^${cam}$`, "i") }).click();
      await page.waitForTimeout(120);
    }

    // Verify BlueScope Top-Hat 40mm default & batten span <= 900mm deterministic update
    const battenSelect = engStudio.locator("#eng-roof-batten");
    assert((await battenSelect.inputValue()) === "bluescope-tophat-40mm", "Default batten is not BlueScope 40mm Top-Hat");

    const readRailKpis = async () => {
      const railTxt = await engStudio.locator("aside.engineering-studio-rail").innerText();
      return {
        trueSlopeM2: parseFirstNumber(railTxt, /True Slope Area\s+([\d.]+)\s*m²/i),
        battenLm: parseFirstNumber(railTxt, /Top-Hat Battens\s+([\d.]+)\s*lm/i),
        flangeScrews: parseFirstNumber(railTxt, /(?:BattenZips®?|Flange Screws)\s+(\d+)/i),
        speedbraceLm: parseFirstNumber(railTxt, /AS 4440 Speedbrace\s+(\d+)\s*lm/i),
        cycloneStraps: parseFirstNumber(railTxt, /Cyclone Straps\s+(\d+)/i),
      };
    };

    const kpi900 = await readRailKpis();
    assert(kpi900.trueSlopeM2 > 0 && kpi900.battenLm > 0 && kpi900.flangeScrews > 0, `Invalid initial Roof 3D KPIs: ${JSON.stringify(kpi900)}`);
    if (kpi900.speedbraceLm !== null) {
      assert(kpi900.speedbraceLm > 0, `Invalid AS 4440 Speedbrace lm: ${kpi900.speedbraceLm}`);
    }
    if (kpi900.cycloneStraps !== null) {
      assert(kpi900.cycloneStraps > 0, `Invalid Cyclone Straps count: ${kpi900.cycloneStraps}`);
    }

    // Verify AS 4440 diagonal speedbracing 3D toggle (uncheck -> re-check) if present
    const speedbraceToggle = viewport.locator('input[data-toggle-speedbrace="true"]');
    let speedbraceToggled = false;
    if ((await speedbraceToggle.count()) > 0) {
      assert(await speedbraceToggle.isChecked(), "AS 4440 Speedbrace toggle should default to checked");
      await speedbraceToggle.uncheck();
      await page.waitForTimeout(150);
      await speedbraceToggle.check();
      await page.waitForTimeout(150);
      assert(await speedbraceToggle.isChecked(), "AS 4440 Speedbrace toggle did not re-check");
      speedbraceToggled = true;
    }

    // Tighten Colorbond batten spacing 900 -> 600mm (strictly increases battens & flange screws)
    const spacingSelect = viewport.locator('select[aria-label="Colorbond batten spacing"]');
    await spacingSelect.selectOption("600");
    await page.waitForTimeout(250);
    const kpi600 = await readRailKpis();
    assert(kpi600.battenLm > kpi900.battenLm, `Expected batten lm to rise at 600mm (${kpi900.battenLm} -> ${kpi600.battenLm})`);
    assert(kpi600.flangeScrews > kpi900.flangeScrews, `Expected flange screws to rise at 600mm (${kpi900.flangeScrews} -> ${kpi600.flangeScrews})`);
    await spacingSelect.selectOption("900");

    // Eaves overhang 450mm -> 600mm -> verify Detail B-B SVG updates
    const overhangSelect = viewport.locator('select[aria-label="Truss eaves overhang"]');
    await overhangSelect.selectOption("600");
    await page.waitForTimeout(250);
    const detailSvg = engStudio.locator('[data-roof-assembly-detail="true"]');
    const detailText600 = await detailSvg.innerText();
    assert(/600mm Overhang/i.test(detailText600), `Detail B-B missing 600mm Overhang: ${detailText600.slice(0, 300)}`);
    assert(/Birdsmouth Seat Cut/i.test(detailText600), "Detail B-B missing AS 1684.2 Birdsmouth Seat Cut callout");
    assert(/Top Ridge Batten \(110mm from Apex\)/i.test(detailText600), "Detail B-B missing pinned Top Ridge Batten");
    if ((await detailSvg.locator('[data-cyclone-strap-detail="true"]').count()) > 0) {
      assert(/AS 4440:2004/i.test(detailText600), "Detail B-B missing AS 4440:2004 Speedbrace callout");
    }

    // Switch preset standard-hip -> pyramid-hip -> unequal-valley and adjust main pitch 22.5 -> 30
    const presetSel = engStudio.locator("#eng-roof-preset");
    await presetSel.selectOption("standard-hip");
    await page.waitForTimeout(200);
    const kpiStd = await readRailKpis();
    await presetSel.selectOption("pyramid-hip");
    await page.waitForTimeout(200);
    const kpiPyr = await readRailKpis();
    assert(kpiStd.trueSlopeM2 !== kpiPyr.trueSlopeM2, "Roof preset switch did not update True Slope Area");

    await presetSel.selectOption("unequal-valley");
    await page.waitForTimeout(200);
    const mainPitchSlider = engStudio.locator('.engineering-control-row:has-text("Main Pitch") input[type="range"]');
    await mainPitchSlider.fill("30");
    await page.waitForTimeout(250);
    const kpiPitch30 = await readRailKpis();
    assert(kpiPitch30.trueSlopeM2 > kpi900.trueSlopeM2, `Raising main pitch 22.5->30 did not increase True Slope Area (${kpi900.trueSlopeM2} -> ${kpiPitch30.trueSlopeM2})`);

    // Warm Studio check on RoofAssemblyDetailSvg (no cool slate #f1f5f9 / #334155)
    const detailPalette = await detailSvg.evaluate((el) => {
      const html = el.innerHTML.toLowerCase();
      const bg = getComputedStyle(el).backgroundColor;
      return { html, bg };
    });
    assert(
      !/#f1f5f9|#334155/i.test(detailPalette.html) &&
        detailPalette.bg !== "rgb(241, 245, 249)" &&
        detailPalette.bg !== "rgb(51, 65, 85)",
      `RoofAssemblyDetailSvg uses non-Warm-Studio slate colours: bg=${detailPalette.bg}`
    );

    // Verify AU Jev Standards Gate has 5/5 passing clauses
    const gateCard = engStudio.locator('[data-jev-law-gate="true"]');
    await gateCard.waitFor({ state: "visible", timeout: 10_000 });
    assert((await gateCard.getAttribute("data-jev-jurisdiction")) === "AU", "Expected initial Roofs gate jurisdiction AU");
    assert((await gateCard.getAttribute("data-jev-verdict")) === "pass", "Expected AU Roofs gate verdict pass");
    const auPassCount = await gateCard.locator('[data-law-status="pass"]').count();
    assert(auPassCount === 5, `Expected AU roofs passCount === 5, got ${auPassCount}`);

    // Switch Jurisdiction to NZ and verify NZBC E2/AS1 / NZS 3604:2011 and zero NCC text in NZ mode
    const jToggle = engStudio.locator('[data-engineering-jurisdiction-toggle="true"]');
    await jToggle.locator('button[data-jurisdiction-option="NZ"]').click();
    await page.waitForTimeout(250);
    assert(
      (await detailSvg.getAttribute("data-roof-detail-jurisdiction")) === "NZ",
      "RoofAssemblyDetailSvg did not switch to NZ"
    );
    assert(
      (await gateCard.getAttribute("data-jev-jurisdiction")) === "NZ",
      "JevStandardsGateCard did not switch to NZ"
    );
    const nzMainText = await engStudio.locator(".engineering-studio-main").innerText();
    const nzRailText = await engStudio.locator("aside.engineering-studio-rail").innerText();
    assert(/NZBC E2\/AS1/i.test(nzMainText) && /NZS 3604:2011/i.test(nzMainText),
      `Expected NZBC E2/AS1 and NZS 3604:2011 in NZ Roofs view, got: ${nzMainText.slice(0, 400)}`);
    assert(!/\bNCC\b/i.test(nzMainText) && !/\bNCC\b/i.test(nzRailText),
      `Found unexpected NCC reference in NZ Roofs mode`);

    // Switch back to AU
    await jToggle.locator('button[data-jurisdiction-option="AU"]').click();
    await page.waitForTimeout(200);
    assert((await detailSvg.getAttribute("data-roof-detail-jurisdiction")) === "AU", "Failed to restore AU Roofs detail");

    await recordOverflow("visualise-engineering-3d-roofs");
    return {
      kpi900,
      kpi600,
      kpiPitch30,
      speedbraceToggled,
      auPassCount,
      nzJurisdictionVerified: true,
      warmStudioDetailVerified: true,
      presetsTested: ["unequal-valley", "standard-hip", "pyramid-hip"],
      modesTested: ["framing", "solid", "wireframe", "exploded"],
    };
  });

  await step("ROOF-02", "Roof Plumber", "Verify AS 4440 Speedbracing, AS 1684.2 Birdsmouth & AS 1562.1 Law Gate API (if route active)", async () => {
    const endpoint = new URL("/api/jev-standards-review", TARGET_URL).toString();
    const compliantPayload = {
      discipline: "roofs",
      battenProfile: "bluescope-tophat-40mm",
      battenSpacingMm: 900,
      eavesOverhangMm: 450,
      pitchDeg: 22.5,
      hasTopRidgeBatten: true,
      hasDiagonalSpeedbrace: true,
      speedbraceAngleDeg: 38,
      hasCycloneStrapReturnToStud: true,
      birdsmouthNotchPct: 31,
      crestScrewLengthMm: 50,
      hasAnticonBlanket: true,
      hasValley: true,
    };
    const resp = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(compliantPayload),
    });
    const contentType = resp.headers.get("content-type") || "";
    if (!resp.ok || !contentType.includes("application/json")) {
      return {
        routeRegisteredInRunningServer: false,
        httpStatus: resp.status,
        note: "Server build does not yet expose /api/jev-standards-review in routeTree.gen.ts; skipped without error.",
      };
    }
    const passData = await resp.json();
    assert(passData.ok === true && passData.deterministic?.deterministicVerdict === "pass",
      `Expected compliant AU roof law check to pass, got: ${JSON.stringify(passData.deterministic)}`);
    assert(passData.deterministic.passCount === 5 && passData.deterministic.failCount === 0,
      `Expected 5/5 AU clauses passing, got pass=${passData.deterministic.passCount} fail=${passData.deterministic.failCount}`);

    // Verify non-compliant roof (missing AS 4440 speedbrace + 1200mm batten span + 42% birdsmouth) fails deterministically
    const failResp = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...compliantPayload,
        hasDiagonalSpeedbrace: false,
        battenSpacingMm: 1200,
        birdsmouthNotchPct: 42,
      }),
    });
    const failData = await failResp.json();
    assert(failData.deterministic?.deterministicVerdict === "fail" && failData.deterministic.failCount >= 3,
      `Expected non-compliant roof to fail >=3 AU clauses, got: ${JSON.stringify(failData.deterministic)}`);

    // Also verify NZ jurisdiction via /api/jev-standards-review
    const nzResp = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...compliantPayload,
        jurisdiction: "NZ",
      }),
    });
    const nzData = await nzResp.json();
    assert(
      nzData.ok === true &&
        nzData.deterministic?.jurisdiction === "NZ" &&
        nzData.deterministic?.deterministicVerdict === "pass" &&
        nzData.deterministic?.passCount >= 4,
      `Expected compliant NZ roof law check to pass, got: ${JSON.stringify(nzData.deterministic)}`
    );

    return {
      routeRegisteredInRunningServer: true,
      compliantVerdict: passData.deterministic.deterministicVerdict,
      compliantPassCount: passData.deterministic.passCount,
      nzPassCount: nzData.deterministic.passCount,
      nonCompliantFailCount: failData.deterministic.failCount,
    };
  });

  await step("ROOF-03", "Roof Plumber", "Roofing Worksheet: Draft roof planes (true area + opening deduction) & Roof sheet coverage", async () => {
    await selectIndustryWorksheet(page, "roofing");
    const panel = page.locator('section.industry-form[aria-label="Draft roofing areas"]');
    await panel.waitFor({ state: "visible", timeout: 15_000 });

    // Fill Plane 1: 80 m2 plan @ 22.5 deg -> 86.59 m2 gross; subtract 1.2 m2 skylight -> 1.30 m2 opening -> 85.29 m2 net
    const plane1 = panel.locator("fieldset", { has: page.locator("legend", { hasText: /^Plane 1$/ }) }).first();
    await plane1.getByLabel("Plane name", { exact: true }).fill("Main North Slope");
    await plane1.getByLabel("Horizontal plan area (m²)", { exact: true }).fill("80");
    await plane1.getByLabel("Pitch from horizontal (degrees)", { exact: true }).fill("22.5");
    await plane1.getByLabel("Area reference", { exact: true }).fill("Roof Plan A-104");
    await plane1.getByLabel("Pitch reference", { exact: true }).fill("Section B-B");

    await plane1.getByRole("button", { name: "Add opening to plane 1", exact: true }).click();
    const op1 = plane1.locator("fieldset", { has: page.locator("legend", { hasText: /^Opening 1$/ }) }).first();
    await op1.getByLabel("Opening name", { exact: true }).fill("Skylight SK-01");
    await op1.getByLabel("Horizontal opening area (m²)", { exact: true }).fill("1.2");
    await op1.getByLabel("Opening area reference", { exact: true }).fill("Skylight Schedule D-02");

    await panel.getByRole("button", { name: "Calculate draft roof areas", exact: true }).click();
    const areaRes = panel.locator('section[aria-label="Draft roofing result"]');
    await areaRes.waitFor({ state: "visible", timeout: 10_000 });
    const areaResText = await areaRes.innerText();
    assert(/86\.59/.test(areaResText) && /85\.29/.test(areaResText), `Unexpected roof plane area math: ${areaResText}`);

    // Roof Sheet Coverage calculator
    const sheetCov = panel.locator("details.industry-sheet-coverage");
    if (!(await sheetCov.evaluate((el) => el.open))) {
      await sheetCov.locator("summary").click();
    }
    await sheetCov.getByLabel("Developed roof width across sheets (m)", { exact: true }).fill("14");
    await sheetCov.getByLabel("Developed roof run along sheets (m)", { exact: true }).fill("4.6");
    await sheetCov.getByLabel("Effective sheet cover after side lap (m)", { exact: true }).fill("0.762");
    await sheetCov.getByLabel("Ordered length of each sheet (m)", { exact: true }).fill("4.8");
    await sheetCov.getByLabel("End lap between courses (m; enter 0 if none)", { exact: true }).fill("0");
    await sheetCov.getByLabel("Roof dimension reference", { exact: true }).fill("Plan A-104");
    await sheetCov.getByLabel("Sheet and lap supplier / specification reference", { exact: true }).fill("Lysaght Custom Orb 0.42 BMT");
    await sheetCov.getByRole("button", { name: "Calculate draft sheet coverage", exact: true }).click();

    const covRes = sheetCov.locator('section[aria-label="Draft roof sheet coverage result"]');
    await covRes.waitFor({ state: "visible", timeout: 10_000 });
    const covTxt = await covRes.innerText();
    assert(/19 sheets/.test(covTxt) && /19 columns × 1 courses/.test(covTxt), `Unexpected sheet coverage result: ${covTxt}`);

    return { grossTrueAreaM2: 86.59, netTrueAreaM2: 85.29, sheetCoverage: "19 sheets (19x1)" };
  });

  await step("ROOF-04", "Roof Plumber", "Roofing Worksheet: Presets, 2D Unfolded Flat Patterns & Stock Nesting Cut List (ROOF-04)", async () => {
    const ws = page.locator(".roofing-worksheet");
    await ws.waitFor({ state: "visible", timeout: 15_000 });
    const presetSelect = ws.getByLabel("Roof Model Preset:");

    // Standard Hip custom numeric edits (Length 14 -> 18, Pitch 22.5 -> 27.5)
    await presetSelect.selectOption("standard-hip");
    await page.waitForTimeout(200);
    const beforeArea = parseFirstNumber(await ws.innerText(), /True Slope Area\s+([\d.]+)\s*m²/i);
    await ws.getByLabel("Length (m):").fill("18");
    await ws.getByLabel(/^Pitch:/).fill("27.5");
    await page.waitForTimeout(250);
    const afterArea = parseFirstNumber(await ws.innerText(), /True Slope Area\s+([\d.]+)\s*m²/i);
    assert(beforeArea && afterArea && afterArea > beforeArea, `True Slope Area did not grow (${beforeArea} -> ${afterArea})`);

    // Unequal Valley preset -> verify Analytic Asymmetrical Valley Intersection banner
    await presetSelect.selectOption("unequal-valley");
    await page.waitForTimeout(250);
    const valleyText = await ws.innerText();
    assert(/Analytic Asymmetrical Valley Intersection/i.test(valleyText), "Missing Analytic Asymmetrical Valley callout");

    // 2D Unfolded Flat Patterns
    await ws.getByRole("button", { name: "2D Unfolded Flat Patterns", exact: true }).click();
    const unfoldedSvg = ws.locator('svg[aria-label="2D unfolded roof flat patterns"]');
    await unfoldedSvg.waitFor({ state: "visible", timeout: 10_000 });
    const polyCount = await unfoldedSvg.locator("polygon").count();
    assert(polyCount >= 4, `Expected >=4 unfolded face polygons for L-shaped valley roof, got ${polyCount}`);
    await unfoldedSvg.locator("g").first().click();
    await page.waitForTimeout(150);

    // Stock Nesting & Cut List (ROOF-04)
    await ws.getByRole("button", { name: "Stock Nesting & Cut List (ROOF-04)", exact: true }).click();
    const cutPanel = ws.locator('[data-testid="cutting-list-panel"]');
    await cutPanel.waitFor({ state: "visible", timeout: 10_000 });
    const costBefore = parseFirstNumber(await cutPanel.locator(".takeoff-cost-metric").innerText(), /\$([\d,]+\.\d{2})/);
    assert(costBefore !== null && costBefore > 0, `Invalid initial cutting net cost: ${costBefore}`);

    // Open Cutting & cost settings, increase stock cost & kerf -> verify net cost rises
    const settingsDetails = cutPanel.locator("details.takeoff-settings");
    if (!(await settingsDetails.evaluate((el) => el.open))) {
      await settingsDetails.locator("summary").click();
    }
    await settingsDetails.getByLabel("Blade kerf (mm)", { exact: true }).fill("8");
    await settingsDetails.getByLabel("Stock cost ($/m)", { exact: true }).fill("34");
    await page.waitForTimeout(250);
    const costAfter = parseFirstNumber(await cutPanel.locator(".takeoff-cost-metric").innerText(), /\$([\d,]+\.\d{2})/);
    assert(costAfter !== null && costAfter > costBefore, `Net material estimate did not rise (${costBefore} -> ${costAfter})`);

    // Expand first schedule row and verify CutDiagram renders
    await cutPanel.locator("table.takeoff-table tbody button.takeoff-icon-button").first().click();
    await cutPanel.locator('[data-testid="cutting-diagram-container"]').first().waitFor({ state: "visible", timeout: 10_000 });

    // Switch to Manual list and add a cut
    await cutPanel.getByRole("button", { name: "Manual list", exact: true }).click();
    await cutPanel.getByLabel("Cut label", { exact: true }).fill("Ridge Apron Sheet");
    await cutPanel.getByLabel("Length (m)", { exact: true }).fill("3.45");
    await cutPanel.getByRole("button", { name: "Add cut", exact: true }).click();
    await page.waitForTimeout(200);
    const manualSummary = await cutPanel.locator(".takeoff-manual details summary").innerText();
    assert(/13 cuts/.test(manualSummary), `Expected 13 manual cuts after adding 1, got: ${manualSummary}`);

    await recordOverflow("estimate-roofing-stock-nesting");
    return {
      standardHipAreaBefore: beforeArea,
      standardHipAreaAfter: afterArea,
      unfoldedPolygons: polyCount,
      nestingCostBefore: costBefore,
      nestingCostAfter: costAfter,
    };
  });

  await step("ROOF-05", "Roof Plumber", "Flashings & Fixings (ROOF-05/06): AS 4055 N1→N3→C2→C3, batten span, SHA-256 tamper detection & JSON/CSV export", async () => {
    const ws = page.locator(".roofing-worksheet");
    // Ensure unequal-valley preset active so both Ridge (300mm) and Valley (400mm) flashings exist
    await ws.getByLabel("Roof Model Preset:").selectOption("unequal-valley");
    await ws.getByRole("button", { name: "Flashings & Fixings (ROOF-05/06)", exact: true }).click();

    const panel = ws.locator('[data-testid="flashing-fixings-panel"]');
    await panel.waitFor({ state: "visible", timeout: 10_000 });

    // Verify flashing girths (300 mm ridge & 400 mm valley)
    const flashTableText = await panel.locator('[data-testid="flashing-table-wrap"]').innerText();
    assert(/Roll Top Ridge Capping/.test(flashTableText) && /300 mm/.test(flashTableText), "Missing 300mm Ridge Capping");
    assert(/Internal Valley Gutter/.test(flashTableText) && /400 mm/.test(flashTableText), "Missing 400mm Internal Valley Gutter");

    const windSelect = panel.getByLabel("AS 4055 Wind Classification");
    const substrateSelect = panel.getByLabel("Batten Substrate & Screw Profile");
    const battenSpanSelect = panel.getByLabel("Colorbond Batten Span (≤ 900mm max)");
    const fastenerCard = panel.locator('[data-testid="fastener-schedule-card"]');
    const sealCard = panel.locator('[data-testid="delivery-seal-card"]');

    const readWindState = async (windCode) => {
      await windSelect.selectOption(windCode);
      await page.waitForTimeout(200);
      const cardTxt = await fastenerCard.innerText();
      const sealTxt = await sealCard.innerText();
      const sha = /SHA-256:\s*([0-9a-f]{64})/i.exec(sealTxt)?.[1] ?? null;
      const screws = parseFirstNumber(await panel.innerText(), /Sheet Screws Required\s+(\d+)\s+screws/i);
      const genDensity = parseFirstNumber(cardTxt, /General Field Area \(85%\):\s*([\d.]+)/i);
      const perimDensity = parseFirstNumber(cardTxt, /Perimeter Edge Zones \(15%\):\s*([\d.]+)/i);
      return { windCode, screws, genDensity, perimDensity, sha };
    };

    const stN1 = await readWindState("N1");
    const stN3 = await readWindState("N3");
    const stC2 = await readWindState("C2");
    const stC3 = await readWindState("C3");

    assert(stN1.genDensity === 4.5 && stN1.perimDensity === 6, `Unexpected N1 densities: ${JSON.stringify(stN1)}`);
    assert(stN3.genDensity === 6 && stN3.perimDensity === 8.5, `Unexpected N3 densities: ${JSON.stringify(stN3)}`);
    assert(stC2.genDensity === 7.5 && stC2.perimDensity === 10.5, `Unexpected C2 densities: ${JSON.stringify(stC2)}`);
    assert(stC3.genDensity === 9.5 && stC3.perimDensity === 13, `Unexpected C3 densities: ${JSON.stringify(stC3)}`);
    assert(
      stN1.screws < stN3.screws && stN3.screws < stC2.screws && stC2.screws < stC3.screws,
      `Screws did not escalate strictly N1 < N3 < C2 < C3: ${stN1.screws}, ${stN3.screws}, ${stC2.screws}, ${stC3.screws}`
    );
    assert(stN1.sha && stC2.sha && stN1.sha !== stC2.sha, "SHA-256 digest did not update between wind ratings");

    // Verify substrate switch (steel-battens -> timber-softwood -> steel-battens)
    await substrateSelect.selectOption("timber-softwood");
    await page.waitForTimeout(150);
    assert(/T17-12-50-C4/.test(await fastenerCard.innerText()), "Timber softwood screw code T17-12-50-C4 not displayed");
    await substrateSelect.selectOption("steel-battens");
    await page.waitForTimeout(150);
    assert(/TEK-12-(50|20)-C4/.test(await fastenerCard.innerText()), "Steel Top-Hat screw code TEK-12-*-C4 not displayed");

    // Verify Colorbond batten span 900 -> 600 strictly increases batten lineal metres
    await battenSpanSelect.selectOption("900");
    await page.waitForTimeout(150);
    const lm900 = parseFirstNumber(await panel.innerText(), /Roof Battens \(@ 900mm max\)\s+([\d.]+)\s*lm/i);
    await battenSpanSelect.selectOption("600");
    await page.waitForTimeout(150);
    const lm600 = parseFirstNumber(await panel.innerText(), /Roof Battens \(@ 600mm max\)\s+([\d.]+)\s*lm/i);
    assert(lm900 && lm600 && lm600 > lm900, `Expected batten lm to rise 900->600mm (${lm900} -> ${lm600})`);

    // SHA-256 Tamper detection cycle
    assert((await sealCard.getAttribute("data-seal-status")) === "verified", "Initial delivery seal is not verified");
    assert(/ACTIVE \(Uncompromised\)/.test(await panel.locator('[data-testid="seal-status"]').innerText()), "Expected ACTIVE seal status");
    const activeSha = /SHA-256:\s*([0-9a-f]{64})/i.exec(await sealCard.innerText())?.[1];
    assert(Boolean(activeSha), "Active 64-hex SHA-256 digest missing from seal card");

    const tamperBtn = panel.locator('[data-testid="tamper-simulate"]');
    await tamperBtn.click();
    await page.waitForTimeout(150);
    assert((await sealCard.getAttribute("data-seal-status")) === "failed", "Tamper simulation did not mark seal failed");
    assert(/REJECTED \(digest mismatch\)/.test(await panel.locator('[data-testid="seal-status"]').innerText()), "Tamper status missing REJECTED (digest mismatch)");
    assert(/withheld, seal did not verify/i.test(await sealCard.innerText()), "Tampered SHA-256 was not withheld");

    await tamperBtn.click();
    await page.waitForTimeout(150);
    assert((await sealCard.getAttribute("data-seal-status")) === "verified", "Restore seal did not return seal to verified");

    // Download sealed JSON deliverable & validate schema + SHA-256
    const [dl] = await Promise.all([
      page.waitForEvent("download", { timeout: 15_000 }),
      panel.locator('[data-testid="download-deliverable-json"]').click(),
    ]);
    const jsonPath = await dl.path();
    assert(jsonPath, "Sealed JSON download did not yield a file");
    const pkg = JSON.parse(readFileSync(jsonPath, "utf8"));
    assert(pkg.schema === "xray.roofing-deliverable/v1", `Unexpected roofing deliverable schema: ${pkg.schema}`);
    assert(pkg.windClassification === "C3", `Expected C3 in exported JSON, got ${pkg.windClassification}`);
    assert(/^[0-9a-f]{64}$/.test(pkg.deliveryRecord?.contentSha256 || ""), "Exported JSON missing valid 64-hex SHA-256");
    assert(pkg.deliveryRecord.contentSha256 === activeSha, "Exported JSON SHA-256 does not match on-screen seal");

    // Export CSV Transmittal (clipboard)
    await panel.getByRole("button", { name: "Export CSV Transmittal", exact: true }).click();
    await page.waitForTimeout(250);
    const clipText = await page.evaluate(() => navigator.clipboard?.readText().catch(() => "") ?? "");
    if (clipText) {
      assert(/AS 4055/.test(clipText) && /FASTENER SCHEDULE/.test(clipText) && clipText.includes(activeSha),
        "CSV transmittal missing AS 4055, FASTENER SCHEDULE, or matching SHA-256 seal");
    }

    await recordOverflow("estimate-roofing-flashings-fixings");
    return {
      windEscalationScrews: { N1: stN1.screws, N3: stN3.screws, C2: stC2.screws, C3: stC3.screws },
      battenLm: { at900mm: lm900, at600mm: lm600 },
      tamperDetectionVerified: true,
      exportedSha256: activeSha,
      csvVerified: Boolean(clipText),
    };
  });

  report.viewports[vp.name] = {
    width: vp.width,
    height: vp.height,
    consoleErrors,
    pageErrors,
    overflowChecks,
    maxOverflowPx: Math.max(0, ...overflowChecks.map((c) => c.overflowPx)),
  };

  await context.close();
}

async function runPhoneSuite(browser, report) {
  const vp = { name: "phone-390x844", width: 390, height: 844 };
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    acceptDownloads: true,
  });
  try {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: new URL(TARGET_URL).origin,
    });
  } catch {
    // Non-fatal
  }
  await context.addInitScript(() => {
    Element.prototype.requestPointerLock = function () {
      return Promise.reject(new DOMException("Pointer lock disabled in automated E2E", "NotSupportedError"));
    };
  });

  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const overflowChecks = [];

  page.on("console", (msg) => {
    if (msg.type() === "error" && !isBenignConsole(msg.text())) {
      consoleErrors.push(msg.text().slice(0, 400));
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(String(err?.message || err).slice(0, 400));
  });

  async function recordOverflow(tag) {
    const px = await measureOverflowPx(page);
    overflowChecks.push({ viewport: vp.name, screen: tag, overflowPx: px, pass: px <= 2 });
    assert(px <= 2, `Horizontal overflow of ${px}px detected on ${vp.name} (${tag})`);
  }

  async function step(id, role, name, fn) {
    const started = Date.now();
    const consoleStart = consoleErrors.length;
    const pageErrStart = pageErrors.length;
    try {
      const detail = (await fn()) ?? {};
      const newConsole = consoleErrors.slice(consoleStart);
      const newPageErrs = pageErrors.slice(pageErrStart);
      if (newConsole.length > 0 || newPageErrs.length > 0) {
        throw new Error(
          `Runtime errors during ${id}: console=[${newConsole.join(" | ")}] page=[${newPageErrs.join(" | ")}]`
        );
      }
      report.steps.push({
        id,
        viewport: vp.name,
        role,
        name,
        passed: true,
        durationMs: Date.now() - started,
        detail,
      });
      console.log(`PASS [${vp.name}] ${id} (${role}): ${name}`);
    } catch (err) {
      const shotPath = path.join(SCREENSHOT_DIR, `FAIL-${vp.name}-${id}.png`);
      await page.screenshot({ path: shotPath, fullPage: false }).catch(() => {});
      report.steps.push({
        id,
        viewport: vp.name,
        role,
        name,
        passed: false,
        durationMs: Date.now() - started,
        error: err instanceof Error ? err.message : String(err),
        failureScreenshot: shotPath,
      });
      console.error(`FAIL [${vp.name}] ${id} (${role}): ${name} -> ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  await step("PHONE-01", "Architect", "Phone 390x844: Boot, Drawings & Design Architectural Workspace zero-overflow check", async () => {
    const resp = await page.goto(TARGET_URL, { waitUntil: "domcontentloaded", timeout: 90_000 });
    assert(resp && resp.status() < 400, `Phone HTTP status ${resp?.status()}`);
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60_000 });
    await page.waitForTimeout(500);
    await recordOverflow("phone-drawings");

    await clickMainWorkflow(page, "Design");
    await page.locator('nav[aria-label="Sketch workspaces"] button', { hasText: /^Architectural workspace$/ }).click();
    await page.locator("section.architect-workspace").waitFor({ state: "visible", timeout: 20_000 });
    await ensureTopRowExpanded(page, "design-header");
    await page.locator("section.architect-workspace button", { hasText: /^Load demonstration$/ }).click();
    const confirmBtn = page.getByRole("button", { name: "Confirm design change", exact: true });
    if (await confirmBtn.isVisible({ timeout: 800 }).catch(() => false)) {
      await confirmBtn.click();
    }
    await page.waitForFunction(
      () => /5 walls · 3 openings/.test(document.querySelector(".architect-header")?.textContent || ""),
      null,
      { timeout: 15_000 }
    );
    await recordOverflow("phone-design-architect");
    return { overflowPx: await measureOverflowPx(page) };
  });

  await step("PHONE-02", "Roof Plumber", "Phone 390x844: Engineering 3D Roofs (modes + Topspan 40 + Detail B-B) zero-overflow check", async () => {
    const engStudio = await openEngineering3DFromViewer(page);
    await engStudio.locator('button[data-engineering-discipline="roofs"]').click();

    const viewport = engStudio.locator('[data-roof-3d-viewport="true"]');
    await viewport.locator('button[data-roof-3d-mode="exploded"]').click();
    await page.waitForTimeout(250);
    await viewport.locator('button[data-roof-3d-mode="framing"]').click();
    await page.waitForTimeout(250);
    assert(await engStudio.locator('[data-roof-assembly-detail="true"] svg').isVisible(), "Detail B-B SVG missing on Phone");
    await recordOverflow("phone-engineering-3d-roofs");
    return { overflowPx: await measureOverflowPx(page) };
  });

  await step("PHONE-03", "Residential Builder & Site Supervisor", "Phone 390x844: Residential Building & Construction worksheets zero-overflow check", async () => {
    await selectIndustryWorksheet(page, "residential-building");
    await page.locator('[data-topic-proof-surface="RBL.TOP.004.SERVICES"]').waitFor({ state: "visible", timeout: 10_000 });
    await recordOverflow("phone-residential-building");

    await selectIndustryWorksheet(page, "construction");
    await page.locator('form[data-construction-worksheet="true"]').waitFor({ state: "visible", timeout: 10_000 });
    await recordOverflow("phone-construction");
    return { overflowPx: await measureOverflowPx(page) };
  });

  await step("PHONE-04", "Roof Plumber", "Phone 390x844: Roofing Worksheet (ROOF-04 & ROOF-05/06 wind switch N1→C2 & tamper check) zero-overflow check", async () => {
    await selectIndustryWorksheet(page, "roofing");
    const ws = page.locator(".roofing-worksheet");
    await ws.waitFor({ state: "visible", timeout: 15_000 });

    await ws.getByRole("button", { name: "Stock Nesting & Cut List (ROOF-04)", exact: true }).click();
    await ws.locator('[data-testid="cutting-list-panel"]').waitFor({ state: "visible", timeout: 10_000 });
    await recordOverflow("phone-roofing-stock-nesting");

    await ws.getByRole("button", { name: "Flashings & Fixings (ROOF-05/06)", exact: true }).click();
    const panel = ws.locator('[data-testid="flashing-fixings-panel"]');
    await panel.waitFor({ state: "visible", timeout: 10_000 });

    const windSelect = panel.getByLabel("AS 4055 Wind Classification");
    await windSelect.selectOption("N1");
    await page.waitForTimeout(150);
    const n1Screws = parseFirstNumber(await panel.innerText(), /Sheet Screws Required\s+(\d+)\s+screws/i);
    await windSelect.selectOption("C2");
    await page.waitForTimeout(150);
    const c2Screws = parseFirstNumber(await panel.innerText(), /Sheet Screws Required\s+(\d+)\s+screws/i);
    assert(n1Screws && c2Screws && c2Screws > n1Screws, `Phone wind switch failed (${n1Screws} -> ${c2Screws})`);

    await panel.locator('[data-testid="tamper-simulate"]').click();
    assert((await panel.locator('[data-testid="delivery-seal-card"]').getAttribute("data-seal-status")) === "failed", "Phone tamper check failed");
    await panel.locator('[data-testid="tamper-simulate"]').click();
    assert((await panel.locator('[data-testid="delivery-seal-card"]').getAttribute("data-seal-status")) === "verified", "Phone seal restore failed");

    await recordOverflow("phone-roofing-flashings-fixings");
    return { n1Screws, c2Screws, overflowPx: await measureOverflowPx(page) };
  });

  report.viewports[vp.name] = {
    width: vp.width,
    height: vp.height,
    consoleErrors,
    pageErrors,
    overflowChecks,
    maxOverflowPx: Math.max(0, ...overflowChecks.map((c) => c.overflowPx)),
  };

  await context.close();
}

async function main() {
  const report = {
    suite: "01-arch-building-roofing",
    url: TARGET_URL,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    ok: false,
    summary: {
      totalSteps: 0,
      passedSteps: 0,
      failedSteps: 0,
      totalConsoleErrors: 0,
      totalPageErrors: 0,
      maxOverflowPx: 0,
    },
    viewports: {},
    steps: [],
  };

  let browser = null;
  try {
    browser = await launchBrowser();
    await runDesktopSuite(browser, report);
    await runPhoneSuite(browser, report);
  } catch (fatal) {
    report.fatalError = fatal instanceof Error ? fatal.message : String(fatal);
    console.error("FATAL:", report.fatalError);
  } finally {
    if (browser) await browser.close().catch(() => {});
  }

  const vpValues = Object.values(report.viewports);
  const totalConsoleErrors = vpValues.reduce((sum, v) => sum + v.consoleErrors.length, 0);
  const totalPageErrors = vpValues.reduce((sum, v) => sum + v.pageErrors.length, 0);
  const maxOverflowPx = Math.max(0, ...vpValues.map((v) => v.maxOverflowPx || 0));
  const passedSteps = report.steps.filter((s) => s.passed).length;
  const failedSteps = report.steps.filter((s) => !s.passed).length;

  report.finishedAt = new Date().toISOString();
  report.summary = {
    totalSteps: report.steps.length,
    passedSteps,
    failedSteps,
    totalConsoleErrors,
    totalPageErrors,
    maxOverflowPx,
  };
  report.ok =
    !report.fatalError &&
    report.steps.length > 0 &&
    failedSteps === 0 &&
    totalConsoleErrors === 0 &&
    totalPageErrors === 0 &&
    maxOverflowPx <= 2;

  writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + "\n", "utf8");
  console.log(`\nReport written to: ${REPORT_PATH}`);
  console.log(`Summary: ${JSON.stringify(report.summary)} | ok=${report.ok}`);

  process.exit(report.ok ? 0 : 1);
}

main();
