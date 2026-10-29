import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument, PDFArray, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import { demonstration } from "./model.ts";
import { authoredSheets } from "./authoredSheetSet.ts";
import { recordDrawingIssue } from "./issueHistory.ts";
import { reviewIssueSet } from "./issueSet.ts";
import { exportIssuedDrawingPdf } from "./issuedDrawingPdf.ts";
import { pdfFontNames, pdfTextRuns, pdfTexts } from "./pdfTestReader.ts";
import { setPdfFontLoader, textKit } from "./pdfFonts.ts";

async function inspect(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes), page = doc.getPage(0);
  const contents = page.node.Contents()!;
  const streams = contents instanceof PDFArray ? contents.asArray().map(ref => doc.context.lookup(ref)) : [contents];
  const operators = streams.map(stream => Buffer.from(decodePDFRawStream(stream as PDFRawStream).decode()).toString()).join("\n");
  // The words are read the way a viewer reads them (pdfTestReader.ts): the file holds glyph numbers of the embedded fonts, not characters.
  const text = (await pdfTexts(bytes)).join("\n");
  return {doc,page,text,operators};
}

test("issued PDF preserves original geometry, metadata, dimensions and a recreated-file label", async () => {
  const p = demonstration("issued-pdf");p.name = "Issued project";p.address = "Original address";p.designRevision = "A";
  const id = authoredSheets(p).activeId;
  const ready = recordDrawingIssue(p, reviewIssueSet(p, [id], "Tender"), new Date("2026-09-12"), () => "issue-a");
  const baseline = await inspect((await exportIssuedDrawingPdf(ready.issues![0], id)).bytes);
  ready.name = "LIVE PROJECT";ready.address = "LIVE ADDRESS";ready.walls[0].b[0] += 4000;ready.roomTags[0].name = "LIVE ROOM";
  const result = await exportIssuedDrawingPdf(ready.issues![0], id), output = await inspect(result.bytes);
  assert.equal(output.doc.getPageCount(), 1);
  assert.ok(Math.abs(output.page.getWidth() - 420 * 72 / 25.4) < 1e-8);
  assert.ok(Math.abs(output.page.getHeight() - 297 * 72 / 25.4) < 1e-8);
  assert.equal(output.operators, baseline.operators);
  assert.match(output.text, /Issued project/);assert.match(output.text, /Original address/);
  assert.match(output.text, /HISTORICAL ISSUE/);assert.match(output.text, /Recreated from saved issue/);
  assert.doesNotMatch(output.text, /LIVE|SUPERSEDED/);
  assert.match(output.doc.getSubject()!, new RegExp(ready.issues![0].sheets[0].layoutHash));
  assert.match(result.filename, /rev-A-2026-09-12-issued\.pdf$/);
});

test("superseded PDF carries a watermark and replacement reference, including A1 paper", async () => {
  let p = demonstration("superseded-pdf");p.sheet.size = "A1";p.designRevision = "A";
  const id = authoredSheets(p).activeId;
  p = recordDrawingIssue(p, reviewIssueSet(p, [id], "Tender"), new Date("2026-09-12"), () => "issue-a");
  p.designRevision = "B";
  p = recordDrawingIssue(p, reviewIssueSet(p, [id], "Replacement"), new Date("2026-09-13"), () => "issue-b");
  const result = await exportIssuedDrawingPdf(p.issues![0], id), output = await inspect(result.bytes);
  assert.match(output.text, /SUPERSEDED/);
  assert.match(output.text, /Superseded by Rev B on 2026-09-13/);
  assert.ok(Math.abs(output.page.getWidth() - 841 * 72 / 25.4) < 1e-8);
  assert.ok(Math.abs(output.page.getHeight() - 594 * 72 / 25.4) < 1e-8);
  assert.match(result.filename, /superseded\.pdf$/);
  assert.match(output.doc.getTitle()!, /Rev A/);
});

test("incomplete or tampered issue records cannot be exported", async () => {
  const p = demonstration("bad-export"), id = authoredSheets(p).activeId;
  const issue = recordDrawingIssue(p, reviewIssueSet(p, [id], "Tender"), new Date("2026-09-12"), () => "issue-a").issues![0];
  const old = structuredClone(issue);delete old.snapshot;
  await assert.rejects(exportIssuedDrawingPdf(old, id), /complete drawing snapshot/);
  issue.sheets[0].layout.scale = "200";
  await assert.rejects(exportIssuedDrawingPdf(issue, id), /recorded hash/);
});

/** A design issued twice, so that the first issue is superseded: revision A (with the sign-off) and then revision B, both typed with the given text. */
function supersededIssue(revisionA: string, revisionB: string, checker: string, limitations: string) {
  let p = demonstration("issued-pdf-odd");
  p.designRevision = revisionA;
  const id = authoredSheets(p).activeId;
  p = recordDrawingIssue(p, reviewIssueSet(p, [id], "Tender", { signOff: { checker, limitations } }), new Date("2026-09-12"), () => "issue-a");
  p.designRevision = revisionB;
  p = recordDrawingIssue(p, reviewIssueSet(p, [id], "Replacement"), new Date("2026-09-13"), () => "issue-b");
  return { issue: p.issues![0], id };
}

test("PDF text: a recreated issued sheet is made when its revision, the revision that replaced it or its sign-off holds a character no font here can draw: each prints a question mark", async () => {
  const HAN = String.fromCharCode(0x56fe);
  const { issue, id } = supersededIssue(`A${HAN}`, `B${HAN}`, `Dana ${HAN}`, `Plans only ${HAN}`);
  const output = await inspect((await exportIssuedDrawingPdf(issue, id)).bytes);
  assert.match(output.text, /SUPERSEDED \| Rev A\? \| issued 2026-09-12/, "the stamp names the revision: " + output.text.split("\n").filter((l) => /SUPERSEDED/.test(l)).join(" | "));
  assert.match(output.text, /Superseded by Rev B\? on 2026-09-13/, "and the revision that replaced it");
  assert.match(output.text, /Checked by Dana \? \(typed, not verified\) \| Limits: Plans only \?/, "and the sign-off: " + output.text.split("\n").filter((l) => /Checked by/.test(l)).join(" | "));
});

test("PDF font: a recreated issued sheet prints a macron and a tick as themselves in the stamp, the line naming its replacement and the sign-off, in the bold face and in the regular one", async () => {
  const TICK = String.fromCharCode(0x2713), O_MACRON = String.fromCharCode(0x14c), A_MACRON = String.fromCharCode(0x101);
  const { issue, id } = supersededIssue(`A${TICK}`, `B${TICK}`, `Mere ${O_MACRON}t${A_MACRON}ne`, `Plans of ${O_MACRON}t${A_MACRON}huhu only ${TICK}`);
  const bytes = (await exportIssuedDrawingPdf(issue, id)).bytes, output = await inspect(bytes);
  assert.match(output.text, new RegExp(`SUPERSEDED \\| Rev A${TICK} \\| issued 2026-09-12 \\| Recreated from saved issue`), "the stamp: " + output.text.split("\n").filter((l) => /SUPERSEDED/.test(l)).join(" | "));
  assert.match(output.text, new RegExp(`Superseded by Rev B${TICK} on 2026-09-13`), "and the revision that replaced it");
  assert.match(output.text, new RegExp(`Checked by Mere ${O_MACRON}t${A_MACRON}ne \\(typed, not verified\\) \\| Limits: Plans of ${O_MACRON}t${A_MACRON}huhu only ${TICK}`), "and the sign-off: " + output.text.split("\n").filter((l) => /Checked by/.test(l)).join(" | "));
  const fonts = await pdfFontNames(bytes);
  assert.ok(fonts.some((name) => /^[A-Z]{6}\+LiberationSans-Bold$/.test(name)), "the stamp is in the bold face: " + fonts.join(", "));
  assert.ok(fonts.some((name) => /^[A-Z]{6}\+LiberationSans$/.test(name)), "the drawing under it in the regular face");
  assert.ok(fonts.includes("ZapfDingbats"), "and the tick in ZapfDingbats");
  const again = await exportIssuedDrawingPdf(issue, id);
  assert.equal((await inspect(again.bytes)).operators, output.operators, "a second export draws the same operators");
});

test("PDF font: a recreated issued sheet is still made, in Helvetica, when the TrueType font cannot be loaded, and then prints the old character set", async () => {
  const TICK = String.fromCharCode(0x2713), O_MACRON = String.fromCharCode(0x14c);
  const { issue, id } = supersededIssue(`A${TICK}`, "B", `Mere ${O_MACRON}tane`, "Plans only");
  setPdfFontLoader(async () => { throw Error("offline"); });
  try {
    const bytes = (await exportIssuedDrawingPdf(issue, id)).bytes, output = await inspect(bytes);
    assert.deepEqual(await pdfFontNames(bytes), ["Helvetica", "Helvetica-Bold"], "the drawing in Helvetica and the stamp in Helvetica Bold");
    assert.match(output.text, /SUPERSEDED \| Rev A\? \| issued 2026-09-12/, "the tick is a question mark again: " + output.text.split("\n").filter((l) => /SUPERSEDED/.test(l)).join(" | "));
    assert.match(output.text, /Checked by Mere \?tane \(typed, not verified\)/, "so is the macron");
  } finally {
    setPdfFontLoader(null);
  }
});

test("PDF layout: the sign-off line of a recreated issued sheet is inside the sheet frame, clear of the frame's bottom edge and of the scale bar, even at its longest, and the line naming the replacement stays in the margin below", async () => {
  const MM = 72 / 25.4;
  const limits = "Plans of structure, services and fire only; ".repeat(12).trim().slice(0, 500);
  const { issue, id } = supersededIssue("A", "B", "C".repeat(120), limits);
  const bytes = (await exportIssuedDrawingPdf(issue, id)).bytes, runs = await pdfTextRuns(bytes);
  const signOff = runs.find((run) => run.text.startsWith("Checked by")), scale = runs.find((run) => /5 m \/ 1:/.test(run.text)), replacement = runs.find((run) => run.text.startsWith("Superseded by"));
  assert.ok(signOff && scale && replacement, "the sign-off, the scale bar label and the replacement line are on the sheet");
  assert.ok(Math.abs(signOff.y - 10 * MM) < 0.05 && Math.abs(signOff.x - 12 * MM) < 0.05, `the sign-off is at 12 mm across and 10 mm up: ${signOff.x / MM}, ${signOff.y / MM}`);
  assert.ok(signOff.y - 8 * MM > 1.5 * MM, "so it is clear above the frame's bottom edge, 8 mm up");
  const bold = await textKit(await PDFDocument.create(), { bold: true });
  assert.ok(signOff.x + bold.width(signOff.text, 6.5) < scale.x - 1 * MM, "and it ends before the scale bar begins, even when truncated at its longest");
  assert.ok(signOff.text.endsWith("..."), "a sign-off that is longer than its room is shortened with an ellipsis: " + signOff.text.slice(-30));
  assert.ok(replacement.y < 8 * MM && replacement.y > 2 * MM, "the line naming the replacement stays in the margin below the frame");
});
