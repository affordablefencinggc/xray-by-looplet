import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateElectricalForm,
  createEmptyElectricalBattery,
  createEmptyElectricalCharger,
  createEmptyElectricalForm,
  createEmptyElectricalInverter,
  createEmptyElectricalString,
  electricalFormSchema,
  type ElectricalForm,
} from "./electricalForm.ts";

const op = (value: string, sourceReference = "Synthetic data sheet") => ({ value, sourceReference });
const form = (over: Partial<ElectricalForm> = {}): ElectricalForm => ({ ...createEmptyElectricalForm(), voltageRuns: [], ...over });

const inverter = (over = {}) => ({ ...createEmptyElectricalInverter(), inverterId: "INV1", maxDcInputV: op("600"), maxDcInputKw: op("6.6"), acRatedKw: op("5"), ...over });
const string = (over = {}) => ({
  ...createEmptyElectricalString(), stringId: "S1", inverterId: "INV1", modulesInSeries: "12", modulePowerW: op("400"), moduleVocAtColdestV: op("45"), ...over,
});
const battery = (over = {}) => ({ ...createEmptyElectricalBattery(), batteryId: "B1", nominalCapacityKwh: op("13.5"), usableFraction: op("0.9"), ...over });
const charger = (over = {}) => ({ ...createEmptyElectricalCharger(), chargerId: "EV1", ratedKw: op("7.4"), ...over });

test("a string and array inside the limits give the array power and DC to AC ratio, shown not judged", () => {
  const result = calculateElectricalForm(form({ energyInverters: [inverter()], energyStrings: [string()] }));
  assert.equal(result.energySystem!.inverters[0].arrayKw, 4.8);
  assert.equal(result.energySystem!.inverters[0].dcToAcRatio, 0.96);
  assert.deepEqual(result.energySystem!.issues, []);
  assert.equal(result.energySystem!.status, "draft-unverified");
});

test("a cold string voltage over the inverter limit and an array over its DC power are reported", () => {
  const volts = calculateElectricalForm(form({ energyInverters: [inverter()], energyStrings: [string({ modulesInSeries: "14" })] }));
  assert.deepEqual(volts.energySystem!.issues.map((issue) => issue.kind), ["string-voltage-above-inverter-limit"]);
  const power = calculateElectricalForm(form({
    energyInverters: [inverter()],
    energyStrings: [string({ modulesInSeries: "10", moduleVocAtColdestV: op("40") }), string({ stringId: "S2", modulesInSeries: "10", moduleVocAtColdestV: op("40") })],
  }));
  assert.deepEqual(power.energySystem!.issues.map((issue) => issue.kind), ["array-power-above-inverter-dc-limit"]);
});

test("an inverter with no strings has an unknown array power, never zero", () => {
  const result = calculateElectricalForm(form({ energyInverters: [inverter()] }));
  assert.equal(result.energySystem!.inverters[0].arrayKw, null);
  assert.deepEqual(result.energySystem!.issues.map((issue) => issue.kind), ["inverter-has-no-strings"]);
});

test("battery usable energy is the nominal capacity times the usable fraction, and a fraction over 1 is refused", () => {
  const result = calculateElectricalForm(form({ energyBatteries: [battery()] }));
  assert.equal(result.energySystem!.batteries[0].usableKwh, 13.5 * 0.9);
  assert.throws(() => calculateElectricalForm(form({ energyBatteries: [battery({ usableFraction: op("1.2") })] })), /Battery 1 usable fraction: enter a value between 0 and 1/);
});

test("charger load needs a simultaneity: without one it is unknown, never the full rating; with one it is compared with the supply", () => {
  const two = [charger(), charger({ chargerId: "EV2" })];
  const noSimultaneity = calculateElectricalForm(form({ energyChargers: two, chargerSupplyKw: op("10") }));
  assert.equal(noSimultaneity.energySystem!.chargerRatedKw, 14.8);
  assert.equal(noSimultaneity.energySystem!.chargerLoadKw, null);
  assert.deepEqual(noSimultaneity.energySystem!.issues, []);
  const over = calculateElectricalForm(form({ energyChargers: two, chargerSupplyKw: op("6"), chargerSimultaneity: op("0.5") }));
  assert.deepEqual(over.energySystem!.issues.map((issue) => issue.kind), ["charger-load-above-supply"]);
  const within = calculateElectricalForm(form({ energyChargers: two, chargerSupplyKw: op("7.4"), chargerSimultaneity: op("0.5") }));
  assert.deepEqual(within.energySystem!.issues, []);
});

test("half-filled rows are refused in plain words and strings need an inverter", () => {
  assert.throws(() => calculateElectricalForm(form({ energyInverters: [inverter({ maxDcInputV: op("") })] })), /Inverter 1 maximum DC voltage: enter the value/);
  assert.throws(() => calculateElectricalForm(form({ energyInverters: [inverter()], energyStrings: [string({ modulesInSeries: "" })] })), /String 1 modules in series: enter a whole number of 1 or more/);
  assert.throws(() => calculateElectricalForm(form({ energyInverters: [inverter()], energyStrings: [string({ modulesInSeries: "12.5" })] })), /String 1 modules in series: enter a whole number, no decimals or signs/);
  assert.throws(() => calculateElectricalForm(form({ energyInverters: [inverter()], energyStrings: [string({ moduleVocAtColdestV: op("45", "") })] })), /String 1 module voltage at the coldest temperature: enter the source reference/);
  assert.throws(() => calculateElectricalForm(form({ energyStrings: [string()] })), /Energy system: enter at least one inverter before listing strings/);
  assert.throws(() => calculateElectricalForm(form({ energyChargers: [charger({ ratedKw: op("0") })] })), /Charger 1 rating: enter a value greater than zero/);
  assert.throws(() => calculateElectricalForm(form({ energyChargers: [charger()], chargerSimultaneity: op("0.5", "") })), /Charger simultaneity: enter the source reference/);
});

test("blank rows and blank optional fields are skipped, and a draft saved before the energy arrays existed still opens", () => {
  const blank = calculateElectricalForm(form({
    energyInverters: [createEmptyElectricalInverter()], energyStrings: [createEmptyElectricalString()],
    energyBatteries: [createEmptyElectricalBattery()], energyChargers: [createEmptyElectricalCharger()],
  }));
  assert.equal(blank.energySystem, null);
  const { energyInverters, energyStrings, energyBatteries, energyChargers, chargerSupplyKw, chargerSimultaneity, ...old } = createEmptyElectricalForm();
  void energyInverters; void energyStrings; void energyBatteries; void energyChargers; void chargerSupplyKw; void chargerSimultaneity;
  const parsed = electricalFormSchema.parse(old);
  assert.deepEqual([parsed.energyInverters, parsed.energyStrings, parsed.energyBatteries, parsed.energyChargers], [[], [], [], []]);
  assert.deepEqual(parsed.chargerSupplyKw, { value: "", sourceReference: "" });
  assert.equal(calculateElectricalForm(old).energySystem, null);
});
