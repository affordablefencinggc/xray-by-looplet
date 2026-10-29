// PDF text fix, browser journey. Two scenarios, each in its own browser context from a freshly loaded demonstration:
//   title  a person types a design name with a check mark, an address with the macron letters of a Maori place name, a drawing revision and a sheet number with a check mark, and a level name with one:
//          the paper preview shows what was typed; "Export vector PDF" makes a PDF (it used to stop with "WinAnsi cannot encode"); the PDF prints a question mark where the font has no character
//   issue  a sheet name, an issue purpose, a checker name and declared limitations with a check mark: "Export issue PDF" makes the issue-set PDF; its register page and sign-off note print them with question marks
// Headless Chromium at desktop 1280x800 and tablet 834x1112. Clicks are real pointer events and typing is real keyboard input (a character that is not on a US keyboard is inserted the way an input
// method inserts it). The exported PDFs are read back with pdf-lib; the PDF text is compared with what was typed, character for character.
//
//   node pdf-text.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node pdf-text.mjs [http://127.0.0.1:8127/] --expect-red  against the previous sheets.ts and sheetCallouts.ts: every scenario must fail at every viewport
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { PDFArray, PDFDocument, PDFRawStream } from "pdf-lib";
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
const resultPath = join(import.meta.dirname, red ? "pdf-text.red.json" : "pdf-text.json");
const runsDir = red ? "runs-red" : "runs";
const SOURCE_PATHS = ["src/studio/architect/sheets.ts", "src/studio/architect/sheetCallouts.ts", "src/studio/architect/pdfText.ts", "src/studio/architect/ArchitectSheets.tsx"];

// The characters are built from code points so that this file stays plain ASCII.
const TICK = String.fromCharCode(0x2713), O_MACRON = String.fromCharCode(0x14c), A_MACRON = String.fromCharCode(0x101);
const NAME = `Harbour Studio ${TICK}`, ADDRESS = `12 ${O_MACRON}t${A_MACRON}huhu Road, Auckland`, REVISION = `B${TICK}`, NUMBER = `A${TICK}1`, LEVEL = `Ground ${TICK}`;
const SHEET_NAME = `Ground ${TICK} plan`, PURPOSE = `Tender ${TICK}`, CHECKER = `Dana ${TICK}`, LIMITS = `Plans only ${TICK}`;

// ---- PDFs --------------------------------------------------------------------------------------------------------------------------------------
async function pageContents(bytes, pageIndex) {
  const doc = await PDFDocument.load(bytes), contents = doc.getPage(pageIndex).node.Contents();
  const parts = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : [];
  const lines = [];
  for (const part of parts) {
    const stream = doc.context.lookup(part);
    if (stream instanceof PDFRawStream) lines.push(...inflateSync(Buffer.from(stream.contents)).toString("latin1").split(/\r?\n/).map((l) => l.trim()));
  }
  return lines;
}
/** Every text run on a page, as the characters of the font's single-byte encoding (read through pdf-lib: scanning for stream markers cuts a stream whose last compressed byte is a carriage return). */
async function texts(bytes, pageIndex = 0) {
  const out = [];
  for (const line of await pageContents(bytes, pageIndex)) {
    const tj = line.match(/^<([0-9A-Fa-f]+)> Tj$/);
    if (tj) out.push((tj[1].match(/../g) ?? []).map((h) => String.fromCharCode(parseInt(h, 16))).join(""));
  }
  return out;
}
const pageCount = async (bytes) => (await PDFDocument.load(bytes)).getPageCount();

// ---- the page ----------------------------------------------------------------------------------------------------------------------------------
const tools = (page, errors) => {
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
    errors,
  };
  return t;
};

const evidence = makeEvidence({ schema: "xray.pdf-text.printable/v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shotFn = shotWriter({ packageDir, evidence, red, redDir: runsDir });
const shot = (page, run, file, kind, locator) => shotFn(page, run, file, kind, locator);
/** Keep a file a scenario produced (an exported PDF) and record it, with its hash, in the result. */
function keep(vp, name, bytes, kind) {
  const relative = `${runsDir}/${vp.name}/${name}`;
  mkdirSync(join(packageDir, runsDir, vp.name), { recursive: true });
  writeFileSync(join(packageDir, relative), bytes);
  evidence.exports.push({ kind, file: relative, viewport: vp.name, bytes: bytes.length, sha256: sha(bytes) });
}

// ---- the scenarios -----------------------------------------------------------------------------------------------------------------------------
const SCENARIOS = {
  async title({ page, t, ok, vp }) {
    await t.openWorkspace();
    await t.goToStudio();
    await t.typeInto(page.getByLabel("Design name", { exact: true }), NAME);
    await t.typeInto(page.getByLabel("Project address", { exact: true }), ADDRESS);
    await t.typeInto(page.getByLabel("Level name", { exact: true }), LEVEL);
    await t.goToSheets();
    await t.typeInto(page.getByLabel("Drawing revision", { exact: true }), REVISION);
    await t.typeInto(page.getByLabel("Sheet number", { exact: true }), NUMBER);
    const onScreen = await t.paperTexts();
    ok("the paper preview shows the name, address and level as they were typed, with the check mark and the macron letters", onScreen.includes(NAME) && onScreen.includes(ADDRESS) && onScreen.some((x) => x.includes(LEVEL)), JSON.stringify(onScreen.filter((x) => /Harbour|huhu|Ground/.test(x))));
    ok("and the sheet number and revision as typed", onScreen.some((x) => x.includes(NUMBER) && x.includes(`REV ${REVISION}`)), JSON.stringify(onScreen.filter((x) => /REV/.test(x))));
    // The title block is at the foot of the paper, below the first screen at desktop size: bring it to the middle of the window before the capture.
    const nameText = t.paper.locator("text", { hasText: NAME }).first();
    await nameText.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(500);
    const box = await nameText.boundingBox(), size = page.viewportSize();
    ok("the title block is in view, clear of the page header and the bars at the foot", box && box.y > 180 && box.y + box.height < size.height - 70, JSON.stringify(box));
    await shot(page, vp.name, "01-title-block-as-typed.png", "the title block and the caption of the plan on the paper after a design name, address, sheet number, revision and level name holding a check mark and macron letters were typed: the screen draws them as typed (the address line is too small to read in the capture; its text is checked in the page)");
    const pdf = await t.tryDownload(page.getByRole("button", { name: "Export sheet as PDF" }).first());
    ok("the sheet PDF is exported although the title block holds characters the font cannot draw", Boolean(pdf), await t.alerts());
    keep(vp, "sheet-with-odd-characters.pdf", pdf, "sheet PDF whose title block holds a check mark and macron letters");
    ok("it is a one-page PDF", (await pageCount(pdf)) === 1);
    const runs = await texts(pdf);
    ok("the PDF prints the design name with a question mark where the check mark was", runs.includes("Harbour Studio ?"), JSON.stringify(runs.filter((x) => /Harbour/.test(x))));
    ok("it prints the address with a question mark for each macron letter", runs.includes("12 ?t?huhu Road, Auckland"), JSON.stringify(runs.filter((x) => /huhu/.test(x))));
    ok("it prints the sheet number and revision with question marks", runs.some((x) => /^A\?1 \| REV B\? \| A3$/.test(x)), JSON.stringify(runs.filter((x) => /REV/.test(x))));
    ok("it prints the viewport caption with the level name's question mark", runs.some((x) => /^PLAN \/ Ground \? \/ 1:\d+$/.test(x)), JSON.stringify(runs.filter((x) => /1:/.test(x))));
  },

  async issue({ page, t, ok, vp }) {
    await t.openWorkspace();
    await t.goToSheets();
    await t.addSheet();
    await page.getByLabel("Active drawing sheet", { exact: true }).selectOption({ index: 0 }); await page.waitForTimeout(800);
    await t.typeInto(page.getByLabel("Drawing sheet name", { exact: true }), SHEET_NAME);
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
    ok("the review shows the purpose and the sign-off as they were typed", /Tender .* Design revision/.test(await details.innerText()) && (await summary.innerText()).includes(CHECKER) && (await summary.innerText()).includes(LIMITS), (await summary.innerText()));
    await summary.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    await shot(page, vp.name, "02-issue-review-as-typed.png", "the issue review with a purpose, a checker name and declared limitations holding a check mark: the screen shows them as typed");
    const pdf = await t.tryDownload(page.getByRole("button", { name: "Export issue PDF", exact: true }), 40000);
    ok("the issue-set PDF is exported although the register page holds characters the font cannot draw", Boolean(pdf), await t.alerts());
    keep(vp, "issue-set-with-odd-characters.pdf", pdf, "issue-set PDF whose register page and sign-off note hold a check mark");
    ok("it has the register page and the two sheets", (await pageCount(pdf)) === 3, String(await pageCount(pdf)));
    const register = await texts(pdf, 0);
    ok("the register page prints the purpose with a question mark", register.includes("Purpose: Tender ?"), JSON.stringify(register.filter((x) => /Purpose/.test(x))));
    ok("it lists the sheet by its name with a question mark", register.some((x) => /Ground \? plan$/.test(x)), JSON.stringify(register.filter((x) => /plan/.test(x))));
    const note = register.join(" ");
    ok("the sign-off note prints the checker's name and the declared limitations with question marks", /CHECKED BY: Dana \? /.test(note) && /Plans only \?/.test(note), JSON.stringify(register.filter((x) => /CHECKED|Plans|DECLARED/.test(x))));
  },
};

// ---- running ----------------------------------------------------------------------------------------------------------------------------------
async function runScenario(browser, vp, name) {
  const errors = [], checks = [];
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const ok = (what, condition, detail = "") => { checks.push({ name: what, ok: Boolean(condition), detail: clean(detail) }); assert.ok(condition, what + (detail ? ": " + clean(detail) : "")); };
  const t = tools(page, errors);
  try {
    await SCENARIOS[name]({ page, t, ok, vp });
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
  console.log((red ? "PDF TEXT RED RUN " : "PDF TEXT GREEN RUN ") + evidence.result);
}
