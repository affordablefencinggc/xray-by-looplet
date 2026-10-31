import { test } from "node:test";
import assert from "node:assert/strict";
import { demonstration, validateProject, type ArchitectProject } from "./model.ts";
import { primitives } from "./drawing.ts";
import { NOTE_ARROW_LENGTH, NOTE_LINE_SPACING, NOTE_REFERENCE_SCALE, addNote, leaderGeometry, noteLines, noteSize } from "./notes.ts";
import { exportDrawingPdf, viewportBox } from "./sheets.ts";
import { exportDxf } from "./exchange.ts";
import { dxfReport } from "./conversionReport.ts";
import { authoredSheets } from "./authoredSheetSet.ts";
import { recordDrawingIssue } from "./issueHistory.ts";
import { reviewIssueSet } from "./issueSet.ts";
import { exportIssuedDrawingPdf } from "./issuedDrawingPdf.ts";
import { pdfTextRuns } from "./pdfTestReader.ts";

/**
 * C-12 (b): a note's height is the height of its letters ON PAPER. The editor draws at the reference scale of 1:50; a sheet draws the same note at the scale of its viewport, so the letters,
 * the distance between the lines and the arrowhead of the leader are all in paper millimetres at that scale; the PDF prints the height it was given, and a DXF is written for the sheet scale.
 */

const MM = 72 / 25.4;
const near = (a: number, b: number, tolerance = 1e-6) => Math.abs(a - b) <= tolerance;

/** One level with two notes: "Bin store" (one line, 2.5 mm by default, with a leader) and "Tiny" (1.5 mm, the smallest). */
function withNotes(name: string, scale: "50" | "100" | "200") {
  const base = validateProject(demonstration(name));
  base.sheet.scale = scale;
  base.address = "Issued address";
  base.designRevision = "A";
  const level = base.levels[0].id;
  let d = addNote(base, { levelId: level, point: [1000, 7000], text: "Bin store", leaderTo: [1000, 6200] });
  d = addNote(d, { levelId: level, point: [4500, -800], text: "Tiny", heightMm: 1.5 });
  d = addNote(d, { levelId: level, point: [8000, -3000], text: "Tall one\nsecond line", heightMm: 5 });
  return { design: d, level };
}
const textMarks = (p: ArchitectProject, level: string, scale?: number) => primitives(p, level, "plan", scale).filter((m) => m.kind === "text" && m.paperMm !== undefined);

test("the helpers size a note for any sheet scale, and give the editor's size when no scale is asked for", () => {
  assert.equal(NOTE_REFERENCE_SCALE, 50);
  assert.equal(noteSize({ heightMm: 5 }), 250, "the editor's size is unchanged");
  assert.equal(noteSize({ heightMm: 5 }, 100), 500);
  assert.equal(noteSize({ heightMm: 2 }, 20), 40);
  const lines = noteLines({ text: "one\ntwo", point: [100, 200], heightMm: 2 }, 100);
  assert.equal(lines[1].at[1] - lines[0].at[1], 2 * 100 * NOTE_LINE_SPACING);
  const g = leaderGeometry({ point: [0, 0], leaderTo: [4000, 3000], heightMm: 2.5 }, 200)!;
  assert.ok(near(Math.hypot(g.wings[0][0] - 4000, g.wings[0][1] - 3000), 2.5 * 200 * NOTE_ARROW_LENGTH), "the arrowhead is as long on paper at 1:200 as at 1:50");
});

test("the plan primitives size a note for the scale they are asked for, and the editor's call is unchanged", () => {
  const { design, level } = withNotes("paper-primitives", "100");
  const editor = textMarks(design, level);
  assert.equal(editor.find((m) => m.text === "Bin store")!.size, 125, "no scale asked for: the 1:50 editor size");
  const at100 = textMarks(design, level, 100), at20 = textMarks(design, level, 20);
  assert.equal(at100.find((m) => m.text === "Bin store")!.size, 250);
  assert.equal(at20.find((m) => m.text === "Bin store")!.size, 50);
  const tall = (marks: typeof at100) => marks.filter((m) => m.id === design.placedNotes![2].id);
  assert.equal(tall(at100)[1].center![1] - tall(at100)[0].center![1], 5 * 100 * NOTE_LINE_SPACING, "the second line is a line spacing below the first on paper");
  assert.ok(at100.every((m) => m.paperMm !== undefined), "every note text still says its paper height");
  // The leader's arrowhead is as long on paper at the asked-for scale: two wings of 0.9 times the letter size, beside the leader itself.
  const wings = (scale?: number) => primitives(design, level, "plan", scale).filter((m) => m.kind === "line" && m.id === design.placedNotes![0].id).map((m) => Math.hypot(m.points![1][0] - m.points![0][0], m.points![1][1] - m.points![0][1]));
  assert.ok(near(wings(100)[1], 2.5 * 100 * NOTE_ARROW_LENGTH) && near(wings(100)[2], 2.5 * 100 * NOTE_ARROW_LENGTH), `wings at 1:100: ${wings(100)}`);
  assert.ok(near(wings()[1], 2.5 * 50 * NOTE_ARROW_LENGTH), "the editor's arrowhead is unchanged");
  assert.ok(near(wings(100)[0], 800), "and the leader itself still runs from the note to its point");
});

test("the marks of a sheet viewport are the note at the viewport's scale: its letters are as tall on paper at 1:50, 1:100 and 1:200", () => {
  for (const scale of ["50", "100", "200"] as const) {
    const { design } = withNotes("paper-viewport-" + scale, scale);
    const viewport = { id: "v", view: "plan" as const, levelId: design.levels[0].id, x: 12, y: 12, width: 380, height: 240, scale };
    const { items } = viewportBox(design, viewport);
    for (const mark of items.filter((m) => m.kind === "text" && m.paperMm !== undefined)) {
      assert.ok(near(mark.size! / Number(scale), mark.paperMm!), `${mark.text} at 1:${scale}: ${mark.size} design mm is ${mark.size! / Number(scale)} mm on paper, expected ${mark.paperMm}`);
    }
  }
});

test("the PDF prints a note at the height it was given at every sheet scale, even below the legibility floor of ordinary text", async () => {
  for (const scale of ["50", "100", "200"] as const) {
    const { design } = withNotes("paper-pdf-" + scale, scale);
    const runs = await pdfTextRuns(await exportDrawingPdf(design));
    const size = (text: string) => runs.find((r) => r.text === text)!.size;
    assert.ok(near(size("Bin store"), 2.5 * MM, 1e-3), `1:${scale}: Bin store ${size("Bin store")} pt, expected ${2.5 * MM}`);
    assert.ok(near(size("Tall one"), 5 * MM, 1e-3), `1:${scale}: Tall one ${size("Tall one")} pt`);
    assert.ok(near(size("Tiny"), 1.5 * MM, 1e-3), `1:${scale}: a 1.5 mm note is ${size("Tiny")} pt, not lifted to the 5.5 pt floor`);
    assert.ok(size("Tiny") < 5.5);
  }
});

test("ordinary text on a sheet keeps the legibility floor of 5.5 points", async () => {
  const { design } = withNotes("paper-floor", "200");
  const runs = await pdfTextRuns(await exportDrawingPdf(design));
  const room = design.roomTags[0].name;
  const roomRun = runs.find((r) => r.text.includes(room));
  assert.ok(roomRun && roomRun.size >= 5.5 - 1e-6, `${room}: ${roomRun?.size}`);
});

test("an issued PDF prints a frozen note at its paper height as well", async () => {
  const { design } = withNotes("paper-issued-pdf", "100");
  const id = authoredSheets(design).activeId;
  const issued = recordDrawingIssue(design, reviewIssueSet(design, [id], "Tender"), new Date("2026-11-01T00:00:00Z"), () => "issue-a");
  const runs = await pdfTextRuns((await exportIssuedDrawingPdf(issued.issues![0], id)).bytes);
  assert.ok(near(runs.find((r) => r.text === "Bin store")!.size, 2.5 * MM, 1e-3));
  assert.ok(near(runs.find((r) => r.text === "Tiny")!.size, 1.5 * MM, 1e-3));
});

/** The TEXT entities of a DXF: their string and height (group 1 and group 40). */
function dxfTexts(dxf: string) {
  const rows = dxf.split("\n"), out: { text: string; height: number }[] = [];
  let current: { text?: string; height?: number } | undefined;
  for (let i = 0; i + 1 < rows.length; i += 2) {
    const code = rows[i].trim(), value = rows[i + 1];
    if (code === "0") { if (current?.text !== undefined) out.push(current as { text: string; height: number }); current = value === "TEXT" ? {} : undefined; }
    else if (current && code === "40") current.height = Number(value);
    else if (current && code === "1") current.text = value;
  }
  if (current?.text !== undefined) out.push(current as { text: string; height: number });
  return out;
}

test("the DXF writes a note's letters at their paper height times the sheet scale, so they plot at that height", async () => {
  for (const scale of ["50", "100", "200"] as const) {
    const { design } = withNotes("paper-dxf-" + scale, scale);
    const texts = dxfTexts(await exportDxf(design));
    const height = (text: string) => texts.find((t) => t.text === text)!.height;
    assert.equal(height("Bin store"), 2.5 * Number(scale), `1:${scale}`);
    assert.equal(height("Tiny"), 1.5 * Number(scale));
    assert.equal(height("Tall one"), 5 * Number(scale));
    assert.equal(height("second line"), 5 * Number(scale));
  }
});

test("the DXF report says how a note's height was written, and says nothing when the design has no notes", () => {
  const { design } = withNotes("paper-report", "100");
  const entry = dxfReport(design).kept.find((e) => e.id === "notes")!;
  assert.ok(entry, "a kept entry for the notes");
  assert.equal(entry.count, 3);
  assert.match(entry.detail, /sheet scale \(1:100\)/);
  assert.match(entry.detail, /plot at that height at 1:100/);
  assert.match(entry.detail, /paper height/);
  assert.match(dxfReport(withNotes("paper-report-200", "200").design).kept.find((e) => e.id === "notes")!.detail, /sheet scale \(1:200\)/);
  assert.equal(dxfReport(validateProject(demonstration("paper-report-none"))).kept.some((e) => e.id === "notes"), false);
});
