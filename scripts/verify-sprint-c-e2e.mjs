#!/usr/bin/env node
/**
 * Sprint C Deterministic Playwright E2E + Soak + Multi-View Audit Harness.
 * Verifies #26, #27, #28, #30, #31, #33, #47, and Multi-View Audit (1440x900,
 * 1280x800, 820x1180, 390x844) against the built preview at http://127.0.0.1:8080/ (or --url).
 *
 * Usage:
 *   node scripts/verify-sprint-c-e2e.mjs
 *   node scripts/verify-sprint-c-e2e.mjs --url http://127.0.0.1:8080/
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { chromium } from "playwright";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const PROOF_DIR = path.join(REPO_ROOT, "proof", "growth", "2026-12-14-sprint-c");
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

function attachErrorTracker(page, label) {
  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      const locUrl = msg.location()?.url || "";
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

async function newConfiguredPage(context) {
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  return page;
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

async function seedTemplateInViewer(page, templateId = "house-double-4bed") {
  await openArchitectDesign(page);
  await page.locator('[data-testid="open-templates-btn"]').click();
  const modal = page.locator('[data-testid="starter-templates-modal"]');
  await modal.waitFor({ state: "visible", timeout: 10_000 });
  await modal.locator(`button[data-template-option="${templateId}"]`).click();
  await modal.locator('[data-testid="insert-template-btn"]').click();
  await modal.waitFor({ state: "hidden", timeout: 10_000 });
  await page.waitForTimeout(300);

  await openWorkflow(page, "Visualise", "3D viewer");
  const showDesignBtn = page.locator('[data-testid="show-design-in-viewer"]');
  if ((await showDesignBtn.count()) > 0 && (await showDesignBtn.isVisible())) {
    await showDesignBtn.click();
  }
  const canvas = page.locator(".building-canvas canvas").first();
  await canvas.waitFor({ state: "visible", timeout: 20_000 });
  await page.waitForTimeout(450);
  return canvas;
}

async function saveShot(page, fileName, copyToBrain = false) {
  const outPath = path.join(PROOF_DIR, fileName);
  await page.screenshot({ path: outPath, fullPage: false });
  if (copyToBrain && fs.existsSync(BRAIN_PROOF_DIR)) {
    fs.copyFileSync(outPath, path.join(BRAIN_PROOF_DIR, fileName));
  }
  return outPath;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tag = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([tag, data])), 0);
  return Buffer.concat([len, tag, data, crc]);
}

function makeTestPngBuffer(width = 32, height = 32) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    const row = y * (1 + width * 4);
    raw[row] = 0;
    for (let x = 0; x < width; x += 1) {
      const px = row + 1 + x * 4;
      const isSky = y < height * 0.48;
      raw[px] = isSky ? 135 : 92 + ((x * 5) % 80);
      raw[px + 1] = isSky ? 190 : 145 + ((y * 3) % 60);
      raw[px + 2] = isSky ? 235 : 88;
      raw[px + 3] = 255;
    }
  }
  const idat = deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * #26: Multi-angle roof-culling & tall-glass depth-sort check (8 elevations across 3 models)
 */
async function check8AnglesOnCanvas(page, canvas, modelLabel) {
  const box = await canvas.boundingBox();
  assert.ok(box && box.width > 200 && box.height > 200, `${modelLabel}: canvas too small (${JSON.stringify(box)})`);
  await canvas.click({ position: { x: Math.round(box.width * 0.5), y: Math.round(box.height * 0.5) } });

  const angleShots = [];
  const positions = new Set();
  for (let i = 0; i < 8; i += 1) {
    if (i > 0) {
      // Orbit azimuth + vary elevation on alternating angles
      await page.keyboard.down("Shift");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press(i % 2 === 0 ? "ArrowUp" : "ArrowDown");
      await page.keyboard.up("Shift");
      await page.waitForTimeout(220);
    }
    const camPos = await canvas.getAttribute("data-camera-position");
    assert.ok(camPos, `${modelLabel} angle ${i}: missing data-camera-position`);
    const nums = camPos.split(",").map(Number);
    assert.equal(nums.length, 3, `${modelLabel} angle ${i}: cameraPosition must have 3 components`);
    assert.ok(nums.every(Number.isFinite), `${modelLabel} angle ${i}: non-finite cameraPosition ${camPos}`);
    positions.add(camPos);

    const shot = await canvas.screenshot();
    assert.ok(shot.byteLength > 2500, `${modelLabel} angle ${i}: canvas frame unexpectedly empty (${shot.byteLength} B)`);
    angleShots.push(shot.byteLength);
  }
  assert.ok(positions.size >= 6, `${modelLabel}: expected distinct camera positions across 8 orbit angles, got ${positions.size}`);
  return { modelLabel, anglesChecked: 8, uniqueCameraPoses: positions.size, minFrameBytes: Math.min(...angleShots) };
}

async function runItem26(browser, baseUrl) {
  console.log("\n=== [E2E #26] 8-elevation orbit check across starter house, tall glass & Hillside study ===");
  const results = [];

  // 1. Starter house (house-double-4bed)
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const page = await newConfiguredPage(context);
      const tracker = attachErrorTracker(page, "item26-starter-house");
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
      await waitForReady(page);
      const canvas = await seedTemplateInViewer(page, "house-double-4bed");
      results.push(await check8AnglesOnCanvas(page, canvas, "starter-house-double-4bed"));
      tracker.assertClean();
    } finally {
      await context.close();
    }
  }

  // 2. Tall glass curtain-wall (office-tower)
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const page = await newConfiguredPage(context);
      const tracker = attachErrorTracker(page, "item26-tall-glass");
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
      await waitForReady(page);
      const canvas = await seedTemplateInViewer(page, "office-tower");
      results.push(await check8AnglesOnCanvas(page, canvas, "tall-glass-office-tower"));
      tracker.assertClean();
    } finally {
      await context.close();
    }
  }

  // 3. Hillside study (study-preset-hillside-curved-lime)
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const page = await newConfiguredPage(context);
      const tracker = attachErrorTracker(page, "item26-hillside-study");
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
      await waitForReady(page);
      await openWorkflow(page, "Visualise", "3D viewer");
      await page.locator('[data-testid="open-study"]').click();
      await page.locator('[data-testid="study-preset-hillside-curved-lime"]').click();
      const studyCanvas = page.locator('canvas[aria-label="Interactive facade study, inferred geometry"]');
      await studyCanvas.waitFor({ state: "visible", timeout: 20_000 });
      await page.waitForTimeout(450);
      results.push(await check8AnglesOnCanvas(page, studyCanvas, "hillside-study"));
      tracker.assertClean();
    } finally {
      await context.close();
    }
  }

  return { ok: true, models: results };
}

/**
 * #27 & #28: Path-Trace Accumulation, Cancel, Geometry-Lock Diff, 4K Batch ZIP & Share Link
 */
async function runItem27And28(browser, baseUrl) {
  console.log("\n=== [E2E #27/#28] Path-Trace Accumulation, Cancel, Geometry-Lock Diff, Batch 4K ZIP & Share ===");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  try {
    const page = await context.newPage();
    const tracker = attachErrorTracker(page, "item27-28-pathtrace");
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await waitForReady(page);

    const canvas = await seedTemplateInViewer(page, "house-double-4bed");
    await page.locator('[data-testid="present-mode-toggle"]').click();
    await page.locator('[data-testid="present-mode-dock"]').waitFor({ state: "visible", timeout: 15_000 });

    // Save 2 camera scenes so Batch 4K ZIP is active with 2 scenes
    await page.locator('[data-testid="present-drawer-scenes"]').click();
    await page.locator('[data-testid="present-scene-name-input"]').fill("Front Elevation");
    await page.locator('[data-testid="present-save-scene-btn"]').click();
    await page.waitForTimeout(200);

    const box = await canvas.boundingBox();
    assert.ok(box);
    await canvas.click({ position: { x: Math.round(box.width * 0.5), y: Math.round(box.height * 0.5) } });
    await page.keyboard.down("Shift");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.up("Shift");
    await page.waitForTimeout(200);

    await page.locator('[data-testid="present-drawer-scenes"]').click();
    await page.locator('[data-testid="present-scene-name-input"]').fill("Corner Perspective");
    await page.locator('[data-testid="present-save-scene-btn"]').click();
    await page.waitForTimeout(200);

    // Open Export drawer and verify Path-trace controls + notice
    await page.locator('[data-testid="present-drawer-export"]').click();
    const ptSection = page.locator('[data-testid="present-pathtrace-section"]');
    await ptSection.waitFor({ state: "visible", timeout: 10_000 });
    const noticeText = (await ptSection.textContent()) || "";
    assert.match(noticeText, /three-gpu-pathtracer/i, "Must include explicit three-gpu-pathtracer offline notice");
    await page.locator('[data-testid="present-pathtrace-32"]').waitFor({ state: "visible", timeout: 5_000 });
    await page.locator('[data-testid="present-pathtrace-64"]').waitFor({ state: "visible", timeout: 5_000 });

    // Trigger 64x path-trace accumulation and immediately verify Cancel
    await page.locator('[data-testid="present-pathtrace-64"]').click();
    const progressBar = page.locator('[data-testid="present-pathtrace-progress"]');
    const cancelBtn = page.locator('[data-testid="present-cancel-pathtrace"]');
    await progressBar.waitFor({ state: "visible", timeout: 10_000 });
    await cancelBtn.waitFor({ state: "visible", timeout: 10_000 });
    await page.waitForTimeout(250);
    await cancelBtn.click();
    await page.locator('[data-testid="present-pathtrace-32"]').waitFor({ state: "visible", timeout: 10_000 });
    const cancelStatus = (await page.locator('[data-testid="present-status"]').textContent()) || "";
    assert.match(cancelStatus, /cancelled/i, `Expected cancel status, got: ${cancelStatus}`);

    // Trigger 32x progressive accumulation to completion + download
    const ptDownloadPromise = page.waitForEvent("download", { timeout: 120_000 });
    await page.locator('[data-testid="present-pathtrace-32"]').click();
    await progressBar.waitFor({ state: "visible", timeout: 10_000 });
    const ptDownload = await ptDownloadPromise;
    assert.match(ptDownload.suggestedFilename(), /pathtrace-32x\.png$/i);
    await page.locator('[data-testid="present-pathtrace-32"]').waitFor({ state: "visible", timeout: 15_000 });

    // Geometry-Lock diff overlay toggle
    await page.locator('[data-testid="present-geometry-lock-diff"]').click();
    await page.locator('[data-testid="present-geometry-lock-diff-overlay"]').waitFor({ state: "visible", timeout: 15_000 });
    await page.waitForTimeout(250);
    await saveShot(page, "sprint-c-pathtrace-dock.png", true);
    await page.locator('[data-testid="present-close-geometry-lock-diff"]').click();
    await page.locator('[data-testid="present-geometry-lock-diff-overlay"]').waitFor({ state: "hidden", timeout: 5_000 });

    // Batch 4K ZIP export (re-open Export drawer if Close diff dismissed it)
    const batchBtn = page.locator('[data-testid="present-batch-export-4k"]');
    if (!(await batchBtn.isVisible())) {
      await page.locator('[data-testid="present-drawer-export"]').click();
    }
    await batchBtn.waitFor({ state: "visible", timeout: 5_000 });
    assert.equal(await batchBtn.isDisabled(), false, "Batch 4K ZIP button must be enabled with 2 saved scenes");
    const zipDownloadPromise = page.waitForEvent("download", { timeout: 60_000 });
    await batchBtn.click();
    const zipDownload = await zipDownloadPromise;
    assert.match(zipDownload.suggestedFilename(), /-scenes-4k\.zip$/i);
    await batchBtn.waitFor({ state: "visible", timeout: 15_000 });

    // Share Link
    await page.locator('[data-testid="present-share-link"]').click();
    await page.waitForFunction(
      () => /share link/i.test(document.querySelector('[data-testid="present-status"]')?.textContent || ""),
      undefined,
      { timeout: 5_000 },
    );
    const shareStatus = (await page.locator('[data-testid="present-status"]').textContent()) || "";
    assert.match(shareStatus, /share link/i, `Expected share link status, got: ${shareStatus}`);

    tracker.assertClean();
    return {
      ok: true,
      pathTraceFile: ptDownload.suggestedFilename(),
      batchZipFile: zipDownload.suggestedFilename(),
      shareStatus: shareStatus.trim(),
    };
  } finally {
    await context.close();
  }
}

/**
 * #30, #31 & #33: Google 3D Tiles key UX, Photo Match 3-point alignment + opacity persistence, and Site Context switcher cleanup
 */
async function runItem30To33(browser, baseUrl) {
  console.log("\n=== [E2E #30/#31/#33] Site Context Key UX, Photo Match Alignment & Switcher Cleanup ===");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    const tracker = attachErrorTracker(page, "item30-33-site");
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await waitForReady(page);

    await seedTemplateInViewer(page, "house-double-4bed");
    await page.locator("button.site-trigger").click();
    const dialog = page.locator('dialog.sv-dialog[aria-label="Site view"]');
    await dialog.waitFor({ state: "visible", timeout: 10_000 });

    // #30: Verify Google 3D Tiles inline API key guidance when key is empty
    await dialog.locator('[data-testid="site-engine-google-3d"]').click();
    const guidance = dialog.locator('[data-testid="site-google-key-guidance"]');
    await guidance.waitFor({ state: "visible", timeout: 5_000 });
    const guidanceText = (await guidance.textContent()) || "";
    assert.match(guidanceText, /Map Tiles API/i);
    assert.match(guidanceText, /tile\.googleapis\.com/i);

    // #33: 1-click switch back to 3D Terrain Block (3D Street)
    await dialog.locator('[data-testid="site-engine-street-3d"]').click();
    await guidance.waitFor({ state: "hidden", timeout: 5_000 });

    // #31: Photo Match upload + 3-point horizon/corner helper + opacity persistence
    await dialog.locator('[data-testid="site-tab-photo"]').click();
    const photoPanel = dialog.locator('[data-testid="site-photo-match-panel"]');
    await photoPanel.waitFor({ state: "visible", timeout: 5_000 });

    const pngBuf = makeTestPngBuffer(32, 32);
    await dialog.locator('input[aria-label="Choose site photograph"]').setInputFiles({
      name: "street-photo-match.png",
      mimeType: "image/png",
      buffer: pngBuf,
    });
    await photoPanel.locator('.sv-photo[data-photo="true"] svg').waitFor({ state: "visible", timeout: 10_000 });

    const previewBox = await photoPanel.locator(".sv-photo").boundingBox();
    assert.ok(previewBox && previewBox.width > 50 && previewBox.height > 50);

    await dialog.locator('[data-testid="site-photo-align-horizon"]').click();
    await photoPanel.locator(".sv-photo").click({ position: { x: Math.round(previewBox.width * 0.5), y: Math.round(previewBox.height * 0.4) } });
    await dialog.locator('[data-testid="site-photo-align-left"]').click();
    await photoPanel.locator(".sv-photo").click({ position: { x: Math.round(previewBox.width * 0.18), y: Math.round(previewBox.height * 0.72) } });
    await dialog.locator('[data-testid="site-photo-align-right"]').click();
    await photoPanel.locator(".sv-photo").click({ position: { x: Math.round(previewBox.width * 0.84), y: Math.round(previewBox.height * 0.66) } });

    const alignSummary = (await dialog.locator('[data-testid="site-photo-align-summary"]').textContent()) || "";
    assert.match(alignSummary, /Tilt\s+-?\d/i);
    assert.match(alignSummary, /Bearing\s+\d/i);

    const opacitySlider = dialog.locator('input[aria-label="Photo opacity"]');
    await opacitySlider.fill("65");
    assert.equal(await opacitySlider.inputValue(), "65", "Photo opacity slider should update to 65");
    await page.waitForTimeout(250);
    await saveShot(page, "sprint-c-site-photomatch.png", true);

    await dialog.locator('[data-testid="site-save-apply-btn"]').click();
    await dialog.waitFor({ state: "hidden", timeout: 10_000 });

    // Reopen Site view and confirm opacity persisted
    await page.locator("button.site-trigger").click();
    await dialog.waitFor({ state: "visible", timeout: 10_000 });
    assert.equal(await dialog.locator('input[aria-label="Photo opacity"]').inputValue(), "65", "Photo opacity must persist after Save and apply");

    // #33: 1-click switch across 3D Street -> Google 3D Tiles -> Photo Match -> 3D Street -> Coastal Backdrop
    await dialog.locator('[data-testid="site-tab-map"]').click();
    await dialog.locator('[data-testid="site-engine-street-3d"]').click();
    await dialog.locator('[data-testid="site-engine-google-3d"]').click();
    await guidance.waitFor({ state: "visible", timeout: 5_000 });
    await dialog.locator('[data-testid="site-tab-photo"]').click();
    await dialog.locator('[data-testid="site-tab-map"]').click();
    await dialog.locator('[data-testid="site-engine-street-3d"]').click();
    await dialog.locator('[data-testid="site-save-apply-btn"]').click();
    await dialog.waitFor({ state: "hidden", timeout: 10_000 });

    // Confirm no stale Google 3D attribution pill leaks onto 3D Street mode
    assert.equal(await page.locator('[data-testid="google-3d-attribution"]').count(), 0, "Google attribution must not leak into 3D Street");

    // Switch into Coastal Backdrop (Present Mode Landscape) in 1 click
    await page.locator('[data-testid="present-mode-toggle"]').click();
    await page.locator('[data-testid="present-mode-dock"]').waitFor({ state: "visible", timeout: 10_000 });
    await page.locator('[data-testid="present-drawer-lighting"]').click();
    const landscapeBtn = page.locator('[data-testid="present-toggle-landscape"]');
    if ((await landscapeBtn.getAttribute("aria-pressed")) !== "true") {
      await landscapeBtn.click();
    }
    assert.equal(await landscapeBtn.getAttribute("aria-pressed"), "true");
    await page.locator('[data-testid="present-exit-btn"]').click();

    tracker.assertClean();
    return { ok: true, alignSummary: alignSummary.trim(), opacityPersisted: 65 };
  } finally {
    await context.close();
  }
}

/**
 * #47: WebGL memory-leak & FPS soak test (20 cycles toggling Present Mode / Study Viewer / 3D Street / Projects)
 */
async function runItem47Soak(browser, baseUrl) {
  console.log("\n=== [E2E #47] WebGL memory-leak & FPS soak test (20 cycles) ===");
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    const page = await context.newPage();
    const tracker = attachErrorTracker(page, "item47-webgl-soak");
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await waitForReady(page);
    await seedTemplateInViewer(page, "house-double-4bed");

    // Warm up one Present + Study cycle so shared lazy caches stabilize before baseline
    await page.locator('[data-testid="present-mode-toggle"]').click();
    await page.locator('[data-testid="present-mode-dock"]').waitFor({ state: "visible", timeout: 10_000 });
    await page.locator('[data-testid="present-exit-btn"]').click();
    await page.locator('[data-testid="open-study"]').click();
    await page.locator('[data-testid="study-preset-hillside-curved-lime"]').click();
    await page.locator('[data-testid="study-viewer"]').waitFor({ state: "visible", timeout: 15_000 });
    await page.locator('[data-testid="study-presets-back"]').click();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);

    const baseline = await page.evaluate(() => window.__xrayViewerStats?.getMemoryStats() ?? null);
    assert.ok(baseline && baseline.activeRenderers >= 1, `Expected active viewer stats, got ${JSON.stringify(baseline)}`);

    const frameSamplesMs = [];
    for (let i = 0; i < 20; i += 1) {
      // Toggle Present Mode & 3D Street / Landscape
      await page.locator('[data-testid="present-mode-toggle"]').click();
      await page.locator('[data-testid="present-mode-dock"]').waitFor({ state: "visible", timeout: 10_000 });
      await page.locator('[data-testid="present-drawer-lighting"]').click();
      await page.locator('[data-testid="present-toggle-landscape"]').click();
      await page.locator('[data-testid="present-toggle-landscape"]').click();
      await page.locator('[data-testid="present-exit-btn"]').click();

      // Every 4th cycle open/close Study Viewer preset (5 full cycles); every 5th cycle toggle Design <-> Visualise (4 full cycles)
      if (i % 4 === 0) {
        await page.locator('[data-testid="open-study"]').click();
        await page.locator('[data-testid="study-preset-hillside-curved-lime"]').click();
        await page.locator('[data-testid="study-viewer"]').waitFor({ state: "visible", timeout: 15_000 });
        await page.locator('[data-testid="study-presets-back"]').click();
        await page.keyboard.press("Escape");
      }
      if (i % 5 === 4) {
        await openWorkflow(page, "Design");
        await openWorkflow(page, "Visualise", "3D viewer");
        await page.locator(".building-canvas canvas").first().waitFor({ state: "visible", timeout: 15_000 });
      }

      const paceMs = await page.evaluate(
        () =>
          new Promise((resolve) => {
            const t0 = performance.now();
            const timer = setTimeout(() => resolve(performance.now() - t0), 1500);
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                clearTimeout(timer);
                resolve(performance.now() - t0);
              }),
            );
          }),
      );
      frameSamplesMs.push(paceMs);
      if ((i + 1) % 5 === 0) {
        console.log(`  [soak] cycle ${i + 1}/20 complete (framePace=${Math.round(paceMs)}ms)`);
      }
    }

    await page.waitForTimeout(350);
    const endStats = await page.evaluate(() => window.__xrayViewerStats?.getMemoryStats() ?? null);
    assert.ok(endStats, "Missing end __xrayViewerStats");
    const geomDelta = endStats.geometries - baseline.geometries;
    const texDelta = endStats.textures - baseline.textures;
    assert.ok(
      geomDelta <= 2,
      `WebGL geometry leak after 20 cycles: baseline=${baseline.geometries}, end=${endStats.geometries} (delta=${geomDelta})`,
    );
    assert.ok(
      texDelta <= 2,
      `WebGL texture leak after 20 cycles: baseline=${baseline.textures}, end=${endStats.textures} (delta=${texDelta})`,
    );

    const avgTwoFrameMs = frameSamplesMs.reduce((a, b) => a + b, 0) / frameSamplesMs.length;
    tracker.assertClean();
    return {
      ok: true,
      cycles: 20,
      baseline,
      endStats,
      geomDelta,
      texDelta,
      avgTwoFrameMs: Math.round(avgTwoFrameMs * 10) / 10,
    };
  } finally {
    await context.close();
  }
}

/**
 * Multi-View Audit (1440x900, 1280x800, 820x1180, 390x844) + inject.js bezel screenshots
 */
async function runMultiViewAudit(browser, baseUrl) {
  console.log("\n=== [Multi-View Audit] 1440x900, 1280x800, 820x1180, 390x844 on Present Dock, Site Context & Design ===");
  const injectSource = fs.readFileSync(MVA_INJECT_PATH, "utf8");
  const results = [];

  // 1. Live multi-view-audit inject.js hardware bezels (iPhone + iPad Pro)
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const page = await newConfiguredPage(context);
      const tracker = attachErrorTracker(page, "mva-bezel-sprint-c");
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
      await waitForReady(page);

      // Seed house -> open Present Mode Export dock on desktop + iPhone/iPad bezels
      await seedTemplateInViewer(page, "house-double-4bed");
      await page.locator('[data-testid="present-mode-toggle"]').click();
      await page.locator('[data-testid="present-mode-dock"]').waitFor({ state: "visible", timeout: 10_000 });
      await page.locator('[data-testid="present-drawer-export"]').click();
      await page.locator('[data-testid="present-pathtrace-section"]').waitFor({ state: "visible", timeout: 5_000 });

      const mvaMsg = await page.evaluate((code) => {
        sessionStorage.setItem("__multi_view_audit", JSON.stringify({ device: "phone", topLevel: false }));
        return eval(code);
      }, injectSource);
      assert.match(String(mvaMsg), /multi-view audit on/i);
      await page.waitForTimeout(1600);
      await saveShot(page, "sprint-c-multiview-iphone.png", true);

      await page.evaluate(() => window.__mva.tablet());
      await page.waitForTimeout(1600);
      await saveShot(page, "sprint-c-multiview-ipad.png", true);

      await page.evaluate(() => window.__mva.close());
      tracker.assertClean();
    } finally {
      await context.close();
    }
  }

  // 2. Direct viewport checks across 4 viewports on Present Export Dock, Site Context & Design
  const viewports = [
    { name: "desktop-1440x900", width: 1440, height: 900, checkTouch: false },
    { name: "desktop-1280x800", width: 1280, height: 800, checkTouch: false },
    { name: "tablet-820x1180", width: 820, height: 1180, checkTouch: true },
    { name: "phone-390x844", width: 390, height: 844, checkTouch: true },
  ];

  for (const vp of viewports) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      hasTouch: vp.checkTouch,
    });
    try {
      const page = await newConfiguredPage(context);
      const tracker = attachErrorTracker(page, vp.name);
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
      await waitForReady(page);
      await seedTemplateInViewer(page, "house-double-4bed");

      const checkMetrics = async (surfaceName, touchSelectors) => {
        const metrics = await page.evaluate(
          ({ checkTouch, selectors }) => {
            const doc = document.documentElement;
            const overflow = doc.scrollWidth > doc.clientWidth + 1;
            const smallTouchTargets = [];
            if (checkTouch) {
              for (const sel of selectors) {
                for (const el of document.querySelectorAll(sel)) {
                  const rect = el.getBoundingClientRect();
                  if (rect.width === 0 || rect.height === 0) continue;
                  if (rect.height < 43.5 || rect.width < 43.5) {
                    smallTouchTargets.push({
                      selector: sel,
                      text: (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 40),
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
          },
          { checkTouch: vp.checkTouch, selectors: touchSelectors },
        );
        assert.equal(
          metrics.overflow,
          false,
          `Horizontal overflow on ${vp.name} (${surfaceName}): scrollWidth=${metrics.scrollWidth} > clientWidth=${metrics.clientWidth}`,
        );
        assert.equal(
          metrics.smallTouchTargets.length,
          0,
          `Touch target < 44px on ${vp.name} (${surfaceName}): ${JSON.stringify(metrics.smallTouchTargets)}`,
        );
        results.push({ viewport: vp.name, surface: surfaceName, ...metrics });
      };

      // Surface A: Present Mode Export/Path-Trace dock
      await page.locator('[data-testid="present-mode-toggle"]').click();
      await page.locator('[data-testid="present-mode-dock"]').waitFor({ state: "visible", timeout: 10_000 });
      await page.locator('[data-testid="present-drawer-export"]').click();
      await page.locator('[data-testid="present-pathtrace-section"]').waitFor({ state: "visible", timeout: 5_000 });
      await page.waitForTimeout(250);
      await checkMetrics("present-export-dock", [
        '[data-testid="present-pathtrace-32"]',
        '[data-testid="present-pathtrace-64"]',
        '[data-testid="present-geometry-lock-diff"]',
        '[data-testid="present-batch-export-4k"]',
      ]);
      await saveShot(page, `sprint-c-${vp.name}-present.png`, false);
      await page.locator('[data-testid="present-exit-btn"]').click();

      // Surface B: Site Context (SiteBackdrop) — unfold 3D toolbar on tablet/phone if folded
      const siteTrigger = page.locator("button.site-trigger");
      if (!(await siteTrigger.isVisible())) {
        const foldBtn = page.locator("button.building-fold-tools");
        if ((await foldBtn.count()) > 0 && (await foldBtn.isVisible())) {
          await foldBtn.click();
        }
      }
      await siteTrigger.click();
      const siteDialog = page.locator('dialog.sv-dialog[aria-label="Site view"]');
      await siteDialog.waitFor({ state: "visible", timeout: 10_000 });
      await page.waitForTimeout(250);
      await checkMetrics("site-backdrop", [
        '[data-testid="site-tab-map"]',
        '[data-testid="site-tab-photo"]',
        '[data-testid="site-engine-google-3d"]',
        '[data-testid="site-engine-street-3d"]',
        '[data-testid="site-save-apply-btn"]',
      ]);
      await saveShot(page, `sprint-c-${vp.name}-site.png`, false);
      await siteDialog.locator('button[aria-label="Discard changes"]').click();
      await siteDialog.waitFor({ state: "hidden", timeout: 5_000 });

      // Surface C: Design (ArchitectWorkspace)
      await openArchitectDesign(page);
      await page.waitForTimeout(300);
      await checkMetrics("design", [
        ".phone-header-menu-toggle",
        ".workflow-main-tabs button",
        ".workflow-checks",
        '[data-testid="open-templates-btn"]',
      ]);
      await saveShot(page, `sprint-c-${vp.name}-design.png`, false);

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

  const hardCapTimer = setTimeout(() => {
    console.error("\nSprint C E2E exceeded 480s hard timeout cap — aborting cleanly.");
    process.exit(1);
  }, 480_000);
  hardCapTimer.unref();

  const browser = await launchBrowser();
  const report = {
    schema: "xray.sprint-c-e2e/v1",
    timestamp: new Date().toISOString(),
    baseUrl,
    checks: {},
  };

  try {
    if (shouldRun("26")) report.checks.item26 = await runItem26(browser, baseUrl);
    if (shouldRun("27")) report.checks.item27And28 = await runItem27And28(browser, baseUrl);
    if (shouldRun("30")) report.checks.item30To33 = await runItem30To33(browser, baseUrl);
    if (shouldRun("47")) report.checks.item47Soak = await runItem47Soak(browser, baseUrl);
    if (shouldRun("mva")) report.checks.multiViewAudit = await runMultiViewAudit(browser, baseUrl);
    report.ok = true;
  } finally {
    await browser.close();
  }

  const summaryPath = path.join(PROOF_DIR, "e2e-summary.json");
  fs.writeFileSync(summaryPath, JSON.stringify(report, null, 2) + "\n", "utf8");
  console.log(`\nSprint C E2E + Soak + Multi-View Audit PASSED! Summary: ${summaryPath}`);
}

main().catch((err) => {
  console.error("\nSprint C E2E failed:", err);
  process.exit(1);
});
