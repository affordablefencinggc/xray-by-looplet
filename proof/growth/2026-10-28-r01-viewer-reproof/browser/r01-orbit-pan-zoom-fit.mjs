// R-01 Orbit, pan, zoom and fit: "Model remains reachable at different scales and aspect ratios."
// Four loaded viewer contexts: synthetic plan trace, Design workspace demonstration, authored design in Visualise, and bundled Ruffles reconstruction.
// Green runs cover desktop 1280x800 and tablet 834x1112, with real pointer and keyboard events.
// What is measured is what the canvas shows (the box around the model's pixels), never a camera value set by the test.
//   node r01-orbit-pan-zoom-fit.mjs <base url> [--expect-red] [--tag=name] [--viewport=name]
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, finish, makeEvidence, modelPixels, openDesignInVisualise, openDesignWorkspace, openPlanTrace, openRuffles, repoRootOf, scrollCanvasIntoView, shotWriter, tabToCanvas, viewports, dragOn, wheelOn, canvasCentre } from "./walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const runTag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const onlyViewport = (process.argv.find((a) => a.startsWith("--viewport=")) ?? "").slice(11);
const selectedViewports = viewports.filter((vp) => !onlyViewport || vp.name === onlyViewport);
const resultPath = join(import.meta.dirname, red ? `r01-orbit-pan-zoom-fit-red${runTag ? "-" + runTag : ""}.json` : "r01-orbit-pan-zoom-fit.json");
const evidence = makeEvidence({ schema: "xray.r01.orbit-pan-zoom-fit/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures: { "Synthetic-Printed-Scale-Plan.pdf": "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf" },
  sourcePaths: ["src/studio/SourceModelViewer.tsx", "src/studio/SourceBuildingViewer.tsx", "src/studio/architect/Architect3D.tsx", "src/studio/orbitKeyboard.ts", "src/studio/orbitKeyboard.test.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: runTag ? `runs-red-${runTag}` : "runs-red" });

const MODELS = [
  { id: "plan-trace", label: "traced synthetic plan (Visualise)", open: (page) => openPlanTrace(page, repoRoot), tolerance: 180, wheelCtrl: true },
  { id: "design-workspace", label: "demonstration design (Design workspace)", open: (page) => openDesignWorkspace(page), tolerance: 120, wheelCtrl: false },
  { id: "authored-in-visualise", label: "authored design (Visualise)", open: (page) => openDesignInVisualise(page), tolerance: 120, wheelCtrl: false, telemetry: true },
  { id: "ruffles-reconstruction", label: "bundled Ruffles sample reconstruction (Visualise)", open: (page) => openRuffles(page, repoRoot), tolerance: 120, wheelCtrl: false, telemetry: true },
];
const inside = (m, margin = 2) => !!m?.box && m.box.x0 >= margin && m.box.y0 >= margin && m.box.x1 <= m.w - 1 - margin && m.box.y1 <= m.h - 1 - margin;
const area = (m) => (m?.box ? m.box.bw * m.box.bh : 0);
const round = (n) => Math.round(n);
const sum = (m) => (m?.box ? `box ${m.box.x0},${m.box.y0}-${m.box.x1},${m.box.y1} centre ${round(m.box.cx)},${round(m.box.cy)} in a ${m.w}x${m.h} canvas` : `no model pixels in a ${m.w}x${m.h} canvas`);

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of selectedViewports) for (const model of MODELS) {
    const errors = [], run = { name: `${vp.name} / ${model.id}`, viewport: vp, model: model.label, steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${run.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    try {
      const sel = await model.open(page);
      await scrollCanvasIntoView(page, sel);
      const fitButton = page.getByRole("button", { name: "Fit", exact: true }).first();
      const m = (extra = {}) => modelPixels(page, sel, { tolerance: model.tolerance, ...extra });
      const tag = (s) => `${model.id}-${s}`;

      // 1. As it opens, the whole model is on the canvas.
      const m0 = await m();
      // The catalogued and designed viewers publish their camera on the canvas: the distance from the camera to its target when the model is fitted says how big the model is.
      const fitDistance = model.telemetry ? await page.locator(sel).first().evaluate((c) => { const p = c.dataset.cameraPosition.split(",").map(Number), t = c.dataset.cameraTarget.split(",").map(Number); return Math.hypot(p[0] - t[0], p[1] - t[1], p[2] - t[2]); }) : null;
      if (fitDistance !== null) run.fitDistance = round(fitDistance, 1);
      note("opens-with-the-whole-model-in-view", sum(m0) + (fitDistance !== null ? `; camera ${round(fitDistance, 1)} m from its target at Fit` : ""), inside(m0) && m0.box.bw >= m0.w * 0.2);
      await shot(page, vp.name, tag("01-opens.png"), model.label + ": as it opens");

      // 2. Orbit with a real left-button drag: the picture changes and the model is still there.
      await dragOn(page, sel, -150, 60);
      const m1 = await m();
      note("orbit-drag-turns-the-model", `hash ${m0.hash} -> ${m1.hash}; ${sum(m1)}`, m1.hash !== m0.hash && !!m1.box);

      // 3. Pan with a real right-button drag (a moderate one: the model must follow it).
      await dragOn(page, sel, 160, 0, "right");
      const m2 = await m();
      note("pan-drag-moves-the-model", `centre x ${round(m1.box.cx)} -> ${round(m2.box?.cx ?? -1)}`, !!m2.box && m2.box.cx - m1.box.cx > 40);

      // 4. Zoom with the wheel (Ctrl and wheel in the plan trace, where a plain wheel scrolls the page): in grows the model, out shrinks it.
      const zIn0 = area(await m());
      await wheelOn(page, sel, -300, { ctrl: model.wheelCtrl, times: 3 });
      const mIn = await m();
      note("wheel-zooms-in", `box area ${zIn0} -> ${area(mIn)}`, area(mIn) > zIn0 * 1.15 || (mIn.box && (mIn.box.x0 <= 1 || mIn.box.y0 <= 1 || mIn.box.x1 >= mIn.w - 2 || mIn.box.y1 >= mIn.h - 2)));
      await wheelOn(page, sel, 300, { ctrl: model.wheelCtrl, times: 6 });
      const mOut = await m();
      note("wheel-zooms-out", `box area ${area(mIn)} -> ${area(mOut)}`, area(mOut) < area(mIn) * 0.85 || !mOut.box);
      await shot(page, vp.name, tag("02-orbited-panned-zoomed.png"), model.label + ": after an orbit drag, a pan and wheel zoom");

      // 5. Fit brings it back to the opening view from an orbited, panned, zoomed state.
      await fitButton.click(); await page.waitForTimeout(1100);
      const mFit = await m();
      note("fit-restores-the-opening-view", `${sum(mFit)}; opened with centre ${round(m0.box.cx)},${round(m0.box.cy)}`,
        inside(mFit) && Math.abs(mFit.box.cx - m0.box.cx) <= 14 && Math.abs(mFit.box.cy - m0.box.cy) <= 14);

      // 6. The model can be lost: pan it far away and zoom far out. It is then not on the canvas at all, and Fit must still bring it back.
      for (let i = 0; i < 4; i++) await dragOn(page, sel, 500, 0, "right");
      const mLost = await m();
      note("a-large-pan-takes-the-model-off-the-canvas", sum(mLost), !mLost.box);
      await shot(page, vp.name, tag("03-model-panned-away.png"), model.label + ": panned far away, nothing of the model on the canvas");
      await fitButton.click(); await page.waitForTimeout(1100);
      const mBack = await m();
      note("fit-brings-a-panned-away-model-back", `${sum(mBack)}; opened with centre ${round(m0.box.cx)},${round(m0.box.cy)}`,
        inside(mBack) && Math.abs(mBack.box.cx - m0.box.cx) <= 14 && Math.abs(mBack.box.cy - m0.box.cy) <= 14);
      await wheelOn(page, sel, 900, { ctrl: model.wheelCtrl, times: 12 });
      const mFar = await m();
      await fitButton.click(); await page.waitForTimeout(1100);
      const mFar2 = await m();
      note("fit-brings-a-zoomed-far-out-model-back", `after zooming far out: ${sum(mFar)}; after Fit: ${sum(mFar2)}`, inside(mFar2) && area(mFar2) > area(mFar));
      await wheelOn(page, sel, -900, { ctrl: model.wheelCtrl, times: 12 });
      const mNear = await m();
      await fitButton.click(); await page.waitForTimeout(1100);
      const mNear2 = await m();
      note("fit-brings-a-zoomed-far-in-model-back", `after zooming far in: ${sum(mNear)}; after Fit: ${sum(mNear2)}`, inside(mNear2) && Math.abs(mNear2.box.cx - m0.box.cx) <= 14 && Math.abs(mNear2.box.cy - m0.box.cy) <= 14);
      await shot(page, vp.name, tag("04-after-fit.png"), model.label + ": after Fit");

      // 7. A different aspect ratio: the window is resized to the other viewport while the model is open, the model is moved, and Fit still frames it.
      const other = viewports.find((v) => v.name !== vp.name);
      await page.setViewportSize({ width: other.width, height: other.height }); await page.waitForTimeout(1500);
      await scrollCanvasIntoView(page, sel);
      await dragOn(page, sel, 300, 40, "right");
      await fitButton.click(); await page.waitForTimeout(1100);
      const mAspect = await m();
      note("fit-after-the-window-changed-shape", `window ${vp.width}x${vp.height} -> ${other.width}x${other.height}; ${sum(mAspect)}`, inside(mAspect) && mAspect.box.bw >= mAspect.w * 0.15);
      await scrollCanvasIntoView(page, sel);
      await shot(page, other.name, tag(`05-resized-from-${vp.name}.png`), model.label + `: after the window changed from ${vp.name} to ${other.name}, then Fit`);
      await page.setViewportSize({ width: vp.width, height: vp.height }); await page.waitForTimeout(1200);

      // 8. The same moves from the keyboard: the canvas takes focus by Tab; arrows pan, Shift and arrows orbit, plus and minus zoom, Home fits.
      const press = async (key, times = 1, wait = 30) => { for (let i = 0; i < times; i++) { await page.keyboard.press(key); await page.waitForTimeout(wait); } await page.waitForTimeout(700); };
      const tabs = await tabToCanvas(page, sel);
      note("keyboard-canvas-is-reached-by-tab", `${tabs} Tab presses from the top of the page`, tabs > 0);
      await press("Home");
      const kb0 = await m();
      await press("ArrowLeft", 6);
      const kbPan = await m();
      note("keyboard-arrow-pans-the-model", `centre x ${round(kb0.box.cx)} -> ${round(kbPan.box?.cx ?? -1)}`, !!kbPan.box && kbPan.box.cx - kb0.box.cx >= 8);
      await press("Shift+ArrowLeft", 6);
      const kbOrbit = await m();
      note("keyboard-shift-arrow-orbits-the-model", `image hash ${kbPan.hash} -> ${kbOrbit.hash}`, kbOrbit.hash !== kbPan.hash && !!kbOrbit.box);
      await press("Home");
      const kbA = area(await m());
      await press("+", 4); const kbIn = await m();
      await press("-", 8); const kbOut = await m();
      note("keyboard-plus-and-minus-zoom", `box area ${kbA} -> in ${area(kbIn)} -> out ${area(kbOut)}`, (area(kbIn) > kbA * 1.3 || (!!kbIn.box && (kbIn.box.x0 <= 1 || kbIn.box.y0 <= 1 || kbIn.box.x1 >= kbIn.w - 2 || kbIn.box.y1 >= kbIn.h - 2))) && (area(kbOut) < area(kbIn) * 0.7 || !kbOut.box));
      await press("Home");
      await press("ArrowLeft", 90, 12);
      const kbLost = await m();
      note("keyboard-panning-can-lose-the-model", sum(kbLost), !kbLost.box);
      await press("Home");
      const kbFound = await m();
      note("keyboard-home-brings-the-model-back-to-the-opening-view", `${sum(kbFound)}; opened with centre ${round(m0.box.cx)},${round(m0.box.cy)}`, inside(kbFound) && Math.abs(kbFound.box.cx - m0.box.cx) <= 14 && Math.abs(kbFound.box.cy - m0.box.cy) <= 14);
      await shot(page, vp.name, tag("06-after-keyboard-home.png"), model.label + ": after keyboard pan away and Home");

      // 9. Plan trace only: the Plan and Isometric buttons keep the model reachable too.
      if (model.id === "plan-trace") {
        await scrollCanvasIntoView(page, sel);
        await page.getByRole("button", { name: "Plan", exact: true }).click(); await page.waitForTimeout(1000);
        const mPlan = await m();
        await page.getByRole("button", { name: "Isometric", exact: true }).click(); await page.waitForTimeout(1000);
        const mIso = await m();
        note("plan-and-isometric-views-frame-the-model", `plan: ${sum(mPlan)}; isometric: ${sum(mIso)}`, inside(mPlan) && inside(mIso));
      }
      if (errors.length) throw Error(`${run.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally {
      evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${e}`)); await context.close();
    }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `R-01 red run failed as expected: ${evidence.failure}` : "R-01 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`R-01 PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
