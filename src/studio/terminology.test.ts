import test from "node:test";
import assert from "node:assert/strict";
import {
  TERMINOLOGY_KEYS,
  TERMINOLOGY_PROFILES,
  TERMINOLOGY_STORAGE_KEY,
  getTerminologyProfile,
  loadTerminologyProfile,
  saveTerminologyProfile,
  term,
} from "./terminology.ts";

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, String(v)); },
    snapshot: () => Object.fromEntries(map.entries()),
  };
}

test("U-12: every terminology profile defines all canonical keys with non-empty labels", () => {
  assert.equal(TERMINOLOGY_PROFILES.length, 4);
  for (const profile of TERMINOLOGY_PROFILES) {
    for (const key of TERMINOLOGY_KEYS) {
      assert.equal(typeof profile.terms[key], "string");
      assert.ok(profile.terms[key].trim().length > 0, `${profile.id}.${key} is non-empty`);
    }
  }
});

test("U-12: standard profile preserves exact default workspace labels", () => {
  assert.equal(term("standard", "drawings"), "Drawings");
  assert.equal(term("standard", "takeoff"), "Takeoff");
  assert.equal(term("standard", "estimate"), "Estimate");
  assert.equal(term("standard", "priceBook"), "Price books");
  assert.equal(term("standard", "quote"), "Quote");
});

test("U-12: industry dialects map display labels without altering underlying project data", () => {
  const projectRecord = JSON.stringify({ id: "job-1", revision: 4, runs: [{ id: "r1", lengthMm: 4000 }] });
  const storage = memoryStorage({ "xray:fencing-job:v2": projectRecord });

  assert.equal(saveTerminologyProfile("quantity-surveying", storage), true);
  assert.equal(loadTerminologyProfile(storage), "quantity-surveying");
  assert.equal(term("quantity-surveying", "estimate"), "Cost plan & BOQ");
  assert.equal(term("quantity-surveying", "quote"), "Tender summary");

  assert.equal(saveTerminologyProfile("us-north-america", storage), true);
  assert.equal(loadTerminologyProfile(storage), "us-north-america");
  assert.equal(term("us-north-america", "drawings"), "Blueprints");
  assert.equal(term("us-north-america", "visualise"), "Visualize");

  // Underlying project record must stay byte-identical
  assert.equal(storage.getItem("xray:fencing-job:v2"), projectRecord);
  assert.deepEqual(Object.keys(storage.snapshot()).sort(), ["xray.terminology.v1", "xray:fencing-job:v2"]);
});

test("U-12: invalid or corrupt storage falls back cleanly to standard", () => {
  const storage = memoryStorage({ [TERMINOLOGY_STORAGE_KEY]: "not-a-real-dialect" });
  assert.equal(loadTerminologyProfile(storage), "standard");
  assert.equal(getTerminologyProfile("unknown").id, "standard");
  assert.equal(saveTerminologyProfile("invalid" as never, storage), false);
});
