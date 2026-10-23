import { recordExport, type ExportKind } from "./exportLog.ts";

export const EXPORT_LOGGED_EVENT = "xray:export-logged";

/** Logs an export in this browser's storage and tells any open export list to refresh. Fire and forget: it never affects the export itself. */
export function logExport(kind: ExportKind, projectId: string, filename: string, revision: number, data: BlobPart): void {
  let storage: Storage | null = null;
  try { storage = typeof localStorage === "undefined" ? null : localStorage; } catch { storage = null; }
  void recordExport(storage, projectId, { kind, filename, revision, data }).then(ok => { if (ok && typeof window !== "undefined") window.dispatchEvent(new CustomEvent(EXPORT_LOGGED_EVENT)); });
}
