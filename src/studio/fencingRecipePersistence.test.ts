import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { changeRecipeBayLayout, createCandidateFencingRecipeSet } from "./fencingRecipes.ts";
import type { BomRecipeSet } from "./bomContract.ts";
import { fencingRecipeStorageKey, loadFencingRecipeSet, saveFencingRecipeSet } from "./fencingRecipePersistence.ts";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

describe("job-scoped fencing recipe persistence", () => {
  it("round-trips exact validated recipe decisions only for the owning job", async () => {
    const storage = memoryStorage();
    const recipeSet = await createCandidateFencingRecipeSet();
    assert.deepEqual(await saveFencingRecipeSet("job-1", recipeSet, storage), { ok: true });
    assert.deepEqual(await loadFencingRecipeSet("job-1", storage), { ok: true, recipeSet });
    assert.deepEqual(await loadFencingRecipeSet("job-2", storage), { ok: false, reason: "not-found" });
  });

  it("rejects corrupt, cross-job and digest-tampered bytes", async () => {
    const storage = memoryStorage();
    const recipeSet = await createCandidateFencingRecipeSet();
    storage.values.set(fencingRecipeStorageKey("job-1"), "{");
    assert.deepEqual(await loadFencingRecipeSet("job-1", storage), { ok: false, reason: "invalid" });
    storage.values.set(fencingRecipeStorageKey("job-1"), JSON.stringify({ schema: "xray.fencing-recipe-state/v1", jobId: "job-2", recipeSet }));
    assert.deepEqual(await loadFencingRecipeSet("job-1", storage), { ok: false, reason: "job-mismatch" });
    storage.values.set(fencingRecipeStorageKey("job-1"), JSON.stringify({ schema: "xray.fencing-recipe-state/v1", jobId: "job-1", recipeSet: { ...recipeSet, revision: recipeSet.revision + 1 } }));
    assert.deepEqual(await loadFencingRecipeSet("job-1", storage), { ok: false, reason: "digest-mismatch" });
  });

  it("fails closed when storage cannot retain exact bytes", async () => {
    const recipeSet = await createCandidateFencingRecipeSet();
    const storage = { getItem: () => null, setItem: () => undefined };
    assert.deepEqual(await saveFencingRecipeSet("job-1", recipeSet, storage), { ok: false, reason: "write-failed" });
  });
});

// B-12 / B-13: a window holding older recipe decisions must not put them over what another window saved, and a full browser is told apart from a newer copy.
describe("recipe decisions against a second writer and a full browser", () => {
  /** A real, digest-valid next revision: the bay layout of one recipe is changed (the second recipe when 'which' is 1, to tell two windows' decisions apart). */
  const decide = async (set: BomRecipeSet, _label: string, actor: string, which = 0) => {
    const layout = (set.recipes[which].bayLayout ?? "equal") === "equal" ? "full-bays-terminal-cut" : "equal"; // always a real change, so the revision moves
    return changeRecipeBayLayout(set, { recipeId: set.recipes[which].id, layout, expectedSetRevision: set.revision, expectedRecipeRevision: set.recipes[which].revision, actor, at: "2026-10-27T01:00:00.000Z" });
  };
  const full = (storage: ReturnType<typeof memoryStorage>) => ({ ...storage, setItem: () => { throw new DOMException("Failed to execute 'setItem' on 'Storage': exceeded the quota.", "QuotaExceededError"); } });
  it("refuses a save made from an older revision and keeps the newer bytes", async () => {
    const storage = memoryStorage();
    const base = await createCandidateFencingRecipeSet();
    assert.deepEqual(await saveFencingRecipeSet("job-1", base, storage), { ok: true });
    // Another window decides something: a newer, valid set is stored.
    const newer = await decide(base, "full-bays-terminal-cut", "Other window");
    const newerBytes = JSON.stringify({ schema: "xray.fencing-recipe-state/v1", jobId: "job-1", recipeSet: newer });
    storage.values.set(fencingRecipeStorageKey("job-1"), newerBytes);
    // This window still holds the base set and makes its own decision on top of it.
    const mine = await decide(base, "equal", "This window", 1);
    const refused = await saveFencingRecipeSet("job-1", mine, storage, { baseRevision: base.revision });
    assert.equal(refused.ok, false);
    if (!refused.ok) assert.equal(refused.reason, "stale");
    assert.equal(storage.values.get(fencingRecipeStorageKey("job-1")), newerBytes, "the other window's decisions survive byte for byte");
  });
  it("accepts a save made from the revision that is stored, and a first save with nothing stored", async () => {
    const storage = memoryStorage();
    const base = await createCandidateFencingRecipeSet();
    assert.deepEqual(await saveFencingRecipeSet("job-1", base, storage, { baseRevision: base.revision }), { ok: true }, "nothing stored yet");
    assert.deepEqual(await saveFencingRecipeSet("job-1", base, storage, { baseRevision: base.revision }), { ok: true }, "the stored revision is the one this window started from");
  });
  it("says a full browser is full, and leaves the stored decisions as they were", async () => {
    const storage = memoryStorage();
    const base = await createCandidateFencingRecipeSet();
    await saveFencingRecipeSet("job-1", base, storage);
    const before = storage.values.get(fencingRecipeStorageKey("job-1"));
    const result = await saveFencingRecipeSet("job-1", await decide(base, "full-bays-terminal-cut", "Estimator"), full(storage));
    assert.equal(result.ok, false);
    if (!result.ok) { assert.equal(result.reason, "write-failed"); assert.equal(result.full, true); }
    assert.equal(storage.values.get(fencingRecipeStorageKey("job-1")), before);
  });
});

// ---------------------------------------------------------------- B-02: a recipe write that fails is reported, so the header says so
import { moduleSaveFailuresFor, resetModuleSaveStatus } from "./persistence/moduleSaveStatus.ts";

describe("B-02 fencing recipe save status", () => {
  it("a failed write is reported under the fencing recipes in plain words; the next confirmed write clears it", async () => {
    resetModuleSaveStatus();
    const jobId = "job-recipes-b02";
    const ok = memoryStorage();
    const full = { getItem: ok.getItem, setItem: () => { throw Object.assign(new Error("Setting the value exceeded the quota."), { name: "QuotaExceededError" }); } };
    const recipes = await createCandidateFencingRecipeSet();
    assert.equal((await saveFencingRecipeSet(jobId, recipes, full)).ok, false);
    const failures = moduleSaveFailuresFor(jobId);
    assert.deepEqual(failures.map((f) => f.module), ["recipes"]);
    assert.match(failures[0].message, /^The fencing recipes were not saved\. This browser's storage is full/);
    assert.equal((await saveFencingRecipeSet(jobId, recipes, ok)).ok, true);
    assert.deepEqual(moduleSaveFailuresFor(jobId), []);
    resetModuleSaveStatus();
  });
});
