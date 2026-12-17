import { z } from "zod";
import { fencingJobSchema, type DocumentRevision, type FencingJob } from "./domain.ts";
import { validateProject } from "./architect/model.ts";
import { bomStateEnvelopeSchema } from "./bomState.ts";
import { componentInventorySchema } from "./construction/inventory.ts";
import { projectMaterialsSchema } from "./construction/projectMaterials.ts";
import { takeoffSchema } from "./construction/altitudeTakeoff.ts";
import { trialSchema } from "./construction/connectionTrial.ts";
import { loadFencingRecipeSet } from "./fencingRecipePersistence.ts";
import { inspectPlanBytes } from "./documents.ts";
import { verifyPhotoContent, type StoredPhotoContent } from "./evidence.ts";
import { MAX_PLAN_PAGES, type ProjectStoredPlanContent } from "./documentContract.ts";
import { validateJobSheetMetadata } from "./sheetLifecycle.ts";
import { parseIndustryDraftLibrary } from "./industries/draftStorage.ts";
import { parsePriceBookLibrary } from "./pricing/priceBooks.ts";
import { parseReferencePriceSheet } from "./pricing/referencePriceSheet.ts";
import { MODEL_VIEW_RECORD_MAX_CHARS, modelViewRecordKey, parseStoredModelViewRecord, type ModelViewSnapshot } from "./modelViewSnapshot.ts";
import { validateBackedUpModelIssues } from "./modelIssues.ts";
import { validateBackedUpFederation } from "./modelFederation.ts";
import { validateBackedUpPresentScenes } from "./presentMode.ts";
import { validateBackedUpCollaborationPins } from "./collaborationPins.ts";
import { validateBackedUpScaleZones } from "./scaleZones.ts";
import { validateBackedUpBcfIssues } from "./architect/bcfExchange.ts";
import { validateBackedUpSiteSurvey } from "./architect/siteSurvey.ts";
import { validateBackedUpProjectMemory } from "./assistant/contextLogStore.ts";
import { validateBackedUpScopeChecklist } from "./scopeChecklist.ts";

export const BACKUP_FORMAT = "xray.workspace-backup/v4";
export const BACKUP_PREVIOUS_FORMAT = "xray.workspace-backup/v3";
export const BACKUP_PREVIOUS_V2_FORMAT = "xray.workspace-backup/v2";
export const BACKUP_LEGACY_FORMAT = "xray.workspace-backup/v1";
export const isRestorableBackupFormat = (format: string) => format === BACKUP_FORMAT || format === BACKUP_PREVIOUS_FORMAT || format === BACKUP_PREVIOUS_V2_FORMAT;
export const MAX_BACKUP_BYTES = 200 * 1024 * 1024;
/**
 * What a backup does not carry, in the person's words. Measured by restoring a full project into a fresh browser profile
 * (B-09, proof/growth/2026-10-29-b09-complete-restore); projectBackup.test.ts names every family left behind.
 */
export const BACKUP_EXCLUSIONS = [
  "Assistant conversations, tool history, task records, attached files and context notes (they stay on this device)",
  "Separate construction-runtime jobs and their history",
  "Saved site models",
  "Framing defaults (set them again after restoring)",
  "The workspace colour, panel layout and the last screen shown",
  "3D view display settings (section cuts and hidden layers)",
  "Source-model location notes and appearance settings",
  "Project reference rates, unless you choose to restore them in the restore review",
  "Unsaved form edits, the design's undo history, accounts and credentials",
] as const;
const text = z.string().min(1).max(300);
const raw = z.string().max(30 * 1024 * 1024).nullable();
export const backupRecordsSchema = z.object({
  architecture: raw, bom: raw, components: raw, recipes: raw,
  sourceTakeoff: raw, connectionReview: raw, materials: raw, referenceRates: raw,
  sheetMetadata: raw.optional(), priceBooks: raw.optional(), industryDrafts: raw.optional(), modelViews: raw.optional(), modelIssues: raw.optional(),
  /** The saved model alignment (hashes and names, no model bytes). Optional in v4: a v4 package written before it was backed up stays valid. */
  modelFederation: raw.optional(),
  /** Saved Present Mode camera scenes and time-of-day presets. Optional in v4 so earlier v4 packages stay valid. */
  presentScenes: raw.optional(),
  /** Mid-drawing 2D & 3D collaboration approval tags and review threads. Optional in v4 so earlier v4 packages stay valid. */
  collaborationPins: raw.optional(),
  /** Design-review BCF 2.1 topics, comments and viewpoints (xray:architect:bcf:v1:<id>). Optional in v4 so earlier v4 packages stay valid. */
  bcfIssues: raw.optional(),
  /** Surveyed lot boundary, 1 m AHD contours, TPZ, easements and covenant caps (xray:architect:site-survey:v1:<id>). Optional in v4. */
  siteSurvey: raw.optional(),
  /** Editable per-project memory notes ("What X-Ray remembers", xray-assistant-context-v1 profile). Optional in v4. */
  projectMemory: raw.optional(),
  /** Scope completeness checklist jobType & N/A trade overrides (xray:scope-checklist:v1:<id>). Optional in v4. */
  scopeChecklist: raw.optional(),
}).strict();
export type BackupRecords = z.infer<typeof backupRecordsSchema>;
const assetSchema = z.object({
  id: text, projectId: text.optional(), kind: z.enum(["plan", "photo"]), name: text, mimeType: text,
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  bytesBase64: z.string().min(4).max(Math.ceil(100 * 1024 * 1024 / 3) * 4),
}).strict();
const payloadSchema = z.object({
  format: z.enum([BACKUP_FORMAT, BACKUP_PREVIOUS_FORMAT, BACKUP_PREVIOUS_V2_FORMAT, BACKUP_LEGACY_FORMAT]), createdAt: z.string().datetime({ offset: true }),
  name: z.string().trim().min(1).max(120), job: fencingJobSchema,
  records: backupRecordsSchema, assets: z.array(assetSchema).max(2000),
}).strict();
export type ProjectBackup = z.infer<typeof payloadSchema>;
export type BackupAsset = z.infer<typeof assetSchema>;
export const emptyBackupRecords = (): BackupRecords => ({
  architecture: null, bom: null, components: null, recipes: null,
  sourceTakeoff: null, connectionReview: null, materials: null, referenceRates: null,
  sheetMetadata: null, priceBooks: null, industryDrafts: null, modelViews: null, modelIssues: null, modelFederation: null,
});

export type BackedUpModelView = Readonly<{ key: string; raw: string; snapshot: ModelViewSnapshot }>;
/** Decode and recheck the view list against the package project's current document identities. */
export function backedUpModelViewRecords(raw: string | null | undefined, job: FencingJob): BackedUpModelView[] {
  if (raw == null) return [];
  let values: unknown;
  try { values = JSON.parse(raw); } catch { throw Error("Recorded model views are not valid JSON."); }
  if (!Array.isArray(values) || values.length > job.documents.length || !values.every(value => typeof value === "string"))
    throw Error("Recorded model views must be a bounded list of saved drawing records.");
  const seen = new Set<string>(), result: BackedUpModelView[] = [];
  for (const serialized of values as string[]) {
    if (serialized.length > MODEL_VIEW_RECORD_MAX_CHARS) throw Error("A recorded model view exceeds its storage limit.");
    let identity: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(serialized);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw Error("not an object");
      identity = parsed as Record<string, unknown>;
    } catch { throw Error("A recorded model view is unreadable."); }
    const document = job.documents.find(item => item.id === identity.documentId && item.sha256 === identity.sourceSha256);
    if (!document || !document.sha256) throw Error("A recorded model view does not match a source drawing in this project.");
    const snapshot = parseStoredModelViewRecord(serialized, job.id, document.id, document.sha256);
    if (!snapshot) throw Error("A recorded model view is invalid or belongs to a different project or source.");
    const key = modelViewRecordKey(job.id, document.id, document.sha256);
    if (seen.has(key)) throw Error("A backup contains a duplicate recorded view for one drawing.");
    seen.add(key); result.push({ key, raw: serialized, snapshot });
  }
  return result;
}
export function backupPhotos(job: FencingJob): FencingJob["photos"] {
  const photos = new Map<string, FencingJob["photos"][number]>();
  for (const photo of [...job.photos, ...Object.values(job.documentWorkspaces ?? {}).flatMap(w => w.photos)]) {
    const previous = photos.get(photo.id);
    if (previous && (previous.sha256 !== photo.sha256 || previous.name !== photo.name ||
      previous.sizeBytes !== photo.sizeBytes || previous.mimeType !== photo.mimeType))
      throw Error("A photo identity refers to conflicting originals across document workspaces.");
    photos.set(photo.id, photo);
  }
  return [...photos.values()];
}
export async function backupDigest(value: string | ArrayBuffer): Promise<string> {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map(n => n.toString(16).padStart(2, "0")).join("");
}
export function encodeBackupBytes(bytes: ArrayBuffer): string {
  const array = new Uint8Array(bytes);
  let binary = "";
  for (let offset = 0; offset < array.length; offset += 16384)
    binary += String.fromCharCode(...array.subarray(offset, offset + 16384));
  return btoa(binary);
}
function decodeBackupAlphabet(value: string): Uint8Array<ArrayBuffer> {
  if (value.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value))
    throw Error("Original file contains invalid base64.");
  const bufferApi = (globalThis as { Buffer?: { from(value: string, encoding: "base64"): Uint8Array } }).Buffer;
  if (bufferApi) return new Uint8Array(bufferApi.from(value, "base64"));
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}
export function decodeBackupBytes(value: string): ArrayBuffer {
  const bytes = decodeBackupAlphabet(value);
  if (encodeBackupBytes(bytes.buffer) !== value) throw Error("Original file encoding is not canonical.");
  return bytes.buffer;
}
function sameId(actual: string, expected: string, label: string) {
  if (actual !== expected) throw Error(`${label} belongs to a different project.`);
}
export async function validateBackupRecords(records: BackupRecords, jobId: string) {
  const parse = (s: string) => JSON.parse(s);
  if (records.industryDrafts != null) parseIndustryDraftLibrary(records.industryDrafts, jobId);
  if (records.architecture !== null) sameId(validateProject(parse(records.architecture)).id, jobId, "Design");
  if (records.bom !== null) sameId(bomStateEnvelopeSchema.parse(parse(records.bom)).jobId, jobId, "BOM");
  if (records.components !== null) {
    const inventory = componentInventorySchema.parse(parse(records.components));
    sameId(inventory.projectId, jobId, "Component inventory");
  }
  if (records.materials !== null) sameId(projectMaterialsSchema.parse(parse(records.materials)).projectId, jobId, "Materials");
  if (records.sourceTakeoff !== null) sameId(takeoffSchema.parse(parse(records.sourceTakeoff)).projectId, jobId, "Takeoff");
  if (records.connectionReview !== null) sameId(trialSchema.parse(parse(records.connectionReview)).projectId, jobId, "Connection review");
  if (records.recipes !== null) {
    const result = await loadFencingRecipeSet(jobId, { getItem: () => records.recipes, setItem: () => { throw Error("Read only"); } });
    if (!result.ok) throw Error(`Saved recipes failed verification (${result.reason}).`);
  }
  if (records.referenceRates !== null) parseReferencePriceSheet(records.referenceRates);
  if (records.modelIssues !== null && records.modelIssues !== undefined) validateBackedUpModelIssues(records.modelIssues, jobId);
  validateBackedUpFederation(records.modelFederation, jobId);
  validateBackedUpPresentScenes(records.presentScenes, jobId);
  validateBackedUpCollaborationPins(records.collaborationPins, jobId);
  validateBackedUpBcfIssues(records.bcfIssues, jobId);
  validateBackedUpSiteSurvey(records.siteSurvey, jobId);
  validateBackedUpProjectMemory(records.projectMemory, jobId);
  validateBackedUpScopeChecklist(records.scopeChecklist);
}
export async function validateProjectBackup(input: unknown): Promise<ProjectBackup> {
  const value = payloadSchema.parse(input);
  if (value.format === BACKUP_LEGACY_FORMAT && (value.records.sheetMetadata !== undefined || value.records.priceBooks !== undefined || value.records.industryDrafts !== undefined || value.records.modelViews !== undefined || value.records.modelIssues !== undefined))
    throw Error("Sheet, price book, industry draft, model view and issue records require backup format v2 or later.");
  if (value.format === BACKUP_PREVIOUS_V2_FORMAT && (value.records.modelViews !== undefined || value.records.modelIssues !== undefined))
    throw Error("Recorded model views require backup format v3 or later.");
  if (value.format === BACKUP_PREVIOUS_FORMAT && value.records.modelViews === undefined)
    throw Error("Backup format v3 must explicitly contain its recorded model view list.");
  if (value.format === BACKUP_PREVIOUS_FORMAT && value.records.modelIssues !== undefined)
    throw Error("Model issues require backup format v4.");
  if (value.format === BACKUP_FORMAT && value.records.modelViews === undefined)
    throw Error("Backup format v4 must explicitly contain its recorded model view list.");
  if (value.format === BACKUP_FORMAT && value.records.modelIssues === undefined)
    throw Error("Backup format v4 must explicitly contain its model issue records.");
  if (value.format !== BACKUP_FORMAT && value.records.modelIssues !== undefined)
    throw Error("Model issues require backup format v4.");
  if (value.format !== BACKUP_FORMAT && value.records.modelFederation !== undefined)
    throw Error("The saved model alignment requires backup format v4.");
  if (value.format !== BACKUP_FORMAT && value.records.presentScenes !== undefined)
    throw Error("Saved Present Mode scenes require backup format v4.");
  if (value.format !== BACKUP_FORMAT && value.records.collaborationPins !== undefined)
    throw Error("Approval tags require backup format v4.");
  if (value.format !== BACKUP_FORMAT && value.records.bcfIssues !== undefined)
    throw Error("BCF design-review topics require backup format v4.");
  if (value.format !== BACKUP_FORMAT && value.records.siteSurvey !== undefined)
    throw Error("Site survey boundaries and covenant rules require backup format v4.");
  if (value.format !== BACKUP_FORMAT && value.records.projectMemory !== undefined)
    throw Error("Project memory notes require backup format v4.");
  if (value.format !== BACKUP_FORMAT && value.records.scopeChecklist !== undefined)
    throw Error("Scope checklist decisions require backup format v4.");
  await validateBackupRecords(value.records, value.job.id);
  validateBackedUpScaleZones(value.job.calibrations, value.job.documents);
  for (const workspace of Object.values(value.job.documentWorkspaces ?? {})) {
    validateBackedUpScaleZones(workspace.calibrations, value.job.documents);
  }
  if (value.records.modelViews !== null && value.records.modelViews !== undefined)
    backedUpModelViewRecords(value.records.modelViews, value.job);
  validateJobSheetMetadata(value.records.sheetMetadata ?? null, value.job);
  if (value.records.priceBooks != null) parsePriceBookLibrary(value.records.priceBooks, value.job.id);
  const originals = value.job.documents.filter(d => d.source !== "sample");
  const photos = backupPhotos(value.job);
  if (new Set(value.assets.map(a => `${a.projectId ?? value.job.id}:${a.kind}:${a.id}`)).size !== value.assets.length)
    throw Error("Duplicate original file identities.");
  if (value.assets.length !== originals.length + photos.length)
    throw Error("Backup must include exactly every referenced original plan and photo.");
  for (const asset of value.assets) {
    if (asset.projectId !== undefined && asset.projectId !== value.job.id)
      throw Error("An original file is assigned to a different project than the backup.");
    const bytes = decodeBackupAlphabet(asset.bytesBase64).buffer;
    if (asset.kind === "plan") {
      const document = originals.find(d => d.id === asset.id);
      if (!document || !["pdf", "dxf", "svg", "dwg"].includes(document.kind)) throw Error("Unreferenced or unsupported original plan.");
      if (asset.name !== document.name) throw Error("Original plan name does not match its document.");
      const inspected = await inspectPlanBytes({ name: asset.name, bytes: new Uint8Array(bytes), source: "web" });
      if (inspected.revision.pageCount !== null && inspected.revision.pageCount > MAX_PLAN_PAGES)
        throw Error(`Original plan “${asset.name}” exceeds the ${MAX_PLAN_PAGES}-page storage limit.`);
      if (inspected.binary.sha256 !== asset.sha256 || asset.sha256 !== document.sha256 ||
        inspected.binary.kind !== document.kind || inspected.binary.mimeType !== asset.mimeType || inspected.revision.pageCount !== document.pageCount)
        throw Error(`Original plan “${asset.name}” failed metadata or SHA-256 verification.`);
    } else {
      const photo = photos.find(p => p.id === asset.id);
      if (!photo) throw Error("Unreferenced original photo.");
      const result = await verifyPhotoContent({ id: asset.id, name: asset.name,
        mimeType: asset.mimeType as StoredPhotoContent["mimeType"], sha256: asset.sha256, bytes }, photo);
      if (result.status !== "ready") throw Error(result.message);
    }
  }
  // Material evidence may reference an original removed from the main document set.
  // Reject incomplete packages instead of silently calling them recoverable.
  if (value.records.materials !== null) {
    const materials = projectMaterialsSchema.parse(JSON.parse(value.records.materials));
    for (const source of materials.sources)
      if (!originals.some(d => d.sha256 === source.sha256))
        throw Error(`Material source “${source.name}” is missing from the project plans. Import that original before backing up.`);
  }
  return value;
}
/**
 * Q-12: why a file opened through Import backup was refused, in the person's words. The parser's own sentence ("Unexpected token
 * ...", a schema path) is never shown; a refusal that is already a plain sentence (the size limit, an older format) is kept.
 */
export function backupImportProblem(error: unknown): string {
  const tail = "Nothing was imported and your backups are unchanged.";
  if (error instanceof SyntaxError) return `This file is not an X-Ray backup package (it is not a backup file). ${tail}`;
  if (error instanceof Error && (error.name === "ZodError" || /^\s*\[\s*\{/.test(error.message)))
    return `This file is not an X-Ray backup package X-Ray can read (it does not match the backup format). ${tail}`;
  if (error instanceof Error && error.message.trim()) return error.message;
  return `The file could not be read as a backup. ${tail}`;
}
export async function parseProjectBackup(serialized: string): Promise<ProjectBackup> {
  if (serialized.length > MAX_BACKUP_BYTES || new Blob([serialized]).size > MAX_BACKUP_BYTES) throw Error("Backup exceeds the 200 MB package limit.");
  return validateProjectBackup(JSON.parse(serialized));
}
export function backupContents(value: ProjectBackup) {
  return { plans: value.assets.filter(a => a.kind === "plan").length,
    photos: value.assets.filter(a => a.kind === "photo").length,
    records: Object.entries(value.records).filter(([, v]) => v != null).map(([key]) => key),
    jobRevision: value.job.revision, jobName: value.job.name };
}
export type BackupCapturePort = {
  records(jobId: string, job: FencingJob): Promise<BackupRecords>;
  plan(projectId: string, expectedDocumentRevision: DocumentRevision): Promise<ProjectStoredPlanContent | null>;
  photo(projectId: string, id: string, expected: FencingJob["photos"][number]): Promise<StoredPhotoContent | null>;
  currentJob(): FencingJob;
};
export async function captureProjectBackup(job: FencingJob, name: string, port: BackupCapturePort): Promise<ProjectBackup> {
  const jobText = JSON.stringify(job), capturedJob = fencingJobSchema.parse(JSON.parse(jobText));
  const records = structuredClone(await port.records(capturedJob.id, capturedJob));
  const assets: BackupAsset[] = [];
  let total = jobText.length + JSON.stringify(records).length;
  for (const doc of capturedJob.documents.filter(d => d.source !== "sample")) {
    const content = await port.plan(capturedJob.id, doc);
    if (!content) throw Error(`Original plan “${doc.name}” is missing. No backup was saved.`);
    if (content.projectId !== capturedJob.id || content.documentId !== doc.id || content.name !== doc.name ||
      content.kind !== doc.kind || (doc.sha256 !== null && content.sha256 !== doc.sha256) ||
      !(content.bytes instanceof ArrayBuffer) || content.sizeBytes !== content.bytes.byteLength)
      throw Error(`Original plan “${doc.name}” failed metadata or identity verification. No backup was saved.`);
    total += Math.ceil(content.bytes.byteLength / 3) * 4;
    if (total > MAX_BACKUP_BYTES) throw Error("Backup exceeds the 200 MB package limit.");
    assets.push({ id: doc.id, kind: "plan", name: content.name, mimeType: content.mimeType,
      sha256: content.sha256, bytesBase64: encodeBackupBytes(content.bytes) });
  }
  for (const photo of backupPhotos(capturedJob)) {
    const content = await port.photo(capturedJob.id, photo.id, photo);
    if (!content) throw Error(`Original photo “${photo.name}” is missing. No backup was saved.`);
    if (content.projectId !== capturedJob.id || content.id !== photo.id)
      throw Error(`Original photo “${photo.name}” failed project identity verification. No backup was saved.`);
    total += Math.ceil(content.bytes.byteLength / 3) * 4;
    if (total > MAX_BACKUP_BYTES) throw Error("Backup exceeds the 200 MB package limit.");
    assets.push({ id: photo.id, projectId: capturedJob.id, kind: "photo", name: content.name, mimeType: content.mimeType,
      sha256: content.sha256, bytesBase64: encodeBackupBytes(content.bytes) });
  }
  const result = await validateProjectBackup({ format: BACKUP_FORMAT, name, job: capturedJob,
    createdAt: new Date().toISOString(), records, assets });
  // Re-read originals as well as module records: an unchanged job can still refer
  // to bytes removed or replaced by another window during asynchronous capture.
  // These checks detect observed races; they are not an exclusive write lease.
  for (const asset of result.assets) {
    const planRevision = asset.kind === "plan" ? capturedJob.documents.find(d => d.id === asset.id) : undefined;
    const photoRevision = asset.kind === "photo" ? backupPhotos(capturedJob).find(photo => photo.id === asset.id) : undefined;
    if (asset.kind === "plan" && !planRevision) throw Error("A captured plan revision disappeared while the backup was being prepared.");
    if (asset.kind === "photo" && !photoRevision) throw Error("A captured photo revision disappeared while the backup was being prepared.");
    const content = asset.kind === "plan" ? await port.plan(capturedJob.id, planRevision!) : await port.photo(capturedJob.id, asset.id, photoRevision!);
    const plan = asset.kind === "plan" ? content as ProjectStoredPlanContent | null : null;
    const photo = asset.kind === "photo" ? content as StoredPhotoContent | null : null;
    if (!content || !(content.bytes instanceof ArrayBuffer) || content.name !== asset.name ||
      content.mimeType !== asset.mimeType || content.sha256 !== asset.sha256 ||
      (plan && (plan.projectId !== capturedJob.id || plan.documentId !== asset.id || plan.name !== asset.name ||
        plan.kind !== planRevision!.kind || plan.sizeBytes !== plan.bytes.byteLength)) ||
      (photo && (photo.projectId !== capturedJob.id || photo.id !== asset.id)) || await backupDigest(content.bytes) !== asset.sha256)
      throw Error("Project originals changed while the backup was being prepared. Save again to capture a consistent version.");
  }
  const finalRecords = await port.records(capturedJob.id, capturedJob);
  // Read the live job after the final await, not before it: a late completed
  // import/edit must not escape the consistency check while records are read.
  if (JSON.stringify(port.currentJob()) !== jobText || JSON.stringify(finalRecords) !== JSON.stringify(records))
    throw Error("Project changed while the backup was being prepared. Save again to capture a consistent version.");
  if (new Blob([JSON.stringify(result)]).size > MAX_BACKUP_BYTES) throw Error("Backup exceeds the 200 MB package limit.");
  return result;
}
