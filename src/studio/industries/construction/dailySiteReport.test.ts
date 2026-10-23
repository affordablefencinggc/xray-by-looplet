import assert from "node:assert/strict";
import test from "node:test";
import { checkDailySiteReports } from "./dailySiteReport.ts";

const HASH = "a".repeat(64);
const attachment = (attachmentId = "P1", capturedAt = "2026-10-20T09:30:00+10:00") => ({
  attachmentId, fileName: `${attachmentId}.jpg`, sha256: HASH, authorName: "Synthetic Foreman", capturedAt,
});
const report = (over: Record<string, unknown> = {}) => ({
  reportId: "DSR-1",
  siteId: "SITE-A",
  reportDate: "2026-10-20",
  author: { name: "Synthetic Foreman", role: "Site supervisor" },
  createdAt: "2026-10-20T17:00:00+10:00",
  labour: [{ trade: "Carpenter", workers: 3, hoursEach: 8 }, { trade: "Labourer", workers: 2, hoursEach: 7.5 }],
  plant: [{ item: "Excavator", hours: 6 }],
  workRecords: [{ description: "Frame level 1 walls", locationRef: "Level 1" }],
  attachments: [attachment()],
  ...over,
});

test("labour hours are workers times hours each, plant hours add, author and attachments are kept", () => {
  const result = checkDailySiteReports({ reports: [report()] });
  assert.equal(result.reports[0].labourHours, 39);
  assert.equal(result.reports[0].plantHours, 6);
  assert.equal(result.reports[0].authorName, "Synthetic Foreman");
  assert.equal(result.reports[0].attachmentCount, 1);
  assert.equal(result.consistent, true);
  assert.equal(result.status, "draft-unverified");
});

test("hours lost to weather stay null when the author did not state them", () => {
  assert.equal(checkDailySiteReports({ reports: [report()] }).reports[0].hoursLost, null);
  const stated = checkDailySiteReports({ reports: [report({ weather: { conditions: "Rain", hoursLost: 0 } })] });
  assert.equal(stated.reports[0].hoursLost, 0);
});

test("an attachment without an author or with a bad hash is rejected", () => {
  assert.throws(() => checkDailySiteReports({ reports: [report({ attachments: [{ ...attachment(), authorName: "  " }] })] }));
  assert.throws(() => checkDailySiteReports({ reports: [report({ attachments: [{ ...attachment(), sha256: "xyz" }] })] }));
});

test("an attachment captured on another written date is flagged, not dropped", () => {
  const result = checkDailySiteReports({ reports: [report({ attachments: [attachment("P1", "2026-10-19T23:30:00+10:00")] })] });
  assert.deepEqual(result.issues, [{ kind: "attachment-captured-outside-report-date", reportId: "DSR-1", attachmentId: "P1", capturedAt: "2026-10-19T23:30:00+10:00" }]);
  assert.equal(result.reports[0].attachmentCount, 1);
});

test("duplicate report ids, duplicate site and date, and duplicate attachments are reported", () => {
  const second = report({ reportId: "DSR-2" });
  const result = checkDailySiteReports({ reports: [report({ attachments: [attachment("P1"), attachment("P1")] }), second, report()] });
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["duplicate-attachment-id", "duplicate-report-id", "duplicate-site-date"]);
  const siteDate = result.issues.find((issue) => issue.kind === "duplicate-site-date");
  assert.deepEqual(siteDate && "reportIds" in siteDate ? siteDate.reportIds : null, ["DSR-1", "DSR-2", "DSR-1"]);
});

test("a report with no labour, plant or work records is flagged", () => {
  const result = checkDailySiteReports({ reports: [report({ labour: [], plant: [], workRecords: [] })] });
  assert.deepEqual(result.issues, [{ kind: "report-without-content", reportId: "DSR-1" }]);
});

test("impossible dates, zero or oversized hours and extra keys are rejected, input unchanged", () => {
  assert.throws(() => checkDailySiteReports({ reports: [report({ reportDate: "2026-02-30" })] }));
  assert.throws(() => checkDailySiteReports({ reports: [report({ labour: [{ trade: "X", workers: 1, hoursEach: 0 }] })] }));
  assert.throws(() => checkDailySiteReports({ reports: [report({ plant: [{ item: "X", hours: 25 }] })] }));
  assert.throws(() => checkDailySiteReports({ reports: [report({ labour: [{ trade: "X", workers: 1.5, hoursEach: 8 }] })] }));
  assert.throws(() => checkDailySiteReports({ reports: [report({ extra: 1 })] }));
  assert.throws(() => checkDailySiteReports({ reports: [] }));
  const input = { reports: [report()] };
  const snapshot = JSON.stringify(input);
  checkDailySiteReports(input);
  assert.equal(JSON.stringify(input), snapshot);
});

test("labour and plant hours add in exact hundredths, with no floating-point drift", () => {
  // 3 x 7.1 is 21.299999999999997 in floating point; 0.1 + 0.2 is 0.30000000000000004.
  const result = checkDailySiteReports({ reports: [report({ labour: [{ trade: "Carpenter", workers: 3, hoursEach: 7.1 }, { trade: "Labourer", workers: 1, hoursEach: 0.2 }], plant: [{ item: "Excavator", hours: 0.1 }, { item: "Roller", hours: 0.2 }] })] });
  assert.equal(result.reports[0].labourHours, 21.5);
  assert.equal(result.reports[0].plantHours, 0.3);
  // More than two decimals of an hour is refused rather than rounded.
  assert.throws(() => checkDailySiteReports({ reports: [report({ labour: [{ trade: "Carpenter", workers: 1, hoursEach: 7.125 }] })] }));
  assert.throws(() => checkDailySiteReports({ reports: [report({ plant: [{ item: "Excavator", hours: 1.005 }] })] }));
  assert.throws(() => checkDailySiteReports({ reports: [report({ weather: { conditions: "Rain", hoursLost: 1.234 } })] }));
});
