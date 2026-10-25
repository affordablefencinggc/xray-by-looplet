// R-01 follow-ups from the independent walk (the checker's Re-walk 30): after a real click on Fit the model is on screen (share of the model visible without
// scrolling: 83, 42 and 33 percent on desktop and 8 percent in the Design workspace on a tablet before); every 3D canvas has the same role; the focused canvas shows its
// keys on screen; and a long wheel zoom out cannot lose the Design model. Desktop 1280x800 and tablet 834x1112, four loaded models, real pointer and keyboard.
//   node r01-followup.mjs <base url> [--expect-red]
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, dragOn, finish, makeEvidence, modelPixels, openDesignInVisualise, openDesignWorkspace, openPlanTrace, openRuffles, repoRootOf, scrollCanvasIntoView, shotWriter, tabToCanvas, viewports, wheelOn } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
// --measure records every check without stopping at the first failure: the "before" numbers on the build without the change.
const measureOnly = process.argv.includes("--measure");
const resultPath = join(import.meta.dirname, measureOnly ? "r01-followup-before.json" : red ? "r01-followup-red.json" : "r01-followup.json");
const evidence = makeEvidence({ schema: "xray.r01.followup/v1", baseUrl, mode: measureOnly ? "measure-before" : red ? "red" : "green", repoRoot, fixtures: { "Synthetic-Printed-Scale-Plan.pdf": "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf" },
  sourcePaths: ["src/studio/SourceModelViewer.tsx", "src/studio/SourceBuildingViewer.tsx", "src/studio/architect/Architect3D.tsx", "src/studio/architect/ArchitectWorkspace.tsx", "src/studio/orbitKeyboard.ts"] });
const shot = shotWriter({ packageDir, evidence, red: red || measureOnly, redDir: measureOnly ? "runs-before" : "runs-red" });
const FIT_NAME = { "plan-trace": { name: "Fit", exact: true }, "design-workspace": { name: "Fit", exact: true }, "authored-in-visualise": { name: "Fit", exact: true }, "ruffles-reconstruction": { name: "Fit", exact: true } };
const MODELS = [
  { id: "plan-trace", label: "traced synthetic plan (Visualise)", open: (page) => openPlanTrace(page, repoRoot), tolerance: 180, wheelCtrl: true, role: "application" },
  { id: "design-workspace", label: "demonstration design (Design workspace)", open: (page) => openDesignWorkspace(page), tolerance: 120, wheelCtrl: false, role: "application" },
  { id: "authored-in-visualise", label: "authored design (Visualise)", open: (page) => openDesignInVisualise(page), tolerance: 120, wheelCtrl: false, role: "application" },
  { id: "ruffles-reconstruction", label: "bundled Ruffles reconstruction (Visualise)", open: (page) => openRuffles(page, repoRoot), tolerance: 120, wheelCtrl: false, role: "application" },
];
/** Share of the model's pixel box that is inside the window above the fixed bottom bar, without scrolling anything. */
const visibleShare = (page, sel, tolerance) => page.evaluate(async ({ sel, tolerance }) => {
  const c = document.querySelector(sel); if (!c) return null;
  const w = c.width, h = c.height, o = document.createElement("canvas"); o.width = w; o.height = h; const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0);
  const d = x.getImageData(0, 0, w, h).data, px = (i, j) => { const k = (j * w + i) * 4; return [d[k], d[k + 1], d[k + 2]]; };
  const cs = [px(2, 2), px(w - 3, 2), px(2, h - 3), px(w - 3, h - 3)], bg = [0, 1, 2].map((ch) => Math.round(cs.reduce((a, p) => a + p[ch], 0) / 4));
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (j * w + i) * 4; if (Math.abs(d[k] - bg[0]) + Math.abs(d[k + 1] - bg[1]) + Math.abs(d[k + 2] - bg[2]) > tolerance) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; } }
  if (x1 < 0) return { share: 0, found: false };
  const r = c.getBoundingClientRect(), sx = r.width / w, sy = r.height / h;
  const box = { l: r.left + x0 * sx, r: r.left + (x1 + 1) * sx, t: r.top + y0 * sy, b: r.top + (y1 + 1) * sy };
  const win = { l: 0, r: innerWidth, t: 0, b: innerHeight - 45 };
  const iw = Math.max(0, Math.min(box.r, win.r) - Math.max(box.l, win.l)), ih = Math.max(0, Math.min(box.b, win.b) - Math.max(box.t, win.t));
  return { share: Math.round((iw * ih) / ((box.r - box.l) * (box.b - box.t)) * 100), found: true, scrollY: Math.round(scrollY) };
}, { sel, tolerance });

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) for (const model of MODELS) {
    const errors = [], run = { name: `${vp.name} / ${model.id}`, viewport: vp, model: model.label, steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass && !measureOnly) throw Error(`${run.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    try {
      const sel = await model.open(page);
      await scrollCanvasIntoView(page, sel);
      const fitButton = page.getByRole("button", FIT_NAME[model.id]).first();
      const tag = (s) => `${model.id}-${s}`;

      // 1. Every canvas has the same role.
      const role = await page.locator(sel).first().getAttribute("role");
      note("the-canvas-role-is-application", `role ${role}`, role === model.role);

      // 2. Fit leaves the model on screen. Lose it first (a large pan), scroll to the top of the page, then press the real Fit button.
      for (let i = 0; i < 2; i++) await dragOn(page, sel, 400, 40, "right");
      await page.evaluate(() => { window.scrollTo(0, 0); for (const el of document.querySelectorAll("*")) if (el.scrollTop > 0) el.scrollTop = 0; }); await page.waitForTimeout(500);
      await fitButton.click(); await page.waitForTimeout(1200);
      const after = await visibleShare(page, sel, model.tolerance);
      run.fitShareVisible = after?.share ?? 0; run.scrollYAfterFit = after?.scrollY ?? null;
      note("after-fit-the-model-is-on-screen-without-scrolling", `${after?.share}% of the model's box is inside the window (page scrolled ${after?.scrollY}px)`, !!after?.found && after.share >= 95);
      await shot(page, vp.name, tag("01-after-fit.png"), model.label + ": right after a click on Fit, from a page scrolled to the top");

      // 3. The focused canvas shows its keys on screen; the hint goes when focus goes and never takes the pointer.
      const tabs = await tabToCanvas(page, sel);
      note("the-canvas-is-reached-by-tab", `${tabs} Tab presses`, tabs > 0);
      const hint = page.locator(`${sel.split(",")[0]} >> xpath=.. >> [data-testid=canvas-key-hint]`).first();
      const hintState = await page.evaluate((s) => { const c = document.querySelector(s); const h = c.parentElement.querySelector("[data-testid=canvas-key-hint]"); if (!h) return null; const r = h.getBoundingClientRect(); const cr = c.getBoundingClientRect(); return { hidden: h.hidden, text: h.textContent, w: Math.round(r.width), inside: r.left >= cr.left - 1 && r.right <= cr.right + 1 && r.bottom <= cr.bottom + 1 && r.top >= cr.top - 1, pe: getComputedStyle(h).pointerEvents }; }, sel);
      note("a-key-hint-is-on-screen-while-the-canvas-has-focus", JSON.stringify(hintState), !!hintState && !hintState.hidden && /Arrows pan/.test(hintState.text) && /Home fits/.test(hintState.text) && hintState.inside && hintState.pe === "none");
      await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: "center" }), sel); await page.waitForTimeout(400);
      const covered = await page.evaluate((s) => {
        const c = document.querySelector(s), hint = c.parentElement.querySelector("[data-testid=canvas-key-hint]"), h = hint.getBoundingClientRect(), out = [];
        for (const el of c.parentElement.querySelectorAll("*")) {
          if (el === c || el === hint || hint.contains(el) || el.contains(hint) || el.tagName === "CANVAS") continue;
          const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).map((n) => n.textContent.trim()).join(" ");
          if (!own && el.tagName !== "BUTTON") continue;
          const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
          const w = Math.min(r.right, h.right) - Math.max(r.left, h.left), t = Math.min(r.bottom, h.bottom) - Math.max(r.top, h.top);
          if (w > 2 && t > 2) out.push((own || el.getAttribute("aria-label") || el.tagName).slice(0, 40));
        }
        return out;
      }, sel);
      note("the-hint-covers-no-label-or-button", covered.length ? "covers: " + covered.join(" | ") : "covers nothing", covered.length === 0);
      await shot(page, vp.name, tag("02-key-hint-on-the-focused-canvas.png"), model.label + ": the canvas has focus and shows its keys");
      await page.keyboard.press("Tab"); await page.waitForTimeout(300);
      const hidden = await page.evaluate((s) => document.querySelector(s).parentElement.querySelector("[data-testid=canvas-key-hint]")?.hidden ?? null, sel);
      note("the-hint-goes-when-focus-moves-on", `hidden ${hidden}`, hidden === true);

      // 4. A long wheel zoom out cannot lose the Design model (the other viewers already had a limit); zooming far in leaves something on the canvas.
      if (model.id === "design-workspace") {
        await scrollCanvasIntoView(page, sel);
        const before = await modelPixels(page, sel, { tolerance: model.tolerance });
        await wheelOn(page, sel, 900, { times: 40 });
        const far = await modelPixels(page, sel, { tolerance: model.tolerance });
        note("a-long-wheel-zoom-out-leaves-the-model-on-the-canvas", `box area ${before.box.bw * before.box.bh} -> ${far.box ? far.box.bw * far.box.bh : 0} after 40 notches out`, !!far.box && far.box.bw * far.box.bh >= 150);
        await shot(page, vp.name, tag("03-after-a-long-zoom-out.png"), model.label + ": after 40 wheel notches out");
        await wheelOn(page, sel, -900, { times: 60 });
        const in60 = await modelPixels(page, sel, { tolerance: model.tolerance });
        await wheelOn(page, sel, -900, { times: 15 });
        const in75 = await modelPixels(page, sel, { tolerance: model.tolerance });
        note("zooming-in-stops-at-a-near-limit", `image hash after 60 notches in ${in60.hash}, after 15 more ${in75.hash}`, in60.hash === in75.hash);
        await shot(page, vp.name, tag("04-after-a-long-zoom-in.png"), model.label + ": after 75 wheel notches in, stopped at the near limit");
      }
      if (errors.length) throw Error(`${run.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally { evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${e}`)); await context.close(); }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `R-01 follow-up red run failed as expected: ${evidence.failure}` : "red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`R-01 follow-up PASS: ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
