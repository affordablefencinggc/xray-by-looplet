// PDF font in the other writers, browser journey. Three scenarios, each in its own browser context from a freshly loaded app:
//   quote   a person imports a price sheet whose description holds macron letters and an en dash, prices a line, and types a business name, a customer (macron letters and a check mark), a site address and a
//           note (curly quotes, an en dash and a line break) into the quote form: "Download draft quote PDF" makes the PDF, which prints every one of them as typed (it printed a question mark for each
//           macron and each check mark, and turned the quotes and the dash into ASCII)
//   issued  the issue set of a sheet is made and the issued sheet is recreated ("Inspect layout", "Export issued PDF") with a checker and limitations that run past the room: the sign-off line is inside the
//           sheet frame, clear of the frame's bottom edge and of the scale bar (it used to sit on the frame line)
//   hvac    the HVAC package PDF of a network whose zones hold a macron and a check mark is made by the writer (not through the app) and drawn
// Headless Chromium at desktop 1280x800 and tablet 834x1112. Clicks are real pointer events and typing is real keyboard input. Each exported PDF is read back with pdf.js (text) and pdf-lib (fonts), and pdf.js
// also DRAWS the part of the page that holds the typed text into a capture, which is inspected by eye.
//
//   node --experimental-strip-types pdf-writers.mjs [http://127.0.0.1:8127/]               green run
//   node --experimental-strip-types pdf-writers.mjs [http://127.0.0.1:8127/] --expect-red  against the previous quotePdf.ts, hvacSchedules.ts and issuedDrawingPdf.ts: every scenario must fail at every viewport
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
const ALL = ["quote", "issued", "hvac"];
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "pdf-writers.red.json" : "pdf-writers.json");
const runsDir = red ? "runs-red" : "runs";
const SOURCE_PATHS = ["src/studio/pricing/quotePdf.ts", "src/studio/industries/hvac/hvacSchedules.ts", "src/studio/architect/issuedDrawingPdf.ts", "src/studio/architect/pdfFonts.ts", "src/studio/pricing/PriceBookPanel.tsx", "src/studio/architect/ArchitectSheets.tsx"];
const architect = (file) => pathToFileURL(join(repoRoot, "src/studio/architect", file)).href;
const reader = await import(architect("pdfTestReader.ts"));
const hvacModule = await import(pathToFileURL(join(repoRoot, "src/studio/industries/hvac/hvacSchedules.ts")).href);

// The characters are built from code points so that this file stays plain ASCII.
const TICK = String.fromCharCode(0x2713), O_MACRON = String.fromCharCode(0x14c), A_MACRON = String.fromCharCode(0x101), EN_DASH = String.fromCharCode(0x2013);
const LEFT_QUOTE = String.fromCharCode(0x201c), RIGHT_QUOTE = String.fromCharCode(0x201d), HAN = String.fromCharCode(0x56fe);
const FROM = `Ng${A_MACRON}i Tahu Fencing`, CUSTOMER = `Wh${A_MACRON}nau ${TICK} Ltd`, SITE = `12 M${A_MACRON}ngere Bridge Rd, ${O_MACRON}tara`;
const DESCRIPTION = `Post ${O_MACRON}tara 100x100 ${EN_DASH} treated`, NOTE_A = `${LEFT_QUOTE}As built${RIGHT_QUOTE} gate ${EN_DASH} left`, NOTE_B = "Second line of the note";
const SHEET_NAME = `${O_MACRON}tara plan`, REVISION = `B${TICK}`, CHECKER = `Mere ${O_MACRON}t${A_MACRON}ne`;
const LIMITS = "Plans of structure, services and fire only; not planning, not survey, not acoustic, not energy, not accessibility, not heritage, not flooding, not bushfire, not geotechnical, not traffic. ".repeat(3).trim().slice(0, 500);

/** Text for the record in plain ASCII: a character outside it is written as its code point, so a macron letter is U+014C and not a question mark. */
const show = (text) => String(text ?? "").replace(/[^ -~]/g, (c) => "U+" + c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0"));
const pageCount = async (bytes) => (await PDFDocument.load(bytes)).getPageCount();

// ---- the page ----------------------------------------------------------------------------------------------------------------------------------
const tools = (page, view, errors) => {
  const t = {
    alerts: async () => (await page.locator("[role=alert]").allInnerTexts()).join(" | "),
    /** Click into a field, replace what is there with real key presses, and leave it with Tab so the field commits. */
    async typeInto(locator, text) {
      await locator.scrollIntoViewIfNeeded(); await locator.click();
      await page.keyboard.press("Control+A"); await page.keyboard.press("Delete");
      if (text) await page.keyboard.type(text, { delay: 12 });
      await page.keyboard.press("Tab"); await page.waitForTimeout(400);
    },
    async openWorkspace() {
      await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(3500);
    },
    async goToSheets() { await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1500); },
    async addSheet() { await page.getByRole("button", { name: "Add drawing sheet", exact: true }).click(); await page.waitForTimeout(900); },
    /** The file the button downloads, or null if none arrives within `ms` (an export that fails raises an error in the app instead). */
    async tryDownload(button, ms = 25000) {
      const waiting = page.waitForEvent("download", { timeout: ms }).catch(() => null);
      await button.click();
      const d = await waiting;
      return d ? readFileSync(await d.path()) : null;
    },
    /** Draw parts of one page of a PDF with pdf.js on a canvas in a second tab (the app's server serves pdf.js and the fonts); regions are rectangles in points from the page's top-left corner, stacked. */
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
        return { pageWidthPt: pdfPage.view[2], pageHeightPt: pdfPage.view[3] };
      }, { base64: Buffer.from(bytes).toString("base64"), pageNumber, regions, scale });
      return { ...drawn, canvas: view.locator("canvas").first() };
    },
    errors,
  };
  return t;
};

const evidence = makeEvidence({ schema: "xray.pdf-font-writers/v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shotFn = shotWriter({ packageDir, evidence, red, redDir: runsDir });
const shot = (page, run, file, kind, locator) => shotFn(page, run, file, kind, locator);
/** Keep a file a scenario produced (an exported PDF) and record it, with its hash, in the result. */
function keep(vp, name, bytes, kind) {
  const relative = `${runsDir}/${vp.name}/${name}`;
  mkdirSync(join(packageDir, runsDir, vp.name), { recursive: true });
  writeFileSync(join(packageDir, relative), bytes);
  evidence.exports.push({ kind, file: relative, viewport: vp.name, bytes: bytes.length, sha256: sha(bytes) });
}
const SUBSET = /^[A-Z]{6}\+LiberationSans$/, SUBSET_BOLD = /^[A-Z]{6}\+LiberationSans-Bold$/;
const MM = 72 / 25.4;

// ---- the scenarios -----------------------------------------------------------------------------------------------------------------------------
const SCENARIOS = {
  async quote({ page, view, t, ok, vp }) {
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
    await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
    await page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60000 });
    const section = page.locator('section[aria-label="Project price books"]');
    // A price sheet the way a supplier sends one: comma separated, one rate with a macron and an en dash in its description.
    const csv = `Code,Description,Unit,Rate\nQA-1,${DESCRIPTION},ea,18.50\nQA-2,Paling 150x12x1800mm,ea,3.00\n`;
    await section.getByRole("button", { name: "Import price sheet" }).click();
    await section.locator('input[aria-label="Supplier price file"]').setInputFiles({ name: "rates.csv", mimeType: "text/csv", buffer: Buffer.from(csv, "utf8") });
    await page.waitForTimeout(600);
    await section.getByLabel("Price book name", { exact: true }).fill("QA macron rates");
    await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
    await section.getByLabel("Currency code", { exact: true }).fill("AUD");
    await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
    await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
    await section.getByLabel("Effective date", { exact: true }).fill("2026-10-29");
    await section.getByLabel("Source reference", { exact: true }).fill("Synthetic font fixture");
    await section.getByRole("button", { name: "Review import" }).click(); await page.waitForTimeout(500);
    await section.getByRole("button", { name: "Save reviewed price book" }).click(); await page.waitForTimeout(900);
    await section.getByRole("button", { name: /^Library/ }).click(); await page.waitForTimeout(300);
    const card = section.locator("article", { hasText: "QA macron rates" });
    await card.getByText(/^Browse 2 rates/).click(); await page.waitForTimeout(250);
    await card.getByRole("button", { name: "Use rate" }).first().click(); await page.waitForTimeout(400);
    await section.getByLabel("Quantity (ea)", { exact: true }).fill("3"); await page.waitForTimeout(300);
    await section.getByRole("button", { name: "Add reviewed priced line" }).click(); await page.waitForTimeout(800);
    await section.getByRole("button", { name: /Priced worksheet/ }).click(); await page.waitForTimeout(500);
    await section.getByText("Prepare a draft quote PDF").click(); await page.waitForTimeout(300);
    await t.typeInto(section.getByLabel("Quote from", { exact: true }), FROM);
    await t.typeInto(section.getByLabel("Quote customer", { exact: true }), CUSTOMER);
    await t.typeInto(section.getByLabel("Quote reference", { exact: true }), "Q-FONT-1");
    await t.typeInto(section.getByLabel("Quote site address", { exact: true }), SITE);
    const notes = section.getByLabel("Quote notes", { exact: true });
    await notes.scrollIntoViewIfNeeded(); await notes.click(); await page.keyboard.type(NOTE_A, { delay: 12 }); await page.keyboard.press("Enter"); await page.keyboard.type(NOTE_B, { delay: 12 }); await page.keyboard.press("Tab"); await page.waitForTimeout(400);
    ok("the quote form holds what was typed", (await section.getByLabel("Quote customer", { exact: true }).inputValue()) === CUSTOMER && (await section.getByLabel("Quote site address", { exact: true }).inputValue()) === SITE, show(await section.getByLabel("Quote customer", { exact: true }).inputValue()));
    await section.getByLabel("Quote customer", { exact: true }).scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    await shot(page, vp.name, "01-quote-form-as-typed.png", "the draft quote form with a business name, customer, site address and note holding macron letters, a check mark, curly quotes and an en dash: the screen shows them as typed");
    const pdf = await t.tryDownload(section.getByRole("button", { name: "Download draft quote PDF" }));
    ok("the draft quote PDF is downloaded", Boolean(pdf), await t.alerts());
    keep(vp, "draft-quote-with-macrons.pdf", pdf, "draft quote PDF whose customer, site, business name, description and note hold macron letters and a check mark");
    const lines = await reader.pdfAllTextRuns(pdf), text = lines.map((r) => r.text).join(" ").replace(/\s+/g, " ");
    const top = (name) => { const run = lines.find((r) => r.text.includes(name)); return run ? 841.89 - run.y : 100; };
    // pdf.js draws the heading block (business name, customer, site) and the first line of the table, and the note.
    const picture = await t.drawPdfRegions(pdf, 1, [{ x: 40, y: 28, w: 515, h: 165 }, { x: 40, y: top("Post") - 15, w: 515, h: 40 }, { x: 40, y: top("As built") - 28, w: 515, h: 46 }], 2);
    await shot(view, vp.name, "02-quote-pdf-drawn-by-pdfjs.png", "the draft quote PDF drawn by pdf.js on a canvas, three regions stacked with a grey strip between: the business name, customer, site and reference at the top; the first priced line; the note", picture.canvas);
    ok("the PDF prints the business name as typed", text.includes(FROM), show(text.slice(0, 160)));
    ok("it prints the customer as typed, with the macron letter and the check mark", text.includes(CUSTOMER), show(text.slice(0, 260)));
    ok("it prints the site address as typed", text.includes(SITE));
    ok("it prints the line description as imported, with the macron letter and the en dash", text.includes(`${DESCRIPTION} (QA-1)`), show(text.slice(200, 420)));
    ok("it prints the note as typed, the curly quotes and the en dash kept and the line break a space", text.includes(`${NOTE_A} ${NOTE_B}`), show(text.slice(text.indexOf("Notes"), text.indexOf("Notes") + 120)));
    const fonts = await reader.pdfFontNames(pdf);
    ok("the file names both faces of Liberation Sans and ZapfDingbats for the check mark", fonts.some((n) => SUBSET.test(n)) && fonts.some((n) => SUBSET_BOLD.test(n)) && fonts.includes("ZapfDingbats"), fonts.join(", "));
  },

  async issued({ page, view, t, ok, vp }) {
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
    await t.typeInto(page.getByLabel("Issue purpose", { exact: true }), "Tender");
    await t.typeInto(page.getByLabel("Checked by", { exact: true }), CHECKER);
    await t.typeInto(page.getByLabel("Declared limitations", { exact: true }), LIMITS);
    for (const box of await page.getByRole("checkbox", { name: /^(A|S)-\d+/ }).all()) if (!(await box.isChecked())) await box.check();
    await page.getByRole("button", { name: "Review issue", exact: true }).click(); await page.waitForTimeout(800);
    const pdf = await t.tryDownload(page.getByRole("button", { name: "Export issue PDF", exact: true }), 40000);
    ok("the issue-set PDF is exported (this records the issue)", Boolean(pdf), await t.alerts());
    await page.getByRole("button", { name: "Inspect layout" }).first().scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Inspect layout" }).first().click(); await page.waitForTimeout(1500);
    const issued = await t.tryDownload(page.getByRole("button", { name: "Export issued PDF", exact: true }), 40000);
    ok("the recreated issued sheet is exported", Boolean(issued), await t.alerts());
    keep(vp, "recreated-issued-sheet-long-sign-off.pdf", issued, "recreated issued sheet whose checker and limitations run past the room for the sign-off line");
    const runs = await reader.pdfTextRuns(issued), signOff = runs.find((r) => r.text.startsWith("Checked by")), scale = runs.find((r) => /5 m \/ 1:/.test(r.text));
    // pdf.js draws the foot of the sheet: the sign-off line, the frame's bottom edge and the title block's scale bar.
    const foot = await t.drawPdfRegions(issued, 1, [{ x: 0, y: 700, w: 640, h: 142 }, { x: 660, y: 752, w: 530, h: 90 }], 2);
    await shot(view, vp.name, "03-recreated-sheet-foot-drawn-by-pdfjs.png", "the foot of the recreated issued sheet drawn by pdf.js, two regions stacked: the left foot (title block text, the sign-off line and the sheet frame's bottom edge) and the right foot (scale bar, bar label and north arrow)", foot.canvas);
    ok("the sign-off line is on the sheet", Boolean(signOff && scale), JSON.stringify(runs.filter((r) => /Checked|5 m/.test(r.text)).map((r) => r.text.slice(0, 40))));
    ok("it is 10 mm up, inside the frame and clear of the frame's bottom edge at 8 mm", Math.abs(signOff.y - 10 * MM) < 0.1, String((signOff.y / MM).toFixed(2)));
    const bold = await (await import(architect("pdfFonts.ts"))).textKit(await PDFDocument.create(), { bold: true });
    ok("it ends before the scale bar begins", signOff.x + bold.width(signOff.text, 6.5) < scale.x - 1 * MM, `${((signOff.x + bold.width(signOff.text, 6.5)) / MM).toFixed(1)} mm against ${(scale.x / MM).toFixed(1)} mm`);
    ok("it is shortened with an ellipsis because the limitations are longer than the room", signOff.text.endsWith("..."), show(signOff.text.slice(-40)));
  },

  async hvac({ page, view, t, ok, vp }) {
    // The writer is run here, not through the app: a small network whose zones hold a macron and a check mark; pdf.js draws what it made.
    const network = { reference: "M-102", evidence: "declared", occupancy: "residential", nodes: [
      { id: "AHU", zone: `W${A_MACRON}est ${TICK}`, kind: "equipment", x: 0, y: 3, z: 0, designAirflowLs: 100, equipmentTag: "AHU-1" },
      { id: "D1", zone: `${O_MACRON}tara ${HAN}`, kind: "diffuser", x: 5, y: 3, z: 0, designAirflowLs: null, equipmentTag: "" }],
      edges: [{ id: "S1", from: "AHU", to: "D1", shape: "rectangular", widthM: 0.2, heightM: 0.1, insulationM: 0, availablePlenumM: null, airflowLs: 140, pressureAllowancePaPerM: 1.5 }], beams: [] };
    const pdf = await hvacModule.hvacPackagePdf(await hvacModule.createHvacPackage(network, "project-font", null));
    keep(vp, "hvac-package-with-macrons.pdf", pdf, "HVAC package PDF whose zones hold a macron letter, a check mark and a Han character");
    const runs = await reader.pdfTextRuns(pdf), text = runs.map((r) => r.text).join("\n");
    const rowTop = 841.89 - (runs.find((r) => r.text.includes("AHU |"))?.y ?? 700);
    const picture = await t.drawPdfRegions(pdf, 1, [{ x: 30, y: 30, w: 535, h: 90 }, { x: 30, y: Math.max(0, rowTop - 14), w: 535, h: 52 }], 2);
    await shot(view, vp.name, "04-hvac-pdf-drawn-by-pdfjs.png", "the first page of the HVAC package PDF drawn by pdf.js, two regions stacked: the heading lines, and the equipment schedule rows whose zones hold a macron letter, a check mark and a Han character", picture.canvas);
    ok("the HVAC PDF prints the first zone as typed, the macron letter and the check mark", text.includes(`| W${A_MACRON}est ${TICK} |`), show(text.slice(0, 400)));
    ok("it prints the second zone with a question mark for the Han character, which neither font has", text.includes(`| ${O_MACRON}tara ? |`), show(text.slice(0, 400)));
    const fonts = await reader.pdfFontNames(pdf);
    ok("the file names a subset of Liberation Sans and ZapfDingbats", fonts.some((n) => SUBSET.test(n)) && fonts.includes("ZapfDingbats"), fonts.join(", "));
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
    await page.locator("[role=alert]").first().evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {}); await page.waitForTimeout(400);
    await shot(page, vp.name, red ? `red-state-${name}.png` : `failure-${name}.png`, "the page at the check that failed, with the alert the app raised in view if there is one").catch(() => {});
    evidence.runs.push({ name: vp.name, scenario: name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, failedAt, failure: clean(show(error instanceof Error ? error.message : error)) });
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
  console.error(clean(show(error instanceof Error ? error.message : error)));
  process.exitCode = 1;
} finally {
  await browser?.close();
  finish(evidence, resultPath, failure);
  console.log((red ? "PDF WRITERS RED RUN " : "PDF WRITERS GREEN RUN ") + evidence.result);
}
