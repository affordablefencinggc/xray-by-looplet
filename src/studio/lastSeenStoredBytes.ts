// B-12: what this window last read from, or wrote to, one storage key. A save that finds different bytes there knows another window
// (or an older build with no lease) wrote in between, and must not put this window's older copy in its place.
// Held in memory per storage object and key; it is a window's own memory and is never stored.

export class ChangedInAnotherWindowError extends Error {
  constructor(message: string) { super(message); this.name = "ChangedInAnotherWindowError"; }
}

const seen = new WeakMap<object, Map<string, string | null>>();

/** Record the bytes (or null for "nothing stored") this window just read from, or wrote to, `key`. */
export function rememberStoredBytes(storage: object, key: string, raw: string | null): void {
  if (typeof storage !== "object" || storage === null) return;
  let keys = seen.get(storage);
  if (!keys) { keys = new Map(); seen.set(storage, keys); }
  keys.set(key, raw);
}

/**
 * Throw when `key` holds other bytes than this window last read or wrote. A window that has not read the key yet has nothing to
 * compare with and is let through, as before.
 */
export function throwIfChangedInAnotherWindow(storage: Partial<Pick<Storage, "getItem">>, key: string, message: string): void {
  if (typeof storage !== "object" || storage === null || typeof storage.getItem !== "function") return;
  const keys = seen.get(storage);
  if (!keys || !keys.has(key)) return;
  if (storage.getItem(key) !== keys.get(key)) throw new ChangedInAnotherWindowError(message);
}
