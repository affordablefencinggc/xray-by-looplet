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
