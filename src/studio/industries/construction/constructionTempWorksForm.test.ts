import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateConstructionForm,
  constructionFormSchema,
  createEmptyConstructionForm,
  createEmptyConstructionTwChartPoint,
  createEmptyConstructionTwCrane,
  createEmptyConstructionTwItem,
  createEmptyConstructionTwLift,
  type ConstructionForm,
} from "./constructionForm.ts";
import { constructionIssueSentence } from "./constructionIssueText.ts";
import { EMPTY_PROJECT_RECORDS, industryProjectRecordsFrom, type IndustryProjectRecords, type ProjectSupportingDocument } from "../projectRecords.ts";

const item = (over = {}) => ({ ...createEmptyConstructionTwItem(), itemId: "TW-1", description: "Slab edge propping", designedBy: "Designer", checkedBy: "Checker", approvedBy: "Engineer", approvedOn: "2026-10-18", inUseFrom: "2026-10-20", ...over });
const crane = (over = {}) => ({ ...createEmptyConstructionTwCrane(), craneId: "C1", ...over });
const point = (over = {}) => ({ ...createEmptyConstructionTwChartPoint(), craneId: "C1", radiusM: "20", capacityKg: "4000", ...over });
const lift = (over = {}) => ({ ...createEmptyConstructionTwLift(), liftId: "L1", craneId: "C1", radiusM: "18", loadKg: "3000", riggingKg: "200", hookBlockKg: "300", ...over });
const form = (over: Partial<ConstructionForm> = {}): ConstructionForm => ({
  ...createEmptyConstructionForm(), twItems: [item()], twCranes: [crane()],
  twChart: [point({ radiusM: "10", capacityKg: "8000" }), point(), point({ radiusM: "30", capacityKg: "2000" })], twLifts: [lift()], ...over,
});
const liftRow = (result: ReturnType<typeof calculateConstructionForm>, id = "L1") => result.temporaryWorksAndLifts!.lifts.find((entry) => entry.liftId === id)!;

test("a checked, approved item and a lift within capacity raise nothing; capacity is read at the first radius at or beyond the lift", () => {
  const result = calculateConstructionForm(form());
  assert.deepEqual(result.temporaryWorksAndLifts!.issues, []);
  assert.equal(liftRow(result).hookLoadKg, 3500);
  assert.equal(liftRow(result).capacityKg, 4000);
  assert.equal(liftRow(result).utilisationPercent, 87.5);
  assert.equal(result.rfiRegister, null);
});

test("a hook load equal to the capacity is within it, one gram more is over, and decimal kilograms do not drift", () => {
  const smallCrane = { twChart: [point({ capacityKg: "1000.4" })] };
  const equal = calculateConstructionForm(form({ ...smallCrane, twLifts: [lift({ loadKg: "1000.1", riggingKg: "0.2", hookBlockKg: "0.1" })] }));
  assert.equal(liftRow(equal).withinCapacity, true);
  assert.deepEqual(equal.temporaryWorksAndLifts!.issues, []);
  const over = calculateConstructionForm(form({ ...smallCrane, twLifts: [lift({ loadKg: "1000.101", riggingKg: "0.2", hookBlockKg: "0.1" })] }));
  assert.deepEqual(over.temporaryWorksAndLifts!.issues.map((issue) => issue.kind), ["lift-over-capacity"]);
});

test("a radius beyond the chart and an unknown crane give no capacity, never a guess", () => {
  const beyond = calculateConstructionForm(form({ twLifts: [lift({ radiusM: "31" }), lift({ liftId: "L2", craneId: "C9" })] }));
  assert.deepEqual(beyond.temporaryWorksAndLifts!.issues.map((issue) => issue.kind), ["radius-beyond-chart", "lift-for-unknown-crane"]);
  assert.equal(liftRow(beyond).capacityKg, null);
  assert.equal(liftRow(beyond).withinCapacity, null);
});

test("an item with no checker, the designer as checker, no approval, or approval after first use is reported", () => {
  const result = calculateConstructionForm(form({ twItems: [
    item({ itemId: "TW-2", checkedBy: "" }),
    item({ itemId: "TW-3", checkedBy: "Designer" }),
    item({ itemId: "TW-4", approvedBy: "", approvedOn: "" }),
    item({ itemId: "TW-5", approvedBy: "", approvedOn: "2026-10-18" }),
    item({ itemId: "TW-6", approvedOn: "2026-10-25" }),
  ] }));
  const byItem = (id: string) => result.temporaryWorksAndLifts!.issues.filter((issue) => issue.kind !== "duplicate-item-id" && (issue as { itemId?: string }).itemId === id).map((issue) => issue.kind);
  assert.deepEqual(byItem("TW-2"), ["not-independently-checked"]);
  assert.deepEqual(byItem("TW-3"), ["not-independently-checked"]);
  assert.deepEqual(byItem("TW-4"), ["not-approved-before-use"]);
  assert.deepEqual(byItem("TW-5"), ["approval-missing-approver-or-date"]);
  assert.deepEqual(byItem("TW-6"), ["approved-after-first-use"]);
});

test("bad values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<ConstructionForm>, RegExp]> = [
    [{ twCranes: [crane(), crane()] }, /Crane 2: C1 is listed more than once/],
    [{ twChart: [point({ craneId: "C9" })] }, /Chart point 1 crane: C9 is not in the list of cranes/],
    [{ twChart: [] }, /Crane 1: add at least one load chart point for C1/],
    [{ twChart: [point({ radiusM: "0" })] }, /Chart point 1 radius: enter a value greater than zero/],
    [{ twChart: [point({ capacityKg: "4000.0001" })] }, /Chart point 1 capacity: enter at most 3 decimal places/],
    [{ twItems: [item({ itemId: " " })] }, /Temporary works item 1 id: enter the identifier/],
    [{ twItems: [item({ designedBy: "" })] }, /Temporary works item 1 designed by: enter the identifier/],
    [{ twItems: [item({ approvedOn: "2026-02-30" })] }, /Temporary works item 1 approval date: that is not a real calendar date/],
    [{ twItems: [item({ inUseFrom: "" })] }, /Temporary works item 1 first use date: enter the date as YYYY-MM-DD/],
    [{ twLifts: [lift({ liftId: "" })] }, /Lift 1 id: enter the identifier/],
    [{ twLifts: [lift({ radiusM: "" })] }, /Lift 1 radius: enter the value/],
    [{ twLifts: [lift({ loadKg: "0" })] }, /Lift 1 load: enter a value greater than zero/],
    [{ twLifts: [lift({ riggingKg: "" })] }, /Lift 1 rigging mass: enter the value \(0 if none\)/],
    [{ twLifts: [lift({ hookBlockKg: "1.2345" })] }, /Lift 1 hook block mass: enter at most 3 decimal places/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateConstructionForm(form(over)), message);
});

test("blank rows are skipped and an older saved draft without these fields still opens", () => {
  const blank = { ...createEmptyConstructionForm(), twItems: [createEmptyConstructionTwItem()], twCranes: [createEmptyConstructionTwCrane()], twChart: [createEmptyConstructionTwChartPoint()], twLifts: [createEmptyConstructionTwLift()] };
  assert.equal(calculateConstructionForm(blank).temporaryWorksAndLifts, null);
  const { twItems, twCranes, twChart, twLifts, ...older } = createEmptyConstructionForm();
  void twItems; void twCranes; void twChart; void twLifts;
  const parsed = constructionFormSchema.parse(older);
  assert.deepEqual([parsed.twItems, parsed.twCranes, parsed.twChart, parsed.twLifts], [[], [], [], []]);
});

test("each temporary works and lift issue reads as one plain sentence", () => {
  assert.equal(constructionIssueSentence({ kind: "duplicate-item-id", itemId: "TW-1" }), "Temporary works item TW-1 is listed more than once. Only the first entry is counted.");
  assert.equal(constructionIssueSentence({ kind: "not-approved-before-use", itemId: "TW-4" }), "Temporary works item TW-4 has no approval recorded.");
  assert.equal(constructionIssueSentence({ kind: "approved-after-first-use", itemId: "TW-6", approvedOn: "2026-10-25", inUseFrom: "2026-10-20" }), "Temporary works item TW-6 was approved on 2026-10-25, after it was first relied on (2026-10-20).");
  assert.equal(constructionIssueSentence({ kind: "approval-missing-approver-or-date", itemId: "TW-5" }), "Temporary works item TW-5 has an approval with the approver or the date missing.");
  assert.equal(constructionIssueSentence({ kind: "not-independently-checked", itemId: "TW-2" }), "Temporary works item TW-2 has no checker, or the checker is the same person as the designer.");
  assert.equal(constructionIssueSentence({ kind: "duplicate-crane-id", craneId: "C1" }), "Crane C1 is listed more than once. Only the first entry is used.");
  assert.equal(constructionIssueSentence({ kind: "duplicate-chart-radius", craneId: "C1", radiusM: 20 }), "Crane C1's load chart lists radius 20 m more than once.");
  assert.equal(constructionIssueSentence({ kind: "duplicate-lift-id", liftId: "L1" }), "Lift L1 is listed more than once. Only the first entry is counted.");
  assert.equal(constructionIssueSentence({ kind: "lift-for-unknown-crane", liftId: "L2", craneId: "C9" }), "Lift L2 uses crane C9, which is not in the list of cranes. It has no capacity to compare against.");
  assert.equal(constructionIssueSentence({ kind: "radius-beyond-chart", liftId: "L1", radiusM: 31 }), "Lift L1 is at 31 m, beyond the last radius on the crane's load chart. No capacity is assumed.");
  assert.equal(constructionIssueSentence({ kind: "lift-over-capacity", liftId: "L1", hookLoadKg: 4001, capacityKg: 4000 }), "Lift L1 has a hook load of 4001 kg, over the 4000 kg the chart gives.");
});

// F-12: a temporary works item links to its calculation package in the project's supporting documents.
const SHA = "c".repeat(64);
const pkg = (over: Partial<ProjectSupportingDocument> = {}): ProjectSupportingDocument => ({
  entryId: "sup-1", documentId: "doc-calc", title: "TW-1 propping calculations", type: "engineering-report", reviewState: "confirmed-current",
  sha256: SHA, fileName: "Synthetic-TW1-Calcs.pdf", fileMatches: true, ...over,
});
const withPackages = (...packages: ProjectSupportingDocument[]): IndustryProjectRecords => ({ ...EMPTY_PROJECT_RECORDS, supportingDocuments: packages });
const linkedItem = (over = {}) => item({ calcPackageEntryId: "sup-1", ...over });

test("F-12: an item linked to a confirmed-current package whose file still matches is checked, and the engine's own findings are unchanged", () => {
  const result = calculateConstructionForm(form({ twItems: [linkedItem()] }), withPackages(pkg()));
  assert.deepEqual(result.temporaryWorksAndLifts!.packages, [{
    itemId: "TW-1", entryId: "sup-1", title: "TW-1 propping calculations", type: "engineering-report", reviewState: "confirmed-current",
    fileName: "Synthetic-TW1-Calcs.pdf", sha256: SHA, status: "checked",
  }]);
  assert.deepEqual(result.temporaryWorksAndLifts!.packageIssues, []);
  assert.deepEqual(result.temporaryWorksAndLifts!.issues, []);
});

test("F-12: no package, a package not yet reviewed, one marked older, a changed file and a removed entry are each reported", () => {
  const cases: Array<[IndustryProjectRecords, Record<string, unknown>, Record<string, unknown>, string]> = [
    [withPackages(pkg()), { calcPackageEntryId: "" }, { kind: "no-calculation-package", itemId: "TW-1" }, "not-linked"],
    [withPackages(pkg({ reviewState: "needs-review" })), {}, { kind: "calculation-package-not-reviewed", itemId: "TW-1", title: "TW-1 propping calculations" }, "not-reviewed"],
    [withPackages(pkg({ reviewState: "superseded" })), {}, { kind: "calculation-package-superseded", itemId: "TW-1", title: "TW-1 propping calculations" }, "superseded"],
    [withPackages(pkg({ fileMatches: false })), {}, { kind: "calculation-package-file-changed", itemId: "TW-1", title: "TW-1 propping calculations" }, "file-changed"],
    [withPackages(), {}, { kind: "calculation-package-missing", itemId: "TW-1", entryId: "sup-1" }, "missing"],
    [EMPTY_PROJECT_RECORDS, {}, { kind: "calculation-package-missing", itemId: "TW-1", entryId: "sup-1" }, "missing"],
  ];
  for (const [records, over, expected, status] of cases) {
    const result = calculateConstructionForm(form({ twItems: [linkedItem(over)] }), records);
    assert.deepEqual(result.temporaryWorksAndLifts!.packageIssues, [expected], status);
    assert.equal(result.temporaryWorksAndLifts!.packages[0].status, status);
    assert.deepEqual(result.temporaryWorksAndLifts!.issues, [], "package findings are kept apart from the engine's");
  }
});

test("F-12: each calculation package finding reads as one plain sentence", () => {
  assert.equal(constructionIssueSentence({ kind: "no-calculation-package", itemId: "TW-1" }), "Temporary works item TW-1 has no calculation package linked from the project's supporting documents.");
  assert.equal(constructionIssueSentence({ kind: "calculation-package-not-reviewed", itemId: "TW-1", title: "TW-1 propping calculations" }), "Temporary works item TW-1 relies on TW-1 propping calculations, which is not yet confirmed as current in the project's supporting documents.");
  assert.equal(constructionIssueSentence({ kind: "calculation-package-superseded", itemId: "TW-1", title: "TW-1 propping calculations" }), "Temporary works item TW-1 relies on TW-1 propping calculations, which is marked as older evidence in the project's supporting documents.");
  assert.equal(constructionIssueSentence({ kind: "calculation-package-file-changed", itemId: "TW-1", title: "TW-1 propping calculations" }), "Temporary works item TW-1 relies on TW-1 propping calculations, but the file in the project no longer matches the fingerprint recorded when it was registered.");
  assert.equal(constructionIssueSentence({ kind: "calculation-package-missing", itemId: "TW-1", entryId: "sup-1" }), "Temporary works item TW-1 was linked to a calculation package that is no longer in the project's supporting documents.");
});

test("F-12: the project records list supporting documents with their review state and whether the file still matches", () => {
  const records = industryProjectRecordsFrom({
    documents: [{ id: "doc-calc", name: "Synthetic-TW1-Calcs.pdf", sha256: SHA }, { id: "doc-old", name: "Synthetic-old.pdf", sha256: "d".repeat(64) }],
    supportingDocumentRegister: { schemaVersion: 1, requirements: [], entries: [
      { id: "sup-1", documentId: "doc-calc", sourceSha256: SHA, type: "engineering-report", title: "TW-1 propping calculations", reviewState: "confirmed-current", scope: { kind: "project" }, drawingReferences: [], note: "" },
      { id: "sup-2", documentId: "doc-old", sourceSha256: "e".repeat(64), type: "other", title: "Old", reviewState: "needs-review", scope: { kind: "project" }, drawingReferences: [], note: "" },
      { id: "sup-3", documentId: "doc-gone", sourceSha256: SHA, type: "other", title: "Gone", reviewState: "confirmed-current", scope: { kind: "project" }, drawingReferences: [], note: "" },
    ] },
    // Review finding 6: what this device's storage holds, each file read back and hashed. A file matches only when its bytes do.
    documentFiles: new Map([["doc-calc", { state: "present" as const, sha256: SHA }], ["doc-old", { state: "present" as const, sha256: "d".repeat(64) }]]),
  });
  assert.deepEqual(records.supportingDocuments.map((entry) => [entry.entryId, entry.fileName, entry.fileMatches, entry.reviewState, entry.fileState]), [
    ["sup-1", "Synthetic-TW1-Calcs.pdf", true, "confirmed-current", "matches"], ["sup-2", "Synthetic-old.pdf", false, "needs-review", "changed"], ["sup-3", null, false, "confirmed-current", "missing"],
  ]);
});

test("F-12: an older draft without package links opens unlinked", () => {
  const { calcPackageEntryId, ...older } = createEmptyConstructionTwItem();
  void calcPackageEntryId;
  const parsed = constructionFormSchema.parse({ ...createEmptyConstructionForm(), twItems: [older] });
  assert.equal(parsed.twItems[0].calcPackageEntryId, "");
});
