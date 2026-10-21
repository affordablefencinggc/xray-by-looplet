import assert from "node:assert/strict";
import test from "node:test";
import { calculateContainmentDraft } from "./containmentRoute.ts";
import { calculateVoltageDropDraft } from "./voltageDrop.ts";

const operand = (value: number) => ({ value, sourceReference: "Synthetic containment plan, revision A" });
const segment = (segmentId: string, lengthM: number) => ({ segmentId, lengthM: operand(lengthM) });
const route = (routeId: string, circuitIds: string[], segments: Array<ReturnType<typeof segment>>, allowanceM?: number) => ({
  routeId, circuitIds, segments, ...(allowanceM === undefined ? {} : { allowanceM: operand(allowanceM) }),
});

test("a route totals its segments plus the supplied allowance", () => {
  const result = calculateContainmentDraft({ routes: [route("R1", ["C1"], [segment("S1", 12.5), segment("S2", 7.5)], 3)] });
  assert.equal(result.routes[0].segmentsM, 20);
  assert.equal(result.routes[0].allowanceM, 3);
  assert.equal(result.routes[0].lengthM, 23);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
});

test("no allowance means none is added", () => {
  const result = calculateContainmentDraft({ routes: [route("R1", ["C1"], [segment("S1", 10)])] });
  assert.equal(result.routes[0].allowanceM, 0);
  assert.equal(result.circuits[0].routeLengthM, 10);
});

test("order length rounds up to a whole metre, never down", () => {
  const result = calculateContainmentDraft({ routes: [route("R1", ["C1", "C2"], [segment("S1", 10.01)]), route("R2", ["C3"], [segment("S1", 10)])] });
  assert.equal(result.circuits.find((c) => c.circuitId === "C1")!.orderLengthM, 11);
  assert.equal(result.circuits.find((c) => c.circuitId === "C3")!.orderLengthM, 10);
});

test("a circuit on two routes sums them in series, one route listing two circuits gives each the full length", () => {
  const result = calculateContainmentDraft({ routes: [route("R1", ["C1", "C2"], [segment("S1", 10)]), route("R2", ["C1"], [segment("S1", 5)], 1)] });
  const c1 = result.circuits.find((c) => c.circuitId === "C1")!;
  assert.equal(c1.routeLengthM, 16);
  assert.deepEqual(c1.routeIds, ["R1", "R2"]);
  assert.equal(result.circuits.find((c) => c.circuitId === "C2")!.routeLengthM, 10);
});

test("the route length feeds the voltage-drop check unchanged", () => {
  const { circuits } = calculateContainmentDraft({ routes: [route("R1", ["C1"], [segment("S1", 50)])] });
  const drop = calculateVoltageDropDraft({ runs: [{
    circuitId: "C1",
    nominalVoltageV: operand(230),
    loadCurrentA: operand(20),
    routeLengthM: operand(circuits[0].routeLengthM),
    cableMvPerAmpM: operand(4),
    maxDropPercent: operand(5),
  }] });
  assert.equal(drop.runs[0].dropV, 4);
});

test("duplicate ids, empty routes, non-positive lengths and extra keys are rejected, input unchanged", () => {
  assert.throws(() => calculateContainmentDraft({ routes: [route("R1", ["C1"], [segment("S1", 1)]), route("R1", ["C2"], [segment("S1", 1)])] }));
  assert.throws(() => calculateContainmentDraft({ routes: [route("R1", ["C1"], [segment("S1", 1), segment("S1", 2)])] }));
  assert.throws(() => calculateContainmentDraft({ routes: [route("R1", ["C1", "C1"], [segment("S1", 1)])] }));
  assert.throws(() => calculateContainmentDraft({ routes: [route("R1", [], [segment("S1", 1)])] }));
  assert.throws(() => calculateContainmentDraft({ routes: [route("R1", ["C1"], [])] }));
  assert.throws(() => calculateContainmentDraft({ routes: [route("R1", ["C1"], [segment("S1", 0)])] }));
  assert.throws(() => calculateContainmentDraft({ routes: [route("R1", ["C1"], [segment("S1", 1)])], extra: true }));
  const input = { routes: [route("R1", ["C1"], [segment("S1", 3)], 1)] };
  const snapshot = JSON.stringify(input);
  calculateContainmentDraft(input);
  assert.equal(JSON.stringify(input), snapshot);
});
