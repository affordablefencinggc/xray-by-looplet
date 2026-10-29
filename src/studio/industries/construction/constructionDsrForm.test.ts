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
import { EMPTY_PROJECT_RECORDS, industryProjectRecordsFrom, type ProjectPhoto } from "../projectRecords.ts";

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

// F-04: a report's attachment is a photo stored in the project, read by its fingerprint, name and capture time.
const PHOTO_SHA = "c".repeat(64);
const storedPhoto = (over: Partial<ProjectPhoto> = {}): ProjectPhoto => ({ photoId: "ph-9", name: "Synthetic-frame-L1.png", sha256: PHOTO_SHA, capturedAt: "2026-10-19T23:30:00.000Z", addedAt: "2026-10-20T00:00:00.000Z", caption: "Level 1 framing", ...over });
const withPhotos = (...photos: ProjectPhoto[]) => ({ ...EMPTY_PROJECT_RECORDS, photos });
const linkedAttachment = (over = {}) => attachment({ photoId: "ph-9", attachmentId: "Synthetic-frame-L1.png", fileName: "", sha256: "", capturedAt: "", ...over });

test("F-04: an attachment linked to a stored photo takes its file name and fingerprint from the project; a typed capture time (with its zone) is kept", () => {
  const result = calculateConstructionForm(form({ dsrAttachments: [linkedAttachment({ sha256: PHOTO_SHA, capturedAt: "2026-10-20T09:30:00+10:00" })] }), withPhotos(storedPhoto()));
  assert.deepEqual(result.dailySiteReports!.photos, [{ reportId: "DSR-1", photoId: "ph-9", name: "Synthetic-frame-L1.png", sha256: PHOTO_SHA, capturedAt: "2026-10-20T09:30:00+10:00" }]);
  assert.deepEqual(result.dailySiteReports!.issues, []);
});

test("F-04: with no capture time typed, the stored photo's recorded time is used as recorded, and the report's date rule applies to it", () => {
  const result = calculateConstructionForm(form({ dsrAttachments: [linkedAttachment()] }), withPhotos(storedPhoto({ capturedAt: "2026-10-18T02:00:00.000Z" })));
  assert.deepEqual(result.dailySiteReports!.issues, [{ kind: "attachment-captured-outside-report-date", reportId: "DSR-1", attachmentId: "Synthetic-frame-L1.png", capturedAt: "2026-10-18T02:00:00.000Z" }]);
  assert.throws(() => calculateConstructionForm(form({ dsrAttachments: [linkedAttachment()] }), withPhotos(storedPhoto({ capturedAt: null }))), /Attachment 1 capture time: enter the date and time/);
});

test("F-04: a photo no longer in the project is said and is not counted as an attachment", () => {
  const result = calculateConstructionForm(form({ dsrAttachments: [linkedAttachment({ fileName: "Synthetic-frame-L1.png", sha256: PHOTO_SHA, capturedAt: "2026-10-20T09:30:00+10:00" })] }), withPhotos());
  // Chief point 1 (2026-10-29): evidence that no longer exists proves nothing, so the details stored when it was chosen are not used.
  assert.equal(row(result).attachmentCount, 0);
  assert.deepEqual(result.dailySiteReports!.photos, []);
  const missing = result.dailySiteReports!.issues.find((issue) => issue.kind === "attachment-photo-missing");
  assert.deepEqual(missing, { kind: "attachment-photo-missing", reportId: "DSR-1", photoId: "ph-9", name: "Synthetic-frame-L1.png" });
  assert.equal(constructionIssueSentence(missing!), "Report DSR-1's attachment Synthetic-frame-L1.png is no longer in the project, so it is not counted as an attachment.");
});

// Chief point 1 (2026-10-29), after review finding 6: a stored photo counts on the bytes this device holds and has verified against
// its fingerprint, never on the fingerprint listed in the project's records alone.
test("F-04 point 1: an attachment's stored photo counts only when this device holds its verified bytes", () => {
  const typedTime = { capturedAt: "2026-10-20T09:30:00+10:00" };
  const held = calculateConstructionForm(form({ dsrAttachments: [linkedAttachment(typedTime)] }), withPhotos(storedPhoto({ bytes: "verified" })));
  assert.deepEqual(held.dailySiteReports!.issues, []);
  assert.equal(row(held).attachmentCount, 1);
  assert.equal(held.dailySiteReports!.photos.length, 1);
  const cases = [
    ["missing", "is not in this device's storage"],
    ["corrupt", "no longer matches the fingerprint recorded with it"],
    ["unreadable", "could not be read back and checked on this device"],
    ["unchecked", "has not yet been checked on this device"],
  ] as const;
  for (const [bytes, words] of cases) {
    const result = calculateConstructionForm(form({ dsrAttachments: [linkedAttachment(typedTime)] }), withPhotos(storedPhoto({ bytes })));
    assert.deepEqual(result.dailySiteReports!.photos, [], `${bytes}: the listed fingerprint is not used`);
    assert.equal(row(result).attachmentCount, 0, `${bytes}: not counted`);
    const unverified = result.dailySiteReports!.issues.find((issue) => issue.kind === "attachment-photo-unverified");
    assert.deepEqual(unverified, { kind: "attachment-photo-unverified", reportId: "DSR-1", photoId: "ph-9", name: "Synthetic-frame-L1.png", bytes });
    assert.equal(constructionIssueSentence(unverified!), `Report DSR-1's attachment Synthetic-frame-L1.png ${words}, so it is not counted as an attachment.`);
  }
  // A typed attachment beside it still counts.
  const mixed = calculateConstructionForm(form({ dsrAttachments: [linkedAttachment(typedTime), attachment()] }), withPhotos(storedPhoto({ bytes: "corrupt" })));
  assert.deepEqual(mixed.dailySiteReports!.issues.map((issue) => issue.kind), ["attachment-photo-unverified"]);
  assert.equal(row(mixed).attachmentCount, 1);
});

test("F-04: the project records list stored photos with their fingerprint and capture time", () => {
  const records = industryProjectRecordsFrom({ documents: [], photos: [
    { id: "ph-9", name: "Synthetic-frame-L1.png", sha256: PHOTO_SHA, capturedAt: null, addedAt: "2026-10-20T00:00:00.000Z", caption: "x" },
  ] });
  // Review finding 6: each photo says whether this device holds its verified bytes; unchecked until the project's photos are verified.
  assert.deepEqual(records.photos, [{ photoId: "ph-9", name: "Synthetic-frame-L1.png", sha256: PHOTO_SHA, capturedAt: null, addedAt: "2026-10-20T00:00:00.000Z", caption: "x", bytes: "unchecked" }]);
  const states = (state: string) => industryProjectRecordsFrom({ documents: [], photos: [{ id: "ph-9", name: "Synthetic-frame-L1.png", sha256: PHOTO_SHA, capturedAt: null, addedAt: "2026-10-20T00:00:00.000Z", caption: "x" }], photoStates: { "ph-9": state } }).photos[0].bytes;
  assert.deepEqual(["ready", "missing", "corrupt", "unverified", "loading"].map(states), ["verified", "missing", "corrupt", "unreadable", "unchecked"]);
  const { photoId, ...older } = createEmptyConstructionDsrAttachment();
  void photoId;
  assert.equal(constructionFormSchema.parse({ ...createEmptyConstructionForm(), dsrAttachments: [older] }).dsrAttachments[0].photoId, "");
});
