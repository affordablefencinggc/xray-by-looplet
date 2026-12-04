// R-14 Image/video export and accessibility: "Output is legible and controls support keyboard operation."
// The 3D canvases and their on-canvas controls, walked with a model loaded and real key presses only, at desktop 1280x800 and tablet 834x1112:
//   - the canvas takes focus by Tab, shows a focus indicator, and has a name and a keyboard description;
//   - arrow keys pan, Shift and arrows orbit, plus and minus zoom, Home fits (and brings a model lost by keyboard panning back);
//   - the on-canvas buttons work from the keyboard (view, display, navigation mode), and the PNG button, pressed by key, downloads a real PNG that is
//     then decoded and compared with what the live canvas showed.
//   node r14-3d-keyboard-export.mjs <base url> [--expect-red]
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, finish, makeEvidence, modelPixels, openDesignInVisualise, openDesignWorkspace, openPlanTrace, repoRootOf, scrollCanvasIntoView, shotWriter, tabToCanvas, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const viewportFilter = process.argv.find((a) => a.startsWith("--viewport="))?.slice(11);
const selectedViewports = viewports.filter((v) => !viewportFilter || v.name === viewportFilter);
const resultPath = join(import.meta.dirname, red ? "r14-keyboard-walk-red-" + (viewportFilter ?? "both") + ".json" : "r14-keyboard-walk-green" + (viewportFilter ? "-" + viewportFilter : "") + ".json");
const evidence = makeEvidence({ schema: "xray.r14.3d-keyboard-export/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures: { "Synthetic-Printed-Scale-Plan.pdf": "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf" },
  sourcePaths: ["src/studio/SourceModelViewer.tsx", "src/studio/SourceBuildingViewer.tsx", "src/studio/architect/Architect3D.tsx", "src/studio/orbitKeyboard.ts"] });
// Copied unchanged from proof/growth/2026-10-29-review3d-R-14/browser/r14-current-reproof.mjs (codex-b, 2026-10-28) except for the output file names, so it writes into this package.
const shot = shotWriter({ packageDir, evidence, red, redDir: "runs-keyboard-walk-red" });

const MODELS = [
  { id: "plan-trace", label: "traced synthetic plan (Visualise)", open: (page) => openPlanTrace(page, repoRoot), tolerance: 180,
    viewButton: { name: "Plan", exact: true }, exportButton: { name: "PNG", exact: true }, exportName: /^Synthetic-Printed-Scale-Plan-pdf-source-model\.png$|source-model\.png$/ },
  { id: "design-workspace", label: "demonstration design (Design workspace)", open: (page) => openDesignWorkspace(page), tolerance: 120,
    modeButton: { name: "Fly", exact: true }, exportForwards: true, exportButton: { name: "Download design PNG" }, exportName: /^Courtyard-studio-demonstration-3d-view.png$/ },
  { id: "authored-in-visualise", label: "authored design (Visualise)", open: (page) => openDesignInVisualise(page), tolerance: 120,
    viewButton: { name: "Plan", exact: true }, exportForwards: true, exportButton: { name: "Download model PNG" }, exportName: /-reconstruction\.png$/ },
];
const inside = (m, margin = 2) => !!m?.box && m.box.x0 >= margin && m.box.y0 >= margin && m.box.x1 <= m.w - 1 - margin && m.box.y1 <= m.h - 1 - margin;
const area = (m) => (m?.box ? m.box.bw * m.box.bh : 0);
const round = (n) => Math.round(n);
const sum = (m) => (m?.box ? `box ${m.box.x0},${m.box.y0}-${m.box.x1},${m.box.y1} centre ${round(m.box.cx)},${round(m.box.cy)} in a ${m.w}x${m.h} canvas` : `no model pixels in a ${m.w}x${m.h} canvas`);
const press = async (page, key, times = 1, wait = 30) => { for (let i = 0; i < times; i++) { await page.keyboard.press(key); await page.waitForTimeout(wait); } await page.waitForTimeout(700); };

/** Tab (or Shift+Tab) from the focused element until the element matching the predicate has focus; returns the number of presses, or -1. */
async function focusButton(page, match, { backwards = false, max = 60 } = {}) {
  for (let i = 1; i <= max; i++) {
    await page.keyboard.press(backwards ? "Shift+Tab" : "Tab");
    const hit = await page.evaluate(({ name, exact, aria }) => { const e = document.activeElement; if (!e || e.tagName !== "BUTTON") return false; const label = (e.getAttribute("aria-label") || e.textContent || "").replace(/\s+/g, " ").trim(); return aria ? label === aria : exact ? label === name : label.includes(name); }, { name: match.name, exact: match.exact, aria: null });
    if (hit) return i;
  }
  return -1;
}
async function decodePng(page, bytes, tolerance, rows) {
  return page.evaluate(async ({ b64, tolerance, rows }) => {
    const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
    const o = document.createElement("canvas"); o.width = img.naturalWidth; o.height = img.naturalHeight; const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, o.width, o.height).data, w = o.width, h = o.height, px = (i, j) => { const k = (j * w + i) * 4; return [d[k], d[k + 1], d[k + 2]]; };
    const corners = [px(2, 2), px(w - 3, 2), px(2, 20), px(w - 3, 20)], bg = [0, 1, 2].map((ch) => Math.round(corners.reduce((a, p) => a + p[ch], 0) / 4));
    let x0 = w, y0 = h, x1 = -1, y1 = -1, count = 0, footer = 0;
    const footerBg = h > rows ? px(2, rows + 3) : null;
    if (footerBg) for (let j = rows; j < h; j++) for (let i = 0; i < w; i++) { const k = (j * w + i) * 4; if (Math.abs(d[k] - footerBg[0]) + Math.abs(d[k + 1] - footerBg[1]) + Math.abs(d[k + 2] - footerBg[2]) > 120) footer++; }
    for (let j = 0; j < Math.min(rows, h); j++) for (let i = 0; i < w; i++) { const k = (j * w + i) * 4, diff = Math.abs(d[k] - bg[0]) + Math.abs(d[k + 1] - bg[1]) + Math.abs(d[k + 2] - bg[2]); if (diff > tolerance) { count++; if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; } }
    return { w, h, count, footer, box: count ? { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 } : null };
  }, { b64: Buffer.from(bytes).toString("base64"), tolerance, rows });
}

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
      const m = () => modelPixels(page, sel, { tolerance: model.tolerance });
      const tag = (s) => `${model.id}-${s}`;
      const m0 = await m();
      note("model-is-loaded", sum(m0), inside(m0));

      // 1. The canvas takes focus by Tab, with a visible indicator, a name and a keyboard description.
      const tabs = await tabToCanvas(page, sel);
      note("canvas-is-reached-by-tab", `${tabs} Tab presses from the top of the page`, tabs > 0);
      const focus = await page.evaluate((s) => { const c = document.querySelector(s), cs = getComputedStyle(c); return { outline: `${cs.outlineStyle} ${cs.outlineWidth}`, outlineVisible: cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0, shadow: cs.boxShadow, name: c.getAttribute("aria-label"), description: c.getAttribute("aria-description"), role: c.getAttribute("role") }; }, sel);
      note("focused-canvas-shows-an-indicator", `outline ${focus.outline}`, focus.outlineVisible || focus.shadow !== "none");
      note("canvas-has-a-name-and-a-keyboard-description", `name "${focus.name}"; description "${focus.description}"`, !!focus.name && /arrow keys pan/i.test(focus.description ?? "") && /Home/.test(focus.description ?? ""));
      await shot(page, vp.name, tag("01-canvas-focused.png"), model.label + ": the canvas has keyboard focus");

      // 2. The keys. An arrow moves the camera that way, so the picture slides the other way.
      const k0 = await m();
      await press(page, "ArrowLeft", 6);
      const kLeft = await m();
      note("arrow-left-pans", `centre x ${round(k0.box.cx)} -> ${round(kLeft.box?.cx ?? -1)}`, !!kLeft.box && kLeft.box.cx - k0.box.cx >= 8);
      await press(page, "ArrowUp", 6);
      const kUp = await m();
      note("arrow-up-pans", `centre y ${round(kLeft.box.cy)} -> ${round(kUp.box?.cy ?? -1)}`, !!kUp.box && kUp.box.cy - kLeft.box.cy >= 6);
      await press(page, "Shift+ArrowLeft", 6);
      const kOrbit = await m();
      note("shift-arrow-orbits", `image hash ${kUp.hash} -> ${kOrbit.hash}; ${sum(kOrbit)}`, kOrbit.hash !== kUp.hash && !!kOrbit.box);
      await press(page, "Home");
      const kHome = await m();
      note("home-restores-the-opening-view", `${sum(kHome)}; opened with centre ${round(m0.box.cx)},${round(m0.box.cy)}`, inside(kHome) && Math.abs(kHome.box.cx - m0.box.cx) <= 14 && Math.abs(kHome.box.cy - m0.box.cy) <= 14);
      const a0 = area(kHome);
      await press(page, "+", 4);
      const kIn = await m();
      note("plus-zooms-in", `box area ${a0} -> ${area(kIn)}`, area(kIn) > a0 * 1.3 || (!!kIn.box && (kIn.box.x0 <= 1 || kIn.box.y0 <= 1 || kIn.box.x1 >= kIn.w - 2 || kIn.box.y1 >= kIn.h - 2)));
      await press(page, "-", 8);
      const kOut = await m();
      note("minus-zooms-out", `box area ${area(kIn)} -> ${area(kOut)}`, area(kOut) < area(kIn) * 0.7 || !kOut.box);
      await shot(page, vp.name, tag("02-after-keyboard-orbit-pan-zoom.png"), model.label + ": after keyboard pan, orbit and zoom");

      // 3. Lost by keyboard alone, found by keyboard alone.
      await press(page, "Home");
      await press(page, "ArrowLeft", 90, 12);
      const kLost = await m();
      note("keyboard-panning-can-lose-the-model", sum(kLost), !kLost.box);
      await shot(page, vp.name, tag("03-model-panned-away-by-keyboard.png"), model.label + ": panned off the canvas with the arrow keys");
      await press(page, "Home");
      const kFound = await m();
      note("home-brings-a-lost-model-back", `${sum(kFound)}`, inside(kFound) && Math.abs(kFound.box.cx - m0.box.cx) <= 14 && Math.abs(kFound.box.cy - m0.box.cy) <= 14);

      // 4. The PNG button from the keyboard: a real file, decoded and compared with the live canvas.
      if (model.exportButton) {
        await scrollCanvasIntoView(page, sel);
        await press(page, "Home");
        await page.locator(sel).first().focus();
        const live = await m();
        const n = await focusButton(page, { name: model.exportButton.name, exact: model.exportButton.exact ?? false }, { backwards: !model.exportForwards });
        note(model.exportForwards ? "png-button-is-reached-by-tab" : "png-button-is-reached-by-shift-tab", `${n} presses ${model.exportForwards ? "on from" : "back from"} the canvas`, n > 0);
        const [download] = await Promise.all([page.waitForEvent("download", { timeout: 20000 }), page.keyboard.press("Enter")]);
        const name = download.suggestedFilename(), path = await download.path(), bytes = readFileSync(path);
        note("png-download-has-a-png-name", name, model.exportName.test(name) && name.endsWith(".png"));
        note("png-file-is-a-png", `${bytes.length} bytes, signature ${bytes.subarray(0, 8).toString("hex")}`, bytes.length > 2000 && bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a");
        const img = await decodePng(page, bytes, model.tolerance, live.h);
        note("png-has-the-live-canvas-size", `PNG ${img.w}x${img.h}; canvas ${live.w}x${live.h}`, img.w === live.w && img.h >= live.h);
        note("png-shows-the-model-where-the-canvas-did", `PNG ${img.box ? `box ${img.box.x0},${img.box.y0}-${img.box.x1},${img.box.y1}` : "no model"}; canvas box ${live.box.x0},${live.box.y0}-${live.box.x1},${live.box.y1}`,
          !!img.box && Math.abs(img.box.x0 - live.box.x0) <= 2 && Math.abs(img.box.x1 - live.box.x1) <= 2 && Math.abs(img.box.y0 - live.box.y0) <= 2);
        if (img.h > live.h) note("png-footer-carries-readable-attribution", `footer ${img.h - live.h}px tall with ${img.footer} text pixels`, img.footer > 300);
        note("png-is-legible", `${img.count} model pixels (${(img.count / (img.w * img.h) * 100).toFixed(1)}% of the image), model box ${img.box.x1 - img.box.x0 + 1}x${img.box.y1 - img.box.y0 + 1}`, img.count > img.w * img.h * 0.003 && img.box.x1 - img.box.x0 > img.w * 0.2);
        const pngPath = join(packageDir, "exports", vp.name); const { mkdirSync, writeFileSync } = await import("node:fs"); mkdirSync(pngPath, { recursive: true });
        const safeName = name.replace(/[^A-Za-z0-9._-]+/g, "-"); writeFileSync(join(pngPath, `${model.id}-${safeName}`), bytes);
        evidence.exports.push({ kind: `${model.label}: the PNG the keyboard-pressed export button downloaded`, file: `exports/${vp.name}/${model.id}-${safeName}`, viewport: vp, bytes: bytes.length, sha256: (await import("./../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs")).sha(bytes) });
      }
      // 5. The on-canvas buttons from the keyboard.
      if (model.viewButton) {
        const before = await m();
        const n = await focusButton(page, model.viewButton, { backwards: true });
        note("view-button-is-reached-by-shift-tab", `${n} presses back from the canvas`, n > 0);
        await page.keyboard.press("Space"); await page.waitForTimeout(1100);
        const after = await m();
        note("view-button-works-from-the-keyboard", `Plan view: image hash ${before.hash} -> ${after.hash}`, after.hash !== before.hash && !!after.box);
        await shot(page, vp.name, tag("04-plan-view-by-keyboard.png"), model.label + ": the Plan button pressed with Space");
      }
      if (model.modeButton) {
        await page.locator(sel).first().focus();
        const n = await focusButton(page, model.modeButton, { backwards: false, max: 12 }) >= 0 ? 1 : await focusButton(page, model.modeButton, { backwards: true, max: 12 });
        note("navigation-button-is-reached-by-keyboard", `reached after ${n} presses`, n > 0);
        await page.keyboard.press("Enter"); await page.waitForTimeout(1500);
        const mode = await page.locator(sel).getAttribute("data-navigation");
        note("fly-button-works-from-the-keyboard", `data-navigation is ${mode}`, mode === "fly");
        await shot(page, vp.name, tag("04-fly-by-keyboard.png"), model.label + ": Fly started with Enter on its button");
        await page.keyboard.press("Escape"); await page.waitForTimeout(1500);
        const back = await page.locator(sel).getAttribute("data-navigation");
        note("escape-returns-to-orbit", `data-navigation is ${back}`, back === "orbit");
      }

      if (errors.length) throw Error(`${run.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally {
      evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${e}`)); await context.close();
    }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `R-14 red run failed as expected: ${evidence.failure}` : "R-14 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`R-14 PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
