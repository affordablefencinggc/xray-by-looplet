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
  saveFramingDefaults,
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

function publish(projectId: string, next: FramingDefaults): boolean {
  // Keep the hard rules true in live state as well as in storage, even if an
  // older caller has a stale object in memory.
  const normalized: FramingDefaults = { ...next, doubleTopPlate: true, staggerStuds: true, staggerNoggings: true };
  if (!saveFramingDefaults(projectId, normalized)) return false;
  currentByProject.set(projectId, normalized);
  notify(projectId);
  return true;
}

export function getFramingDefaults(): FramingDefaults {
  return read(activeProjectId());
}

/** Change one current-project default. Returns false when the project is unavailable or the value is outside its allowed range. */
export function setFramingDefault<K extends keyof FramingDefaults>(key: K, value: FramingDefaults[K]): boolean {
  const projectId = activeProjectId();
  if (!projectId || !fieldAccepts(key, value)) return false;
  return publish(projectId, { ...read(projectId), [key]: value } as FramingDefaults);
}

export function resetFramingDefault(key: keyof FramingDefaults): void {
  const projectId = activeProjectId();
  if (!projectId) return;
  void publish(projectId, { ...read(projectId), [key]: RESEARCHED[key] } as FramingDefaults);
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
