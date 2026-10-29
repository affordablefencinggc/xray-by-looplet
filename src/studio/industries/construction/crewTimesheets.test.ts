import assert from "node:assert/strict";
import test from "node:test";
import { summariseTimesheets } from "./crewTimesheets.ts";

const entry = (entryId: string, worker: string, workDate: string, costCode: string, hours: number) => ({ entryId, worker, workDate, costCode, hours });
// F-10: hours count towards productivity only once approved by someone else, on or after the day worked.
const approved = (base: ReturnType<typeof entry>, approvedBy = "Foreman", approvedOn = base.workDate) => ({ ...base, approvedBy, approvedOn });
const input = (entries: unknown[], outputs: unknown[] = []) => ({ entries, outputs });
const code = (result: ReturnType<typeof summariseTimesheets>, costCode: string) => result.byCostCode.find((row) => row.costCode === costCode)!;

test("hours total per cost code and overall, and productivity is quantity per approved hour", () => {
  const result = summariseTimesheets(input(
    [approved(entry("E1", "Ann", "2026-10-20", "FRAME", 8)), approved(entry("E2", "Bob", "2026-10-20", "FRAME", 7.5)), approved(entry("E3", "Ann", "2026-10-21", "LINING", 4))],
    [{ costCode: "FRAME", unit: "m2", installedQty: 31 }],
  ));
  assert.equal(result.totalHours, 19.5);
  assert.equal(code(result, "FRAME").totalHours, 15.5);
  assert.equal(code(result, "FRAME").productivityPerHour, 2);
  assert.equal(result.status, "draft-unverified");
  assert.deepEqual(result.issues, []);
});

test("an unrecorded installed quantity leaves productivity null, never zero", () => {
  const result = summariseTimesheets(input([entry("E1", "Ann", "2026-10-20", "FRAME", 8)], [{ costCode: "FRAME", unit: "m2" }]));
  assert.equal(code(result, "FRAME").installedQty, null);
  assert.equal(code(result, "FRAME").productivityPerHour, null);
  const noOutput = summariseTimesheets(input([entry("E1", "Ann", "2026-10-20", "LINING", 4)]));
  assert.equal(code(noOutput, "LINING").unit, null);
  assert.equal(code(noOutput, "LINING").productivityPerHour, null);
});

test("hours add exactly in hundredths, not as floats", () => {
  const result = summariseTimesheets(input([entry("E1", "Ann", "2026-10-20", "X", 0.1), entry("E2", "Bob", "2026-10-20", "X", 0.2), entry("E3", "Cy", "2026-10-20", "X", 1.15)]));
  assert.equal(code(result, "X").totalHours, 1.45);
  assert.equal(result.totalHours, 1.45);
});

test("a worker over 24 hours in a day is reported but still counted", () => {
  const result = summariseTimesheets(input([entry("E1", "Ann", "2026-10-20", "A", 14), entry("E2", "Ann", "2026-10-20", "B", 12)]));
  assert.deepEqual(result.issues, [{ kind: "worker-over-24-hours-in-a-day", worker: "Ann", workDate: "2026-10-20", totalHours: 26 }]);
  assert.equal(result.totalHours, 26);
});

test("exactly 24 hours in a day is not over", () => {
  const result = summariseTimesheets(input([entry("E1", "Ann", "2026-10-20", "A", 12), entry("E2", "Ann", "2026-10-20", "B", 12)]));
  assert.deepEqual(result.issues, []);
});

test("the same worker, day and code twice is reported once, and duplicate entry ids are skipped", () => {
  const twice = summariseTimesheets(input([entry("E1", "Ann", "2026-10-20", "A", 2), entry("E2", "Ann", "2026-10-20", "A", 3), entry("E3", "Ann", "2026-10-20", "A", 1)]));
  assert.deepEqual(twice.issues, [{ kind: "same-worker-day-and-code-twice", worker: "Ann", workDate: "2026-10-20", costCode: "A" }]);
  assert.equal(code(twice, "A").totalHours, 6);
  const dup = summariseTimesheets(input([entry("E1", "Ann", "2026-10-20", "A", 2), entry("E1", "Bob", "2026-10-20", "A", 5)]));
  assert.deepEqual(dup.issues, [{ kind: "duplicate-entry-id", entryId: "E1" }]);
  assert.equal(code(dup, "A").totalHours, 2);
});

test("outputs for an unknown cost code and duplicate output codes are reported; names match as exact text", () => {
  const result = summariseTimesheets(input([entry("E1", "Ann", "2026-10-20", "FRAME", 2)], [{ costCode: "frame", unit: "m2", installedQty: 4 }, { costCode: "frame", unit: "m2", installedQty: 5 }]));
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["output-for-unknown-cost-code", "duplicate-output-cost-code"]);
  assert.equal(code(result, "FRAME").installedQty, null);
  const names = summariseTimesheets(input([entry("E1", "Ann", "2026-10-20", "A", 14), entry("E2", "ann", "2026-10-20", "B", 12)]));
  assert.deepEqual(names.issues, []);
});

test("zero or over-24 hours, three-decimal hours, impossible dates, empty entries and extra keys are rejected, input unchanged", () => {
  assert.throws(() => summariseTimesheets(input([entry("E1", "Ann", "2026-10-20", "A", 0)])));
  assert.throws(() => summariseTimesheets(input([entry("E1", "Ann", "2026-10-20", "A", 24.5)])));
  assert.throws(() => summariseTimesheets(input([entry("E1", "Ann", "2026-10-20", "A", 1.005)])));
  assert.throws(() => summariseTimesheets(input([entry("E1", "Ann", "2026-02-30", "A", 1)])));
  assert.throws(() => summariseTimesheets(input([])));
  assert.throws(() => summariseTimesheets(input([entry("E1", "Ann", "2026-10-20", "A", 1)], [{ costCode: "A", unit: "m2", installedQty: 0 }])));
  assert.throws(() => summariseTimesheets({ ...input([entry("E1", "Ann", "2026-10-20", "A", 1)]), extra: 1 }));
  const given = input([entry("E1", "Ann", "2026-10-20", "A", 8)], [{ costCode: "A", unit: "m2", installedQty: 16 }]);
  const snapshot = JSON.stringify(given);
  summariseTimesheets(given);
  assert.equal(JSON.stringify(given), snapshot);
});

test("F-10: unapproved hours are counted and shown but productivity uses approved hours only", () => {
  const result = summariseTimesheets(input(
    [approved(entry("E1", "Ann", "2026-10-20", "FRAME", 8)), entry("E2", "Bob", "2026-10-20", "FRAME", 7.5)],
    [{ costCode: "FRAME", unit: "m2", installedQty: 31 }],
  ));
  const frame = code(result, "FRAME");
  assert.deepEqual([frame.totalHours, frame.approvedHours, frame.unapprovedHours], [15.5, 8, 7.5]);
  assert.equal(frame.productivityPerHour, 31 / 8);
  assert.deepEqual([result.totalHours, result.approvedHours], [15.5, 8]);
  assert.deepEqual(result.issues, []);
});

test("F-10: an approval dated before the work, a worker approving their own hours and a half-entered approval are reported and not counted as approved", () => {
  const result = summariseTimesheets(input([
    approved(entry("E1", "Ann", "2026-10-20", "FRAME", 8), "Foreman", "2026-10-19"),
    approved(entry("E2", "Bob", "2026-10-20", "FRAME", 4), "Bob"),
    { ...entry("E3", "Cy", "2026-10-20", "FRAME", 2), approvedBy: "Foreman" },
    approved(entry("E4", "Di", "2026-10-20", "FRAME", 1), "Foreman", "2026-10-20"),
  ], [{ costCode: "FRAME", unit: "m2", installedQty: 5 }]));
  assert.deepEqual(result.issues, [
    { kind: "approved-before-worked", entryId: "E1", workDate: "2026-10-20", approvedOn: "2026-10-19" },
    { kind: "self-approved", entryId: "E2", worker: "Bob" },
    { kind: "approval-incomplete", entryId: "E3" },
  ]);
  const frame = code(result, "FRAME");
  assert.deepEqual([frame.totalHours, frame.approvedHours, frame.unapprovedHours], [15, 1, 14]);
  assert.equal(frame.productivityPerHour, 5, "5 m2 over the 1 approved hour, approved on the day worked");
});

test("F-10: with no approved hours productivity is null, never a figure from unapproved hours", () => {
  const result = summariseTimesheets(input([entry("E1", "Ann", "2026-10-20", "FRAME", 8)], [{ costCode: "FRAME", unit: "m2", installedQty: 31 }]));
  assert.equal(code(result, "FRAME").approvedHours, 0);
  assert.equal(code(result, "FRAME").productivityPerHour, null);
  assert.throws(() => summariseTimesheets(input([{ ...entry("E1", "Ann", "2026-10-20", "A", 1), approvedOn: "2026-02-30", approvedBy: "F" }])));
});
