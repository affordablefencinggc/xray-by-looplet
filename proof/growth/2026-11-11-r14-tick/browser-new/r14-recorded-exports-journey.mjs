// R-14 "Image/video export and accessibility": "Output is legible and controls support keyboard operation." The outputs the 2026-11-06 package listed as NOT walked, by keyboard, with a RELOAD between
// recording and restoring: the Prepared reconstruction's PNG (the bundled Ruffles sample), the recorded-view PNG variant of it after Restore camera in Model, and the render brief JSON (Download local brief).
// Every control is reached by Tab (or Shift+Tab) and pressed with Enter; the PNG is read by the package's own reader (every chunk CRC) and by Pillow; the brief is parsed and compared with the view recorded.
//   node r14-recorded-exports-journey.mjs [<base url>] [--tag=<name>] [--viewport=desktop|tablet|phone]
// phone 390x844 is a look only (checks recorded as observations).
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, makeEvidence, modelPixels, openRuffles, repoRootOf, scrollCanvasIntoView, tabToCanvas, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { axNodesIn, visible } from "../../2026-11-06-r14-export-a11y/browser/ax.mjs";
import { activeInfo, collapseAssistant, pillow, saveDownload, tabUntil, tryReadPng } from "../../2026-11-06-r14-export-a11y/browser/common.mjs";
import { bandInk, pixelSummary, sha256 } from "../../2026-11-06-r14-export-a11y/browser/png-tools.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const tag = args.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const only = args.find((a) => a.startsWith("--viewport="))?.slice(11);
const PHONE = { name: "phone-390x844", width: 390, height: 844, lookOnly: true };
const sizes = [...viewports, PHONE].filter((v) => (only ? v.name.startsWith(only) : !v.lookOnly));
const SEL = ".building-canvas canvas";
const NOTE = "R-14 recorded view note: north corner";
const HIDE = "kind:column";
const shotDir = join(packageDir, "runs", tag), exportDir = join(packageDir, "exports", tag);
mkdirSync(shotDir, { recursive: true }); mkdirSync(exportDir, { recursive: true });
const f = (v, n = 4) => (Number.isFinite(v) ? v.toFixed(n) : String(v));
const press = async (page, key, times = 1, wait = 40) => { for (let i = 0; i < times; i++) { await page.keyboard.press(key); await page.waitForTimeout(wait); } await page.waitForTimeout(600); };

function makeRecorder(evidence, walk, lookOnly) {
  return (stage, id, pass, detail) => {
    walk.checks.push({ stage, id, pass: !!pass, detail });
    const row = { viewport: walk.name, stage, id, pass: !!pass, detail };
    if (lookOnly) { evidence.observations.push(row); console.log(`  look ${pass ? "ok  " : "NOTE"} ${walk.name} ${stage} ${id}: ${detail}`); }
    else { evidence.checks.push(row); console.log(`  ${pass ? "ok  " : "FAIL"} ${walk.name} ${stage} ${id}: ${detail}`); }
    return !!pass;
  };
}
async function shot(page, evidence, walk, name) {
  const file = `${walk.name}-${name}.png`, bytes = await page.screenshot({ path: join(shotDir, file), fullPage: false });
  evidence.screenshots.push({ file: `runs/${tag}/${file}`, viewport: walk.name, bytes: bytes.length, sha256: sha256(bytes) });
}
const goRenders = async (page) => { await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(900); await page.getByRole("button", { name: "Renders", exact: true }).first().click(); await page.waitForTimeout(1200); await collapseAssistant(page); };
const hookFillText = (page) => page.evaluate(() => { window.__pngText = []; if (window.__fillTextHooked) return; window.__fillTextHooked = true; const o = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { window.__pngText.push(String(t)); return o.call(this, t, ...a); }; });
// The page's own modelViewSnapshot module: after the dev server has hot-updated files the app may hold it under a URL with a ?t= stamp, and a plain import() of the bare URL would be a SECOND
// instance with no state. Every URL the page has loaded for it is tried, newest first, and the first instance that has the state asked for answers.
const fromAppModule = (page, pickSource) => page.evaluate(async (source) => {
  const urls = [...new Set(performance.getEntriesByType("resource").map((e) => e.name).filter((n) => /\/src\/studio\/modelViewSnapshot\.ts(\?|$)/.test(n)))].reverse();
  urls.push(location.origin + "/src/studio/modelViewSnapshot.ts");
  for (const url of urls) { const m = await import(url); const answer = new Function("m", source)(m); if (answer) return answer; }
  return null;
}, pickSource);
const chips = (page) => page.evaluate(() => { const root = document.querySelector('[data-testid="model-visibility"]'); return { chips: [...root.querySelectorAll("button[data-visibility-facet]")].map((b) => ({ key: b.getAttribute("data-visibility-facet"), pressed: b.getAttribute("aria-pressed") })), status: root.querySelector('[data-testid="model-visibility-hidden"]')?.textContent?.trim() ?? null }; });

/** Press the PNG button by keys from the canvas and read the file with both readers. */
async function exportPng(page, walk, record, stage, { expectName, expectNote, tolerance = 120 }) {
  await scrollCanvasIntoView(page, SEL); await hookFillText(page);
  const live = await modelPixels(page, SEL, { tolerance });
  await page.locator(SEL).first().focus();
  const n = await tabUntil(page, { tag: "BUTTON", label: "Download model PNG" }, { fromTop: false });
  record(stage, "export-button-is-reached-by-tab", n > 0, `${n} presses on from the canvas`);
  const info = await activeInfo(page);
  record(stage, "export-button-shows-a-focus-indicator", info.outline && info.onScreen, `outline or shadow ${info.outline}, on screen ${info.onScreen}`);
  const file = await saveDownload(page, exportDir, () => page.keyboard.press("Enter"), { wait: 30000, rename: `${walk.name}-${stage}.png` });
  record(stage, "file-is-named-for-what-it-is", expectName.test(file.name), `downloaded as ${file.name}`);
  const { png, error } = tryReadPng(file.bytes);
  record(stage, "own-reader-accepts-the-png", !!png, error ?? `signature, every chunk CRC, IHDR and ${png?.width}x${png?.height} pixels decode`);
  if (!png) return null;
  const pil = pillow(file.path, tolerance);
  record(stage, "pillow-agrees-on-format-and-size", pil.format === "PNG" && pil.size[0] === png.width && pil.size[1] === png.height, `Pillow ${pil.pillow}: ${pil.format} ${pil.size.join("x")}`);
  record(stage, "png-has-the-live-canvas-width", png.width === live.w && png.height > live.h, `PNG ${png.width}x${png.height}; canvas backing store ${live.w}x${live.h} (the footer is the extra height)`);
  const s = pixelSummary(png, { rows: live.h, tolerance });
  record(stage, "png-shows-the-model-where-the-canvas-did", !!s.box && !!live.box && Math.abs(s.box.x0 - live.box.x0) <= 2 && Math.abs(s.box.x1 - live.box.x1) <= 2 && Math.abs(s.box.y0 - live.box.y0) <= 2,
    `PNG box ${s.box ? `${s.box.x0},${s.box.y0}-${s.box.x1},${s.box.y1}` : "none"}; canvas box ${live.box ? `${live.box.x0},${live.box.y0}-${live.box.x1},${live.box.y1}` : "none"}`);
  record(stage, "png-is-legible-not-blank", !!s.box && s.count > png.width * live.h * 0.003 && s.box.bw > png.width * 0.2, `${s.count} model pixels (${(s.fraction * 100).toFixed(1)} percent), model box ${s.box?.bw}x${s.box?.bh}`);
  const ink = bandInk(png, live.h);
  record(stage, "footer-carries-text", png.height - live.h >= 40 && ink.ink > 1500, `footer ${png.height - live.h}px tall with ${ink.ink} text pixels`);
  const text = (await page.evaluate(() => window.__pngText.join(" "))).replace(/\s+/g, " ");
  if (expectNote) record(stage, "footer-text-carries-the-recorded-note", text.includes(NOTE), `the footer text ${text.includes(NOTE) ? "carries" : "does not carry"} "${NOTE}"`);
  else record(stage, "footer-text-has-no-recorded-note", !text.includes(NOTE), `the footer text ${text.includes(NOTE) ? "carries" : "does not carry"} the note`);
  return { png, live, file, text };
}

async function walkOne(browser, vp, evidence) {
  const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
  const walk = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [] };
  evidence.runs.push(walk);
  const record = makeRecorder(evidence, walk, !!vp.lookOnly);
  const group = async (label, fn) => { try { await fn(); } catch (error) { record(label, "stage-completed", false, String(error.message ?? error).split("\n")[0].slice(0, 260)); } };
  let brief1 = null, recorded = null;
  try {
    await openRuffles(page, repoRoot); await collapseAssistant(page); await scrollCanvasIntoView(page, SEL);

    // ---------------------------------------------------------------- A: the Prepared reconstruction's canvas and PNG, by keys
    await group("A", async () => {
      const n = await tabToCanvas(page, SEL);
      record("A", "canvas-is-reached-by-tab", n > 0, `${n} Tab presses from the top of the page`);
      const ax = await axNodesIn(page, ".building-canvas"), canvasNode = visible(ax.nodes).find((x) => x.role === "application");
      record("A", "canvas-has-a-name-and-a-keyboard-description", !!canvasNode && canvasNode.name.trim().length > 0 && /arrow/i.test(canvasNode.description) && canvasNode.focusable, `role ${canvasNode?.role}, name "${canvasNode?.name}", description "${canvasNode?.description?.slice(0, 80)}", focusable ${canvasNode?.focusable}`);
      await press(page, "Home");
      const first = await exportPng(page, walk, record, "A", { expectName: /-reconstruction\.png$/, expectNote: false });
      if (first) await shot(page, evidence, walk, "A-after-the-reconstruction-export");
    });

    // ---------------------------------------------------------------- B: orbit by keys, hide a set by keys, record on the Render page by keys
    await group("B", async () => {
      await scrollCanvasIntoView(page, SEL); await page.locator(SEL).first().focus();
      await press(page, "Shift+ArrowRight", 8, 40); await press(page, "+", 2, 60);
      const summary = page.locator('[data-testid="model-visibility-details"] > summary').first();
      await summary.focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(400);
      const chip = page.locator(`[data-visibility-facet="${HIDE}"]`).first();
      await chip.focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(1200);
      const state = await chips(page);
      record("B", "chip-is-pressed-from-the-keyboard", state.chips.find((c) => c.key === HIDE)?.pressed === "false" && /hidden: 1 kind/.test(state.status ?? ""), `chip ${HIDE} pressed=${state.chips.find((c) => c.key === HIDE)?.pressed}, status "${state.status}"`);
      await scrollCanvasIntoView(page, SEL); await shot(page, evidence, walk, "B-set-hidden-and-camera-moved");
      await goRenders(page);
      const nNote = await tabUntil(page, { selector: 'input[aria-describedby="snapshot-note-count"]' });
      record("B", "snapshot-note-is-reached-by-tab", nNote > 0, `${nNote} presses from the top of the Render page`);
      await page.keyboard.type(NOTE, { delay: 10 });
      const nRec = await tabUntil(page, { tag: "BUTTON", labelIncludes: "Record camera" }, { fromTop: false });
      record("B", "record-camera-is-reached-by-tab", nRec > 0, `${nRec} presses on from the note field`);
      const infoRec = await activeInfo(page);
      record("B", "record-camera-shows-a-focus-indicator", infoRec.outline && infoRec.onScreen, `outline or shadow ${infoRec.outline}, on screen ${infoRec.onScreen}`);
      await page.keyboard.press("Enter"); await page.waitForTimeout(1000);
      recorded = await fromAppModule(page, "const r = m.recordedModelView(); return r ? { sceneId: r.sceneId, sourceSha256: r.sourceSha256, note: r.annotation, hidden: [...(r.visibility?.hidden ?? [])], position: [...r.camera.position] } : null;");
      record("B", "the-record-holds-the-note-and-the-set", !!recorded && recorded.note === NOTE && recorded.hidden.length === 1 && recorded.hidden[0] === HIDE, `record ${JSON.stringify(recorded && { note: recorded.note, hidden: recorded.hidden })}`);
      const statusTexts = await page.evaluate(() => [...document.querySelectorAll('[role="status"]')].filter((e) => e.getClientRects().length > 0).map((e) => e.textContent.trim()).filter(Boolean));
      record("B", "recording-is-announced-in-a-status-line", statusTexts.some((t) => /Model camera recorded/.test(t)), `status lines ${JSON.stringify(statusTexts.map((t) => t.slice(0, 70)))}`);
      await shot(page, evidence, walk, "B-camera-recorded");
    });

    // ---------------------------------------------------------------- C: the render brief JSON by keys
    const briefCheck = async (stage, tabFrom) => {
      const nBrief = await tabUntil(page, { tag: "BUTTON", labelIncludes: "Download local brief" }, tabFrom);
      record(stage, "download-local-brief-is-reached-by-tab", nBrief > 0, `${nBrief} presses`);
      const info = await activeInfo(page);
      record(stage, "download-local-brief-shows-a-focus-indicator", info.outline && info.onScreen, `outline or shadow ${info.outline}, on screen ${info.onScreen}`);
      const file = await saveDownload(page, exportDir, () => page.keyboard.press("Enter"), { wait: 30000, rename: `${walk.name}-${stage}-brief.json` });
      record(stage, "brief-is-named-for-what-it-is", /^xray-render-brief-sheet-\d+\.json$/.test(file.name), `downloaded as ${file.name}`);
      const text = file.bytes.toString("utf8"); let brief = null, parseError = null;
      try { brief = JSON.parse(text); } catch (error) { parseError = String(error.message); }
      record(stage, "brief-is-valid-json-with-indentation", !!brief && /\n  "kind"/.test(text), parseError ?? `${file.bytes.length} bytes, ${text.split("\n").length} lines, indented with two spaces`);
      if (brief) {
        record(stage, "brief-says-what-it-is", brief.kind === "xray-local-render-brief" && brief.renderStatus === "unavailable" && brief.provider === null && /no generated image/.test(brief.note) && /no geometry-verification claim/.test(brief.note), `kind ${brief.kind}, renderStatus ${brief.renderStatus}, provider ${brief.provider}, note "${String(brief.note).slice(0, 90)}"`);
        record(stage, "brief-names-the-source", /^[a-f0-9]{64}$/.test(brief.sourceSha256) && brief.sourceSha256 === recorded?.sourceSha256 && String(brief.planName).length > 0, `source ${String(brief.sourceSha256).slice(0, 12)} (recorded view's ${String(recorded?.sourceSha256).slice(0, 12)}), plan ${brief.planName}`);
        const cam = brief.camera?.position ?? [], viewCam = brief.modelView?.camera?.position ?? [];
        record(stage, "brief-camera-is-the-recorded-camera", cam.length === 3 && recorded && Math.max(...cam.map((v, i) => Math.abs(v - recorded.position[i]))) < 1e-6 && Math.max(...cam.map((v, i) => Math.abs(v - viewCam[i]))) === 0, `brief camera ${cam.map((v) => f(v, 3)).join(", ")}, recorded ${recorded?.position?.map((v) => f(v, 3)).join(", ")}`);
        record(stage, "brief-carries-the-note-and-the-set", brief.modelView?.annotation === NOTE && JSON.stringify(brief.modelView?.visibility?.hidden) === JSON.stringify([HIDE]), `note "${brief.modelView?.annotation}", hidden ${JSON.stringify(brief.modelView?.visibility?.hidden)}`);
        record(stage, "brief-is-small-and-ascii", file.bytes.length < 40000 && !/[^\x00-\x7F]/.test(text), `${file.bytes.length} bytes, ${/[^\x00-\x7F]/.test(text) ? "has non-ASCII" : "ASCII only"}`);
      }
      return { brief, text, file };
    };
    await group("C", async () => { const r = await briefCheck("C", { fromTop: false }); brief1 = r.brief; });

    // ---------------------------------------------------------------- D: a reload between recording and restoring; the recorded-view PNG variant; the brief again
    await group("D", async () => {
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2500);
      await goRenders(page);
      const nRestore = await tabUntil(page, { tag: "BUTTON", labelIncludes: "Restore camera in Model" });
      record("D", "restore-camera-is-reached-by-tab-after-the-reload", nRestore > 0, `${nRestore} presses from the top of the Render page`);
      const info = await activeInfo(page), disabled = await page.evaluate(() => document.activeElement?.disabled === true);
      record("D", "restore-camera-is-offered-and-shows-a-focus-indicator", !disabled && info.outline && info.onScreen, `disabled ${disabled}, outline or shadow ${info.outline}, on screen ${info.onScreen}`);
      await page.keyboard.press("Enter");
      await page.locator(SEL).first().waitFor({ timeout: 90000 }); await page.waitForTimeout(5000); await scrollCanvasIntoView(page, SEL);
      const state = await chips(page);
      record("D", "restore-brings-the-hidden-set-back", state.chips.find((c) => c.key === HIDE)?.pressed === "false" && /hidden: 1 kind/.test(state.status ?? ""), `chip ${HIDE} pressed=${state.chips.find((c) => c.key === HIDE)?.pressed}, status "${state.status}"`);
      await shot(page, evidence, walk, "D-restored-after-reload");
      const second = await exportPng(page, walk, record, "D", { expectName: /-recorded-view\.png$/, expectNote: true });
      if (second) await shot(page, evidence, walk, "D-after-the-recorded-view-export");
      await goRenders(page);
      const again = await briefCheck("D2", { fromTop: true });
      record("D2", "brief-after-the-reload-is-the-same-view", !!brief1 && !!again.brief && JSON.stringify(brief1.modelView) === JSON.stringify(again.brief.modelView) && JSON.stringify(brief1.camera) === JSON.stringify(again.brief.camera), `modelView ${brief1 && again.brief && JSON.stringify(brief1.modelView) === JSON.stringify(again.brief.modelView) ? "equal" : "differs"} between the brief before the reload and the brief after it`);
    });

    // ---------------------------------------------------------------- E: the accessibility tree of the Render page's controls
    await group("E", async () => {
      await goRenders(page);
      const ax = await axNodesIn(page, "main, body"), nodes = visible(ax.nodes);
      const want = [["button", /Record camera/], ["button", /Restore camera in Model/], ["button", /Download local brief/], ["textbox", /Snapshot note/]];
      for (const [role, re] of want) { const node = nodes.find((x) => x.role === role && re.test(x.name)); record("E", `ax-${role}-${String(re).replace(/[^A-Za-z]+/g, "-").toLowerCase().replace(/^-|-$/g, "")}`, !!node && node.focusable && !node.disabled, `${role} ${re}: ${node ? `named "${node.name}", focusable ${node.focusable}, disabled ${node.disabled}` : "not in the accessibility tree"}`); }
      await shot(page, evidence, walk, "E-render-page");
    });
    record("end", "no-browser-errors", errors.length === 0, errors.length ? errors.join(" | ").slice(0, 300) : "no page errors or console errors");
  } catch (error) {
    record("run", "journey-completed", false, String(error.message ?? error).split("\n")[0].slice(0, 300));
  } finally { await context.close(); }
}

const evidence = makeEvidence({ schema: "xray.r14-recorded-exports/v1", baseUrl, mode: tag, repoRoot, sourcePaths: ["src/studio/SourceBuildingViewer.tsx", "src/studio/RenderStudio.tsx", "src/studio/modelViewSnapshot.ts", "src/studio/modelExportFooter.ts", "src/studio/recordedViewPng.ts"] });
evidence.observations = [];
const browser = await chromium.launch({ headless: true });
let failure = null;
try { for (const vp of sizes) { console.log(`--- ${vp.name}`); await walkOne(browser, vp, evidence); } } catch (error) { failure = error; console.error(error); } finally { await browser.close(); }
const failed = evidence.checks.filter((c) => !c.pass);
evidence.result = failure ? "ERROR" : failed.length ? "CHECKS-FAILED" : "PASS";
evidence.failedIds = Object.fromEntries(evidence.runs.filter((w) => !w.name.startsWith("phone")).map((w) => [w.name, w.checks.filter((c) => !c.pass).map((c) => `${c.stage}:${c.id}`)]));
evidence.summary = { total: evidence.checks.length, failed: failed.length, lookOnlyObservations: evidence.observations.length };
if (failure) evidence.failure = String(failure.stack ?? failure).slice(0, 1500);
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(packageDir, "browser-new", `r14-recorded-exports-${tag}${only ? "-" + only : ""}.json`), JSON.stringify(evidence, null, 2) + "\n");
console.log(`r14-recorded-exports ${tag}: ${evidence.result}; ${evidence.checks.length - failed.length}/${evidence.checks.length} checks pass (look-only observations: ${evidence.observations.length})`);
for (const [name, ids] of Object.entries(evidence.failedIds)) for (const id of ids) console.log(`  FAIL ${name} ${id}`);
process.exit(failure ? 2 : failed.length ? 1 : 0);
