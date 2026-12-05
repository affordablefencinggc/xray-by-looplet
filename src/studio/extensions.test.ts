import test from "node:test";
import assert from "node:assert/strict";
import {
  addCustomField,
  addCustomStage,
  createEmptyCustomWorkflow,
  evaluateBoundedRule,
  loadCustomWorkflow,
  runIsolatedExtension,
  saveCustomWorkflow,
  setCustomFieldValue,
} from "./extensions.ts";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, String(v)); },
  };
}

test("X-01: throwing or mutating extension adapter cannot corrupt the project store", () => {
  const original = { id: "job-1", revision: 5, nested: { total: 180 } };
  const beforeJson = JSON.stringify(original);

  const mutatingAdapter = {
    id: "bad-plugin",
    version: "0.1.0",
    run: (snap: Record<string, unknown>) => {
      (snap as { revision: number }).revision = 999;
      return "mutated";
    },
  };
  const out1 = runIsolatedExtension(mutatingAdapter, original);
  assert.equal(out1.ok, false);
  if (!out1.ok) assert.equal(out1.storeIntact, true);
  assert.equal(JSON.stringify(original), beforeJson);

  const throwingAdapter = {
    id: "crash-plugin",
    version: "0.2.0",
    run: () => { throw new Error("Simulated adapter crash"); },
  };
  const out2 = runIsolatedExtension(throwingAdapter, original);
  assert.equal(out2.ok, false);
  if (!out2.ok) assert.match(out2.error, /Simulated adapter crash/);
  assert.equal(JSON.stringify(original), beforeJson);
});

test("X-03: custom stages and fields are added, filled and persisted without source edits", () => {
  const storage = memoryStorage();
  let wf = createEmptyCustomWorkflow();
  wf = addCustomStage(wf, "Council Sign-off");
  wf = addCustomField(wf, "Permit Number", "text");
  wf = setCustomFieldValue(wf, wf.fields[0].id, "GC-2026-881");
  assert.equal(saveCustomWorkflow(wf, storage), true);

  const reloaded = loadCustomWorkflow(storage);
  assert.equal(reloaded.stages.length, 1);
  assert.equal(reloaded.stages[0].label, "Council Sign-off");
  assert.equal(reloaded.fields.length, 1);
  assert.equal(reloaded.fields[0].label, "Permit Number");
  assert.equal(reloaded.values[reloaded.fields[0].id], "GC-2026-881");
});

test("X-04: bounded versioned rule returns rule version and refuses out-of-range input", () => {
  const rule = {
    ruleId: "rule-waste-10",
    ruleVersion: "v1.2.0",
    label: "10% Timber Waste Allowance",
    operation: "percent-markup" as const,
    factor: 10,
    unit: "m",
    maxInput: 10000,
  };
  const ok = evaluateBoundedRule(rule, 40);
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.ruleId, "rule-waste-10");
    assert.equal(ok.ruleVersion, "v1.2.0");
    assert.equal(ok.output, 44);
    assert.equal(ok.bounded, true);
  }
  const bad = evaluateBoundedRule(rule, 999999);
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.match(bad.error, /outside supported bound/);
});
