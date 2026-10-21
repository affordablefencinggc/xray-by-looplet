import assert from "node:assert/strict";
import test from "node:test";
import { calculatePipeScheduleDraft } from "./pipeSchedule.ts";

const operand = (value: number) => ({ value, sourceReference: "Synthetic pipe schedule, revision A" });
const run = (runId: string, material: string, diameterMm: number, lengthM: number, extra: Record<string, unknown> = {}) => ({
  runId, material, nominalDiameterMm: operand(diameterMm), lengthM: operand(lengthM), ...extra,
});

test("a schedule totals length by material and nominal diameter", () => {
  const result = calculatePipeScheduleDraft({ runs: [
    run("R1", "Copper", 22, 12.5),
    run("R2", "Copper", 22, 7.25),
    run("R3", "Copper", 15, 4),
  ] });
  const cu22 = result.groups.find((group) => group.material === "Copper" && group.nominalDiameterMm === 22)!;
  assert.equal(cu22.totalLengthM, 19.75);
  assert.deepEqual(cu22.runIds, ["R1", "R2"]);
  const cu15 = result.groups.find((group) => group.nominalDiameterMm === 15)!;
  assert.equal(cu15.totalLengthM, 4);
  assert.equal(result.totals.totalLengthM, 23.75);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.equal(result.estimateLabel.length > 0, true);
});

test("fitting counts are taken as entered and summed per group", () => {
  const result = calculatePipeScheduleDraft({ runs: [
    run("R1", "Copper", 22, 5, { fittings: operand(3) }),
    run("R2", "Copper", 22, 5, { fittings: operand(2) }),
  ] });
  assert.equal(result.groups[0].fittings, 5);
  assert.equal(result.totals.fittings, 5);
});

test("order length rounds up to a whole metre, never down", () => {
  const result = calculatePipeScheduleDraft({ runs: [
    run("R1", "Copper", 22, 10.01),
    run("R2", "Copper", 15, 10),
  ] });
  assert.equal(result.groups.find((group) => group.nominalDiameterMm === 22)!.orderLengthM, 11);
  assert.equal(result.groups.find((group) => group.nominalDiameterMm === 15)!.orderLengthM, 10);
});

test("a missing insulation length stays null and is never counted as zero", () => {
  const result = calculatePipeScheduleDraft({ runs: [
    run("R1", "Copper", 22, 5, { insulationLengthM: operand(5) }),
    run("R2", "Copper", 22, 5),
  ] });
  assert.equal(result.runs[0].insulationLengthM, 5);
  assert.equal(result.runs[1].insulationLengthM, null);
  assert.equal(result.groups[0].insulationLengthM, null);
  assert.equal(result.totals.insulationLengthM, null);
  assert.notEqual(result.groups[0].insulationLengthM, 0);
});

test("a group with no insulation supplied anywhere reports null, not zero", () => {
  const result = calculatePipeScheduleDraft({ runs: [run("R1", "Copper", 22, 5)] });
  assert.equal(result.groups[0].insulationLengthM, null);
  assert.equal(result.totals.insulationLengthM, null);
  assert.equal(result.totals.fittings, null);
});

test("a duplicated run id is reported and counted once", () => {
  const result = calculatePipeScheduleDraft({ runs: [run("R1", "Copper", 22, 5), run("R1", "Copper", 22, 7)] });
  assert.equal(result.totals.totalLengthM, 5);
  assert.deepEqual(result.issues, [{ kind: "duplicate-run-id", runId: "R1" }]);
});

test("zero, negative, non-finite and over-cap operands are rejected", () => {
  assert.throws(() => calculatePipeScheduleDraft({ runs: [run("R1", "Copper", 22, 0)] }));
  assert.throws(() => calculatePipeScheduleDraft({ runs: [run("R1", "Copper", 22, -5)] }));
  assert.throws(() => calculatePipeScheduleDraft({ runs: [run("R1", "Copper", 0, 5)] }));
  assert.throws(() => calculatePipeScheduleDraft({ runs: [run("R1", "Copper", 22, Number.MAX_SAFE_INTEGER + 10)] }));
  assert.throws(() => calculatePipeScheduleDraft({ runs: [run("R1", "Copper", 22, Number.POSITIVE_INFINITY)] }));
});

test("an operand without a source reference is rejected, as are extra keys and empty schedules", () => {
  assert.throws(() => calculatePipeScheduleDraft({ runs: [{ runId: "R1", material: "Copper", nominalDiameterMm: { value: 22 }, lengthM: operand(5) }] }));
  assert.throws(() => calculatePipeScheduleDraft({ runs: [run("R1", "Copper", 22, 5)], extra: true }));
  assert.throws(() => calculatePipeScheduleDraft({ runs: [run("R1", "Copper", 22, 5, { colour: "blue" })] }));
  assert.throws(() => calculatePipeScheduleDraft({ runs: [] }));
});

test("the input is not mutated", () => {
  const input = { runs: [run("R1", "Copper", 22, 10.01, { fittings: operand(2) })] };
  const snapshot = JSON.stringify(input);
  calculatePipeScheduleDraft(input);
  assert.equal(JSON.stringify(input), snapshot);
});
