/**
 * Q-07: a record of what was exported from this project and which revision it was made from, so a file that has been overtaken by later
 * edits is marked out of date instead of looking current. The exported files themselves are not changed (a CSV or PDF that other tools read
 * keeps its format); the log is the stamp: kind, file name, time, the revision of the thing it came from, and the SHA-256 of the exact bytes.
 */
import { readSignOff, validSignOff, type ExportSignOff } from "./exportSignOff.ts";
export const EXPORT_LOG_LIMIT = 50;
export type ExportBasis = "project" | "design" | "price-books" | "electrical-drafts";
export type ExportKind = "takeoff-summary-csv" | "takeoff-evidence-csv" | "evidence-manifest" | "sheet-pdf" | "priced-worksheet-csv" | "architect-dxf" | "architect-dwg" | "architect-ifc" | "electrical-summary-html" | "electrical-summary-csv" | "electrical-summary-json" | "electrical-summary-manifest";
export type ExportEntry = { id: string; kind: ExportKind; filename: string; at: string; basis: ExportBasis; revision: number; sha256: string; bytes: number; signOff?: ExportSignOff };
export type ExportStorage = Pick<Storage, "getItem" | "setItem">;

export const EXPORT_BASIS: Record<ExportKind, ExportBasis> = {
  "takeoff-summary-csv": "project", "takeoff-evidence-csv": "project", "evidence-manifest": "project", "sheet-pdf": "design", "priced-worksheet-csv": "price-books",
  "architect-dxf": "design", "architect-dwg": "design", "architect-ifc": "design",
  "electrical-summary-html": "electrical-drafts", "electrical-summary-csv": "electrical-drafts", "electrical-summary-json": "electrical-drafts", "electrical-summary-manifest": "electrical-drafts",
};
export const EXPORT_KIND_LABEL: Record<ExportKind, string> = {
  "takeoff-summary-csv": "Takeoff summary (CSV)", "takeoff-evidence-csv": "Takeoff evidence (CSV)", "evidence-manifest": "Evidence manifest (JSON)",
  "sheet-pdf": "Drawing sheet (PDF)", "priced-worksheet-csv": "Priced worksheet (CSV)",
  "architect-dxf": "Architectural design (DXF)", "architect-dwg": "Architectural design (DWG)", "architect-ifc": "Architectural design (IFC)",
  "electrical-summary-html": "Electrical summary (print page, HTML)", "electrical-summary-csv": "Electrical summary (CSV)", "electrical-summary-json": "Electrical summary (JSON)", "electrical-summary-manifest": "Electrical summary in evidence manifest (JSON)",
};
export const BASIS_LABEL: Record<ExportBasis, string> = { project: "project record", design: "architectural design", "price-books": "price books", "electrical-drafts": "electrical worksheet" };

export const exportLogKey = (projectId: string) => {
  if (!projectId.trim()) throw Error("A project identity is required for the export log.");
  return `xray:export-log:v1:${encodeURIComponent(projectId)}`;
};

export async function sha256OfBytes(data: BlobPart): Promise<{ sha256: string; bytes: number }> {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(await new Blob([data]).arrayBuffer());
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return { sha256: [...digest].map(b => b.toString(16).padStart(2, "0")).join(""), bytes: bytes.length };
}

const KINDS = new Set<string>(Object.keys(EXPORT_BASIS));
function valid(entry: unknown): entry is ExportEntry {
  if (!entry || typeof entry !== "object") return false;
  const e = entry as Record<string, unknown>;
  return typeof e.id === "string" && typeof e.kind === "string" && KINDS.has(e.kind) && typeof e.filename === "string" && typeof e.at === "string"
    && (e.basis === "project" || e.basis === "design" || e.basis === "price-books" || e.basis === "electrical-drafts") && Number.isInteger(e.revision) && typeof e.sha256 === "string" && /^[0-9a-f]{64}$/.test(e.sha256) && Number.isInteger(e.bytes)
    && (e.signOff === undefined || validSignOff(e.signOff));
}

/** Newest first. An unreadable log reads as empty and is never rewritten by a read. */
export function readExportLog(storage: ExportStorage | null, projectId: string): ExportEntry[] {
  try {
    const raw = storage?.getItem(exportLogKey(projectId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { projectId?: unknown; entries?: unknown };
    if (parsed.projectId !== projectId || !Array.isArray(parsed.entries)) return [];
    return parsed.entries.filter(valid).slice(0, EXPORT_LOG_LIMIT);
  } catch { return []; }
}

/**
 * Appends an entry. Never throws and never blocks the export: a full or unavailable store means the export is simply not logged, which the
 * caller can see from the false result. An unreadable existing log is kept aside before it is replaced.
 */
export async function recordExport(storage: ExportStorage | null, projectId: string, input: { kind: ExportKind; filename: string; revision: number; data: BlobPart; at?: string; id?: string }): Promise<boolean> {
  try {
    if (!storage || !Number.isInteger(input.revision)) return false;
    const { sha256, bytes } = await sha256OfBytes(input.data);
    const key = exportLogKey(projectId);
    const raw = storage.getItem(key);
    let entries: ExportEntry[] = [];
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { projectId?: unknown; entries?: unknown };
        if (parsed.projectId !== projectId || !Array.isArray(parsed.entries)) throw Error("foreign");
        entries = parsed.entries.filter(valid);
        if (entries.length !== parsed.entries.length) throw Error("some entries unreadable");
      } catch { storage.setItem(`${key}:recovery:${Date.now()}`, raw); }
    }
    const signOff = readSignOff(storage, projectId);
    const entry: ExportEntry = { id: input.id ?? crypto.randomUUID(), kind: input.kind, filename: input.filename, at: input.at ?? new Date().toISOString(), basis: EXPORT_BASIS[input.kind], revision: input.revision, sha256, bytes, ...(signOff ? { signOff } : {}) };
    storage.setItem(key, JSON.stringify({ projectId, entries: [entry, ...entries].slice(0, EXPORT_LOG_LIMIT) }));
    return true;
  } catch { return false; }
}

export type ExportStatus = { state: "current" | "out-of-date" | "unknown"; text: string };
/** current: the thing the file came from is still at that revision. out-of-date: it has moved on. unknown: the current revision could not be read. */
export function exportStatus(entry: ExportEntry, currentRevisions: Partial<Record<ExportBasis, number | null>>): ExportStatus {
  const now = currentRevisions[entry.basis];
  const what = BASIS_LABEL[entry.basis];
  if (now === null || now === undefined) return { state: "unknown", text: `Cannot tell: the current ${what} revision could not be read.` };
  if (now === entry.revision) return { state: "current", text: `Current: made from ${what} revision ${entry.revision}, which is still the latest.` };
  if (now > entry.revision) return { state: "out-of-date", text: `Out of date: made from ${what} revision ${entry.revision}; it is now revision ${now}. Export again to get a current copy.` };
  return { state: "unknown", text: `Cannot tell: this file says revision ${entry.revision} but the ${what} is at ${now}, which is older (a restored or replaced project).` };
}

export type SignOffStatus = { state: "signed" | "signed-earlier" | "signed-unknown" | "unsigned"; text: string };
/** What the entry says about who checked it: signed at a revision, signed but the source moved on after, signed with no revision recorded, or not signed. */
export function signOffStatus(entry: Pick<ExportEntry, "basis" | "revision" | "signOff">): SignOffStatus {
  const s = entry.signOff;
  if (!s) return { state: "unsigned", text: "No professional sign-off recorded for this export." };
  const what = BASIS_LABEL[entry.basis], who = `Checked by ${s.checker} (typed, not verified), signed ${s.signedAt.slice(0, 10)}`, limits = `Declared limitations: ${s.limitations}`;
  const covered = s.revisions[entry.basis];
  if (covered === undefined) return { state: "signed-unknown", text: `${who}; the ${what} revision it covers was not recorded. ${limits}` };
  if (entry.revision > covered) return { state: "signed-earlier", text: `${who} at ${what} revision ${covered}, but this export was made from revision ${entry.revision}: the sign-off may not cover the changes since. ${limits}` };
  return { state: "signed", text: `${who} at ${what} revision ${covered}. ${limits}` };
}
