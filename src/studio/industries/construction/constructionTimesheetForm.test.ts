import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateConstructionForm,
  constructionFormSchema,
  createEmptyConstructionForm,
  createEmptyConstructionTimesheetEntry,
  createEmptyConstructionTimesheetOutput,
  type ConstructionForm,
} from "./constructionForm.ts";
import { constructionIssueSentence } from "./constructionIssueText.ts";

const entry = (over = {}) => ({ ...createEmptyConstructionTimesheetEntry(), entryId: "E1", worker: "Sam", workDate: "2026-10-20", costCode: "FRAME", hours: "8", ...over });
const output = (over = {}) => ({ ...createEmptyConstructionTimesheetOutput(), costCode: "FRAME", unit: "m2", installedQty: "40", ...over });
const form = (over: Partial<ConstructionForm> = {}): ConstructionForm => ({ ...createEmptyConstructionForm(), timesheetEntries: [entry()], timesheetOutputs: [output()], ...over });
const row = (result: ReturnType<typeof calculateConstructionForm>, code = "FRAME") => result.crewTimesheets!.byCostCode.find((entry) => entry.costCode === code)!;

test("hours are added per cost code in exact hundredths and productivity is installed quantity per hour", () => {
  const result = calculateConstructionForm(form({ timesheetEntries: [entry(), entry({ entryId: "E2", worker: "Alex", hours: "7.25" }), entry({ entryId: "E3", worker: "Sam", workDate: "2026-10-21", hours: "0.1" }), entry({ entryId: "E4", worker: "Sam", workDate: "2026-10-22", hours: "0.2" })] }));
  assert.equal(row(result).totalHours, 15.55);
  assert.equal(result.crewTimesheets!.totalHours, 15.55);
  assert.equal(row(result).productivityPerHour, 40 / 15.55);
  assert.equal(result.rfiRegister, null);
});

test("an unrecorded installed quantity leaves productivity unknown, never zero, and a code with no output row has no unit", () => {
  const blank = calculateConstructionForm(form({ timesheetOutputs: [output({ installedQty: "" })] }));
  assert.equal(row(blank).installedQty, null);
  assert.equal(row(blank).productivityPerHour, null);
  assert.equal(row(blank).unit, "m2");
  const none = calculateConstructionForm(form({ timesheetOutputs: [] }));
  assert.equal(row(none).unit, null);
  assert.equal(row(none).productivityPerHour, null);
});

test("a worker over 24 hours in a day, a repeated worker-day-code and an output for an unknown cost code are reported, and the hours still count", () => {
  const result = calculateConstructionForm(form({
    timesheetEntries: [entry({ hours: "20" }), entry({ entryId: "E2", hours: "6" }), entry({ entryId: "E3", costCode: "PAINT", hours: "1" })],
    timesheetOutputs: [output(), output({ costCode: "GHOST" })],
  }));
  const kinds: string[] = result.crewTimesheets!.issues.map((issue) => issue.kind);
  for (const kind of ["worker-over-24-hours-in-a-day", "same-worker-day-and-code-twice", "output-for-unknown-cost-code"]) assert.ok(kinds.includes(kind), kind);
  assert.equal(row(result).totalHours, 26);
});

test("bad values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<ConstructionForm>, RegExp]> = [
    [{ timesheetEntries: [] }, /Crew timesheets: enter at least one timesheet entry/],
    [{ timesheetEntries: [entry({ entryId: " " })] }, /Timesheet entry 1 id: enter the identifier/],
    [{ timesheetEntries: [entry({ worker: "" })] }, /Timesheet entry 1 worker: enter the identifier/],
    [{ timesheetEntries: [entry({ workDate: "2026-02-30" })] }, /Timesheet entry 1 date: that is not a real calendar date/],
    [{ timesheetEntries: [entry({ costCode: "" })] }, /Timesheet entry 1 cost code: enter the identifier/],
    [{ timesheetEntries: [entry({ hours: "" })] }, /Timesheet entry 1 hours: enter the hours/],
    [{ timesheetEntries: [entry({ hours: "0" })] }, /Timesheet entry 1 hours: enter a value greater than zero/],
    [{ timesheetEntries: [entry({ hours: "24.5" })] }, /Timesheet entry 1 hours: one entry cannot be more than 24 hours/],
    [{ timesheetEntries: [entry({ hours: "7.255" })] }, /Timesheet entry 1 hours: enter at most 2 decimal places/],
    [{ timesheetEntries: [entry({ hours: "eight" })] }, /Timesheet entry 1 hours: enter an explicit decimal value/],
    [{ timesheetOutputs: [output({ unit: "" })] }, /Output 1 unit: enter the identifier/],
    [{ timesheetOutputs: [output({ installedQty: "0" })] }, /Output 1 installed quantity: enter a value greater than zero/],
    [{ timesheetOutputs: [output({ installedQty: "1.2345" })] }, /Output 1 installed quantity: enter at most 3 decimal places/],
    [{ timesheetOutputs: [output({ costCode: " " })] }, /Output 1 cost code: enter the identifier/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateConstructionForm(form(over)), message);
});

test("blank rows are skipped and an older saved draft without timesheet fields still opens", () => {
  const blank = { ...createEmptyConstructionForm(), timesheetEntries: [createEmptyConstructionTimesheetEntry()], timesheetOutputs: [createEmptyConstructionTimesheetOutput()] };
  assert.equal(calculateConstructionForm(blank).crewTimesheets, null);
  const { timesheetEntries, timesheetOutputs, ...older } = createEmptyConstructionForm();
  void timesheetEntries; void timesheetOutputs;
  const parsed = constructionFormSchema.parse(older);
  assert.deepEqual([parsed.timesheetEntries, parsed.timesheetOutputs], [[], []]);
});

test("each timesheet issue reads as one plain sentence", () => {
  assert.equal(constructionIssueSentence({ kind: "duplicate-entry-id", entryId: "E1" }), "Timesheet entry E1 is listed more than once. Only the first entry is counted.");
  assert.equal(constructionIssueSentence({ kind: "worker-over-24-hours-in-a-day", worker: "Sam", workDate: "2026-10-20", totalHours: 26 }), "Sam has 26 hours recorded on 2026-10-20, more than the 24 hours in a day. The hours are still counted so the figure stays visible.");
  assert.equal(constructionIssueSentence({ kind: "same-worker-day-and-code-twice", worker: "Sam", workDate: "2026-10-20", costCode: "FRAME" }), "Sam has more than one entry for cost code FRAME on 2026-10-20. Check it is not entered twice.");
  assert.equal(constructionIssueSentence({ kind: "output-for-unknown-cost-code", costCode: "GHOST" }), "An installed quantity is given for cost code GHOST, but no timesheet entry uses that cost code.");
  assert.equal(constructionIssueSentence({ kind: "duplicate-output-cost-code", costCode: "FRAME" }), "Cost code FRAME has more than one installed quantity. Only the first is used.");
});
