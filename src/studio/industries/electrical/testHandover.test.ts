import assert from "node:assert/strict";
import test from "node:test";
import { checkTestHandover } from "./testHandover.ts";

const req = (circuitId: string, testType: string, direction: "at-least" | "at-most", value: number, unit: string) => ({ circuitId, testType, direction, limit: { value, unit, sourceReference: "Synthetic project test schedule, revision A" } });
const res = (resultId: string, circuitId: string, testType: string, value: number, unit: string, testedOn = "2026-10-20", instrumentId = "I1") => ({ resultId, circuitId, testType, measured: { value, unit }, testedOn, testedBy: "Synthetic Tester", instrumentId });
const inst = (instrumentId = "I1", calibrationDueOn = "2026-12-31") => ({ instrumentId, calibrationDueOn });
const base = () => ({
  requirements: [req("C1", "insulation", "at-least", 1, "MOhm"), req("C1", "loop", "at-most", 1.5, "Ohm")],
  results: [res("R1", "C1", "insulation", 20, "MOhm"), res("R2", "C1", "loop", 0.8, "Ohm")],
  instruments: [inst()],
});

test("every required test recorded, in limits, in unit and with an in-date instrument completes the handover", () => {
  const result = checkTestHandover(base());
  assert.deepEqual(result.issues, []);
  assert.equal(result.handoverComplete, true);
  assert.equal(result.requiredCount, 2);
  assert.equal(result.passedCount, 2);
  assert.equal(result.status, "draft-unverified");
  assert.ok(result.exclusions.includes("pass limits"));
});

test("at-least and at-most limits: equal passes, one step the wrong way fails", () => {
  const atLeast = (v: number) => checkTestHandover({ ...base(), results: [res("R1", "C1", "insulation", v, "MOhm"), res("R2", "C1", "loop", 0.8, "Ohm")] });
  assert.deepEqual(atLeast(1).issues, []);
  assert.deepEqual(atLeast(0.99).issues, [{ kind: "result-fails-limit", resultId: "R1", measured: 0.99, direction: "at-least", limit: 1 }]);
  const atMost = (v: number) => checkTestHandover({ ...base(), results: [res("R1", "C1", "insulation", 20, "MOhm"), res("R2", "C1", "loop", v, "Ohm")] });
  assert.deepEqual(atMost(1.5).issues, []);
  assert.deepEqual(atMost(1.51).issues, [{ kind: "result-fails-limit", resultId: "R2", measured: 1.51, direction: "at-most", limit: 1.5 }]);
});

test("a required test with no result is reported and the handover is incomplete", () => {
  const result = checkTestHandover({ ...base(), results: [res("R1", "C1", "insulation", 20, "MOhm")] });
  assert.deepEqual(result.issues, [{ kind: "required-test-has-no-result", circuitId: "C1", testType: "loop" }]);
  assert.equal(result.handoverComplete, false);
  assert.equal(result.passedCount, 1);
});

test("a result in another unit is reported and never converted", () => {
  const result = checkTestHandover({ ...base(), results: [res("R1", "C1", "insulation", 20000, "kOhm"), res("R2", "C1", "loop", 0.8, "Ohm")] });
  assert.deepEqual(result.issues, [{ kind: "unit-differs-from-limit", resultId: "R1", resultUnit: "kOhm", limitUnit: "MOhm" }]);
  assert.equal(result.passedCount, 1);
});

test("an instrument due on the test day is in date; the day after is expired; unknown instruments are reported", () => {
  const onDay = checkTestHandover({ ...base(), instruments: [inst("I1", "2026-10-20")] });
  assert.deepEqual(onDay.issues, []);
  const expired = checkTestHandover({ ...base(), instruments: [inst("I1", "2026-10-19")] });
  assert.deepEqual(expired.issues.map((issue) => issue.kind), ["instrument-calibration-expired-at-test", "instrument-calibration-expired-at-test"]);
  const unknown = checkTestHandover({ ...base(), results: [res("R1", "C1", "insulation", 20, "MOhm", "2026-10-20", "I9"), res("R2", "C1", "loop", 0.8, "Ohm")] });
  assert.deepEqual(unknown.issues, [{ kind: "unknown-instrument", resultId: "R1", instrumentId: "I9" }]);
});

test("with several results for one test the latest test date is judged, so a retest after a failure can pass", () => {
  const result = checkTestHandover({ ...base(), results: [res("R1", "C1", "insulation", 0.5, "MOhm", "2026-10-18"), res("R3", "C1", "insulation", 20, "MOhm", "2026-10-20"), res("R2", "C1", "loop", 0.8, "Ohm")] });
  assert.deepEqual(result.issues, []);
  const worse = checkTestHandover({ ...base(), results: [res("R1", "C1", "insulation", 20, "MOhm", "2026-10-18"), res("R3", "C1", "insulation", 0.5, "MOhm", "2026-10-20"), res("R2", "C1", "loop", 0.8, "Ohm")] });
  assert.deepEqual(worse.issues, [{ kind: "result-fails-limit", resultId: "R3", measured: 0.5, direction: "at-least", limit: 1 }]);
});

test("a result for a test nobody required, and test types matched as exact text", () => {
  const extra = checkTestHandover({ ...base(), results: [...base().results, res("R9", "C2", "insulation", 5, "MOhm")] });
  assert.deepEqual(extra.issues, [{ kind: "result-for-unrequired-test", resultId: "R9", circuitId: "C2", testType: "insulation" }]);
  const exact = checkTestHandover({ ...base(), results: [res("R1", "C1", "Insulation", 20, "MOhm"), res("R2", "C1", "loop", 0.8, "Ohm")] });
  assert.deepEqual(exact.issues.map((issue) => issue.kind), ["result-for-unrequired-test", "required-test-has-no-result"]);
});

test("duplicate requirements, result ids and instruments are reported once", () => {
  const result = checkTestHandover({
    requirements: [...base().requirements, req("C1", "loop", "at-most", 9, "Ohm")],
    results: [...base().results, res("R1", "C1", "loop", 0.1, "Ohm")],
    instruments: [inst(), inst("I1", "2000-01-01")],
  });
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["duplicate-requirement", "duplicate-instrument-id", "duplicate-result-id"]);
  assert.equal(result.handoverComplete, false);
});

test("negative or missing measurements, impossible dates, empty requirements and extra keys are rejected, input unchanged", () => {
  assert.throws(() => checkTestHandover({ ...base(), results: [res("R1", "C1", "insulation", -1, "MOhm")] }));
  assert.throws(() => checkTestHandover({ ...base(), results: [res("R1", "C1", "insulation", 20, "MOhm", "2026-02-30")] }));
  assert.throws(() => checkTestHandover({ ...base(), requirements: [] }));
  assert.throws(() => checkTestHandover({ ...base(), requirements: [{ ...base().requirements[0], limit: { value: 1, unit: "MOhm" } }] }));
  assert.throws(() => checkTestHandover({ ...base(), extra: 1 }));
  const given = base();
  const snapshot = JSON.stringify(given);
  checkTestHandover(given);
  assert.equal(JSON.stringify(given), snapshot);
});
