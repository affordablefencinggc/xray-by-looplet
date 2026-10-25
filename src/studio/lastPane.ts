/**
 * The screen the person was on, remembered per project on this browser, so reopening the app next day lands where the work was and not on Drawings.
 * Only a known screen name is accepted back, so a damaged or foreign value is ignored; a storage that cannot be read or written never throws.
 */
export const LAST_PANE_KEY = "xray:last-pane:v1:";

export const RESTORABLE_PANES = ["overview", "sheets", "measure", "sketch", "components", "model", "render", "review", "cost", "proof"] as const;
export type RestorablePane = (typeof RESTORABLE_PANES)[number];
type StorageLike = Pick<Storage, "getItem" | "setItem">;

export const isRestorablePane = (value: unknown): value is RestorablePane => typeof value === "string" && (RESTORABLE_PANES as readonly string[]).includes(value);
const keyFor = (projectId: string) => LAST_PANE_KEY + projectId;

export function readLastPane(storage: StorageLike | undefined, projectId: string): RestorablePane | null {
  try {
    if (!storage || !projectId || projectId.length > 300) return null;
    const value = storage.getItem(keyFor(projectId));
    return isRestorablePane(value) ? value : null;
  } catch { return null; }
}

/** Forgets the remembered screen of every project, so a role preset the person has just chosen decides where the app opens next. */
export function clearLastPanes(storage: (StorageLike & { removeItem(key: string): void; key(index: number): string | null; readonly length: number }) | undefined): void {
  try {
    if (!storage) return;
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) { const key = storage.key(i); if (key?.startsWith(LAST_PANE_KEY)) keys.push(key); }
    for (const key of keys) storage.removeItem(key);
  } catch { /* a storage that cannot be read or written leaves the remembered screen where it is */ }
}

/** False when the screen could not be remembered (blocked or full storage); the app carries on either way. */
export function writeLastPane(storage: StorageLike | undefined, projectId: string, pane: string): boolean {
  try {
    if (!storage || !projectId || projectId.length > 300 || !isRestorablePane(pane)) return false;
    storage.setItem(keyFor(projectId), pane);
    return true;
  } catch { return false; }
}
