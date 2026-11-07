// C-13 browser journey: a person declares plot styles in Drawing sheets with the real keyboard, sees them on the paper preview, exports the real PDF and the
// PDF is read back. Headless Chromium at desktop 1280x800 and tablet 834x1112. Only real pointer and keyboard events drive the page.
//
//   node plot-styles.mjs [http://127.0.0.1:8127/]               green run: every check must hold
//   node plot-styles.mjs [http://127.0.0.1:8127/] --expect-red  red run against a build that does not honour plot styles: every viewport must fail a check
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
import { boot, clean, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { hexOf, marksOfPdf } from "./pdf-marks.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid: run one viewport; the committed evidence is always a full run
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "plot-styles.red.json" : "plot-styles.json");
const MM = 72 / 25.4, SCALE = 50;
const SOURCE_PATHS = ["src/studio/architect/sheets.ts", "src/studio/architect/plotStyles.ts", "src/studio/architect/PlotStylesPanel.tsx", "src/studio/architect/drawing.ts", "src/studio/architect/model.ts", "src/studio/architect/ArchitectSheets.tsx", "src/studio/architect/editingFeedback.ts", "src/studio/architect/plotStyles.css"];

const NAMES = { wall: "Cut outlines", hatch: "Hatching", dimension: "Dimensions", text: "Text" };
// Typed with the keyboard. The first colour is typed without its hash on purpose: the panel completes it.
const DECLARE = [
  { role: "wall", typedColour: "112233", colour: "#112233", weight: "0.5" },
  { role: "hatch", typedColour: "#445566", colour: "#445566", weight: "0.09" },
  { role: "dimension", typedColour: "#aa1100", colour: "#aa1100", weight: "0.18" },
  { role: "text", typedColour: "#005588", colour: "#005588" },
];

async function goToSheets(page, { load }) {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  if (load) { await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(3500); }
  await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1500);
}
const panel = (page) => page.locator('[data-testid="plot-styles"]');
async function openPanel(page) {
  const d = panel(page); await d.waitFor();
  if (!(await d.evaluate((el) => el.open))) await d.locator("summary").click();
  await page.waitForTimeout(300);
}
/** Click into a box, replace what is there with real key presses, and press Enter. */
async function typeInto(page, label, text) {
  const input = page.getByLabel(label, { exact: true });
  await input.scrollIntoViewIfNeeded(); await input.click();
  await page.keyboard.press("Control+A"); await page.keyboard.press("Delete");
  if (text) await page.keyboard.type(text, { delay: 20 });
  await page.keyboard.press("Enter"); await page.waitForTimeout(600);
}
const stored = (page) => page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
const rowMessage = (page, role) => panel(page).locator(`li[data-plot-role="${role}"] .arch-plot-message`).innerText().catch(() => "");
/**
 * Where `locator` is on screen and the part of the screen it can be seen in: the viewport narrowed by every scrolling ancestor (the page is a fixed layout
 * whose content scrolls inside its own container, so the header is not sticky, the content is simply clipped at the container's edge) and by fixed bars.
 * `seen` is the real test: whether the element, and not something else, is what the browser paints at three of its points.
 */
const clearance = (locator) => locator.evaluate((el) => {
  let top = 0, bottom = innerHeight;
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p === document.body || p === document.documentElement) continue;
    if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowY)) { const r = p.getBoundingClientRect(); top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); }
  }
  const bars = [...document.querySelectorAll("body *")].filter((e) => { const p = getComputedStyle(e).position; return p === "sticky" || p === "fixed"; }).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 200 && r.height > 8);
  top = Math.max(top, ...bars.filter((b) => b.top <= 4).map((b) => b.bottom));
  bottom = Math.min(bottom, ...bars.filter((b) => b.top > innerHeight * 0.5).map((b) => b.top)); // any fixed bar in the lower half: the Live assistant bar stacks above the Diagnostics bar
  const r = el.getBoundingClientRect();
  const seen = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 6, r.top + 6], [r.right - 6, r.bottom - 6]].map(([x, y]) => { const hit = document.elementFromPoint(x, y); return Boolean(hit) && (hit === el || el.contains(hit)); });
  return { top: r.top, bottom: r.bottom, visibleTop: top, visibleBottom: bottom, seen };
});
/** Wheel the page (a real pointer event, so whichever container is under the pointer scrolls) until the top (or bottom) of `locator` sits just inside the visible area. */
async function scrollClear(page, locator, edge = "top") {
  const vp = page.viewportSize();
  for (let i = 0; i < 10; i++) {
    const c = await clearance(locator);
    const dy = edge === "top" ? c.top - (c.visibleTop + 8) : c.bottom - (c.visibleBottom - 8);
    if (Math.abs(dy) <= 6) return;
    await page.mouse.move(vp.width * 0.4, vp.height * 0.55);
    await page.mouse.wheel(0, dy);
    await page.waitForTimeout(350);
  }
}
/** True when the whole of `locator` is inside the visible area and the browser really paints it there. */
async function fullyClear(locator) { const c = await clearance(locator); return c.top >= c.visibleTop - 1 && c.bottom <= c.visibleBottom + 1 && c.seen.every(Boolean); }
const valueOf = (page, label) => page.getByLabel(label, { exact: true }).inputValue();

/** What the paper preview draws, read from the computed style of the elements the browser painted: stroke "#rrggbb|width in drawing units" and text fills. */
async function previewInk(page) {
  return page.evaluate(() => {
    const svg = document.querySelector("svg.arch-paper");
    if (!svg) return null;
    const hex = (s) => { const m = s.match(/rgb\((\d+), (\d+), (\d+)\)/); return m ? "#" + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, "0")).join("") : s; };
    const strokes = {}, fills = {};
    for (const el of svg.querySelectorAll("[data-entity-id]")) {
      const cs = getComputedStyle(el);
      if (el.tagName.toLowerCase() === "text") { const k = hex(cs.fill); fills[k] = (fills[k] ?? 0) + 1; continue; }
      const k = hex(cs.stroke) + "|" + parseFloat(cs.strokeWidth);
      strokes[k] = (strokes[k] ?? 0) + 1;
    }
    return { strokes, fills };
  });
}
async function exportPdf(page) {
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), page.getByRole("button", { name: "Export sheet as PDF" }).first().click()]);
  return readFileSync(await download.path());
}
const strokesOf = (marks, hex, widthPt) => marks.inks.filter((i) => i.paint !== "fill" && hexOf(i.stroke) === hex && (widthPt === undefined || Math.abs(i.width - widthPt) < 0.01)).length;
const inPreview = (ink, hex, widthUnits) => ink.strokes[hex + "|" + widthUnits] ?? 0;
const savePdf = (vp, name, bytes) => { const dir = join(packageDir, red ? "runs-red" : "runs", vp.name); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, name), bytes); };

async function journey(browser, vp, evidence, shot) {
  const errors = [], checks = [];
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const ok = (name, condition, detail = "") => { checks.push({ name, ok: Boolean(condition), detail: clean(detail) }); assert.ok(condition, name + (detail ? ": " + clean(detail) : "")); };
  try {
    // 1. The demonstration design, Drawing sheets, no plot style declared yet: the baseline preview and PDF.
    await goToSheets(page, { load: true });
    ok("no plot styles are stored for a fresh design", (await stored(page)).plotStyles === undefined);
    const baseInk = await previewInk(page), baseBytes = await exportPdf(page), basePdf = marksOfPdf(baseBytes);
    savePdf(vp, "export-default.pdf", baseBytes);
    ok("the default PDF carries no plot-style keywords", !((await PDFDocument.load(baseBytes)).getKeywords() ?? "").includes("plotstyle"));
    const baseSwing = strokesOf(basePdf, "#7c8589"), baseBubble = strokesOf(basePdf, "#7c868e");
    ok("the default sheet draws door swings and grid bubbles in their own inks", baseSwing > 0 && baseBubble > 0, `swings ${baseSwing}, bubbles ${baseBubble}`);
    await shot(page, vp.name, "01-sheets-before.png", "Drawing sheets before any plot style is declared");

    // 2. Open Plot styles: ten rows, text has a colour only, fields are big enough to touch.
    await openPanel(page);
    ok("ten kinds of mark are listed", (await panel(page).locator("li[data-plot-role]").count()) === 10);
    ok("the text row has a colour box and no weight box", (await panel(page).locator('li[data-plot-role="text"] input').count()) === 1);
    const box = await panel(page).boundingBox();
    ok("the panel fits inside the screen width", box && box.x >= 0 && box.x + box.width <= vp.width + 1, JSON.stringify(box));
    const heights = await panel(page).locator("li input").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
    ok("every field is at least 40 px tall (touch size)", Math.min(...heights) >= 40, "min " + Math.min(...heights));

    // 3. Declare four styles with the keyboard.
    for (const d of DECLARE) {
      await typeInto(page, `${NAMES[d.role]} colour`, d.typedColour);
      if (d.weight) await typeInto(page, `${NAMES[d.role]} line weight in millimetres`, d.weight);
    }
    const saved = (await stored(page)).plotStyles;
    ok("the four declared styles are saved in the design", JSON.stringify(saved) === JSON.stringify({ wall: { colour: "#112233", weightMm: 0.5 }, hatch: { colour: "#445566", weightMm: 0.09 }, dimension: { colour: "#aa1100", weightMm: 0.18 }, text: { colour: "#005588" } }), JSON.stringify(saved));
    ok("a colour typed without its hash is completed", (await valueOf(page, "Cut outlines colour")) === "#112233");
    ok("the row that was just saved says so", /Saved/.test(await rowMessage(page, "text")), await rowMessage(page, "text"));

    // 4. The paper preview draws the declared styles: 0.5 mm at 1:50 is 25 drawing units, 0.09 mm is 4.5, 0.18 mm is 9.
    const ink = await previewInk(page);
    ok("the preview strokes cut outlines in #112233 at 0.5 mm on paper", inPreview(ink, "#112233", 0.5 * SCALE) > 0, JSON.stringify(Object.keys(ink.strokes).filter((k) => k.startsWith("#1122"))));
    ok("the preview strokes hatching in #445566 at 0.09 mm", inPreview(ink, "#445566", 0.09 * SCALE) > 0);
    ok("the preview strokes dimensions in #aa1100 at 0.18 mm", inPreview(ink, "#aa1100", 0.18 * SCALE) > 0);
    ok("the preview writes text in #005588", (ink.fills["#005588"] ?? 0) > 0);
    ok("no cut outline is left in the default ink", !Object.keys(ink.strokes).some((k) => k.startsWith("#424952")));
    await scrollClear(page, panel(page).locator("summary"), "top");
    ok("the Plot styles heading and its first rows are clear of the header for the capture", await fullyClear(panel(page).locator("summary")) && await fullyClear(panel(page).locator('li[data-plot-role="wall"]')));
    await shot(page, vp.name, "02a-plot-styles-top.png", "the top of the Plot styles panel with cut outlines, hatching and dimensions declared");
    await scrollClear(page, panel(page).locator(".arch-sheet-actions").last(), "bottom");
    ok("the Text row and Reset all are clear of the bottom bar for the capture", await fullyClear(panel(page).locator('li[data-plot-role="text"]')) && await fullyClear(panel(page).locator(".arch-sheet-actions").last()));
    await shot(page, vp.name, "02b-plot-styles-bottom.png", "the bottom of the Plot styles panel: text declared, Reset all");
    await scrollClear(page, page.locator("svg.arch-paper").first(), "top");
    ok("the top of the paper preview is clear of the header for the capture", await (async () => { const c = await clearance(page.locator("svg.arch-paper").first()); return c.top >= c.visibleTop - 1 && c.seen[0]; })());
    await shot(page, vp.name, "03-paper-preview-declared.png", "the paper preview drawn with the declared styles");

    // 5. The exported PDF carries them: a declared 0.5 mm line is 1.417 pt, wider than the old 0.9 pt ceiling.
    const bytes = await exportPdf(page), pdf = marksOfPdf(bytes);
    savePdf(vp, "export-declared.pdf", bytes);
    const wallPdf = strokesOf(pdf, "#112233", 0.5 * MM), hatchPdf = strokesOf(pdf, "#445566", 0.09 * MM), dimPdf = strokesOf(pdf, "#aa1100", 0.18 * MM);
    ok("the PDF draws every previewed cut outline in #112233 at 0.5 mm (1.417 pt)", wallPdf > 0 && wallPdf >= inPreview(ink, "#112233", 25), `pdf ${wallPdf}, preview ${inPreview(ink, "#112233", 25)}`);
    ok("the PDF draws every previewed hatch line in #445566 at 0.09 mm", hatchPdf > 0 && hatchPdf >= inPreview(ink, "#445566", 4.5), `pdf ${hatchPdf}, preview ${inPreview(ink, "#445566", 4.5)}`);
    ok("the PDF draws every previewed dimension line in #aa1100 at 0.18 mm", dimPdf > 0 && dimPdf >= inPreview(ink, "#aa1100", 9), `pdf ${dimPdf}, preview ${inPreview(ink, "#aa1100", 9)}`);
    ok("the PDF writes text in #005588", pdf.texts.filter((t) => hexOf(t.fill) === "#005588").length >= (ink.fills["#005588"] ?? 0) && (ink.fills["#005588"] ?? 0) > 0);
    ok("kinds of mark that were not declared are drawn exactly as before", strokesOf(pdf, "#7c8589") === baseSwing && strokesOf(pdf, "#7c868e") === baseBubble, `swings ${strokesOf(pdf, "#7c8589")}/${baseSwing}, bubbles ${strokesOf(pdf, "#7c868e")}/${baseBubble}`);
    const plotted = await boot(browser, vp, baseUrl, []);
    await openDrawing(plotted.page, "export-declared.pdf", "application/pdf", bytes, 6000);
    await shot(plotted.page, vp.name, "06-pdf-as-plotted.png", "the exported PDF opened in the app's own drawing viewer");
    await plotted.context.close();
    const keywords = (await PDFDocument.load(bytes)).getKeywords() ?? "";
    ok("the PDF names the declared table in its keywords", ["plotstyle:wall:#112233:0.5mm", "plotstyle:hatch:#445566:0.09mm", "plotstyle:dimension:#aa1100:0.18mm", "plotstyle:text:#005588"].every((t) => keywords.includes(t)), keywords);

    // 6. A value that cannot be a style says why and saves nothing.
    const before = JSON.stringify((await stored(page)).plotStyles);
    await typeInto(page, "Cut outlines colour", "red");
    ok("a colour that is not six hex digits is refused with a reason", /six hex digits/.test(await rowMessage(page, "wall")), await rowMessage(page, "wall"));
    ok("the box that was refused is marked invalid", (await page.getByLabel("Cut outlines colour", { exact: true }).getAttribute("aria-invalid")) === "true");
    await scrollClear(page, panel(page).locator('li[data-plot-role="wall"]'), "top");
    ok("the refusal is on screen, clear of the header, beside the box that caused it", await fullyClear(panel(page).locator('li[data-plot-role="wall"] .arch-plot-message')) && await fullyClear(page.getByLabel("Cut outlines colour", { exact: true })), JSON.stringify(await clearance(panel(page).locator('li[data-plot-role="wall"] .arch-plot-message'))));
    await shot(page, vp.name, "04-invalid-colour.png", "the refusal of a colour typed as the word red, in the row that caused it");
    await page.keyboard.press("Escape");
    ok("Escape puts the stored colour back in the box and clears the refusal", (await valueOf(page, "Cut outlines colour")) === "#112233" && (await rowMessage(page, "wall")) === "");
    await typeInto(page, "Cut outlines line weight in millimetres", "5");
    ok("a weight outside 0.05 to 2 mm is refused with a reason", /between 0.05 and 2 mm/.test(await rowMessage(page, "wall")), await rowMessage(page, "wall"));
    await page.keyboard.press("Escape");
    ok("the refused values saved nothing", JSON.stringify((await stored(page)).plotStyles) === before);

    // 7. Reload: the styles are still there, in the boxes and on the preview.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200);
    await goToSheets(page, { load: false }); await openPanel(page);
    ok("after a reload the boxes show the saved styles", (await valueOf(page, "Cut outlines colour")) === "#112233" && (await valueOf(page, "Cut outlines line weight in millimetres")) === "0.5" && (await valueOf(page, "Text colour")) === "#005588");
    const reloaded = await previewInk(page);
    ok("after a reload the preview still draws them", inPreview(reloaded, "#112233", 25) === inPreview(ink, "#112233", 25) && inPreview(reloaded, "#112233", 25) > 0);
    await scrollClear(page, panel(page).locator("summary"), "top");
    ok("the reloaded panel's heading is clear of the header for the capture", await fullyClear(panel(page).locator("summary")));
    await shot(page, vp.name, "05-after-reload.png", "the top of the Plot styles panel after a reload");

    // 8. Undo names the change and reverses one step; Redo brings it back.
    await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(900);
    const undo = page.getByRole("button", { name: /^Undo:/ });
    ok("the Undo button names the change", (await undo.getAttribute("aria-label")) === "Undo: change plot styles", await undo.getAttribute("aria-label"));
    await undo.click(); await page.waitForTimeout(800);
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1000); await openPanel(page);
    ok("one Undo removed the last step (the text colour) and kept the others", (await valueOf(page, "Text colour")) === "" && (await valueOf(page, "Dimensions colour")) === "#aa1100" && ((await previewInk(page)).fills["#005588"] ?? 0) === 0);
    await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(900);
    const redo = page.getByRole("button", { name: /^Redo:/ });
    ok("the Redo button names the change", (await redo.getAttribute("aria-label")) === "Redo: change plot styles", await redo.getAttribute("aria-label"));
    await redo.click(); await page.waitForTimeout(800);
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1000); await openPanel(page);
    ok("Redo brought the text colour back", (await valueOf(page, "Text colour")) === "#005588");

    // 9. Reset one row, then all: back to the default sheet, exactly as it was.
    await page.getByRole("button", { name: "Reset Cut outlines to default", exact: true }).click(); await page.waitForTimeout(700);
    const afterOne = await previewInk(page);
    ok("resetting one row returns only that row to the default", (await stored(page)).plotStyles.wall === undefined && (await stored(page)).plotStyles.hatch !== undefined && inPreview(afterOne, "#112233", 25) === 0 && inPreview(afterOne, "#445566", 4.5) > 0);
    await page.getByRole("button", { name: "Reset all plot styles", exact: true }).click(); await page.waitForTimeout(700);
    const afterAll = await previewInk(page);
    ok("resetting all removes the table from the saved design", (await stored(page)).plotStyles === undefined);
    ok("the preview is back to the default sheet, mark for mark", JSON.stringify(afterAll) === JSON.stringify(baseInk));
    const resetPdf = marksOfPdf(await exportPdf(page));
    ok("the PDF is back to the default sheet", strokesOf(resetPdf, "#424952") === strokesOf(basePdf, "#424952") && strokesOf(resetPdf, "#424952") > 0);

    ok("no browser errors", errors.length === 0, errors.join(" | "));
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors });
    console.log(`[${vp.name}] ${checks.length} checks passed`);
    return null;
  } catch (error) {
    const failedAt = checks.at(-1)?.ok === false ? checks.at(-1).name : "a step before the next check";
    if (red) {
      await shot(page, vp.name, "red-paper-preview.png", "the paper preview in the red run", page.locator("svg.arch-paper").first()).catch(() => {});
      evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, redFailure: clean(error instanceof Error ? error.message : error), failedAt });
      console.log(`[${vp.name}] RED as expected, failed at: ${failedAt}`);
      return failedAt;
    }
    await shot(page, vp.name, "failure.png", "the page at the check that failed").catch(() => {});
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, failure: clean(error instanceof Error ? error.message : error) });
    throw error;
  } finally {
    await context.close();
  }
}

const evidence = makeEvidence({ schema: "xray.c13.plot-styles/v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
let browser, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  const reds = [];
  for (const vp of runViewports) reds.push(await journey(browser, vp, evidence, shot));
  if (red) {
    assert.ok(reds.every(Boolean), "the red run must fail a check at every viewport; it did not at: " + runViewports.filter((_, i) => !reds[i]).map((v) => v.name).join(", "));
    evidence.redFailures = runViewports.map((v, i) => ({ viewport: v.name, failedAt: reds[i] }));
  }
} catch (error) {
  failure = error;
  console.error(clean(error instanceof Error ? error.message : error));
  process.exitCode = 1;
} finally {
  await browser?.close();
  finish(evidence, resultPath, failure);
  console.log((red ? "C-13 RED RUN " : "C-13 GREEN RUN ") + evidence.result);
}
