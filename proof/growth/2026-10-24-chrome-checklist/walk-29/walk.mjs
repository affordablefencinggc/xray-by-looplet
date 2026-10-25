// Re-walk 29: independent, evidence-only check of the tracer's no-wall refusal (merged c3e5e4f2). Headless Chromium only.
// Opens each PDF in Visualise > Existing building visualisation at 1280x800 and 834x1112 and records what the page says and shows.
// Fixtures: the six plan-styles PDFs (proof/growth/2026-10-26-plan-styles/fixture) and four extra synthetic edge cases (make-edge-cases.mjs).
// Then, with style D: Interactive 3D empty state, Regenerate, reload, and where the message's "Takeoff" and "Design" lead.
// Usage: node walk.mjs <baseUrl> <outDir>
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const [baseUrl = "http://127.0.0.1:8121/", outDir = "."] = process.argv.slice(2);
const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const styles = join(repoRoot, "proof", "growth", "2026-10-26-plan-styles", "fixture");
const edges = join(import.meta.dirname, "fixture");
const files = [
  ["A", styles, "Plan-Style-A-Solid-Fill.pdf"], ["B", styles, "Plan-Style-B-Double-Line.pdf"], ["C", styles, "Plan-Style-C-Hatched-Outline.pdf"],
  ["D", styles, "Plan-Style-D-Thick-Stroke.pdf"], ["E", styles, "Plan-Style-E-Thin-Single-Line.pdf"], ["G", styles, "Plan-Style-G-Light-Grey-Fill.pdf"],
  ["X1", edges, "Edge-X1-Black-Fill-420mm.pdf"], ["X2", edges, "Edge-X2-Grey-0.3-Fill-420mm.pdf"], ["X3", edges, "Edge-X3-Scanned-Picture.pdf"], ["X4", edges, "Edge-X4-Text-Only.pdf"],
];
const viewports = [{ name: "desktop", width: 1280, height: 800 }, { name: "tablet", width: 834, height: 1112 }];
const OLD = "No calibrated plan sheet produced traceable wall geometry";
mkdirSync(outDir, { recursive: true });

async function openPlan(browser, vp, dir, file) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(90_000);
  const log = { pageErrors: [], consoleErrors: [], traces: [] };
  page.on("pageerror", (e) => log.pageErrors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") log.consoleErrors.push(m.text()); });
  page.on("response", async (r) => {
    if (!r.url().includes("/api/plan-trace")) return;
    let body = null; try { body = await r.json(); } catch {}
    log.traces.push({ status: r.status(), error: body?.error ?? body?.message ?? null, walls: body?.scene?.summary?.wallRuns ?? null });
  });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(1500);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
  await chooser.setFiles(join(dir, file));
  await page.waitForTimeout(3000);
  return { context, page, log };
}

async function goExisting(page) {
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
  const t0 = Date.now();
  await page.getByRole("tab", { name: "Existing building visualisation" }).click();
  await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe")?.getAttribute("data-live-status"); return s && s !== "running" && s !== "idle"; }, null, { timeout: 150_000 });
  const ms = Date.now() - t0;
  await page.waitForTimeout(1500);
  return ms;
}

const read = (page) => page.evaluate((OLD) => {
  const s = document.querySelector("section.live-wireframe");
  const text = (e) => (e?.innerText ?? "").replace(/\s+/g, " ").trim();
  const pressed = [...s.querySelectorAll("button[aria-pressed=true]")].map(text);
  const alerts = [...s.querySelectorAll("[role=alert]")].map((e) => { const r = e.getBoundingClientRect(); return { text: text(e), top: Math.round(r.top), bottom: Math.round(r.bottom) }; });
  const svg = s.querySelector("svg[data-path-count]");
  const sr = svg?.getBoundingClientRect();
  const strokes = svg ? [...svg.querySelectorAll("path")].length : 0;
  return {
    liveStatus: s.getAttribute("data-live-status"), canvas: !!s.querySelector("canvas"), pressed,
    statusLines: [...s.querySelectorAll(".live-wireframe-status")].map(text),
    alerts, empty: text(s.querySelector(".live-wireframe-empty")),
    unsupported: /No supported vector paths were found/.test(s.innerText),
    svg: svg ? { pathCount: +svg.getAttribute("data-path-count"), drawnPaths: strokes, width: Math.round(sr.width), height: Math.round(sr.height), top: Math.round(sr.top) } : null,
    oldWordingAnywhere: document.body.innerText.includes(OLD),
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    viewportH: innerHeight,
  };
}, OLD);

const report = { baseUrl, startedAt: new Date().toISOString(), runs: [], journeys: [] };
const browser = await chromium.launch({ headless: true });
try {
  for (const vp of viewports) {
    for (const [id, dir, file] of files) {
      const { context, page, log } = await openPlan(browser, vp, dir, file);
      const ms = await goExisting(page);
      const state = await read(page);
      const shot = `nw-${id}-${vp.name}.png`;
      await page.screenshot({ path: join(outDir, shot) });
      let threeD = null;
      if (!state.canvas) {
        await page.getByRole("button", { name: "Interactive 3D", exact: true }).click();
        await page.waitForTimeout(800);
        threeD = await read(page);
        await page.screenshot({ path: join(outDir, `nw-${id}-3d-${vp.name}.png`) });
        await page.getByRole("button", { name: "2D source lines", exact: true }).click();
        await page.waitForTimeout(500);
      }
      report.runs.push({ id, file, viewport: vp.name, msToResult: ms, state, threeD: threeD && { pressed: threeD.pressed, empty: threeD.empty, alerts: threeD.alerts.map((a) => a.text), statusLines: threeD.statusLines }, log, shot });
      console.log(vp.name, id, state.liveStatus, "canvas", state.canvas, "alerts", state.alerts.length, "svg", state.svg?.pathCount ?? "none", "old", state.oldWordingAnywhere, ms + "ms");
      await context.close();
    }

    // Journey with style D: Regenerate, reload, then follow the message to Takeoff and Design.
    const { context, page, log } = await openPlan(browser, vp, styles, "Plan-Style-D-Thick-Stroke.pdf");
    const j = { viewport: vp.name, log };
    await goExisting(page);
    j.first = await read(page);
    await page.getByRole("button", { name: "Regenerate from current PDF", exact: true }).click();
    await page.waitForFunction(() => document.querySelector("section.live-wireframe")?.getAttribute("data-live-status") === "running", null, { timeout: 20_000 }).catch(() => (j.regenerateNeverRan = true));
    await page.waitForFunction(() => document.querySelector("section.live-wireframe")?.getAttribute("data-live-status") === "error", null, { timeout: 150_000 });
    await page.waitForTimeout(1000);
    j.afterRegenerate = await read(page);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    j.afterReloadDrawingName = await page.evaluate(() => document.body.innerText.includes("Plan-Style-D-Thick-Stroke.pdf"));
    try { await goExisting(page); j.afterReload = await read(page); } catch (e) { j.afterReloadError = e.message.slice(0, 300); }
    await page.screenshot({ path: join(outDir, `nw-D-after-reload-${vp.name}.png`) });
    const nav = await page.evaluate(() => [...document.querySelectorAll("button")].filter((b) => b.offsetParent).map((b) => b.textContent.replace(/\s+/g, " ").trim()));
    j.navHasTakeoff = nav.includes("Takeoff"); j.navHasDesign = nav.includes("Design");
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await page.waitForTimeout(2000);
    j.takeoff = await page.evaluate(() => { const t = document.body.innerText; return { uncalibrated: /UNCALIBRATED/i.test(t), setScaleFirst: /Set the scale to start measuring/i.test(t), noScaleEvidence: /No scale evidence yet/.test(t), wallTool: [...document.querySelectorAll("button")].some((b) => /^\s*wall\b/i.test(b.textContent)) }; });
    await page.screenshot({ path: join(outDir, `nw-D-takeoff-${vp.name}.png`) });
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(2000);
    j.design = await page.evaluate(() => { const t = document.body.innerText; const on = [...document.querySelectorAll("button[aria-pressed=true]")].map((b) => b.textContent.trim()); return { pressed: on, calibrateFirst: /Calibrate this source before drawing/.test(t), sketchingPaused: /Sketching paused/.test(t), wallToolVisible: [...document.querySelectorAll("button")].some((b) => b.offsetParent && /^\s*wall\s*$/i.test(b.textContent)) }; });
    await page.screenshot({ path: join(outDir, `nw-D-design-${vp.name}.png`) });
    report.journeys.push(j);
    console.log(vp.name, "journey", JSON.stringify({ alertsAfterRegen: j.afterRegenerate.alerts.length, reload: j.afterReload?.liveStatus ?? j.afterReloadError, takeoff: j.takeoff, design: j.design }));
    await context.close();
  }
} finally {
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(outDir, "walk-29.json"), JSON.stringify(report, null, 2) + "\n");
  await browser.close();
}
