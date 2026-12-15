#!/usr/bin/env node
/**
 * Civil, Geospatial LiDAR, Landscape & Specialist Infrastructure E2E QA Script.
 *
 * Manually drives every real UI interaction in:
 *   1) Engineering 3D Studio (`geospatial`, `civil`, `corridor`)
 *   2) Settings -> Administration -> Discipline engineering modules (`G`, `L`, `Y`)
 *   3) Deep-links from Discipline Modules Hub & L-07 Retaining Wall back into Engineering 3D
 *
 * Verifies:
 *   - Live KPI & SVG updates (Geospatial Profile D-D, AS 4678 Retaining Wall Detail A-A,
 *     Road Corridor Typical Cross-Section Detail C-C)
 *   - All G-01..G-14, L-01..L-14, Y-01..Y-14 interactive calculations & validation states
 *   - 0 consoleErrors, 0 pageErrors, and 0px horizontal overflow on Desktop (1440x900)
 *     and Phone (390x844)
 *
 * Usage:
 *   node scripts/e2e-industries/e2e-civil-geospatial-landscape.mjs [url]
 *
 * Default URL: http://127.0.0.1:8129/
 */

import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const require = createRequire("C:/repos/xray-engine-codex-t1/package.json");
const { chromium } = require("playwright");

const url = process.argv[2] || "http://127.0.0.1:8129/";
const REPORT_PATH =
  "C:/Users/danie/.gemini/antigravity/brain/7ae6602f-612a-4d26-838e-30faa2e39d39/industry-qa/report-03-civil-geospatial-landscape.json";

const DESKTOP_VP = { name: "desktop-1440x900", width: 1440, height: 900 };
const PHONE_VP = { name: "phone-390x844", width: 390, height: 844 };

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function parseFirstNumber(text, label) {
  const m = String(text ?? "").replace(/−/g, "-").match(/-?\d+(?:\.\d+)?/);
  if (!m) {
    throw new Error(`Could not parse number for ${label} from "${text}"`);
  }
  return Number(m[0]);
}

async function launchBrowser() {
  const args = [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
  ];
  try {
    return await chromium.launch({ headless: true, args });
  } catch (primaryErr) {
    if (process.platform === "win32") {
      return await chromium.launch({ headless: true, args, channel: "msedge" });
    }
    throw primaryErr;
  }
}

async function createAuditedPage(browser, vp) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 1,
  });
  await context.addInitScript(() => {
    Element.prototype.requestPointerLock = function () {
      return Promise.reject(new DOMException("Pointer lock disabled in QA", "NotSupportedError"));
    };
  });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(String(err?.message || err));
  });
  return { context, page, consoleErrors, pageErrors };
}

async function measureOverflowPx(page) {
  return page.evaluate(() => {
    const docOverflow = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
    const bodyOverflow = Math.max(0, document.body.scrollWidth - window.innerWidth);
    return Math.max(docOverflow, bodyOverflow);
  });
}

async function centerScroll(locator) {
  await locator.evaluate((el) => {
    el.scrollIntoView({ block: "center", inline: "nearest" });
  });
}

async function clickClean(locator) {
  await locator.waitFor({ state: "visible", timeout: 15_000 });
  await centerScroll(locator);
  await locator.click({ timeout: 15_000 });
}

async function fillClean(locator, value) {
  await locator.waitFor({ state: "visible", timeout: 15_000 });
  await centerScroll(locator);
  await locator.fill(String(value));
}

async function selectClean(locator, value) {
  await locator.waitFor({ state: "visible", timeout: 15_000 });
  await centerScroll(locator);
  await locator.selectOption(String(value));
}

async function setRangeClean(locator, value) {
  await locator.waitFor({ state: "visible", timeout: 15_000 });
  await centerScroll(locator);
  await locator.fill(String(value));
}

async function waitForHydratedStudio(page) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90_000 });
  await page.waitForTimeout(400);
}

async function openEngineering3D(page) {
  const expandNav = page.locator('button[aria-label="Expand navigation"]');
  if (await expandNav.isVisible().catch(() => false)) {
    await expandNav.click();
  }
  await clickClean(page.locator('nav[aria-label="Main workflow"] button:text-is("Visualise")'));

  const expandTools = page.locator('button[aria-label="Expand workspace tools"]');
  if (await expandTools.isVisible().catch(() => false)) {
    await expandTools.click();
  }
  await clickClean(page.locator('nav[aria-label="Workspace tools"] button:text-is("3D viewer")'));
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
  await clickClean(engTab);
  await page.locator('[data-engineering-studio-3d="true"]').waitFor({ state: "visible", timeout: 20_000 });
}

async function openDisciplineHub(page) {
  const settingsAside = page.locator('aside.workspace-settings[aria-label="Settings"]');
  if (!(await settingsAside.isVisible().catch(() => false))) {
    const settingsBtn = page.locator('.studio-header-actions button:text-is("Settings")').first();
    if (!(await settingsBtn.isVisible().catch(() => false))) {
      const phoneMenu = page.locator('button[data-testid="phone-header-menu-toggle"]').first();
      if (await phoneMenu.isVisible().catch(() => false)) {
        await phoneMenu.click();
        await page.waitForTimeout(200);
      }
    }
    await clickClean(settingsBtn);
    await settingsAside.waitFor({ state: "visible", timeout: 15_000 });
  }
  await clickClean(
    settingsAside.locator('nav[aria-label="Settings sections"] button:text-is("Administration")'),
  );
  const hub = settingsAside.locator('[data-discipline-hub="true"]');
  await hub.waitFor({ state: "visible", timeout: 15_000 });
  await centerScroll(hub);
  return hub;
}

async function verifyThreeViewport(page, viewportId, expectedInitialStyle) {
  const vp = page.locator(`[data-engineering-3d-viewport="${viewportId}"]`);
  await vp.waitFor({ state: "visible", timeout: 20_000 });
  const alertCount = await vp.locator('[role="alert"]').count();
  assert(alertCount === 0, `${viewportId} rendered WebGL alert`);
  const canvas = vp.locator("canvas").first();
  await canvas.waitFor({ state: "visible", timeout: 20_000 });
  const box = await canvas.boundingBox();
  assert(box && box.width > 180 && box.height >= 200, `${viewportId} canvas invalid box: ${JSON.stringify(box)}`);

  if (expectedInitialStyle) {
    const initialPressed = await vp
      .locator(`button[data-viewport-style="${expectedInitialStyle}"]`)
      .getAttribute("aria-pressed");
    assert(
      initialPressed === "true",
      `${viewportId} expected initial style "${expectedInitialStyle}" aria-pressed="true", got "${initialPressed}"`,
    );
  }

  for (const style of ["solid", "xray", "wireframe"]) {
    const btn = vp.locator(`button[data-viewport-style="${style}"]`);
    await clickClean(btn);
    assert(
      (await btn.getAttribute("aria-pressed")) === "true",
      `${viewportId} style "${style}" did not activate`,
    );
  }
  // Restore initial style
  if (expectedInitialStyle) {
    await clickClean(vp.locator(`button[data-viewport-style="${expectedInitialStyle}"]`));
  }

  for (const preset of ["plan", "side", "iso"]) {
    await clickClean(vp.locator(`button:text-is("${preset}")`));
  }

  return { canvasWidth: Math.round(box.width), canvasHeight: Math.round(box.height) };
}

function kpiValueLocator(scope, labelText) {
  return scope.locator(`.engineering-kpi:has(.engineering-kpi-label:text-is("${labelText}")) .engineering-kpi-value`);
}

function kpiSubLocator(scope, labelText) {
  return scope.locator(`.engineering-kpi:has(.engineering-kpi-label:text-is("${labelText}")) .engineering-kpi-sub`);
}

async function verifyEng3dJurisdictionToggle(page, studio, discLabel) {
  const toggle = studio.locator('[data-engineering-jurisdiction-toggle="true"]');
  const gate = studio.locator('[data-jev-law-gate="true"]');
  await toggle.waitFor({ state: "visible", timeout: 10_000 });
  await gate.waitFor({ state: "visible", timeout: 10_000 });

  // Verify AU mode has no NZBC text
  await clickClean(toggle.locator('button[data-jurisdiction-option="AU"]'));
  await page.waitForTimeout(200);
  assert((await gate.getAttribute("data-jev-jurisdiction")) === "AU", `${discLabel}: gate did not stay AU`);
  const auMain = await studio.locator(".engineering-studio-main").innerText();
  const auRail = await studio.locator("aside.engineering-studio-rail").innerText();
  assert(!/\bNZBC\b/i.test(auMain) && !/\bNZBC\b/i.test(auRail), `${discLabel}: unexpected NZBC text in AU mode`);

  // Switch to NZ mode and confirm zero NCC text
  await clickClean(toggle.locator('button[data-jurisdiction-option="NZ"]'));
  await page.waitForTimeout(200);
  assert((await gate.getAttribute("data-jev-jurisdiction")) === "NZ", `${discLabel}: gate did not switch to NZ`);
  const nzMain = await studio.locator(".engineering-studio-main").innerText();
  const nzRail = await studio.locator("aside.engineering-studio-rail").innerText();
  assert(!/\bNCC\b/i.test(nzMain) && !/\bNCC\b/i.test(nzRail), `${discLabel}: unexpected NCC text in NZ mode`);

  // Restore AU mode
  await clickClean(toggle.locator('button[data-jurisdiction-option="AU"]'));
  await page.waitForTimeout(150);
  assert((await gate.getAttribute("data-jev-jurisdiction")) === "AU", `${discLabel}: gate did not restore AU`);
}

function makeStepRunner(report) {
  return async function runStep(viewportName, id, area, page, fn) {
    const started = Date.now();
    try {
      const evidence = await fn();
      const overflowPx = page ? await measureOverflowPx(page) : 0;
      if (page) {
        assert(overflowPx === 0, `Horizontal overflow detected at step ${id}: ${overflowPx}px`);
      }
      report.steps.push({
        id,
        viewport: viewportName,
        area,
        status: "pass",
        durationMs: Date.now() - started,
        overflowPx,
        evidence: evidence ?? {},
      });
    } catch (err) {
      const overflowPx = page ? await measureOverflowPx(page).catch(() => -1) : 0;
      report.steps.push({
        id,
        viewport: viewportName,
        area,
        status: "fail",
        durationMs: Date.now() - started,
        overflowPx,
        error: String(err?.message || err),
      });
    }
  };
}

async function runDesktopSuite(browser, report, runStep) {
  const { context, page, consoleErrors, pageErrors } = await createAuditedPage(browser, DESKTOP_VP);
  try {
    await runStep(DESKTOP_VP.name, "desktop:hydrate-and-open-engineering-3d", "navigation", page, async () => {
      await waitForHydratedStudio(page);
      await openEngineering3D(page);
      return { url: page.url(), shellVisible: true };
    });

    const studio = page.locator('[data-engineering-studio-3d="true"]');

    // =========================================================================
    // 1. ENGINEERING 3D -> GEOSPATIAL TIN 3D (`geospatial`)
    // =========================================================================
    await runStep(DESKTOP_VP.name, "desktop:eng3d-geospatial-viewport-kpis", "engineering-3d:geospatial", page, async () => {
      await clickClean(studio.locator('button[data-engineering-discipline="geospatial"]'));
      assert(
        (await studio.locator('button[data-engineering-discipline="geospatial"]').getAttribute("aria-selected")) === "true",
        "Geospatial TIN 3D tab not selected",
      );
      const vpInfo = await verifyThreeViewport(page, "geospatial-tin-3d", "solid");
      const tinArea = (await kpiValueLocator(studio, "TIN Area (2D)").textContent())?.trim();
      const tinTri = (await kpiSubLocator(studio, "TIN Area (2D)").textContent())?.trim();
      const ahdVal = (await kpiValueLocator(studio, "MGA56 → AHD").textContent())?.trim();
      const ahdSub = (await kpiSubLocator(studio, "MGA56 → AHD").textContent())?.trim();
      assert(tinArea === "1296 m²", `Expected TIN Area "1296 m²", got "${tinArea}"`);
      assert(tinTri === "288 triangles", `Expected "288 triangles", got "${tinTri}"`);
      assert(ahdVal === "14.82 m", `Expected MGA56 -> AHD "14.82 m", got "${ahdVal}"`);
      assert(ahdSub?.includes("Within 20mm: true"), `Expected Within 20mm: true, got "${ahdSub}"`);
      return { ...vpInfo, tinArea, tinTri, ahdVal, ahdSub };
    });

    await runStep(DESKTOP_VP.name, "desktop:eng3d-geospatial-controls-and-profile-svg", "engineering-3d:geospatial", page, async () => {
      const reliefSlider = studio.locator('.engineering-control-row:has(span:text-is("Terrain Relief Factor")) input[type="range"]');
      const contourSelect = studio.locator('.engineering-control-row:has(span:text-is("Contour Interval")) select');
      const datumSlider = studio.locator('.engineering-control-row:has(span:text-is("Cut / Fill Design Datum Plane")) input[type="range"]');
      const contoursToggle = studio.locator('label:has-text("Contours") input[type="checkbox"]');
      const datumToggle = studio.locator('label:has-text("Cut/Fill Plane") input[type="checkbox"]');
      const lidarToggle = studio.locator('input[data-toggle-lidar="true"]');
      const profileBox = studio.locator('[data-geospatial-profile-detail="true"]');

      const spotBefore = parseFirstNumber(await kpiValueLocator(studio, "Centre Spot RL").textContent(), "spotBefore");
      const segsDefault = parseFirstNumber(await kpiSubLocator(studio, "Contour Isolines").textContent(), "segsDefault");
      const profileBefore = (await profileBox.textContent()) ?? "";
      assert(profileBefore.includes("Design Datum RL 12.60 m"), `Initial profile missing RL 12.60 m: ${profileBefore}`);

      // Adjust Terrain Relief Factor: 1.2 -> 1.8
      await setRangeClean(reliefSlider, "1.8");
      const spotAfter = parseFirstNumber(await kpiValueLocator(studio, "Centre Spot RL").textContent(), "spotAfter");
      assert(spotAfter > spotBefore, `Expected Centre Spot RL to rise with reliefScale 1.2->1.8 (${spotBefore} -> ${spotAfter})`);

      // Change Contour Interval: 0.5 -> 0.25 -> 1
      await selectClean(contourSelect, "0.25");
      const segsFine = parseFirstNumber(await kpiSubLocator(studio, "Contour Isolines").textContent(), "segsFine");
      assert(segsFine > segsDefault, `Expected 0.25 m contour interval to increase segments (${segsDefault} -> ${segsFine})`);

      await selectClean(contourSelect, "1");
      const segsCoarse = parseFirstNumber(await kpiSubLocator(studio, "Contour Isolines").textContent(), "segsCoarse");
      assert(segsCoarse < segsDefault, `Expected 1.00 m contour interval to decrease segments (${segsDefault} -> ${segsCoarse})`);
      await selectClean(contourSelect, "0.5");

      // Shift Cut / Fill Design Datum Plane: 12.6 -> 14.0
      await setRangeClean(datumSlider, "14");
      const profileAfter = (await profileBox.textContent()) ?? "";
      assert(profileAfter.includes("Design Datum RL 14.00 m"), `Profile header did not update to RL 14.00 m: ${profileAfter}`);
      assert(profileAfter.includes("Design Finished Grade RL 14.00 m AHD"), `Profile SVG text did not update to RL 14.00 m AHD`);

      // Toggle Draped Contours & Cut/Fill Plane checkboxes
      await clickClean(contoursToggle);
      assert(!(await contoursToggle.isChecked()), "Draped Contours did not uncheck");
      await clickClean(contoursToggle);
      assert(await contoursToggle.isChecked(), "Draped Contours did not recheck");

      await clickClean(datumToggle);
      assert(!(await datumToggle.isChecked()), "Cut/Fill Plane did not uncheck");
      await clickClean(datumToggle);
      assert(await datumToggle.isChecked(), "Cut/Fill Plane did not recheck");

      // Toggle 3D LiDAR Point Cloud (G-08)
      await clickClean(lidarToggle);
      assert(!(await lidarToggle.isChecked()), "3D LiDAR Cloud did not uncheck");
      await clickClean(lidarToggle);
      assert(await lidarToggle.isChecked(), "3D LiDAR Cloud did not recheck");

      await verifyEng3dJurisdictionToggle(page, studio, "geospatial");

      return { spotBefore, spotAfter, segsDefault, segsFine, segsCoarse, datumUpdatedTo: "14.00 m", lidarToggled: true, auNzVerified: true };
    });

    // =========================================================================
    // 2. ENGINEERING 3D -> CIVIL RETAINING WALL 3D (`civil`)
    // =========================================================================
    await runStep(DESKTOP_VP.name, "desktop:eng3d-civil-retaining-wall-and-svg-sync", "engineering-3d:civil", page, async () => {
      await clickClean(studio.locator('button[data-engineering-discipline="civil"]'));
      assert(
        (await studio.locator('button[data-engineering-discipline="civil"]').getAttribute("aria-selected")) === "true",
        "Civil Retaining Wall 3D tab not selected",
      );
      const vpInfo = await verifyThreeViewport(page, "civil-retaining-3d", "xray");

      const detailBox = studio.locator('[data-retaining-wall-detail="true"]');
      const hBefore = (await kpiValueLocator(studio, "Retained H").textContent())?.trim();
      const volBefore = (await kpiValueLocator(studio, "Total Concrete").textContent())?.trim();
      const rampVal = (await kpiValueLocator(studio, "AS 1428.1:2021 Ramp (Australia)").textContent())?.trim();
      const rampSub = (await kpiSubLocator(studio, "AS 1428.1:2021 Ramp (Australia)").textContent())?.trim();
      assert(hBefore === "2.20 m", `Expected baseline Retained H "2.20 m", got "${hBefore}"`);
      assert(volBefore === "13.58 m³", `Expected baseline Total Concrete "13.58 m³", got "${volBefore}"`);
      assert(rampVal === "1:15.0" && rampSub?.includes("Within AS 1428.1:2021"), `Unexpected AS 1428.1:2021 Ramp KPI: ${rampVal} / ${rampSub}`);

      const svgBefore = (await detailBox.textContent()) ?? "";
      assert(svgBefore.includes("Top 12.20 m AHD") && svgBefore.includes("Total Concrete: 13.58 m³"), `Section Detail A-A baseline mismatch: ${svgBefore}`);

      // Raise Top of Wall Elevation: 12.2 -> 13.6
      const topSlider = studio.locator('.engineering-control-row:has(span:text-is("Top of Wall Elevation (AHD)")) input[type="range"]');
      await setRangeClean(topSlider, "13.6");
      const hAfterTop = (await kpiValueLocator(studio, "Retained H").textContent())?.trim();
      const volAfterTop = (await kpiValueLocator(studio, "Total Concrete").textContent())?.trim();
      const svgAfterTop = (await detailBox.textContent()) ?? "";
      assert(hAfterTop === "3.60 m", `Expected Retained H "3.60 m", got "${hAfterTop}"`);
      assert(volAfterTop === "18.48 m³", `Expected Total Concrete "18.48 m³", got "${volAfterTop}"`);
      assert(
        svgAfterTop.includes("Top 13.60 m AHD") && svgAfterTop.includes("H = 3.60m") && svgAfterTop.includes("Total Concrete: 18.48 m³"),
        `Section Detail A-A did not live-update after Top RL change: ${svgAfterTop}`,
      );

      // Lower Base Elevation (10.0 -> 9.0) and extend Wall Run Length (14 -> 20)
      const baseSlider = studio.locator('.engineering-control-row:has(span:text-is("Base Elevation (AHD)")) input[type="range"]');
      const lenSlider = studio.locator('.engineering-control-row:has(span:text-is("Wall Run Length")) input[type="range"]');
      await setRangeClean(baseSlider, "9");
      await setRangeClean(lenSlider, "20");
      const hAfterFull = (await kpiValueLocator(studio, "Retained H").textContent())?.trim();
      const volAfterFull = (await kpiValueLocator(studio, "Total Concrete").textContent())?.trim();
      const svgAfterFull = (await detailBox.textContent()) ?? "";
      assert(hAfterFull === "4.60 m", `Expected Retained H "4.60 m", got "${hAfterFull}"`);
      assert(volAfterFull === "31.40 m³", `Expected Total Concrete "31.40 m³", got "${volAfterFull}"`);
      assert(svgAfterFull.includes("Base 9.00 m AHD") && svgAfterFull.includes("Total Concrete: 31.40 m³"), `Section Detail A-A did not update Base/Length: ${svgAfterFull}`);

      // Toggle N16 Rebar Cage and Backfill Cutaway checkboxes
      const rebarToggle = studio.locator('label:has-text("N16 Rebar Cage") input[type="checkbox"]');
      const cutawayToggle = studio.locator('label:has-text("Backfill Cutaway") input[type="checkbox"]');
      await clickClean(rebarToggle);
      assert(!(await rebarToggle.isChecked()), "N16 Rebar Cage did not uncheck");
      await clickClean(rebarToggle);
      assert(await rebarToggle.isChecked(), "N16 Rebar Cage did not recheck");

      await clickClean(cutawayToggle);
      assert(!(await cutawayToggle.isChecked()), "Backfill Cutaway did not uncheck");
      await clickClean(cutawayToggle);
      assert(await cutawayToggle.isChecked(), "Backfill Cutaway did not recheck");

      await verifyEng3dJurisdictionToggle(page, studio, "civil");

      return { ...vpInfo, volBefore, volAfterTop, volAfterFull, hAfterFull, auNzVerified: true };
    });

    // =========================================================================
    // 3. ENGINEERING 3D -> ROAD CORRIDOR 3D (`corridor`)
    // =========================================================================
    await runStep(DESKTOP_VP.name, "desktop:eng3d-road-corridor-and-section-cc-sync", "engineering-3d:corridor", page, async () => {
      await clickClean(studio.locator('button[data-engineering-discipline="corridor"]'));
      assert(
        (await studio.locator('button[data-engineering-discipline="corridor"]').getAttribute("aria-selected")) === "true",
        "Road Corridor 3D tab not selected",
      );
      const vpInfo = await verifyThreeViewport(page, "road-corridor-3d", "solid");

      const detailCC = studio.locator('[data-road-corridor-detail="true"]');
      const cutBefore = parseFirstNumber(await kpiValueLocator(studio, "Cut Volume").textContent(), "cutBefore");
      const fillBefore = parseFirstNumber(await kpiValueLocator(studio, "Fill Volume").textContent(), "fillBefore");
      const netBefore = parseFirstNumber(await kpiValueLocator(studio, "Net Balance").textContent(), "netBefore");
      const sweptVal = (await kpiValueLocator(studio, "19m Semi Swept").textContent())?.trim();
      const sweptSub = (await kpiSubLocator(studio, "19m Semi Swept").textContent())?.trim();
      assert(sweptVal === "5.82 m", `Expected 19m Semi Swept "5.82 m", got "${sweptVal}"`);
      assert(sweptSub === "Steer 33.3°", `Expected "Steer 33.3°", got "${sweptSub}"`);

      const ccBefore = (await detailCC.textContent()) ?? "";
      assert(ccBefore.includes("Fill Embankment Section"), `Expected baseline Fill Embankment Section: ${ccBefore}`);

      // Shift CH 130 Cut/Fill depth: -1.4 -> +1.8
      const depthSlider = studio.locator('.engineering-control-row:has(span:text-is("CH 130 Cut / Fill Depth (+Cut / −Fill)")) input[type="range"]');
      await setRangeClean(depthSlider, "1.8");
      const cutAfterGrade = parseFirstNumber(await kpiValueLocator(studio, "Cut Volume").textContent(), "cutAfterGrade");
      const fillAfterGrade = parseFirstNumber(await kpiValueLocator(studio, "Fill Volume").textContent(), "fillAfterGrade");
      const netAfterGrade = parseFirstNumber(await kpiValueLocator(studio, "Net Balance").textContent(), "netAfterGrade");
      assert(cutAfterGrade > cutBefore, `Cut Volume did not rise (${cutBefore} -> ${cutAfterGrade})`);
      assert(fillAfterGrade < fillBefore, `Fill Volume did not drop (${fillBefore} -> ${fillAfterGrade})`);
      assert(netAfterGrade > netBefore, `Net Balance did not shift positive (${netBefore} -> ${netAfterGrade})`);

      const ccAfterGrade = (await detailCC.textContent()) ?? "";
      assert(
        ccAfterGrade.includes("Cut Batter Section") && ccAfterGrade.includes("Depth 1.8 m"),
        `Section Detail C-C did not flip to Cut Batter Section: ${ccAfterGrade}`,
      );

      // Widen Carriageway Width: 8.5 -> 12.0
      const widthSlider = studio.locator('.engineering-control-row:has(span:text-is("Carriageway Width")) input[type="range"]');
      await setRangeClean(widthSlider, "12");
      const cutAfterWidth = parseFirstNumber(await kpiValueLocator(studio, "Cut Volume").textContent(), "cutAfterWidth");
      const ccAfterWidth = (await detailCC.textContent()) ?? "";
      assert(cutAfterWidth > cutAfterGrade, `Cut Volume did not rise after widening carriageway (${cutAfterGrade} -> ${cutAfterWidth})`);
      assert(ccAfterWidth.includes("Carriageway W = 12.0 m"), `Section C-C did not update Carriageway W = 12.0 m`);

      // Flatten Batter Slope: 1.5 -> 2.5
      const batterSlider = studio.locator('.engineering-control-row:has(span:text-is("Batter Slope (H:1V)")) input[type="range"]');
      await setRangeClean(batterSlider, "2.5");
      const cutAfterBatter = parseFirstNumber(await kpiValueLocator(studio, "Cut Volume").textContent(), "cutAfterBatter");
      const ccAfterBatter = (await detailCC.textContent()) ?? "";
      assert(cutAfterBatter > cutAfterWidth, `Cut Volume did not rise after flattening batter (${cutAfterWidth} -> ${cutAfterBatter})`);
      assert(ccAfterBatter.includes("2.5H : 1V Cut Batter"), `Section C-C did not update 2.5H : 1V Cut Batter`);

      await verifyEng3dJurisdictionToggle(page, studio, "corridor");

      return {
        ...vpInfo,
        cutBefore,
        cutAfterGrade,
        cutAfterWidth,
        cutAfterBatter,
        fillBefore,
        fillAfterGrade,
        netBefore,
        netAfterGrade,
        sweptVal,
        auNzVerified: true,
      };
    });

    // =========================================================================
    // 4. SETTINGS -> ADMINISTRATION -> MODULE G (GEOSPATIAL & SURVEY, G-01..G-14)
    // =========================================================================
    await runStep(DESKTOP_VP.name, "desktop:module-G-geospatial-G01-to-G14", "settings:module-G", page, async () => {
      const hub = await openDisciplineHub(page);
      await clickClean(hub.locator('button[data-discipline-tab="G"]'));
      const gPanel = hub.locator('[data-geospatial-survey-panel="true"]');
      await gPanel.waitFor({ state: "visible", timeout: 15_000 });

      // G-01: GDA2020 / MGA56 Helmert + Geoid
      const g01 = gPanel.locator('section[data-g01-panel="true"]');
      assert((await g01.locator("[data-g01-status]").getAttribute("data-g01-status")) === "within-tolerance", "G-01 baseline not within-tolerance");
      assert((await g01.locator("[data-g01-ahd]").getAttribute("data-g01-ahd")) === "14.820", "G-01 baseline AHD != 14.820");
      await fillClean(g01.locator('input[aria-label="Geoid undulation N in metres"]'), "41.300");
      assert((await g01.locator("[data-g01-status]").getAttribute("data-g01-status")) === "out-of-tolerance", "G-01 did not flag out-of-tolerance");
      assert((await g01.locator("[data-g01-ahd]").getAttribute("data-g01-ahd")) === "14.770", "G-01 updated AHD != 14.770");
      await fillClean(g01.locator('input[aria-label="Geoid undulation N in metres"]'), "41.250");

      // G-02: CSV survey point import + unit toggle + duplicate rejection
      const g02 = gPanel.locator('section[data-g02-panel="true"]');
      assert((await g02.locator("[data-g02-count]").getAttribute("data-g02-count")) === "3", "G-02 default count != 3");
      await clickClean(g02.locator('button:text-is("Unit: mm")'));
      assert((await g02.locator('button:text-is("Unit: mm")').getAttribute("aria-pressed")) === "true", "G-02 mm toggle failed");
      await clickClean(g02.locator('button:text-is("Unit: m")'));
      const csvBox = g02.locator('textarea[aria-label="Survey point CSV input"]');
      const originalCsv = await csvBox.inputValue();
      await fillClean(csvBox, `${originalCsv}\nSP-04,500155.000,6958210.000,15.200,PEG,"Corner peg"`);
      assert((await g02.locator("[data-g02-count]").getAttribute("data-g02-count")) === "4", "G-02 did not import 4th CSV point");
      await fillClean(csvBox, `${originalCsv}\nBM-01,500155.000,6958210.000,15.200,BM,"Dup"`);
      assert((await g02.locator("[data-g02-status]").getAttribute("data-g02-status")) === "error", "G-02 did not reject duplicate pointId");
      await fillClean(csvBox, originalCsv);

      // G-03: Bowditch traverse closure
      const g03 = gPanel.locator('section[data-g03-panel="true"]');
      assert((await g03.locator("[data-g03-misclosure]").getAttribute("data-g03-misclosure")) === "0.0300", "G-03 default misclosure != 0.0300");
      await fillClean(g03.locator('input[aria-label="Traverse leg 1 distance m"]'), "100.08");
      assert((await g03.locator("[data-g03-misclosure]").getAttribute("data-g03-misclosure")) === "0.0800", "G-03 updated misclosure != 0.0800");
      assert((await g03.locator("[data-g03-precision]").getAttribute("data-g03-precision")) === "5001", "G-03 updated precision != 5001");

      // G-04: GNSS / Total Station obs quality & round-trip
      const g04 = gPanel.locator('section[data-g04-panel="true"]');
      assert((await g04.locator("[data-g04-accepted]").getAttribute("data-g04-accepted")) === "2", "G-04 default accepted != 2");
      assert((await g04.locator("[data-g04-roundtrip]").getAttribute("data-g04-roundtrip")) === "true", "G-04 roundtrip != true");
      await fillClean(g04.locator('input[aria-label="Maximum PDOP limit"]'), "1.4");
      assert((await g04.locator("[data-g04-accepted]").getAttribute("data-g04-accepted")) === "1", "G-04 tightened PDOP accepted != 1");

      // G-05: COGO parcel closed vs bowtie
      const g05 = gPanel.locator('section[data-g05-panel="true"]');
      assert((await g05.locator("[data-g05-area]").getAttribute("data-g05-area")) === "1000.00", "G-05 default area != 1000.00");
      await clickClean(g05.locator('button:text-is("Self-intersecting bowtie")'));
      assert((await g05.locator("[data-g05-area]").getAttribute("data-g05-area")) === "null", "G-05 bowtie area not null");
      await clickClean(g05.locator('button:text-is("Closed rectangle")'));

      // G-06: Constrained TIN & breaklines
      const g06 = gPanel.locator('section[data-g06-panel="true"]');
      assert((await g06.locator("[data-g06-kept]").getAttribute("data-g06-kept")) === "7", "G-06 default kept != 7");
      assert((await g06.locator("[data-g06-breaklines]").getAttribute("data-g06-breaklines")) === "true", "G-06 default breaklines != true");
      await clickClean(g06.locator("button.pill"));
      assert((await g06.locator("[data-g06-kept]").getAttribute("data-g06-kept")) === "5", "G-06 dropped kept != 5");
      assert((await g06.locator("[data-g06-breaklines]").getAttribute("data-g06-breaklines")) === "false", "G-06 dropped breaklines != false");
      await clickClean(g06.locator("button.pill"));
      assert((await g06.locator("[data-g06-breaklines]").getAttribute("data-g06-breaklines")) === "true", "G-06 restore failed");

      // G-07: Contours & spot elevation (on surface vs inside hole)
      const g07 = gPanel.locator('section[data-g07-panel="true"]');
      assert((await g07.locator("[data-g07-spot]").getAttribute("data-g07-spot")) === "10.600", "G-07 default spot != 10.600");
      await fillClean(g07.locator('input[aria-label="Spot query Y m"]'), "10");
      assert((await g07.locator("[data-g07-spot]").getAttribute("data-g07-spot")) === "null", "G-07 hole query not null");
      await fillClean(g07.locator('input[aria-label="Spot query Y m"]'), "4");

      // G-08: LiDAR point-cloud voxel indexing & indexOnly toggle
      const g08 = gPanel.locator('section[data-g08-panel="true"]');
      const voxels1m = Number(await g08.locator("[data-g08-voxels]").getAttribute("data-g08-voxels"));
      await fillClean(g08.locator('input[aria-label="Voxel size m"]'), "0.5");
      const voxelsHalfM = Number(await g08.locator("[data-g08-voxels]").getAttribute("data-g08-voxels"));
      assert(voxelsHalfM > voxels1m, `G-08 voxel count did not increase at 0.5m (${voxels1m} -> ${voxelsHalfM})`);
      await clickClean(g08.locator("button.pill"));
      const g08Text = (await g08.locator('[role="status"]').textContent()) ?? "";
      assert(g08Text.includes("Retained: 48"), `G-08 retain points mode failed: ${g08Text}`);

      // G-09: Control registration & outlier exclusion
      const g09 = gPanel.locator('section[data-g09-panel="true"]');
      assert((await g09.locator("[data-g09-excluded]").getAttribute("data-g09-excluded")) === "CP-BAD", "G-09 did not exclude CP-BAD");
      await fillClean(g09.locator('input[aria-label="Registration outlier threshold m"]'), "1.0");
      assert((await g09.locator("[data-g09-excluded]").getAttribute("data-g09-excluded")) === "", "G-09 loosened threshold still excluded outlier");
      assert(Number(await g09.locator("[data-g09-rmse]").getAttribute("data-g09-rmse")) > 0, "G-09 RMSE should exceed 0 with CP-BAD included");

      // G-10: Scan-to-model review RMSE check
      const g10 = gPanel.locator('section[data-g10-panel="true"]');
      assert((await g10.locator("[data-g10-accepted]").getAttribute("data-g10-accepted")) === "true", "G-10 baseline not accepted");
      await fillClean(g10.locator('input[aria-label="Scan-to-model fit RMSE mm"]'), "7.5");
      assert((await g10.locator("[data-g10-accepted]").getAttribute("data-g10-accepted")) === "false", "G-10 did not reject 7.5mm RMSE");

      // G-11: Drone orthophoto GSD scaling
      const g11 = gPanel.locator('section[data-g11-panel="true"]');
      assert((await g11.locator("[data-g11-gsd]").getAttribute("data-g11-gsd")) === "1.64", "G-11 60m GSD != 1.64");
      await fillClean(g11.locator('input[aria-label="Drone flight altitude AGL m"]'), "120");
      assert((await g11.locator("[data-g11-gsd]").getAttribute("data-g11-gsd")) === "3.29", "G-11 120m GSD != 3.29");
      assert((await g11.locator("[data-g11-width]").getAttribute("data-g11-width")) === "180.00", "G-11 120m width != 180.00");

      // G-12: GIS spatial bounding-box filter
      const g12 = gPanel.locator('section[data-g12-panel="true"]');
      assert((await g12.locator("[data-g12-count]").getAttribute("data-g12-count")) === "1", "G-12 utilities count != 1");
      await clickClean(g12.locator('button:text-is("Layer: all")'));
      assert((await g12.locator("[data-g12-count]").getAttribute("data-g12-count")) === "2", "G-12 all layers count != 2");
      assert((await g12.locator("[data-g12-ids]").getAttribute("data-g12-ids")) === "GIS-101,GIS-201", "G-12 IDs mismatch");

      // G-13: Stakeout export & readback tamper detection
      const g13 = gPanel.locator('section[data-g13-panel="true"]');
      assert((await g13.locator("[data-g13-verified]").getAttribute("data-g13-verified")) === "true", "G-13 clean export not verified");
      await clickClean(g13.locator('button:text-is("Export unit: mm")'));
      assert((await g13.locator("[data-g13-unit]").getAttribute("data-g13-unit")) === "mm", "G-13 unit switch to mm failed");
      await clickClean(g13.locator('button:text-is("Simulate readback ID tamper")'));
      assert((await g13.locator("[data-g13-verified]").getAttribute("data-g13-verified")) === "false", "G-13 tamper not caught");
      await clickClean(g13.locator('button:text-is("Restore clean export")'));
      assert((await g13.locator("[data-g13-verified]").getAttribute("data-g13-verified")) === "true", "G-13 restore failed");

      // G-14: Deformation epoch monitoring confidence k
      const g14 = gPanel.locator('section[data-g14-panel="true"]');
      assert((await g14.locator("[data-g14-movement]").getAttribute("data-g14-movement")) === "1", "G-14 baseline movement != 1");
      await fillClean(g14.locator('input[aria-label="Deformation confidence k"]'), "4.5");
      assert((await g14.locator("[data-g14-movement]").getAttribute("data-g14-movement")) === "0", "G-14 k=4.5 movement != 0");
      assert((await g14.locator("[data-g14-threshold]").getAttribute("data-g14-threshold")) === "0.0225", "G-14 k=4.5 threshold != 0.0225");

      return { modulesChecked: "G-01..G-14", voxels1m, voxelsHalfM };
    });

    // =========================================================================
    // 5. SETTINGS -> ADMINISTRATION -> MODULE L (LANDSCAPE & SITE, L-01..L-14)
    // =========================================================================
    await runStep(DESKTOP_VP.name, "desktop:module-L-landscape-L01-to-L14", "settings:module-L", page, async () => {
      const hub = await openDisciplineHub(page);
      await clickClean(hub.locator('button[data-discipline-tab="L"]'));
      const lPanel = hub.locator('[data-landscape-design-panel="true"]');
      await lPanel.waitFor({ state: "visible", timeout: 15_000 });

      // L-01: Site setbacks & out-of-lot overrun
      const l01 = lPanel.locator('section[data-l01-panel="true"]');
      assert((await l01.locator("[data-l01-result]").getAttribute("data-l01-within")) === "true", "L-01 baseline not within setbacks");
      await fillClean(l01.locator('input[aria-label="Footprint min X (m)"]'), "1.0");
      assert((await l01.locator("[data-l01-result]").getAttribute("data-l01-within")) === "false", "L-01 encroachment not flagged");
      await fillClean(l01.locator('input[aria-label="Footprint max X (m)"]'), "19.0");
      assert((await l01.locator("[data-l01-result]").getAttribute("data-l01-out-of-lot")) === "true", "L-01 out-of-lot not flagged");

      // L-02: Grading slope ponding & catchment runoff
      const l02 = lPanel.locator('section[data-l02-panel="true"]');
      assert((await l02.locator("[data-l02-ponding]").getAttribute("data-l02-ponding")) === "false", "L-02 default ponding should be false");
      await fillClean(l02.locator('input[aria-label="Grading high point (m)"]'), "12.2");
      assert((await l02.locator("[data-l02-ponding]").getAttribute("data-l02-ponding")) === "true", "L-02 flat slope did not flag ponding");
      await fillClean(l02.locator('input[aria-label="Rainfall intensity (mm/hr)"]'), "130");
      assert((await l02.locator("[data-l02-runoff]").getAttribute("data-l02-runoff")) === "12.19", "L-02 doubled runoff != 12.19");

      // L-03: Grid cut/fill earthworks & swell factor
      const l03 = lPanel.locator('section[data-l03-panel="true"]');
      const cut0 = Number(await l03.locator("[data-l03-cut]").getAttribute("data-l03-cut"));
      await fillClean(l03.locator('input[aria-label="Proposed cell [0][0] (m)"]'), "9.2");
      const cut1 = Number(await l03.locator("[data-l03-cut]").getAttribute("data-l03-cut"));
      assert(cut1 > cut0, `L-03 cut volume did not rise (${cut0} -> ${cut1})`);
      const bulk1 = Number(await l03.locator("[data-l03-bulked]").getAttribute("data-l03-bulked"));
      await fillClean(l03.locator('input[aria-label="Earthworks swell factor"]'), "1.35");
      const bulk2 = Number(await l03.locator("[data-l03-bulked]").getAttribute("data-l03-bulked"));
      assert(bulk2 > bulk1, `L-03 bulked cut did not rise with swell factor (${bulk1} -> ${bulk2})`);

      // L-04: Planting layout (triangular -> square) & spacing
      const l04 = lPanel.locator('section[data-l04-panel="true"]');
      assert((await l04.locator("[data-l04-total]").getAttribute("data-l04-total")) === "251", "L-04 triangular @ 0.5m != 251");
      await selectClean(l04.locator('select[aria-label="Planting layout"]'), "square");
      assert((await l04.locator("[data-l04-total]").getAttribute("data-l04-total")) === "216", "L-04 square @ 0.5m != 216");
      await fillClean(l04.locator('input[aria-label="Planting spacing (m)"]'), "0.4");
      assert((await l04.locator("[data-l04-total]").getAttribute("data-l04-total")) === "338", "L-04 square @ 0.4m != 338");

      // L-05: Irrigation hydraulics (pressure & mainline capacity)
      const l05 = lPanel.locator('section[data-l05-panel="true"]');
      assert((await l05.locator("[data-l05-pressure-ok]").getAttribute("data-l05-pressure-ok")) === "true", "L-05 default pressure not ok");
      assert((await l05.locator("[data-l05-capacity-ok]").getAttribute("data-l05-capacity-ok")) === "true", "L-05 default capacity not ok");
      await fillClean(l05.locator('input[aria-label="Irrigation supply pressure (kPa)"]'), "250");
      assert((await l05.locator("[data-l05-pressure-ok]").getAttribute("data-l05-pressure-ok")) === "false", "L-05 low supply pressure not flagged");
      await fillClean(l05.locator('input[aria-label="Mainline capacity (L/min)"]'), "25");
      assert((await l05.locator("[data-l05-capacity-ok]").getAttribute("data-l05-capacity-ok")) === "false", "L-05 low mainline cap not flagged");

      // L-06: Hardscape paving patterns (running -> stack)
      const l06 = lPanel.locator('section[data-l06-panel="true"]');
      assert((await l06.locator("[data-l06-full]").getAttribute("data-l06-full")) === "39", "L-06 running full != 39");
      assert((await l06.locator("[data-l06-cut]").getAttribute("data-l06-cut")) === "6", "L-06 running cut != 6");
      await selectClean(l06.locator('select[aria-label="Paving pattern"]'), "stack");
      assert((await l06.locator("[data-l06-full]").getAttribute("data-l06-full")) === "42", "L-06 stack full != 42");
      assert((await l06.locator("[data-l06-cut]").getAttribute("data-l06-cut")) === "0", "L-06 stack cut != 0");

      // L-07: AS 4678 Retaining wall quantities & embedded Section Detail A-A SVG
      const l07 = lPanel.locator('section[data-l07-panel="true"]');
      assert((await l07.locator("[data-l07-height]").getAttribute("data-l07-height")) === "1.80", "L-07 baseline height != 1.80");
      assert((await l07.locator("[data-l07-total-vol]").getAttribute("data-l07-total-vol")) === "11.69", "L-07 baseline total vol != 11.69");
      await fillClean(l07.locator('input[aria-label="Retaining wall top elevation (m)"]'), "12.6");
      assert((await l07.locator("[data-l07-height]").getAttribute("data-l07-height")) === "2.60", "L-07 updated height != 2.60");
      assert((await l07.locator("[data-l07-total-vol]").getAttribute("data-l07-total-vol")) === "14.49", "L-07 updated total vol != 14.49");
      const l07SvgText = (await l07.locator('[data-retaining-wall-detail="true"]').textContent()) ?? "";
      assert(l07SvgText.includes("Top 12.60 m AHD") && l07SvgText.includes("Total Concrete: 14.49 m³"), `L-07 Detail A-A SVG did not update: ${l07SvgText}`);

      // L-08: AS 1428.1-2021 accessible ramp compliance + NZS-4121-2001-NZ + ISO 21542 toggle
      const l08 = lPanel.locator('section[data-l08-panel="true"]');
      assert((await l08.locator("[data-l08-within]").getAttribute("data-l08-within")) === "false", "L-08 6.5m/0.5m ramp should fail AS 1428.1 1:14");
      await fillClean(l08.locator('input[aria-label="Accessible run (m)"]'), "7.5");
      assert((await l08.locator("[data-l08-within]").getAttribute("data-l08-within")) === "true", "L-08 7.5m/0.5m ramp should pass AS 1428.1");
      await fillClean(l08.locator('input[aria-label="Accessible run (m)"]'), "6.5");
      const criteriaSelect = l08.locator('select[aria-label="Accessible criteria preset"]');
      assert((await criteriaSelect.locator('option[value="NZS-4121-2001-NZ"]').count()) === 1, "L-08 missing NZS-4121-2001-NZ option");
      await selectClean(criteriaSelect, "NZS-4121-2001-NZ");
      assert((await l08.locator("[data-l08-within]").getAttribute("data-l08-within")) === "true", "L-08 6.5m ramp should pass NZS-4121-2001-NZ 1:12");
      await selectClean(criteriaSelect, "ISO-21542-2021-INT");
      assert((await l08.locator("[data-l08-within]").getAttribute("data-l08-within")) === "true", "L-08 6.5m ramp should pass ISO 21542 1:12");
      await selectClean(criteriaSelect, "AS-1428.1-2021-AU");

      // L-09: Street furniture & lighting reconciliation
      const l09 = lPanel.locator('section[data-l09-panel="true"]');
      assert((await l09.locator("[data-l09-reconciled]").getAttribute("data-l09-reconciled")) === "true", "L-09 default not reconciled");
      await clickClean(l09.locator("button.pill"));
      assert((await l09.locator("[data-l09-reconciled]").getAttribute("data-l09-reconciled")) === "false", "L-09 unscheduled bollard not caught");
      await clickClean(l09.locator("button.pill"));

      // L-10: AS 4970:2009 Tree Protection Zone
      const l10 = lPanel.locator('section[data-l10-panel="true"]');
      assert((await l10.locator("[data-l10-tpz]").getAttribute("data-l10-tpz")) === "7.80", "L-10 TPZ != 7.80");
      assert((await l10.locator("[data-l10-encroached]").getAttribute("data-l10-encroached")) === "true", "L-10 6.0m should encroach 7.80m TPZ");
      await fillClean(l10.locator('input[aria-label="Nearest works distance (m)"]'), "8.5");
      assert((await l10.locator("[data-l10-encroached]").getAttribute("data-l10-encroached")) === "false", "L-10 8.5m should clear 7.80m TPZ");

      // L-11: Erosion sediment basin & WSUD sizing
      const l11 = lPanel.locator('section[data-l11-panel="true"]');
      assert((await l11.locator("[data-l11-basin]").getAttribute("data-l11-basin")) === "504.0", "L-11 clearing basin != 504.0");
      await selectClean(l11.locator('select[aria-label="Erosion stage"]'), "stabilised-landscape");
      assert((await l11.locator("[data-l11-basin]").getAttribute("data-l11-basin")) === "346.5", "L-11 stabilised basin != 346.5");
      await fillClean(l11.locator('input[aria-label="WSUD design rainfall (mm)"]'), "60");
      assert((await l11.locator("[data-l11-basin]").getAttribute("data-l11-basin")) === "462.0", "L-11 60mm rainfall basin != 462.0");

      // L-12: Playground fall-zone clearance audit
      const l12 = lPanel.locator('section[data-l12-panel="true"]');
      assert((await l12.locator("[data-l12-all-within]").getAttribute("data-l12-all-within")) === "false", "L-12 default swing clearance should fail");
      await fillClean(l12.locator('input[aria-label="Swing actual clearance (m)"]'), "2.5");
      assert((await l12.locator("[data-l12-all-within]").getAttribute("data-l12-all-within")) === "true", "L-12 2.5m clearance should pass");
      assert((await l12.locator("[data-l12-deficits]").getAttribute("data-l12-deficits")) === "0", "L-12 deficits != 0");

      // L-13: BAM 2020 habitat & biodiversity hectares
      const l13 = lPanel.locator('section[data-l13-panel="true"]');
      assert((await l13.locator("[data-l13-habitat-ha]").getAttribute("data-l13-habitat-ha")) === "2.735", "L-13 default habitat ha != 2.735");
      await fillClean(l13.locator('input[aria-label="Habitat patch 1 condition score"]'), "0.80");
      assert((await l13.locator("[data-l13-habitat-ha]").getAttribute("data-l13-habitat-ha")) === "2.935", "L-13 updated habitat ha != 2.935");

      // L-14: Landscape maintenance handover package
      const l14 = lPanel.locator('section[data-l14-panel="true"]');
      assert((await l14.locator("[data-l14-complete]").getAttribute("data-l14-complete")) === "false", "L-14 default should be incomplete");
      await clickClean(l14.locator("button.pill"));
      assert((await l14.locator("[data-l14-complete]").getAttribute("data-l14-complete")) === "true", "L-14 linking IRR-ZONE-2 should complete handover");

      return { modulesChecked: "L-01..L-14", l07UpdatedVol: "14.49 m³", l08As1428Verified: true };
    });

    // =========================================================================
    // 6. SETTINGS -> ADMINISTRATION -> MODULE Y (SPECIALIST INFRASTRUCTURE, Y-01..Y-14)
    // =========================================================================
    await runStep(DESKTOP_VP.name, "desktop:module-Y-specialist-Y01-to-Y14", "settings:module-Y", page, async () => {
      const hub = await openDisciplineHub(page);
      await clickClean(hub.locator('button[data-discipline-tab="Y"]'));
      const yPanel = hub.locator('[data-specialist-assets-panel="true"]');
      await yPanel.waitFor({ state: "visible", timeout: 15_000 });

      // Y-01: Road corridor cut/fill
      const y01 = yPanel.locator('section[data-y01-panel="true"]');
      const y01Cut0 = Number(await y01.locator("[data-y01-cut]").getAttribute("data-y01-cut"));
      await fillClean(y01.locator('input[aria-label="Y-01 mid-station cut fill depth m"]'), "1.5");
      const y01Cut1 = Number(await y01.locator("[data-y01-cut]").getAttribute("data-y01-cut"));
      assert(y01Cut1 > y01Cut0, `Y-01 cut volume did not rise (${y01Cut0} -> ${y01Cut1})`);

      // Y-02: 19m Semi-Trailer swept path & steer lock limit
      const y02 = yPanel.locator('section[data-y02-panel="true"]');
      assert((await y02.locator("[data-y02-swept-width]").getAttribute("data-y02-swept-width")) === "5.82", "Y-02 default swept width != 5.82");
      assert((await y02.locator("[data-y02-steer-ok]").getAttribute("data-y02-steer-ok")) === "true", "Y-02 default steer not ok");
      await fillClean(y02.locator('input[aria-label="Y-02 rear axle radius m"]'), "10");
      assert((await y02.locator("[data-y02-steer-ok]").getAttribute("data-y02-steer-ok")) === "false", "Y-02 R=10m should exceed 38 deg steer limit");
      assert((await y02.locator("[data-y02-swept-width]").getAttribute("data-y02-swept-width")) === "6.71", "Y-02 R=10m swept width != 6.71");

      // Y-03: Rail alignment cant deficiency (110 km/h fails 147.9mm > 110mm; 90 km/h passes 69.3mm)
      const y03 = yPanel.locator('section[data-y03-panel="true"]');
      assert((await y03.locator("[data-y03-cant-def]").getAttribute("data-y03-cant-def")) === "147.9", "Y-03 default cant def != 147.9");
      assert((await y03.locator("[data-y03-cant-ok]").getAttribute("data-y03-cant-ok")) === "false", "Y-03 110 km/h cant should exceed limit");
      await fillClean(y03.locator('input[aria-label="Y-03 rail speed kmh"]'), "90");
      assert((await y03.locator("[data-y03-cant-ok]").getAttribute("data-y03-cant-ok")) === "true", "Y-03 90 km/h cant should pass");

      // Y-04: Marine berth UKC & Airport runway RESA/length mode switch
      const y04 = yPanel.locator('section[data-y04-panel="true"]');
      assert((await y04.locator("[data-y04-mode]").getAttribute("data-y04-mode")) === "marine-berth", "Y-04 default mode != marine-berth");
      assert((await y04.locator("[data-y04-criteria-met]").getAttribute("data-y04-criteria-met")) === "true", "Y-04 marine default should pass");
      await fillClean(y04.locator('input[aria-label="Y-04 chart depth m"]'), "12.0");
      assert((await y04.locator("[data-y04-criteria-met]").getAttribute("data-y04-criteria-met")) === "false", "Y-04 12.0m depth should fail UKC");
      await clickClean(y04.locator('button:text-is("Airport runway mode")'));
      assert((await y04.locator("[data-y04-mode]").getAttribute("data-y04-mode")) === "airport-runway", "Y-04 switch to airport-runway failed");
      assert((await y04.locator("[data-y04-criteria-met]").getAttribute("data-y04-criteria-met")) === "true", "Y-04 2450m runway should pass");
      await fillClean(y04.locator('input[aria-label="Y-04 runway length m"]'), "2200");
      assert((await y04.locator("[data-y04-criteria-met]").getAttribute("data-y04-criteria-met")) === "false", "Y-04 2200m runway should fail");

      // Y-05: Water/sewer gravity pipe slope & Manning capacity
      const y05 = yPanel.locator('section[data-y05-panel="true"]');
      assert((await y05.locator("[data-y05-positive-slope]").getAttribute("data-y05-positive-slope")) === "true", "Y-05 default slope should be positive");
      await fillClean(y05.locator('input[aria-label="Y-05 downstream invert m"]'), "10.2");
      assert((await y05.locator("[data-y05-positive-slope]").getAttribute("data-y05-positive-slope")) === "false", "Y-05 adverse slope not detected");
      assert((await y05.locator("[data-y05-flow-lps]").getAttribute("data-y05-flow-lps")) === "0.0", "Y-05 adverse slope flow != 0.0");

      // Y-06: P&ID vs Isometrics reconciliation
      const y06 = yPanel.locator('section[data-y06-panel="true"]');
      assert((await y06.locator("[data-y06-reconciled]").getAttribute("data-y06-reconciled")) === "true", "Y-06 baseline not reconciled");
      await clickClean(y06.locator('button:text-is("Simulate ISO mismatch")'));
      assert((await y06.locator("[data-y06-reconciled]").getAttribute("data-y06-reconciled")) === "false", "Y-06 ISO mismatch not flagged");
      assert((await y06.locator("[data-y06-mismatches]").getAttribute("data-y06-mismatches")) === "1", "Y-06 attribute mismatches != 1");
      await clickClean(y06.locator('button:text-is("Reconciled ISO set")'));

      // Y-07: Piping hoop stress & support span
      const y07 = yPanel.locator('section[data-y07-panel="true"]');
      assert((await y07.locator("[data-y07-hoop]").getAttribute("data-y07-hoop")) === "32.14", "Y-07 default hoop != 32.14");
      assert((await y07.locator("[data-y07-ok]").getAttribute("data-y07-ok")) === "true", "Y-07 default stress should pass");
      await fillClean(y07.locator('input[aria-label="Y-07 design pressure MPa"]'), "12.0");
      assert((await y07.locator("[data-y07-hoop]").getAttribute("data-y07-hoop")) === "160.71", "Y-07 12MPa hoop != 160.71");
      assert((await y07.locator("[data-y07-ok]").getAttribute("data-y07-ok")) === "false", "Y-07 overstress not flagged");

      // Y-08: Stockpile frustum volume & calendar date validation
      const y08 = yPanel.locator('section[data-y08-panel="true"]');
      assert((await y08.locator("[data-y08-volume]").getAttribute("data-y08-volume")) === "5742.5", "Y-08 default volume != 5742.5");
      await fillClean(y08.locator('input[aria-label="Y-08 stockpile height m"]'), "8.0");
      assert((await y08.locator("[data-y08-volume]").getAttribute("data-y08-volume")) === "7067.7", "Y-08 8m volume != 7067.7");
      await fillClean(y08.locator('input[aria-label="Y-08 survey date"]'), "2026-02-30");
      assert((await y08.locator("[data-y08-valid]").getAttribute("data-y08-valid")) === "false", "Y-08 invalid calendar date 2026-02-30 accepted");
      await fillClean(y08.locator('input[aria-label="Y-08 survey date"]'), "2026-11-28");
      assert((await y08.locator("[data-y08-valid]").getAttribute("data-y08-valid")) === "true", "Y-08 valid date failed restore");

      // Y-09: Power transmission sag & ground clearance
      const y09 = yPanel.locator('section[data-y09-panel="true"]');
      assert((await y09.locator("[data-y09-adequate]").getAttribute("data-y09-adequate")) === "true", "Y-09 180m span should pass clearance");
      await fillClean(y09.locator('input[aria-label="Y-09 span m"]'), "280");
      assert((await y09.locator("[data-y09-adequate]").getAttribute("data-y09-adequate")) === "false", "Y-09 280m span should fail clearance");

      // Y-10: Telecom corridor crossing separation
      const y10 = yPanel.locator('section[data-y10-panel="true"]');
      assert((await y10.locator("[data-y10-cleared]").getAttribute("data-y10-cleared")) === "true", "Y-10 350mm separation should pass");
      await fillClean(y10.locator('input[aria-label="Y-10 crossing separation mm"]'), "200");
      assert((await y10.locator("[data-y10-cleared]").getAttribute("data-y10-cleared")) === "false", "Y-10 200mm separation should conflict");
      assert((await y10.locator("[data-y10-conflicts]").getAttribute("data-y10-conflicts")) === "1", "Y-10 conflicts != 1");

      // Y-11: Warehouse & logistics yard clearances
      const y11 = yPanel.locator('section[data-y11-panel="true"]');
      assert((await y11.locator("[data-y11-storage-m2]").getAttribute("data-y11-storage-m2")) === "1008", "Y-11 storage != 1008");
      assert((await y11.locator("[data-y11-all-clear]").getAttribute("data-y11-all-clear")) === "true", "Y-11 default should be clear");
      await fillClean(y11.locator('input[aria-label="Y-11 forklift aisle m"]'), "2.8");
      assert((await y11.locator("[data-y11-all-clear]").getAttribute("data-y11-all-clear")) === "false", "Y-11 narrow forklift aisle not flagged");

      // Y-12: Rural & agricultural infrastructure reconciliation
      const y12 = yPanel.locator('section[data-y12-panel="true"]');
      assert((await y12.locator("[data-y12-reconciled]").getAttribute("data-y12-reconciled")) === "true", "Y-12 default should reconcile");
      await fillClean(y12.locator('input[aria-label="Y-12 irrigation demand ML/yr"]'), "52");
      assert((await y12.locator("[data-y12-reconciled]").getAttribute("data-y12-reconciled")) === "false", "Y-12 irrigation over-allocation not flagged");

      // Y-13: Modular stage wind ballast stability
      const y13 = yPanel.locator('section[data-y13-panel="true"]');
      assert((await y13.locator("[data-y13-ratio]").getAttribute("data-y13-ratio")) === "1.86", "Y-13 default stability ratio != 1.86");
      assert((await y13.locator("[data-y13-adequate]").getAttribute("data-y13-adequate")) === "true", "Y-13 default ballast not adequate");
      await fillClean(y13.locator('input[aria-label="Y-13 ballast mass kg"]'), "2500");
      assert((await y13.locator("[data-y13-ratio]").getAttribute("data-y13-ratio")) === "1.11", "Y-13 2500kg ratio != 1.11");
      assert((await y13.locator("[data-y13-adequate]").getAttribute("data-y13-adequate")) === "false", "Y-13 2500kg ballast should fail");

      // Y-14: Brownfield asset lifecycle partition
      const y14 = yPanel.locator('section[data-y14-panel="true"]');
      assert((await y14.locator("[data-y14-total]").getAttribute("data-y14-total")) === "4", "Y-14 default total != 4");
      assert((await y14.locator("[data-y14-disjoint]").getAttribute("data-y14-disjoint")) === "true", "Y-14 disjoint != true");
      await clickClean(y14.locator("button.pill"));
      assert((await y14.locator("[data-y14-total]").getAttribute("data-y14-total")) === "3", "Y-14 toggled total != 3");
      assert((await y14.locator("[data-y14-disjoint]").getAttribute("data-y14-disjoint")) === "true", "Y-14 toggled disjoint != true");

      return { modulesChecked: "Y-01..Y-14", y01Cut0, y01Cut1 };
    });

    // =========================================================================
    // 7. DEEP-LINKS FROM SETTINGS MODULES INTO ENGINEERING 3D STUDIO
    // =========================================================================
    await runStep(DESKTOP_VP.name, "desktop:deep-links-to-engineering-3d", "navigation:deep-link", page, async () => {
      const hub = await openDisciplineHub(page);
      // From Tab Y -> Open full-viewport Engineering 3D Studio -> should activate corridor & close settings
      await clickClean(hub.locator('button[data-discipline-tab="Y"]'));
      await clickClean(hub.locator('button[data-open-engineering-3d="true"]'));
      await page.locator('aside.workspace-settings[aria-label="Settings"]').waitFor({ state: "hidden", timeout: 10_000 });
      assert(
        (await page.locator('button[data-engineering-discipline="corridor"]').getAttribute("aria-selected")) === "true",
        "Deep-link from Module Y did not open Road Corridor 3D",
      );

      // From Tab L -> L-07 Inspect in 3D Civil Studio -> should activate civil & close settings
      const hub2 = await openDisciplineHub(page);
      await clickClean(hub2.locator('button[data-discipline-tab="L"]'));
      await clickClean(hub2.locator('section[data-l07-panel="true"] button:text-is("Inspect in 3D Civil Studio")'));
      await page.locator('aside.workspace-settings[aria-label="Settings"]').waitFor({ state: "hidden", timeout: 10_000 });
      assert(
        (await page.locator('button[data-engineering-discipline="civil"]').getAttribute("aria-selected")) === "true",
        "Deep-link from L-07 Retaining Wall did not open Civil Retaining Wall 3D",
      );

      return { moduleYToCorridor: true, moduleL07ToCivil: true };
    });

    // Runtime hygiene gate for Desktop
    await runStep(DESKTOP_VP.name, "desktop:runtime-hygiene", "hygiene", page, async () => {
      assert(consoleErrors.length === 0, `Desktop consoleErrors (${consoleErrors.length}): ${consoleErrors.join(" | ")}`);
      assert(pageErrors.length === 0, `Desktop pageErrors (${pageErrors.length}): ${pageErrors.join(" | ")}`);
      return { consoleErrors: 0, pageErrors: 0 };
    });
  } finally {
    report.viewports[DESKTOP_VP.name] = {
      width: DESKTOP_VP.width,
      height: DESKTOP_VP.height,
      consoleErrors,
      pageErrors,
    };
    await context.close();
  }
}

async function runPhoneSuite(browser, report, runStep) {
  const { context, page, consoleErrors, pageErrors } = await createAuditedPage(browser, PHONE_VP);
  try {
    await runStep(PHONE_VP.name, "phone:hydrate-and-open-engineering-3d", "navigation", page, async () => {
      await waitForHydratedStudio(page);
      await openEngineering3D(page);
      return { shellVisible: true };
    });

    const studio = page.locator('[data-engineering-studio-3d="true"]');

    // Phone Engineering 3D checks: geospatial, civil, corridor (0px overflow, canvas, view styles, DOM live presence)
    for (const cfg of [
      { id: "geospatial", vpId: "geospatial-tin-3d", initStyle: "solid", detailSel: '[data-geospatial-profile-detail="true"]' },
      { id: "civil", vpId: "civil-retaining-3d", initStyle: "xray", detailSel: '[data-retaining-wall-detail="true"]' },
      { id: "corridor", vpId: "road-corridor-3d", initStyle: "solid", detailSel: '[data-road-corridor-detail="true"]' },
    ]) {
      await runStep(PHONE_VP.name, `phone:eng3d-${cfg.id}`, `phone:engineering-3d:${cfg.id}`, page, async () => {
        await clickClean(studio.locator(`button[data-engineering-discipline="${cfg.id}"]`));
        assert(
          (await studio.locator(`button[data-engineering-discipline="${cfg.id}"]`).getAttribute("aria-selected")) === "true",
          `Phone ${cfg.id} tab not selected`,
        );
        const vp = page.locator(`[data-engineering-3d-viewport="${cfg.vpId}"]`);
        await vp.waitFor({ state: "visible", timeout: 20_000 });
        assert((await vp.locator('[role="alert"]').count()) === 0, `Phone ${cfg.vpId} WebGL alert`);
        const canvas = vp.locator("canvas").first();
        await canvas.waitFor({ state: "visible", timeout: 20_000 });
        const box = await canvas.boundingBox();
        assert(box && box.width > 200 && box.width <= PHONE_VP.width, `Phone ${cfg.vpId} canvas width out of bounds: ${JSON.stringify(box)}`);

        // Toggle Solid / X-Ray / Wireframe on phone
        for (const style of ["xray", "wireframe", "solid"]) {
          const btn = vp.locator(`button[data-viewport-style="${style}"]`);
          await clickClean(btn);
          assert((await btn.getAttribute("aria-pressed")) === "true", `Phone ${cfg.vpId} style ${style} failed`);
        }

        // Verify detail SVG is mounted
        const detailText = (await studio.locator(cfg.detailSel).textContent()) ?? "";
        assert(detailText.length > 30, `Phone ${cfg.id} detail SVG text unexpectedly empty`);

        return {
          canvasWidth: Math.round(box.width),
          canvasHeight: Math.round(box.height),
          detailSvgMounted: true,
        };
      });
    }

    // Phone Settings -> Administration -> Discipline Modules (G, L, Y) interactive checks + 0px overflow
    await runStep(PHONE_VP.name, "phone:settings-modules-G-L-Y", "phone:settings", page, async () => {
      const hub = await openDisciplineHub(page);

      // Module G on phone: test G-01 geoid live update + G-08 LiDAR voxel live update
      await clickClean(hub.locator('button[data-discipline-tab="G"]'));
      const gPanel = hub.locator('[data-geospatial-survey-panel="true"]');
      await gPanel.waitFor({ state: "visible", timeout: 15_000 });
      await fillClean(gPanel.locator('input[aria-label="Geoid undulation N in metres"]'), "41.300");
      assert(
        (await gPanel.locator("[data-g01-status]").getAttribute("data-g01-status")) === "out-of-tolerance",
        "Phone G-01 update failed",
      );
      const overflowG = await measureOverflowPx(page);
      assert(overflowG === 0, `Phone Module G horizontal overflow: ${overflowG}px`);

      // Module L on phone: test L-07 retaining wall concrete & L-08 AS 1428 ramp
      await clickClean(hub.locator('button[data-discipline-tab="L"]'));
      const lPanel = hub.locator('[data-landscape-design-panel="true"]');
      await lPanel.waitFor({ state: "visible", timeout: 15_000 });
      await fillClean(lPanel.locator('input[aria-label="Retaining wall top elevation (m)"]'), "12.6");
      assert(
        (await lPanel.locator("[data-l07-total-vol]").getAttribute("data-l07-total-vol")) === "14.49",
        "Phone L-07 update failed",
      );
      await fillClean(lPanel.locator('input[aria-label="Accessible run (m)"]'), "7.5");
      assert(
        (await lPanel.locator("[data-l08-within]").getAttribute("data-l08-within")) === "true",
        "Phone L-08 AS 1428.1 update failed",
      );
      const overflowL = await measureOverflowPx(page);
      assert(overflowL === 0, `Phone Module L horizontal overflow: ${overflowL}px`);

      // Module Y on phone: test Y-02 swept path & Y-04 marine/airport toggle
      await clickClean(hub.locator('button[data-discipline-tab="Y"]'));
      const yPanel = hub.locator('[data-specialist-assets-panel="true"]');
      await yPanel.waitFor({ state: "visible", timeout: 15_000 });
      await fillClean(yPanel.locator('input[aria-label="Y-02 rear axle radius m"]'), "10");
      assert(
        (await yPanel.locator("[data-y02-steer-ok]").getAttribute("data-y02-steer-ok")) === "false",
        "Phone Y-02 steer check failed",
      );
      await clickClean(yPanel.locator('section[data-y04-panel="true"] button:text-is("Airport runway mode")'));
      assert(
        (await yPanel.locator("[data-y04-mode]").getAttribute("data-y04-mode")) === "airport-runway",
        "Phone Y-04 mode toggle failed",
      );
      const overflowY = await measureOverflowPx(page);
      assert(overflowY === 0, `Phone Module Y horizontal overflow: ${overflowY}px`);

      // Close settings cleanly on phone
      await clickClean(page.locator('aside.workspace-settings button[aria-label="Close settings"]'));
      await page.locator('aside.workspace-settings[aria-label="Settings"]').waitFor({ state: "hidden", timeout: 10_000 });

      return { overflowG, overflowL, overflowY, closedSettingsCleanly: true };
    });

    // Runtime hygiene gate for Phone
    await runStep(PHONE_VP.name, "phone:runtime-hygiene", "hygiene", page, async () => {
      assert(consoleErrors.length === 0, `Phone consoleErrors (${consoleErrors.length}): ${consoleErrors.join(" | ")}`);
      assert(pageErrors.length === 0, `Phone pageErrors (${pageErrors.length}): ${pageErrors.join(" | ")}`);
      return { consoleErrors: 0, pageErrors: 0 };
    });
  } finally {
    report.viewports[PHONE_VP.name] = {
      width: PHONE_VP.width,
      height: PHONE_VP.height,
      consoleErrors,
      pageErrors,
    };
    await context.close();
  }
}

async function main() {
  const report = {
    suite: "03-civil-geospatial-landscape",
    url,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    ok: false,
    summary: { total: 0, passed: 0, failed: 0 },
    viewports: {},
    steps: [],
  };
  const runStep = makeStepRunner(report);

  let browser = null;
  try {
    browser = await launchBrowser();
    await runDesktopSuite(browser, report, runStep);
    await runPhoneSuite(browser, report, runStep);
  } catch (fatalErr) {
    report.fatalError = String(fatalErr?.message || fatalErr);
  } finally {
    await browser?.close();
    report.finishedAt = new Date().toISOString();
    const total = report.steps.length;
    const passed = report.steps.filter((s) => s.status === "pass").length;
    const failed = report.steps.filter((s) => s.status === "fail").length;
    const anyConsoleOrPageErrors = Object.values(report.viewports).some(
      (v) => (v.consoleErrors?.length ?? 0) > 0 || (v.pageErrors?.length ?? 0) > 0,
    );
    report.summary = { total, passed, failed };
    report.ok = !report.fatalError && total > 0 && failed === 0 && !anyConsoleOrPageErrors;

    mkdirSync(dirname(REPORT_PATH), { recursive: true });
    writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + "\n", "utf8");
    console.log(JSON.stringify(report.summary));
    if (!report.ok) {
      for (const s of report.steps.filter((x) => x.status === "fail")) {
        console.error(`[FAIL] ${s.id}: ${s.error}`);
      }
      if (report.fatalError) {
        console.error(`[FATAL] ${report.fatalError}`);
      }
      process.exitCode = 1;
    } else {
      process.exitCode = 0;
    }
  }
}

main();
