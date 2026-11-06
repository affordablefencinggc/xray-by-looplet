// B-12: the single-record rule of staleRecordGuards.ts without the BCF and checklist code, so a core module (the recorded view) can use it without pulling in the BCF exchange.
// A window remembers the bytes it last read from, or wrote to, one storage key; a save over other bytes is refused (lastSeenStoredBytes.ts).
import { ChangedInAnotherWindowError, rememberStoredBytes, throwIfChangedInAnotherWindow } from "./lastSeenStoredBytes.ts";

type Store = Pick<Storage, "getItem" | "setItem">;

export const CAMERA_NEWER_COPY = "The recorded camera for this drawing changed in another window, so this recording was not saved and the newer one was kept. The newer record is shown now; record again if you still want this view.";

/** Read `key` and remember the bytes, so a later save through `writeUnlessChangedElsewhere` can tell that another window wrote in between. */
export function rememberRead(storage: Pick<Storage, "getItem"> | null, key: string): string | null {
  if (!storage) return null;
  const raw = storage.getItem(key);
  rememberStoredBytes(storage, key, raw);
  return raw;
}

export type CheckedWrite = { saved: true } | { saved: false; newer: boolean };

/**
 * Run `write` (the record's own plain writer, which returns whether it stored the record) only when the bytes under `key` are still the ones this window last read or wrote.
 * `newer: true` means another window wrote in between: nothing was written and the stored bytes are exactly as they were. A window that never read the key is let through, as before.
 */
export function writeUnlessChangedElsewhere(storage: Store | null, key: string, write: () => boolean): CheckedWrite {
  if (!storage) return { saved: false, newer: false };
  try { throwIfChangedInAnotherWindow(storage, key, "The stored record changed in another window."); }
  catch (error) { if (error instanceof ChangedInAnotherWindowError) return { saved: false, newer: true }; return { saved: false, newer: false }; }
  // A writer that throws (a full storage, a value over its limit) lets its own error through: the caller has the words for it.
  if (!write()) return { saved: false, newer: false };
  try { rememberStoredBytes(storage, key, storage.getItem(key)); } catch { /* the save itself succeeded */ }
  return { saved: true };
}
