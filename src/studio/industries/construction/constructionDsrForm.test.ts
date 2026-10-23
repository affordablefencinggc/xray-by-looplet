import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateConstructionForm,
  constructionFormSchema,
  createEmptyConstructionDsrAttachment,
  createEmptyConstructionDsrLabour,
  createEmptyConstructionDsrPlant,
  createEmptyConstructionDsrReport,
  createEmptyConstructionDsrWork,
  createEmptyConstructionForm,
  type ConstructionForm,
} from "./constructionForm.ts";
import { constructionIssueSentence } from "./constructionIssueText.ts";

const hash = "a".repeat(64);
const report = (over = {}) => ({ ...createEmptyConstructionDsrReport(), reportId: "DSR-1", siteId: "SITE-A", reportDate: "2026-10-20", authorName: "Foreman", authorRole: "Site supervisor", createdAt: "2026-10-20T17:00:00+10:00", ...over });
const labour = (over = {}) => ({ ...createEmptyConstructionDsrLabour(), reportId: "DSR-1", trade: "Carpenter", workers: "3", hoursEach: "8", ...over });
const plant = (over = {}) => ({ ...createEmptyConstructionDsrPlant(), reportId: "DSR-1", item: "Excavator", hours: "6", ...over });
const work = (over = {}) => ({ ...createEmptyConstructionDsrWork(), reportId: "DSR-1", description: "Frame level 1 walls", ...over });
const attachment = (over = {}) => ({ ...createEmptyConstructionDsrAttachment(), reportId: "DSR-1", attachmentId: "P1", fileName: "P1.jpg", sha256: hash, authorName: "Foreman", capturedAt: "2026-10-20T09:30:00+10:00", ...over });
const form = (over: Partial<ConstructionForm> = {}): ConstructionForm => ({
  ...createEmptyConstructionForm(), dsrReports: [report()], dsrLabour: [labour(), labour({ trade: "Labourer", workers: "2", hoursEach: "7.5" })],
  dsrPlant: [plant()], dsrWork: [work()], dsrAttachments: [attachment()], ...over,
});
const row = (result: ReturnType<typeof calculateConstructionForm>, index = 0) => result.dailySiteReports!.reports[index];

test("labour hours are workers times hours each, plant hours add, and the weather is Unknown unless the author stated it", () => {
  const result = calculateConstructionForm(form());
  assert.equal(row(result).labourHours, 39);
  assert.equal(row(result).plantHours, 6);
  assert.equal(row(result).hoursLost, null);
  assert.equal(row(result).attachmentCount, 1);
  assert.equal(result.dailySiteReports!.consistent, true);
  assert.equal(result.rfiRegister, null);
  const stated = calculateConstructionForm(form({ dsrReports: [report({ weatherConditions: "Rain", weatherHoursLost: "2.5" })] }));
  assert.equal(row(stated).hoursLost, 2.5);
  const zero = calculateConstructionForm(form({ dsrReports: [report({ weatherConditions: "Fine", weatherHoursLost: "0" })] }));
  assert.equal(row(zero).hoursLost, 0);
});

test("hours add in exact hundredths with no floating-point drift", () => {
  const result = calculateConstructionForm(form({ dsrLabour: [labour({ workers: "3", hoursEach: "7.1" }), labour({ trade: "Labourer", workers: "1", hoursEach: "0.2" })], dsrPlant: [plant({ hours: "0.1" }), plant({ item: "Roller", hours: "0.2" })] }));
  assert.equal(row(result).labourHours, 21.5);
  assert.equal(row(result).plantHours, 0.3);
});

test("two reports for one site and date, an attachment outside the date, a repeated attachment and an empty report are reported", () => {
  const result = calculateConstructionForm(form({
    dsrReports: [report(), report({ reportId: "DSR-2" }), report({ reportId: "DSR-3", reportDate: "2026-10-21" })],
    dsrAttachments: [attachment({ capturedAt: "2026-10-19T09:30:00+10:00" }), attachment()],
  }));
  const kinds: string[] = result.dailySiteReports!.issues.map((issue) => issue.kind);
  for (const kind of ["duplicate-site-date", "attachment-captured-outside-report-date", "duplicate-attachment-id", "report-without-content"]) assert.ok(kinds.includes(kind), kind);
});

test("bad values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<ConstructionForm>, RegExp]> = [
    [{ dsrReports: [] }, /Daily site reports: enter at least one report before listing labour/],
    [{ dsrReports: [report(), report()] }, /Report 2: DSR-1 is listed more than once/],
    [{ dsrReports: [report({ reportDate: "2026-02-30" })] }, /Report 1 date: that is not a real calendar date/],
    [{ dsrReports: [report({ createdAt: "2026-10-20 17:00" })] }, /Report 1 created time: enter a real date and time with its time zone/],
    [{ dsrReports: [report({ authorName: "" })] }, /Report 1 author: enter the identifier/],
    [{ dsrReports: [report({ weatherHoursLost: "2" })] }, /Report 1 weather: enter the conditions to go with the hours lost/],
    [{ dsrReports: [report({ weatherConditions: "Rain", weatherHoursLost: "25" })] }, /Report 1 weather hours lost: more than the 24 hours in a day/],
    [{ dsrReports: [report({ weatherConditions: "Rain", weatherHoursLost: "1.234" })] }, /Report 1 weather hours lost: enter at most 2 decimal places/],
    [{ dsrLabour: [labour({ reportId: "DSR-9" })] }, /Labour line 1 report: DSR-9 is not in the list of reports/],
    [{ dsrLabour: [labour({ workers: "0" })] }, /Labour line 1 workers: enter a number greater than zero/],
    [{ dsrLabour: [labour({ hoursEach: "25" })] }, /Labour line 1 hours each: one entry cannot be more than 24 hours/],
    [{ dsrLabour: [labour({ hoursEach: "7.125" })] }, /Labour line 1 hours each: enter at most 2 decimal places/],
    [{ dsrPlant: [plant({ hours: "" })] }, /Plant line 1 hours: enter the hours/],
    [{ dsrWork: [work({ description: " " })] }, /Work record 1 description: enter the identifier/],
    [{ dsrAttachments: [attachment({ sha256: "nope" })] }, /Attachment 1 fingerprint: enter the 64-character lowercase hex SHA-256/],
    [{ dsrAttachments: [attachment({ authorName: "" })] }, /Attachment 1 author: enter the identifier/],
    [{ dsrAttachments: [attachment({ capturedAt: "" })] }, /Attachment 1 capture time: enter the date and time with its time zone/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateConstructionForm(form(over)), message);
});

test("blank rows are skipped and an older saved draft without report fields still opens", () => {
  const blank = { ...createEmptyConstructionForm(), dsrReports: [createEmptyConstructionDsrReport()], dsrLabour: [createEmptyConstructionDsrLabour()], dsrPlant: [createEmptyConstructionDsrPlant()], dsrWork: [createEmptyConstructionDsrWork()], dsrAttachments: [createEmptyConstructionDsrAttachment()] };
  assert.equal(calculateConstructionForm(blank).dailySiteReports, null);
  const { dsrReports, dsrLabour, dsrPlant, dsrWork, dsrAttachments, ...older } = createEmptyConstructionForm();
  void dsrReports; void dsrLabour; void dsrPlant; void dsrWork; void dsrAttachments;
  const parsed = constructionFormSchema.parse(older);
  assert.deepEqual([parsed.dsrReports, parsed.dsrLabour, parsed.dsrPlant, parsed.dsrWork, parsed.dsrAttachments], [[], [], [], [], []]);
});

test("each daily site report issue reads as one plain sentence", () => {
  assert.equal(constructionIssueSentence({ kind: "duplicate-report-id", reportId: "DSR-1" }), "Report DSR-1 is listed more than once.");
  assert.equal(constructionIssueSentence({ kind: "duplicate-site-date", siteId: "SITE-A", reportDate: "2026-10-20", reportIds: ["DSR-1", "DSR-2"] }), "Site SITE-A has more than one report for 2026-10-20 (DSR-1, DSR-2).");
  assert.equal(constructionIssueSentence({ kind: "duplicate-attachment-id", reportId: "DSR-1", attachmentId: "P1" }), "Report DSR-1 lists attachment P1 more than once.");
  assert.equal(constructionIssueSentence({ kind: "attachment-captured-outside-report-date", reportId: "DSR-1", attachmentId: "P1", capturedAt: "2026-10-19T09:30:00+10:00" }), "Report DSR-1: attachment P1 was captured at 2026-10-19T09:30:00+10:00, which is not on the report's date.");
  assert.equal(constructionIssueSentence({ kind: "report-without-content", reportId: "DSR-3" }), "Report DSR-3 has no labour, plant or work records.");
});
