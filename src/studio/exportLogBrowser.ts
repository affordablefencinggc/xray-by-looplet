import { recordExport, type ExportKind } from "./exportLog.ts";
import { createModuleStorageAdapter } from "./persistence/moduleIdbCache.ts";

export const EXPORT_LOGGED_EVENT = "xray:export-logged";
/** Raised when a download went ahead but its entry could not be stored (a full browser): the screen that offered the download shows EXPORT_NOT_LOGGED_NOTE. */
export const EXPORT_NOT_LOGGED_EVENT = "xray:export-not-logged";
export const EXPORT_NOT_LOGGED_NOTE = "The file was downloaded, but this browser could not save a note of it in the export list, so the list will not show it. If the browser is full, free some space (for example delete old projects or backups) and download again.";

/** Logs an export in this browser's storage and tells any open export list to refresh. Fire and forget: it never affects the export itself, and a failure to log is reported on the window, not thrown. */
export function logExport(kind: ExportKind, projectId: string, filename: string, revision: number, data: BlobPart): void {
  let storage: Storage | null = null;
  try { storage = typeof localStorage === "undefined" ? null : localStorage; } catch { storage = null; }
  const targetStorage = createModuleStorageAdapter(storage, projectId) ?? storage;
  void recordExport(targetStorage, projectId, { kind, filename, revision, data }).then(ok => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(new CustomEvent(ok ? EXPORT_LOGGED_EVENT : EXPORT_NOT_LOGGED_EVENT));
  });
}
