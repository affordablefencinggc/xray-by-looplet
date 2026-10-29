import { useSyncExternalStore } from "react";
import type { PlanImportProgress } from "./engine";

/**
 * U-08: the one drawing import that can be running, said in words. While files are read and
 * prepared it can be stopped (nothing has been saved yet); once saving starts it cannot, and the
 * line says so by offering no Stop. A stopped import leaves a one-line note until the next one.
 */
export type ImportState =
  | { phase: "working"; progress: PlanImportProgress; stop: () => void }
  | { phase: "saving"; fileNames: string[] }
  | { phase: "stopped" }
  | null;

let state: ImportState = null;
const listeners = new Set<() => void>();
export function setImportState(next: ImportState): void { state = next; for (const listener of listeners) listener(); }
export function getImportState(): ImportState { return state; }
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export function useImportState(): ImportState { return useSyncExternalStore(subscribe, () => state, () => null); }

const size = (bytes: number) => bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** The sentence the screen shows for a state; null when there is nothing to say. */
export function importStatusText(current: ImportState): string | null {
  if (current === null) return null;
  if (current.phase === "stopped") return "Opening stopped. Nothing was added to this project.";
  if (current.phase === "saving") return `Saving ${current.fileNames.join(", ")} to this project. This cannot be stopped part way, so it finishes or nothing is saved.`;
  const p = current.progress;
  const which = p.count > 1 ? ` (${p.index} of ${p.count}, ${size(p.sizeBytes)})` : ` (${size(p.sizeBytes)})`;
  return `Opening ${p.fileName}${which}: ${p.step === "reading" ? "reading and checking the file" : "preparing its sheets"}. Nothing is saved until every file is checked.`;
}
