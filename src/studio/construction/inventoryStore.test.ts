import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { updateDisplayMark } from "./inventory.ts";
import { createSyntheticStructuralInventory } from "./inventory.testFixtures.ts";
import { inventoryStorageKey } from "./inventoryPersistence.ts";

// Install storage BEFORE importing the store so its real browser autosave
// subscriptions run. These tests exercise actions, not a copy of their logic.
const data = new Map<string, string>();
let failWrites = false;
let inventoryWrites = 0;
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: {
    localStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (key.startsWith("xray:component-inventory:")) {
          inventoryWrites++;
          if (failWrites) throw new Error("Quota exceeded");
        }
        data.set(key, value);
      },
      removeItem: (key: string) => data.delete(key),
    },
  },
});
const { useStudio, resetStudioHydrationForTests } = await import("../store.ts");

function key() {
  return inventoryStorageKey(useStudio.getState().job.id);
}

function syntheticInventory() {
  return createSyntheticStructuralInventory(useStudio.getState().job.id);
}

describe("inventory restore protection through real store actions and autosave", () => {
  beforeEach(() => {
    resetStudioHydrationForTests();
    useStudio.setState(useStudio.getInitialState(), true);
    data.clear();
    failWrites = false;
    inventoryWrites = 0;
  });

  it("starts each fresh project with an empty inventory and no selected component", () => {
    const state = useStudio.getState();

    assert.equal(state.componentInventory.projectId, state.job.id);
    assert.equal(state.componentInventory.instances.length, 0);
    assert.equal(state.componentInventory.types.length, 0);
    assert.equal(state.componentInventory.evidence.length, 0);
    assert.equal(state.selectedComponentId, null);
  });

  for (const [reason, payload] of [
    ["unsupported-version", JSON.stringify({ schema: "xray.component-inventory/v99", revision: 99 })],
    ["invalid-json", "{unreadable inventory"],
    ["invalid-schema", JSON.stringify({ schema: "xray.component-inventory/v1", instances: [] })],
  ]) {
    it(`preserves ${reason} bytes through hydration, edits, autosave, explicit save and retry`, async () => {
      const storageKey = key();
      data.set(storageKey, payload);
      await useStudio.getState().hydratePersistence();
      assert.equal(data.get(storageKey), payload);
      const restoreError = useStudio.getState().inventoryPersistenceError;
      assert.match(restoreError!, new RegExp(reason));

      const edited = updateDisplayMark(syntheticInventory(), "conn-c1-01", "My connection");
      useStudio.getState().setComponentInventory(edited);
      assert.equal(data.get(storageKey), payload, "Ordinary edits must never replace unreadable saved data");
      assert.equal(useStudio.getState().inventoryPersistenceError, restoreError);
      const saved = useStudio.getState().saveCurrentInventory();
      assert.equal(saved.ok, false);
      if (!saved.ok) assert.equal(saved.reason, "recovery-required");
      assert.equal(data.get(storageKey), payload);
      assert.equal(useStudio.getState().loadCurrentInventory().ok, false);
      assert.equal(inventoryWrites, 0, "Blocked actions must not attempt any inventory write");

      // A presentation-error change cannot release the independent recovery lock.
      useStudio.setState({ inventoryPersistenceError: null });
      useStudio.setState({ componentInventory: syntheticInventory() });
      assert.equal(data.get(storageKey), payload);
      assert.equal(inventoryWrites, 0);
    });
  }

  it("unblocks only after a successful restore and persists the next edit across reload", async () => {
    data.set(key(), "{broken");
    await useStudio.getState().hydratePersistence();
    const restored = updateDisplayMark(syntheticInventory(), "conn-c1-01", "Recovered connection");
    data.set(key(), JSON.stringify(restored));
    assert.equal(useStudio.getState().loadCurrentInventory().ok, true);
    assert.equal(useStudio.getState().inventoryPersistenceError, null);
    const edited = updateDisplayMark(useStudio.getState().componentInventory, "conn-c1-01", "Saved after recovery");
    useStudio.getState().setComponentInventory(edited);
    assert.deepEqual(JSON.parse(data.get(key())!), edited);

    useStudio.setState({ persistenceHydrated: false, componentInventory: syntheticInventory() });
    await useStudio.getState().hydratePersistence();
    assert.deepEqual(useStudio.getState().componentInventory, edited);
  });

  it("keeps a foreign inventory out of the active project and preserves its stored bytes", async () => {
    await useStudio.getState().hydratePersistence();
    const active = syntheticInventory();
    useStudio.getState().setComponentInventory(active);
    const activeBytes = JSON.stringify(active);
    data.set(key(), activeBytes);

    useStudio.getState().setComponentInventory(createSyntheticStructuralInventory("another-synthetic-project"));

    assert.deepEqual(useStudio.getState().componentInventory, active);
    assert.equal(useStudio.getState().inventoryRecoveryBlocked, true);
    assert.equal(data.get(key()), activeBytes, "A foreign in-memory value must not overwrite the active project's saved bytes");
    const saveResult = useStudio.getState().saveCurrentInventory();
    assert.equal(saveResult.ok, false);
    if (!saveResult.ok) assert.equal(saveResult.reason, "recovery-required");
  });

  it("shows a project-bound empty inventory when the active key contains another project's record", async () => {
    await useStudio.getState().hydratePersistence();
    const foreignBytes = JSON.stringify(createSyntheticStructuralInventory("another-synthetic-project"));
    data.set(key(), foreignBytes);

    const result = useStudio.getState().loadCurrentInventory();

    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, "project-mismatch");
    assert.equal(useStudio.getState().componentInventory.projectId, useStudio.getState().job.id);
    assert.equal(useStudio.getState().componentInventory.instances.length, 0);
    assert.equal(useStudio.getState().inventoryRecoveryBlocked, true);
    assert.equal(data.get(key()), foreignBytes, "Mismatched source bytes stay preserved for recovery");
  });

  it("keeps recovery blocked if explicit empty replacement fails, then permits a successful replacement", async () => {
    const payload = "{broken saved work";
    data.set(key(), payload);
    await useStudio.getState().hydratePersistence();
    failWrites = true;
    useStudio.getState().replaceInventoryWithEmpty();
    assert.equal(data.get(key()), payload);
    assert.ok(useStudio.getState().inventoryPersistenceError);
    failWrites = false;
    const beforeEditWrites = inventoryWrites;
    useStudio.getState().setComponentInventory(syntheticInventory());
    assert.equal(data.get(key()), payload);
    assert.equal(inventoryWrites, beforeEditWrites);
    useStudio.getState().replaceInventoryWithEmpty();
    assert.equal(useStudio.getState().inventoryPersistenceError, null);
    assert.equal(JSON.parse(data.get(key())!).schema, "xray.component-inventory/v1");
    assert.equal(JSON.parse(data.get(key())!).projectId, useStudio.getState().job.id);
    assert.equal(JSON.parse(data.get(key())!).instances.length, 0);
    assert.equal(useStudio.getState().saveCurrentInventory().ok, true);
  });

  it("reports ordinary write failures and retries without treating them as failed restores", async () => {
    await useStudio.getState().hydratePersistence();
    const previous = data.get(key());
    failWrites = true;
    const edited = updateDisplayMark(syntheticInventory(), "conn-c1-01", "Pending save");
    useStudio.getState().setComponentInventory(edited);
    assert.equal(data.get(key()), previous);
    assert.match(useStudio.getState().inventoryPersistenceError!, /storage is full/);
    assert.doesNotMatch(useStudio.getState().inventoryPersistenceError!, /write-failed/);
    failWrites = false;
    assert.equal(useStudio.getState().saveCurrentInventory().ok, true);
    assert.equal(useStudio.getState().inventoryPersistenceError, null);
    assert.deepEqual(JSON.parse(data.get(key())!), edited);
  });
});
