// Unicode PDF font, browser journey. Two scenarios, each in its own browser context from a freshly loaded demonstration:
//   title  a person types a design name, an address, a level name, a drawing revision and a sheet number holding the macron letters of a Maori place name and a check mark: the paper preview shows what was
//          typed; "Export sheet as PDF" makes a PDF; the PDF prints every one of them as typed (it used to print a question mark for each)
//   issue  a sheet name, a drawing revision, an issue purpose, a checker name and declared limitations holding the same: "Export issue PDF" makes the issue-set PDF, whose register page and sign-off note
//          print them as typed; the issue is then opened from the issue history and "Export issued PDF" recreates the issued sheet, whose stamp and sign-off line print them as typed too
// Headless Chromium at desktop 1280x800 and tablet 834x1112. Clicks are real pointer events and typing is real keyboard input (a character that is not on a US keyboard is inserted the way an input
// method inserts it). Each exported PDF is read back two ways that do not share code with the exporter: pdf.js reads the text and pdf-lib lists the fonts; and pdf.js DRAWS the part of the page that holds
// the typed text into a capture, which is inspected by eye, so the glyphs themselves are seen and not only a text layer.
//
//   node --experimental-strip-types unicode-pdf.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node --experimental-strip-types unicode-pdf.mjs [http://127.0.0.1:8127/] --expect-red  against the previous sheets.ts and issuedDrawingPdf.ts: every scenario must fail at every viewport
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
import { boot, clean, finish, makeEvidence, repoRootOf, sha, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["title", "issue"];
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "unicode-pdf.red.json" : "unicode-pdf.json");
const runsDir = red ? "runs-red" : "runs";
const SOURCE_PATHS = ["src/studio/architect/sheets.ts", "src/studio/architect/issuedDrawingPdf.ts", "src/studio/architect/pdfText.ts", "src/studio/architect/pdfFonts.ts", "src/studio/architect/ArchitectSheets.tsx"];
const reader = await import(pathToFileURL(join(repoRoot, "src/studio/architect/pdfTestReader.ts")).href);

// The characters are built from code points so that this file stays plain ASCII.
const TICK = String.fromCharCode(0x2713), O_MACRON = String.fromCharCode(0x14c), A_MACRON = String.fromCharCode(0x101);
const NAME = `${O_MACRON}t${A_MACRON}huhu Studio ${TICK}`, ADDRESS = `12 M${A_MACRON}ngere Bridge Rd, ${O_MACRON}tara`, LEVEL = `T${A_MACRON}maki ground ${TICK}`, REVISION = `B${TICK}`, NUMBER = `A${TICK}1`;
const SHEET_NAME = `${O_MACRON}tara ${TICK} plan`, PURPOSE = `Tender ${TICK}`, CHECKER = `Mere ${O_MACRON}t${A_MACRON}ne`, LIMITS = `Plans of ${O_MACRON}t${A_MACRON}huhu only ${TICK}`;

/** Text for the record in plain ASCII: a character outside it is written as its code point, so a macron letter is U+014C and not a question mark. */
const show = (text) => String(text ?? "").replace(/[^ -~]/g, (c) => "U+" + c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0"));

// ---- PDFs --------------------------------------------------------------------------------------------------------------------------------------
const pageCount = async (bytes) => (await PDFDocument.load(bytes)).getPageCount();
const runsOf = async (bytes, pageIndex = 0) => (await reader.pdfTextRuns(bytes, pageIndex)).map((r) => r.text);

// ---- the page ----------------------------------------------------------------------------------------------------------------------------------
const tools = (page, view, errors) => {
  const paper = page.locator("svg.arch-paper").first();
  const t = {
    paper,
    alerts: async () => (await page.locator("[role=alert]").allInnerTexts()).join(" | "),
    /** Click into a field, replace what is there with real key presses, and leave it with Tab so the field commits. */
    async typeInto(locator, text) {
      await locator.scrollIntoViewIfNeeded(); await locator.click();
      await page.keyboard.press("Control+A"); await page.keyboard.press("Delete");
      if (text) await page.keyboard.type(text, { delay: 15 });
      await page.keyboard.press("Tab"); await page.waitForTimeout(500);
    },
    async openWorkspace() {
      await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(3500);
    },
    async goToStudio() { await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(800); },
    async goToSheets() { await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1500); },
    async addSheet() { await page.getByRole("button", { name: "Add drawing sheet", exact: true }).click(); await page.waitForTimeout(900); },
    /** The PDF the button downloads, or null if none arrives within `ms` (an export that fails raises an error in the app instead). */
    async tryDownload(button, ms = 25000) {
      const waiting = page.waitForEvent("download", { timeout: ms }).catch(() => null);
      await button.click();
      const d = await waiting;
      return d ? readFileSync(await d.path()) : null;
    },
    /** Every text of the paper preview. */
    paperTexts: () => paper.evaluate((svg) => [...svg.querySelectorAll("text")].map((x) => x.textContent.trim()).filter(Boolean)),
    /**
     * Draw parts of one page of a PDF with pdf.js on a canvas in a second tab of the same browser (the app's own server serves pdf.js and the font files) and return the canvas to capture.
     * `regions` are rectangles in points from the page's top-left corner; they are stacked top to bottom in one picture so that a small capture shows every place the typed text is drawn.
     */
    async drawPdfRegions(bytes, pageNumber, regions, scale) {
      const drawn = await view.evaluate(async ({ base64, pageNumber, regions, scale }) => {
        const pdfjs = await import("/node_modules/pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = "/node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs";
        const doc = await pdfjs.getDocument({ data: Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)), standardFontDataUrl: "/pdfjs/standard_fonts/" }).promise;
        const pdfPage = await doc.getPage(pageNumber), viewport = pdfPage.getViewport({ scale });
        const full = document.createElement("canvas"); full.width = Math.ceil(viewport.width); full.height = Math.ceil(viewport.height);
        const context = full.getContext("2d"); context.fillStyle = "#fff"; context.fillRect(0, 0, full.width, full.height);
        await pdfPage.render({ canvasContext: context, viewport }).promise;
        const gap = 6, out = document.createElement("canvas");
        out.width = Math.ceil(Math.max(...regions.map((r) => r.w)) * scale); out.height = Math.ceil(regions.reduce((h, r) => h + r.h * scale + gap, 0));
        const o = out.getContext("2d"); o.fillStyle = "#c9d1d9"; o.fillRect(0, 0, out.width, out.height);
        let y = 0;
        for (const r of regions) { o.fillStyle = "#fff"; o.fillRect(0, y, r.w * scale, r.h * scale); o.drawImage(full, r.x * scale, r.y * scale, r.w * scale, r.h * scale, 0, y, r.w * scale, r.h * scale); y += r.h * scale + gap; }
        document.body.style.margin = "0"; document.body.replaceChildren(out);
        return { pageWidthPt: pdfPage.view[2], pageHeightPt: pdfPage.view[3], picture: [out.width, out.height] };
      }, { base64: Buffer.from(bytes).toString("base64"), pageNumber, regions, scale });
      return { ...drawn, canvas: view.locator("canvas").first() };
    },
    errors,
  };
  return t;
};

const evidence = makeEvidence({ schema: "xray.pdf-unicode-font/v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shotFn = shotWriter({ packageDir, evidence, red, redDir: runsDir });
const shot = (page, run, file, kind, locator) => shotFn(page, run, file, kind, locator);
/** Keep a file a scenario produced (an exported PDF) and record it, with its hash, in the result. */
function keep(vp, name, bytes, kind) {
  const relative = `${runsDir}/${vp.name}/${name}`;
  mkdirSync(join(packageDir, runsDir, vp.name), { recursive: true });
  writeFileSync(join(packageDir, relative), bytes);
  evidence.exports.push({ kind, file: relative, viewport: vp.name, bytes: bytes.length, sha256: sha(bytes) });
}
const SUBSET = /^[A-Z]{6}\+LiberationSans$/;

// ---- the scenarios -----------------------------------------------------------------------------------------------------------------------------
const SCENARIOS = {
  async title({ page, view, t, ok, vp }) {
    await t.openWorkspace();
    await t.goToStudio();
    await t.typeInto(page.getByLabel("Design name", { exact: true }), NAME);
    await t.typeInto(page.getByLabel("Project address", { exact: true }), ADDRESS);
    await t.typeInto(page.getByLabel("Level name", { exact: true }), LEVEL);
    await t.goToSheets();
    await t.typeInto(page.getByLabel("Drawing revision", { exact: true }), REVISION);
    await t.typeInto(page.getByLabel("Sheet number", { exact: true }), NUMBER);
    const onScreen = await t.paperTexts();
    ok("the paper preview shows the name, address and level as they were typed, with the macron letters and the check mark", onScreen.includes(NAME) && onScreen.includes(ADDRESS) && onScreen.some((x) => x.includes(LEVEL)), JSON.stringify(onScreen.filter((x) => /huhu|ngere|maki/.test(x))));
    ok("and the sheet number and revision as typed", onScreen.some((x) => x.includes(NUMBER) && x.includes(`REV ${REVISION}`)), JSON.stringify(onScreen.filter((x) => /REV/.test(x))));
    // The title block is at the foot of the paper, below the first screen at desktop size: bring it to the middle of the window before the capture.
    const nameText = t.paper.locator("text", { hasText: NAME }).first();
    await nameText.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(500);
    const box = await nameText.boundingBox(), size = page.viewportSize();
    ok("the title block is in view, clear of the page header and the bars at the foot", box && box.y > 180 && box.y + box.height < size.height - 70, JSON.stringify(box));
    await shot(page, vp.name, "01-title-block-as-typed.png", "the title block and the caption of the plan on the paper preview after a design name, address, level name, sheet number and revision holding macron letters and a check mark were typed: the screen draws them as typed (the address line is too small to read in the capture; its text is checked in the page)");
    const pdf = await t.tryDownload(page.getByRole("button", { name: "Export sheet as PDF" }).first());
    ok("the sheet PDF is exported", Boolean(pdf), await t.alerts());
    keep(vp, "sheet-with-macrons-and-ticks.pdf", pdf, "sheet PDF whose title block holds macron letters and check marks");
    // pdf.js draws the title block of the PDF: the left column (caption, name, address, review line) and the sheet number and revision at the right, stacked.
    const picture = await t.drawPdfRegions(pdf, 1, [{ x: 20, y: 680, w: 420, h: 135 }, { x: 880, y: 733, w: 300, h: 72 }], 3);
    await shot(view, vp.name, "02-exported-sheet-title-block-drawn-by-pdfjs.png", "the title block of the exported sheet PDF drawn by pdf.js on a canvas: the plan caption, the design name, the address and the review line at the top, the sheet number and revision below them (grey strip between)", picture.canvas);
    ok("it is a one-page PDF", (await pageCount(pdf)) === 1);
    const runs = await runsOf(pdf);
    ok("the PDF prints the design name as typed", runs.includes(NAME), JSON.stringify(runs.filter((x) => /huhu/.test(x))));
    ok("it prints the address as typed, with the macron letters", runs.includes(ADDRESS), JSON.stringify(runs.filter((x) => /ngere/.test(x))));
    ok("it prints the sheet number and revision as typed", runs.includes(`${NUMBER} | REV ${REVISION} | A3`), JSON.stringify(runs.filter((x) => /REV/.test(x))));
    ok("it prints the viewport caption with the level name as typed", runs.some((x) => x.includes(`${LEVEL} / 1:`)), JSON.stringify(runs.filter((x) => /1:/.test(x))));
    const fonts = await reader.pdfFontNames(pdf);
    ok("the file names a subset of Liberation Sans for the words and ZapfDingbats for the check marks", fonts.some((n) => SUBSET.test(n)) && fonts.includes("ZapfDingbats"), fonts.join(", "));
  },

  async issue({ page, view, t, ok, vp }) {
    await t.openWorkspace();
    await t.goToSheets();
    await t.addSheet();
    await page.getByLabel("Active drawing sheet", { exact: true }).selectOption({ index: 0 }); await page.waitForTimeout(800);
    await t.typeInto(page.getByLabel("Drawing sheet name", { exact: true }), SHEET_NAME);
    await t.typeInto(page.getByLabel("Drawing revision", { exact: true }), REVISION);
    const details = page.locator("details.arch-issue-set");
    await details.locator("summary").scrollIntoViewIfNeeded();
    if (!(await details.evaluate((d) => d.open))) await details.locator("summary").click();
    await page.waitForTimeout(400);
    await t.typeInto(page.getByLabel("Issue purpose", { exact: true }), PURPOSE);
    await t.typeInto(page.getByLabel("Checked by", { exact: true }), CHECKER);
    await t.typeInto(page.getByLabel("Declared limitations", { exact: true }), LIMITS);
    for (const box of await page.getByRole("checkbox", { name: /^(A|S)-\d+/ }).all()) if (!(await box.isChecked())) await box.check();
    await page.getByRole("button", { name: "Review issue", exact: true }).click(); await page.waitForTimeout(800);
    const summary = details.locator("[data-sign-off]").first();
    ok("the review shows the purpose and the sign-off as they were typed", (await details.innerText()).includes(PURPOSE) && (await summary.innerText()).includes(CHECKER) && (await summary.innerText()).includes(LIMITS), (await summary.innerText()));
    await summary.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    await shot(page, vp.name, "03-issue-review-as-typed.png", "the issue review with a purpose, a checker name and declared limitations holding macron letters and a check mark: the screen shows them as typed");

    // --- the issue-set PDF
    const pdf = await t.tryDownload(page.getByRole("button", { name: "Export issue PDF", exact: true }), 40000);
    ok("the issue-set PDF is exported", Boolean(pdf), await t.alerts());
    keep(vp, "issue-set-with-macrons-and-ticks.pdf", pdf, "issue-set PDF whose register page and sign-off note hold macron letters and a check mark");
    // The register page is A1 portrait (595 x 842 pt): its top lines, the sheet rows, and the sign-off note at the foot.
    const register = await t.drawPdfRegions(pdf, 1, [{ x: 25, y: 25, w: 540, h: 110 }, { x: 25, y: 130, w: 540, h: 85 }, { x: 25, y: 790, w: 540, h: 48 }], 2.2);
    await shot(view, vp.name, "04-issue-register-drawn-by-pdfjs.png", "the register page of the exported issue-set PDF drawn by pdf.js on a canvas: the project name, purpose and revision at the top, the sheet rows below, and the sign-off note at the foot (grey strips between)", register.canvas);
    ok("it has the register page and the two sheets", (await pageCount(pdf)) === 3, String(await pageCount(pdf)));
    const lines = await runsOf(pdf, 0);
    ok("the register page prints the purpose as typed", lines.includes(`Purpose: ${PURPOSE}`), JSON.stringify(lines.filter((x) => /Purpose/.test(x))));
    ok("it lists the sheet by its name as typed", lines.some((x) => x.endsWith(SHEET_NAME)), JSON.stringify(lines.filter((x) => /plan/.test(x))));
    const note = lines.join(" ");
    ok("the sign-off note prints the checker's name and the declared limitations as typed", note.includes(`CHECKED BY: ${CHECKER} (`) && note.includes(LIMITS), JSON.stringify(lines.filter((x) => /CHECKED|Plans|DECLARED/.test(x))));
    const fonts = await reader.pdfFontNames(pdf);
    ok("the file holds a subset of Liberation Sans for each of the three documents it is made of, each under a name of its own, and ZapfDingbats", fonts.filter((n) => SUBSET.test(n)).length === 3 && fonts.includes("ZapfDingbats"), fonts.join(", "));

    // --- the recreated issued sheet: open the issue that was just made from the issue history, then export it
    await page.getByRole("button", { name: "Inspect layout" }).first().scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Inspect layout" }).first().click(); await page.waitForTimeout(1500);
    const issued = await t.tryDownload(page.getByRole("button", { name: "Export issued PDF", exact: true }), 40000);
    ok("the recreated issued sheet is exported from the issue history", Boolean(issued), await t.alerts());
    keep(vp, "recreated-issued-sheet-with-macrons-and-ticks.pdf", issued, "recreated issued sheet whose stamp and sign-off line hold macron letters and a check mark");
    const stamp = await t.drawPdfRegions(issued, 1, [{ x: 0, y: 0, w: 560, h: 26 }, { x: 0, y: 810, w: 560, h: 32 }], 3);
    await shot(view, vp.name, "05-recreated-issued-sheet-drawn-by-pdfjs.png", "the top and the foot of the recreated issued sheet PDF drawn by pdf.js on a canvas: the bold stamp (status, revision, issue date) at the top and the sign-off line at the foot (grey strip between)", stamp.canvas);
    ok("it is a one-page PDF", (await pageCount(issued)) === 1);
    const marks = await runsOf(issued);
    ok("its stamp prints the revision as typed", marks.some((x) => new RegExp(`^HISTORICAL ISSUE \\| Rev ${REVISION} \\| issued \\d{4}-\\d{2}-\\d{2} \\| Recreated from saved issue$`).test(x)), JSON.stringify(marks.filter((x) => /Recreated/.test(x))));
    ok("its sign-off line prints the checker and the limitations as typed", marks.some((x) => x === `Checked by ${CHECKER} (typed, not verified) | Limits: ${LIMITS}`), JSON.stringify(marks.filter((x) => /Checked/.test(x))));
    const issuedFonts = await reader.pdfFontNames(issued);
    ok("the stamp is in the bold face of Liberation Sans and the drawing in the regular face, with ZapfDingbats for the check mark", issuedFonts.some((n) => /^[A-Z]{6}\+LiberationSans-Bold$/.test(n)) && issuedFonts.some((n) => SUBSET.test(n)) && issuedFonts.includes("ZapfDingbats"), issuedFonts.join(", "));
  },
};

// ---- running ----------------------------------------------------------------------------------------------------------------------------------
async function runScenario(browser, vp, name) {
  const errors = [], checks = [];
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  // A second tab on the same server draws PDFs with pdf.js for the captures.
  const view = await context.newPage();
  view.on("pageerror", (error) => errors.push("view: " + error.message));
  await view.goto(new URL("pdfjs/standard_fonts/LICENSE_LIBERATION", baseUrl).href);
  await page.bringToFront();
  const ok = (what, condition, detail = "") => { const shown = clean(show(detail)); checks.push({ name: what, ok: Boolean(condition), detail: shown }); assert.ok(condition, what + (shown ? ": " + shown : "")); };
  const t = tools(page, view, errors);
  try {
    await SCENARIOS[name]({ page, view, t, ok, vp });
    ok("no browser errors", errors.length === 0, errors.join(" | "));
    evidence.runs.push({ name: vp.name, scenario: name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors });
    console.log(`[${vp.name}] ${name}: ${checks.length} checks passed`);
    return null;
  } catch (error) {
    const failedAt = checks.at(-1)?.ok === false ? checks.at(-1).name : "a step before the next check";
    // The error the app raised is in an alert that may be out of view: bring it into view so the capture shows what a person would see.
    await page.locator("[role=alert]").first().evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {}); await page.waitForTimeout(400);
    await shot(page, vp.name, red ? `red-state-${name}.png` : `failure-${name}.png`, "the page at the check that failed, with the alert the app raised in view if there is one").catch(() => {});
    evidence.runs.push({ name: vp.name, scenario: name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, failedAt, failure: clean(error instanceof Error ? error.message : error) });
    if (red) { console.log(`[${vp.name}] ${name}: RED as expected, failed at: ${failedAt}`); return failedAt; }
    throw error;
  } finally {
    await context.close();
  }
}

let browser, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  const reds = [];
  for (const vp of runViewports) for (const name of scenarios) reds.push({ vp: vp.name, name, failedAt: await runScenario(browser, vp, name) });
  if (red) {
    const green = reds.filter((r) => !r.failedAt);
    assert.ok(!green.length, "the red run must fail a check in every scenario at every viewport; it did not in: " + green.map((r) => `${r.vp} ${r.name}`).join(", "));
    evidence.redFailures = reds;
  }
} catch (error) {
  failure = error;
  console.error(clean(error instanceof Error ? error.message : error));
  process.exitCode = 1;
} finally {
  await browser?.close();
  finish(evidence, resultPath, failure);
  console.log((red ? "UNICODE PDF FONT RED RUN " : "UNICODE PDF FONT GREEN RUN ") + evidence.result);
}
