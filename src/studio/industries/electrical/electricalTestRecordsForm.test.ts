import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateElectricalForm,
  createEmptyElectricalForm,
  createEmptyElectricalTestInstrument,
  createEmptyElectricalTestRequirement,
  createEmptyElectricalTestResult,
  electricalFormSchema,
  type ElectricalForm,
} from "./electricalForm.ts";

const op = (value: string, sourceReference = "Synthetic project test schedule") => ({ value, sourceReference });
const form = (over: Partial<ElectricalForm> = {}): ElectricalForm => ({ ...createEmptyElectricalForm(), voltageRuns: [], ...over });

const testReq = (over = {}) => ({
  ...createEmptyElectricalTestRequirement(), circuitId: "C1", testType: "insulation", direction: "at-least" as const,
  limit: op("1"), unit: "MOhm", ...over,
});
const testRes = (over = {}) => ({
  ...createEmptyElectricalTestResult(), resultId: "R1", circuitId: "C1", testType: "insulation", measured: "20", unit: "MOhm",
  testedOn: "2026-10-20", testedBy: "Synthetic Tester", instrumentId: "I1", ...over,
});
const testInst = (over = {}) => ({ ...createEmptyElectricalTestInstrument(), instrumentId: "I1", calibrationDueOn: "2026-12-31", ...over });

test("the test records section completes the handover when every required test is recorded, in limit, in unit and in date", () => {
  const result = calculateElectricalForm(form({ testRequirements: [testReq()], testResults: [testRes()], testInstruments: [testInst()] }));
  assert.equal(result.testHandover!.handoverComplete, true);
  assert.equal(result.testHandover!.passedCount, 1);
  assert.equal(result.testHandover!.status, "draft-unverified");
});

test("a result outside the limit, in another unit, or from an expired instrument is reported, never converted or waved through", () => {
  const fail = calculateElectricalForm(form({ testRequirements: [testReq()], testResults: [testRes({ measured: "0.5" })], testInstruments: [testInst()] }));
  assert.deepEqual(fail.testHandover!.issues.map((issue) => issue.kind), ["result-fails-limit"]);
  const unit = calculateElectricalForm(form({ testRequirements: [testReq()], testResults: [testRes({ unit: "kOhm" })], testInstruments: [testInst()] }));
  assert.deepEqual(unit.testHandover!.issues.map((issue) => issue.kind), ["unit-differs-from-limit"]);
  const expired = calculateElectricalForm(form({ testRequirements: [testReq()], testResults: [testRes()], testInstruments: [testInst({ calibrationDueOn: "2026-10-19" })] }));
  assert.deepEqual(expired.testHandover!.issues.map((issue) => issue.kind), ["instrument-calibration-expired-at-test"]);
  assert.equal(expired.testHandover!.handoverComplete, false);
});

test("a measured zero is a real reading, but a blank or non-numeric measured value is refused, never read as zero", () => {
  const zero = calculateElectricalForm(form({
    testRequirements: [testReq({ testType: "loop", direction: "at-most", limit: op("1.5"), unit: "Ohm" })],
    testResults: [testRes({ testType: "loop", measured: "0", unit: "Ohm" })], testInstruments: [testInst()],
  }));
  assert.deepEqual(zero.testHandover!.issues, []);
  assert.throws(() => calculateElectricalForm(form({ testRequirements: [testReq()], testResults: [testRes({ measured: "" })], testInstruments: [testInst()] })), /Test result 1 measured value: enter the measured value/);
  for (const bad of ["abc", "-1", "1e3", "5,5"]) {
    assert.throws(() => calculateElectricalForm(form({ testRequirements: [testReq()], testResults: [testRes({ measured: bad })], testInstruments: [testInst()] })), /Test result 1 measured value: enter an explicit decimal value/, bad);
  }
});

test("dates must be written YYYY-MM-DD and be real dates, for results and for instrument calibration", () => {
  for (const bad of ["20/10/2026", "2026-2-3", "", "tomorrow"]) {
    assert.throws(() => calculateElectricalForm(form({ testRequirements: [testReq()], testResults: [testRes({ testedOn: bad })], testInstruments: [testInst()] })), /Test result 1 test date: enter the date as YYYY-MM-DD/, bad);
  }
  assert.throws(() => calculateElectricalForm(form({ testRequirements: [testReq()], testResults: [testRes({ testedOn: "2026-02-30" })], testInstruments: [testInst()] })), /Test result 1 test date: that is not a real calendar date/);
  assert.throws(() => calculateElectricalForm(form({ testRequirements: [testReq()], testResults: [testRes()], testInstruments: [testInst({ calibrationDueOn: "2026-13-01" })] })), /Instrument 1 calibration due date: that is not a real calendar date/);
});

test("half-filled test rows are refused in plain words; results or instruments need a required test; blank rows are skipped", () => {
  assert.throws(() => calculateElectricalForm(form({ testRequirements: [testReq({ unit: "" })] })), /Required test 1 unit: enter the identifier/);
  assert.throws(() => calculateElectricalForm(form({ testRequirements: [testReq({ limit: op("1", "") })] })), /Required test 1 limit: enter the source reference/);
  assert.throws(() => calculateElectricalForm(form({ testRequirements: [testReq()], testResults: [testRes({ testedBy: "" })], testInstruments: [testInst()] })), /Test result 1 tester: enter the identifier/);
  assert.throws(() => calculateElectricalForm(form({ testResults: [testRes()] })), /Test records: enter at least one required test/);
  assert.throws(() => calculateElectricalForm(form({ testInstruments: [testInst()] })), /Test records: enter at least one required test/);
  const blank = calculateElectricalForm(form({ testRequirements: [createEmptyElectricalTestRequirement()], testResults: [createEmptyElectricalTestResult()], testInstruments: [createEmptyElectricalTestInstrument()] }));
  assert.equal(blank.testHandover, null);
});

test("a draft saved before the test arrays existed still opens, with those sections empty", () => {
  const { testRequirements, testResults, testInstruments, ...old } = createEmptyElectricalForm();
  void testRequirements; void testResults; void testInstruments;
  const parsed = electricalFormSchema.parse(old);
  assert.deepEqual([parsed.testRequirements, parsed.testResults, parsed.testInstruments], [[], [], []]);
});
