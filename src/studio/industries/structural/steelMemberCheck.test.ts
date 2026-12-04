import assert from "node:assert/strict";
import test from "node:test";
import {
  createEmptySteelCheckRow, createEmptySteelMemberCheckForm, evaluateSteelMemberCheck,
  MAX_STEEL_CHECKS, steelMemberCheckFormSchema, type SteelCheckRow, type SteelMemberCheckForm,
} from "./steelMemberCheck.ts";

function check(name: string, action: SteelCheckRow["action"], demand: string, capacity: string, unit: SteelCheckRow["demandUnit"]): SteelCheckRow {
  return { name, action, demand, capacity, demandUnit: unit, capacityUnit: unit, demandSource: "Force sheet X, row 4", capacitySource: "Synthetic table Q, row 8" };
}

function member(checks: SteelCheckRow[], family: SteelMemberCheckForm["family"] = "Hot-rolled steel"): SteelMemberCheckForm {
  return { memberId: "B-17", section: "Synthetic section S", family, loadCase: "Load case X", method: "Benchmark worksheet", methodRevision: "R2", checks, calculated: true };
}

function calculated(input: unknown) {
  const result = evaluateSteelMemberCheck(input);
  assert.equal(result.status, "draft-unverified");
  return result;
}

function refused(input: unknown, message?: RegExp) {
  const result = evaluateSteelMemberCheck(input);
  assert.equal(result.status, "needs-input");
  assert.ok(result.issues.length);
  if (message) assert.match(result.issues.join("\n"), message);
  assert.equal("governingChecks" in result, false);
  assert.equal("checks" in result, false);
}

test("hot-rolled check reproduces three hand ratios, retaining the governing action and source values", () => {
  const input = member([
    check("Tie", "Axial tension", "60", "120", "kN"),
    check("Web", "Shear", "54", "60", "kN"),
    check("Major-axis flexure", "Bending", "12", "8", "kN m"),
  ]);
  const snapshot = JSON.stringify(input);
  const result = calculated(input);
  assert.deepEqual(result.checks.map(row => row.utilization), [0.5, 0.9, 1.5]);
  assert.deepEqual(result.checks.map(row => row.relation), ["below", "below", "above"]);
  assert.deepEqual(result.governingChecks, ["Major-axis flexure"]);
  assert.deepEqual(result.checks.map(row => row.governing), [false, false, true]);
  assert.equal(result.memberId, input.memberId);
  assert.equal(result.section, input.section);
  assert.equal(result.loadCase, input.loadCase);
  assert.equal(result.method, input.method);
  assert.equal(result.methodRevision, input.methodRevision);
  assert.equal(result.checks[2].demandSource, input.checks[2].demandSource);
  assert.equal(result.checks[2].capacitySource, input.checks[2].capacitySource);
  assert.equal(result.verifiedQuoteEligible, false);
  assert.match(result.estimateLabel, /not structural engineering sign-off/);
  assert.equal(JSON.stringify(input), snapshot);
});

test("cold-formed reference case retains both governing checks and a zero torsion demand", () => {
  const result = calculated(member([
    check("Compression", "Axial compression", "1200", "1600", "lbf"),
    check("Torsion", "Torsion", "0", "20", "lbf ft"),
    check("Shear", "Shear", "720", "960", "lbf"),
  ], "Cold-formed steel"));
  assert.equal(result.family, "Cold-formed steel");
  assert.deepEqual(result.checks.map(row => row.utilization), [0.75, 0, 0.75]);
  assert.deepEqual(result.governingChecks, ["Compression", "Shear"]);
});

test("a magnitude exactly at capacity, equivalent decimal ties and all-zero checks keep their proper rankings", () => {
  const first = check("A", "Shear", ".75", "0.7500", "kip");
  const second = check("B", "Shear", "12.", "012", "kN");
  const result = calculated(member([first, second]));
  assert.deepEqual(result.governingChecks, ["A", "B"]);
  assert.deepEqual(result.checks.map(row => row.relation), ["at", "at"]);
  const zeros = calculated(member([{ ...first, demand: "0.0" }, { ...second, demand: "0" }]));
  assert.deepEqual(zeros.governingChecks, ["A", "B"]);
  assert.deepEqual(zeros.checks.map(row => row.utilization), [0, 0]);
});

test("distinct exact ratios still rank correctly when floating point rounds both to one", () => {
  const result = calculated(member([
    check("At capacity", "Shear", "1", "1", "kN"),
    check("Above capacity", "Shear", "10000000000000001", "10000000000000000", "kN"),
  ]));
  assert.deepEqual(result.checks.map(row => row.utilization), [1, 1]);
  assert.deepEqual(result.checks.map(row => row.relation), ["at", "above"]);
  assert.deepEqual(result.governingChecks, ["Above capacity"]);
});

test("unit mismatches and incompatible actions suppress the complete member result", () => {
  const valid = check("Shear", "Shear", "12", "20", "kN");
  refused(member([valid, { ...valid, name: "Wrong scale", capacityUnit: "N" }]), /same unit/);
  refused(member([check("Wrong bending", "Bending", "12", "20", "kN")]), /moment unit/);
  refused(member([check("Wrong shear", "Shear", "12", "20", "kip ft")]), /force unit/);
});

test("signed, non-finite, malformed or absent numbers are refused and a zero capacity is never divided", () => {
  const valid = check("Shear", "Shear", "0", "20", "kN");
  for (const demand of ["", "  ", "-1", "NaN", "Infinity", "1e3", "0x22", "1,000", "12 mm", "."]) {
    refused(member([{ ...valid, demand }]), /demand/);
  }
  for (const capacity of ["0", "0.000", "-10", ".", "1e3", ""]) {
    refused(member([{ ...valid, capacity }]), /capacity/i);
  }
});

test("a named member, load case, method revision and both numerical sources are required", () => {
  const valid = check("Flexure", "Bending", "2", "4", "N mm");
  for (const key of ["memberId", "section", "family", "loadCase", "method", "methodRevision"]) {
    refused({ ...member([valid]), [key]: "" });
  }
  for (const key of ["name", "action", "demandUnit", "capacityUnit", "demandSource", "capacitySource"]) {
    refused(member([{ ...valid, [key]: "" }]));
  }
  refused(member([valid, { ...valid, name: "  FLEXURE  " }]), /distinct name/);
  refused(member([]), /at least one/);
});

test("a partially typed draft persists, while unknown input, extra keys and oversized inputs are rejected", () => {
  const draft = createEmptySteelMemberCheckForm();
  assert.deepEqual(steelMemberCheckFormSchema.parse(draft), draft);
  assert.deepEqual(draft.checks, [createEmptySteelCheckRow()]);
  assert.equal(draft.calculated, false);
  refused(draft);
  const valid = check("A", "Shear", "1", "2", "N");
  refused({ ...member([valid]), madeUp: true });
  refused({ ...member([valid]), checks: [null] });
  refused(member([{ ...valid, demand: "1".repeat(81) }]));
  refused(member(Array.from({ length: MAX_STEEL_CHECKS + 1 }, (_, i) => ({ ...valid, name: String(i) }))));
  assert.equal(createEmptySteelMemberCheckForm().checks === draft.checks, false);
});
