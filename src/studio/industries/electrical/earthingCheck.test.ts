import assert from "node:assert/strict";
import test from "node:test";
import { checkEarthingDraft } from "./earthingCheck.ts";

const op = (value: number) => ({ value, sourceReference: "Synthetic design basis, revision A" });
const circuit = (circuitId: string, mm2: number | undefined, required = 2.5) => ({ circuitId, requiredMinimumMm2: op(required), ...(mm2 === undefined ? {} : { protectiveConductorMm2: op(mm2) }) });
const electrode = (electrodeId: string, resistance: number, limit = 10) => ({ electrodeId, resistanceOhm: op(resistance), limitOhm: op(limit) });
const input = (over: Record<string, unknown> = {}) => ({ circuits: [circuit("C1", 2.5)], electrodes: [electrode("E1", 8)], requiredBonds: ["water", "gas"], recordedBonds: ["water", "gas"], ...over });

test("figures inside the supplied limits and matching bond lists raise nothing and stay draft", () => {
  const result = checkEarthingDraft(input());
  assert.deepEqual(result.issues, []);
  assert.equal(result.consistent, true);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.ok(result.exclusions.includes("fault current and touch voltage"));
});

test("a protective conductor below the minimum is reported; equal is adequate", () => {
  assert.deepEqual(checkEarthingDraft(input({ circuits: [circuit("C1", 1.5)] })).issues, [{ kind: "protective-conductor-below-minimum", circuitId: "C1", mm2: 1.5, requiredMinimumMm2: 2.5 }]);
  assert.deepEqual(checkEarthingDraft(input({ circuits: [circuit("C1", 2.5)] })).issues, []);
});

test("no protective conductor recorded is reported, never taken as adequate or as zero", () => {
  assert.deepEqual(checkEarthingDraft(input({ circuits: [circuit("C1", undefined)] })).issues, [{ kind: "no-protective-conductor-recorded", circuitId: "C1" }]);
});

test("electrode resistance above the limit is reported; equal is within it", () => {
  assert.deepEqual(checkEarthingDraft(input({ electrodes: [electrode("E1", 12)] })).issues, [{ kind: "electrode-resistance-above-limit", electrodeId: "E1", resistanceOhm: 12, limitOhm: 10 }]);
  assert.deepEqual(checkEarthingDraft(input({ electrodes: [electrode("E1", 10)] })).issues, []);
});

test("a required bond not recorded, and a recorded bond nobody required, are reported; names match as exact text", () => {
  const result = checkEarthingDraft(input({ requiredBonds: ["water", "gas", "steel frame"], recordedBonds: ["water", "Gas"] }));
  assert.deepEqual(result.issues, [
    { kind: "required-bond-not-recorded", item: "gas" },
    { kind: "required-bond-not-recorded", item: "steel frame" },
    { kind: "recorded-bond-not-required", item: "Gas" },
  ]);
});

test("duplicate circuit, electrode and bond entries are reported and counted once", () => {
  const result = checkEarthingDraft(input({
    circuits: [circuit("C1", 2.5), circuit("C1", 1)],
    electrodes: [electrode("E1", 8), electrode("E1", 99)],
    requiredBonds: ["water", "water"],
    recordedBonds: ["water", "water"],
  }));
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["duplicate-circuit-id", "duplicate-electrode-id", "duplicate-required-bond", "duplicate-recorded-bond"]);
});

test("empty lists are valid, so a design with nothing yet entered is not reported as wrong", () => {
  const result = checkEarthingDraft({ circuits: [], electrodes: [], requiredBonds: [], recordedBonds: [] });
  assert.deepEqual(result.issues, []);
});

test("zero or negative figures, a missing source, an empty bond name and extra keys are rejected, input unchanged", () => {
  assert.throws(() => checkEarthingDraft(input({ circuits: [circuit("C1", 0)] })));
  assert.throws(() => checkEarthingDraft(input({ electrodes: [electrode("E1", -1)] })));
  assert.throws(() => checkEarthingDraft(input({ electrodes: [{ electrodeId: "E1", resistanceOhm: { value: 5 }, limitOhm: op(10) }] })));
  assert.throws(() => checkEarthingDraft(input({ requiredBonds: [" "] })));
  assert.throws(() => checkEarthingDraft({ ...input(), extra: 1 }));
  const given = input();
  const snapshot = JSON.stringify(given);
  checkEarthingDraft(given);
  assert.equal(JSON.stringify(given), snapshot);
});
