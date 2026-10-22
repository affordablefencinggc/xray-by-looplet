import assert from "node:assert/strict";
import test from "node:test";
import { calculateSupportSpacingDraft } from "./supportSpacing.ts";

const operand = (value: number) => ({ value, sourceReference: "Synthetic support basis, revision A" });
const run = (runId: string, material: string, diameterMm: number, lengthM: number, extra: Record<string, unknown> = {}) => ({
  runId,
  material,
  nominalDiameterMm: operand(diameterMm),
  lengthM: operand(lengthM),
  barePipeLengthM: operand(lengthM),
  ...extra,
});

test("the run length over the spacing used gives the support count", () => {
  const result = calculateSupportSpacingDraft({ runs: [
    run("PR-1", "Copper", 22, 25, {
      maxSupportSpacingM: operand(3.5),
      selectedSupportSpacingM: operand(3),
      barePipeLengthM: operand(25),
      insulationLengthM: operand(20),
    }),
  ] });
  // 25 m at 3 m spacing is 8.33 spaces, which rounds up to 9 supports and never down.
  assert.equal(result.runs[0].supportSpacingUsedM, 3);
  assert.equal(result.runs[0].supportCount, 9);
  assert.equal(result.runs[0].withinMaxSpacing, true);
  assert.equal(result.runs[0].barePipeLengthM, 25);
  assert.equal(result.runs[0].insulationLengthM, 20);
  assert.equal(result.totals.totalSupportCount, 9);
  assert.equal(result.formula.supportCount, "support count = ceil(run length (m) / support spacing used (m))");
  assert.equal(result.formula.spacing, "support spacing used (m) = selected support spacing (m) when supplied, otherwise maximum support spacing (m)");
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.equal(result.ruleset, "plumbing-support-spacing-v1");
  assert.equal(result.estimateLabel.length > 0, true);
  assert.ok(result.exclusions.length > 0);
  assert.deepEqual(result.issues, []);
});

test("a run with no selected spacing uses the maximum the material allows", () => {
  const result = calculateSupportSpacingDraft({ runs: [run("PR-1", "Copper", 22, 30, { maxSupportSpacingM: operand(2.5) })] });
  assert.equal(result.runs[0].selectedSupportSpacingM, null);
  assert.equal(result.runs[0].maxSupportSpacingM, 2.5);
  assert.equal(result.runs[0].supportSpacingUsedM, 2.5);
  assert.equal(result.runs[0].supportCount, 12);
  // The spacing is the maximum itself here, so the equal-to-maximum verdict is left
  // to the test that makes that comparison the point.
});

test("the selected spacing is used in preference to the material maximum", () => {
  const result = calculateSupportSpacingDraft({ runs: [
    run("PR-1", "Copper", 22, 30, { maxSupportSpacingM: operand(3), selectedSupportSpacingM: operand(2.5) }),
  ] });
  assert.equal(result.runs[0].supportSpacingUsedM, 2.5);
  assert.equal(result.runs[0].supportCount, 12);
  assert.equal(result.runs[0].withinMaxSpacing, true);
});

test("a spacing equal to the material maximum is within the maximum", () => {
  const result = calculateSupportSpacingDraft({ runs: [
    run("PR-1", "Copper", 22, 30, { maxSupportSpacingM: operand(3), selectedSupportSpacingM: operand(3) }),
  ] });
  assert.equal(result.runs[0].withinMaxSpacing, true);
  assert.equal(result.runs[0].supportCount, 10);
  assert.deepEqual(result.issues, []);
});

test("a spacing over the material maximum is reported", () => {
  const result = calculateSupportSpacingDraft({ runs: [
    run("PR-1", "Copper", 22, 35, { maxSupportSpacingM: operand(3), selectedSupportSpacingM: operand(3.5) }),
  ] });
  assert.equal(result.runs[0].withinMaxSpacing, false);
  assert.deepEqual(result.issues, [{
    kind: "spacing-over-material-maximum",
    runId: "PR-1",
    supportSpacingUsedM: 3.5,
    maxSupportSpacingM: 3,
  }]);
});

test("the bare pipe length, the insulation length and the support count are reported separately", () => {
  const result = calculateSupportSpacingDraft({ runs: [
    run("PR-1", "Copper", 22, 30, {
      maxSupportSpacingM: operand(3.5),
      selectedSupportSpacingM: operand(3),
      barePipeLengthM: operand(30),
      insulationLengthM: operand(25),
    }),
    run("PR-2", "Copper", 15, 12, {
      maxSupportSpacingM: operand(3.5),
      selectedSupportSpacingM: operand(3),
      barePipeLengthM: operand(12),
      insulationLengthM: operand(12),
    }),
  ] });
  assert.equal(result.runs[0].barePipeLengthM, 30);
  assert.equal(result.runs[0].insulationLengthM, 25);
  assert.equal(result.runs[0].supportCount, 10);
  assert.equal(result.runs[1].barePipeLengthM, 12);
  assert.equal(result.runs[1].insulationLengthM, 12);
  assert.equal(result.runs[1].supportCount, 4);
  assert.equal(result.totals.totalBarePipeLengthM, 42);
  assert.equal(result.totals.totalInsulationLengthM, 37);
  assert.equal(result.totals.totalSupportCount, 14);
});

test("a missing insulation length stays null and is never counted as zero", () => {
  const result = calculateSupportSpacingDraft({ runs: [
    run("PR-1", "Copper", 22, 30, {
      maxSupportSpacingM: operand(3.5),
      selectedSupportSpacingM: operand(3),
      insulationLengthM: operand(30),
    }),
    run("PR-2", "Copper", 22, 30, { maxSupportSpacingM: operand(3.5), selectedSupportSpacingM: operand(3) }),
  ] });
  assert.equal(result.runs[0].insulationLengthM, 30);
  assert.equal(result.runs[1].insulationLengthM, null);
  assert.equal(result.totals.totalInsulationLengthM, null);
  assert.notEqual(result.totals.totalInsulationLengthM, 0);
  assert.equal(result.totals.totalBarePipeLengthM, 60);
});

test("a missing designed support count leaves the comparison unknown", () => {
  const result = calculateSupportSpacingDraft({ runs: [
    run("PR-1", "Copper", 22, 30, { maxSupportSpacingM: operand(3), selectedSupportSpacingM: operand(2) }),
  ] });
  assert.equal(result.runs[0].supportCount, 15);
  assert.equal(result.runs[0].designedSupportCount, null);
  assert.equal(result.runs[0].supportCountAgrees, null);
  assert.equal(result.totals.totalDesignedSupportCount, null);
  assert.deepEqual(result.issues, []);
});

test("a designed support count is compared with the computed count", () => {
  const differs = calculateSupportSpacingDraft({ runs: [
    run("PR-1", "Copper", 22, 30, { maxSupportSpacingM: operand(3), selectedSupportSpacingM: operand(2), supportCount: operand(17) }),
  ] });
  assert.equal(differs.runs[0].supportCountAgrees, false);
  assert.deepEqual(differs.issues, [{
    kind: "support-count-disagrees",
    runId: "PR-1",
    computedSupportCount: 15,
    designedSupportCount: 17,
  }]);
  const agrees = calculateSupportSpacingDraft({ runs: [
    run("PR-1", "Copper", 22, 30, { maxSupportSpacingM: operand(3), selectedSupportSpacingM: operand(2), supportCount: operand(15) }),
  ] });
  assert.equal(agrees.runs[0].supportCountAgrees, true);
  assert.deepEqual(agrees.issues, []);
});

test("a duplicated run id is reported and counted once", () => {
  const result = calculateSupportSpacingDraft({ runs: [
    run("PR-1", "Copper", 22, 30, { maxSupportSpacingM: operand(3), selectedSupportSpacingM: operand(2) }),
    run("PR-1", "Copper", 22, 10, { maxSupportSpacingM: operand(3), selectedSupportSpacingM: operand(2) }),
  ] });
  assert.equal(result.runs.length, 1);
  assert.equal(result.runs[0].lengthM, 30);
  assert.equal(result.totals.totalBarePipeLengthM, 30);
  assert.deepEqual(result.issues, [{ kind: "duplicate-run-id", runId: "PR-1" }]);
});

test("with no spacing supplied the spacing, the support count and the verdict stay unknown", () => {
  const result = calculateSupportSpacingDraft({ runs: [run("PR-1", "Copper", 22, 30)] });
  assert.equal(result.runs[0].maxSupportSpacingM, null);
  assert.equal(result.runs[0].selectedSupportSpacingM, null);
  assert.equal(result.runs[0].supportSpacingUsedM, null);
  assert.equal(result.runs[0].supportCount, null);
  assert.equal(result.runs[0].withinMaxSpacing, null);
  assert.equal(result.totals.totalSupportCount, null);
  assert.deepEqual(result.issues, []);
});

test("zero, negative, over-cap and non-finite operands are rejected", () => {
  assert.throws(() => calculateSupportSpacingDraft({ runs: [run("PR-1", "Copper", 22, 0)] }));
  assert.throws(() => calculateSupportSpacingDraft({ runs: [run("PR-1", "Copper", 22, -5)] }));
  assert.throws(() => calculateSupportSpacingDraft({ runs: [run("PR-1", "Copper", 0, 5)] }));
  assert.throws(() => calculateSupportSpacingDraft({ runs: [run("PR-1", "Copper", 22, 5, { maxSupportSpacingM: operand(0) })] }));
  assert.throws(() => calculateSupportSpacingDraft({ runs: [run("PR-1", "Copper", 22, 5, { maxSupportSpacingM: operand(-1) })] }));
  assert.throws(() => calculateSupportSpacingDraft({ runs: [run("PR-1", "Copper", 22, 5, { selectedSupportSpacingM: operand(0) })] }));
  assert.throws(() => calculateSupportSpacingDraft({ runs: [run("PR-1", "Copper", 22, 5, { insulationLengthM: operand(-2) })] }));
  assert.throws(() => calculateSupportSpacingDraft({ runs: [run("PR-1", "Copper", 22, Number.MAX_SAFE_INTEGER + 10)] }));
  assert.throws(() => calculateSupportSpacingDraft({ runs: [run("PR-1", "Copper", 22, Number.POSITIVE_INFINITY)] }));
  assert.throws(() => calculateSupportSpacingDraft({ runs: [run("PR-1", "Copper", 22, 5, { supportCount: operand(Number.NaN) })] }));
});

test("an operand without a source reference is rejected, as are extra keys and empty schedules", () => {
  assert.throws(() => calculateSupportSpacingDraft({ runs: [{ runId: "PR-1", material: "Copper", nominalDiameterMm: { value: 22 }, lengthM: operand(5), barePipeLengthM: operand(5) }] }));
  assert.throws(() => calculateSupportSpacingDraft({ runs: [{ ...run("PR-1", "Copper", 22, 5), barePipeLengthM: { value: 5, sourceReference: "   " } }] }));
  assert.throws(() => calculateSupportSpacingDraft({ runs: [{ ...run("PR-1", "Copper", 22, 5), maxSupportSpacingM: { value: 3 } }] }));
  assert.throws(() => calculateSupportSpacingDraft({ runs: [run("PR-1", "Copper", 22, 5, { colour: "blue" })] }));
  assert.throws(() => calculateSupportSpacingDraft({ runs: [run("PR-1", "Copper", 22, 5)], extra: true }));
  assert.throws(() => calculateSupportSpacingDraft({ runs: [] }));
  assert.throws(() => calculateSupportSpacingDraft({ runs: [{ runId: "PR-1", material: "Copper", nominalDiameterMm: operand(22), lengthM: operand(5) }] }));
});

test("the input is not mutated", () => {
  const input = { runs: [run("PR-1", "Copper", 22, 25, { maxSupportSpacingM: operand(3.5), selectedSupportSpacingM: operand(3) })] };
  const snapshot = JSON.stringify(input);
  calculateSupportSpacingDraft(input);
  assert.equal(JSON.stringify(input), snapshot);
});
