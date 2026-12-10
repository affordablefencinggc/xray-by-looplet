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

async function waitNoSuspenseFallback(page, timeout = 15000) {
  try {
    await page.waitForFunction(
      () => {
        const nodes = Array.from(document.querySelectorAll(".lazy-pane-fallback, [data-lazy-fallback], p, div, span"));
        return !nodes.some((el) => {
          const rect = el.getBoundingClientRect();
          if (rect.width < 10 || rect.height < 10) return false;
          const text = (el.textContent || "").trim();
          return (
            text.length > 0 &&
            text.length < 90 &&
            /^Loading (architectural workspace|render studio|Engineering 3D|3D building viewer|industry worksheets|price book|quantities)/i.test(
              text,
            )
          );
        });
      },
      undefined,
      { timeout },
    );
  } catch {
    // Keep going after timeout so a slow optional chunk never aborts the entire batch.
  }
}

async function highlightElement(page, locator, label, holdMs = 800) {
  try {
    const target = locator.first();
    await target.waitFor({ state: "visible", timeout: 3500 });
    await target.scrollIntoViewIfNeeded();
    const box = await target.boundingBox();
    if (box && box.width > 0 && box.height > 0) {
      await page
        .evaluate(
          ({ x, y, w, h, lbl }) => window.__xrayShowButtonHighlight?.(x, y, w, h, lbl),
          { x: box.x, y: box.y, w: box.width, h: box.height, lbl: label },
        )
        .catch(() => {});
      await glideTo(page, box.x + box.width / 2, box.y + box.height / 2, 14);
      await page.waitForTimeout(holdMs);
      await page.evaluate(() => window.__xrayHideButtonHighlight?.()).catch(() => {});
      return true;
    }
  } catch {
    // Optional emphasis highlight.
  }
  return false;
}

async function waitAppReady(page) {
  await page.goto(`${BASE_URL}/`, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.locator('[data-hydration-status="ready"], .studio-header').first().waitFor({ state: "visible", timeout: 30000 });
  await waitNoSuspenseFallback(page, 10000);
  await pause(page, 700);
}

async function openSamplePracticePlan(page) {
  await clickWorkflowTab(page, "Drawings");
  await pause(page, 350);
  const sampleFile = resolve("public/examples/sketch-practice-room.svg");
  let loaded = false;
  try {
    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles(sampleFile);
    await page.locator(".source-metadata, .document-preview, .measure-document-preview").first().waitFor({ state: "visible", timeout: 10000 });
    await pause(page, 700);
    loaded = true;
  } catch {
    loaded = false;
  }
  await pause(page, loaded ? 500 : 350);
  return loaded;
}

async function calibratePracticePlan(page, { showPause = true } = {}) {
  const distInput = page
    .locator('.measure-inspector input[placeholder*="5.4"], .measure-inspector input[type="text"], .measure-inspector input[inputmode="decimal"]')
    .first();
  if (await distInput.isVisible({ timeout: 4000 }).catch(() => false)) {
    await safeClick(distInput);
    await distInput.fill("6");
    await pause(page, 350);
  }
  await safeClick(page.locator(".measure-inspector").getByRole("button", { name: /Pick two points|Pick|Calibrate/i }), 4000);
  await pause(page, 350);

  const planSurface = page
    .locator(".measure-document-preview svg.plan-overlay, .measure-document-preview svg, .measure-main-column .measure-document-preview")
    .first();
  await planSurface.waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
  const pBox = await planSurface.boundingBox().catch(() => null);
  if (pBox && pBox.width > 120 && pBox.height > 120) {
    await glideClick(page, pBox.x + pBox.width * 0.30, pBox.y + pBox.height * 0.44, "Point A");
    await pause(page, 350);
    await glideClick(page, pBox.x + pBox.width * 0.70, pBox.y + pBox.height * 0.44, "Point B");
    await pause(page, 450);
    const lockBtn = page.locator(".measure-inspector").getByRole("button", { name: /Lock scale/i }).first();
    if (await lockBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await safeClick(lockBtn, 3500);
      await pause(page, showPause ? 800 : 450);
      return true;
    }
  }
  return false;
}

async function loadArchitectDemo(page) {
  if (!(await clickWorkflowTab(page, "Design"))) {
    await safeClick(page.locator(".workflow-trade-toggle").first(), 1200);
    await pause(page, 300);
    await clickWorkflowTab(page, "Design");
  }
  await pause(page, 400);
  const archTab = page.locator('button[data-sketch-tab="architect"], nav[aria-label="Sketch workspaces"] button:first-child').first();
  if (await archTab.isVisible({ timeout: 2500 }).catch(() => false)) {
    const pressed = await archTab.getAttribute("aria-pressed").catch(() => null);
    if (pressed !== "true") {
      await safeClick(archTab, 3500);
    }
  }
  await waitNoSuspenseFallback(page, 15000);
  await page.locator('button[data-tool="wall"], .arch-toolbar').first().waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
  await pause(page, 450);
  const loadedDemo = await safeClick(page.getByRole("button", { name: "Load demonstration" }), 5000);
  if (loadedDemo) {
    await page.locator('canvas[aria-label="Live architectural 3D model"], .arch-stage canvas').first().waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
    await pause(page, 1200);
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
      await openSamplePracticePlan(page);
      await pause(page, 700);
      await clickWorkflowTab(page, "Takeoff");
      await pause(page, 500);
      await clickToolTab(page, "Measure");
      await waitNoSuspenseFallback(page, 10000);
      await pause(page, 600);
      await calibratePracticePlan(page, { showPause: true });
      await highlightElement(page, page.locator('fieldset[data-tour-id="measure-tools"] button:has-text("Run")'), "Ready to measure", 900);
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
      await pause(page, 450);
      await clickToolTab(page, "Measure");
      await waitNoSuspenseFallback(page, 10000);
      await pause(page, 500);
      await calibratePracticePlan(page, { showPause: false });
      // Trace a real fence run and place a gate opening on the calibrated plan
      const runBtn = page.locator('fieldset[data-tour-id="measure-tools"] button').filter({ hasText: /^Run\b/i }).first();
      if (await runBtn.isEnabled({ timeout: 3000 }).catch(() => false)) {
        await safeClick(runBtn, 3000);
        const planSurface = page.locator(".measure-document-preview svg.plan-overlay, .measure-document-preview svg").first();
        const pBox = await planSurface.boundingBox().catch(() => null);
        if (pBox && pBox.width > 120 && pBox.height > 120) {
          await glideClick(page, pBox.x + pBox.width * 0.25, pBox.y + pBox.height * 0.28, "Start run");
          await pause(page, 250);
          await glideClick(page, pBox.x + pBox.width * 0.75, pBox.y + pBox.height * 0.28, "Corner");
          await pause(page, 250);
          await glideClick(page, pBox.x + pBox.width * 0.75, pBox.y + pBox.height * 0.68, "End run");
          await pause(page, 250);
          await safeClick(page.getByRole("button", { name: /Finish trace/i }), 2500);
          await pause(page, 450);
          const gateBtn = page.locator('fieldset[data-tour-id="measure-tools"] button').filter({ hasText: /^Gate\b/i }).first();
          if (await gateBtn.isEnabled({ timeout: 2000 }).catch(() => false)) {
            await safeClick(gateBtn, 2500);
            await glideClick(page, pBox.x + pBox.width * 0.50, pBox.y + pBox.height * 0.28, "Place gate");
            await pause(page, 450);
          }
        }
      }
      await clickToolTab(page, "Quantities & components");
      await waitNoSuspenseFallback(page, 10000);
      await page.locator('section[aria-label="Project material takeoff"], h1:has-text("Every material")').first().waitFor({ state: "visible", timeout: 8000 }).catch(() => {});
      await pause(page, 1100);
      await clickWorkflowTab(page, "Estimate");
      await waitNoSuspenseFallback(page, 15000);
      await page.locator("form[data-typed-rate], [data-tour-id='price-book-panel']").first().waitFor({ state: "visible", timeout: 12000 }).catch(() => {});
      await pause(page, 1100);
    },
  },
  {
    id: "architect-3d-draw",
    title: "Architectural 2D Sketch to Live 3D",
    async run(page) {
      await waitAppReady(page);
      await selectTradeIfPresent(page, "architect");
      await loadArchitectDemo(page);
      // Showcase the Wall tool + live synchronised 2D plan and 3D model
      await highlightElement(page, page.locator('button[data-tool="wall"]'), "Click: Wall tool", 700);
      const canvas3d = page.locator('canvas[aria-label="Live architectural 3D model"]').first();
      if (await canvas3d.isVisible({ timeout: 3000 }).catch(() => false)) {
        await canvas3d.scrollIntoViewIfNeeded().catch(() => {});
        await pause(page, 600);
        const cBox = await canvas3d.boundingBox().catch(() => null);
        if (cBox && cBox.width > 120 && cBox.height > 100) {
          const cx = cBox.x + cBox.width * 0.5;
          const cy = cBox.y + cBox.height * 0.5;
          await glideTo(page, cx - 50, cy, 10);
          await page.mouse.down();
          await glideTo(page, cx + 80, cy - 25, 16);
          await page.mouse.up();
          await pause(page, 700);
        }
      }
      await safeClick(page.locator('nav[aria-label="Architectural views"] button').filter({ hasText: /Drawing sheets/i }), 4000);
      await waitNoSuspenseFallback(page, 10000);
      await pause(page, 1100);
      await safeClick(page.locator('nav[aria-label="Architectural views"] button').filter({ hasText: /Materials & cost/i }), 4000);
      await waitNoSuspenseFallback(page, 10000);
      await pause(page, 1000);
      await safeClick(page.locator('nav[aria-label="Architectural views"] button').filter({ hasText: /Drawing studio/i }), 4000);
      await pause(page, 900);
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
      await waitNoSuspenseFallback(page, 10000);
      await pause(page, 450);
      await clickToolTab(page, "Review issues");
      await pause(page, 1000);
      // Open Visualise -> Engineering 3D -> Open Demo folder to showcase live 3D cutaways & steel framing
      await clickWorkflowTab(page, "Visualise");
      await waitNoSuspenseFallback(page, 15000);
      await pause(page, 500);
      await safeClick(page.locator('button[data-engineering-studio-tab="true"]'), 4000);
      await pause(page, 400);
      const openDemoBtn = page.locator('button[data-testid="open-demo-folder-btn"]').first();
      if (await openDemoBtn.isVisible({ timeout: 2500 }).catch(() => false)) {
        await safeClick(openDemoBtn, 4000);
      } else {
        await safeClick(page.locator('button[data-demo-folder-tab="true"]').first(), 4000);
      }
      await waitNoSuspenseFallback(page, 20000);
      await page.locator('aside[aria-label="Engineering 3D navigation"], [role="tablist"][aria-label="3D Engineering disciplines"]').first().waitFor({ state: "visible", timeout: 20000 });
      await page.locator("canvas").first().waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
      await pause(page, 1300);
      // Switch to High-Rise 3D Cutaway if not already active, then orbit the live 3D cutaway
      const highRiseTab = page.locator('[role="tablist"][aria-label="3D Engineering disciplines"] button').filter({ hasText: /High-Rise 3D/i }).first();
      if (await highRiseTab.isVisible({ timeout: 3000 }).catch(() => false)) {
        const selected = await highRiseTab.getAttribute("aria-selected").catch(() => null);
        if (selected !== "true") {
          await safeClick(highRiseTab, 3500);
          await waitNoSuspenseFallback(page, 10000);
          await pause(page, 1000);
        }
      }
      const engCanvas = page.locator(".building-stage canvas, main canvas, canvas").first();
      const eBox = await engCanvas.boundingBox().catch(() => null);
      if (eBox && eBox.width > 160 && eBox.height > 120) {
        await glideTo(page, eBox.x + eBox.width * 0.45, eBox.y + eBox.height * 0.5, 10);
        await page.mouse.down();
        await glideTo(page, eBox.x + eBox.width * 0.62, eBox.y + eBox.height * 0.45, 16);
        await page.mouse.up();
        await pause(page, 900);
      }
      // Switch to Structural 3D & P-Delta steel framing / stiffness view
      const structTab = page.locator('[role="tablist"][aria-label="3D Engineering disciplines"] button').filter({ hasText: /Structural 3D/i }).first();
      if (await structTab.isVisible({ timeout: 4000 }).catch(() => false)) {
        await safeClick(structTab, 4000);
        await waitNoSuspenseFallback(page, 10000);
        await pause(page, 1600);
      }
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
      await waitNoSuspenseFallback(page, 15000);
      await pause(page, 500);
      await clickToolTab(page, "Renders");
      await waitNoSuspenseFallback(page, 20000);
      const genBtn = page.locator('button[data-testid="generate-ai-render-btn"]').first();
      await genBtn.waitFor({ state: "visible", timeout: 20000 });
      await pause(page, 1100);
      // Highlight Record camera & Appearance direction, then show Generate AI render cleanly loaded
      await highlightElement(page, page.getByRole("button", { name: /Record camera/i }), "Record 3D camera", 850);
      await genBtn.scrollIntoViewIfNeeded().catch(() => {});
      await pause(page, 600);
      await highlightElement(page, genBtn, "Generate AI render", 1200);
      await pause(page, 900);
    },
  },
  {
    id: "takeoff-bom-quote",
    title: "Price Books, Worksheets & Quote PDF",
    async run(page) {
      await waitAppReady(page);
      await selectTradeIfPresent(page, "quantity-surveying");
      await clickWorkflowTab(page, "Estimate");
      await waitNoSuspenseFallback(page, 18000);
      const typedForm = page.locator("form[data-typed-rate]").first();
      await typedForm.waitFor({ state: "visible", timeout: 15000 });
      await pause(page, 700);
      // Enter a real priced line so the worksheet shows live AUD subtotal, 10% GST, grand total & Quote PDF
      const whatInput = typedForm.getByLabel("What is it");
      await safeClick(whatInput, 3000);
      await whatInput.fill("Colorbond 1800mm boundary fence");
      await pause(page, 250);
      const qtyInput = typedForm.getByLabel("Quantity");
      await safeClick(qtyInput, 3000);
      await qtyInput.fill("24");
      await pause(page, 200);
      const unitInput = typedForm.getByLabel("Unit", { exact: true });
      await unitInput.fill("m");
      const rateInput = typedForm.getByLabel(/Your rate for one unit/i);
      await safeClick(rateInput, 3000);
      await rateInput.fill("115");
      await pause(page, 200);
      const taxSelect = typedForm.getByLabel(/Is tax in that rate/i);
      await taxSelect.selectOption("exclusive").catch(() => {});
      const taxPct = typedForm.getByLabel(/Tax percent/i);
      if (await taxPct.isVisible({ timeout: 1500 }).catch(() => false)) {
        await taxPct.fill("10");
      }
      await pause(page, 300);
      await safeClick(typedForm.getByRole("button", { name: /Add priced line/i }), 3500);
      await pause(page, 1000);
      // Open Priced worksheet tab + show Download draft quote PDF
      await safeClick(page.getByRole("button", { name: /Priced worksheet/i }), 3500);
      await pause(page, 900);
      const quoteBtn = page.getByRole("button", { name: /Download draft quote PDF/i }).first();
      if (await quoteBtn.isVisible({ timeout: 2500 }).catch(() => false)) {
        await highlightElement(page, quoteBtn, "Quote PDF export", 950);
      } else {
        const quoteDetails = page.locator('details[aria-label="Draft quote"] > summary').first();
        if (await quoteDetails.isVisible({ timeout: 2000 }).catch(() => false)) {
          await safeClick(quoteDetails, 2500);
          await pause(page, 900);
        }
      }
      await pause(page, 700);
    },
  },
  {
    id: "checks-evidence-export",
    title: "Evidence Register & Handover Exports",
    async run(page) {
      await waitAppReady(page);
      await selectTradeIfPresent(page, "all");
      await openSamplePracticePlan(page);
      await clickWorkflowTab(page, "Checks");
      await waitNoSuspenseFallback(page, 10000);
      await pause(page, 450);
      await clickToolTab(page, "Review issues");
      await pause(page, 1100);
      await clickToolTab(page, "Evidence & exports");
      await waitNoSuspenseFallback(page, 10000);
      await page.getByRole("button", { name: /Export current manifest/i }).first().waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
      await pause(page, 700);
      await highlightElement(page, page.getByRole("button", { name: /Export current manifest/i }), "Evidence manifest", 950);
      await pause(page, 800);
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
        viewport: { width: 1440, height: 810 },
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
