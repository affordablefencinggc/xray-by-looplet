// C-13 review fixes, browser journey. Part A: in Plot styles a refusal belongs to the box that caused it (only that box is marked invalid, and the mark can be seen), and a refused
// text does not stay behind in a box after another save. Part B: a drawing set issued with plot styles declared keeps them: the PDF set names them, and the saved issue, opened later
// from Drawing revisions & history, draws and exports with the issued inks and weights although the live design has since been reset.
// Headless Chromium at desktop 1280x800 and tablet 834x1112; typing and clicking are real keyboard and pointer events.
//
//   node c13-issue-styles.mjs [http://127.0.0.1:8127/]                       green run: every check must hold
//   node c13-issue-styles.mjs [http://127.0.0.1:8127/] --expect-red=panel     against the previous PlotStylesPanel.tsx and plotStyles.css: every viewport must fail a Part A check
//   node c13-issue-styles.mjs [http://127.0.0.1:8127/] --expect-red=snapshot  against the previous issueHistory.ts, revisionDelta.ts and sheets.ts: every viewport must fail a Part B check
//   node c13-issue-styles.mjs [http://127.0.0.1:8127/] --expect-red=history   against the previous issueHistory.ts and revisionDelta.ts only (the issue-set keywords stay fixed): the failure moves to the saved issue itself
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { hexOf, marksOfPdf } from "../../2026-10-27-c13-plot-styles/browser/pdf-marks.mjs";

const redArg = process.argv.find((a) => a.startsWith("--expect-red"));
const red = Boolean(redArg), variant = redArg?.split("=")[1] ?? "";
if (red) assert.ok(["panel", "snapshot", "history"].includes(variant), "--expect-red needs =panel, =snapshot or =history");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? `c13-issue-styles.red-${variant}.json` : "c13-issue-styles.json");
const MM = 72 / 25.4, SCALE = 50;
const SOURCE_PATHS = ["src/studio/architect/issueHistory.ts", "src/studio/architect/revisionDelta.ts", "src/studio/architect/sheets.ts", "src/studio/architect/PlotStylesPanel.tsx", "src/studio/architect/plotStyles.css", "src/studio/architect/ArchitectSheets.tsx", "src/studio/architect/issuedDrawing.ts"];
const REFUSED_BORDER = "rgb(140, 47, 31)"; // #8c2f1f, the colour of a refused box

// ---- page helpers (the same approach as the C-13 plot-styles journey) --------------------------------------------------------------------------------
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
const valueOf = (page, label) => page.getByLabel(label, { exact: true }).inputValue();
const invalidOf = (page, label) => page.getByLabel(label, { exact: true }).getAttribute("aria-invalid");
const borderOf = (page, label) => page.getByLabel(label, { exact: true }).evaluate((el) => getComputedStyle(el).borderTopColor);
const clearance = (locator) => locator.evaluate((el) => {
  let top = 0, bottom = innerHeight;
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p === document.body || p === document.documentElement) continue;
    if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowY)) { const r = p.getBoundingClientRect(); top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); }
  }
  const bars = [...document.querySelectorAll("body *")].filter((e) => { const p = getComputedStyle(e).position; return p === "sticky" || p === "fixed"; }).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 200 && r.height > 8);
  top = Math.max(top, ...bars.filter((b) => b.top <= 4).map((b) => b.bottom));
  bottom = Math.min(bottom, ...bars.filter((b) => b.top > innerHeight * 0.5).map((b) => b.top));
  const r = el.getBoundingClientRect();
  const seen = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 6, r.top + 6], [r.right - 6, r.bottom - 6]].map(([x, y]) => { const hit = document.elementFromPoint(x, y); return Boolean(hit) && (hit === el || el.contains(hit)); });
  return { top: r.top, bottom: r.bottom, visibleTop: top, visibleBottom: bottom, seen };
});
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
async function fullyClear(locator) { const c = await clearance(locator); return c.top >= c.visibleTop - 1 && c.bottom <= c.visibleBottom + 1 && c.seen.every(Boolean); }
/** What the paper preview draws, from the computed style of the elements the browser painted: stroke "#rrggbb|width in drawing units" and text fills. */
const previewInk = (page) => page.evaluate(() => {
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
const inPreview = (ink, hex, widthUnits) => ink.strokes[hex + "|" + widthUnits] ?? 0;
const strokesOf = (marks, hex, widthPt) => marks.inks.filter((i) => i.paint !== "fill" && hexOf(i.stroke) === hex && Math.abs(i.width - widthPt) < 0.01).length;
async function download(page, locator) {
  const [saved] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), locator.click()]);
  return readFileSync(await saved.path());
}
const savePdf = (vp, name, bytes) => { const dir = join(packageDir, red ? `runs-red-${variant}` : "runs", vp.name); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, name), bytes); };
const keywordsOf = async (bytes) => (await PDFDocument.load(bytes)).getKeywords() ?? "";
const TOKENS = ["plotstyle:wall:#112233:0.5mm", "plotstyle:dimension:#aa1100:0.18mm", "plotstyle:text:#005588"];

async function journey(browser, vp, evidence, shot) {
  const errors = [], checks = [];
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const ok = (name, condition, detail = "") => { checks.push({ name, ok: Boolean(condition), detail: clean(detail) }); assert.ok(condition, name + (detail ? ": " + clean(detail) : "")); };
  try {
    // ---- Part A: a refusal belongs to one box --------------------------------------------------------------------------------------------------
    await goToSheets(page, { load: true });
    await openPanel(page);
    await typeInto(page, "Cut outlines colour", "112233");
    await typeInto(page, "Cut outlines line weight in millimetres", "0.5");
    ok("Cut outlines is declared #112233 at 0.5 mm", JSON.stringify((await stored(page)).plotStyles?.wall) === JSON.stringify({ colour: "#112233", weightMm: 0.5 }));

    await typeInto(page, "Cut outlines colour", "red");
    ok("a colour that is not six hex digits is refused with a reason", /six hex digits/.test(await rowMessage(page, "wall")), await rowMessage(page, "wall"));
    ok("only the colour box is marked invalid, not the weight box beside it", (await invalidOf(page, "Cut outlines colour")) === "true" && (await invalidOf(page, "Cut outlines line weight in millimetres")) === null,
      `colour ${await invalidOf(page, "Cut outlines colour")}, weight ${await invalidOf(page, "Cut outlines line weight in millimetres")}`);
    const refusedBorder = await borderOf(page, "Cut outlines colour"), otherBorder = await borderOf(page, "Cut outlines line weight in millimetres");
    ok("the refused box is drawn with the refusal border and its neighbour is not", refusedBorder === REFUSED_BORDER && otherBorder !== REFUSED_BORDER, `refused ${refusedBorder}, neighbour ${otherBorder}`);
    ok("the refused word is still in its box, so it can be corrected", (await valueOf(page, "Cut outlines colour")) === "red");
    await scrollClear(page, panel(page).locator('li[data-plot-role="wall"]'), "top");
    ok("the refused row is clear of the header for the capture", await fullyClear(panel(page).locator('li[data-plot-role="wall"] .arch-plot-message')) && await fullyClear(page.getByLabel("Cut outlines colour", { exact: true })));
    await shot(page, vp.name, "01-refused-colour-marked.png", "the colour box refused as the word red, drawn with the refusal border; the weight box beside it is not marked");

    await typeInto(page, "Cut outlines line weight in millimetres", "5");
    ok("a weight outside 0.05 to 2 mm is refused with a reason", /between 0.05 and 2 mm/.test(await rowMessage(page, "wall")), await rowMessage(page, "wall"));
    ok("now only the weight box is marked, and the earlier refused word has gone from the colour box", (await invalidOf(page, "Cut outlines line weight in millimetres")) === "true" && (await invalidOf(page, "Cut outlines colour")) === null && (await valueOf(page, "Cut outlines colour")) === "#112233",
      `weight ${await invalidOf(page, "Cut outlines line weight in millimetres")}, colour ${await invalidOf(page, "Cut outlines colour")}, colour box "${await valueOf(page, "Cut outlines colour")}"`);

    await typeInto(page, "Cut outlines colour", "445566");
    ok("a valid colour saves and the row says so", /Saved/.test(await rowMessage(page, "wall")) && (await stored(page)).plotStyles.wall.colour === "#445566", await rowMessage(page, "wall"));
    ok("the refused weight is not left behind beside the Saved note: the box shows the stored 0.5 and nothing is marked", (await valueOf(page, "Cut outlines line weight in millimetres")) === "0.5" && (await invalidOf(page, "Cut outlines line weight in millimetres")) === null && (await invalidOf(page, "Cut outlines colour")) === null,
      `weight box "${await valueOf(page, "Cut outlines line weight in millimetres")}"`);
    ok("the stored weight is still 0.5 mm", (await stored(page)).plotStyles.wall.weightMm === 0.5);
    await scrollClear(page, panel(page).locator('li[data-plot-role="wall"]'), "top");
    await shot(page, vp.name, "02-saved-after-refusal.png", "after a valid colour is saved the row says Saved, the weight box shows the stored 0.5 and nothing is marked");

    // ---- Part B: an issue keeps the styles it was made with ------------------------------------------------------------------------------------
    await page.getByRole("button", { name: "Reset all plot styles", exact: true }).click(); await page.waitForTimeout(700);
    await typeInto(page, "Cut outlines colour", "112233");
    await typeInto(page, "Cut outlines line weight in millimetres", "0.5");
    await typeInto(page, "Dimensions colour", "aa1100");
    await typeInto(page, "Dimensions line weight in millimetres", "0.18");
    await typeInto(page, "Text colour", "005588");
    ok("three styles are declared for the issue", JSON.stringify((await stored(page)).plotStyles) === JSON.stringify({ wall: { colour: "#112233", weightMm: 0.5 }, dimension: { colour: "#aa1100", weightMm: 0.18 }, text: { colour: "#005588" } }), JSON.stringify((await stored(page)).plotStyles));
    const liveInk = await previewInk(page);

    await page.locator("details.arch-issue-set > summary").scrollIntoViewIfNeeded();
    if (!(await page.locator("details.arch-issue-set").evaluate((d) => d.open))) await page.locator("details.arch-issue-set > summary").click();
    await page.waitForTimeout(400);
    await page.getByRole("checkbox", { name: /A-101/ }).check();
    await page.getByRole("button", { name: "Review issue", exact: true }).click(); await page.waitForTimeout(600);
    const issuePdf = await download(page, page.getByRole("button", { name: "Export issue PDF", exact: true }));
    savePdf(vp, "issue-set-rev-A.pdf", issuePdf); await page.waitForTimeout(800);
    const issueKeywords = await keywordsOf(issuePdf);
    ok("the issued PDF set names the declared styles in its keywords", TOKENS.every((t) => issueKeywords.includes(t)), issueKeywords);
    const issueMarks = marksOfPdf(issuePdf);
    const issuedWalls = strokesOf(issueMarks, "#112233", 0.5 * MM);
    ok("the issued PDF set draws the cut outlines in #112233 at 0.5 mm (1.417 pt), as the live preview did", issuedWalls > 0 && issuedWalls >= inPreview(liveInk, "#112233", 0.5 * SCALE), `pdf ${issuedWalls}, preview ${inPreview(liveInk, "#112233", 0.5 * SCALE)}`);
    ok("the issue is recorded with its styles in the saved design", JSON.stringify((await stored(page)).issues?.at(-1)?.snapshot?.plotStyles) === JSON.stringify((await stored(page)).plotStyles), JSON.stringify((await stored(page)).issues?.at(-1)?.snapshot?.plotStyles));

    // The live design is then reset: only the saved issue still knows the styles.
    await openPanel(page);
    await page.getByRole("button", { name: "Reset all plot styles", exact: true }).click(); await page.waitForTimeout(700);
    ok("the live design no longer declares any style", (await stored(page)).plotStyles === undefined);
    const resetInk = await previewInk(page);
    ok("the live preview is back to the default inks", inPreview(resetInk, "#112233", 25) === 0 && Object.keys(resetInk.strokes).some((k) => k.startsWith("#424952")));

    const history = page.getByText("Drawing revisions & history", { exact: false }).first();
    await history.scrollIntoViewIfNeeded();
    if (!(await page.getByRole("button", { name: "Inspect layout", exact: true }).first().isVisible().catch(() => false))) await history.click();
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Inspect layout", exact: true }).first().click(); await page.waitForTimeout(900);
    ok("the saved issue opens as a historical sheet", /HISTORICAL ISSUE|SUPERSEDED REVISION/.test(await page.locator(".arch-superseded-banner").innerText().catch(() => "")));
    const issuedInk = await previewInk(page);
    ok("the historical preview draws the cut outlines in the issued #112233 at 0.5 mm although the live design has none", inPreview(issuedInk, "#112233", 0.5 * SCALE) > 0, JSON.stringify(Object.keys(issuedInk.strokes).filter((k) => k.startsWith("#1122"))));
    ok("it draws the dimension lines in #aa1100 and the text in #005588", inPreview(issuedInk, "#aa1100", 0.18 * SCALE) > 0 && (issuedInk.fills["#005588"] ?? 0) > 0);
    ok("it draws no cut outline in the default ink", !Object.keys(issuedInk.strokes).some((k) => k.startsWith("#424952")));
    await scrollClear(page, page.locator("svg.arch-paper").first(), "top");
    ok("the top of the historical paper preview is clear of the header for the capture", await (async () => { const c = await clearance(page.locator("svg.arch-paper").first()); return c.top >= c.visibleTop - 1 && c.seen[0]; })());
    await shot(page, vp.name, "03-issued-preview-keeps-styles.png", "the saved issue opened after the live styles were reset: its walls are still drawn in the issued ink");

    const issuedPdf = await download(page, page.getByRole("button", { name: "Export issued PDF", exact: true }));
    savePdf(vp, "issued-drawing-recreated.pdf", issuedPdf);
    const issuedMarks = marksOfPdf(issuedPdf);
    ok("the recreated issued PDF draws the cut outlines in #112233 at 0.5 mm, the dimension lines in #aa1100 and the text in #005588", strokesOf(issuedMarks, "#112233", 0.5 * MM) > 0 && strokesOf(issuedMarks, "#aa1100", 0.18 * MM) > 0 && issuedMarks.texts.some((t) => hexOf(t.fill) === "#005588"));
    const issuedKeywords = await keywordsOf(issuedPdf);
    ok("it names the issued styles in its keywords", TOKENS.every((t) => issuedKeywords.includes(t)), issuedKeywords);
    ok("the recreated PDF has the same number of issued-ink cut outlines as the set that was issued", strokesOf(issuedMarks, "#112233", 0.5 * MM) === issuedWalls, `${strokesOf(issuedMarks, "#112233", 0.5 * MM)} vs ${issuedWalls}`);

    await page.getByRole("button", { name: "Return to live design", exact: true }).click(); await page.waitForTimeout(700);
    ok("back on the live design the preview is still the default", inPreview(await previewInk(page), "#112233", 25) === 0);

    ok("no browser errors", errors.length === 0, errors.join(" | "));
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors });
    console.log(`[${vp.name}] ${checks.length} checks passed`);
    return null;
  } catch (error) {
    const failedAt = checks.at(-1)?.ok === false ? checks.at(-1).name : "a step before the next check";
    await shot(page, vp.name, red ? "red-state.png" : "failure.png", "the page at the check that failed").catch(() => {});
    const record = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, failedAt, failure: clean(error instanceof Error ? error.message : error) };
    evidence.runs.push(record);
    if (red) { console.log(`[${vp.name}] RED as expected, failed at: ${failedAt}`); return failedAt; }
    throw error;
  } finally {
    await context.close();
  }
}
const evidence = makeEvidence({ schema: "xray.c13.issue-styles/v1", baseUrl, mode: red ? `expect-red-${variant}` : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shotFn = shotWriter({ packageDir, evidence, red, redDir: `runs-red-${variant}` });
const shot = (page, run, file, kind) => shotFn(page, run, file, kind);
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
  console.log((red ? `C-13 ISSUE-STYLES RED RUN (${variant}) ` : "C-13 ISSUE-STYLES GREEN RUN ") + evidence.result);
}
