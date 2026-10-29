// I-10: every original file a project refers to is listed with its status and what depends on it, and missing files are reported
// together before a backup package is saved.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createDefaultJob, type FencingJob } from "./domain.ts";
import { checkReferencedFiles, missingFilesSentence, type ReferencedFilePorts } from "./referencedFiles.ts";

const sha = (n: number) => n.toString(16).padStart(64, "0");
function job(): FencingJob {
  const j = structuredClone(createDefaultJob()) as FencingJob;
  j.documents = [
    { id: "doc-a", name: "Ground plan.pdf", kind: "pdf", importedAt: "2026-10-29T00:00:00.000Z", pageCount: 2, sha256: sha(1), source: "web" },
    { id: "doc-b", name: "Survey.svg", kind: "svg", importedAt: "2026-10-29T00:00:00.000Z", pageCount: 1, sha256: sha(2), source: "web" },
    { id: "doc-sample", name: "Sample plan.pdf", kind: "pdf", importedAt: "2026-10-29T00:00:00.000Z", pageCount: 1, sha256: sha(3), source: "sample" },
  ] as FencingJob["documents"];
  return j;
}
const presentPlan = (projectId: string, d: FencingJob["documents"][number]) => ({ projectId, documentId: d.id, name: d.name, kind: d.kind, sha256: d.sha256, mimeType: "application/pdf", sizeBytes: 4, bytes: new ArrayBuffer(4), importedAt: d.importedAt });
const ports = (overrides: Partial<Record<string, "missing" | "mismatch">> = {}): ReferencedFilePorts => ({
  plan: async (projectId, d) => overrides[d.id] === "missing" ? null : overrides[d.id] === "mismatch" ? { ...presentPlan(projectId, d), sha256: sha(99) } as never : presentPlan(projectId, d) as never,
  photo: async (projectId, id) => overrides[id] === "missing" ? null : ({ projectId, id, name: id, mimeType: "image/jpeg", sha256: sha(7), sizeBytes: 4, bytes: new ArrayBuffer(4) }) as never,
});

test("every referenced original is listed with its status; sample drawings are not project files", async () => {
  const report = await checkReferencedFiles(job(), ports());
  assert.deepEqual(report.entries.map((e) => [e.id, e.kind, e.status]), [["doc-a", "plan", "present"], ["doc-b", "plan", "present"]]);
  assert.equal(report.missing.length, 0);
  assert.equal(report.summary, "All 2 referenced files are stored on this device and match their recorded identity.");
});

test("a missing original and one whose stored bytes no longer match are both reported, by name, together", async () => {
  const report = await checkReferencedFiles(job(), ports({ "doc-a": "missing", "doc-b": "mismatch" }));
  assert.deepEqual(report.entries.map((e) => e.status), ["missing", "mismatch"]);
  assert.equal(report.missing.length, 2);
  assert.equal(report.summary, "2 of 2 referenced files cannot be used: Ground plan.pdf is missing; Survey.svg does not match its recorded identity.");
  assert.equal(missingFilesSentence(report), "2 referenced files cannot be used: Ground plan.pdf is missing; Survey.svg does not match its recorded identity. Nothing was saved. Restore them from a backup that holds them, or remove what depends on them.");
});

test("what depends on each file is named: runs, gates, annotations, the drawing register, supporting documents, the open drawing and its workspace", async () => {
  const j = job();
  const ref = { documentId: "doc-a", sourceSha256: sha(1) };
  j.runs = [{ sourceRef: ref }, { sourceRef: ref }, { sourceRef: null }] as never;
  j.gates = [{ sourceRef: ref }] as never;
  j.annotations = [{ documentId: "doc-a" }, { documentId: "doc-b" }, { documentId: "doc-a" }] as never;
  j.sourceDrawingRegister = { drawings: [{ id: "dr-1", title: "Ground floor", drawingNumber: "A-101", discipline: null, currentDocumentId: "doc-a",
    revisions: [{ documentId: "doc-a", sourceSha256: sha(1), revisionLabel: "B", issueDateText: null, metadataConfirmed: true, supersedesDocumentId: null }] }] } as never;
  j.supportingDocumentRegister = { entries: [{ id: "s-1", documentId: "doc-b", sourceSha256: sha(2), type: "survey", title: "Boundary survey" }], requirements: [] } as never;
  j.activeDocumentId = "doc-a";
  j.documentWorkspaces = { "doc-a": { documentId: "doc-a" } } as never;
  const report = await checkReferencedFiles(j, ports());
  assert.deepEqual(report.entries[0].usedBy, ["the open drawing", "its saved workspace (scale and view)", "2 measured runs", "1 gate", "2 annotations", "drawing register: A-101 Ground floor rev B"]);
  assert.deepEqual(report.entries[1].usedBy, ["1 annotation", "supporting document: Boundary survey"]);
});

test("photos are referenced files too, with the runs and gates that cite them", async () => {
  const j = job();
  j.documents = [];
  j.photos = [{ id: "photo-1", revision: 1, name: "Gate post.jpg", mimeType: "image/jpeg", sizeBytes: 4, sha256: sha(7), order: 0 }] as never;
  j.runs = [{ sourceRef: null, photoIds: ["photo-1"] }] as never;
  const missing = await checkReferencedFiles(j, ports({ "photo-1": "missing" }));
  assert.deepEqual(missing.entries.map((e) => [e.kind, e.name, e.status, e.usedBy]), [["photo", "Gate post.jpg", "missing", ["1 measured run"]]]);
});

test("a store that cannot be read is reported as unreadable, not as present", async () => {
  const report = await checkReferencedFiles(job(), { plan: async () => { throw Error("blocked"); }, photo: async () => null });
  assert.deepEqual(report.entries.map((e) => e.status), ["unreadable", "unreadable"]);
  assert.equal(report.missing.length, 2);
});

test("the Backups dialog shows the check, and saving a backup runs it first and names every missing file", () => {
  const backups = readFileSync(new URL("./ProjectBackups.tsx", import.meta.url), "utf8");
  assert.match(backups, /<ReferencedFiles job=\{job\} report=\{referenceReport\} onCheck=\{\(\) => void recheck\(job\.id\)\} \/>/);
  assert.match(backups, /const report = await checkReferencedFiles\(state\.job, referencePorts\(\)\);\s*if \(report\.missing\.length\) throw Error\(missingFilesSentence\(report\)\);/);
});

test("one referenced file reads as one: 'The referenced file is stored ... and matches its recorded identity'", async () => {
  const j = job();
  j.documents = j.documents.slice(0, 1);
  const report = await checkReferencedFiles(j, ports());
  assert.equal(report.summary, "The 1 referenced file is stored on this device and matches its recorded identity.");
  const one = await checkReferencedFiles(j, ports({ "doc-a": "missing" }));
  assert.equal(one.summary, "1 of 1 referenced file cannot be used: Ground plan.pdf is missing.");
  assert.equal(missingFilesSentence(one), "1 referenced file cannot be used: Ground plan.pdf is missing. Nothing was saved. Restore it from a backup that holds it, or remove what depends on it.");
});
