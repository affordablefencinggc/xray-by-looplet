import assert from "node:assert/strict";
import test from "node:test";
import { checkDrainageFallsDraft } from "./drainageFalls.ts";

const operand = (value: number) => ({ value, sourceReference: "Synthetic drainage levels, revision A" });
const run = (
  runId: string,
  upstreamInvertM: number,
  downstreamInvertM: number,
  lengthM: number,
  extra: Record<string, unknown> = {},
) => ({
  runId,
  upstreamInvertM: operand(upstreamInvertM),
  downstreamInvertM: operand(downstreamInvertM),
  lengthM: operand(lengthM),
  minimumGradientOneIn: operand(60),
  ...extra,
});

test("a run reports its fall, its gradient as 1 in N and its standing against the minimum gradient", () => {
  // 24 m of run falling 0.5 m is 1 in 48, steeper than the supplied 1 in 60.
  const result = checkDrainageFallsDraft({ runs: [run("DR-1", 3.25, 2.75, 24)] });
  assert.equal(result.runs[0].fallM, 0.5);
  assert.equal(result.runs[0].gradientOneIn, 48);
  assert.equal(result.runs[0].gradientText, "1 in 48");
  assert.equal(result.runs[0].withinMinimumGradient, true);
  assert.equal(result.runs[0].upstreamRunId, null);
  assert.equal(result.runs[0].junctionDropM, null);
  assert.deepEqual(result.issues, []);
  assert.equal(result.withinLimits, true);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.equal(result.ruleset, "plumbing-drainage-falls-v1");
  assert.equal(result.estimateLabel.length > 0, true);
  assert.equal(result.scopeRule.length > 0, true);
  assert.equal(result.exclusions.length > 0, true);
});

test("a schedule with no issues reports every run within the limits", () => {
  // DR-2 starts exactly where DR-1 ends, so the junction does not rise.
  const result = checkDrainageFallsDraft({ runs: [
    run("DR-1", 3.25, 2.75, 30),
    run("DR-2", 2.75, 2.25, 30, { upstreamRunId: "DR-1" }),
  ] });
  assert.equal(result.runs.length, 2);
  assert.equal(result.runs[0].gradientOneIn, 60);
  assert.equal(result.runs[1].gradientOneIn, 60);
  assert.equal(result.runs[1].upstreamRunId, "DR-1");
  assert.equal(result.runs[1].junctionDropM, 0);
  assert.deepEqual(result.issues, []);
  assert.equal(result.withinLimits, true);
});

test("a fall exactly at the minimum gradient is within it", () => {
  // 30 m of run falling 0.5 m is exactly 1 in 60, which is the supplied minimum.
  const result = checkDrainageFallsDraft({ runs: [run("DR-1", 3.25, 2.75, 30)] });
  assert.equal(result.runs[0].gradientOneIn, 60);
  assert.equal(result.runs[0].withinMinimumGradient, true);
  assert.deepEqual(result.issues, []);
  assert.equal(result.withinLimits, true);
});

test("a run with a shallower gradient than the minimum is reported", () => {
  // 40 m of run falling 0.5 m is 1 in 80, shallower than the supplied 1 in 60.
  const result = checkDrainageFallsDraft({ runs: [run("DR-1", 3.25, 2.75, 40)] });
  assert.equal(result.runs[0].gradientOneIn, 80);
  assert.equal(result.runs[0].withinMinimumGradient, false);
  assert.deepEqual(result.issues, [
    { kind: "below-minimum-gradient", runId: "DR-1", gradientOneIn: 80, minimumGradientOneIn: 60 },
  ]);
  assert.equal(result.withinLimits, false);
});

test("an uphill run is reported", () => {
  const result = checkDrainageFallsDraft({ runs: [run("DR-1", 2.5, 2.75, 30)] });
  assert.equal(result.runs[0].fallM, -0.25);
  assert.equal(result.runs[0].gradientOneIn, null);
  assert.equal(result.runs[0].gradientText, null);
  assert.equal(result.runs[0].withinMinimumGradient, false);
  assert.deepEqual(result.issues, [{ kind: "uphill-run", runId: "DR-1", fallM: -0.25 }]);
  assert.equal(result.withinLimits, false);
});

test("a run with no fall is reported", () => {
  const result = checkDrainageFallsDraft({ runs: [run("DR-1", 2.5, 2.5, 30)] });
  assert.equal(result.runs[0].fallM, 0);
  assert.equal(result.runs[0].gradientOneIn, null);
  assert.equal(result.runs[0].gradientText, null);
  assert.equal(result.runs[0].withinMinimumGradient, false);
  assert.deepEqual(result.issues, [{ kind: "no-fall", runId: "DR-1" }]);
  assert.equal(result.withinLimits, false);
});

test("a junction where the downstream start invert is above the upstream end invert is reported", () => {
  // DR-1 ends at 2.75 m but DR-2 starts at 3.00 m, so the connection rises 0.25 m.
  const result = checkDrainageFallsDraft({ runs: [
    run("DR-1", 3.25, 2.75, 30),
    run("DR-2", 3.0, 2.5, 30, { upstreamRunId: "DR-1" }),
  ] });
  assert.equal(result.runs[1].junctionDropM, -0.25);
  assert.deepEqual(result.issues, [
    { kind: "junction-rise", runId: "DR-2", upstreamRunId: "DR-1", riseM: 0.25 },
  ]);
  assert.equal(result.withinLimits, false);
});

test("the junction drop is reported for a correct connection", () => {
  // DR-1 ends at 2.75 m and DR-2 starts at 2.50 m, so the junction drops 0.25 m.
  // This test pins the reported drop; the clean case above carries the other half
  // of the connection, that a correct junction raises no issue.
  const result = checkDrainageFallsDraft({ runs: [
    run("DR-1", 3.25, 2.75, 30),
    run("DR-2", 2.5, 2.0, 30, { upstreamRunId: "DR-1" }),
  ] });
  assert.equal(result.runs[1].junctionDropM, 0.25);
  assert.equal(result.runs[1].fallM, 0.5);
  assert.equal(result.runs[1].gradientOneIn, 60);
  assert.equal(result.runs[1].withinMinimumGradient, true);
});

test("an unknown upstream run is reported", () => {
  const result = checkDrainageFallsDraft({ runs: [run("DR-1", 3.25, 2.75, 30, { upstreamRunId: "DR-9" })] });
  assert.equal(result.runs[0].junctionDropM, null);
  assert.deepEqual(result.issues, [
    { kind: "unknown-upstream-run", runId: "DR-1", upstreamRunId: "DR-9" },
  ]);
  assert.equal(result.withinLimits, false);
});

test("a duplicated run id is reported and counted once", () => {
  const result = checkDrainageFallsDraft({ runs: [
    run("DR-1", 3.25, 2.75, 30),
    run("DR-1", 3.25, 2.75, 40),
  ] });
  assert.equal(result.runs.length, 1);
  assert.equal(result.runs[0].gradientOneIn, 60);
  assert.deepEqual(result.issues, [{ kind: "duplicate-run-id", runId: "DR-1" }]);
  // The retained run is still checked in full, so the duplicate alone does not
  // change withinLimits.
  assert.equal(result.withinLimits, true);
});

test("zero, negative, over-cap and non-finite operands are rejected", () => {
  assert.throws(() => checkDrainageFallsDraft({ runs: [run("DR-1", 0, 2.75, 30)] }));
  assert.throws(() => checkDrainageFallsDraft({ runs: [run("DR-1", 3.25, -2.75, 30)] }));
  assert.throws(() => checkDrainageFallsDraft({ runs: [run("DR-1", 3.25, 2.75, 0)] }));
  assert.throws(() => checkDrainageFallsDraft({ runs: [run("DR-1", 3.25, 2.75, Number.MAX_SAFE_INTEGER + 10)] }));
  assert.throws(() => checkDrainageFallsDraft({ runs: [run("DR-1", 3.25, 2.75, Number.POSITIVE_INFINITY)] }));
});

test("an operand without a source reference is rejected, as are extra keys and empty schedules", () => {
  assert.throws(() => checkDrainageFallsDraft({ runs: [{
    runId: "DR-1",
    upstreamInvertM: { value: 3.25 },
    downstreamInvertM: operand(2.75),
    lengthM: operand(30),
    minimumGradientOneIn: operand(60),
  }] }));
  assert.throws(() => checkDrainageFallsDraft({ runs: [run("DR-1", 3.25, 2.75, 30)], extra: true }));
  assert.throws(() => checkDrainageFallsDraft({ runs: [run("DR-1", 3.25, 2.75, 30, { pipeMaterial: "PVC" })] }));
  assert.throws(() => checkDrainageFallsDraft({ runs: [] }));
});

test("the input is not mutated", () => {
  const input = { runs: [run("DR-1", 3.25, 2.75, 30, { upstreamRunId: "DR-0" })] };
  const snapshot = JSON.stringify(input);
  checkDrainageFallsDraft(input);
  assert.equal(JSON.stringify(input), snapshot);
});
