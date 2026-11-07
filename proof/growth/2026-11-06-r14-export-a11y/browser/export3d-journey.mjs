// Journey B: the three 3D PNG exports, read again from scratch. For each model: the canvas by Tab, its accessibility-tree node, the export button by keys, the file
// read by png-tools.mjs (every chunk CRC, own scanline decoder) and by Pillow, compared with the live canvas. Then the ugly cases: a blank view is refused with a
// sentence and no file (and Fit brings the export back), an empty design is refused, device scale factors 2 and 3, a reload, and the empty Visualise screen.
import { readFileSync } from "node:fs";
import { boot, modelPixels, openDesignInVisualise, openDesignWorkspace, openPlanTrace, scrollCanvasIntoView, tabToCanvas } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { axNodesIn, visible } from "./ax.mjs";
import { activeInfo, pillow, saveDownload, tabUntil, tryReadPng } from "./common.mjs";
import { bandInk, pixelSummary, sha256 } from "./png-tools.mjs";

const MODELS = [
  { id: "plan-trace", label: "traced synthetic plan (Visualise)", open: (p, ctx) => openPlanTrace(p, ctx.repoRoot), tolerance: 180, button: "PNG", backwards: true, name: /source-model\.png$/, footer: false },
  { id: "design-workspace", label: "demonstration design (Design workspace)", open: (p) => openDesignWorkspace(p), tolerance: 120, button: "Download design PNG", backwards: false, name: /^Courtyard-studio-demonstration-3d-view\.png$/, footer: true },
  { id: "authored-in-visualise", label: "authored design (Visualise)", open: (p) => openDesignInVisualise(p), tolerance: 120, button: "Download model PNG", backwards: false, name: /-reconstruction\.png$/, footer: true },
];
const BLANK = "The 3D view is blank, so there is nothing to save";
const press = async (page, key, times = 1, wait = 30) => { for (let i = 0; i < times; i++) { await page.keyboard.press(key); await page.waitForTimeout(wait); } await page.waitForTimeout(700); };

async function bootDpr(browser, vp, baseUrl, errors, dpr) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: dpr, acceptDownloads: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage(); page.setDefaultTimeout(60000);
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|status of 422/.test(m.text())) errors.push("console: " + m.text()); });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200);
  return { context, page };
}

/** Press the export button by keyboard from the focused canvas and read what comes down. */
async function exportByKeys({ page, sel, model, outDir, label, check, tolerance }) {
  await scrollCanvasIntoView(page, sel); await press(page, "Home");
  const live = await modelPixels(page, sel, { tolerance });
  await page.locator(sel).first().focus();
  const n = await tabUntil(page, { tag: "BUTTON", label: model.button }, { fromTop: false, backwards: model.backwards });
  check(`${label}:export-button-is-reached-by-${model.backwards ? "shift-tab" : "tab"}`, n > 0, `${n} presses ${model.backwards ? "back from" : "on from"} the canvas`);
  const info = await activeInfo(page);
  check(`${label}:export-button-shows-a-focus-indicator`, info.outline && info.onScreen, `outline/shadow ${info.outline}, on screen ${info.onScreen}`);
  const file = await saveDownload(page, outDir, () => page.keyboard.press("Enter"), { wait: 20000, rename: `${label}.png` });
  return { live, file };
}

function readAndCompare({ file, live, model, label, check, canvasRows, tolerance }) {
  const { png, error } = tryReadPng(file.bytes);
  check(`${label}:own-reader-accepts-the-png`, !!png, error ?? `signature, every chunk CRC, IHDR and ${png?.width}x${png?.height} pixels decode`);
  if (!png) return null;
  const pil = pillow(file.path, tolerance);
  check(`${label}:pillow-agrees-on-format-and-size`, pil.format === "PNG" && pil.size[0] === png.width && pil.size[1] === png.height, `Pillow ${pil.pillow}: ${pil.format} ${pil.size.join("x")}`);
  check(`${label}:png-has-the-live-canvas-width`, png.width === live.w && png.height >= live.h, `PNG ${png.width}x${png.height}; canvas backing store ${live.w}x${live.h}`);
  const s = pixelSummary(png, { rows: canvasRows ?? live.h, tolerance });
  check(`${label}:png-shows-the-model-where-the-canvas-did`, !!s.box && !!live.box && Math.abs(s.box.x0 - live.box.x0) <= 2 && Math.abs(s.box.x1 - live.box.x1) <= 2 && Math.abs(s.box.y0 - live.box.y0) <= 2,
    `PNG box ${s.box ? `${s.box.x0},${s.box.y0}-${s.box.x1},${s.box.y1}` : "none"}; canvas box ${live.box ? `${live.box.x0},${live.box.y0}-${live.box.x1},${live.box.y1}` : "none"}`);
  check(`${label}:png-is-legible-not-blank`, !!s.box && s.count > png.width * (canvasRows ?? live.h) * 0.003 && s.box.bw > png.width * 0.2, `${s.count} model pixels (${(s.fraction * 100).toFixed(1)} percent), model box ${s.box?.bw}x${s.box?.bh}`);
  if (model.footer) {
    const ink = bandInk(png, live.h);
    check(`${label}:footer-carries-text`, png.height - live.h >= 40 && ink.ink > 1500, `footer ${png.height - live.h}px tall with ${ink.ink} text pixels`);
  } else check(`${label}:no-footer-expected`, png.height === live.h, `PNG height ${png.height} = canvas height ${live.h}`);
  return { png, pil, summary: s };
}

export async function export3dJourney(ctx) {
  const { browser, baseUrl, vp, check, observe, group, shot, outDir } = ctx;
  for (const model of MODELS) {
    await group("B-" + model.id, async () => {
      const errs = [], { context, page } = await boot(browser, vp, baseUrl, errs);
      try {
        const sel = await model.open(page, ctx);
        await scrollCanvasIntoView(page, sel);
        const tag = model.id;
        // Canvas by Tab and its node in the accessibility tree.
        const tabs = await tabToCanvas(page, sel);
        check(`${tag}:canvas-is-reached-by-tab`, tabs > 0, `${tabs} Tab presses from the top of the page`);
        const ax = await axNodesIn(page, sel), node = visible(ax.nodes)[0];
        check(`${tag}:ax-canvas-has-role-name-and-keyboard-description`, !!node && ["application", "image", "img"].includes(node.role) && node.name.length > 5 && /arrow keys pan/i.test(node.description) && /Home/.test(node.description) && node.focusable,
          node ? `role ${node.role}; name "${node.name}"; description "${node.description.slice(0, 90)}"; focusable ${node.focusable}` : "no accessibility node for the canvas");
        await shot(page, `${tag}-canvas-focused`, model.label + ": canvas has keyboard focus");
        const all = await axNodesIn(page, "body"), btn = visible(all.nodes).find((n) => n.role === "button" && n.name.trim() === model.button);
        check(`${tag}:ax-export-button-is-a-named-focusable-button`, !!btn && btn.focusable && !btn.disabled, btn ? `role ${btn.role}; name "${btn.name}"; description "${btn.description}"` : `no button named ${model.button}`);
        // The export by keys, read from the file.
        const { live, file } = await exportByKeys({ page, sel, model, outDir, label: tag, check, tolerance: model.tolerance });
        check(`${tag}:download-has-the-expected-name`, model.name.test(file.name), `downloaded as ${file.name}`);
        const read = readAndCompare({ file, live, model, label: tag, check, tolerance: model.tolerance });
        // A blank view is refused by the same key press, and Fit brings the export back.
        await page.locator(sel).first().focus(); await press(page, "ArrowLeft", 90, 12);
        const lost = await modelPixels(page, sel, { tolerance: model.tolerance });
        check(`${tag}:keyboard-panning-away-leaves-a-blank-view`, !lost.box, `model box ${lost.box ? "still visible" : "none"} after 90 ArrowLeft presses`);
        await tabUntil(page, { tag: "BUTTON", label: model.button }, { fromTop: false, backwards: model.backwards });
        let refused = null;
        try { await saveDownload(page, outDir, () => page.keyboard.press("Enter"), { wait: 6000, rename: `${tag}-unexpected.png` }); refused = false; } catch { refused = true; }
        const said = await page.evaluate((s) => document.body.innerText.includes(s), BLANK);
        check(`${tag}:blank-view-saves-no-file-and-says-why`, refused && said, `download ${refused ? "refused" : "SAVED"}, sentence "${BLANK}..." on the page: ${said}`);
        await shot(page, `${tag}-blank-refused`, model.label + ": blank view refused with a sentence");
        await page.locator(sel).first().focus(); await press(page, "Home");
        const again = await exportByKeys({ page, sel, model, outDir, label: tag + "-after-fit", check, tolerance: model.tolerance });
        const back = readAndCompare({ file: again.file, live: again.live, model, label: tag + "-after-fit", check, tolerance: model.tolerance });
        check(`${tag}:fit-brings-the-export-back-unchanged-in-size`, !!read && !!back && back.png.width === read.png.width && back.png.height === read.png.height, `${back?.png.width}x${back?.png.height} vs ${read?.png.width}x${read?.png.height}`);
        if (model.id === "design-workspace") {
          // Reload: the saved design comes back and exports again.
          await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2500);
          for (const l of ["Design", "Architectural workspace"]) { await page.getByRole("button", { name: l, exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500); }
          await page.locator(sel).first().waitFor({ timeout: 30000 }); await page.waitForTimeout(2500);
          const r = await exportByKeys({ page, sel, model, outDir, label: tag + "-after-reload", check, tolerance: model.tolerance });
          const rr = readAndCompare({ file: r.file, live: r.live, model, label: tag + "-after-reload", check, tolerance: model.tolerance });
          check(`${tag}:reload-keeps-the-design-and-the-export`, !!rr && rr.png.width === r.live.w, `after a reload: PNG ${rr?.png.width}x${rr?.png.height}`);
        }
        if (errs.length) check(`${tag}:no-browser-errors`, false, errs.slice(0, 2).join(" | "));
      } finally { await context.close(); }
    });
  }

  // Device scale factors: the export is the canvas as it is, however many pixels the screen gives it.
  for (const dpr of [2, 3]) {
    await group("B-dpr" + dpr, async () => {
      const errs = [], { context, page } = await bootDpr(browser, vp, baseUrl, errs, dpr), model = MODELS[1], label = `design-workspace-dpr${dpr}`;
      try {
        const sel = await model.open(page, ctx); await scrollCanvasIntoView(page, sel);
        await tabToCanvas(page, sel);
        const { live, file } = await exportByKeys({ page, sel, model, outDir, label, check, tolerance: model.tolerance });
        const read = readAndCompare({ file, live, model, label, check, tolerance: model.tolerance });
        check(`${label}:canvas-has-more-pixels-than-css-pixels`, live.w > live.css.w, `canvas ${live.w}x${live.h} for ${live.css.w}x${live.css.h} css pixels at scale ${dpr}`);
        check(`${label}:file-size-is-reasonable`, file.bytes.length < 25_000_000 && !!read, `${(file.bytes.length / 1e6).toFixed(2)} MB for ${read?.png.width}x${read?.png.height}`);
        await shot(page, label, `Design 3D view canvas at device scale ${dpr} (element capture)`, page.locator(sel).first());
      } finally { await context.close(); }
    });
  }

  // Empty scenes: nothing drawn yet.
  await group("B-empty", async () => {
    const errs = [], { context, page } = await boot(browser, vp, baseUrl, errs);
    try {
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1500);
      const t = await page.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
      const buttons = await page.evaluate(() => [...document.querySelectorAll("button")].map((b) => (b.getAttribute("aria-label") || b.textContent).trim()).filter((x) => /PNG/.test(x)));
      check("empty:visualise-says-what-to-do-and-offers-no-export", t.includes("Select a saved plan or import your drawing into this project") && buttons.length === 0, `PNG controls on the screen: ${buttons.length}; message present ${t.includes("Select a saved plan or import your drawing")}`);
      await shot(page, "empty-visualise", "Visualise with no drawing");
      await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(2500);
      let got = false; const onDownload = () => { got = true; }; page.on("download", onDownload);
      await page.locator('canvas[aria-label="Live architectural 3D model"]').first().focus();
      await tabUntil(page, { tag: "BUTTON", label: "Download design PNG" }, { fromTop: false });
      await page.keyboard.press("Enter"); await page.waitForTimeout(2500);
      const said = await page.evaluate((s) => document.body.innerText.includes(s), BLANK);
      check("empty:design-with-nothing-drawn-saves-no-file-and-says-so", !got && said, `download started ${got}; sentence on the page ${said}`);
      observe("empty:blank-sentence-for-an-empty-design", "reads: camera is inside the model or looking away", "the same sentence is shown when the design has nothing drawn at all (Press Fit does not help there); wording only");
      await shot(page, "empty-design", "Design workspace with nothing drawn: export refused");
    } finally { await context.close(); }
  });
}
