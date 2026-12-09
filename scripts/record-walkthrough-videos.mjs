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

/** Injects a high-contrast animated on-screen SVG mouse pointer and red click ripple ring so viewers clearly see every pointer move & click. */
async function installVisibleCursor(context) {
  await context.addInitScript(() => {
    const mount = () => {
      if (document.getElementById("xray-walkthrough-cursor")) return;
      const style = document.createElement("style");
      style.textContent = `
        #xray-walkthrough-cursor {
          position: fixed;
          top: -64px;
          left: -64px;
          width: 30px;
          height: 30px;
          z-index: 2147483647;
          pointer-events: none;
          transform: translate(-3px, -2px);
          transition: transform 80ms ease-out;
          filter: drop-shadow(0 2px 5px rgba(15, 23, 42, 0.55));
        }
        #xray-walkthrough-cursor.is-down {
          transform: translate(-3px, -2px) scale(0.86);
        }
        .xray-walkthrough-ripple {
          position: fixed;
          width: 48px;
          height: 48px;
          margin-left: -24px;
          margin-top: -24px;
          border-radius: 999px;
          border: 3px solid #dc2626;
          background: rgba(220, 38, 38, 0.26);
          z-index: 2147483646;
          pointer-events: none;
          animation: xrayCursorRipple 520ms ease-out forwards;
        }
        #xray-walkthrough-highlight {
          position: fixed;
          z-index: 2147483645;
          pointer-events: none;
          border-radius: 10px;
          border: 3px solid #dc2626;
          background: rgba(220, 38, 38, 0.10);
          box-shadow: 0 0 0 6px rgba(220, 38, 38, 0.24), 0 0 20px rgba(220, 38, 38, 0.45);
          opacity: 0;
          transition: opacity 140ms ease, top 140ms ease, left 140ms ease, width 140ms ease, height 140ms ease;
        }
        #xray-walkthrough-highlight.is-visible {
          opacity: 1;
        }
        #xray-walkthrough-highlight-tag {
          position: absolute;
          top: -26px;
          left: 0;
          padding: 2px 8px;
          border-radius: 999px;
          background: #dc2626;
          color: #ffffff;
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          white-space: nowrap;
          box-shadow: 0 4px 10px rgba(15, 23, 42, 0.35);
        }
        #xray-walkthrough-highlight-tag.is-below {
          top: auto;
          bottom: -26px;
        }
        @keyframes xrayCursorRipple {
          0% { transform: scale(0.35); opacity: 0.95; }
          100% { transform: scale(1.65); opacity: 0; }
        }
      `;
      (document.head || document.documentElement).appendChild(style);
      const hl = document.createElement("div");
      hl.id = "xray-walkthrough-highlight";
      const hlTag = document.createElement("span");
      hlTag.id = "xray-walkthrough-highlight-tag";
      hlTag.textContent = "Click";
      hl.appendChild(hlTag);
      document.documentElement.appendChild(hl);

      const el = document.createElement("div");
      el.id = "xray-walkthrough-cursor";
      el.innerHTML = `<svg width="32" height="32" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M4 3L22 14.2L13.8 16.4L10.4 24.5L4 3Z" fill="#dc2626" stroke="#ffffff" stroke-width="2.4" stroke-linejoin="round"/>
      </svg>`;
      document.documentElement.appendChild(el);

      window.__xrayShowButtonHighlight = (x, y, w, h, label) => {
        const pad = 5;
        const top = Math.max(2, Math.round(y - pad));
        const left = Math.max(2, Math.round(x - pad));
        hl.style.top = `${top}px`;
        hl.style.left = `${left}px`;
        hl.style.width = `${Math.max(20, Math.round(w + pad * 2))}px`;
        hl.style.height = `${Math.max(20, Math.round(h + pad * 2))}px`;
        hlTag.textContent = label || "Click";
        hlTag.classList.toggle("is-below", top < 34);
        hl.classList.add("is-visible");
      };
      window.__xrayHideButtonHighlight = () => {
        hl.classList.remove("is-visible");
      };
      const move = (e) => {
        el.style.left = `${e.clientX}px`;
        el.style.top = `${e.clientY}px`;
      };
      const pulse = (e) => {
        el.classList.add("is-down");
        window.setTimeout(() => el.classList.remove("is-down"), 180);
        const ring = document.createElement("div");
        ring.className = "xray-walkthrough-ripple";
        ring.style.left = `${e.clientX}px`;
        ring.style.top = `${e.clientY}px`;
        document.documentElement.appendChild(ring);
        window.setTimeout(() => ring.remove(), 560);
      };
      window.addEventListener("mousemove", move, true);
      window.addEventListener("pointermove", move, true);
      window.addEventListener("mousedown", pulse, true);
      window.addEventListener("pointerdown", pulse, true);
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", mount, { once: true });
    } else {
      mount();
    }
  });
}

async function glideTo(page, x, y, steps = 14) {
  await page.mouse.move(x, y, { steps });
}

async function glideClick(page, x, y, label = "Click") {
  await page.evaluate(
    ({ px, py, lbl }) => window.__xrayShowButtonHighlight?.(px - 14, py - 14, 28, 28, lbl),
    { px: x, py: y, lbl: label },
  ).catch(() => {});
  await glideTo(page, x, y, 14);
  await page.waitForTimeout(240);
  await page.mouse.click(x, y);
  await page.waitForTimeout(260);
  await page.evaluate(() => window.__xrayHideButtonHighlight?.()).catch(() => {});
}

async function safeClick(locator, timeout = 3500) {
  try {
    const target = locator.first();
    await target.waitFor({ state: "visible", timeout });
    await target.scrollIntoViewIfNeeded();
    const page = target.page();
    const box = await target.boundingBox();
    if (box && box.width > 0 && box.height > 0) {
      const rawText = ((await target.innerText().catch(() => "")) || (await target.getAttribute("aria-label").catch(() => "")) || "").trim().replace(/\s+/g, " ");
      const label = rawText ? `Click: ${rawText.slice(0, 26)}` : "Click here";
      await page.evaluate(
        ({ x, y, w, h, lbl }) => window.__xrayShowButtonHighlight?.(x, y, w, h, lbl),
        { x: box.x, y: box.y, w: box.width, h: box.height, lbl: label },
      ).catch(() => {});
      await glideTo(page, box.x + box.width / 2, box.y + box.height / 2, 14);
      await page.waitForTimeout(320);
    }
    await target.click({ timeout });
    await page.waitForTimeout(240);
    await page.evaluate(() => window.__xrayHideButtonHighlight?.()).catch(() => {});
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
        await safeClick(distInput);
        await distInput.fill("6");
        await pause(page, 600);
      }
      await safeClick(page.locator(".measure-inspector").getByRole("button", { name: /Pick|Calibrate|Start/i }));
      await pause(page, 500);
      // Click two clear calibration points on the practice plan and lock scale so the end result is visible
      const planSurface = page.locator(".measure-main-column svg, .measure-main-column canvas, .document-preview").first();
      const pBox = await planSurface.boundingBox().catch(() => null);
      if (pBox && pBox.width > 120 && pBox.height > 120) {
        await glideClick(page, pBox.x + pBox.width * 0.34, pBox.y + pBox.height * 0.44);
        await pause(page, 450);
        await glideClick(page, pBox.x + pBox.width * 0.66, pBox.y + pBox.height * 0.44);
        await pause(page, 650);
        await safeClick(page.locator(".measure-inspector").getByRole("button", { name: /Lock scale/i }), 2500);
        await pause(page, 900);
      } else {
        await pause(page, 1000);
      }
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
      await installVisibleCursor(context);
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
