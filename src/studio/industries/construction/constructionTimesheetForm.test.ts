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
import { EMPTY_PROJECT_RECORDS, type IndustryProjectRecords, type ProjectTakeoff } from "../projectRecords.ts";

const entry = (over = {}) => ({ ...createEmptyConstructionTimesheetEntry(), entryId: "E1", worker: "Sam", workDate: "2026-10-20", costCode: "FRAME", hours: "8", ...over });
const output = (over = {}) => ({ ...createEmptyConstructionTimesheetOutput(), costCode: "FRAME", unit: "m2", installedQty: "40", ...over });
const form = (over: Partial<ConstructionForm> = {}): ConstructionForm => ({ ...createEmptyConstructionForm(), timesheetEntries: [entry()], timesheetOutputs: [output()], ...over });
const row = (result: ReturnType<typeof calculateConstructionForm>, code = "FRAME") => result.crewTimesheets!.byCostCode.find((entry) => entry.costCode === code)!;

test("hours are added per cost code in exact hundredths and productivity is installed quantity per approved hour", () => {
  const ok = { approvedBy: "Foreman", approvedOn: "2026-10-22" };
  const result = calculateConstructionForm(form({ timesheetEntries: [entry(ok), entry({ entryId: "E2", worker: "Alex", hours: "7.25", ...ok }), entry({ entryId: "E3", worker: "Sam", workDate: "2026-10-21", hours: "0.1", ...ok }), entry({ entryId: "E4", worker: "Sam", workDate: "2026-10-22", hours: "0.2", ...ok })] }));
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

// F-10: approved hours and installed quantities read from the project's measured takeoff.
const takeoff = (over: Partial<ProjectTakeoff> = {}): ProjectTakeoff => ({
  documentId: "doc-1", documentName: "Synthetic-site.svg", unavailableReason: null,
  items: [{ itemId: "tk-frame", name: "Framing installed", unit: "m", measuredQty: 17.5, countedMeasurements: 2, notCounted: 0 }], ...over,
});
const records = (over: Partial<ProjectTakeoff> = {}): IndustryProjectRecords => ({ ...EMPTY_PROJECT_RECORDS, takeoff: takeoff(over) });
const approvedEntries = [entry({ approvedBy: "Foreman", approvedOn: "2026-10-20" }), entry({ entryId: "E2", worker: "Alex", hours: "6", approvedBy: "Foreman", approvedOn: "2026-10-21" }), entry({ entryId: "E3", worker: "Jo", hours: "3" })];
const linkedOutput = output({ takeoffItemId: "tk-frame", unit: "m", installedQty: "" });
const issueKinds = (result: ReturnType<typeof calculateConstructionForm>): string[] => result.crewTimesheets!.issues.map((issue) => issue.kind);

test("F-10: approval fields are read from the form; a blank approval leaves the hours unapproved", () => {
  const result = calculateConstructionForm(form({ timesheetEntries: approvedEntries, timesheetOutputs: [output({ installedQty: "28" })] }));
  assert.deepEqual([row(result).totalHours, row(result).approvedHours, row(result).unapprovedHours], [17, 14, 3]);
  assert.equal(row(result).productivityPerHour, 2);
  assert.throws(() => calculateConstructionForm(form({ timesheetEntries: [entry({ approvedBy: "Foreman", approvedOn: "2026-13-01" })] })), /Timesheet entry 1 approved date: that is not a real calendar date/);
  const { approvedBy, approvedOn, ...olderEntry } = createEmptyConstructionTimesheetEntry();
  void approvedBy; void approvedOn;
  const { takeoffItemId, ...olderOutput } = createEmptyConstructionTimesheetOutput();
  void takeoffItemId;
  const parsed = constructionFormSchema.parse({ ...createEmptyConstructionForm(), timesheetEntries: [olderEntry], timesheetOutputs: [olderOutput] });
  assert.deepEqual([parsed.timesheetEntries[0].approvedBy, parsed.timesheetEntries[0].approvedOn, parsed.timesheetOutputs[0].takeoffItemId], ["", "", ""]);
});

test("F-10: a cost code's installed quantity is read from the linked takeoff item, never from typing", () => {
  const result = calculateConstructionForm(form({ timesheetEntries: approvedEntries, timesheetOutputs: [{ ...linkedOutput, installedQty: "999" }] }), records());
  assert.equal(row(result).installedQty, 17.5);
  assert.equal(row(result).unit, "m");
  assert.equal(row(result).productivityPerHour, 17.5 / 14);
  assert.deepEqual(row(result).installedFrom, { takeoffItemId: "tk-frame", takeoffName: "Framing installed", documentName: "Synthetic-site.svg", countedMeasurements: 2 });
  assert.deepEqual(issueKinds(result), []);
  const typed = calculateConstructionForm(form({ timesheetEntries: approvedEntries, timesheetOutputs: [output({ installedQty: "28" })] }), records());
  assert.equal(row(typed).installedFrom, null);
});

test("F-10: a linked takeoff item that is missing, cannot count yet, measures nothing or leaves measurements out is said, and productivity stays unknown", () => {
  const reason = "Open and verify the active source drawing before its measurements count.";
  const cases: Array<[IndustryProjectRecords, string, Record<string, unknown>]> = [
    [records({ items: [] }), "output-takeoff-item-missing", { kind: "output-takeoff-item-missing", costCode: "FRAME", takeoffItemId: "tk-frame" }],
    [EMPTY_PROJECT_RECORDS, "output-takeoff-item-missing", { kind: "output-takeoff-item-missing", costCode: "FRAME", takeoffItemId: "tk-frame" }],
    [records({ unavailableReason: reason }), "output-measured-evidence-unavailable", { kind: "output-measured-evidence-unavailable", costCode: "FRAME", reason }],
    [records({ items: [{ itemId: "tk-frame", name: "Framing installed", unit: "m", measuredQty: 0, countedMeasurements: 0, notCounted: 0 }] }), "output-nothing-measured", { kind: "output-nothing-measured", costCode: "FRAME", takeoffName: "Framing installed" }],
    [records({ items: [{ itemId: "tk-frame", name: "Framing installed", unit: "ea", measuredQty: 5, countedMeasurements: 1, notCounted: 0 }] }), "output-unit-differs-from-takeoff", { kind: "output-unit-differs-from-takeoff", costCode: "FRAME", unit: "m", takeoffUnit: "ea", takeoffName: "Framing installed" }],
  ];
  for (const [given, kind, expected] of cases) {
    const result = calculateConstructionForm(form({ timesheetEntries: approvedEntries, timesheetOutputs: [linkedOutput] }), given);
    assert.deepEqual(result.crewTimesheets!.issues.find((issue) => issue.kind === kind), expected, kind);
    assert.equal(row(result).installedQty, null, kind);
    assert.equal(row(result).productivityPerHour, null, kind);
    assert.doesNotMatch(constructionIssueSentence(expected as { kind: string }), /kind:|undefined|NaN/);
  }
  const partial = calculateConstructionForm(form({ timesheetEntries: approvedEntries, timesheetOutputs: [linkedOutput] }), records({ items: [{ itemId: "tk-frame", name: "Framing installed", unit: "m", measuredQty: 10, countedMeasurements: 1, notCounted: 1 }] }));
  assert.equal(row(partial).installedQty, 10);
  assert.deepEqual(partial.crewTimesheets!.issues.find((issue) => issue.kind === "output-measurements-not-counted"), { kind: "output-measurements-not-counted", costCode: "FRAME", takeoffName: "Framing installed", count: 1 });
});

test("F-10: each approval and takeoff issue reads as one plain sentence", () => {
  assert.equal(constructionIssueSentence({ kind: "approved-before-worked", entryId: "E1", workDate: "2026-10-20", approvedOn: "2026-10-19" }), "Timesheet entry E1 is dated as approved on 2026-10-19, before the work on 2026-10-20. Its hours are not counted as approved.");
  assert.equal(constructionIssueSentence({ kind: "self-approved", entryId: "E2", worker: "Bob" }), "Timesheet entry E2 is approved by Bob, the worker it is for. Its hours are not counted as approved.");
  assert.equal(constructionIssueSentence({ kind: "approval-incomplete", entryId: "E3" }), "Timesheet entry E3 has only part of an approval: enter both who approved it and the date. Its hours are not counted as approved.");
  assert.equal(constructionIssueSentence({ kind: "output-takeoff-item-missing", costCode: "FRAME", takeoffItemId: "tk-frame" }), "Cost code FRAME was linked to a takeoff item that is no longer in the project, so its installed quantity is unknown.");
  assert.equal(constructionIssueSentence({ kind: "output-measured-evidence-unavailable", costCode: "FRAME", reason: "Open and verify the active source drawing before its measurements count." }), "Cost code FRAME cannot read its installed quantity from the project's takeoff: Open and verify the active source drawing before its measurements count.");
  assert.equal(constructionIssueSentence({ kind: "output-nothing-measured", costCode: "FRAME", takeoffName: "Framing installed" }), "Takeoff item Framing installed measures nothing yet, so the installed quantity for cost code FRAME is unknown.");
  assert.equal(constructionIssueSentence({ kind: "output-unit-differs-from-takeoff", costCode: "FRAME", unit: "m", takeoffUnit: "ea", takeoffName: "Framing installed" }), "Cost code FRAME is in m but takeoff item Framing installed measures in ea, so its installed quantity is not used and nothing is converted.");
  assert.equal(constructionIssueSentence({ kind: "output-measurements-not-counted", costCode: "FRAME", takeoffName: "Framing installed", count: 1 }), "Takeoff item Framing installed has 1 measurement that is not counted yet, so the installed quantity for cost code FRAME leaves it out.");
});
