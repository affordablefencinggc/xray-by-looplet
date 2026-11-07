// C-13 on the alteration issue-set PDF, in the browser with a real click: Design > Before / proposed preview > Formal Coordinated Issue History > "Download Issued PDF".
// The saved design is the C-13 fixture (alterationSheetMarks.fixture.ts: the rich design, declared plot styles, one issued alteration set of five sheets registered 1:100), put in the page from the app's own module, then the
// page is loaded again from the saved record. The downloaded PDF is read back by a reader of this journey's own (pdf-pages.mjs): the drawing operators of each page and the text positions, against numbers written out in this file
// from the design's own marks (counted with the repository's primitives() on this fixture) and from the declared styles (0.5 mm is 1.417 pt, 0.35 mm 0.992 pt, 0.25 mm 0.709 pt, 0.18 mm 0.510 pt).
// Two scenarios, each in its own browser context at desktop 1280x800 and tablet 834x1112:
//   plotted  the set registered at 1:100 (it fits): every mark drawn, declared weights and colours exact, text coloured, right way up, at 1:100, keywords, nothing said about scale
//   fit      the same set registered at 1:20 (the drawing does not fit): drawn at 1:75 (plans) and 1:50 (elevations and section), the sheet's title block and the cover register say so
//
//   node c13-alteration-pdf.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node c13-alteration-pdf.mjs [http://127.0.0.1:8127/] --expect-red  against one deliberate break at a time (each restored afterwards): each must fail a check
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, relative, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, press, storedProject } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";
import { centreOf, keywordsOf, pageOperators, readMarks, textRuns } from "./pdf-pages.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid
const wanted = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "c13-alteration-pdf.red.json" : "c13-alteration-pdf.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "alterationSheetMarks.ts", A + "alterationIssueExport.ts", A + "alterationSheetMarks.fixture.ts", A + "AlterationIssueHistory.tsx", A + "AlterationStagePreview.tsx", A + "plotStyles.ts", A + "sheets.ts", A + "drawing.ts"];
const MARKS = A + "alterationSheetMarks.ts", EXPORT = A + "alterationIssueExport.ts";
const BREAKS = [
  { scenarios: ["plotted"], file: MARKS, from: "const items = applyPlotStyles(primitives(model, sheet.levelId, sheet.view as View, denominator), model.plotStyles, denominator);", to: "const items = primitives(model, sheet.levelId, sheet.view as View, denominator);", what: "the declared plot styles are not applied to the sheet's marks" },
  { scenarios: ["plotted"], file: MARKS, from: "const at = (point: Point) => ({ x: ox + point[0] * s, y: oy - point[1] * s });", to: "const at = (point: Point) => ({ x: ox + point[0] * s, y: frame.y + frame.height / 2 + (point[1] - plan.centre[1]) * s });", what: "the sheet is drawn upside down (design y runs up the page)" },
  { scenarios: ["plotted"], file: MARKS, from: "let denominator = registered ?? STANDARD_SCALES[0];", to: "let denominator = STANDARD_SCALES[0];", what: "the sheet is fitted to the page whatever scale it registered" },
  { scenarios: ["plotted"], file: MARKS, from: "for (const item of plan.items) {", to: "for (const item of plan.items.filter((i) => i.kind === \"line\")) {", what: "only straight lines are drawn (no circles, arcs, filled paths or text)" },
  { scenarios: ["plotted"], file: MARKS, from: "const thickness = item.weightMm !== undefined ? item.weightMm * MM : Math.max(0.18, Math.min(0.9, (item.width ?? 10) * s));", to: "const thickness = Math.max(0.18, Math.min(0.9, (item.width ?? 10) * s));", what: "a declared weight is clamped to the scale-derived band" },
  { scenarios: ["plotted"], file: MARKS, from: "if (!item.center || !value) continue;", to: "continue;", what: "no text is drawn" },
  { scenarios: ["plotted"], file: EXPORT, from: "if (declaredStyles.length) doc.setKeywords(declaredStyles);", to: "if (declaredStyles.length > 99) doc.setKeywords(declaredStyles);", what: "the declared styles are not written into the PDF keywords" },
  { scenarios: ["plotted"], file: A + "AlterationIssueHistory.tsx", from: "mounted.current = true; // armed again when a hidden tree is shown", to: "", what: "the issue history's mounted ref is not armed again when React shows a hidden tree (the button does nothing)" },
  { scenarios: ["fit"], file: EXPORT, from: "if (note) {", to: "if (note && false) {", what: "the title block says nothing when the scale drawn is not the scale registered" },
  { scenarios: ["fit"], file: MARKS, from: "scale: { denominator, registered, registeredText: sheet.scale, changed: registered !== denominator, fits: fit.fits },", to: "scale: { denominator, registered, registeredText: sheet.scale, changed: false, fits: fit.fits },", what: "a changed scale is reported as unchanged (no note, no cover entry)" },
];

const evidence = makeEvidence({ schema: "xray.c13-alteration-pdf.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const json = (v) => JSON.stringify(v);
const MM = 72 / 25.4;
const near = (a, b, tolerance = 0.02) => Math.abs(a - b) <= tolerance;
const nearColour = (c, hex) => [0, 2, 4].every((i, k) => near(c[k], parseInt(hex.slice(1 + i, 3 + i), 16) / 255, 0.002));
const STYLES = { wall: { colour: "#112233", weightMm: 0.5 }, hatch: { weightMm: 0.18 }, opening: { weightMm: 0.35 }, dimension: { colour: "#cc0000", weightMm: 0.25 }, text: { colour: "#0000aa" } };
// The marks of each sheet, counted on the fixture with the repository's primitives() at 1:100: strokes (every mark but text), lines of text, filled marks, and the strokes of each declared role.
const SHEETS = {
  "ALT-01": { page: 1, strokes: 293, texts: 26, filled: 19, wall: 15, hatch: 150, opening: 11, dimension: 33 },
  "ALT-02": { page: 2, strokes: 293, texts: 26, filled: 19, wall: 15, hatch: 150, opening: 11, dimension: 33 },
  "ALT-03": { page: 3, strokes: 105, texts: 4, filled: 104, wall: 102, hatch: 0, opening: 2, dimension: 0 },
  "ALT-04": { page: 4, strokes: 105, texts: 4, filled: 104, wall: 102, hatch: 0, opening: 2, dimension: 0 },
  "ALT-05": { page: 5, strokes: 169, texts: 2, filled: 21, wall: 22, hatch: 145, opening: 0, dimension: 0 },
};
const TITLE_BLOCK = { strokes: 1, texts: 3, filled: 1 }; // one outlined, filled rectangle and three lines of text on every sheet
const PAGE = { width: 420 * MM, height: 297 * MM };
// Where the fixture puts its labels, in design millimetres: STUDIO (3000, 3000), WORKSHOP (7500, 3000) and the note "Check on site" (3000, 7600), y running down the plan.
const LABELS = { east: 4500, south: 4600 };

/** Replace the demonstration by the C-13 fixture (in the page, from the app's own module), load the page again from the saved record and open the Before / proposed preview. */
async function start(page, scale) {
  await openDesignWorkspace(page);
  await page.evaluate(async (scale) => {
    const fixture = await import("/src/studio/architect/alterationSheetMarks.fixture.ts");
    const key = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x));
    const id = JSON.parse(localStorage.getItem(key)).id;
    localStorage.setItem(key, JSON.stringify(fixture.plottedAlterationProject({ jobId: id, scale: scale ?? undefined })));
  }, scale ?? null);
  await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  await page.locator("details.alteration-stage-preview > summary").click(); await page.waitForTimeout(700);
}
const issueRow = (page) => page.locator(".alteration-issue-row").first();
const downloadButton = (page) => issueRow(page).getByRole("button", { name: "Download Issued PDF", exact: true });
const errorsShown = (page) => page.locator(".alteration-stage-error").allInnerTexts();

/** Press the real download button and keep what the page offers. */
async function download(page, vp, label) {
  // A red run waits less: a break that makes the button do nothing would otherwise cost the whole minute and a half.
  const [d] = await Promise.all([page.waitForEvent("download", { timeout: red ? 20000 : 90000 }), press(page, downloadButton(page))]);
  const bytes = readFileSync(await d.path());
  const dir = join(packageDir, red ? "runs-red" : "runs", vp.name); mkdirSync(dir, { recursive: true });
  const file = join(dir, `${label}.pdf`); writeFileSync(file, bytes);
  evidence.exports.push({ run: vp.name, label, name: d.suggestedFilename(), bytes: bytes.length, sha256: sha(bytes), file: relative(repoRoot, file).replaceAll("\\", "/") });
  return { bytes, name: d.suggestedFilename(), file };
}
/** Draw pages of the downloaded PDF the way a viewer does (pdf.js in headless Chromium) and keep them as captures of this run. */
function renderPages(file, vp, label, pages) {
  const dir = join(packageDir, "runs", vp.name);
  execFileSync(process.execPath, [join(import.meta.dirname, "render-pdf-pages.mjs"), file, dir, label, pages.join(","), "1"], { stdio: "pipe", timeout: 180000 });
  for (const n of pages) {
    const path = join(dir, `${label}-page-${String(n).padStart(2, "0")}.png`), bytes = readFileSync(path);
    evidence.screenshots.push({ kind: `page ${n} of the downloaded PDF, drawn by pdf.js (not the app)`, file: relative(packageDir, path).replaceAll("\\", "/"), viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
  }
}

const opsHashes = {}; // per viewport and scenario: the decoded page operators of the downloaded PDF, hashed
const scenarios = {
  async plotted({ page, vp, check }) {
    await start(page);
    const stored = await storedProject(page);
    const issue = stored.alterationIssues?.[0];
    check("the design is loaded from the saved record: one issued alteration set (Rev A, For plot styles, current) of five sheets all registered 1:100, and the declared plot styles", stored.alterationIssues?.length === 1 && issue.id === "issue-c13-alteration" && issue.status === "current" && issue.designRevision === "A" && issue.purpose === "For plot styles" && issue.sheets.length === 5 && issue.sheets.every((s) => s.scale === "1:100") && json(stored.plotStyles) === json(STYLES), json({ sheets: issue?.sheets?.map((s) => s.scale), plotStyles: stored.plotStyles }));
    const row = issueRow(page), rowText = (await row.innerText()).replace(/\s+/g, " ");
    check("the issue history row is on screen: CURRENT, Rev A - For plot styles, five registered sheets, and its Download Issued PDF button is enabled", (await row.count()) === 1 && /CURRENT/.test(rowText) && /Rev A\s+.\s+For plot styles/.test(rowText) && /Registered Sheets: 5/.test(rowText) && (await downloadButton(page).isEnabled()), rowText.slice(0, 200));
    await row.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(400);
    await shot(page, vp.name, "01-issue-history-download-button.png", "Design > Before / proposed preview > Formal Coordinated Issue History: the issued alteration set (Rev A, For plot styles, five sheets) with its Download Issued PDF button, before the click", null);

    const { bytes, name, file } = await download(page, vp, "alteration-issue");
    check("the button downloads a PDF named for the revision and the design, no error is shown, and the button reads Download Issued PDF again", /^alteration-issue-rev-A-.+\.pdf$/.test(name) && new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-" && (await errorsShown(page)).length === 0 && (await downloadButton(page).innerText()) === "Download Issued PDF", name);
    const pages = await pageOperators(bytes);
    opsHashes[`${vp.name}/plotted`] = sha(pages.slice(1, 6).join("\n--page--\n")); // the five sheets; the cover names the design by its id, which is new in every browser context
    check("the PDF has seven pages: the cover, five sheets and the schedule appendix", pages.length === 7, pages.length);
    const keywords = await keywordsOf(bytes), tokens = ["plotstyle:wall:#112233:0.5mm", "plotstyle:hatch:default-colour:0.18mm", "plotstyle:opening:default-colour:0.35mm", "plotstyle:dimension:#cc0000:0.25mm", "plotstyle:text:#0000aa"];
    check("the PDF's keywords name each declared plot style", tokens.every((t) => keywords.includes(t)), keywords);

    for (const [number, want] of Object.entries(SHEETS)) {
      const { inks, texts } = readMarks(pages[want.page]);
      const filled = inks.filter((i) => i.paint !== "stroke").length;
      check(`${number} draws all of its drawing: ${want.strokes} strokes, ${want.texts} lines of text and ${want.filled} filled marks, besides the title block`, inks.length >= want.strokes + TITLE_BLOCK.strokes && texts.length >= want.texts + TITLE_BLOCK.texts && filled >= want.filled + TITLE_BLOCK.filled, { strokes: inks.length, texts: texts.length, filled });
    }
    const plan = readMarks(pages[SHEETS["ALT-02"].page]), want = SHEETS["ALT-02"];
    const count = (mm, colour) => plan.inks.filter((i) => near(i.width, mm * MM, 0.01) && (!colour || nearColour(i.stroke, colour))).length;
    check(`ALT-02: the cut outlines are ${want.wall} strokes at the declared 0.5 mm (1.417 pt) in #112233`, count(0.5, "#112233") >= want.wall, count(0.5, "#112233"));
    check(`ALT-02: the hatching is ${want.hatch} strokes at the declared 0.18 mm (0.510 pt)`, count(0.18) >= want.hatch, count(0.18));
    check(`ALT-02: the doors and windows are ${want.opening} strokes at the declared 0.35 mm (0.992 pt)`, count(0.35) >= want.opening, count(0.35));
    check(`ALT-02: the dimensions are ${want.dimension} strokes at the declared 0.25 mm (0.709 pt) in #cc0000`, count(0.25, "#cc0000") >= want.dimension, count(0.25, "#cc0000"));
    check(`ALT-02: all ${want.texts} lines of the drawing's text are in the declared #0000aa`, plan.texts.filter((t) => nearColour(t.fill, "#0000aa")).length >= want.texts, plan.texts.filter((t) => nearColour(t.fill, "#0000aa")).length);
    const widths = plan.inks.filter((i) => i.paint !== "fill").map((i) => i.width);
    check("ALT-02: every other stroke keeps the scale-derived weight in the 0.18 to 0.9 pt band (nothing is hairline or heavy by accident)", widths.every((w) => w >= 0.17 && w <= 1.42), { min: Math.min(...widths), max: Math.max(...widths) });

    const runs = await textRuns(bytes, SHEETS["ALT-02"].page);
    const named = async (text) => { const r = runs.find((x) => x.text === text); return r ? centreOf(r) : null; };
    const studio = await named("STUDIO"), workshop = await named("WORKSHOP"), note = await named("Check on site");
    check("ALT-02 draws its labels STUDIO, WORKSHOP and the note Check on site", !!(studio && workshop && note), runs.map((r) => r.text).slice(0, 14));
    if (studio && workshop && note) {
      check(`ALT-02 is at the registered 1:100: WORKSHOP stands ${(LABELS.east / 100 * MM).toFixed(1)} pt (45 mm) east of STUDIO, on its baseline`, near(workshop.x - studio.x, LABELS.east / 100 * MM, 0.6) && near(workshop.y, studio.y, 0.6), { dx: workshop.x - studio.x, dy: workshop.y - studio.y });
      check(`ALT-02 is the right way up: the note south of the building stands ${(LABELS.south / 100 * MM).toFixed(1)} pt (46 mm) lower than STUDIO, in its column`, near(studio.y - note.y, LABELS.south / 100 * MM, 0.6) && near(note.x, studio.x, 0.6), { dy: studio.y - note.y, dx: note.x - studio.x });
    }
    check("ALT-02's title block states Scale: 1:100 and says nothing about a scale drawn or registered", runs.some((r) => r.text === "Sheet: ALT-02 | Stage: PROPOSED | Scale: 1:100") && !runs.some((r) => /registered|drawn at/i.test(r.text)), runs.slice(-4).map((r) => r.text));
    let inside = true, outside = [];
    for (const number of Object.keys(SHEETS)) {
      for (const r of (await textRuns(bytes, SHEETS[number].page)).filter((x) => x.x < 480 || x.y > 120)) {
        const c = await centreOf(r);
        if (!(c.x > 15 * MM && c.x < PAGE.width - 15 * MM && r.y > 45 * MM && r.y < PAGE.height - 15 * MM)) { inside = false; outside.push(`${number} ${r.text}`); }
      }
    }
    check("every label of every sheet is inside its frame: clear of the page edge and of the title block", inside, outside);
    const north = readMarks(pages[SHEETS["ALT-03"].page]), section = readMarks(pages[SHEETS["ALT-05"].page]);
    check("the north elevation and the section are not blank: 105 and 169 strokes, 104 and 21 filled outlines", north.inks.length >= 106 && section.inks.length >= 170 && north.inks.filter((i) => i.paint === "both").length >= 104 && section.inks.filter((i) => i.paint === "both").length >= 21, { north: north.inks.length, section: section.inks.length });
    if (!red) renderPages(file, vp, "plotted", [1, 3, 4, 6]);
  },

  async fit({ page, vp, check }) {
    await start(page, "1:20");
    const stored = await storedProject(page), issue = stored.alterationIssues?.[0];
    check("the design is loaded from the saved record: the same issued set with all five sheets registered 1:20", issue?.sheets?.length === 5 && issue.sheets.every((s) => s.scale === "1:20"), json(issue?.sheets?.map((s) => s.scale)));
    await issueRow(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(400);
    const { bytes, file } = await download(page, vp, "alteration-issue-1-20");
    check("the download works and no error is shown", new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-" && (await errorsShown(page)).length === 0);
    const pages = await pageOperators(bytes);
    opsHashes[`${vp.name}/fit`] = sha(pages.slice(1, 6).join("\n--page--\n"));
    const plan = await textRuns(bytes, SHEETS["ALT-02"].page);
    const note = plan.find((r) => /Registered 1:20 does not fit this sheet; drawn at 1:75\./.test(r.text));
    check("ALT-02's title block says: Registered 1:20 does not fit this sheet; drawn at 1:75.", !!note, plan.slice(-4).map((r) => r.text));
    check("ALT-02's title block states the scale drawn, Scale: 1:75, and not the one that did not fit", plan.some((r) => r.text === "Sheet: ALT-02 | Stage: PROPOSED | Scale: 1:75") && !plan.some((r) => r.text.includes("Scale: 1:20")), plan.slice(-4).map((r) => r.text));
    const studio = plan.find((r) => r.text === "STUDIO"), workshop = plan.find((r) => r.text === "WORKSHOP");
    if (studio && workshop) {
      const a = await centreOf(studio), b = await centreOf(workshop);
      check(`ALT-02's geometry is at the scale its title block states: WORKSHOP stands ${(LABELS.east / 75 * MM).toFixed(1)} pt (60 mm) east of STUDIO`, near(b.x - a.x, LABELS.east / 75 * MM, 0.6), b.x - a.x);
    } else check("ALT-02 draws its labels STUDIO and WORKSHOP", false, plan.map((r) => r.text).slice(0, 14));
    const north = await textRuns(bytes, SHEETS["ALT-03"].page);
    check("ALT-03's title block says drawn at 1:50 and states Scale: 1:50", north.some((r) => /Registered 1:20 does not fit this sheet; drawn at 1:50\./.test(r.text)) && north.some((r) => r.text === "Sheet: ALT-03 | Stage: PROPOSED | Scale: 1:50"), north.slice(-4).map((r) => r.text));
    const cover = (await textRuns(bytes, 0)).map((r) => r.text);
    // pdf.js reads a register row as one string (the cells stand close together on one baseline), so each row is matched by how it ends.
    check("the cover register lists each sheet's registered scale and the scale drawn: 1:20 (drawn 1:75) for the plans, 1:20 (drawn 1:50) for the elevations and the section", cover.filter((t) => /^ALT-0\d .*1:20 \(drawn 1:75\)$/.test(t)).length === 2 && cover.filter((t) => /^ALT-0\d .*1:20 \(drawn 1:50\)$/.test(t)).length === 3, cover.filter((t) => t.includes("1:")));
    if (!red) renderPages(file, vp, "fit-1-20", [1, 3]);
  },
};

async function withBreak(b, body) {
  if (!b) return body();
  const file = join(repoRoot, b.file), bytes = readFileSync(file), source = bytes.toString("utf8");
  const count = source.split(b.from).length - 1;
  if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${b.file}, found ${count}`);
  try { writeFileSync(file, source.replace(b.from, () => b.to)); await new Promise((r) => setTimeout(r, 2500)); return await body(); }
  finally { writeFileSync(file, bytes); await new Promise((r) => setTimeout(r, 2500)); }
}
const ascii = (value) => (typeof value === "string" ? clean(value) : value === undefined ? undefined : JSON.parse(clean(JSON.stringify(value))));
const cases = red ? BREAKS.map((b) => ({ b })) : [{ b: null }];
const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  for (const { b } of cases) {
    await withBreak(b, async () => {
      for (const vp of runViewports) {
        for (const name of Object.keys(scenarios).filter((s) => (!wanted || s === wanted) && (!b || b.scenarios.includes(s)))) {
          const run = { name: `${vp.name}/${name}${b ? ` (${b.what})` : ""}`, viewport: vp, scenario: name, ...(b ? { break: b.what } : {}) };
          evidence.runs.push(run);
          const errors = [];
          const { context, page } = await boot(browser, vp, baseUrl, errors);
          const { check: record, finish: done } = checker(evidence, run);
          const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
          try { await scenarios[name]({ page, vp, check }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
          const { total, failed } = done();
          run.browserErrors = errors.map(clean); evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${clean(e)}`));
          console.log(`${red ? (failed.length ? "RED  " : "GREEN (not caught!) ") : failed.length ? "FAIL " : "ok   "}${run.name}: ${total - failed.length}/${total} checks held${errors.length ? `, ${errors.length} browser errors` : ""}`);
          for (const f of failed) console.log(`       - ${clean(f.name)}${process.env.JOURNEY_DEBUG ? " :: " + String(JSON.stringify(f.detail) ?? "").slice(0, 400) : ""}`);
          await context.close();
        }
      }
    });
  }
  if (!red && !only && !wanted) {
    // The PDF is made from the saved record, not from the window: the two sizes must hand over the same drawing operators, page for page.
    for (const name of Object.keys(scenarios)) {
      const same = opsHashes[`desktop-1280x800/${name}`] && opsHashes[`desktop-1280x800/${name}`] === opsHashes[`tablet-834x1112/${name}`];
      evidence.checks.push({ run: `both sizes/${name}`, name: `the PDF downloaded at desktop and at tablet has the same drawing operators on each of the five sheets (${name})`, ok: !!same, detail: ascii(json(opsHashes)) });
      console.log(`${same ? "ok   " : "FAIL "}both sizes/${name}: the downloaded PDFs have the same drawing operators`);
    }
  }
  const failedAll = evidence.checks.filter((c) => !c.ok);
  if (red) { if (!cases.every(({ b }) => evidence.checks.some((c) => c.run.includes(`(${b.what})`) && !c.ok))) throw new Error("a break was not caught"); }
  else if (failedAll.length || evidence.browserErrors.length) throw new Error(`${failedAll.length} checks failed, ${evidence.browserErrors.length} browser errors`);
} catch (e) { failure = e; }
await browser.close();
finish(evidence, resultPath, failure);
console.log(failure ? "FAIL: " + clean(failure.message) : red ? "every break was caught" : "PASS: all checks held");
process.exitCode = failure ? 1 : 0;
