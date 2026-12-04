import assert from "node:assert/strict";
import test from "node:test";
import { createEmptyModalStudyForm, evaluateModalStudy, modalStudyFormSchema, type ModalStudyForm } from "./modalStudy.ts";

const floor = (massKg: string, stiffnessKnPerM: string) => ({
  massKg, stiffnessKnPerM, massSource: "Synthetic mass list, revision A", stiffnessSource: "Synthetic spring test, revision B",
});
function example(): ModalStudyForm {
  return {
    ...createEmptyModalStudyForm(), assetType: "shear-building", floors: [floor("1000", "4")],
    dampingPercent: "60", dampingSource: "Synthetic damping exercise",
    hazardAssumptions: "Synthetic horizontal motion in one direction", hazardSource: "Synthetic scenario, revision C",
  };
}
function success(input: ModalStudyForm) {
  const result = evaluateModalStudy(input);
  assert.ok(result.ok, result.ok ? "" : result.error);
  return result;
}
function refused(input: unknown, message: RegExp) {
  const result = evaluateModalStudy(input);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, message);
  assert.equal("modes" in result, false);
}
const close = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) <= 1e-10 * Math.max(1, Math.abs(expected)), `${actual} != ${expected}`);
const spectrum = () => ({
  spectrumCsv: "period_s,acceleration_m_s2\n0,2\n4,10", spectrumSource: "SYNTHETIC TEST TABLE - not a standard",
  spectrumEdition: "edition 7", spectrumDampingPercent: "60",
});

test("one floor reconciles kN/m, kg, angular frequency, period and damped frequency", () => {
  const result = success(example());
  const [mode] = result.modes;
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  close(mode.omegaRadPerS, 2);
  close(mode.frequencyHz, 1 / Math.PI);
  close(mode.periodS, Math.PI);
  close(mode.dampedFrequencyHz, 0.8 / Math.PI);
  assert.deepEqual(mode.shape, [1]);
  assert.equal(mode.spectralAcceleration, null);
  assert.equal(mode.spectrumCoverage, "not-supplied");
  assert.deepEqual(result.floors[0], { ...floor("1000", "4"), massKg: 1000, stiffnessKnPerM: 4 });
  assert.equal(result.hazardSource, example().hazardSource);
  assert.equal(result.dampingSource, example().dampingSource);
});

test("two-storey modes reproduce hand-derived eigenvalues, signed shapes and mass orthogonality", () => {
  const result = success({ ...example(), dampingPercent: "0", floors: [floor("1000", "3"), floor("1000", "2")] });
  const [first, second] = result.modes;
  close(first.omegaRadPerS ** 2, 1);
  close(second.omegaRadPerS ** 2, 6);
  close(first.shape[0], 0.5); close(first.shape[1], 1);
  close(second.shape[0], 1); close(second.shape[1], -0.5);
  close(first.shape[0] * second.shape[0] + first.shape[1] * second.shape[1], 0);
  close(first.frequencyHz, first.dampedFrequencyHz);
});

test("unequal floor masses satisfy both independent equilibrium equations", () => {
  for (const [lower, upper] of [[250, 1500], [1500, 100], [1000, 1000]]) {
    const result = success({ ...example(), floors: [floor(String(lower), "6"), floor(String(upper), "3")] });
    for (const mode of result.modes) {
      const [x, y] = mode.shape, lambda = mode.omegaRadPerS ** 2;
      close(9000 * x - 3000 * y, lambda * lower * x);
      close(3000 * (y - x), lambda * upper * y);
      close(Math.max(Math.abs(x), Math.abs(y)), 1);
      assert.ok(x > 0);
    }
  }
});

test("supplied spectrum preserves provenance, interpolates its own ordinates and refuses extrapolation", () => {
  const withSpectrum = { ...example(), ...spectrum() };
  const result = success(withSpectrum);
  close(result.modes[0].spectralAcceleration!, 2 + 2 * Math.PI);
  assert.equal(result.modes[0].spectrumCoverage, "in-range");
  assert.equal(result.spectrum?.edition, "edition 7");
  assert.equal(result.spectrum?.source, withSpectrum.spectrumSource);
  const beyond = success({ ...withSpectrum, spectrumCsv: "acceleration_m_s2,period_s\r\n2,4\r\n10,8" }).modes[0];
  assert.equal(beyond.spectralAcceleration, null);
  assert.equal(beyond.spectrumCoverage, "outside-table");
  const zero = success({ ...withSpectrum, spectrumCsv: "period_s,acceleration_m_s2\n0,0\n4,0" }).modes[0];
  assert.equal(zero.spectralAcceleration, 0);
  const atLower = success({ ...withSpectrum, spectrumCsv: `period_s,acceleration_m_s2\n${Math.PI},7\n5,11` }).modes[0];
  const atUpper = success({ ...withSpectrum, spectrumCsv: `period_s,acceleration_m_s2\n0,5\n${Math.PI},9` }).modes[0];
  assert.equal(atLower.spectralAcceleration, 7);
  assert.equal(atUpper.spectralAcceleration, 9);
});

test("spectra require two distinct ordered periods, matching damping, units, source and edition", () => {
  const valid = { ...example(), ...spectrum() };
  for (const [patch, reason] of [
    [{ spectrumCsv: "period_s,acceleration_m_s2\n0,1" }, /two|2 points/i],
    [{ spectrumCsv: "period_s,acceleration_m_s2\n1,0\n1,4" }, /increasing/i],
    [{ spectrumCsv: "period_s,acceleration_m_s2\n2,0\n1,4" }, /increasing/i],
    [{ spectrumCsv: "period_s,acceleration_m_s2\n1,2\n2,-1" }, /line 3/i],
    [{ spectrumCsv: "period_s,acceleration_g\n0,1\n2,3" }, /column/i],
    [{ spectrumCsv: "" }, /table|csv/i],
    [{ spectrumDampingPercent: "5" }, /damping/i],
    [{ spectrumSource: " " }, /source/i],
    [{ spectrumEdition: "" }, /edition/i],
  ] as const) refused({ ...valid, ...patch }, reason);
});

test("unfinished drafts round-trip and invalid values produce no modes", () => {
  const empty = createEmptyModalStudyForm();
  assert.deepEqual(modalStudyFormSchema.parse(JSON.parse(JSON.stringify(empty))), empty);
  refused(empty, /asset/i);
  refused({ ...example(), assetType: "bridge", floors: [] }, /asset|bridge/i);
  refused({ ...example(), hazardAssumptions: " " }, /hazard/i);
  refused({ ...example(), dampingSource: "" }, /damping/i);
  for (const percent of ["", "-1", "100", "NaN"]) refused({ ...example(), dampingPercent: percent }, /damping/i);
  for (const mass of ["", "0", "-1", "1e9", "Infinity", "9007199254740992"]) {
    refused({ ...example(), floors: [floor(mass, "3")] }, /mass/i);
  }
  refused({ ...example(), floors: [{ ...floor("1000", "3"), stiffnessSource: "" }] }, /source/i);
  refused({ ...example(), floors: [floor("1000", "3"), floor("1","1"), floor("1","1")] }, /floor/i);
  refused({ ...example(), hazardSource: "A".repeat(1001) }, /hazardSource/i);
});
