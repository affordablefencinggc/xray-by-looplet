import test from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { demonstration, validateProject } from "./model.ts";
import { primitives } from "./drawing.ts";
import { exportDrawingPdf, exportIssueSetPdf, sheetViewports } from "./sheets.ts";
import { authoredSheets } from "./authoredSheetSet.ts";
import { recordDrawingIssue } from "./issueHistory.ts";
import { reviewIssueSet } from "./issueSet.ts";
import { issuedDrawing } from "./issuedDrawing.ts";

// C-13: the exported PDF carries the same declared styles as the screen drawing. The screen draws each primitive at its declared width in
// drawing units; the PDF draws it at width x (paper mm per drawing mm) points, limited to a legible band. This reads the PDF's own drawing
// operators and compares them with the primitives the screen uses, so a style that drifts between the two fails here.
const MIN_PT = 0.18, MAX_PT = 0.9;

function contentOperators(bytes: Uint8Array): string[] {
  const text = Buffer.from(bytes).toString("latin1");
  const out: string[] = [];
  // The delimiter before "endstream" is the single LF pdf-lib writes. An optional CR in the pattern would take a data byte 0x0D (a deflate stream can end in one) for part of it and drop that stream.
  for (const m of text.matchAll(/stream\r?\n([\s\S]*?)\nendstream/g)) {
    try { out.push(inflateSync(Buffer.from(m[1], "latin1")).toString("latin1")); } catch { /* not a deflated content stream */ }
  }
  return out;
}

/** Stroke width and stroke colour pairs in drawing order, taken from `w` and `RG` operators. */
function strokes(content: string): Array<{ width: number; rgb: string }> {
  const list: Array<{ width: number; rgb: string }> = [];
  let width = 1, rgb = "0 0 0";
  for (const line of content.split(/\r?\n/)) {
    const w = line.match(/^(-?[\d.]+) w$/); if (w) width = Number(w[1]);
    const c = line.match(/^([\d.]+) ([\d.]+) ([\d.]+) RG$/); if (c) rgb = `${c[1]} ${c[2]} ${c[3]}`;
    if (/^S$|^s$|^B$|^b$|^B\*$/.test(line)) list.push({ width, rgb });
  }
  return list;
}
const hex = (h: string) => { const v = h.replace("#", ""); return [0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16) / 255); };
const close = (a: number, b: number) => Math.abs(a - b) < 0.002;

test("every line the screen draws is drawn in the PDF with its declared width (within the legible band) and its declared colour", async () => {
  const project = validateProject(demonstration("job-c13"));
  const bytes = await exportDrawingPdf(project);
  const pdfStrokes = contentOperators(bytes).flatMap(strokes);
  assert.ok(pdfStrokes.length > 50, "the PDF has drawing operators: " + pdfStrokes.length);
  const mm = 72 / 25.4;
  const expected: Array<{ width: number; rgb: number[]; id?: string }> = [];
  for (const v of sheetViewports(project)) {
    const s = mm / Number(v.scale);
    for (const item of primitives(project, v.levelId, v.view)) {
      if (item.kind !== "line" || !item.stroke) continue;
      expected.push({ width: Math.max(MIN_PT, Math.min(MAX_PT, (item.width ?? 10) * s)), rgb: hex(item.stroke), id: item.id });
    }
  }
  assert.ok(expected.length > 50);
  // Every expected (width, colour) pair must be present in the PDF at least as often as the screen draws it.
  const key = (w: number, c: number[]) => `${w.toFixed(2)}|${c.map(x => x.toFixed(3)).join(" ")}`;
  const have = new Map<string, number>();
  for (const s of pdfStrokes) have.set(key(s.width, s.rgb.split(" ").map(Number)), (have.get(key(s.width, s.rgb.split(" ").map(Number))) ?? 0) + 1);
  const want = new Map<string, number>();
  for (const e of expected) want.set(key(e.width, e.rgb), (want.get(key(e.width, e.rgb)) ?? 0) + 1);
  const missing: string[] = [];
  for (const [k, n] of want) if ((have.get(k) ?? 0) < n) missing.push(`${k} wanted ${n} found ${have.get(k) ?? 0}`);
  assert.deepEqual(missing, [], "styles on screen that the PDF does not carry");
});

test("line weights do not collapse in the PDF, no stroke has a zero width, and the screen draws each primitive at its declared width", async () => {
  const project = validateProject(demonstration("job-c13"));
  const pdfStrokes = contentOperators(await exportDrawingPdf(project)).flatMap(strokes);
  assert.ok(new Set(pdfStrokes.map(s => s.width.toFixed(2))).size >= 3, "at least three distinct line weights survive into the PDF");
  assert.ok(pdfStrokes.every(s => s.width > 0), "no stroke is drawn at zero width");
  const screen = (await import("node:fs")).readFileSync(new URL("./DrawingPrimitives.tsx", import.meta.url), "utf8");
  assert.ok(screen.includes("(p.width ?? 10)") && screen.includes("p.id === selected ? Math.max(p.width ?? 10, 24)"), "the screen draws a primitive at its declared width, wider only when selected");
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// C-13 (second pass): every kind of mark is compared, not only straight lines, and a person can declare a plot style.
//
// The reader below follows the PDF graphics state (q/Q, cm, w, RG, rg, d, Tf) so that a filled path drawn through a scale transform, a circle,
// an arc and a line of text are measured in the units the paper sees: effective stroke width in points, stroke and fill colour, text size.
// ---------------------------------------------------------------------------------------------------------------------------------------
import { PDFDocument } from "pdf-lib";
import { viewportBox } from "./sheets.ts";
import { describeArchitectChange } from "./editingFeedback.ts";
import { PLOT_ROLES, plotStylesSchema, type PlotRole } from "./plotStyles.ts";

type Ink = { paint: "stroke" | "both" | "fill"; width: number; stroke: number[]; fill: number[]; dash: boolean };
type TextRun = { size: number; fill: number[] };
const NUM = "(-?[\\d.]+(?:e[+-]?\\d+)?)";
function readMarks(content: string): { inks: Ink[]; texts: TextRun[] } {
  const inks: Ink[] = [], texts: TextRun[] = [];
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
async function marksOf(project: ReturnType<typeof validateProject>) {
  const parsed = contentOperators(await exportDrawingPdf(project)).map(readMarks);
  return { inks: parsed.flatMap((p) => p.inks), texts: parsed.flatMap((p) => p.texts) };
}
const rgbKey = (c: number[]) => c.map((x) => x.toFixed(3)).join(" ");
const tally = (keys: string[]) => keys.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<string, number>());
/** Keys in `want` that `have` carries fewer times than the screen draws them. */
function shortfall(want: Map<string, number>, have: Map<string, number>) {
  const out: string[] = [];
  for (const [k, n] of want) if ((have.get(k) ?? 0) < n) out.push(`${k} wanted ${n} found ${have.get(k) ?? 0}`);
  return out;
}
const STROKE_KINDS = new Set(["line", "path", "circle", "arc"]);
const MM = 72 / 25.4;
const clampPt = (pt: number) => Math.max(MIN_PT, Math.min(MAX_PT, pt));
const strokedKey = (i: Ink) => `${i.width.toFixed(2)}|${rgbKey(i.stroke)}`;

test("C-13: every mark the screen draws, not only lines, is in the PDF with its width, stroke colour, fill colour and text size", async () => {
  const project = validateProject(demonstration("job-c13-all"));
  const { inks, texts } = await marksOf(project);
  const strokeWant: string[] = [], fillWant: string[] = [], textWant: string[] = [];
  const kinds = new Set<string>();
  for (const v of sheetViewports(project)) {
    const s = MM / Number(v.scale);
    for (const item of primitives(project, v.levelId, v.view)) {
      kinds.add(item.kind);
      if (item.kind === "text") { textWant.push(`${Math.max(5.5, (item.size ?? 150) * s).toFixed(2)}|${rgbKey(hex(item.fill ?? "#333333"))}`); continue; }
      strokeWant.push(`${clampPt((item.width ?? 10) * s).toFixed(2)}|${rgbKey(hex(item.stroke ?? "#333333"))}`);
      if (item.fill) fillWant.push(rgbKey(hex(item.fill)));
    }
  }
  assert.deepEqual([...kinds].sort(), ["arc", "circle", "line", "path", "text"], "the demonstration exercises every kind of mark");
  const strokeHave = tally(inks.filter((i) => i.paint !== "fill").map(strokedKey));
  const fillHave = tally(inks.filter((i) => i.paint !== "stroke").map((i) => rgbKey(i.fill)));
  const textHave = tally(texts.map((t) => `${t.size.toFixed(2)}|${rgbKey(t.fill)}`));
  assert.deepEqual(shortfall(tally(strokeWant), strokeHave), [], "strokes (lines, filled paths, circles, arcs) the screen draws that the PDF does not carry");
  assert.deepEqual(shortfall(tally(fillWant), fillHave), [], "fill colours the screen draws that the PDF does not carry");
  assert.deepEqual(shortfall(tally(textWant), textHave), [], "text sizes and colours the screen draws that the PDF does not carry");
});

test("C-13: every mark the drawing makes names the role a plot style can address", () => {
  const project = validateProject(demonstration("job-c13-roles"));
  const seen = new Set<string>();
  for (const view of ["plan", "section", "north", "east", "schedule"] as const)
    for (const item of primitives(project, project.levels[0].id, view)) {
      assert.ok(item.role && (PLOT_ROLES as readonly string[]).includes(item.role), `a ${item.kind} in the ${view} view has no plot role (id ${item.id})`);
      if (item.kind === "text") assert.equal(item.role, "text", "all text is the text role");
      seen.add(item.role!);
    }
  for (const role of PLOT_ROLES) assert.ok(seen.has(role), `the demonstration draws something in the ${role} role`);
});

test("C-13: a record with no plot styles stays valid; declared styles validate and round-trip; vague or out-of-range ones are refused", () => {
  const base = demonstration("job-c13-schema");
  assert.equal(validateProject(JSON.parse(JSON.stringify(base))).plotStyles, undefined, "an earlier record has no plot styles");
  const declared = { wall: { colour: "#112233", weightMm: 0.5 }, text: { colour: "#005588" } };
  const round = validateProject(JSON.parse(JSON.stringify({ ...base, plotStyles: declared })));
  assert.deepEqual(round.plotStyles, declared);
  for (const [why, styles] of [
    ["an unknown role", { bogus: { colour: "#000000" } }],
    ["a colour that is not six hex digits", { wall: { colour: "red" } }],
    ["a weight above 2 mm", { wall: { weightMm: 2.5 } }],
    ["a weight below 0.05 mm", { wall: { weightMm: 0.01 } }],
    ["an entry that sets nothing", { wall: {} }],
    ["a text style that sets only a weight (no colour)", { text: { weightMm: 0.3 } }],
    ["a weight on text, beside a valid colour", { text: { colour: "#000000", weightMm: 0.3 } }],
    ["an unknown field", { wall: { colour: "#000000", dashed: true } }],
  ] as const)
    assert.throws(() => validateProject({ ...base, plotStyles: styles }), Error, why);
  assert.ok(plotStylesSchema.safeParse({}).success, "an empty table is the same as none");
});

test("C-13: declared colour and paper weight reach the PDF for the role they name, in points, without the legible-band clamp", async () => {
  const declared = {
    wall: { colour: "#112233", weightMm: 0.5 },
    hatch: { colour: "#445566", weightMm: 0.09 },
    opening: { colour: "#665544", weightMm: 0.35 },
    swing: { colour: "#334455", weightMm: 0.13 },
    dimension: { colour: "#aa1100", weightMm: 0.18 },
    grid: { colour: "#007755", weightMm: 0.25 },
    section: { colour: "#770077", weightMm: 0.7 },
    text: { colour: "#005588" },
  } as const;
  const project = validateProject({ ...demonstration("job-c13-declared"), plotStyles: declared });
  const { inks, texts } = await marksOf(project);
  // Unstyled and role-tagged: the expectation comes from the declaration, never from applyPlotStyles.
  const raw = primitives(project, project.levels[0].id, "plan");
  for (const [role, style] of Object.entries(declared) as [PlotRole, { colour: string; weightMm?: number }][]) {
    const members = raw.filter((i) => i.role === role);
    assert.ok(members.length > 0, `the plan has marks in the ${role} role`);
    if (role === "text") {
      const have = texts.filter((t) => rgbKey(t.fill) === rgbKey(hex(style.colour))).length;
      assert.ok(have >= members.length, `${role}: ${members.length} text runs in ${style.colour}, the PDF has ${have}`);
      continue;
    }
    const strokeMembers = members.filter((i) => STROKE_KINDS.has(i.kind));
    const want = (style.weightMm! * MM).toFixed(2);
    const have = inks.filter((i) => i.paint !== "fill" && rgbKey(i.stroke) === rgbKey(hex(style.colour)) && i.width.toFixed(2) === want).length;
    assert.ok(have >= strokeMembers.length, `${role}: ${strokeMembers.length} strokes should be ${style.weightMm} mm (${want} pt) in ${style.colour}, the PDF has ${have}`);
  }
  assert.ok(0.5 * MM > MAX_PT, "a declared 0.5 mm line is wider than the old 0.9 pt ceiling, and it is drawn at its declared width");
});

test("C-13: roles that are not declared keep the default style, and an empty table changes nothing", async () => {
  const base = demonstration("job-c13-undeclared");
  const plain = await marksOf(validateProject(base));
  const empty = await marksOf(validateProject({ ...base, plotStyles: {} }));
  assert.deepEqual(empty, plain, "an empty plot-style table plots exactly like no table");
  const styled = await marksOf(validateProject({ ...base, plotStyles: { wall: { colour: "#112233", weightMm: 0.5 } } }));
  const WALL_INK = rgbKey(hex("#424952"));
  const others = (m: Awaited<ReturnType<typeof marksOf>>) =>
    tally(m.inks.filter((i) => rgbKey(i.stroke) !== WALL_INK).map((i) => `${i.paint}|${i.width.toFixed(3)}|${rgbKey(i.stroke)}|${i.dash}`));
  assert.deepEqual(shortfall(others(plain), others(styled)), [], "declaring the wall role leaves every other stroke in the PDF as it was");
  assert.equal(styled.texts.length, plain.texts.length, "no text is added or dropped");
});

test("C-13: the on-screen paper preview and the PDF draw the same declared style (one path through viewportBox)", () => {
  const declared = { wall: { colour: "#112233", weightMm: 0.5 }, dimension: { weightMm: 0.18 } } as const;
  const project = validateProject({ ...demonstration("job-c13-preview"), plotStyles: declared });
  for (const v of sheetViewports(project)) {
    const scale = Number(v.scale), { items } = viewportBox(project, v);
    const walls = items.filter((i) => i.role === "wall"), dims = items.filter((i) => i.role === "dimension");
    assert.ok(walls.length > 0 && dims.length > 0);
    for (const w of walls) { assert.equal(w.stroke, "#112233"); assert.ok(Math.abs((w.width ?? 0) - 0.5 * scale) < 1e-9, `preview wall width ${w.width} should be 0.5 mm at 1:${scale}`); }
    for (const d of dims) { assert.ok(Math.abs((d.width ?? 0) - 0.18 * scale) < 1e-9); assert.equal(d.stroke, "#414952", "a weight-only entry leaves the colour alone"); }
  }
});

test("C-13: the declared table travels with the PDF, so a printed sheet can be checked against what was declared", async () => {
  const declared = { wall: { colour: "#112233", weightMm: 0.5 }, text: { colour: "#005588" } };
  const styled = await PDFDocument.load(await exportDrawingPdf(validateProject({ ...demonstration("job-c13-meta"), plotStyles: declared })));
  const keywords = styled.getKeywords() ?? "";
  assert.ok(keywords.includes("plotstyle:wall:#112233:0.5mm"), keywords);
  assert.ok(keywords.includes("plotstyle:text:#005588"), keywords);
  const plain = await PDFDocument.load(await exportDrawingPdf(validateProject(demonstration("job-c13-meta2"))));
  assert.ok(!(plain.getKeywords() ?? "").includes("plotstyle"), "a sheet with no declared table says nothing about one");
});

test("C-13: Undo names a plot-style change, and a settings change that is not one keeps its old name", () => {
  const before = validateProject(demonstration("job-c13-undo"));
  const styled = validateProject({ ...before, plotStyles: { wall: { colour: "#112233" } } });
  assert.equal(describeArchitectChange(before, styled), "change plot styles");
  assert.equal(describeArchitectChange(styled, before), "change plot styles");
  assert.equal(describeArchitectChange(before, { ...before, address: "elsewhere" }), "change design settings");
});

// ---- an issued drawing keeps what it was issued with (review finding: issue snapshots dropped the plot styles) ---------------------------------------

const inkKey = (i: Ink) => `${i.paint}|${i.width.toFixed(2)}|${rgbKey(i.stroke)}|${rgbKey(i.fill)}|${i.dash}`;
const textKey = (t: TextRun) => `${t.size.toFixed(2)}|${rgbKey(t.fill)}`;
const asObject = (counts: Map<string, number>) => Object.fromEntries([...counts].sort(([a], [b]) => (a < b ? -1 : 1)));

function styledIssueProject(id: string) {
  const base = demonstration(id);
  return validateProject({
    ...base,
    address: "Issued address",
    designRevision: "A",
    plotStyles: { wall: { colour: "#112233", weightMm: 0.5 }, dimension: { colour: "#445566", weightMm: 0.25 }, text: { colour: "#665544" } },
    freeDimensions: [{ id: "fd-issued", revision: 1, levelId: base.levels[0].id, a: [1000, 1000], b: [4000, 2000], offset: 650 }],
  });
}

test("C-13: a drawing recreated from a saved issue keeps the plot styles and free dimensions it was issued with, and plots the same marks as the sheet that was issued", async () => {
  const issued = styledIssueProject("c13-issued-styles");
  const sheetId = authoredSheets(issued).activeId;
  const atIssue = await marksOf(issued);
  const recorded = recordDrawingIssue(issued, reviewIssueSet(issued, [sheetId], "Tender"), new Date("2026-10-28T00:00:00Z"), () => "issue-1");

  // Later the live design changes: its styles are reset and the free dimension is removed.
  const later = JSON.parse(JSON.stringify(recorded));
  delete later.plotStyles;
  later.freeDimensions = [];
  const live = validateProject(later);
  assert.equal(live.plotStyles, undefined, "the live design no longer declares styles");

  const recreated = issuedDrawing(live.issues![0], sheetId);
  assert.deepEqual(recreated.plotStyles, issued.plotStyles, "the styles the sheet was issued with come back");
  assert.deepEqual(recreated.freeDimensions, issued.freeDimensions, "so do its free dimensions");
  const again = await marksOf(recreated);
  assert.deepEqual(asObject(tally(again.inks.map(inkKey))), asObject(tally(atIssue.inks.map(inkKey))), "the strokes and fills are the issued ones, in the issued inks and weights");
  assert.deepEqual(asObject(tally(again.texts.map(textKey))), asObject(tally(atIssue.texts.map(textKey))), "the text sizes and colours are the issued ones");
});

test("C-13: the issued PDF set names the declared plot styles in its keywords, and an issue made without any says nothing about them", async () => {
  const issued = styledIssueProject("c13-issue-keywords");
  const sheetId = authoredSheets(issued).activeId;
  const set = await PDFDocument.load(await exportIssueSetPdf(issued, reviewIssueSet(issued, [sheetId], "Tender"), new Date("2026-10-28T00:00:00Z")));
  const keywords = set.getKeywords() ?? "";
  assert.ok(keywords.includes("plotstyle:wall:#112233:0.5mm"), keywords);
  assert.ok(keywords.includes("plotstyle:dimension:#445566:0.25mm"), keywords);
  assert.ok(keywords.includes("plotstyle:text:#665544"), keywords);

  const plain = validateProject(demonstration("c13-issue-keywords-plain"));
  const plainId = authoredSheets(plain).activeId;
  const plainSet = await PDFDocument.load(await exportIssueSetPdf(plain, reviewIssueSet(plain, [plainId], "Tender"), new Date("2026-10-28T00:00:00Z")));
  assert.ok(!(plainSet.getKeywords() ?? "").includes("plotstyle"), "no table declared, nothing said");
});

test("C-13: all ten roles reach the PDF across views and scales: level lines in a section and an elevation, drawn lines, circles and arcs, at 1:50, 1:100 and 1:200", async () => {
  const base = demonstration("c13-all-views");
  const level = base.levels[0].id;
  const declared = {
    wall: { colour: "#010203", weightMm: 0.5 },
    hatch: { colour: "#040506", weightMm: 0.09 },
    opening: { colour: "#070809", weightMm: 0.35 },
    swing: { colour: "#0a0b0c", weightMm: 0.13 },
    dimension: { colour: "#0d0e0f", weightMm: 0.18 },
    drawn: { colour: "#101112", weightMm: 0.25 },
    grid: { colour: "#131415", weightMm: 0.7 },
    section: { colour: "#161718", weightMm: 1 },
    level: { colour: "#191a1b", weightMm: 0.3 },
    text: { colour: "#1c1d1e" },
  } as const;
  const project = validateProject({
    ...base,
    lines: [{ id: "l1", revision: 1, levelId: level, a: [500, 500], b: [3500, 900] }],
    circles: [{ id: "c1", revision: 1, levelId: level, center: [6000, 1500], radius: 700 }],
    arcs: [{ id: "a1", revision: 1, levelId: level, center: [6500, 4500], radius: 900, startAngle: 0, endAngle: Math.PI / 2, clockwise: false }],
    sheet: {
      ...base.sheet,
      size: "A1",
      viewports: [
        { id: "vp-plan-50", view: "plan", levelId: level, x: 20, y: 20, width: 300, height: 220, scale: "50" },
        { id: "vp-section-100", view: "section", levelId: level, x: 340, y: 20, width: 260, height: 220, scale: "100" },
        { id: "vp-east-100", view: "east", levelId: level, x: 20, y: 260, width: 260, height: 220, scale: "100" },
        { id: "vp-plan-200", view: "plan", levelId: level, x: 340, y: 260, width: 260, height: 220, scale: "200" },
      ],
    },
    plotStyles: declared,
  });
  const views = sheetViewports(project);
  assert.deepEqual(views.map((v) => `${v.view}@1:${v.scale}`).sort(), ["east@1:100", "plan@1:200", "plan@1:50", "section@1:100"]);
  const { inks, texts } = await marksOf(project);
  // The expectation is the unstyled, role-tagged marks of every viewport and the declaration, never applyPlotStyles.
  const raw = views.flatMap((v) => primitives(project, v.levelId, v.view));
  for (const [role, style] of Object.entries(declared) as [PlotRole, { colour: string; weightMm?: number }][]) {
    const members = raw.filter((i) => i.role === role);
    assert.ok(members.length > 0, `the sheet has marks in the ${role} role`);
    if (role === "text") {
      const have = texts.filter((t) => rgbKey(t.fill) === rgbKey(hex(style.colour))).length;
      assert.ok(have >= members.length, `${role}: ${members.length} text runs in ${style.colour}, the PDF has ${have}`);
      continue;
    }
    const strokeMembers = members.filter((i) => STROKE_KINDS.has(i.kind));
    const want = (style.weightMm! * MM).toFixed(2);
    const have = inks.filter((i) => i.paint !== "fill" && rgbKey(i.stroke) === rgbKey(hex(style.colour)) && i.width.toFixed(2) === want).length;
    assert.ok(have >= strokeMembers.length, `${role}: ${strokeMembers.length} strokes should be ${style.weightMm} mm (${want} pt) in ${style.colour}, the PDF has ${have}`);
  }
});
