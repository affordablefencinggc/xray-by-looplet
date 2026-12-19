/**
 * Q-07: a record of what was exported from this project and which revision it was made from, so a file that has been overtaken by later
 * edits is marked out of date instead of looking current. The exported files themselves are not changed (a CSV or PDF that other tools read
 * keeps its format); the log is the stamp: kind, file name, time, the revision of the thing it came from, and the SHA-256 of the exact bytes.
 */
import { buildSignOff, normaliseExportSignOff, validSignOff, type ExportSignOff } from "./exportSignOff.ts";
export const EXPORT_LOG_LIMIT = 50;
export type ExportBasis = "project" | "design" | "price-books" | "electrical-drafts";
export type ExportKind = "takeoff-summary-csv" | "takeoff-summary-xlsx" | "takeoff-evidence-csv" | "takeoff-evidence-xlsx" | "evidence-manifest" | "sheet-pdf" | "priced-worksheet-csv" | "priced-worksheet-xlsx" | "architect-dxf" | "architect-dwg" | "architect-ifc" | "architect-xlsx" | "architect-geojson" | "architect-landxml" | "electrical-summary-html" | "electrical-summary-csv" | "electrical-summary-json" | "electrical-summary-manifest";
export type ExportEntry = { id: string; kind: ExportKind; filename: string; at: string; basis: ExportBasis; revision: number; sha256: string; bytes: number; signOff?: ExportSignOff };
export type ExportStorage = Pick<Storage, "getItem" | "setItem">;

export const EXPORT_BASIS: Record<ExportKind, ExportBasis> = {
  "takeoff-summary-csv": "project", "takeoff-summary-xlsx": "project", "takeoff-evidence-csv": "project", "takeoff-evidence-xlsx": "project", "evidence-manifest": "project", "sheet-pdf": "design", "priced-worksheet-csv": "price-books", "priced-worksheet-xlsx": "price-books",
  "architect-dxf": "design", "architect-dwg": "design", "architect-ifc": "design", "architect-xlsx": "design", "architect-geojson": "design", "architect-landxml": "design",
  "electrical-summary-html": "electrical-drafts", "electrical-summary-csv": "electrical-drafts", "electrical-summary-json": "electrical-drafts", "electrical-summary-manifest": "electrical-drafts",
};
export const EXPORT_KIND_LABEL: Record<ExportKind, string> = {
  "takeoff-summary-csv": "Takeoff summary (CSV)", "takeoff-summary-xlsx": "Takeoff summary (XLSX)", "takeoff-evidence-csv": "Takeoff evidence (CSV)", "takeoff-evidence-xlsx": "Takeoff evidence (XLSX)", "evidence-manifest": "Evidence manifest (JSON)",
  "sheet-pdf": "Drawing sheet (PDF)", "priced-worksheet-csv": "Priced worksheet (CSV)", "priced-worksheet-xlsx": "Priced worksheet (XLSX)",
  "architect-dxf": "Architectural design (DXF)", "architect-dwg": "Architectural design (DWG)", "architect-ifc": "Architectural design (IFC)", "architect-xlsx": "AIQS Cost Plan & Engineering Audit (XLSX)", "architect-geojson": "Architectural reference lines (GeoJSON)", "architect-landxml": "Civil alignments and surfaces (LandXML)",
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

/**
 * The record under the log key: the entries (newest first) and the sign-off in force. Unreadable or foreign bytes read as empty. clean is false when
 * anything in the stored bytes had to be dropped, so a writer can keep the original aside before it replaces them.
 */
function loadRecord(raw: string | null, projectId: string): { entries: ExportEntry[]; signOff: ExportSignOff | null; clean: boolean } {
  if (!raw) return { entries: [], signOff: null, clean: true };
  try {
    const parsed = JSON.parse(raw) as { projectId?: unknown; entries?: unknown; signOff?: unknown };
    if (parsed.projectId !== projectId || !Array.isArray(parsed.entries)) throw Error("foreign");
    const entries = parsed.entries.filter(valid);
    const signOff = validSignOff(parsed.signOff) ? parsed.signOff : null;
    return { entries, signOff, clean: entries.length === parsed.entries.length && (parsed.signOff === undefined || signOff !== null) };
  } catch { return { entries: [], signOff: null, clean: false }; }
}

/** Newest first. An unreadable log reads as empty and is never rewritten by a read. */
export function readExportLog(storage: ExportStorage | null, projectId: string): ExportEntry[] {
  try { return loadRecord(storage?.getItem(exportLogKey(projectId)) ?? null, projectId).entries.slice(0, EXPORT_LOG_LIMIT); } catch { return []; }
}

/** The sign-off in force for this project (Q-10), or null. It lives in the export log record, so it needs no storage key of its own. */
export function readSignOff(storage: ExportStorage | null, projectId: string): ExportSignOff | null {
  try { return loadRecord(storage?.getItem(exportLogKey(projectId)) ?? null, projectId).signOff; } catch { return null; }
}

/**
 * Appends an entry. Never throws and never blocks the export: a full or unavailable store means the export is simply not logged, which the
 * caller can see from the false result. An unreadable existing log is kept aside before it is replaced. The sign-off in force is frozen into the entry.
 */
export async function recordExport(storage: ExportStorage | null, projectId: string, input: { kind: ExportKind; filename: string; revision: number; data: BlobPart; at?: string; id?: string }): Promise<boolean> {
  try {
    if (!storage || !Number.isInteger(input.revision)) return false;
    const { sha256, bytes } = await sha256OfBytes(input.data);
    const key = exportLogKey(projectId);
    const raw = storage.getItem(key);
    const { entries, signOff, clean } = loadRecord(raw, projectId);
    if (raw && !clean) storage.setItem(`${key}:recovery:${Date.now()}`, raw);
    const entry: ExportEntry = { id: input.id ?? crypto.randomUUID(), kind: input.kind, filename: input.filename, at: input.at ?? new Date().toISOString(), basis: EXPORT_BASIS[input.kind], revision: input.revision, sha256, bytes, ...(signOff ? { signOff } : {}) };
    storage.setItem(key, JSON.stringify({ projectId, entries: [entry, ...entries].slice(0, EXPORT_LOG_LIMIT), ...(signOff ? { signOff } : {}) }));
    return true;
  } catch { return false; }
}

/** Saves, replaces or (both blank) clears the sign-off. Never throws: a refusal or a failing store comes back as words and the earlier sign-off stays. */
export function saveSignOff(storage: ExportStorage | null, projectId: string, checker: string, limitations: string, revisions: Partial<Record<ExportBasis, number | null>>, now = new Date()): { ok: true; signOff: ExportSignOff | null } | { ok: false; error: string } {
  let tidy: ReturnType<typeof normaliseExportSignOff>;
  try { tidy = normaliseExportSignOff(checker, limitations); }
  catch (error) { return { ok: false, error: error instanceof Error ? error.message : String(error) }; }
  const signOff = tidy ? buildSignOff(tidy, revisions, now) : null;
  const failure = { ok: false as const, error: "The sign-off was not saved: this browser's storage is full or unavailable. The earlier sign-off is unchanged." };
  try {
    if (!storage) return failure;
    const key = exportLogKey(projectId), raw = storage.getItem(key);
    const { entries, clean } = loadRecord(raw, projectId);
    if (raw && !clean) storage.setItem(`${key}:recovery:${Date.now()}`, raw);
    const next = JSON.stringify({ projectId, entries, ...(signOff ? { signOff } : {}) });
    storage.setItem(key, next);
    if (storage.getItem(key) !== next) return failure;
    return { ok: true, signOff };
  } catch { return failure; }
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
