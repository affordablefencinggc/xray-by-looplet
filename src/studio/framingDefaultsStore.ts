// The framing defaults as live state shared by Settings and generated wall framing.
// Adjustable values are keyed to the active project; fixed build rules remain true everywhere.
import { useCallback, useSyncExternalStore } from "react";
import { useStudio } from "./store.ts";
import {
  copyLegacyFramingDefaultsToProject as copyLegacyIntoProject,
  fieldAccepts,
  hasLegacyFramingDefaults,
  hasProjectFramingDefaults,
  loadFramingDefaults,
  projectFramingDefaultsStorageKey,
  researchedFramingDefaults,
  saveFramingDefaultsDetailed,
  type FramingDefaults,
  type LegacyFramingDefaultsCopyResult,
} from "./framingDefaults.ts";

const RESEARCHED = researchedFramingDefaults();
const currentByProject = new Map<string, FramingDefaults>();
const listenersByProject = new Map<string, Set<() => void>>();

function activeProjectId(): string | null {
  const projectId = useStudio.getState().job.id;
  return typeof projectId === "string" && projectId.trim().length > 0 ? projectId : null;
}

function listenersFor(projectId: string): Set<() => void> {
  let listeners = listenersByProject.get(projectId);
  if (!listeners) {
    listeners = new Set();
    listenersByProject.set(projectId, listeners);
  }
  return listeners;
}

function notify(projectId: string) {
  for (const listener of [...(listenersByProject.get(projectId) ?? [])]) listener();
}

function read(projectId: string | null): FramingDefaults {
  if (!projectId) return RESEARCHED;
  const cached = currentByProject.get(projectId);
  if (cached) return cached;
  const values = loadFramingDefaults(projectId).values;
  currentByProject.set(projectId, values);
  return values;
}

// Why the last change was refused, per project, in words. Cleared by the next change that is stored.
const saveErrors = new Map<string, string | null>();

/** The stored choices, read again now: the copy kept in this window may be older than what another window saved. */
function refresh(projectId: string): FramingDefaults {
  const values = loadFramingDefaults(projectId).values;
  currentByProject.set(projectId, values);
  return values;
}

function publish(projectId: string, next: FramingDefaults): boolean {
  // Keep the hard rules true in live state as well as in storage, even if an
  // older caller has a stale object in memory.
  const normalized: FramingDefaults = { ...next, doubleTopPlate: true, staggerStuds: true, staggerNoggings: true };
  const saved = saveFramingDefaultsDetailed(projectId, normalized);
  if (!saved.ok) {
    // The choice is not applied: generated framing never runs on a value that would be gone after a reload.
    saveErrors.set(projectId, saved.error);
    notify(projectId);
    return false;
  }
  saveErrors.set(projectId, null);
  currentByProject.set(projectId, normalized);
  notify(projectId);
  return true;
}

/** Words for why the last framing change was not kept, or null. */
export function getFramingSaveError(): string | null {
  const projectId = activeProjectId();
  return projectId ? saveErrors.get(projectId) ?? null : null;
}

export function getFramingDefaults(): FramingDefaults {
  return read(activeProjectId());
}

/** Change one current-project default. Returns false when the project is unavailable or the value is outside its allowed range. */
export function setFramingDefault<K extends keyof FramingDefaults>(key: K, value: FramingDefaults[K]): boolean {
  const projectId = activeProjectId();
  if (!projectId || !fieldAccepts(key, value)) return false;
  return publish(projectId, { ...refresh(projectId), [key]: value } as FramingDefaults);
}

export function resetFramingDefault(key: keyof FramingDefaults): void {
  const projectId = activeProjectId();
  if (!projectId) return;
  void publish(projectId, { ...refresh(projectId), [key]: RESEARCHED[key] } as FramingDefaults);
}

export function resetAllFramingDefaults(): void {
  const projectId = activeProjectId();
  if (!projectId) return;
  void publish(projectId, researchedFramingDefaults());
}

/** A v1/v2 device-wide profile is never applied automatically; Settings can offer this explicit one-project copy. */
export function canCopyLegacyFramingDefaultsForCurrentProject(): boolean {
  const projectId = activeProjectId();
  return projectId !== null && !hasProjectFramingDefaults(projectId) && hasLegacyFramingDefaults();
}

export function copyLegacyFramingDefaultsForCurrentProject(): LegacyFramingDefaultsCopyResult {
  const projectId = activeProjectId();
  if (!projectId) {
    return {
      copied: false,
      values: researchedFramingDefaults(),
      problems: [],
      sourceKey: null,
      message: "The active project has no usable ID.",
    };
  }
  // Do not overwrite an existing project profile, including a malformed one:
  // resolving that record must remain a deliberate recovery action.
  if (hasProjectFramingDefaults(projectId)) {
    return {
      copied: false,
      values: read(projectId),
      problems: [],
      sourceKey: null,
      message: "This project already has its own framing defaults.",
    };
  }
  const result = copyLegacyIntoProject(projectId);
  if (result.copied) {
    currentByProject.set(projectId, result.values);
    notify(projectId);
  }
  return result;
}

// Another window's save invalidates this window's copy even while the Framing settings are closed, so reopening them shows what was saved (B-12).
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("storage", (event: StorageEvent) => {
    for (const projectId of [...currentByProject.keys()]) {
      if (event.key !== null && event.key !== projectFramingDefaultsStorageKey(projectId)) continue;
      currentByProject.delete(projectId);
      notify(projectId);
    }
  });
}

function subscribe(projectId: string, listener: () => void): () => void {
  const listeners = listenersFor(projectId);
  listeners.add(listener);
  const profileKey = projectFramingDefaultsStorageKey(projectId);
  const onStorage = (event: StorageEvent) => {
    // Legacy v1/v2 events deliberately do nothing. A profile from another
    // project must never appear here merely because another tab changed it.
    if (event.key !== null && event.key !== profileKey) return;
    currentByProject.delete(projectId);
    listener();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) listenersByProject.delete(projectId);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

/** The current project's framing defaults. The server snapshot stays baseline so hydration stays deterministic. */
export function useFramingDefaults(): FramingDefaults {
  const projectId = useStudio((state) => state.job.id);
  const subscribeForProject = useCallback((listener: () => void) => subscribe(projectId, listener), [projectId]);
  const readProject = useCallback(() => read(projectId), [projectId]);
  return useSyncExternalStore(subscribeForProject, readProject, () => RESEARCHED);
}

/** Why the last change in Settings > Framing was not kept, or null. */
export function useFramingSaveError(): string | null {
  const projectId = useStudio((state) => state.job.id);
  const subscribeForProject = useCallback((listener: () => void) => subscribe(projectId, listener), [projectId]);
  const readError = useCallback(() => saveErrors.get(projectId) ?? null, [projectId]);
  return useSyncExternalStore(subscribeForProject, readError, () => null);
}
