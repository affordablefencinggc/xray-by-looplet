/**
 * Module-scoped read-only window guard (#184).
 * When a second browser window/tab opens a project whose exclusive editing lease
 * is already held by another tab, it renders the full workspace in read-only mode
 * (browsing sheets, takeoff, 3D, checks) while skipping project storage writes so
 * the primary editing tab is never overwritten.
 */
let readOnlyWindowActive = false;

export function setReadOnlyWindow(active: boolean): void {
  readOnlyWindowActive = active;
}

export function isReadOnlyWindow(): boolean {
  return readOnlyWindowActive;
}
