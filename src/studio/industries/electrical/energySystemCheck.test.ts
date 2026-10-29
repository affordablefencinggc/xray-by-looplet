import assert from "node:assert/strict";
import test from "node:test";
import { checkEnergySystemDraft } from "./energySystemCheck.ts";

const op = (value: number) => ({ value, sourceReference: "Synthetic data sheet, revision A" });
const inverter = (inverterId = "INV1", maxDcV = 600, maxDcKw = 6.6, acKw = 5) => ({ inverterId, maxDcInputV: op(maxDcV), maxDcInputKw: op(maxDcKw), acRatedKw: op(acKw) });
const string = (stringId: string, modules = 12, watts = 400, voc = 45, inverterId = "INV1") => ({ stringId, inverterId, modulesInSeries: modules, modulePowerW: op(watts), moduleVocAtColdestV: op(voc) });
const input = (over: Record<string, unknown> = {}) => ({ inverters: [inverter()], strings: [string("S1")], batteries: [], chargers: [], ...over });

test("a string and array inside the supplied limits raise nothing; DC/AC ratio is reported, not judged", () => {
  const result = checkEnergySystemDraft(input());
  assert.deepEqual(result.issues, []);
  assert.equal(result.inverters[0].arrayKw, 4.8);
  assert.equal(result.inverters[0].dcToAcRatio, 0.96);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.ok(result.exclusions.includes("energy yield"));
});

test("a cold string voltage above the inverter limit is reported; exactly the limit is within it", () => {
  assert.deepEqual(checkEnergySystemDraft(input({ strings: [string("S1", 14, 400, 45)] })).issues, [{ kind: "string-voltage-above-inverter-limit", stringId: "S1", stringVocV: 630, maxDcInputV: 600 }]);
  assert.deepEqual(checkEnergySystemDraft(input({ strings: [string("S1", 12, 300, 50)] })).issues, []);
});

test("array power above the inverter DC limit is reported without rounding supplied fractions; equal is within it", () => {
  const over = checkEnergySystemDraft(input({ strings: [string("S1", 10, 400, 40), string("S2", 10, 400, 40)] }));
  assert.deepEqual(over.issues, [{ kind: "array-power-above-inverter-dc-limit", inverterId: "INV1", arrayKw: 8, maxDcInputKw: 6.6 }]);
  const equal = checkEnergySystemDraft(input({ inverters: [inverter("INV1", 600, 8, 5)], strings: [string("S1", 10, 400, 40), string("S2", 10, 400, 40)] }));
  assert.deepEqual(equal.issues, []);
});

test("an inverter with no strings has an unknown array power, never zero; a string on an unknown inverter is reported", () => {
  const none = checkEnergySystemDraft(input({ strings: [] }));
  assert.deepEqual(none.issues, [{ kind: "inverter-has-no-strings", inverterId: "INV1" }]);
  assert.equal(none.inverters[0].arrayKw, null);
  assert.equal(none.inverters[0].dcToAcRatio, null);
  assert.deepEqual(checkEnergySystemDraft(input({ strings: [string("S1", 12, 400, 45, "INV9")] })).issues.map((issue) => issue.kind), ["string-for-unknown-inverter", "inverter-has-no-strings"]);
});

test("battery usable energy is nominal times the supplied usable fraction", () => {
  const result = checkEnergySystemDraft(input({ batteries: [{ batteryId: "B1", nominalCapacityKwh: op(13.5), usableFraction: op(0.9) }] }));
  assert.equal(result.batteries[0].usableKwh, 13.5 * 0.9);
  assert.throws(() => checkEnergySystemDraft(input({ batteries: [{ batteryId: "B1", nominalCapacityKwh: op(10), usableFraction: op(1.2) }] })));
});

test("a sourced zero usable fraction and zero simultaneity produce zero, not a validation error", () => {
  const result = checkEnergySystemDraft(input({
    batteries: [{ batteryId: "B1", nominalCapacityKwh: op(10), usableFraction: op(0) }],
    chargers: [{ chargerId: "EV1", ratedKw: op(7.4) }],
    chargerSupplyKw: op(10),
    chargerSimultaneity: op(0),
  }));
  assert.equal(result.batteries[0].usableKwh, 0);
  assert.equal(result.chargerLoadKw, 0);
  assert.deepEqual(result.issues, []);
});

test("positive energy inputs that underflow to zero are refused", () => {
  assert.throws(
    () => checkEnergySystemDraft(input({
      inverters: [],
      strings: [],
      batteries: [{ batteryId: "B1", nominalCapacityKwh: op(1e-200), usableFraction: op(1e-200) }],
    })),
    /Energy system: Battery B1 usable energy exceeds the supported calculation range\./,
  );
  assert.throws(
    () => checkEnergySystemDraft(input({
      inverters: [],
      strings: [],
      chargers: [{ chargerId: "EV1", ratedKw: op(1e-200) }],
      chargerSimultaneity: op(1e-200),
    })),
    /Energy system: charger load exceeds the supported calculation range\./,
  );
});

test("charger load is rating times the supplied simultaneity; no simultaneity leaves it unknown, never full rating or zero", () => {
  const chargers = [{ chargerId: "EV1", ratedKw: op(7.4) }, { chargerId: "EV2", ratedKw: op(7.4) }];
  const unknown = checkEnergySystemDraft(input({ chargers, chargerSupplyKw: op(10) }));
  assert.equal(unknown.chargerRatedKw, 14.8);
  assert.equal(unknown.chargerLoadKw, null);
  assert.deepEqual(unknown.issues, []);
  const within = checkEnergySystemDraft(input({ chargers, chargerSupplyKw: op(10), chargerSimultaneity: op(0.5) }));
  assert.equal(within.chargerLoadKw, 7.4);
  assert.deepEqual(within.issues, []);
});

test("charger load above the supply is reported; equal to the supply is within it", () => {
  const chargers = [{ chargerId: "EV1", ratedKw: op(10) }, { chargerId: "EV2", ratedKw: op(10) }];
  assert.deepEqual(checkEnergySystemDraft(input({ chargers, chargerSupplyKw: op(14), chargerSimultaneity: op(0.8) })).issues, [{ kind: "charger-load-above-supply", chargerLoadKw: 16, chargerSupplyKw: 14 }]);
  assert.deepEqual(checkEnergySystemDraft(input({ chargers, chargerSupplyKw: op(16), chargerSimultaneity: op(0.8) })).issues, []);
});

test("fractional positive differences above supplied limits are not rounded away", () => {
  const voltage = checkEnergySystemDraft(input({
    strings: [string("S1", 12, 500, 50.0001)],
  }));
  assert.deepEqual(voltage.issues.map((issue) => issue.kind), ["string-voltage-above-inverter-limit"]);
  assert.ok(voltage.issues[0].kind === "string-voltage-above-inverter-limit" && voltage.issues[0].stringVocV > 600);

  const power = checkEnergySystemDraft(input({
    inverters: [inverter("INV1", 600, 6, 5)],
    strings: [string("S1", 15, 400.0001, 40)],
  }));
  assert.deepEqual(power.issues.map((issue) => issue.kind), ["array-power-above-inverter-dc-limit"]);
  assert.ok(power.issues[0].kind === "array-power-above-inverter-dc-limit" && power.issues[0].arrayKw > 6);

  const charger = checkEnergySystemDraft(input({
    chargers: [{ chargerId: "EV1", ratedKw: op(7.4001) }],
    chargerSupplyKw: op(7.4),
    chargerSimultaneity: op(1),
  }));
  assert.deepEqual(charger.issues.map((issue) => issue.kind), ["charger-load-above-supply"]);
  assert.equal(charger.chargerRatedKw, 7.4001);
  assert.equal(charger.chargerLoadKw, 7.4001);
});

test("derived energy figures outside the supported calculation range fail closed", () => {
  assert.throws(
    () => checkEnergySystemDraft(input({ strings: [string("S1", 1000, 1, Number.MAX_SAFE_INTEGER)] })),
    /Energy system: String S1 cold string voltage exceeds the supported calculation range\./,
  );
  assert.throws(
    () => checkEnergySystemDraft(input({ inverters: [inverter("INV1", 600, Number.MAX_SAFE_INTEGER, 5)] })),
    /Energy system: Inverter INV1 maximum DC power exceeds the supported calculation range\./,
  );
  assert.throws(
    () => checkEnergySystemDraft(input({ inverters: [inverter("INV1", 600, 6.6, Number.MIN_VALUE)] })),
    /Energy system: Inverter INV1 DC\/AC ratio exceeds the supported calculation range\./,
  );
  assert.throws(
    () => checkEnergySystemDraft(input({
      strings: [],
      chargers: [{ chargerId: "EV1", ratedKw: op(Number.MAX_SAFE_INTEGER) }, { chargerId: "EV2", ratedKw: op(Number.MAX_SAFE_INTEGER) }],
    })),
    /Energy system: total charger rating exceeds the supported calculation range\./,
  );
});

test("no chargers means no charger figures, not zero", () => {
  const result = checkEnergySystemDraft(input({ chargerSupplyKw: op(10), chargerSimultaneity: op(0.5) }));
  assert.equal(result.chargerRatedKw, null);
  assert.equal(result.chargerLoadKw, null);
});

test("duplicate inverter, string, battery and charger ids are reported and counted once", () => {
  const result = checkEnergySystemDraft(input({
    inverters: [inverter(), inverter()],
    strings: [string("S1"), string("S1", 1, 1, 1)],
    batteries: [{ batteryId: "B1", nominalCapacityKwh: op(5), usableFraction: op(0.8) }, { batteryId: "B1", nominalCapacityKwh: op(50), usableFraction: op(0.8) }],
    chargers: [{ chargerId: "EV1", ratedKw: op(7) }, { chargerId: "EV1", ratedKw: op(70) }],
  }));
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["duplicate-inverter-id", "duplicate-string-id", "duplicate-battery-id", "duplicate-charger-id"]);
  assert.equal(result.chargerRatedKw, 7);
  assert.equal(result.batteries.length, 1);
});

test("zero or negative figures, a fractional series count, a missing source and extra keys are rejected, input unchanged", () => {
  assert.throws(() => checkEnergySystemDraft(input({ strings: [string("S1", 0)] })));
  assert.throws(() => checkEnergySystemDraft(input({ strings: [string("S1", 1.5)] })));
  assert.throws(() => checkEnergySystemDraft(input({ strings: [string("S1", 12, -1)] })));
  assert.throws(() => checkEnergySystemDraft(input({ inverters: [{ ...inverter(), maxDcInputV: { value: 600 } }] })));
  assert.throws(() => checkEnergySystemDraft({ ...input(), extra: 1 }));
  const given = input({ chargers: [{ chargerId: "EV1", ratedKw: op(7.4) }], chargerSimultaneity: op(0.5), chargerSupplyKw: op(10) });
  const snapshot = JSON.stringify(given);
  checkEnergySystemDraft(given);
  assert.equal(JSON.stringify(given), snapshot);
});
