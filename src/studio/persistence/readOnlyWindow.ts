import { useSyncExternalStore } from "react";

/**
 * Module-scoped read-only window guard (#184 / #192).
 * When a second browser window/tab opens a project whose exclusive editing lease
 * is already held by another tab, it renders the full workspace in read-only mode
 * (browsing sheets, takeoff, 3D, checks) while disabling editing controls and
 * skipping project storage writes so the primary editing tab is never overwritten.
 */
let readOnlyWindowActive = false;
const listeners = new Set<() => void>();

export function setReadOnlyWindow(active: boolean): void {
  if (readOnlyWindowActive === active) return;
  readOnlyWindowActive = active;
  for (const listener of listeners) listener();
}

export function isReadOnlyWindow(): boolean {
  return readOnlyWindowActive;
}

export function subscribeReadOnlyWindow(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useReadOnlyWindow(): boolean {
  return useSyncExternalStore(
    subscribeReadOnlyWindow,
    isReadOnlyWindow,
    () => false,
  );
}
