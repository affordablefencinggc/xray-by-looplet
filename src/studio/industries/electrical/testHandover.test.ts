import assert from "node:assert/strict";
import test from "node:test";
import { checkTestHandover } from "./testHandover.ts";
import * as handover from "./testHandover.ts";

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

const sameDay = "2026-10-20";

test("the judging note says which result is judged when a test has several, including two on the same day", () => {
  assert.equal(
    handover.TEST_HANDOVER_JUDGING_NOTE,
    "Where a test has several results the latest test date is the one judged. If two are dated the same day, the one lower in the list is judged and the other is set aside.",
  );
});

test("two results for one test on the same day: the one lower in the list is judged and the other is named as set aside; the verdict does not change", () => {
  const failFirst = checkTestHandover({ ...base(), results: [res("R1", "C1", "insulation", 0.4, "MOhm", sameDay), res("R3", "C1", "insulation", 20, "MOhm", sameDay), res("R2", "C1", "loop", 0.8, "Ohm")] });
  assert.deepEqual(failFirst.issues, []);
  assert.equal(failFirst.handoverComplete, true);
  assert.deepEqual(failFirst.sameDayResults, [{ circuitId: "C1", testType: "insulation", testedOn: sameDay, judgedResultId: "R3", setAsideResultIds: ["R1"] }]);
  const passFirst = checkTestHandover({ ...base(), results: [res("R3", "C1", "insulation", 20, "MOhm", sameDay), res("R1", "C1", "insulation", 0.4, "MOhm", sameDay), res("R2", "C1", "loop", 0.8, "Ohm")] });
  assert.deepEqual(passFirst.issues, [{ kind: "result-fails-limit", resultId: "R1", measured: 0.4, direction: "at-least", limit: 1 }]);
  assert.deepEqual(passFirst.sameDayResults, [{ circuitId: "C1", testType: "insulation", testedOn: sameDay, judgedResultId: "R1", setAsideResultIds: ["R3"] }]);
});

test("same-day results are named only for results that share the latest date; a repeated result id is not one of them", () => {
  const mixed = checkTestHandover({ ...base(), results: [res("R1", "C1", "insulation", 0.4, "MOhm", "2026-10-18"), res("R2", "C1", "insulation", 20, "MOhm", sameDay), res("R3", "C1", "insulation", 21, "MOhm", sameDay), res("R4", "C1", "loop", 0.8, "Ohm", sameDay)] });
  assert.deepEqual(mixed.sameDayResults, [{ circuitId: "C1", testType: "insulation", testedOn: sameDay, judgedResultId: "R3", setAsideResultIds: ["R2"] }]);
  const differentDays = checkTestHandover({ ...base(), results: [res("R1", "C1", "insulation", 20, "MOhm", "2026-10-18"), res("R2", "C1", "insulation", 21, "MOhm", sameDay), res("R4", "C1", "loop", 0.8, "Ohm")] });
  assert.deepEqual(differentDays.sameDayResults, []);
  const three = checkTestHandover({ ...base(), results: [res("R1", "C1", "insulation", 20, "MOhm", sameDay), res("R2", "C1", "insulation", 21, "MOhm", sameDay), res("R2", "C1", "insulation", 0.1, "MOhm", sameDay), res("R3", "C1", "insulation", 22, "MOhm", sameDay), res("R4", "C1", "loop", 0.8, "Ohm")] });
  assert.deepEqual(three.sameDayResults, [{ circuitId: "C1", testType: "insulation", testedOn: sameDay, judgedResultId: "R3", setAsideResultIds: ["R1", "R2"] }]);
  assert.deepEqual(checkTestHandover(base()).sameDayResults, []);
});

test("a result dated earlier than the one already judged never takes over, wherever it stands in the list", () => {
  const laterFirst = checkTestHandover({ ...base(), results: [res("R3", "C1", "insulation", 20, "MOhm", "2026-10-20"), res("R1", "C1", "insulation", 0.4, "MOhm", "2026-10-18"), res("R2", "C1", "loop", 0.8, "Ohm")] });
  assert.deepEqual(laterFirst.issues, []);
  assert.equal(laterFirst.handoverComplete, true);
  assert.deepEqual(laterFirst.sameDayResults, []);
  const failingLater = checkTestHandover({ ...base(), results: [res("R3", "C1", "insulation", 0.4, "MOhm", "2026-10-20"), res("R1", "C1", "insulation", 20, "MOhm", "2026-10-18"), res("R2", "C1", "loop", 0.8, "Ohm")] });
  assert.deepEqual(failingLater.issues, [{ kind: "result-fails-limit", resultId: "R3", measured: 0.4, direction: "at-least", limit: 1 }]);
  assert.deepEqual(failingLater.sameDayResults, []);
});

test("the same-day sentence names the test, the date, the judged result and every result set aside", () => {
  assert.equal(
    handover.sameDayResultSentence({ circuitId: "C1", testType: "insulation", testedOn: sameDay, judgedResultId: "R3", setAsideResultIds: ["R1"] }),
    "For the insulation test on circuit C1, results R1 and R3 are both dated 2026-10-20. R3, lower in the list, is judged; R1 is set aside.",
  );
  assert.equal(
    handover.sameDayResultSentence({ circuitId: "C1", testType: "insulation", testedOn: sameDay, judgedResultId: "R3", setAsideResultIds: ["R1", "R2"] }),
    "For the insulation test on circuit C1, results R1, R2 and R3 are all dated 2026-10-20. R3, lower in the list, is judged; R1 and R2 are set aside.",
  );
});

test("a result that differs from a required test only in letter case or invisible characters says what it looks like", () => {
  const invisible = String.fromCharCode(0x200b);
  const lower = checkTestHandover({ ...base(), results: [res("R1", "c1", "insulation", 20, "MOhm"), res("R2", "C1", "loop", 0.8, "Ohm")] });
  assert.deepEqual(lower.issues[0], { kind: "result-for-unrequired-test", resultId: "R1", circuitId: "c1", testType: "insulation", looksLike: { circuitId: "C1", testType: "insulation" } });
  assert.equal(lower.handoverComplete, false);
  const hidden = checkTestHandover({ ...base(), results: [res("R1", "C1" + invisible, "insulation", 20, "MOhm"), res("R2", "C1", "loop", 0.8, "Ohm")] });
  assert.deepEqual(hidden.issues[0], { kind: "result-for-unrequired-test", resultId: "R1", circuitId: "C1" + invisible, testType: "insulation", looksLike: { circuitId: "C1", testType: "insulation" } });
  const testTypeCase = checkTestHandover({ ...base(), results: [res("R1", "C1", "Insulation", 20, "MOhm"), res("R2", "C1", "loop", 0.8, "Ohm")] });
  assert.deepEqual(testTypeCase.issues[0], { kind: "result-for-unrequired-test", resultId: "R1", circuitId: "C1", testType: "Insulation", looksLike: { circuitId: "C1", testType: "insulation" } });
});

test("a result that is simply for another circuit or test carries no look-alike, and matching stays exact", () => {
  const other = checkTestHandover({ ...base(), results: [...base().results, res("R9", "C2", "insulation", 5, "MOhm"), res("R8", "C-1", "insulation", 5, "MOhm"), res("R7", "C1", "continuity", 5, "MOhm")] });
  assert.deepEqual(other.issues, [
    { kind: "result-for-unrequired-test", resultId: "R9", circuitId: "C2", testType: "insulation" },
    { kind: "result-for-unrequired-test", resultId: "R8", circuitId: "C-1", testType: "insulation" },
    { kind: "result-for-unrequired-test", resultId: "R7", circuitId: "C1", testType: "continuity" },
  ]);
  assert.equal(other.handoverComplete, false);
});
