import { useSyncExternalStore } from "react";

/**
 * B-02: which of a project's module records did not save.
 *
 * The header's "Saved on this device" is about the project record. A module keeps its own record (the design, the bill of materials
 * state, the fencing recipes) and can fail to save while the project record is fine; before this, the header still said "Saved". Each
 * module writer reports here after every write it attempts: a failure is kept until the same module's next successful write for the same
 * project. The header reads it, so it can say "Not saved" and name the module.
 *
 * Kept in memory for this window only: a failure is about a write this window attempted, and the next successful write clears it.
 */
export type SaveModule = "design" | "bom" | "recipes";
export type ModuleSaveFailure = { projectId: string; module: SaveModule; label: string; plural: boolean; message: string; at: string };

export const MODULE_LABELS: Record<SaveModule, string> = {
  design: "the design",
  bom: "the bill of materials",
  recipes: "the fencing recipes",
};
/** Which names are plural, so a sentence about them says "were not", not "was not". */
const PLURAL_MODULES: ReadonlySet<SaveModule> = new Set(["recipes"]);

const failures = new Map<string, ModuleSaveFailure>();
const listeners = new Set<() => void>();
let snapshot: readonly ModuleSaveFailure[] = [];

const keyOf = (projectId: string, module: SaveModule) => `${projectId}::${module}`;
function publish() {
  snapshot = [...failures.values()].sort((a, b) => a.module.localeCompare(b.module));
  for (const listener of listeners) listener();
}

/** A write of this module's record for this project did not land. */
export function reportModuleSaveFailure(projectId: string, module: SaveModule, message: string, now = new Date()): void {
  failures.set(keyOf(projectId, module), { projectId, module, label: MODULE_LABELS[module], plural: PLURAL_MODULES.has(module), message, at: now.toISOString() });
  publish();
}

/** A write of this module's record for this project was confirmed: any earlier failure of it is over. */
export function reportModuleSaved(projectId: string, module: SaveModule): void {
  if (failures.delete(keyOf(projectId, module))) publish();
}

/** The open project's module records that did not save, in a stable order. */
export function moduleSaveFailuresFor(projectId: string): ModuleSaveFailure[] {
  return snapshot.filter((failure) => failure.projectId === projectId);
}

export function subscribeModuleSaves(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** React: the module save failures of a project, re-rendering when they change. */
export function useModuleSaveFailures(projectId: string): ModuleSaveFailure[] {
  const all = useSyncExternalStore(subscribeModuleSaves, () => snapshot, () => snapshot);
  return all.filter((failure) => failure.projectId === projectId);
}

/** Tests only: forget every report. */
export function resetModuleSaveStatus(): void {
  failures.clear();
  publish();
}
