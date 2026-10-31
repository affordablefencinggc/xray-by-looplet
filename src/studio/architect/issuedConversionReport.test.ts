import test from "node:test";
import assert from "node:assert/strict";
import { authoredSheets } from "./authoredSheetSet.ts";
import { exportIssuedDrawingPdf } from "./issuedDrawingPdf.ts";
import { recordDrawingIssue } from "./issueHistory.ts";
import { reviewIssueSet } from "./issueSet.ts";
import { exportIssueSetPdf } from "./sheets.ts";
import { demonstration, uuid, validateProject } from "./model.ts";
import { issuedCallouts } from "./issuedCallouts.ts";
import { pdfTexts } from "./pdfTestReader.ts";
import { issueSetPdfReport, issuedDrawingPdfReport } from "./issuedConversionReport.ts";

const HAN = String.fromCodePoint(0x56fe);
const text = async (bytes: Uint8Array) => (await pdfTexts(bytes)).join("\n");

function twoSheetProject() {
  const p = demonstration("issued-report-two-sheets");
  const set = authoredSheets(p);
  const first = structuredClone(set.sheets.find(sheet => sheet.id === set.activeId)!);
  const second = structuredClone(first);
  second.id = uuid();
  second.name = `Second sheet ${HAN}`;
  second.layout.number = "A-102";
  second.layout.viewports = second.layout.viewports.map(viewport => ({ ...viewport, id: uuid(), scale: "100" }));
  p.sheetSet = { ...structuredClone(set), activeId: first.id, sheets: [first, second] };
  p.sheet = structuredClone(first.layout);
  p.name = `Synthetic ${HAN} studio`;
  return validateProject(p);
}

test("the issue-set report describes its register and every selected sheet against the PDF the exporter writes", async () => {
  const p = twoSheetProject();
  const set = authoredSheets(p);
  const review = reviewIssueSet(p, set.sheets.map(sheet => sheet.id), `Tender ${HAN}`);
  const issuedAt = new Date("2026-10-30T01:02:03Z");
  const report = issueSetPdfReport(review, issuedAt);
  const pdfText = await text(await exportIssueSetPdf(p, review, issuedAt));

  assert.equal(report.format, "pdf");
  assert.equal(report.name, "Issue-set PDF");
  assert.match(report.scope, /issue-register/);
  assert.match(report.scope, /A-101/);
  assert.match(report.scope, /A-102/);
  assert.match(report.scope, /any placed callouts/);
  assert.equal(report.kept.find(entry => entry.id === "issue-register")?.count, 1);
  assert.equal(report.kept.find(entry => entry.id === "sheet-pages")?.count, 2);
  assert.equal(report.kept.find(entry => entry.id === "viewports")?.count, 2);
  assert.equal(report.lost.find(entry => entry.id === "editable-design")?.count, null);
  assert.match(report.lost.find(entry => entry.id === "characters")?.detail ?? "", new RegExp(`Purpose: Tender ${HAN}.*Purpose: Tender \\?`));
  assert.match(pdfText, /Purpose: Tender \?/);
  assert.match(pdfText, /Synthetic \? studio/);
  assert.equal((await (await import("pdf-lib")).PDFDocument.load(await exportIssueSetPdf(p, review, issuedAt))).getPageCount(), 3);
});

test("a recreated issued-sheet report reads its saved issue, includes the added issue text, and matches the PDF", async () => {
  const p = demonstration("issued-report-history");
  p.name = `Frozen project ${HAN}`;
  p.designRevision = `A${HAN}`;
  const id = authoredSheets(p).activeId;
  const review = reviewIssueSet(p, [id], "For tender", {
    signOff: { checker: `Checker ${HAN}`, limitations: `Geometry only ${HAN}` },
  });
  const issuedAt = new Date("2026-10-29T11:12:13Z");
  const issue = recordDrawingIssue(p, review, issuedAt, () => "issue-report-1").issues![0];
  p.name = "Live project after issue";
  p.designRevision = "LIVE";

  const report = issuedDrawingPdfReport(issue, id);
  const pdfText = await text((await exportIssuedDrawingPdf(issue, id)).bytes);
  assert.equal(report.name, "Recreated issued sheet PDF");
  assert.match(report.scope, /saved issue/);
  assert.match(report.scope, /contains no callouts/);
  assert.doesNotMatch(report.scope, /and placed callouts/);
  assert.doesNotMatch(report.scope, /Live project after issue/);
  assert.equal(report.kept.find(entry => entry.id === "historical-record")?.count, 1);
  assert.match(report.lost.find(entry => entry.id === "characters")?.detail ?? "", new RegExp(`Rev A${HAN}.*prints as.*Rev A\\?`));
  assert.match(report.lost.find(entry => entry.id === "characters")?.detail ?? "", new RegExp(`Checker ${HAN}.*prints as.*Checker \\?`));
  assert.match(pdfText, /HISTORICAL ISSUE \| Rev A\? \| issued 2026-10-29/);
  assert.match(pdfText, /Checked by Checker \? \(typed, not verified\)/);
  assert.doesNotMatch(pdfText, /Live project after issue|LIVE/);
});

test("a recreated issued-sheet report counts the frozen callouts the PDF redraws", async () => {
  const p = twoSheetProject();
  const set = authoredSheets(p);
  const first = set.sheets[0]!;
  const second = set.sheets[1]!;
  const referenceId = "historic-callout";
  p.sheetReferences = [{ id: referenceId, label: "Section A", fromSheetId: first.id, toSheetId: second.id, toIssueId: null, createdAt: "2026-10-30T00:00:00.000Z" }];
  p.calloutPlacements = [{ referenceId, x: 180, y: 90 }];
  const review = reviewIssueSet(p, [first.id, second.id], "For tender");
  const issue = recordDrawingIssue(p, review, new Date("2026-10-30T01:02:03Z"), () => "issue-callout").issues![0]!;
  const callouts = issuedCallouts(issue, first.id, p);

  assert.equal(callouts.length, 1);
  const report = issuedDrawingPdfReport(issue, first.id, callouts);
  const pdfText = await text((await exportIssuedDrawingPdf(issue, first.id, { callouts })).bytes);
  assert.equal(report.kept.find(entry => entry.id === "callouts")?.count, 1);
  assert.match(report.scope, /contains 1 placed callout/);
  assert.match(pdfText, /Section A/);
  assert.match(pdfText, /A-102/);
});
