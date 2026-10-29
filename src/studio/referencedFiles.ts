/**
 * I-10: the files a project refers to, whether each is still stored and intact, and what depends on it.
 *
 * A project keeps its original drawings (plans) and photos on this device, outside the project record; the record refers to them by id and
 * SHA-256. Measurements, annotations, the drawing register and supporting documents all depend on a particular original. This lists every
 * referenced original with its status (stored and matching its recorded identity, missing, not matching, or unreadable) and everything that
 * depends on it, so a missing file is known before the project is handed over, instead of the first one stopping a backup half-way.
 * The checks are the ones a backup applies to each original (projectBackup.ts), so a file reported present here is one a backup will accept.
 * "Matching its recorded identity" includes the bytes: they are hashed here and the digest must equal the stored record's SHA-256 and, when
 * the project records one, the project's (review finding 5, 2026-10-29: comparing the recorded fields alone let replaced bytes pass).
 */
import type { FencingJob } from "./domain.ts";
import type { ProjectStoredPlanContent } from "./documentContract.ts";
import type { StoredPhotoContent } from "./evidence.ts";

export type ReferencedFilePorts = {
  plan(projectId: string, expected: FencingJob["documents"][number]): Promise<ProjectStoredPlanContent | null>;
  photo(projectId: string, id: string, expected: FencingJob["photos"][number]): Promise<StoredPhotoContent | null>;
};
export type ReferenceStatus = "present" | "missing" | "mismatch" | "unreadable";
export type ReferencedFile = { kind: "plan" | "photo"; id: string; name: string; status: ReferenceStatus; usedBy: string[] };
export type ReferencedFilesReport = { projectId: string; entries: ReferencedFile[]; missing: ReferencedFile[]; summary: string };

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
/** SHA-256 of the stored bytes. Without secure hashing it throws, so the file is reported unreadable, never present on a guess. */
async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  if (!globalThis.crypto?.subtle) throw Error("SHA-256 is unavailable in this browser.");
  return [...new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", bytes))].map((n) => n.toString(16).padStart(2, "0")).join("");
}
/** The bytes hash to the stored record's SHA-256 and, when the project records one, to the project's. */
const bytesMatch = async (bytes: ArrayBuffer, stored: string, recorded: string | null) => {
  const actual = await sha256Hex(bytes);
  return actual === stored && (recorded === null || actual === recorded);
};
const problem = (f: ReferencedFile) => `${f.name} ${f.status === "missing" ? "is missing" : f.status === "mismatch" ? "does not match its recorded identity" : "could not be read"}`;

function planUsers(job: FencingJob, id: string): string[] {
  const runs = job.runs.filter((r) => r.sourceRef?.documentId === id).length;
  const gates = job.gates.filter((g) => (g as { sourceRef?: { documentId: string } | null }).sourceRef?.documentId === id).length;
  const notes = (job.annotations ?? []).filter((a) => a.documentId === id).length;
  const register = (job.sourceDrawingRegister?.drawings ?? []).flatMap((d) => d.revisions.filter((r) => r.documentId === id)
    .map((r) => `drawing register: ${[d.drawingNumber, d.title].filter(Boolean).join(" ")}${r.revisionLabel ? ` rev ${r.revisionLabel}` : ""}`));
  const supporting = (job.supportingDocumentRegister?.entries ?? []).filter((e) => e.documentId === id).map((e) => `supporting document: ${e.title}`);
  return [
    job.activeDocumentId === id && "the open drawing",
    job.documentWorkspaces?.[id] && "its saved workspace (scale and view)",
    runs > 0 && plural(runs, "measured run"),
    gates > 0 && plural(gates, "gate"),
    notes > 0 && plural(notes, "annotation"),
    ...register,
    ...supporting,
  ].filter((x): x is string => typeof x === "string");
}

function photoUsers(job: FencingJob, id: string): string[] {
  const runs = job.runs.filter((r) => (r.photoIds ?? []).includes(id)).length;
  const gates = job.gates.filter((g) => ((g as { photoIds?: string[] }).photoIds ?? []).includes(id)).length;
  return [runs > 0 && plural(runs, "measured run"), gates > 0 && plural(gates, "gate")].filter((x): x is string => typeof x === "string");
}

export async function checkReferencedFiles(job: FencingJob, ports: ReferencedFilePorts): Promise<ReferencedFilesReport> {
  const entries: ReferencedFile[] = [];
  for (const doc of job.documents.filter((d) => d.source !== "sample")) {
    let status: ReferenceStatus;
    try {
      const content = await ports.plan(job.id, doc);
      status = !content ? "missing"
        : content.projectId !== job.id || content.documentId !== doc.id || content.name !== doc.name || content.kind !== doc.kind
          || (doc.sha256 !== null && content.sha256 !== doc.sha256) || !(content.bytes instanceof ArrayBuffer) || content.sizeBytes !== content.bytes.byteLength
          || !(await bytesMatch(content.bytes, content.sha256, doc.sha256))
          ? "mismatch" : "present";
    } catch { status = "unreadable"; }
    entries.push({ kind: "plan", id: doc.id, name: doc.name, status, usedBy: planUsers(job, doc.id) });
  }
  for (const photo of job.photos) {
    let status: ReferenceStatus;
    try {
      const content = await ports.photo(job.id, photo.id, photo);
      status = !content ? "missing"
        : content.projectId !== job.id || content.id !== photo.id || (photo.sha256 !== null && content.sha256 !== photo.sha256)
          || !(content.bytes instanceof ArrayBuffer) || !(await bytesMatch(content.bytes, content.sha256, photo.sha256))
          ? "mismatch" : "present";
    } catch { status = "unreadable"; }
    entries.push({ kind: "photo", id: photo.id, name: photo.name, status, usedBy: photoUsers(job, photo.id) });
  }
  const missing = entries.filter((e) => e.status !== "present");
  const summary = !entries.length ? "This project refers to no original files yet."
    : missing.length ? `${missing.length} of ${plural(entries.length, "referenced file")} cannot be used: ${missing.map(problem).join("; ")}.`
      : entries.length === 1 ? "The 1 referenced file is stored on this device and matches its recorded identity."
        : `All ${entries.length} referenced files are stored on this device and match their recorded identity.`;
  return { projectId: job.id, entries, missing, summary };
}

/** The refusal shown when a backup is asked for while referenced files cannot be used: every one of them, not only the first. */
export function missingFilesSentence(report: ReferencedFilesReport): string {
  const them = report.missing.length === 1 ? "it" : "them";
  return `${plural(report.missing.length, "referenced file")} cannot be used: ${report.missing.map(problem).join("; ")}. Nothing was saved. Restore ${them} from a backup that holds ${them}, or remove what depends on ${them}.`;
}
