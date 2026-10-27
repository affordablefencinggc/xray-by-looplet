import assert from "node:assert/strict";
import test from "node:test";
import { checkTelecomSchedule, formatTelecomLossNumber } from "./telecomSchedule.ts";

const base = () => ({
  ports: [
    { portId: "P-01", deviceId: "SW-1", sourceReference: "rack schedule rev A, row 2" },
    { portId: "P-02", deviceId: "SW-2", sourceReference: "rack schedule rev A, row 3" },
  ],
  fibres: [{
    fibreId: "F-01", fromPortId: "P-01", toPortId: "P-02",
    lengthKm: { value: "2.5", sourceReference: "route schedule rev B, row 4" },
    sourceReference: "route schedule rev B, row 4",
  }],
  splices: [
    { spliceId: "S-01", fibreId: "F-01", sourceReference: "splice list rev C, row 2" },
    { spliceId: "S-02", fibreId: "F-01", sourceReference: "splice list rev C, row 3" },
    { spliceId: "S-03", fibreId: "F-01", sourceReference: "splice list rev C, row 4" },
  ],
  lossDbPerKm: { value: "0.2", sourceReference: "loss table rev D, per km" },
  lossDbPerSplice: { value: "0.05", sourceReference: "loss table rev D, per splice" },
});

test("computes a traceable draft loss budget from the exact supplied figures", () => {
  const result = checkTelecomSchedule(base());
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.equal(result.consistent, true);
  assert.equal(result.lossBudgets.length, 1);
  const budget = result.lossBudgets[0];
  assert.equal(budget.distanceLossDb, 2.5 * 0.2);
  assert.equal(budget.spliceLossDb, 3 * 0.05);
  assert.equal(budget.totalLossDb, 2.5 * 0.2 + 3 * 0.05);
  assert.equal(budget.totalLossDb, 0.65);
  assert.deepEqual(budget.spliceSourceReferences, ["splice list rev C, row 2", "splice list rev C, row 3", "splice list rev C, row 4"]);
  assert.deepEqual([
    budget.lengthSourceReference,
    budget.lossDbPerKmSourceReference,
    budget.lossDbPerSpliceSourceReference,
  ], ["route schedule rev B, row 4", "loss table rev D, per km", "loss table rev D, per splice"]);
});

test("unresolved ports, duplicate ids and orphan splices are findings and block budgets", () => {
  const input = base();
  input.ports.push({ portId: "P-01", deviceId: "SW-9", sourceReference: "other rack row" });
  input.fibres[0].toPortId = "P-MISSING";
  input.splices.push({ spliceId: "S-01", fibreId: "F-01", sourceReference: "duplicate splice row" });
  input.splices.push({ spliceId: "S-04", fibreId: "F-404", sourceReference: "orphan splice row" });
  const result = checkTelecomSchedule(input);
  assert.equal(result.lossBudgets.length, 0);
  assert.ok(result.issues.some((issue) => issue.kind === "duplicate-telecom-port" && issue.portId === "P-01"));
  assert.ok(result.issues.some((issue) => issue.kind === "unresolved-telecom-fibre-port" && issue.reason === "not-listed"));
  assert.ok(result.issues.some((issue) => issue.kind === "duplicate-telecom-splice" && issue.spliceId === "S-01"));
  assert.ok(result.issues.some((issue) => issue.kind === "splice-for-unknown-telecom-fibre" && issue.fibreId === "F-404"));
});

test("a missing loss source or malformed length never becomes a budget", () => {
  const input = base();
  input.fibres[0].lengthKm.value = "1e3";
  input.lossDbPerKm.sourceReference = "";
  const result = checkTelecomSchedule(input);
  assert.equal(result.lossBudgets.length, 0);
  assert.ok(result.issues.some((issue) => issue.kind === "invalid-telecom-number" && issue.field === "length in km" && issue.reason === "invalid"));
  assert.ok(result.issues.some((issue) => issue.kind === "missing-telecom-loss-source" && issue.field === "loss per km"));
});

test("zero supplied loss factors are retained, and an empty splice list gives a stated zero count", () => {
  const input = base();
  input.splices = [];
  input.lossDbPerKm.value = "0";
  input.lossDbPerSplice.value = "0";
  const result = checkTelecomSchedule(input);
  assert.equal(result.lossBudgets[0].spliceCount, 0);
  assert.equal(result.lossBudgets[0].totalLossDb, 0);
  assert.equal(result.lossBudgets[0].lossDbPerKmSourceReference, "loss table rev D, per km");
});

test("the source records are not mutated and unknown fields are rejected", () => {
  const input = base();
  const before = structuredClone(input);
  checkTelecomSchedule(input);
  assert.deepEqual(input, before);
  assert.throws(() => checkTelecomSchedule({ ...base(), typicalLoss: 0.1 }), /Unrecognized key/);
});

test("loss display removes floating-point tail digits without hiding small supplied results", () => {
  assert.equal(formatTelecomLossNumber(1.5 * 0.2 + 0.05), "0.35");
  assert.equal(formatTelecomLossNumber(0), "0");
  assert.equal(formatTelecomLossNumber(0.000000001), "0.000000001");
});
