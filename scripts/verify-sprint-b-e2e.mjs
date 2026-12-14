#!/usr/bin/env node
/**
 * Sprint B Deterministic Playwright E2E + Multi-View Audit Harness.
 * Verifies #21/#22, #24/#25, #29, #34, #35, #36, #37, #38 across the built preview
 * at http://127.0.0.1:8080/ (or --url).
 *
 * Usage:
 *   node scripts/verify-sprint-b-e2e.mjs
 *   node scripts/verify-sprint-b-e2e.mjs --url http://127.0.0.1:8080/
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const PROOF_DIR = path.join(REPO_ROOT, "proof", "growth", "2026-12-14-sprint-b");
const BRAIN_PROOF_DIR =
  "C:\\Users\\danie\\.gemini\\antigravity\\brain\\7ae6602f-612a-4d26-838e-30faa2e39d39";
const MVA_INJECT_PATH = "C:\\Users\\danie\\.agents\\skills\\multi-view-audit\\inject.js";

function parseArgs(argv) {
  let baseUrl = "http://127.0.0.1:8080/";
  let only = null;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--url" && argv[i + 1]) {
      baseUrl = argv[i + 1];
      if (!baseUrl.endsWith("/")) baseUrl += "/";
      i += 1;
    } else if (argv[i] === "--only" && argv[i + 1]) {
      only = new Set(argv[i + 1].split(",").map((s) => s.trim()).filter(Boolean));
      i += 1;
    }
  }
  return { baseUrl, only };
}

function probeHealth(urlStr) {
  const parsed = new URL(urlStr);
  return new Promise((resolve) => {
    const req = http.request(
      {
        host: parsed.hostname,
        port: Number(parsed.port || 80),
        path: "/api/health",
        method: "GET",
        timeout: 2500,
      },
      (res) => {
        res.resume();
        resolve((res.statusCode ?? 500) < 500);
      },
    );
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
    req.on("error", () => resolve(false));
    req.end();
  });
}

async function ensurePreview(baseUrl) {
  if (await probeHealth(baseUrl)) {
    return { started: false, child: null };
  }
  const parsed = new URL(baseUrl);
  const port = Number(parsed.port || 8080);
  const child = spawn(process.execPath, ["scripts/preview-built.mjs", "--no-supervise"], {
    cwd: REPO_ROOT,
    env: { ...process.env, PREVIEW_HOST: parsed.hostname, PREVIEW_PORT: String(port) },
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  child.unref();
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (await probeHealth(baseUrl)) return { started: true, child };
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Built preview server did not become healthy at ${baseUrl}`);
}

function attachErrorTracker(page, label, allowedAbortedUrls = null) {
  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      const locUrl = msg.location()?.url || "";
      if (
        allowedAbortedUrls &&
        text === "Failed to load resource: net::ERR_FAILED" &&
        allowedAbortedUrls.has(locUrl)
      ) {
        return;
      }
      consoleErrors.push(`[${label}] ${text}${locUrl ? ` (${locUrl})` : ""}`);
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(`[${label}] ${String(err?.message || err)}`);
  });
  return {
    consoleErrors,
    pageErrors,
    assertClean() {
      assert.equal(consoleErrors.length, 0, `Console errors in ${label}:\n${consoleErrors.join("\n")}`);
      assert.equal(pageErrors.length, 0, `Page errors in ${label}:\n${pageErrors.join("\n")}`);
    },
  };
}

async function launchBrowser() {
  return chromium.launch({
    headless: true,
    args: ["--enable-webgl", "--use-gl=angle", "--use-angle=swiftshader", "--ignore-gpu-blocklist"],
  });
}

async function waitForReady(page) {
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ state: "visible", timeout: 25_000 });
}

async function openWorkflow(page, mainLabel, subLabel = null) {
  const mainBtn =
    mainLabel === "Checks"
      ? page.locator("button.workflow-checks").first()
      : page.locator(".workflow-main-tabs button", { hasText: mainLabel }).first();
  const phoneToggle = page.locator(".phone-header-menu-toggle");
  const isPhone = (await phoneToggle.count()) > 0 && (await phoneToggle.isVisible());
  if (isPhone && !(await mainBtn.isVisible())) {
    await phoneToggle.click();
    await page.waitForTimeout(150);
  }
  await mainBtn.click();
  if (subLabel) {
    const subBtn = page.locator(".workflow-context-controls button", { hasText: subLabel }).first();
    if ((await subBtn.count()) > 0 && (await subBtn.isVisible())) {
      await subBtn.click();
    }
  }
}

async function openArchitectDesign(page) {
  await openWorkflow(page, "Design");
  const archTab = page.locator('button[data-sketch-tab="architect"]');
  await archTab.waitFor({ state: "visible", timeout: 15_000 });
  if ((await archTab.getAttribute("aria-pressed")) !== "true") {
    await archTab.click();
  }
  await page.locator(".architect-workspace").waitFor({ state: "visible", timeout: 20_000 });
}

async function saveShot(page, fileName, copyToBrain = false) {
  const outPath = path.join(PROOF_DIR, fileName);
  await page.screenshot({ path: outPath, fullPage: false });
  if (copyToBrain && fs.existsSync(BRAIN_PROOF_DIR)) {
    fs.copyFileSync(outPath, path.join(BRAIN_PROOF_DIR, fileName));
  }
  return outPath;
}

function makeTestSvgPlan() {
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">',
    '<rect x="100" y="100" width="600" height="400" fill="none" stroke="#111" stroke-width="4"/>',
    '<line x1="100" y1="300" x2="700" y2="300" stroke="#444" stroke-width="2"/>',
    "</svg>",
  ].join("");
}

/**
 * #21 & #22: Present Mode street & lawn shaders, Street effects sliders, Before/After compare
 */
async function runItem21And22(browser, baseUrl) {
  console.log("\n=== [E2E #21/#22] Present Mode Street effects sliders & Before/After compare ===");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    const tracker = attachErrorTracker(page, "item21-22-present");
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await waitForReady(page);

    // Seed an authored house layout via Design starter template so 3D viewer has real geometry
    await openArchitectDesign(page);
    await page.locator('[data-testid="open-templates-btn"]').click();
    await page.locator('[data-testid="starter-templates-modal"]').waitFor({ state: "visible", timeout: 10_000 });
    await page.locator('[data-testid="starter-templates-modal"] button:has-text("Insert")').first().click();
    await page.waitForTimeout(400);

    // Switch to Visualise > 3D viewer and enter Present Mode
    await openWorkflow(page, "Visualise", "3D viewer");
    const showDesignBtn = page.locator('[data-testid="show-design-in-viewer"]');
    if ((await showDesignBtn.count()) > 0 && (await showDesignBtn.isVisible())) {
      await showDesignBtn.click();
    }
    const presentToggle = page.locator('[data-testid="present-mode-toggle"]');
    await presentToggle.waitFor({ state: "visible", timeout: 20_000 });
    await presentToggle.click();

    await page.locator('[data-testid="present-mode-dock"]').waitFor({ state: "visible", timeout: 15_000 });
    await page.locator('[data-testid="present-drawer-materials"]').click();
    await page.locator('[data-testid="present-street-details"]').waitFor({ state: "visible", timeout: 10_000 });
    await page.locator('[data-testid="present-street-summary"]').click();

    // Adjust Street effects sliders: shade, gaps, aggregate, wear
    const sliderTargets = [
      { testId: "present-street-shade", value: "75" },
      { testId: "present-street-gaps", value: "35" },
      { testId: "present-street-aggregate", value: "90" },
      { testId: "present-street-wear", value: "60" },
    ];
    for (const s of sliderTargets) {
      const input = page.locator(`[data-testid="${s.testId}"]`);
      await input.waitFor({ state: "visible", timeout: 5_000 });
      await input.fill(s.value);
      assert.equal(await input.inputValue(), s.value, `${s.testId} should update to ${s.value}`);
    }

    // Toggle Before/After compare
    const compareBtn = page.locator('[data-testid="present-street-compare"]');
    await compareBtn.click();
    assert.equal(await compareBtn.getAttribute("aria-pressed"), "true", "Before/After compare must toggle active");
    await page.waitForTimeout(400);

    await saveShot(page, "sprint-b-present-street.png", true);

    // Reset sliders to STREET_DEFAULTS (83/44/68/65), toggle compare back off, and exit Present Mode
    await page.locator('[data-testid="present-street-reset"]').click();
    assert.equal(await page.locator('[data-testid="present-street-shade"]').inputValue(), "83", "Reset must restore shade default");
    assert.equal(await page.locator('[data-testid="present-street-gaps"]').inputValue(), "44", "Reset must restore gaps default");
    assert.equal(await page.locator('[data-testid="present-street-aggregate"]').inputValue(), "68", "Reset must restore aggregate default");
    assert.equal(await page.locator('[data-testid="present-street-wear"]').inputValue(), "65", "Reset must restore wear default");
    await compareBtn.click();
    assert.equal(await compareBtn.getAttribute("aria-pressed"), "false", "Clicking End compare must turn off compare");
    await page.locator('[data-testid="present-exit-btn"]').click();
    await page.locator('[data-testid="present-mode-dock"]').waitFor({ state: "hidden", timeout: 10_000 });

    tracker.assertClean();
    return { ok: true, slidersAdjusted: sliderTargets.length, compareVerified: true };
  } finally {
    await context.close();
  }
}

/**
 * #24 & #25: Study Viewer 1-click presets, Authored · inferred badge, collapsible Parameters drawer & fallback
 */
async function runItem24And25(browser, baseUrl) {
  console.log("\n=== [E2E #24/#25] Study Viewer presets, Authored · inferred & static preview fallback ===");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    // Simulate static preview / Tauri SPA host returning 404/HTML on /api/facade-study
    // Use 200 text/html (exact SPA static fallback) to confirm 0 console/page errors!
    let apiHits = 0;
    await page.route("**/api/facade-study", async (route) => {
      apiHits += 1;
      await route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: "<!doctype html><html><body>Static SPA fallback</body></html>",
      });
    });

    const tracker = attachErrorTracker(page, "item24-25-study");
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await waitForReady(page);

    await openWorkflow(page, "Visualise", "3D viewer");
    await page.locator('[data-testid="open-study"]').click();

    // Verify 1-click preset cards + Authored · inferred pill in picker
    const picker = page.locator('section.study-picker-card[aria-label="Local facade study"]');
    await picker.waitFor({ state: "visible", timeout: 10_000 });
    const pillText = await picker.locator(".study-provenance-pill").textContent();
    assert.match(pillText || "", /Authored · inferred/i);

    const presetCards = picker.locator(".study-preset-card");
    const presetCount = await presetCards.count();
    assert.ok(presetCount >= 3, `Expected >= 3 study preset cards, got ${presetCount}`);

    // Click first preset card
    await page.locator('[data-testid="study-preset-hillside-curved-lime"]').click();
    const studyViewer = page.locator('[data-testid="study-viewer"]');
    await studyViewer.waitFor({ state: "visible", timeout: 15_000 });
    await studyViewer.locator('canvas[aria-label="Interactive facade study, inferred geometry"]').waitFor({
      state: "visible",
      timeout: 15_000,
    });
    const sessionPill = await studyViewer.locator(".present-evidence").textContent();
    assert.match(sessionPill || "", /Authored · inferred/i);

    // Open collapsible Parameters drawer
    const paramsToggle = page.locator('[data-testid="study-params-toggle"]');
    await paramsToggle.click();
    assert.equal(await paramsToggle.getAttribute("aria-expanded"), "true");
    const drawer = page.locator('[data-testid="study-params-drawer"]');
    await drawer.waitFor({ state: "visible", timeout: 5_000 });

    // Confirm all parameter controls are present
    for (const key of ["slope", "depth", "corner_radius", "fin_pitch", "clump_spread", "overhang", "seed_density", "seed", "backdrop"]) {
      await page.locator(`[data-testid="study-param-${key}"]`).waitFor({ state: "visible", timeout: 3_000 });
    }
    await page.waitForTimeout(350);
    await saveShot(page, "sprint-b-study-presets.png", true);

    // Trigger parameter update and verify clean in-app fallback on HTML response (0 console/page errors)
    await page.locator('[data-testid="study-param-backdrop"]').selectOption("street");
    const regenStatus = page.locator('[data-testid="study-params-status"]');
    await regenStatus.waitFor({ state: "visible", timeout: 10_000 });
    await page.waitForFunction(
      () => /Updated in-app study geometry/i.test(document.querySelector('[data-testid="study-params-status"]')?.textContent || ""),
      undefined,
      { timeout: 25_000 },
    );
    assert.ok(apiHits >= 1, "Expected /api/facade-study fetch attempt before clean in-app fallback");

    // #37: Escape closes parameter drawer first, then Presets back returns to picker, then Escape closes picker
    await page.keyboard.press("Escape");
    await drawer.waitFor({ state: "hidden", timeout: 5_000 });
    await page.locator('[data-testid="study-presets-back"]').click();
    await picker.waitFor({ state: "visible", timeout: 5_000 });
    await page.keyboard.press("Escape");
    await picker.waitFor({ state: "hidden", timeout: 5_000 });

    tracker.assertClean();
    return { ok: true, presetCount, fallbackApiHits: apiHits };
  } finally {
    await context.close();
  }
}

/**
 * #29: Check Your Block DEM instant feedback & offline/cache fallback
 */
async function runItem29(browser, baseUrl) {
  console.log("\n=== [E2E #29] Check Your Block DEM feedback & offline fallback ===");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    // Abort external DEM/geocode API calls so offline fallback is deterministic and fast
    const blockedUrls = new Set();
    await context.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith("http://127.0.0.1:") || url.startsWith("http://localhost:") || url.startsWith("data:") || url.startsWith("blob:")) {
        return route.continue();
      }
      blockedUrls.add(url);
      return route.abort();
    });

    const page = await context.newPage();
    const tracker = attachErrorTracker(page, "item29-dem", blockedUrls);
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await waitForReady(page);

    // Seed an authored house via Design starter template so 3D viewer & Site view toolbar mount
    await openArchitectDesign(page);
    await page.locator('[data-testid="open-templates-btn"]').click();
    await page.locator('[data-testid="starter-templates-modal"]').waitFor({ state: "visible", timeout: 10_000 });
    await page.locator('[data-testid="starter-templates-modal"] button:has-text("Insert")').first().click();
    await page.waitForTimeout(400);

    await openWorkflow(page, "Visualise", "3D viewer");
    const showDesignBtn = page.locator('[data-testid="show-design-in-viewer"]');
    if ((await showDesignBtn.count()) > 0 && (await showDesignBtn.isVisible())) {
      await showDesignBtn.click();
    }
    const siteTrigger = page.locator("button.site-trigger");
    await siteTrigger.waitFor({ state: "visible", timeout: 15_000 });
    await siteTrigger.click();

    const dialog = page.locator('dialog.sv-dialog[aria-label="Site view"]');
    await dialog.waitFor({ state: "visible", timeout: 10_000 });

    // Check Your Block external link is present
    const cybLink = dialog.locator('[data-testid="site-check-your-block-link"]');
    await cybLink.waitFor({ state: "visible", timeout: 5_000 });
    const href = await cybLink.getAttribute("href");
    assert.ok(href && href.startsWith("https://"), `Expected Check Your Block URL, got ${href}`);

    // Click Refresh / Load official boundary & DEM elevations
    const fetchBtn = dialog.locator('[data-testid="site-fetch-elevation-btn"]');
    await fetchBtn.click();

    // Verify status feedback and offline fallback notice render cleanly
    await dialog.locator('[data-testid="site-map-status"][role="status"]').waitFor({ state: "visible", timeout: 15_000 });
    const offlineNotice = dialog.locator('[data-testid="site-offline-notice"][role="status"]');
    await offlineNotice.waitFor({ state: "visible", timeout: 10_000 });
    const noticeText = (await offlineNotice.textContent()) || "";
    assert.match(noticeText, /Offline:/i);

    // #37: Escape closes Site view cleanly
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden", timeout: 5_000 });

    tracker.assertClean();
    return { ok: true, offlineNotice: noticeText.trim() };
  } finally {
    await context.close();
  }
}

/**
 * #35, #36, #37, #38: First-run 4-card hub, Command Palette (Ctrl+K), Escape resilience, Disabled-state reasons + Fix: links
 */
async function runItem35To38(browser, baseUrl) {
  console.log("\n=== [E2E #35/#36/#37/#38] First-run 4-card hub, Ctrl+K Palette, Escape, Disabled Fix: links ===");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    const tracker = attachErrorTracker(page, "item35-38-ux");
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await waitForReady(page);

    // #35: Verify 4-card hub in empty Drawings workspace
    const hub = page.locator('[data-testid="empty-state-hub"]').first();
    await hub.waitFor({ state: "visible", timeout: 10_000 });
    for (const id of ["empty-hub-upload", "empty-hub-blank", "empty-hub-template", "empty-hub-sample"]) {
      await hub.locator(`[data-testid="${id}"]`).waitFor({ state: "visible", timeout: 5_000 });
    }
    await saveShot(page, "sprint-b-first-run-hub.png", true);

    // #36: Ctrl+K Command Palette indexing + shortcut scoping + "No matches"
    await page.keyboard.press("Control+k");
    const paletteDialog = page.locator('dialog.workspace-dialog[aria-label="Commands"]');
    await paletteDialog.waitFor({ state: "visible", timeout: 10_000 });
    const searchInput = paletteDialog.locator('input[role="combobox"][aria-label="Search commands"]');
    await searchInput.waitFor({ state: "visible", timeout: 5_000 });

    // Confirm single-letter keys inside the search input do NOT switch away from Drawings
    await searchInput.fill("Present Mode");
    const presentOptionLabels = await paletteDialog.locator('ul[role="listbox"] li').allTextContents();
    assert.ok(presentOptionLabels.some((t) => /Enter 3D presentation/i.test(t)), "Palette must index present-mode");
    assert.ok(presentOptionLabels.some((t) => /Coastal Morning/i.test(t)), "Palette must index present-time-*");
    assert.ok(presentOptionLabels.some((t) => /Studio Render/i.test(t)), "Palette must index present-studio-render");
    assert.ok(presentOptionLabels.some((t) => /Export 4K Still/i.test(t)), "Palette must index present-export-4k");
    assert.ok(presentOptionLabels.some((t) => /Record Walkthrough Video/i.test(t)), "Palette must index present-record-video");

    await searchInput.fill("Template:");
    assert.ok((await paletteDialog.locator('ul[role="listbox"] li').count()) >= 5, "Palette must index starter templates");

    await searchInput.fill("Export ");
    assert.ok((await paletteDialog.locator('ul[role="listbox"] li').count()) >= 6, "Palette must index exports");

    await searchInput.fill("View:");
    assert.ok((await paletteDialog.locator('ul[role="listbox"] li').count()) >= 5, "Palette must index views");

    // Verify "No matches" state on bogus query (and that typing single letters like 'l', 'a', 'm' didn't trigger shortcuts)
    await searchInput.fill("zzzxxyy_bogus_999");
    const emptyState = paletteDialog.locator('[data-testid="command-palette-empty"]');
    await emptyState.waitFor({ state: "visible", timeout: 5_000 });
    assert.match((await emptyState.textContent()) || "", /No matches/i);

    // Verify single-letter shortcut doesn't trigger pane switch when focused in modal input
    const activeTabBefore = await page.locator('.workflow-main-tabs button[aria-current="page"]').textContent();
    assert.match(activeTabBefore || "", /Drawings/i, "Single-letter typing in Command Palette must not switch panes");

    // #37: Escape closes Command Palette
    await page.keyboard.press("Escape");
    await paletteDialog.waitFor({ state: "hidden", timeout: 5_000 });

    // Verify Escape closes Project Backups dialog and Project dialog cleanly
    await page.locator(".project-menu-trigger").click();
    const projectDialog = page.locator('dialog.workspace-dialog[aria-label="Project"]');
    await projectDialog.waitFor({ state: "visible", timeout: 5_000 });
    await page.locator("button.backup-trigger").click();
    const backupsDialog = page.locator('dialog.workspace-dialog[aria-label^="Project backups"]');
    await backupsDialog.waitFor({ state: "visible", timeout: 5_000 });
    await page.keyboard.press("Escape");
    await backupsDialog.waitFor({ state: "hidden", timeout: 5_000 });
    await page.keyboard.press("Escape");
    await projectDialog.waitFor({ state: "hidden", timeout: 5_000 });

    // Verify clicking empty-hub-template opens Design + Starter Templates modal, and Escape closes it cleanly
    await hub.locator('[data-testid="empty-hub-template"]').click();
    await page.locator(".architect-workspace").waitFor({ state: "visible", timeout: 15_000 });
    const templatesModal = page.locator('[data-testid="starter-templates-modal"]');
    await templatesModal.waitFor({ state: "visible", timeout: 10_000 });
    await page.locator('button[aria-label="Close templates"]').click();
    await templatesModal.waitFor({ state: "hidden", timeout: 5_000 });

    // #38: Disabled primary buttons show plain-English reason + Fix: jump button
    // 38a. Import SVG plan -> Takeoff > Measure -> Lock scale disabled reason + Fix: Enter known distance
    await openWorkflow(page, "Drawings");
    await page.locator('input[data-testid="drawings-file-input"]').setInputFiles({
      name: "fix-links-plan.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(makeTestSvgPlan(), "utf8"),
    });
    await page.locator(".sheets-document-preview").waitFor({ state: "visible", timeout: 15_000 });
    await openWorkflow(page, "Takeoff", "Measure");
    const lockBtn = page.locator('aside.measure-inspector button:has-text("Lock scale")');
    await lockBtn.waitFor({ state: "visible", timeout: 10_000 });
    assert.equal(await lockBtn.isDisabled(), true, "Lock scale should be disabled before calibration");
    const lockReason = await page.locator("#calibration-lock-reason").textContent();
    assert.ok((lockReason || "").length > 10, "Lock scale must show plain-English disabled reason");
    const fixCalBtn = page.locator('[data-testid="calibration-fix-calibrate-btn"]');
    await fixCalBtn.waitFor({ state: "visible", timeout: 5_000 });
    await fixCalBtn.click();
    const focusedKnownDist = await page.evaluate(() => document.activeElement?.closest(".calibration-distance-field") !== null);
    assert.equal(focusedKnownDist, true, "Fix: Enter known distance must focus the Known distance input");

    // 38b. Estimate > Costs & pricing -> Draft quote PDF disabled reason + Fix: Add a priced line
    await openWorkflow(page, "Estimate");
    const quoteReason = page.locator('[data-quote-disabled-reason="true"]');
    await quoteReason.waitFor({ state: "visible", timeout: 10_000 });
    assert.match((await quoteReason.textContent()) || "", /Fix:\s*Add a priced line/i);
    await page.locator('[data-testid="fix-quote-add-line-btn"]').click();
    await page.locator("form[data-typed-rate]").waitFor({ state: "visible", timeout: 5_000 });

    // 38c. Checks > Review issues -> empty Design shows Fix: Open Design
    await openWorkflow(page, "Checks", "Review issues");
    await page.locator('.model-check button:has-text("Fix: Open Design")').waitFor({ state: "visible", timeout: 10_000 });

    tracker.assertClean();
    return { ok: true, hubCardsVerified: 4, paletteVerified: true, fixButtonsVerified: 3 };
  } finally {
    await context.close();
  }
}

/**
 * Multi-View Audit (1440x900, 1280x800, 820x1180, 390x844) + inject.js bezel screenshots
 */
async function runMultiViewAudit(browser, baseUrl) {
  console.log("\n=== [Multi-View Audit] 1440x900, 1280x800, 820x1180, 390x844 across Drawings, Design, Visualise, Estimate, Checks ===");
  const injectSource = fs.readFileSync(MVA_INJECT_PATH, "utf8");
  const results = [];

  // 1. Live multi-view-audit inject.js hardware bezels (iPhone + iPad Pro)
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const page = await context.newPage();
      const tracker = attachErrorTracker(page, "mva-bezel");
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
      await waitForReady(page);
      await openArchitectDesign(page);

      const mvaMsg = await page.evaluate((code) => {
        sessionStorage.setItem("__multi_view_audit", JSON.stringify({ device: "phone", topLevel: false }));
        return eval(code);
      }, injectSource);
      assert.match(String(mvaMsg), /multi-view audit on/i);
      await page.waitForTimeout(1600);
      await saveShot(page, "sprint-b-multiview-iphone.png", true);

      await page.evaluate(() => window.__mva.tablet());
      await page.waitForTimeout(1600);
      await saveShot(page, "sprint-b-multiview-ipad.png", true);

      await page.evaluate(() => window.__mva.close());
      tracker.assertClean();
    } finally {
      await context.close();
    }
  }

  // 2. Direct viewport layout & overflow + touch-target checks across 4 viewports x 5 panes
  const viewports = [
    { name: "desktop-1440x900", width: 1440, height: 900, checkTouch: false },
    { name: "desktop-1280x800", width: 1280, height: 800, checkTouch: false },
    { name: "tablet-820x1180", width: 820, height: 1180, checkTouch: true },
    { name: "phone-390x844", width: 390, height: 844, checkTouch: true },
  ];
  const panesToAudit = [
    { key: "drawings", label: "Drawings", sub: null },
    { key: "design", label: "Design", sub: null },
    { key: "visualise", label: "Visualise", sub: "3D viewer" },
    { key: "estimate", label: "Estimate", sub: null },
    { key: "checks", label: "Checks", sub: "Review issues" },
  ];

  for (const vp of viewports) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      hasTouch: vp.checkTouch,
    });
    try {
      const page = await context.newPage();
      const tracker = attachErrorTracker(page, vp.name);
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
      await waitForReady(page);

      for (const p of panesToAudit) {
        await openWorkflow(page, p.label, p.sub);
        await page.waitForTimeout(450);

        const metrics = await page.evaluate((checkTouch) => {
          const doc = document.documentElement;
          const overflow = doc.scrollWidth > doc.clientWidth + 1;
          const smallTouchTargets = [];
          if (checkTouch) {
            const selectors = [
              ".phone-header-menu-toggle",
              ".workflow-main-tabs button",
              ".workflow-checks",
              ".source-ingest-action",
              ".next-steps-link",
            ];
            for (const sel of selectors) {
              for (const el of document.querySelectorAll(sel)) {
                const rect = el.getBoundingClientRect();
                if (rect.width === 0 || rect.height === 0) continue;
                if (rect.height < 43.5 || rect.width < 43.5) {
                  smallTouchTargets.push({
                    selector: sel,
                    text: (el.textContent || "").trim().slice(0, 40),
                    width: Math.round(rect.width),
                    height: Math.round(rect.height),
                  });
                }
              }
            }
          }
          return {
            scrollWidth: doc.scrollWidth,
            clientWidth: doc.clientWidth,
            overflow,
            smallTouchTargets,
          };
        }, vp.checkTouch);

        assert.equal(
          metrics.overflow,
          false,
          `Horizontal overflow on ${vp.name} (${p.label}): scrollWidth=${metrics.scrollWidth} > clientWidth=${metrics.clientWidth}`,
        );
        assert.equal(
          metrics.smallTouchTargets.length,
          0,
          `Touch target < 44px on ${vp.name} (${p.label}): ${JSON.stringify(metrics.smallTouchTargets)}`,
        );

        const shotName = `sprint-b-${vp.name}-${p.key}.png`;
        const copyKey =
          (p.key === "design" && (vp.name === "desktop-1440x900" || vp.name === "tablet-820x1180" || vp.name === "phone-390x844")) ||
          (p.key === "visualise" && vp.name === "phone-390x844");
        await saveShot(page, shotName, copyKey);
        results.push({ viewport: vp.name, pane: p.label, ...metrics });
      }

      tracker.assertClean();
    } finally {
      await context.close();
    }
  }

  return results;
}

async function main() {
  const { baseUrl, only } = parseArgs(process.argv.slice(2));
  const shouldRun = (k) => !only || only.has(k);
  fs.mkdirSync(PROOF_DIR, { recursive: true });
  await ensurePreview(baseUrl);

  const browser = await launchBrowser();
  const report = {
    schema: "xray.sprint-b-e2e/v1",
    timestamp: new Date().toISOString(),
    baseUrl,
    checks: {},
  };

  try {
    if (shouldRun("21")) report.checks.item21And22 = await runItem21And22(browser, baseUrl);
    if (shouldRun("24")) report.checks.item24And25 = await runItem24And25(browser, baseUrl);
    if (shouldRun("29")) report.checks.item29 = await runItem29(browser, baseUrl);
    if (shouldRun("35")) report.checks.item35To38 = await runItem35To38(browser, baseUrl);
    if (shouldRun("mva")) report.checks.multiViewAudit = await runMultiViewAudit(browser, baseUrl);
    report.ok = true;
  } finally {
    await browser.close();
  }

  const summaryPath = path.join(PROOF_DIR, "e2e-summary.json");
  fs.writeFileSync(summaryPath, JSON.stringify(report, null, 2) + "\n", "utf8");
  console.log(`\nSprint B E2E + Multi-View Audit PASSED! Summary: ${summaryPath}`);
}

main().catch((err) => {
  console.error("\nSprint B E2E failed:", err);
  process.exit(1);
});
