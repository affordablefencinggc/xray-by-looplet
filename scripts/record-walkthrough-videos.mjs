#!/usr/bin/env node
/**
 * Automated Walkthrough Video Recorder (M6 / R4)
 *
 * Records real Playwright Chromium/Edge walkthrough videos (.webm) for X-Ray Engine's
 * Guided Tour & Live Assistant video library into `public/videos/`.
 *
 * Usage:
 *   node scripts/record-walkthrough-videos.mjs --url http://127.0.0.1:8082
 *   BASE_URL=http://127.0.0.1:8082 node scripts/record-walkthrough-videos.mjs --only upload-plans-calibration,architect-3d-draw
 */
import { copyFileSync, mkdirSync, rmSync, statSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

function argValue(name, fallback) {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx < 0 || idx + 1 >= process.argv.length) return fallback;
  return process.argv[idx + 1];
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`);
}

const BASE_URL = (argValue("url", process.env.BASE_URL || "http://127.0.0.1:8082") || "http://127.0.0.1:8082").replace(/\/+$/, "");
const OUT_DIR = resolve(argValue("out", "public/videos"));
const ONLY_ARG = argValue("only", "");
const ONLY_IDS = ONLY_ARG
  ? new Set(
      ONLY_ARG.split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    )
  : null;
const HEADLESS = !hasFlag("headful");
const STEP_WAIT_MS = Number(argValue("pause", "900"));

const pause = (page, ms = STEP_WAIT_MS) => page.waitForTimeout(ms);

async function safeClick(locator, timeout = 3500) {
  try {
    const target = locator.first();
    await target.waitFor({ state: "visible", timeout });
    await target.scrollIntoViewIfNeeded();
    await target.click({ timeout });
    return true;
  } catch {
    return false;
  }
}

async function selectTradeIfPresent(page, tradeId) {
  try {
    const select = page.locator('[data-tour-id="trade-selector"] select, select.trade-selector-select').first();
    if (await select.isVisible({ timeout: 2000 })) {
      await select.selectOption(tradeId);
      await pause(page, 600);
      return true;
    }
  } catch {
    // Trade selector may not be mounted in standalone modes.
  }
  return false;
}

async function clickWorkflowTab(page, label) {
  return safeClick(page.getByRole("navigation", { name: "Main workflow" }).getByRole("button", { name: label, exact: true }));
}

async function clickToolTab(page, label) {
  return safeClick(page.getByRole("navigation", { name: "Workspace tools" }).getByRole("button", { name: label, exact: true }));
}

async function waitAppReady(page) {
  await page.goto(`${BASE_URL}/`, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.locator('[data-hydration-status="ready"], .studio-header').first().waitFor({ state: "visible", timeout: 30000 });
  await pause(page, 800);
}

async function openSamplePracticePlan(page) {
  await clickWorkflowTab(page, "Drawings");
  await pause(page, 400);
  const sampleFile = resolve("public/examples/sketch-practice-room.svg");
  let loaded = false;
  try {
    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles(sampleFile);
    await pause(page, 1200);
    loaded = true;
  } catch {
    loaded = false;
  }
  await pause(page, loaded ? 800 : 400);
  return loaded;
}

async function loadArchitectDemo(page) {
  if (!(await clickWorkflowTab(page, "Design"))) {
    await safeClick(page.locator(".workflow-trade-toggle").first(), 1200);
    await pause(page, 300);
    await clickWorkflowTab(page, "Design");
  }
  await pause(page, 700);
  await safeClick(page.getByRole("button", { name: "Architectural workspace" }));
  await pause(page, 700);
  const loadedDemo = await safeClick(page.getByRole("button", { name: "Load demonstration" }), 5000);
  if (loadedDemo) {
    await pause(page, 1600);
  }
  return loadedDemo;
}

const SCENARIOS = [
  {
    id: "upload-plans-calibration",
    title: "Upload Plans & Lock Scale",
    async run(page) {
      await waitAppReady(page);
      await selectTradeIfPresent(page, "all");
      await clickWorkflowTab(page, "Drawings");
      await pause(page, 800);
      await openSamplePracticePlan(page);
      await pause(page, 1100);
      await clickWorkflowTab(page, "Takeoff");
      await pause(page, 700);
      await clickToolTab(page, "Measure");
      await pause(page, 900);
      const distInput = page.locator('.measure-inspector input[type="text"], .measure-inspector input[placeholder]').first();
      if (await distInput.isVisible({ timeout: 2000 }).catch(() => false)) {
        await distInput.fill("6");
        await pause(page, 600);
      }
      await safeClick(page.locator(".measure-inspector").getByRole("button", { name: /Pick|Calibrate|Start/i }));
      await pause(page, 1200);
    },
  },
  {
    id: "fencing-trade-takeoff",
    title: "Fencing Run, Gate & BOM Takeoff",
    async run(page) {
      await waitAppReady(page);
      await selectTradeIfPresent(page, "fencing");
      await openSamplePracticePlan(page);
      await clickWorkflowTab(page, "Takeoff");
      await pause(page, 700);
      await clickToolTab(page, "Measure");
      await pause(page, 900);
      await safeClick(page.getByRole("button", { name: /Expand measurement tools/i }));
      await pause(page, 600);
      await clickToolTab(page, "Quantities & components");
      await pause(page, 1200);
      await clickWorkflowTab(page, "Estimate");
      await pause(page, 1200);
    },
  },
  {
    id: "architect-3d-draw",
    title: "Architectural 2D Sketch to Live 3D",
    async run(page) {
      await waitAppReady(page);
      await selectTradeIfPresent(page, "architect");
      await loadArchitectDemo(page);
      await safeClick(page.getByRole("button", { name: "3D View" }));
      await pause(page, 1400);
      await safeClick(page.getByRole("button", { name: "Drawing sheets" }));
      await pause(page, 1100);
      await clickWorkflowTab(page, "Visualise");
      await pause(page, 1400);
    },
  },
  {
    id: "engineering-stiffness-checks",
    title: "Engineering 3D & Model Checks",
    async run(page) {
      await waitAppReady(page);
      await selectTradeIfPresent(page, "structural");
      await loadArchitectDemo(page);
      await clickWorkflowTab(page, "Checks");
      await pause(page, 900);
      await clickToolTab(page, "Review issues");
      await pause(page, 1400);
      await clickWorkflowTab(page, "Visualise");
      await pause(page, 1000);
      await safeClick(page.getByRole("button", { name: /Engineering|Structural/i }));
      await pause(page, 1400);
    },
  },
  {
    id: "visualise-ai-render",
    title: "3D Model Capture & AI Render",
    async run(page) {
      await waitAppReady(page);
      await selectTradeIfPresent(page, "architect");
      await loadArchitectDemo(page);
      await clickWorkflowTab(page, "Visualise");
      await pause(page, 900);
      await clickToolTab(page, "3D viewer");
      await pause(page, 1200);
      await clickToolTab(page, "Renders");
      await pause(page, 1400);
    },
  },
  {
    id: "takeoff-bom-quote",
    title: "Price Books, Worksheets & Quote PDF",
    async run(page) {
      await waitAppReady(page);
      await selectTradeIfPresent(page, "quantity-surveying");
      await clickWorkflowTab(page, "Estimate");
      await pause(page, 900);
      await safeClick(page.getByRole("button", { name: /Library|Worksheet/i }));
      await pause(page, 1000);
      const quoteDetails = page.locator("details").filter({ hasText: /quote/i }).first();
      if (await quoteDetails.isVisible({ timeout: 2000 }).catch(() => false)) {
        await quoteDetails.locator("summary").click().catch(() => {});
        await pause(page, 900);
      }
      await pause(page, 1200);
    },
  },
  {
    id: "checks-evidence-export",
    title: "Evidence Register & Handover Exports",
    async run(page) {
      await waitAppReady(page);
      await openSamplePracticePlan(page);
      await clickWorkflowTab(page, "Checks");
      await pause(page, 900);
      await clickToolTab(page, "Review issues");
      await pause(page, 1100);
      await clickToolTab(page, "Evidence & exports");
      await pause(page, 1500);
    },
  },
];

async function launchBrowser() {
  const launchOpts = {
    headless: HEADLESS,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  };
  try {
    return await chromium.launch(launchOpts);
  } catch (err) {
    if (process.platform === "win32") {
      return await chromium.launch({ ...launchOpts, channel: "msedge" });
    }
    throw err;
  }
}

async function main() {
  // Verify server responds before launching Playwright
  try {
    const res = await fetch(`${BASE_URL}/`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${BASE_URL}`);
    }
  } catch (err) {
    console.error(
      `Cannot reach X-Ray server at ${BASE_URL}: ${err instanceof Error ? err.message : String(err)}. Start the server first (e.g. PREVIEW_PORT=8082 node scripts/preview-built.mjs).`,
    );
    process.exit(1);
  }

  mkdirSync(OUT_DIR, { recursive: true });
  const tempRoot = mkdtempSync(join(tmpdir(), "xray-walkthrough-videos-"));
  const selected = ONLY_IDS ? SCENARIOS.filter((s) => ONLY_IDS.has(s.id)) : SCENARIOS;
  if (selected.length === 0) {
    console.error("No matching walkthrough scenarios selected.");
    process.exit(1);
  }

  const browser = await launchBrowser();
  const results = [];

  try {
    for (const scenario of selected) {
      const scenarioTmp = join(tempRoot, scenario.id);
      mkdirSync(scenarioTmp, { recursive: true });

      const context = await browser.newContext({
        viewport: { width: 1280, height: 720 },
        recordVideo: {
          dir: scenarioTmp,
          size: { width: 1280, height: 720 },
        },
      });
      const page = await context.newPage();
      const videoHandle = page.video();
      let error = null;

      try {
        await scenario.run(page);
      } catch (err) {
        error = err instanceof Error ? err.message : String(err);
      }

      await page.close();
      await context.close();

      const recordedPath = videoHandle ? await videoHandle.path() : null;
      const destPath = join(OUT_DIR, `${scenario.id}.webm`);
      let bytes = 0;
      if (recordedPath) {
        copyFileSync(recordedPath, destPath);
        bytes = statSync(destPath).size;
      }

      results.push({
        id: scenario.id,
        title: scenario.title,
        output: destPath,
        bytes,
        ok: Boolean(recordedPath && bytes > 0 && !error),
        ...(error ? { error } : {}),
      });
    }
  } finally {
    await browser.close();
    rmSync(tempRoot, { recursive: true, force: true });
  }

  console.log(JSON.stringify({ baseUrl: BASE_URL, outDir: OUT_DIR, results }, null, 2));
  const failed = results.filter((r) => !r.ok);
  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

await main();
