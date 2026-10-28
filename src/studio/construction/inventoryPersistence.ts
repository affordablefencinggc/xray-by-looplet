import { isStorageFullFailure } from "../../lib/storageFailure.ts";
import {
  COMPONENT_INVENTORY_SCHEMA,
  componentInventorySchema,
  type ComponentInventory,
} from "./inventory.ts";

export interface ComponentInventoryStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type InventoryPersistenceLoadResult =
  | { ok: true; inventory: ComponentInventory }
  | {
      ok: false;
      reason:
        | "storage-unavailable"
        | "read-failed"
        | "not-found"
        | "invalid-json"
        | "unsupported-version"
        | "invalid-schema"
        | "project-mismatch";
    };

export type InventoryPersistenceWriteResult =
  | { ok: true; key: string }
  | {
      ok: false;
      reason: "storage-unavailable" | "invalid-schema" | "project-mismatch" | "read-failed" | "write-failed" | "recovery-required" | "stale";
      preservedPrevious: boolean;
      /** The browser has no room left (as opposed to some other refusal). */
      full?: boolean;
    };

const STORAGE_PREFIX = "xray:component-inventory:v1:";

export function inventoryStorageKey(jobId: string): string {
  const trimmed = jobId.trim();
  if (!trimmed) throw new Error("Job ID cannot be empty.");
  return `${STORAGE_PREFIX}${encodeURIComponent(trimmed)}`;
}

function safeJson(text: string): unknown {
  try { return JSON.parse(text); } catch { return undefined; }
}

export function saveComponentInventory(
  jobId: string,
  inventoryInput: ComponentInventory,
  storageInput?: ComponentInventoryStorageLike | null,
): InventoryPersistenceWriteResult {
  let inventory: ComponentInventory;
  let serialized: string;
  let key: string;

  try {
    inventory = componentInventorySchema.parse(inventoryInput);
    if (inventory.projectId !== jobId.trim()) {
      return { ok: false, reason: "project-mismatch", preservedPrevious: true };
    }
    serialized = JSON.stringify(inventory);
    key = inventoryStorageKey(jobId);
  } catch {
    return { ok: false, reason: "invalid-schema", preservedPrevious: true };
  }

  const storage = resolveStorage(storageInput);
  if (!storage) return { ok: false, reason: "storage-unavailable", preservedPrevious: true };

  let previous: string | null = null;
  try {
    previous = storage.getItem(key);
  } catch {
    return { ok: false, reason: "read-failed", preservedPrevious: true };
  }

  // A newer saved record is never replaced by an older one (a window that was left open), and bytes that cannot be read are copied aside
  // before they are replaced, so an explicit recovery never destroys the only copy of what was there.
  if (previous !== null) {
    const stored = componentInventorySchema.safeParse(safeJson(previous));
    if (stored.success && stored.data.projectId === inventory.projectId && stored.data.revision > inventory.revision)
      return { ok: false, reason: "stale", preservedPrevious: true };
    if (!stored.success) {
      try { storage.setItem(`${key}:recovery:${Date.now()}`, previous); }
      catch (error) { return { ok: false, reason: "write-failed", preservedPrevious: true, ...(isStorageFullFailure(error) ? { full: true } : {}) }; }
    }
  }

  try {
    storage.setItem(key, serialized);
    if (storage.getItem(key) !== serialized) {
      throw new Error("Storage did not retain exact component inventory bytes.");
    }
    return { ok: true, key };
  } catch (error) {
    return {
      ok: false,
      reason: "write-failed",
      preservedPrevious: restorePrevious(storage, key, previous),
      ...(isStorageFullFailure(error) ? { full: true } : {}),
    };
  }
}

export function loadComponentInventory(
  jobId: string,
  storageInput?: ComponentInventoryStorageLike | null,
): InventoryPersistenceLoadResult {
  let key: string;
  try {
    key = inventoryStorageKey(jobId);
  } catch {
    return { ok: false, reason: "invalid-schema" };
  }

  const storage = resolveStorage(storageInput);
  if (!storage) return { ok: false, reason: "storage-unavailable" };

  let serialized: string | null = null;
  try {
    serialized = storage.getItem(key);
  } catch {
    return { ok: false, reason: "read-failed" };
  }

  if (serialized === null) return { ok: false, reason: "not-found" };

  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    return { ok: false, reason: "invalid-json" };
  }

  if (typeof parsed !== "object" || parsed === null || !("schema" in parsed)) {
    return { ok: false, reason: "unsupported-version" };
  }

  if ((parsed as { schema: unknown }).schema !== COMPONENT_INVENTORY_SCHEMA) {
    return { ok: false, reason: "unsupported-version" };
  }

  const validation = componentInventorySchema.safeParse(parsed);
  if (!validation.success) {
    return { ok: false, reason: "invalid-schema" };
  }

  if (validation.data.projectId !== jobId.trim()) {
    return { ok: false, reason: "project-mismatch" };
  }

  return { ok: true, inventory: validation.data };
}

export function clearComponentInventory(
  jobId: string,
  storageInput?: ComponentInventoryStorageLike | null,
): InventoryPersistenceWriteResult {
  let key: string;
  try {
    key = inventoryStorageKey(jobId);
  } catch {
    return { ok: false, reason: "invalid-schema", preservedPrevious: true };
  }

  const storage = resolveStorage(storageInput);
  if (!storage) return { ok: false, reason: "storage-unavailable", preservedPrevious: true };

  let previous: string | null = null;
  try {
    previous = storage.getItem(key);
  } catch {
    return { ok: false, reason: "read-failed", preservedPrevious: true };
  }

  try {
    storage.removeItem(key);
    return { ok: true, key };
  } catch {
    return {
      ok: false,
      reason: "write-failed",
      preservedPrevious: restorePrevious(storage, key, previous),
    };
  }
}

function resolveStorage(custom?: ComponentInventoryStorageLike | null): ComponentInventoryStorageLike | null {
  if (custom) return custom;
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

function restorePrevious(
  storage: ComponentInventoryStorageLike,
  key: string,
  previous: string | null,
): boolean {
  try {
    if (storage.getItem(key) === previous) return true;
  } catch {
    // continue
  }

  try {
    if (previous === null) {
      storage.removeItem(key);
    } else {
      storage.setItem(key, previous);
    }
    return storage.getItem(key) === previous;
  } catch {
    try {
      return storage.getItem(key) === previous;
    } catch {
      return false;
    }
  }
}
