import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { exportAlterationIssueSetPdf } from "./alterationIssueExport.ts";
import { retrieveAlterationIssue } from "./alterationIssues.ts";
import { resolveAlterationStage } from "./alterationStage.ts";
import { primitives, type Primitive, type View } from "./drawing.ts";
import { applyPlotStyles, describePlotStyles } from "./plotStyles.ts";
import { pdfPageOperators, pdfTextRuns, type PdfTextRun } from "./pdfTestReader.ts";
import { ALTERATION_PLOT, plottedAlterationProject } from "./alterationSheetMarks.fixture.ts";
import { drawingBounds } from "./sheets.ts";
import { STANDARD_SCALES, fitSheetScale, registeredDenominator, scaleCell, scaleNote, type SheetScale } from "./alterationSheetMarks.ts";

// C-13, the alteration issue-set PDF. A registered sheet of the set is a drawing: every kind of mark the screen draws (lines, circles, arcs, filled paths, text), the right way up, at the scale the sheet registers,
// with the plot styles the design declares. The exporter used to draw only straight lines, at one fixed weight and colour, upside down, fitted to the page whatever the registered scale said, and no text at all.
// This reads the exported PDF the way a viewer does (the drawing operators and the text positions) and compares it with the marks the drawing makes.

const MM = 72 / 25.4;
const NUM = "(-?[\\d.]+(?:e[+-]?\\d+)?)";

type Ink = { paint: "stroke" | "both" | "fill"; width: number; stroke: number[]; fill: number[]; dash: boolean };
type TextMark = { size: number; fill: number[] };
/** The drawing operators of one page followed through the graphics state (q/Q, cm, w, RG, rg, d, Tf): the effective stroke width in points, the stroke and fill colours, the size of each line of text. */
function readMarks(content: string): { inks: Ink[]; texts: TextMark[] } {
  const inks: Ink[] = [], texts: TextMark[] = [];
  type State = { scale: number; w: number; stroke: number[]; fill: number[]; dash: boolean };
  let st: State = { scale: 1, w: 1, stroke: [0, 0, 0], fill: [0, 0, 0], dash: false };
  const stack: State[] = [];
  const cm = new RegExp(`^${[1, 2, 3, 4, 5, 6].map(() => NUM).join(" ")} cm$`);
  const colour = (op: string) => new RegExp(`^${NUM} ${NUM} ${NUM} ${op}$`);
  const rgOp = colour("rg"), RGOp = colour("RG");
  let size = 0;
  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim();
    let m: RegExpMatchArray | null;
    if (line === "q") stack.push({ ...st });
    else if (line === "Q") st = stack.pop() ?? st;
    else if ((m = line.match(cm))) st = { ...st, scale: st.scale * Math.sqrt(Math.abs(Number(m[1]) * Number(m[4]) - Number(m[2]) * Number(m[3]))) };
    else if ((m = line.match(new RegExp(`^${NUM} w$`)))) st = { ...st, w: Number(m[1]) };
    else if ((m = line.match(RGOp))) st = { ...st, stroke: [Number(m[1]), Number(m[2]), Number(m[3])] };
    else if ((m = line.match(rgOp))) st = { ...st, fill: [Number(m[1]), Number(m[2]), Number(m[3])] };
    else if ((m = line.match(/^\[(.*)\] [\d.]+ d$/))) st = { ...st, dash: m[1].trim().length > 0 };
    else if ((m = line.match(/^\/\S+ ([\d.]+) Tf$/))) size = Number(m[1]);
    else if (/ Tj$/.test(line)) texts.push({ size, fill: st.fill });
    else if (/^(S|s)$/.test(line)) inks.push({ paint: "stroke", width: st.w * st.scale, stroke: st.stroke, fill: st.fill, dash: st.dash });
    else if (/^(B|b|B\*|b\*)$/.test(line)) inks.push({ paint: "both", width: st.w * st.scale, stroke: st.stroke, fill: st.fill, dash: st.dash });
    else if (/^(f|F|f\*)$/.test(line)) inks.push({ paint: "fill", width: 0, stroke: st.stroke, fill: st.fill, dash: st.dash });
  }
  return { inks, texts };
}

const hex = (h: string) => { const v = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255); };
const rgbKey = (c: number[]) => c.map((x) => x.toFixed(3)).join(" ");
const tally = (keys: string[]) => keys.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<string, number>());
/** Keys in `want` that `have` carries fewer times than the drawing makes them. */
function shortfall(want: Map<string, number>, have: Map<string, number>) {
  const out: string[] = [];
  for (const [k, n] of want) if ((have.get(k) ?? 0) < n) out.push(`${k} wanted ${n} found ${have.get(k) ?? 0}`);
  return out;
}
const clampPt = (pt: number) => Math.max(0.18, Math.min(0.9, pt));
const near = (a: number, b: number, tolerance = 0.02) => Math.abs(a - b) <= tolerance;

type Exported = { project: ReturnType<typeof plottedAlterationProject>; bytes: Uint8Array; pages: string[]; sheets: { number: string; stage: string; view: string; levelId: string; scale: string }[] };
async function exported(options: Parameters<typeof plottedAlterationProject>[0] = {}): Promise<Exported> {
  const project = plottedAlterationProject(options);
  const bytes = await exportAlterationIssueSetPdf(project, ALTERATION_PLOT.issue);
  const { record } = retrieveAlterationIssue(project, ALTERATION_PLOT.issue);
  return { project, bytes, pages: await pdfPageOperators(bytes), sheets: record.sheets };
}
/** The marks the drawing makes for a sheet at drawing scale 1:`denominator`, with the declared plot styles applied: the marks the screen draws. */
function drawnMarks(project: Exported["project"], number: string, denominator: number): Primitive[] {
  const { record, source } = retrieveAlterationIssue(project, ALTERATION_PLOT.issue);
  const sheet = record.sheets.find((s) => s.number === number)!;
  const res = resolveAlterationStage(source, record.basis, sheet.stage === "before" ? "before" : "proposed");
  assert.ok(res.ready, "the stage resolves");
  return applyPlotStyles(primitives(res.model, sheet.levelId, sheet.view as View, denominator), res.model.plotStyles, denominator);
}
const pageOf = (e: Exported, number: string) => e.sheets.findIndex((s) => s.number === number) + 1;
/** Whether the sheet's marks, made at drawing scale 1:`denominator`, fit the 380 x 227 mm of an A3 sheet's drawing frame (390 x 237 mm less a 5 mm inset all round). */
function fitsFrame(project: Exported["project"], number: string, denominator: number) {
  const b = drawingBounds(drawnMarks(project, number, denominator));
  return (b.max[0] - b.min[0]) / denominator <= 380 && (b.max[1] - b.min[1]) / denominator <= 227;
}

let helvetica: Awaited<ReturnType<PDFDocument["embedFont"]>> | undefined;
/** The left edge a string of Helvetica was drawn at, plus half its width: the point the drawing centred it on. */
async function centreOf(run: PdfTextRun) {
  helvetica ??= await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
  return { x: run.x + helvetica.widthOfTextAtSize(run.text, run.size) / 2, y: run.y };
}
const runNamed = (runs: PdfTextRun[], text: string) => {
  const run = runs.find((r) => r.text === text);
  assert.ok(run, `the page draws the text "${text}" (it draws: ${runs.map((r) => JSON.stringify(r.text)).slice(0, 12).join(", ")})`);
  return run;
};

test("every registered sheet draws every mark the drawing makes: lines, circles, arcs, filled paths and text, not only straight lines", async () => {
  const e = await exported();
  assert.equal(e.pages.length, 7, "a cover, five sheets and the schedule appendix");
  const kindsSeen = new Set<string>();
  for (const sheet of e.sheets) {
    const items = drawnMarks(e.project, sheet.number, 100);
    for (const item of items) kindsSeen.add(item.kind);
    const { inks, texts } = readMarks(e.pages[pageOf(e, sheet.number)]);
    const strokeMarks = items.filter((i) => i.kind !== "text").length, textMarks = items.filter((i) => i.kind === "text").length;
    const filledMarks = items.filter((i) => i.kind !== "text" && i.fill).length;
    // The title block adds one filled, outlined rectangle and three lines of text.
    assert.ok(inks.length >= strokeMarks + 1, `${sheet.number}: ${strokeMarks} strokes drawn by the design, ${inks.length} in the PDF (title block included)`);
    assert.ok(texts.length >= textMarks + 3, `${sheet.number}: ${textMarks} lines of text drawn by the design, ${texts.length} in the PDF (title block included)`);
    assert.ok(inks.filter((i) => i.paint !== "stroke").length >= filledMarks + 1, `${sheet.number}: ${filledMarks} filled marks drawn by the design, ${inks.filter((i) => i.paint !== "stroke").length} filled in the PDF (title block included)`);
  }
  assert.deepEqual([...kindsSeen].sort(), ["arc", "circle", "line", "path", "text"], "the fixture's sheets exercise every kind of mark");
});

test("a declared plot style reaches the sheet: weights exact in paper millimetres, colours exact, text coloured, undeclared roles keep the app's own colour and scale-derived weight", async () => {
  const e = await exported();
  const s = MM / 100;
  const items = drawnMarks(e.project, "ALT-02", 100);
  const { inks, texts } = readMarks(e.pages[pageOf(e, "ALT-02")]);
  const strokeKey = (width: number, stroke: number[]) => `${width.toFixed(2)}|${rgbKey(stroke)}`;
  const want = tally(items.filter((i) => i.kind !== "text").map((i) => strokeKey(i.weightMm !== undefined ? i.weightMm * MM : clampPt((i.width ?? 10) * s), hex(i.stroke ?? "#333333"))));
  assert.deepEqual(shortfall(want, tally(inks.map((i) => strokeKey(i.width, i.stroke)))), [], "every stroke of the drawing is in the PDF at its declared or scale-derived width and its own colour");
  // The declared figures, as numbers a person can read off the declaration: 0.5 mm is 1.417 pt, 0.35 mm 0.992 pt, 0.25 mm 0.709 pt, 0.18 mm 0.510 pt.
  const declared: [string, number, string | undefined][] = [["wall", 0.5, "#112233"], ["opening", 0.35, undefined], ["dimension", 0.25, "#cc0000"], ["hatch", 0.18, undefined]];
  for (const [role, mm, colour] of declared) {
    const marks = items.filter((i) => i.role === role && i.kind !== "text");
    assert.ok(marks.length > 0, `the plan has ${role} marks`);
    const found = inks.filter((i) => near(i.width, mm * MM, 0.01) && (!colour || near(i.stroke[0], hex(colour)[0], 0.002) && near(i.stroke[1], hex(colour)[1], 0.002) && near(i.stroke[2], hex(colour)[2], 0.002)));
    assert.ok(found.length >= marks.length, `${role}: ${marks.length} marks declared at ${mm} mm (${(mm * MM).toFixed(3)} pt${colour ? ", " + colour : ""}), ${found.length} such strokes in the PDF`);
  }
  // Text: the declared colour on every line of the design's text, size following the sheet scale (or the note's paper height).
  const textWant = tally(items.filter((i) => i.kind === "text").map((i) => `${(i.paperMm !== undefined ? i.paperMm * MM : Math.max(5.5, (i.size ?? 150) * s)).toFixed(2)}|${rgbKey(hex(i.fill ?? "#333333"))}`));
  assert.deepEqual(shortfall(textWant, tally(texts.map((t) => `${t.size.toFixed(2)}|${rgbKey(t.fill)}`))), [], "every line of text is in the PDF at its size and colour");
  const roleText = items.filter((i) => i.kind === "text" && i.role === "text").length;
  assert.ok(roleText > 0 && texts.filter((t) => near(t.fill[0], 0, 0.002) && near(t.fill[1], 0, 0.002) && near(t.fill[2], hex(ALTERATION_PLOT.styles.text.colour)[2], 0.002)).length >= roleText, "the text colour of the declaration is on every line of text");
});

test("a design with no declared styles keeps the app's own colours and scale-derived weights, and carries no plot-style keywords", async () => {
  const e = await exported({ styles: null });
  const s = MM / 100;
  const items = drawnMarks(e.project, "ALT-02", 100);
  assert.ok(items.every((i) => i.weightMm === undefined), "no mark has a declared weight");
  const { inks } = readMarks(e.pages[pageOf(e, "ALT-02")]);
  const key = (width: number, stroke: number[]) => `${width.toFixed(2)}|${rgbKey(stroke)}`;
  const want = tally(items.filter((i) => i.kind !== "text").map((i) => key(clampPt((i.width ?? 10) * s), hex(i.stroke ?? "#333333"))));
  assert.deepEqual(shortfall(want, tally(inks.map((i) => key(i.width, i.stroke)))), []);
  assert.ok(new Set(inks.map((i) => i.width.toFixed(2))).size >= 3, "the weights differ with the marks, not one fixed weight");
  assert.equal(inks.filter((i) => near(i.width, 0.5 * MM, 0.01) && near(i.stroke[0], hex("#112233")[0], 0.002)).length, 0, "nothing is drawn in the colour only the declaration sets");
  assert.equal((await PDFDocument.load(e.bytes)).getKeywords() ?? "", "", "no plot-style keywords");
});

test("the PDF names the declared plot styles in its keywords, one token per declared role", async () => {
  const e = await exported();
  const keywords = (await PDFDocument.load(e.bytes)).getKeywords() ?? "";
  const tokens = describePlotStyles(ALTERATION_PLOT.styles);
  assert.deepEqual(tokens, ["plotstyle:wall:#112233:0.5mm", "plotstyle:hatch:default-colour:0.18mm", "plotstyle:opening:default-colour:0.35mm", "plotstyle:dimension:#cc0000:0.25mm", "plotstyle:text:#0000aa"]);
  for (const token of tokens) assert.ok(keywords.includes(token), `keywords carry ${token}: ${keywords}`);
});

test("the plan is the right way up and at the registered 1:100: two labels stand where the design puts them, scaled to paper", async () => {
  const e = await exported();
  const runs = await pdfTextRuns(e.bytes, pageOf(e, "ALT-02"));
  const studio = await centreOf(runNamed(runs, "STUDIO")), workshop = await centreOf(runNamed(runs, "WORKSHOP")), south = await centreOf(runNamed(runs, "Check on site"));
  // STUDIO (3000, 3000), WORKSHOP (7500, 3000) and the note "Check on site" (3000, 7600) in design millimetres, y running down the plan: east is to the right, south is lower on the page.
  assert.ok(near(workshop.x - studio.x, 4500 / 100 * MM, 0.6), `4500 mm at 1:100 is 45 mm on paper (127.6 pt): ${(workshop.x - studio.x).toFixed(1)} pt`);
  assert.ok(near(workshop.y, studio.y, 0.6), "two labels at the same design y stand on one baseline");
  assert.ok(near(south.x, studio.x, 0.6), "two labels at the same design x stand in one column");
  assert.ok(south.y < studio.y, `the note (design y 7600) is lower on the page than STUDIO (design y 3000): ${south.y.toFixed(1)} against ${studio.y.toFixed(1)}`);
  assert.ok(near(studio.y - south.y, 4600 / 100 * MM, 0.6), `4600 mm at 1:100 is 46 mm on paper (130.4 pt): ${(studio.y - south.y).toFixed(1)} pt`);
});

test("the drawing is centred in its frame, clear of the title block and the page edge", async () => {
  const e = await exported();
  const page = 1190.55, height = 841.89;
  for (const sheet of e.sheets) {
    const runs = (await pdfTextRuns(e.bytes, pageOf(e, sheet.number))).filter((r) => r.x < 480 || r.y > 120);
    assert.ok(runs.length >= 1, `${sheet.number} has text outside the title block`);
    for (const run of runs) {
      const { x } = await centreOf(run);
      assert.ok(x > 15 * MM && x < page - 15 * MM, `${sheet.number}: "${run.text}" is within the side margins (x ${x.toFixed(0)})`);
      assert.ok(run.y > 45 * MM && run.y < height - 15 * MM, `${sheet.number}: "${run.text}" is above the title block strip and below the top margin (y ${run.y.toFixed(0)})`);
    }
  }
});

test("elevations and the section are not blank: each carries the filled outlines the design draws", async () => {
  const e = await exported();
  for (const number of ["ALT-03", "ALT-04", "ALT-05"]) {
    const { inks } = readMarks(e.pages[pageOf(e, number)]);
    assert.ok(inks.length > 100, `${number} draws its marks (${inks.length} strokes), not one ground line`);
  }
  const north = drawnMarks(e.project, "ALT-03", 100).filter((i) => i.kind === "path" && i.fill).length;
  assert.ok(north > 90, `the north elevation's walls are ${north} filled paths`);
  assert.ok(readMarks(e.pages[pageOf(e, "ALT-03")]).inks.filter((i) => i.paint === "both").length >= north, "and the PDF fills and outlines each of them");
});

test("a registered scale the drawing does not fit is replaced by the smallest standard scale that fits, and the sheet and the cover say so", async () => {
  const e = await exported({ scale: "1:20" });
  const runs = await pdfTextRuns(e.bytes, pageOf(e, "ALT-02"));
  const note = runs.find((r) => /registered 1:20/i.test(r.text));
  assert.ok(note, `the title block states the registered scale that did not fit: ${runs.map((r) => r.text).slice(-4).join(" // ")}`);
  const drawn = Number(/drawn at 1:(\d+)/i.exec(note.text)?.[1]);
  assert.ok(STANDARD_SCALES.includes(drawn) && drawn > 20, `the sheet is drawn at a standard scale above 1:20: 1:${drawn}`);
  // The smallest scale that fits, read off the drawing's own marks and the frame's size written out here (A3 landscape: 390 x 237 mm less a 5 mm inset all round, 380 x 227 mm): it fits, and no standard scale between 1:20 and it does.
  assert.ok(fitsFrame(e.project, "ALT-02", drawn), `the plan fits the frame at the scale drawn, 1:${drawn}`);
  const between = STANDARD_SCALES.filter((d) => d > 20 && d < drawn);
  assert.ok(between.length > 0 && between.every((d) => !fitsFrame(e.project, "ALT-02", d)), `none of the standard scales between 1:20 and 1:${drawn} (${between.join(", ")}) would have fitted, so the smallest that fits was taken`);
  assert.ok(runs.some((r) => r.text.includes(`Scale: 1:${drawn}`)), "the title block's scale is the scale drawn, not the one that did not fit");
  const studio = await centreOf(runNamed(runs, "STUDIO")), workshop = await centreOf(runNamed(runs, "WORKSHOP"));
  assert.ok(near(workshop.x - studio.x, 4500 / drawn * MM, 0.6), `the geometry is at the scale the title block states: 4500 mm at 1:${drawn} is ${(4500 / drawn * MM).toFixed(1)} pt, drawn ${(workshop.x - studio.x).toFixed(1)} pt`);
  const cover = (await pdfTextRuns(e.bytes, 0)).map((r) => r.text);
  assert.ok(cover.some((t) => t.includes(`1:20 (drawn 1:${drawn})`)), `the cover register lists the registered scale and the scale drawn: ${cover.filter((t) => t.includes("1:")).join(" // ")}`);
  // The registered 1:100 of the other fixture fits, so nothing is said.
  const fits = await exported();
  const fitsRuns = await pdfTextRuns(fits.bytes, pageOf(fits, "ALT-02"));
  assert.ok(!fitsRuns.some((r) => /registered|drawn at/i.test(r.text)), "a drawing that fits at its registered scale carries no note");
  assert.ok(!(await pdfTextRuns(fits.bytes, 0)).some((r) => r.text.includes("drawn 1:")), "and the cover register lists the registered scale alone");
});

test("a registered scale that is not a ratio (NTS) is drawn at the largest standard scale that fits, and the sheet and the cover say so", async () => {
  const e = await exported({ scale: "NTS" });
  const runs = await pdfTextRuns(e.bytes, pageOf(e, "ALT-02"));
  const note = runs.find((r) => /Registered scale "NTS" is not a ratio such as 1:100/.test(r.text));
  assert.ok(note, `the title block says the registered scale is not a ratio: ${runs.map((r) => r.text).slice(-4).join(" // ")}`);
  const drawn = Number(/drawn at 1:(\d+)/.exec(note.text)?.[1]);
  assert.ok(STANDARD_SCALES.includes(drawn), `the sheet is drawn at a standard scale: 1:${drawn}`);
  assert.ok(fitsFrame(e.project, "ALT-02", drawn), `the plan fits the frame at 1:${drawn}`);
  const larger = STANDARD_SCALES.filter((d) => d < drawn);
  assert.ok(larger.length > 0 && larger.every((d) => !fitsFrame(e.project, "ALT-02", d)), `no larger standard scale (${larger.join(", ")}) fits, so the largest that fits was taken`);
  assert.ok(runs.some((r) => r.text.includes(`Scale: 1:${drawn}`)) && !runs.some((r) => r.text.includes("Scale: NTS")), "the title block states the scale drawn");
  const studio = await centreOf(runNamed(runs, "STUDIO")), workshop = await centreOf(runNamed(runs, "WORKSHOP"));
  assert.ok(near(workshop.x - studio.x, 4500 / drawn * MM, 0.6), `the geometry is at the scale stated: ${(workshop.x - studio.x).toFixed(1)} pt for 4500 mm at 1:${drawn}`);
  const cover = (await pdfTextRuns(e.bytes, 0)).map((r) => r.text);
  assert.ok(cover.some((t) => t.includes(`NTS (drawn 1:${drawn})`)), `the cover register lists NTS and the scale drawn: ${cover.filter((t) => t.includes("NTS")).join(" // ")}`);
});

test("scaleNote and scaleCell word what the sheet and the cover register say", () => {
  const scale = (over: Partial<SheetScale>): SheetScale => ({ denominator: 100, registered: 100, registeredText: "1:100", changed: false, fits: true, ...over });
  assert.equal(scaleNote(scale({})), null, "drawn at its registered scale and fitting: nothing is said");
  assert.equal(scaleNote(scale({ denominator: 75, registered: 20, registeredText: "1:20", changed: true })), "Registered 1:20 does not fit this sheet; drawn at 1:75.");
  assert.equal(scaleNote(scale({ registered: null, registeredText: "NTS", changed: true })), 'Registered scale "NTS" is not a ratio such as 1:100; drawn at 1:100.');
  assert.equal(scaleNote(scale({ denominator: 5000, registered: 100, changed: true, fits: false })), "Registered 1:100 does not fit this sheet; drawn at 1:5000 and still larger than the sheet.");
  assert.equal(scaleNote(scale({ denominator: 10000, registered: 10000, registeredText: "1:10000", fits: false })), "Drawn at 1:10000 and still larger than the sheet.", "a drawing larger than the sheet at its own registered scale is said so too");
  assert.equal(scaleCell(undefined, "1:100"), "1:100", "a sheet whose stage did not resolve lists its registered scale");
  assert.equal(scaleCell(scale({}), "1:100"), "1:100");
  assert.equal(scaleCell(scale({ denominator: 75, registered: 20, registeredText: "1:20", changed: true }), "1:20"), "1:20 (drawn 1:75)");
});

test("the Download Issued PDF button is armed when React shows a hidden tree again: the issue history re-arms its mounted ref in the effect's setup, as every neighbouring component does", () => {
  // Found by the browser journey: after React hid and re-showed the tree (it runs only the cleanup of an effect on hiding and only the setup on showing), a cleanup-only effect left `mounted` false and the click on
  // Download Issued PDF returned before it did anything, with no message. This reads the component's source because the effect runs in a browser; the journey (proof/growth/2026-11-06-c13-alteration-pdf) presses the real button.
  const source = readFileSync(new URL("./AlterationIssueHistory.tsx", import.meta.url), "utf8");
  const effects = [...source.matchAll(/useEffect\(\(\) => \{([\s\S]*?)\}, \[[^\]]*\]\);/g)].map((m) => m[1]).filter((body) => body.includes("mounted.current = false"));
  assert.equal(effects.length, 1, "the history has one effect that marks the component unmounted");
  assert.ok(/mounted\.current = true;/.test(effects[0].split("return")[0]), "and its setup, not only its cleanup, sets the ref: the setup runs again when a hidden tree is shown");
  assert.ok(!/useEffect\(\(\) => \(\) =>[^;]*mounted\.current = false/.test(source), "no effect is a bare cleanup that clears the ref");
});

test("registeredDenominator reads 1:N and nothing else", () => {
  assert.equal(registeredDenominator("1:100"), 100);
  assert.equal(registeredDenominator(" 1 : 50 "), 50);
  assert.equal(registeredDenominator("1:12.5"), 12.5);
  assert.equal(registeredDenominator("1:1"), 1);
  for (const text of ["NTS", "", "1:0", "0:100", "2:1", "100", "1:-5", "1:abc", "1:100:2", "1:1e3"]) assert.equal(registeredDenominator(text), null, JSON.stringify(text));
});

test("fitSheetScale keeps the registered scale when the drawing fits and otherwise takes the smallest standard scale that does", () => {
  const area: [number, number] = [380, 227];
  assert.deepEqual(fitSheetScale([11560, 11760], area, 100), { denominator: 100, fits: true });
  assert.deepEqual(fitSheetScale([38000, 22700], area, 100), { denominator: 100, fits: true }, "exactly the frame still fits");
  assert.deepEqual(fitSheetScale([38001, 22700], area, 100), { denominator: 125, fits: true }, "a millimetre over: the next standard scale");
  assert.deepEqual(fitSheetScale([38000, 22701], area, 100), { denominator: 125, fits: true }, "the height decides as well as the width");
  assert.deepEqual(fitSheetScale([11560, 11760], area, 20), { denominator: 75, fits: true }, "1:20, 1:25 and 1:50 are too big for this drawing");
  assert.deepEqual(fitSheetScale([11560, 11760], area, 30), { denominator: 75, fits: true }, "a registered scale that is not a standard one is left for the next standard one");
  assert.deepEqual(fitSheetScale([3000, 2000], area, 30), { denominator: 30, fits: true }, "a registered scale that is not a standard one is kept when it fits");
  assert.deepEqual(fitSheetScale([11560, 11760], area, null), { denominator: 75, fits: true }, "no readable registered scale: the largest standard scale that fits");
  assert.deepEqual(fitSheetScale([3000, 2000], area, null), { denominator: 10, fits: true });
  assert.deepEqual(fitSheetScale([3000, 2000], area, 1), { denominator: 10, fits: true });
  assert.deepEqual(fitSheetScale([3_000_000, 2_000_000], area, 100), { denominator: 5000, fits: false }, "larger than the sheet at the smallest scale there is");
  assert.deepEqual(fitSheetScale([30_000_000, 20_000_000], area, 10000), { denominator: 10000, fits: false }, "a registered scale beyond the list is never replaced by a larger drawing");
  assert.deepEqual(fitSheetScale([3_000_000, 2_000_000], area, 10000), { denominator: 10000, fits: true }, "and a drawing that fits at it keeps it");
  const next = STANDARD_SCALES.filter((d, i, all) => i === 0 || d > all[i - 1]);
  assert.deepEqual([...STANDARD_SCALES], next, "the standard scales run in increasing order");
});
