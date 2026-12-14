#!/usr/bin/env node
/**
 * Sprint A Deterministic Playwright E2E + Multi-View Audit Harness.
 * Verifies #1, #2, #3, #4, #7, #12, #15 and Multi-View Audit (1440x900, 1280x800, 820x1180, 390x844)
 * against the built preview server at http://127.0.0.1:8080 (or --url).
 *
 * Usage:
 *   node scripts/verify-sprint-a-e2e.mjs
 *   node scripts/verify-sprint-a-e2e.mjs --url http://127.0.0.1:8080/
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

const PROOF_DIR = path.join(REPO_ROOT, "proof", "growth", "2026-12-14-sprint-a");
const BRAIN_PROOF_DIR =
  "C:\\Users\\danie\\.gemini\\antigravity\\brain\\7ae6602f-612a-4d26-838e-30faa2e39d39";
const MVA_INJECT_PATH = "C:\\Users\\danie\\.agents\\skills\\multi-view-audit\\inject.js";

function parseArgs(argv) {
  let baseUrl = "http://127.0.0.1:8080/";
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--url" && argv[i + 1]) {
      baseUrl = argv[i + 1];
      if (!baseUrl.endsWith("/")) baseUrl += "/";
      i += 1;
    }
  }
  return { baseUrl };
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

async function waitForReady(page) {
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ state: "visible", timeout: 25_000 });
}

async function waitForSavedChip(page) {
  await page.locator('.save-chip[data-save-state="saved"]').waitFor({ state: "visible", timeout: 15_000 });
}

async function openWorkflow(page, mainLabel, subLabel = null) {
  const mainBtn = page.locator(".workflow-main-tabs button", { hasText: mainLabel }).first();
  await mainBtn.click();
  if (subLabel) {
    const subBtn = page.locator(".workflow-context-controls button", { hasText: subLabel }).first();
    if ((await subBtn.count()) > 0) {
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

async function archExec(page, fn, arg) {
  const beforeRev = await page.locator(".architect-workspace").getAttribute("data-design-revision");
  const res = await page.evaluate(({ fnSrc, arg }) => {
    const api = window.__xrayArchitect;
    if (!api) throw new Error("window.__xrayArchitect not mounted");
    const callable = eval(`(${fnSrc})`);
    return callable(api, arg);
  }, { fnSrc: fn.toString(), arg });
  if (res && typeof res === "object" && res.ok === false) {
    throw new Error(`Architect API failed: ${res.error}`);
  }
  await page.waitForFunction(
    (prev) => {
      const el = document.querySelector(".architect-workspace");
      return el && el.getAttribute("data-design-revision") !== prev;
    },
    beforeRev,
    { timeout: 10_000 },
  );
  return res;
}

async function openProjectMenu(page) {
  await page.locator(".project-menu-trigger").click();
  await page.locator('dialog.workspace-dialog[aria-label="Project"]').waitFor({ state: "visible", timeout: 10_000 });
}

async function closeAllDialogs(page) {
  for (let i = 0; i < 4; i += 1) {
    const closeBtns = page.locator("dialog.workspace-dialog[open] > header.workspace-dialog-heading button");
    const count = await closeBtns.count();
    if (count === 0) break;
    await closeBtns.last().click();
    await page.waitForTimeout(100);
  }
}

function makeOfflineStudyJson() {
  return JSON.stringify({
    schema: "xray.source-building/v1",
    units: "m",
    coordinateSystem: "X right, Y up, Z toward street",
    source: {
      name: "Offline Local Study Fixture",
      sha256: "a".repeat(64),
      pageCount: 1,
    },
    sourceSheets: [{ page: 1, title: "Inferred street elevation", width: 1191, height: 842, role: "concept" }],
    diagnostics: {
      kind: "xray.facade-study/v1",
      parameters: { depth: 9, corner_radius: 1.32, fin_pitch: 0.145, slope: 0.168, seed: 42, backdrop: "garden" },
    },
    bounds: { min: [-10, -2, -9], max: [10, 6, 8] },
    floorElevations: { ground: 0, upper: 2.56 },
    presentation: { cameraDirection: [0, 0.01, 1], edgeOpacity: 0 },
    materials: { lime: { color: "#eee5da", roughness: 0.84 } },
    objects: [
      {
        id: "planter",
        label: "Planter",
        category: "wall",
        level: "ground",
        material: "lime",
        positions: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0],
        indices: [0, 1, 2, 0, 2, 3],
        evidenceState: "inferred",
        note: "Authored exterior study. Inferred, uncalibrated, display only.",
        sourceRefs: [
          {
            page: 1,
            region: [100, 100, 200, 200],
            evidenceState: "inferred",
            note: "Authored exterior study. Inferred, uncalibrated, display only.",
          },
        ],
      },
    ],
    assumptions: ["Authored exterior study. Inferred, uncalibrated, display only."],
    summary: {
      floors: 2,
      wallRuns: 1,
      openings: 0,
      windows: 0,
      doors: 0,
      roofFaces: 0,
      objects: 1,
      visibleNamedRooms: 0,
      method: "xray.facade-study/v1",
      status: "Authored exterior study. Inferred, uncalibrated, display only.",
    },
  });
}

function makeTestSvgPlan() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
  <rect x="40" y="40" width="720" height="520" fill="#fffefa" stroke="#1f2937" stroke-width="4"/>
  <line x1="120" y1="300" x2="680" y2="300" stroke="#0f766e" stroke-width="6"/>
  <text x="360" y="280" font-family="sans-serif" font-size="20" fill="#111827">10.0 m reference</text>
</svg>`;
}

async function launchBrowser() {
  return chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
    ...(process.platform === "win32" ? { channel: "msedge" } : {}),
  });
}

async function saveShot(page, name, copyToBrain = false) {
  fs.mkdirSync(PROOF_DIR, { recursive: true });
  const localPath = path.join(PROOF_DIR, name);
  await page.screenshot({ path: localPath, fullPage: false });
  if (copyToBrain && fs.existsSync(BRAIN_PROOF_DIR)) {
    fs.copyFileSync(localPath, path.join(BRAIN_PROOF_DIR, name));
  }
  return localPath;
}

/**
 * #1 Mid-edit reload & tab-close durability (Design + Measure + Estimate)
 * #15 Opening centering persistence
 */
async function runItem1And15(browser, baseUrl) {
  console.log("\n=== [E2E #1 & #15] Mid-edit reload & tab-close durability + Opening centering ===");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    let page = await context.newPage();
    let tracker = attachErrorTracker(page, "item1-tab1");
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await waitForReady(page);
    await waitForSavedChip(page);

    // 1A. Import an SVG plan in Drawings so Measure has a real verified source
    await page.locator('input[data-testid="drawings-file-input"]').setInputFiles({
      name: "sprint-a-plan.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(makeTestSvgPlan(), "utf8"),
    });
    await page.locator(".sheets-document-preview").waitFor({ state: "visible", timeout: 15_000 });
    await waitForSavedChip(page);

    // 1B. Design (Architect): create walls + centered opening (#15)
    await openArchitectDesign(page);

    const w1 = await archExec(page, (api) => api.addWall({ a: [0, 0], b: [4000, 0], height: 2700, name: "Durability Wall A" }));
    await archExec(page, (api) => api.addWall({ a: [4000, 0], b: [4000, 3500], height: 2700, name: "Durability Wall B" }));
    const d1 = await archExec(page, (api, wallId) =>
      api.addOpening({
        wallId,
        kind: "door",
        tag: "D01",
        offset: 2000,
        width: 900,
        height: 2100,
      }),
      w1.id,
    );
    const archSetup = { wallId: w1.id, doorId: d1.id, revision: d1.revision };
    await waitForSavedChip(page);
    await page.waitForTimeout(300);

    // 1C. Measure: calibrate & draw a takeoff run
    await openWorkflow(page, "Takeoff", "Measure");
    await page.locator("aside.measure-inspector").waitFor({ state: "visible", timeout: 15_000 });
    const distInput = page.locator("aside.measure-inspector .calibration-distance-field input");
    await distInput.fill("10");
    await page.locator("aside.measure-inspector button:has-text('Pick two points')").click();
    const previewBox = await page.locator(".measure-document-preview svg, .measure-document-preview canvas").first().boundingBox();
    assert.ok(previewBox && previewBox.width > 50, "Measure preview canvas/svg must be visible");
    await page.mouse.click(previewBox.x + previewBox.width * 0.2, previewBox.y + previewBox.height * 0.5);
    await page.mouse.click(previewBox.x + previewBox.width * 0.8, previewBox.y + previewBox.height * 0.5);
    await page.locator("aside.measure-inspector button:has-text('Lock scale')").click();
    await page.locator("aside.measure-inspector button:has-text('Unlock to change')").waitFor({ state: "visible", timeout: 10_000 });

    await page.locator('fieldset.measure-tools button:has-text("Run")').click();
    await page.mouse.click(previewBox.x + previewBox.width * 0.25, previewBox.y + previewBox.height * 0.35);
    await page.mouse.click(previewBox.x + previewBox.width * 0.75, previewBox.y + previewBox.height * 0.35);
    await page.locator('fieldset.measure-tools button:has-text("Finish trace")').click();
    await waitForSavedChip(page);

    // 1D. Estimate: add a priced worksheet line via TypedRateForm
    await openWorkflow(page, "Estimate");
    await page.locator("form[data-typed-rate]").waitFor({ state: "visible", timeout: 15_000 });
    await page.locator('form[data-typed-rate] input[id$="-what"]').fill("Durability Fence Run");
    await page.locator('form[data-typed-rate] input[id$="-qty"]').fill("10");
    await page.locator('form[data-typed-rate] input[id$="-unit"]').fill("m");
    await page.locator('form[data-typed-rate] input[id$="-rate"]').fill("125.00");
    await page.locator('form[data-typed-rate] select[id$="-tax"]').selectOption("exclusive");
    await page.locator('form[data-typed-rate] input[id$="-pct"]').fill("10");
    await page.locator('form[data-typed-rate] button[type="submit"]').click();
    await page.locator('[data-testid="price-lines-summary"]').waitFor({ state: "visible", timeout: 10_000 });
    await waitForSavedChip(page);

    // Reload mid-session and verify Design + Opening centering + Measure + Estimate
    await page.reload({ waitUntil: "domcontentloaded", timeout: 45_000 });
    await waitForReady(page);
    await waitForSavedChip(page);

    // Verify Estimate survived reload
    await openWorkflow(page, "Estimate");
    await page.locator('[data-testid="price-lines-summary"]').waitFor({ state: "visible", timeout: 15_000 });
    const estSummaryReload = await page.locator('[data-testid="price-lines-summary"]').innerText();
    assert.match(estSummaryReload, /1 priced line/i);

    // Verify Measure run survived reload
    await openWorkflow(page, "Takeoff", "Measure");
    await page.locator(".measure-main-column ul.space-y-1 > li").first().waitFor({ state: "visible", timeout: 10_000 });
    const runCountReload = await page.evaluate(() => {
      const raw = localStorage.getItem("xray:fencing-job:v2");
      return raw ? (JSON.parse(raw).runs?.length ?? 0) : 0;
    });
    assert.ok(runCountReload >= 1, `Expected >= 1 run after reload, got ${runCountReload}`);

    // Verify Design + Opening centering (#15) survived reload
    await openArchitectDesign(page);
    const afterReloadDesign = await page.evaluate(
      ({ wallId, doorId }) => {
        const objs = window.__xrayArchitect.listObjects();
        const wall = objs.walls.find((w) => w.id === wallId);
        const door = objs.openings.find((o) => o.id === doorId);
        const wallLen = wall ? Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]) : 0;
        const offCenterByMm = door ? Math.round(door.offset - wallLen / 2) : NaN;
        return { wallCount: objs.walls.length, openingCount: objs.openings.length, offCenterByMm, wallName: wall?.name };
      },
      { wallId: archSetup.wallId, doorId: archSetup.doorId },
    );
    assert.equal(afterReloadDesign.wallCount, 2, "2 walls must survive reload");
    assert.equal(afterReloadDesign.openingCount, 1, "1 opening must survive reload");
    assert.equal(afterReloadDesign.offCenterByMm, 0, "#15 centered opening offCenterByMm must remain 0 after reload");

    // 1E. Tab-close durability: make another edit in Design, wait for write, close tab, reopen in new tab
    const thirdWallRes = await archExec(page, (api) =>
      api.addWall({ a: [4000, 3500], b: [0, 3500], height: 2700, name: "Tab-Close Wall C" }),
    );
    assert.equal(thirdWallRes.ok, true);
    await waitForSavedChip(page);
    await page.waitForTimeout(250);
    tracker.assertClean();

    // Close the page (triggers pagehide) and immediately open a fresh tab in the same context
    await page.close();
    page = await context.newPage();
    tracker = attachErrorTracker(page, "item1-tab2");
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await waitForReady(page);
    await waitForSavedChip(page);

    await openArchitectDesign(page);
    const afterTabClose = await page.evaluate(
      ({ wallId, doorId }) => {
        const objs = window.__xrayArchitect.listObjects();
        const wall = objs.walls.find((w) => w.id === wallId);
        const door = objs.openings.find((o) => o.id === doorId);
        const wallLen = wall ? Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]) : 0;
        return {
          wallCount: objs.walls.length,
          hasWallC: objs.walls.some((w) => w.name === "Tab-Close Wall C"),
          offCenterByMm: door ? Math.round(door.offset - wallLen / 2) : NaN,
          recoveryBlocked: document.querySelector(".workspace-recovery-screen") !== null,
        };
      },
      { wallId: archSetup.wallId, doorId: archSetup.doorId },
    );
    assert.equal(afterTabClose.wallCount, 3, "All 3 walls must survive tab close & reopen");
    assert.equal(afterTabClose.hasWallC, true, "Tab-Close Wall C must persist");
    assert.equal(afterTabClose.offCenterByMm, 0, "Centered opening offCenterByMm must stay 0 after tab close");
    assert.equal(afterTabClose.recoveryBlocked, false, "persistenceRecoveryBlocked must be false");

    await openWorkflow(page, "Estimate");
    const estAfterTabClose = await page.locator('[data-testid="price-lines-summary"]').innerText();
    assert.match(estAfterTabClose, /1 priced line/i);
    tracker.assertClean();

    return { ok: true, wallCount: afterTabClose.wallCount, offCenterByMm: afterTabClose.offCenterByMm };
  } finally {
    await context.close();
  }
}

/**
 * #2 Startup legacy IDB migration & live storage meter
 */
async function runItem2(browser, baseUrl) {
  console.log("\n=== [E2E #2] Startup legacy IDB migration & live storage meter ===");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    const tracker = attachErrorTracker(page, "item2-migration");
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await waitForReady(page);
    await waitForSavedChip(page);

    // Create a valid design, capture its JSON, delete it from IDB, and seed it as legacy localStorage keys
    await openArchitectDesign(page);
    await archExec(page, (api) =>
      api.addWall({ a: [0, 0], b: [5000, 0], height: 2700, name: "Legacy Migrated Wall" }),
    );
    const seeded = await page.evaluate(async () => {
      const activeId = document.querySelector(".architect-workspace")?.getAttribute("data-design-id");
      if (!activeId) throw new Error("No active project id found");
      const validJson = window.__xrayArchitect.exportModelJson();
      await new Promise((resolve, reject) => {
        const req = indexedDB.open("xray-architect-store", 1);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction("designs", "readwrite");
          tx.objectStore("designs").delete(activeId);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            db.close();
            reject(tx.error);
          };
        };
        req.onerror = () => reject(req.error);
      });
      localStorage.setItem(`xray:architect:v1:${encodeURIComponent(activeId)}`, validJson);
      localStorage.setItem(`xray_architect_legacy_${activeId}`, "legacy-pad-" + "x".repeat(4096));
      return { activeId };
    });

    // Reload so startup hydration sweeps legacy keys into IndexedDB
    await page.reload({ waitUntil: "domcontentloaded", timeout: 45_000 });
    await waitForReady(page);
    await waitForSavedChip(page);

    // Open Design to confirm migrated design loaded & IDB contains it
    await openArchitectDesign(page);
    const migrationCheck = await page.evaluate(async (activeId) => {
      const objs = window.__xrayArchitect?.listObjects();
      let lsBytes = 0;
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k !== null) lsBytes += k.length + (localStorage.getItem(k)?.length ?? 0);
      }
      const idbHasDesign = await new Promise((resolve) => {
        const req = indexedDB.open("xray-architect-store", 1);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction("designs", "readonly");
          const getReq = tx.objectStore("designs").get(activeId);
          getReq.onsuccess = () => {
            db.close();
            resolve(Boolean(getReq.result && String(getReq.result.raw).includes("Legacy Migrated Wall")));
          };
          getReq.onerror = () => {
            db.close();
            resolve(false);
          };
        };
        req.onerror = () => resolve(false);
      });
      return {
        hasLegacyWall: Boolean(objs?.walls?.some((w) => w.name === "Legacy Migrated Wall")),
        lsBytes,
        idbHasDesign,
        legacyKeyRemaining: localStorage.getItem(`xray_architect_legacy_${activeId}`) !== null,
      };
    }, seeded.activeId);

    assert.equal(migrationCheck.hasLegacyWall, true, "Migrated Legacy Wall must render in Design");
    assert.equal(migrationCheck.idbHasDesign, true, "Design must be stored in xray-architect-store IDB");
    assert.ok(migrationCheck.lsBytes < 1024 * 1024, `localStorage must remain < 1 MB (got ${migrationCheck.lsBytes} bytes)`);

    // Check live storage meters in ProjectLibrary, ProjectBackups, and WorkspaceDiagnostics
    await openProjectMenu(page);
    await page.locator("button.project-library-trigger").click();
    const libMeter = await page.locator('[data-testid="project-library-storage-meter"]').innerText();
    assert.match(libMeter, /Storage:\s*\d+\.\d+\s*MB used/i);
    await closeAllDialogs(page);

    await openProjectMenu(page);
    await page.locator("button.backup-trigger").click();
    const backupMeter = await page.locator('[data-testid="backup-storage-quota"]').innerText();
    assert.match(backupMeter, /(Device storage|Quick settings cache):/i);
    await closeAllDialogs(page);

    // Expand WorkspaceDiagnostics -> Status tab
    await page.locator("button.workspace-diagnostics-toggle").click();
    const statusTab = page.locator("#workspace-tab-Status");
    if ((await statusTab.getAttribute("aria-selected")) !== "true") {
      await statusTab.click();
    }
    const diagMeter = await page.locator('[data-testid="diagnostics-storage-meter"]').innerText();
    assert.match(diagMeter, /Storage:\s*\d+\.\d+\s*MB used/i);

    tracker.assertClean();
    return { ok: true, lsBytes: migrationCheck.lsBytes, libMeter, diagMeter };
  } finally {
    await context.close();
  }
}

/**
 * #3 Multi-window concurrent edit & lock handoff
 */
async function runItem3(browser, baseUrl) {
  console.log("\n=== [E2E #3] Multi-window concurrent edit & lock handoff ===");
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    const win1 = await context.newPage();
    const t1 = attachErrorTracker(win1, "item3-win1");
    await win1.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await waitForReady(win1);
    await openArchitectDesign(win1);

    // Window 1 writes a wall and waits for saved state
    const w1Res = await win1.evaluate(() => {
      return window.__xrayArchitect.addWall({ a: [0, 0], b: [3600, 0], height: 2700, name: "Win1 Saved Wall" });
    });
    assert.equal(w1Res.ok, true);
    await waitForSavedChip(win1);
    await win1.waitForTimeout(300);

    // Open Window 2 on the same project
    const win2 = await context.newPage();
    const t2 = attachErrorTracker(win2, "item3-win2");
    await win2.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await win2.locator('[data-testid="readonly-workspace-banner"]').waitFor({ state: "visible", timeout: 15_000 });
    const hasReadOnlyAttr = await win2.locator('[data-workspace-access="read-only"]').count();
    assert.ok(hasReadOnlyAttr >= 1, "Window 2 must have [data-workspace-access='read-only']");
    const disabledControls = await win2.locator('[data-readonly-disabled="true"]').count();
    assert.ok(disabledControls > 0, "Window 2 must disable edit controls while read-only");

    // Take over editing in Window 2
    await win2.locator('[data-testid="readonly-workspace-banner"] button:has-text("Switch editing here")').click();
    await win2.locator('[data-testid="readonly-workspace-banner"]').waitFor({ state: "hidden", timeout: 15_000 });
    await waitForReady(win2);

    // Window 1 should become read-only without clobbering its saved wall
    await win1.locator('[data-testid="readonly-workspace-banner"]').waitFor({ state: "visible", timeout: 15_000 });

    await openArchitectDesign(win2);
    const win2Check = await win2.evaluate(() => {
      const objs = window.__xrayArchitect.listObjects();
      return {
        hasWin1Wall: objs.walls.some((w) => w.name === "Win1 Saved Wall"),
        wallCount: objs.walls.length,
      };
    });
    assert.equal(win2Check.hasWin1Wall, true, "Window 2 handoff must preserve Window 1's last saved wall");

    t1.assertClean();
    t2.assertClean();
    return { ok: true, disabledControlsInReadOnly: disabledControls, win2WallCount: win2Check.wallCount };
  } finally {
    await context.close();
  }
}

/**
 * #4 Full-project Backup -> Restore parity
 */
async function runItem4(browser, baseUrl) {
  console.log("\n=== [E2E #4] Backup -> Restore parity ===");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  try {
    const page = await context.newPage();
    const tracker = attachErrorTracker(page, "item4-backup-restore");
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await waitForReady(page);
    await waitForSavedChip(page);

    // Populate Design with curved wall, stair, beam, column, balustrade, service points, pins
    await openArchitectDesign(page);

    await archExec(page, (api) => api.addWall({ a: [0, 0], b: [6000, 0], height: 2700, name: "Parity Wall North" }));
    await archExec(page, (api) => api.addWall({ a: [6000, 0], b: [6000, 5000], height: 2700, name: "Parity Wall East" }));
    await archExec(page, (api) => api.addSlab({ points: [[0, 0], [6000, 0], [6000, 5000], [0, 5000]], thickness: 150 }));
    await archExec(page, (api) => api.addRoof({ points: [[-300, -300], [6300, -300], [6300, 5300], [-300, 5300]] }));
    await archExec(page, (api) => api.addColumn({ center: [3000, 2500], widthMm: 200, depthMm: 200, heightMm: 2700 }));
    await archExec(page, (api) => api.addStair({ origin: [1000, 1000], width: 1000, length: 3200, riseMm: 2700 }));
    await archExec(page, (api) => {
      const cur = JSON.parse(api.exportModelJson());
      cur.walls.push({
        id: "curved-wall-1",
        revision: 1,
        levelId: cur.levels[0].id,
        name: "Curved Feature Wall",
        a: [0, 5000],
        b: [6000, 5000],
        height: 2700,
        bulgeMm: -450,
        layers: structuredClone(cur.walls[0].layers),
      });
      (cur.beams ??= []).push({
        id: "beam-1",
        revision: 1,
        levelId: cur.levels[0].id,
        name: "Ridge Beam",
        a: [0, 2500],
        b: [6000, 2500],
        elevationMm: 2400,
        widthMm: 150,
        depthMm: 300,
        material: "LVL",
      });
      (cur.balustrades ??= []).push({
        id: "bal-1",
        revision: 1,
        levelId: cur.levels[0].id,
        name: "Deck Balustrade",
        a: [0, 0],
        b: [0, 5000],
        heightMm: 1000,
        style: "baluster",
      });
      return api.loadModelJson(cur);
    });
    await page.locator('[data-testid="add-services-kit-btn"]').click();
    await waitForSavedChip(page);

    // Drop a collaboration pin via UI
    await page.locator('[data-testid="drop-pin-2d-btn"]').click();
    const svgBox = await page.locator("svg.architect-plan").boundingBox();
    assert.ok(svgBox, "svg.architect-plan must be visible");
    await page.mouse.click(svgBox.x + svgBox.width * 0.5, svgBox.y + svgBox.height * 0.5);
    await page.locator('[data-testid="collab-drop-modal"]').waitFor({ state: "visible", timeout: 10_000 });
    await page.locator('[data-testid="collab-drop-title"]').fill("Approve Curved Wall");
    await page.locator('[data-testid="collab-drop-modal"] button[type="submit"]').click();
    await page.locator('[data-testid="collab-pins-drawer"]').waitFor({ state: "visible", timeout: 10_000 });

    // Also create a Present Mode saved scene via UI in Visualise > 3D viewer
    await openWorkflow(page, "Visualise", "3D viewer");
    const showDesignBtn = page.locator('[data-testid="show-design-in-viewer"]');
    if ((await showDesignBtn.count()) > 0) {
      await showDesignBtn.click();
    }
    const presentBtn = page.locator('[data-testid="present-mode-toggle"]');
    await presentBtn.waitFor({ state: "visible", timeout: 15_000 });
    await presentBtn.click();
    await page.locator('[data-testid="present-drawer-scenes"]').click();
    await page.locator('[data-testid="present-scene-name-input"]').fill("Parity Hero Angle");
    await page.locator('[data-testid="present-save-scene-btn"]').click();
    await page.locator('[data-testid="present-scene-list"] button:has-text("Parity Hero Angle")').waitFor({ state: "visible", timeout: 10_000 });
    await page.locator('[data-testid="present-exit-btn"]').click();

    // Add priced lines in Estimate so quote totals are non-zero
    await openWorkflow(page, "Estimate");
    await page.locator("form[data-typed-rate]").waitFor({ state: "visible", timeout: 15_000 });
    await page.locator('form[data-typed-rate] input[id$="-what"]').fill("Curved Wall Framing");
    await page.locator('form[data-typed-rate] input[id$="-qty"]').fill("18.5");
    await page.locator('form[data-typed-rate] input[id$="-unit"]').fill("m");
    await page.locator('form[data-typed-rate] input[id$="-rate"]').fill("240.00");
    await page.locator('form[data-typed-rate] select[id$="-tax"]').selectOption("exclusive");
    await page.locator('form[data-typed-rate] input[id$="-pct"]').fill("10");
    await page.locator('form[data-typed-rate] button[type="submit"]').click();
    await page.locator('[data-testid="price-lines-summary"]').waitFor({ state: "visible", timeout: 10_000 });
    const preBackupQuoteSummary = await page.locator('[data-testid="price-lines-summary"]').innerText();
    await waitForSavedChip(page);

    // Record pre-backup Design counts
    await openArchitectDesign(page);
    const preCounts = await page.evaluate(() => {
      const o = JSON.parse(window.__xrayArchitect.exportModelJson());
      return {
        walls: o.walls.length,
        curvedWalls: o.walls.filter((w) => typeof w.bulgeMm === "number" && Math.abs(w.bulgeMm) >= 1).length,
        stairs: (o.stairs ?? []).length,
        beams: (o.beams ?? []).length,
        columns: (o.columns ?? []).length,
        balustrades: (o.balustrades ?? []).length,
        servicePoints: (o.servicePoints ?? []).length,
      };
    });
    assert.ok(preCounts.walls >= 3 && preCounts.curvedWalls >= 1 && preCounts.stairs >= 1 && preCounts.beams >= 1 && preCounts.columns >= 1 && preCounts.balustrades >= 1 && preCounts.servicePoints >= 1);

    // Open Backups, save, download .xray-backup.json
    await openProjectMenu(page);
    await page.locator("button.backup-trigger").click();
    await page.locator('button:has-text("Save project backup")').click();
    await page.locator('article.backup-item button:has-text("Download")').first().waitFor({ state: "visible", timeout: 15_000 });
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.locator('article.backup-item button:has-text("Download")').first().click(),
    ]);
    const backupFilePath = path.join(PROOF_DIR, download.suggestedFilename() || "sprint-a-backup.xray-backup.json");
    await download.saveAs(backupFilePath);
    const backupJson = JSON.parse(fs.readFileSync(backupFilePath, "utf8"));
    assert.ok(backupJson.records.architecture, "Backup must contain architecture record");
    assert.ok(backupJson.records.priceBooks, "Backup must contain priceBooks record");
    assert.ok(backupJson.records.presentScenes, "Backup must contain presentScenes record");
    assert.ok(backupJson.records.collaborationPins, "Backup must contain collaborationPins record");

    // Close Backups and start a new empty project so current workspace has 0 walls & 0 priced lines
    await closeAllDialogs(page);
    await page.locator("button.project-tab-add").click();
    await waitForReady(page);
    await openArchitectDesign(page);
    const cleanWalls = await page.evaluate(() => window.__xrayArchitect.listObjects().walls.length);
    assert.equal(cleanWalls, 0, "New blank project must start with 0 walls");

    // Import & Restore the .xray-backup.json via ProjectBackups UI
    await openProjectMenu(page);
    await page.locator("button.backup-trigger").click();
    await page.locator('input[aria-label="Import project backup file"]').setInputFiles(backupFilePath);
    await page.locator('section.backup-preview').waitFor({ state: "visible", timeout: 15_000 });
    await page.locator('section.backup-preview button:has-text("Review restore impact")').click();
    await page.locator('button:has-text("Restore this snapshot and reload")').waitFor({ state: "visible", timeout: 15_000 });
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 45_000 }),
      page.locator('button:has-text("Restore this snapshot and reload")').click(),
    ]);
    await page.locator('button:has-text("Open workspace")').waitFor({ state: "visible", timeout: 20_000 });
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 45_000 }),
      page.locator('button:has-text("Open workspace")').click(),
    ]);
    await waitForReady(page);
    await waitForSavedChip(page);

    // Assert restored counts and quote total match pre-backup
    await openArchitectDesign(page);
    const postCounts = await page.evaluate(() => {
      const o = JSON.parse(window.__xrayArchitect.exportModelJson());
      return {
        walls: o.walls.length,
        curvedWalls: o.walls.filter((w) => typeof w.bulgeMm === "number" && Math.abs(w.bulgeMm) >= 1).length,
        stairs: (o.stairs ?? []).length,
        beams: (o.beams ?? []).length,
        columns: (o.columns ?? []).length,
        balustrades: (o.balustrades ?? []).length,
        servicePoints: (o.servicePoints ?? []).length,
      };
    });
    assert.deepEqual(postCounts, preCounts, "Restored Design element counts must match pre-backup counts");

    await openWorkflow(page, "Estimate");
    await page.locator('[data-testid="price-lines-summary"]').waitFor({ state: "visible", timeout: 15_000 });
    const postBackupQuoteSummary = await page.locator('[data-testid="price-lines-summary"]').innerText();
    assert.equal(postBackupQuoteSummary, preBackupQuoteSummary, "Restored Estimate summary & dollar total must match pre-backup");

    tracker.assertClean();
    return { ok: true, preCounts, postCounts, quoteTotalMatch: true };
  } finally {
    await context.close();
  }
}

/**
 * #7 Offline cold-start & no-network resilience
 */
async function runItem7(browser, baseUrl) {
  console.log("\n=== [E2E #7] Offline cold-start & no-network resilience ===");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const blockedRequests = [];
    const blockedSet = new Set();
    await context.route("**/*", (route) => {
      const url = route.request().url();
      const isLoopbackStatic =
        (url.startsWith("http://127.0.0.1:") || url.startsWith("http://localhost:") || url.startsWith("data:") || url.startsWith("blob:")) &&
        !url.includes("/api/");
      if (isLoopbackStatic) {
        return route.continue();
      }
      blockedRequests.push(url);
      blockedSet.add(url);
      return route.abort();
    });

    const page = await context.newPage();
    const tracker = attachErrorTracker(page, "item7-offline", blockedSet);
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await waitForReady(page);

    // Open Design + Templates
    await openArchitectDesign(page);
    await page.locator('[data-testid="open-templates-btn"]').click();
    await page.locator('[data-testid="starter-templates-modal"]').waitFor({ state: "visible", timeout: 10_000 });
    await page.locator('button[aria-label="Close templates"]').click();
    await page.locator('[data-testid="starter-templates-modal"]').waitFor({ state: "hidden", timeout: 5_000 });

    // Edit wall offline
    const addRes = await page.evaluate(() =>
      window.__xrayArchitect.addWall({ a: [0, 0], b: [4200, 0], height: 2700, name: "Offline Persisted Wall" }),
    );
    assert.equal(addRes.ok, true);
    await waitForSavedChip(page);

    // Open Visualise > 3D viewer & Local study
    await openWorkflow(page, "Visualise", "3D viewer");
    const showDesignOffline = page.locator('[data-testid="show-design-in-viewer"]');
    if ((await showDesignOffline.count()) > 0) {
      await showDesignOffline.click();
    }
    await page.locator("canvas").first().waitFor({ state: "visible", timeout: 15_000 });

    await page.locator('[data-testid="open-study"]').click();
    await page.locator('input[data-testid="study-file"]').setInputFiles({
      name: "offline-study.json",
      mimeType: "application/json",
      buffer: Buffer.from(makeOfflineStudyJson(), "utf8"),
    });
    await page.locator('[data-testid="study-viewer"] canvas[aria-label="Interactive facade study, inferred geometry"]').waitFor({ state: "visible", timeout: 15_000 });
    await page.locator('[data-testid="study-exit"]').click();

    // Open Estimate (Price books) offline
    await openWorkflow(page, "Estimate");
    await page.locator("section.price-books").waitFor({ state: "visible", timeout: 15_000 });

    // Reload offline and confirm Design edit persisted
    await page.reload({ waitUntil: "domcontentloaded", timeout: 45_000 });
    await waitForReady(page);
    await openArchitectDesign(page);
    const hasOfflineWall = await page.evaluate(() =>
      window.__xrayArchitect.listObjects().walls.some((w) => w.name === "Offline Persisted Wall"),
    );
    assert.equal(hasOfflineWall, true, "Offline wall edit must persist across reload");

    console.log(`Blocked ${blockedRequests.length} external/API requests in offline check.`);
    tracker.assertClean();
    return { ok: true, blockedExternalOrApiRequests: blockedRequests.length };
  } finally {
    await context.close();
  }
}

/**
 * #12 Numeric validation & revert across Design, Takeoff, and Estimate
 */
async function runItem12(browser, baseUrl) {
  console.log("\n=== [E2E #12] Numeric validation & revert across Design, Takeoff, and Estimate ===");
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    const tracker = attachErrorTracker(page, "item12-numeric");
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await waitForReady(page);

    // Import SVG plan so Takeoff CalibrationPanel is enabled
    await page.locator('input[data-testid="drawings-file-input"]').setInputFiles({
      name: "numeric-check.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(makeTestSvgPlan(), "utf8"),
    });
    await page.locator(".sheets-document-preview").waitFor({ state: "visible", timeout: 15_000 });

    // 1. Design numeric guards
    await openArchitectDesign(page);

    // 1a. Grid snap mm (-500 -> reverts to previous valid)
    const gridSnap = page.locator('input[data-testid="grid-snap-mm"]');
    const initialGrid = await gridSnap.inputValue();
    await gridSnap.fill("-500");
    await gridSnap.blur();
    await page.locator('[data-testid="grid-snap-error"][role="alert"]').waitFor({ state: "visible", timeout: 5_000 });
    assert.equal(await gridSnap.inputValue(), initialGrid, "Grid snap must revert on invalid -500");

    // 1b. Door width (0 -> reverts to previous valid)
    await page.locator('button[data-tool="door"]').click();
    const doorWidth = page.locator('input[data-testid="toolbar-door-width"]');
    const initialDoorW = await doorWidth.inputValue();
    await doorWidth.fill("0");
    await doorWidth.blur();
    await page.locator('[data-testid="toolbar-door-width-error"][role="alert"]').waitFor({ state: "visible", timeout: 5_000 });
    assert.equal(await doorWidth.inputValue(), initialDoorW, "Door width must revert on invalid 0");

    // 1c. Exact entry (letters "abc" -> reverts)
    const exactEntry = page.locator('input[aria-label="Exact drawing length mm"]');
    await exactEntry.fill("2500");
    await exactEntry.fill("abc");
    await exactEntry.blur();
    await page.locator('[data-testid="exact-length-error"][role="alert"]').waitFor({ state: "visible", timeout: 5_000 });
    assert.equal(await exactEntry.inputValue(), "2500", "Exact entry must revert to 2500 on 'abc'");

    // 2. Takeoff CalibrationPanel Known distance ("abc", "-500", "0" -> alert + revert)
    await openWorkflow(page, "Takeoff", "Measure");
    const knownDist = page.locator("aside.measure-inspector .calibration-distance-field input");
    await knownDist.fill("5.4");
    for (const bad of ["abc", "-500", "0"]) {
      await knownDist.fill(bad);
      await knownDist.blur();
      await page.locator('#calibration-distance-problem[role="alert"]').waitFor({ state: "visible", timeout: 5_000 });
      assert.equal(await knownDist.inputValue(), "5.4", `Known distance must revert to 5.4 on '${bad}'`);
    }

    // 2b. TakeoffItemsView Waste % (-500 -> alert + revert)
    const wasteInput = page.locator('.takeoff-item-form label:has-text("Waste %") input');
    await wasteInput.scrollIntoViewIfNeeded();
    const initialWaste = await wasteInput.inputValue();
    await wasteInput.fill("-500");
    await wasteInput.blur();
    await page.locator('.takeoff-item-form [role="alert"]').waitFor({ state: "visible", timeout: 5_000 });
    assert.equal(await wasteInput.inputValue(), initialWaste, "Waste % must revert on -500");

    // 3. Estimate TypedRateForm Quantity & Rate ("abc", "-500", "0" -> alert + revert)
    await openWorkflow(page, "Estimate");
    await page.locator("form[data-typed-rate]").waitFor({ state: "visible", timeout: 15_000 });
    const qtyInput = page.locator('form[data-typed-rate] input[id$="-qty"]');
    await qtyInput.fill("12");
    for (const bad of ["abc", "-500", "0"]) {
      await qtyInput.fill(bad);
      await qtyInput.blur();
      await page.locator('form[data-typed-rate] [role="alert"]').first().waitFor({ state: "visible", timeout: 5_000 });
      assert.equal(await qtyInput.inputValue(), "12", `Estimate quantity must revert to 12 on '${bad}'`);
    }

    const rateInput = page.locator('form[data-typed-rate] input[id$="-rate"]');
    await rateInput.fill("85");
    for (const bad of ["abc", "-500", "0"]) {
      await rateInput.fill(bad);
      await rateInput.blur();
      await page.locator('form[data-typed-rate] [role="alert"]').first().waitFor({ state: "visible", timeout: 5_000 });
      assert.equal(await rateInput.inputValue(), "85", `Estimate rate must revert to 85 on '${bad}'`);
    }

    tracker.assertClean();
    return { ok: true, testedControls: ["grid-snap-mm", "toolbar-door-width", "exact-entry", "calibration-known-distance", "takeoff-waste-percent", "estimate-qty", "estimate-rate"] };
  } finally {
    await context.close();
  }
}

/**
 * Multi-View Audit (1440x900, 1280x800, 820x1180, 390x844) + inject.js bezel screenshots
 */
async function runMultiViewAudit(browser, baseUrl) {
  console.log("\n=== [Multi-View Audit] 1440x900, 1280x800, 820x1180, 390x844 ===");
  const injectSource = fs.readFileSync(MVA_INJECT_PATH, "utf8");
  const results = [];

  // 1. Desktop 1440x900 with live multi-view-audit inject.js hardware bezels (iPhone + iPad Pro)
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const page = await context.newPage();
      const tracker = attachErrorTracker(page, "mva-bezel");
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
      await waitForReady(page);
      await openWorkflow(page, "Design");
      await page.locator(".architect-workspace").waitFor({ state: "visible", timeout: 20_000 });

      const mvaMsg = await page.evaluate((code) => {
        sessionStorage.setItem("__multi_view_audit", JSON.stringify({ device: "phone", topLevel: false }));
        return eval(code);
      }, injectSource);
      assert.match(String(mvaMsg), /multi-view audit on/i);
      await page.waitForTimeout(1500);
      await saveShot(page, "sprint-a-multiview-iphone.png", true);

      await page.evaluate(() => window.__mva.tablet());
      await page.waitForTimeout(1500);
      await saveShot(page, "sprint-a-multiview-ipad.png", true);

      await page.evaluate(() => window.__mva.close());
      tracker.assertClean();
    } finally {
      await context.close();
    }
  }

  // 2. Direct viewport layout & overflow + touch-target checks across all 4 viewports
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
      const page = await context.newPage();
      const tracker = attachErrorTracker(page, vp.name);
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
      await waitForReady(page);

      const panesToAudit = [
        { label: "Drawings", sub: null, shot: `sprint-a-${vp.name}-drawings.png` },
        { label: "Design", sub: null, shot: `sprint-a-${vp.name}-design.png` },
        { label: "Estimate", sub: null, shot: `sprint-a-${vp.name}-estimate.png` },
      ];

      for (const p of panesToAudit) {
        await openWorkflow(page, p.label, p.sub);
        await page.waitForTimeout(450);

        const metrics = await page.evaluate((checkTouch) => {
          const doc = document.documentElement;
          const overflow = doc.scrollWidth > doc.clientWidth + 1;
          const smallTouchTargets = [];
          if (checkTouch) {
            // Audit primary mobile/tablet interactive controls (menu toggle, nav tabs, primary pills)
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
        if (vp.checkTouch && metrics.smallTouchTargets.length > 0) {
          console.warn(`[WARN ${vp.name} ${p.label}] Touch targets < 44px:`, metrics.smallTouchTargets);
        }

        const copyKey = p.label === "Design" && (vp.name === "desktop-1440x900" || vp.name === "tablet-820x1180" || vp.name === "phone-390x844");
        await saveShot(page, p.shot, copyKey);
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
  const { baseUrl } = parseArgs(process.argv.slice(2));
  fs.mkdirSync(PROOF_DIR, { recursive: true });
  await ensurePreview(baseUrl);

  const browser = await launchBrowser();
  const report = {
    schema: "xray.sprint-a-e2e/v1",
    timestamp: new Date().toISOString(),
    baseUrl,
    checks: {},
  };

  try {
    report.checks.item1And15 = await runItem1And15(browser, baseUrl);
    report.checks.item2 = await runItem2(browser, baseUrl);
    report.checks.item3 = await runItem3(browser, baseUrl);
    report.checks.item4 = await runItem4(browser, baseUrl);
    report.checks.item7 = await runItem7(browser, baseUrl);
    report.checks.item12 = await runItem12(browser, baseUrl);
    report.checks.multiViewAudit = await runMultiViewAudit(browser, baseUrl);
    report.ok = true;
  } finally {
    await browser.close();
  }

  const summaryPath = path.join(PROOF_DIR, "e2e-summary.json");
  fs.writeFileSync(summaryPath, JSON.stringify(report, null, 2) + "\n", "utf8");
  console.log(`\nSprint A E2E + Multi-View Audit PASSED! Summary: ${summaryPath}`);
}

main().catch((err) => {
  console.error("\nSprint A E2E failed:", err);
  process.exit(1);
});
