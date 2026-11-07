import { readTabs, writeTabs, type StorageLike } from "./projectRegistry.ts";

/**
 * B-08 (wk-b12, 2026-11-07, chief GO): the assistant's project tab a project had when it was moved to the recycle bin comes back on Restore.
 *
 * Binning flags the registry entry and nothing else, but the assistant then prunes the tab of a project that is no longer indexed (LiveAssistant.tsx), so the tab list was
 * different after a Restore while the bin screen said "Restore brings it back exactly as it was". Before a project is binned the place it held in the tab list is remembered here;
 * Restore puts the tab back at that place (clamped to the list as it is now) and forgets it; a permanent delete forgets it too.
 *
 * The record is a global list under the assistant's project tabs family ("xray:assistant-project-tabs:binned:v1"), not a key that names a project, so it is never counted by or
 * removed with a project's own records and a delete review's counts do not change. It is link memory, not work: hostile bytes read as empty, a refused write is swallowed (the
 * bin move and the restore are the point, the tab is the courtesy), and nothing here ever throws.
 */
export const BINNED_TABS_KEY = "xray:assistant-project-tabs:binned:v1";
/** More than the assistant ever keeps as tabs; a longer list is dropped from the front. */
export const MAX_REMEMBERED_TABS = 64;

export type RememberedTab = { id: string; index: number };

function readMemory(storage: StorageLike): RememberedTab[] {
  try {
    const value: unknown = JSON.parse(storage.getItem(BINNED_TABS_KEY) ?? "null");
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>(), kept: RememberedTab[] = [];
    for (const item of value) {
      const candidate = item as { id?: unknown; index?: unknown } | null;
      if (!candidate || typeof candidate.id !== "string" || !candidate.id || seen.has(candidate.id)) continue;
      if (typeof candidate.index !== "number" || !Number.isInteger(candidate.index) || candidate.index < 0 || candidate.index > 10_000) continue;
      seen.add(candidate.id); kept.push({ id: candidate.id, index: candidate.index });
    }
    return kept.slice(-MAX_REMEMBERED_TABS);
  } catch { return []; }
}

/** What is remembered, for tests and the journey. */
export const rememberedBinnedTabs = readMemory;

function writeMemory(storage: StorageLike, memory: RememberedTab[]): void {
  try {
    if (memory.length) storage.setItem(BINNED_TABS_KEY, JSON.stringify(memory.slice(-MAX_REMEMBERED_TABS)));
    else storage.removeItem(BINNED_TABS_KEY);
  } catch { /* link memory: a refused write costs the tab, never the move or the restore */ }
}

/** Call after a project was moved to the bin. Remembers its place in the assistant's tab list if it was one of the tabs; otherwise it forgets any older memory of the project. */
export function rememberBinnedTab(storage: StorageLike, id: string): void {
  try {
    const index = readTabs(storage).indexOf(id);
    const rest = readMemory(storage).filter((item) => item.id !== id);
    writeMemory(storage, index >= 0 ? [...rest, { id, index }] : rest);
  } catch { /* see above */ }
}

/** Call after a project was restored from the bin. Puts its tab back where it was and forgets it; returns the new tab list, or null when nothing was remembered for the project. */
export function restoreBinnedTab(storage: StorageLike, id: string): string[] | null {
  try {
    const memory = readMemory(storage), remembered = memory.find((item) => item.id === id);
    if (!remembered) return null;
    writeMemory(storage, memory.filter((item) => item.id !== id));
    const tabs = readTabs(storage);
    if (tabs.includes(id)) return tabs;
    const at = Math.min(remembered.index, tabs.length);
    // writeTabs de-duplicates and keeps the newest tabs within the assistant's limit
    return writeTabs(storage, [...tabs.slice(0, at), id, ...tabs.slice(at)]);
  } catch { return null; }
}

/** Call when a project is deleted for good: its place in the tab list is no longer remembered. */
export function forgetBinnedTab(storage: StorageLike, id: string): void {
  try { writeMemory(storage, readMemory(storage).filter((item) => item.id !== id)); } catch { /* see above */ }
}
