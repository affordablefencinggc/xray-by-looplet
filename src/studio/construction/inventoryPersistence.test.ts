import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  saveComponentInventory,
  loadComponentInventory,
  clearComponentInventory,
  inventoryStorageKey,
  type ComponentInventoryStorageLike,
} from "./inventoryPersistence.ts";
import {
  createSyntheticStructuralInventory,
} from "./inventory.testFixtures.ts";

class MemoryStorage implements ComponentInventoryStorageLike {
  public store = new Map<string, string>();
  public shouldFailWrite = false;
  public shouldCorruptWrite = false;

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.shouldFailWrite) throw new Error("Disk quota exceeded");
    if (this.shouldCorruptWrite) {
      this.store.set(key, value.slice(0, 20));
      return;
    }
    this.store.set(key, value);
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
}

describe("Component Inventory Persistence (xray:component-inventory:v1)", () => {
  const jobId = "synthetic-persistence-project";

  it("round-trips exact validated inventory via storage", () => {
    const storage = new MemoryStorage();
    const original = createSyntheticStructuralInventory(jobId);

    const saveResult = saveComponentInventory(jobId, original, storage);
    assert.equal(saveResult.ok, true);
    if (saveResult.ok) {
      assert.equal(saveResult.key, inventoryStorageKey(jobId));
    }

    const loadResult = loadComponentInventory(jobId, storage);
    assert.equal(loadResult.ok, true);
    if (loadResult.ok) {
      assert.equal(loadResult.inventory.instances.length, 60);
      assert.equal(loadResult.inventory.projectId, original.projectId);
      assert.deepEqual(loadResult.inventory, original);
    }
  });

  it("returns not-found when storage has no entry for the job", () => {
    const storage = new MemoryStorage();
    const result = loadComponentInventory("unknown-job", storage);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.reason, "not-found");
    }
  });

  it("fails closed and rejects corrupted JSON without crashing", () => {
    const storage = new MemoryStorage();
    const key = inventoryStorageKey(jobId);
    storage.store.set(key, "{ invalid json corrupt content");

    const result = loadComponentInventory(jobId, storage);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.reason, "invalid-json");
    }
  });

  it("fails closed on schema version mismatch or invalid schema structure", () => {
    const storage = new MemoryStorage();
    const key = inventoryStorageKey(jobId);
    storage.store.set(key, JSON.stringify({ schema: "wrong-version", instances: [] }));

    const result = loadComponentInventory(jobId, storage);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.reason, "unsupported-version");
    }
  });

  it("rejects cross-project writes before storage is touched", () => {
    const storage = new MemoryStorage();
    const key = inventoryStorageKey(jobId);
    const previous = "preserve-this-snapshot";
    storage.store.set(key, previous);

    const result = saveComponentInventory("another-synthetic-project", createSyntheticStructuralInventory("different-project"), storage);
    assert.deepEqual(result, { ok: false, reason: "project-mismatch", preservedPrevious: true });
    assert.equal(storage.store.get(key), previous);
  });

  it("rejects schema-valid storage with a different embedded project ID and preserves the bytes", () => {
    const storage = new MemoryStorage();
    const key = inventoryStorageKey(jobId);
    const foreignBytes = JSON.stringify(createSyntheticStructuralInventory("another-synthetic-project"));
    storage.store.set(key, foreignBytes);

    const result = loadComponentInventory(jobId, storage);
    assert.deepEqual(result, { ok: false, reason: "project-mismatch" });
    assert.equal(storage.store.get(key), foreignBytes);
  });

  it("preserves previous valid snapshot if a subsequent write fails", () => {
    const storage = new MemoryStorage();
    const original = createSyntheticStructuralInventory(jobId);

    // First save succeeds
    const firstSave = saveComponentInventory(jobId, original, storage);
    assert.equal(firstSave.ok, true);

    // Turn on write failure
    storage.shouldFailWrite = true;
    const mutated = { ...original, revision: original.revision + 1 };
    const secondSave = saveComponentInventory(jobId, mutated, storage);

    assert.equal(secondSave.ok, false);
    if (!secondSave.ok) {
      assert.equal(secondSave.preservedPrevious, true);
    }

    // Previous valid inventory can still be read
    storage.shouldFailWrite = false;
    const reload = loadComponentInventory(jobId, storage);
    assert.equal(reload.ok, true);
    if (reload.ok) {
      assert.equal(reload.inventory.revision, original.revision);
    }
  });

  it("clears component inventory cleanly", () => {
    const storage = new MemoryStorage();
    const original = createSyntheticStructuralInventory(jobId);

    saveComponentInventory(jobId, original, storage);
    assert.equal(loadComponentInventory(jobId, storage).ok, true);

    const clearRes = clearComponentInventory(jobId, storage);
    assert.equal(clearRes.ok, true);
    assert.equal(loadComponentInventory(jobId, storage).ok, false);
  });

  it("says a full browser is full, in the failure the screen reads, and leaves the stored inventory as it was", () => {
    const storage = new MemoryStorage();
    const first = createSyntheticStructuralInventory(jobId);
    assert.equal(saveComponentInventory(jobId, first, storage).ok, true);
    const before = storage.getItem(inventoryStorageKey(jobId));
    storage.shouldFailWrite = true;
    const result = saveComponentInventory(jobId, { ...first, revision: first.revision + 1 }, storage);
    assert.equal(result.ok, false);
    if (!result.ok) { assert.equal(result.reason, "write-failed"); assert.equal(result.full, true); assert.equal(result.preservedPrevious, true); }
    assert.equal(storage.getItem(inventoryStorageKey(jobId)), before);
  });
});
