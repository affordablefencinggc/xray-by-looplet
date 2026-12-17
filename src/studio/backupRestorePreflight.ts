import { industryDraftKey } from "./industries/draftStorage.ts";
import { fencingJobSchema, parseFencingJob, type DocumentRevision, type FencingJob } from "./domain.ts";
import { FENCING_JOB_STORAGE_KEY, LEGACY_FENCING_JOB_STORAGE_KEY } from "./persistence.ts";
import { architectKey } from "./architect/persistence.ts";
import { bomStorageKey } from "./bomPersistence.ts";
import { inventoryStorageKey } from "./construction/inventoryPersistence.ts";
import { fencingRecipeStorageKey } from "./fencingRecipePersistence.ts";
import { takeoffKey } from "./construction/altitudeTakeoff.ts";
import { trialKey } from "./construction/connectionTrial.ts";
import { MATERIALS_DB } from "./projectMaterialsPersistence.ts";
import { priceBookKey, parsePriceBookLibrary } from "./pricing/priceBooks.ts";
import { referencePriceSheetKey } from "./pricing/referencePriceSheet.ts";
import { sheetLifecycleStorageKey, sheetSourceIdentity, validateJobSheetMetadata } from "./sheetLifecycle.ts";
import { PLAN_CONTENT_DB, PLAN_CONTENT_STORE, MAX_PLAN_BYTES, type ProjectStoredPlanContent } from "./documentContract.ts";
import { PHOTO_CONTENT_DB, PHOTO_CONTENT_STORE, MAX_PHOTO_BYTES, type StoredPhotoContent } from "./evidence.ts";
import { backedUpModelViewRecords, backupDigest, backupPhotos, emptyBackupRecords, parseProjectBackup, validateBackupRecords, type BackupRecords, type ProjectBackup } from "./projectBackup.ts";
import { modelViewRecordKey, parseStoredModelViewRecord } from "./modelViewSnapshot.ts";
import { modelIssueStorageKey } from "./modelIssues.ts";
import { federationStorageKey } from "./modelFederation.ts";
import { bcfIssueStorageKey } from "./architect/bcfExchange.ts";
import { siteSurveyStorageKey } from "./architect/siteSurvey.ts";
import { scopeChecklistStorageKey } from "./scopeChecklist.ts";
import { CONTEXT_LOG_DATABASE, PROFILE_STORE } from "./assistant/contextLogStore.ts";
import { PRESENT_SCENES_DB, PRESENT_SCENES_STORE } from "./presentMode.ts";
import { COLLAB_PINS_DB, COLLAB_PINS_STORE } from "./collaborationPins.ts";
import { readArchitectRawForBackup } from "./architect/architectIdb.ts";
import { readModuleRecordAsync } from "./persistence/moduleIdbCache.ts";

export type BackupRestoreReadPorts = {
  currentJob(): FencingJob;
  readLocal(key: string): string | null | Promise<string | null>;
  readMaterials(jobId: string): Promise<string | null>;
  readPresentScenes?(jobId: string): Promise<string | null>;
  readCollaborationPins?(jobId: string): Promise<string | null>;
  readProjectMemory?(jobId: string): Promise<string | null>;
  plan(projectId: string, expectedDocumentRevision: DocumentRevision): Promise<ProjectStoredPlanContent | null>;
  photo(projectId: string, id: string, expected: FencingJob["photos"][number]): Promise<StoredPhotoContent | null>;
};
export type RestoreImpactAction = "add" | "replace" | "remove" | "unchanged" | "preserve" | "unsupported" | "conflict";
export type RestoreImpactRow = {
  id: string; label: string; storage: "localStorage" | "IndexedDB";
  key: string; database?: string; store?: string;
  scope: "workspace" | "target-project" | "current-project" | "global";
  action: RestoreImpactAction; existing: boolean; incoming: boolean; message: string;
};
export type BackupRestorePreflight = {
  project: { current: { id: string; name: string; revision: number }; target: { id: string; name: string; revision: number }; sameProject: boolean };
  rows: RestoreImpactRow[]; warnings: string[]; blockingIssues: string[];
  fingerprint: string; backupSha256: string; canApply: false;
};
export type BackupRestoreOptions = { expectedFingerprint?: string; restoreReferenceRates?: boolean };
type Target = Omit<RestoreImpactRow, "action" | "existing" | "incoming" | "message"> & {
  record?: keyof BackupRecords; owner?: FencingJob; next?: string | null; policy: "compare" | "preserve" | "unsupported";
  modelViewIdentity?: { projectId: string; documentId: string; sourceSha256: string };
};
type RawRead = { raw: string | null; digest: string | null; error: boolean };
type AssetRead = { present: boolean; digest: string | null; metadata: string | null; error: boolean; currentMismatch: boolean };
type Snapshot = { liveJob: string; raw: Map<string, RawRead>; assets: Map<string, AssetRead> };
const MAX_RECORD_BYTES = 30 * 1024 * 1024;
const local = (key: string) => `localStorage:${key}`;
const assetKey = (kind: "plan" | "photo", id: string, projectId?: string) =>
  `${kind}:${projectId ?? ""}:${id}`;
const describeJob = (job: FencingJob) => ({ id: job.id, name: job.name, revision: job.revision });

/** Explicit record addresses only. No storage enumeration, mutation or restore capability. */
export async function assessBackupRestore(
  backup: ProjectBackup | string, ports: BackupRestoreReadPorts, options: BackupRestoreOptions = {},
): Promise<BackupRestorePreflight> {
  // Always parse the serialized value, including when the caller supplies an already-typed object.
  const serialized = typeof backup === "string" ? backup : JSON.stringify(backup);
  const target = await parseProjectBackup(serialized);
  const current = fencingJobSchema.parse(structuredClone(ports.currentJob()));
  const currentText = JSON.stringify(current), backupSha256 = await backupDigest(serialized);
  const warnings = ["Read-only impact review. No project, original file or saved setting has been changed. Restoration is a separate action and repeats these checks before writing.",
    "This review does not acquire a write lease or create a recovery journal. Repeat it after changes; a stable fingerprint is not permission to apply."];
  const blockingIssues: string[] = [], rows: RestoreImpactRow[] = [], targets = new Map<string, Target>();
  const put = (value: Target) => targets.set(value.id, value);
  put({ id: local(FENCING_JOB_STORAGE_KEY), label: "Active editing project", storage: "localStorage", key: FENCING_JOB_STORAGE_KEY, scope: "workspace", policy: "compare", next: JSON.stringify(target.job) });
  put({ id: local(LEGACY_FENCING_JOB_STORAGE_KEY), label: "Legacy saved project", storage: "localStorage", key: LEGACY_FENCING_JOB_STORAGE_KEY, scope: "workspace", policy: "preserve" });
  function addModules(job: FencingJob, incoming: boolean) {
    const scope = incoming ? "target-project" as const : "current-project" as const;
    const keys: [keyof BackupRecords, string, string][] = [
      ["architecture", "Architectural design", architectKey(job.id)], ["bom", "BOM and review", bomStorageKey(job.id)],
      ["components", "Component inventory", inventoryStorageKey(job.id)], ["recipes", "Saved recipes", fencingRecipeStorageKey(job.id)],
      ["sourceTakeoff", "Source-bound takeoff", takeoffKey(job.id)], ["connectionReview", "Source-bound connection review", trialKey(job.id)],
      ["priceBooks", "Supplier price books and worksheet", priceBookKey(job.id)],
      ["industryDrafts", "Industry drafts", industryDraftKey(job.id)],
      ["modelIssues", "Model review issues", modelIssueStorageKey(job.id)],
      ["modelFederation", "Saved model alignment", federationStorageKey(job.id)],
      ["bcfIssues", "BCF design-review topics", bcfIssueStorageKey(job.id)],
      ["siteSurvey", "Site survey & covenant rules", siteSurveyStorageKey(job.id)],
      ["scopeChecklist", "Scope completeness checklist & N/A decisions", scopeChecklistStorageKey(job.id)],
    ];
    for (const [record, label, key] of keys) put({ id: local(key), label, storage: "localStorage", key, scope, record, owner: job,
      policy: !incoming ? "preserve" : target.records[record] === undefined ? "unsupported" : "compare", next: incoming ? target.records[record] : undefined });
    put({ id: `materials:${job.id}`, label: "Project materials", storage: "IndexedDB", database: MATERIALS_DB, store: "inventories", key: job.id,
      scope, record: "materials", owner: job, policy: incoming ? "compare" : "preserve", next: incoming ? target.records.materials : undefined });
    put({ id: `presentScenes:${job.id}`, label: "Present Mode camera scenes", storage: "IndexedDB", database: PRESENT_SCENES_DB, store: PRESENT_SCENES_STORE, key: job.id,
      scope, record: "presentScenes", owner: job, policy: !incoming ? "preserve" : target.records.presentScenes === undefined ? "unsupported" : "compare", next: incoming ? target.records.presentScenes : undefined });
    put({ id: `collaborationPins:${job.id}`, label: "2D/3D approval tags", storage: "IndexedDB", database: COLLAB_PINS_DB, store: COLLAB_PINS_STORE, key: job.id,
      scope, record: "collaborationPins", owner: job, policy: !incoming ? "preserve" : target.records.collaborationPins === undefined ? "unsupported" : "compare", next: incoming ? target.records.collaborationPins : undefined });
    put({ id: `projectMemory:${job.id}`, label: "Project memory notes", storage: "IndexedDB", database: CONTEXT_LOG_DATABASE, store: PROFILE_STORE, key: job.id,
      scope, record: "projectMemory", owner: job, policy: !incoming ? "preserve" : target.records.projectMemory === undefined ? "unsupported" : "compare", next: incoming ? target.records.projectMemory : undefined });
    for (const doc of job.documents) {
      const identity = sheetSourceIdentity(job.id, doc);
      if (!identity) continue;
      const key = sheetLifecycleStorageKey(identity);
      put({ id: local(key), label: `Sheet organisation: ${doc.name}`, storage: "localStorage", key, scope, record: "sheetMetadata", owner: job, policy: "preserve" });
    }
  }
  addModules(current, false);
  addModules(target.job, true);
  const capturedSheets = target.records.sheetMetadata;
  const sheetValues = new Map(validateJobSheetMetadata(capturedSheets ?? null, target.job).map(value => [sheetLifecycleStorageKey(value.identity), JSON.stringify(value)]));
  // Include known current-only source identities when restoring the same project. A null v2 snapshot means absence.
  for (const entry of targets.values()) if (entry.record === "sheetMetadata" && (current.id === target.job.id || entry.scope === "target-project")) {
    entry.scope = "target-project";
    entry.policy = capturedSheets === undefined ? "unsupported" : "compare";
    entry.next = capturedSheets === undefined ? undefined : sheetValues.get(entry.key) ?? null;
  }
  if (capturedSheets === undefined) warnings.push("This package did not capture sheet organisation. Existing names, order and archive state cannot be reconstructed from it and would need to be explicitly preserved.");
  if (target.records.priceBooks === undefined) warnings.push("This package did not capture supplier price books or its priced worksheet. Those records are unsupported by this package and must not be silently cleared.");
  const viewRecords = new Map(backedUpModelViewRecords(target.records.modelViews, target.job).map(value => [value.key, value.raw]));
  const viewDocuments = new Map<string, { job: FencingJob; document: FencingJob["documents"][number]; targetProject: boolean }>();
  for (const job of current.id === target.job.id ? [current, target.job] : [target.job, current]) for (const document of job.documents) {
    if (!document.sha256) continue;
    const key = modelViewRecordKey(job.id, document.id, document.sha256);
    viewDocuments.set(key, { job, document, targetProject: job.id === target.job.id });
  }
  for (const [key, { job, document, targetProject }] of viewDocuments) {
    const viewKey = modelViewRecordKey(job.id, document.id, document.sha256!);
    const supported = target.records.modelViews !== undefined;
    put({ id: local(viewKey), label: `Recorded model view: ${document.name}`, storage: "localStorage", key: viewKey,
      scope: targetProject ? "target-project" : "current-project", owner: job, modelViewIdentity: { projectId: job.id, documentId: document.id, sourceSha256: document.sha256! },
      policy: !targetProject ? "preserve" : !supported ? "unsupported" : "compare", next: targetProject && supported ? viewRecords.get(viewKey) ?? null : undefined });
  }
  const referenceRatesKey = referencePriceSheetKey(target.job.id);
  put({ id: local(referenceRatesKey), label: "Project reference rates", storage: "localStorage", key: referenceRatesKey, scope: "target-project", record: "referenceRates", owner: target.job,
    policy: options.restoreReferenceRates ? "compare" : "preserve", next: target.records.referenceRates });
  warnings.push(options.restoreReferenceRates ? "Project reference-rate replacement is selected for this impact review. It writes only the snapshot's project address." : "Project reference rates are preserved by default, even when the backup contains different rates.");
  if (target.records.modelViews === undefined) warnings.push("This package did not capture recorded model views. Existing views are unsupported by this package and will be preserved.");
  if (target.records.modelIssues === undefined) warnings.push("This package did not capture model review issues. Existing issues are unsupported by this package and will be preserved.");
  if (target.records.modelFederation === undefined) warnings.push("This package did not capture the saved model alignment. An existing alignment is unsupported by this package and will be preserved.");
  if (target.records.bcfIssues === undefined) warnings.push("This package did not capture BCF design-review topics. Existing topics are unsupported by this package and will be preserved.");
  if (target.records.siteSurvey === undefined) warnings.push("This package did not capture site survey boundaries or covenant rules. Existing survey data is unsupported by this package and will be preserved.");
  if (target.records.projectMemory === undefined) warnings.push("This package did not capture project memory notes. Existing project memory is unsupported by this package and will be preserved.");
  warnings.push("Only supported per-project stores and source identities listed here are inspected. Separate construction-runtime jobs, viewer preferences and unknown/orphaned source records are outside this package.");

  const originals = new Map<string, { kind: "plan" | "photo"; id: string; name: string; incoming: boolean; expected: string | null;
    projectId?: string; planRevision?: DocumentRevision; photoRevision?: FencingJob["photos"][number];
    currentPlan?: FencingJob["documents"][number]; currentPhoto?: FencingJob["photos"][number] }>();
  for (const doc of current.documents.filter(d => d.source !== "sample")) originals.set(assetKey("plan", doc.id, current.id), {
    kind: "plan", id: doc.id, name: doc.name, incoming: false, expected: null, projectId: current.id, planRevision: doc, currentPlan: doc,
  });
  for (const photo of backupPhotos(current)) originals.set(assetKey("photo", photo.id, current.id), { kind: "photo", id: photo.id, name: photo.name, incoming: false, expected: null, projectId: current.id, photoRevision: photo, currentPhoto: photo });
  for (const asset of target.assets) {
    const doc = target.job.documents.find(d => d.id === asset.id);
    const expected = asset.kind === "plan" ? JSON.stringify({ projectId: target.job.id, id: asset.id, name: asset.name,
      kind: doc!.kind, mimeType: asset.mimeType, sha256: asset.sha256 })
      : JSON.stringify({ projectId: target.job.id, id: asset.id, name: asset.name, mimeType: asset.mimeType, sha256: asset.sha256 });
    const key = assetKey(asset.kind, asset.id, target.job.id);
    const previous = originals.get(key);
    const photoRevision = asset.kind === "photo" ? backupPhotos(target.job).find(photo => photo.id === asset.id) : undefined;
    originals.set(key, { ...previous, kind: asset.kind, id: asset.id, name: asset.name, incoming: true, expected,
      ...(asset.kind === "plan" ? { projectId: target.job.id, planRevision: doc! } : { projectId: target.job.id, photoRevision }) });
  }
  async function capture(): Promise<Snapshot> {
    const liveJob = JSON.stringify(fencingJobSchema.parse(structuredClone(ports.currentJob())));
    const raw = new Map<string, RawRead>(), assets = new Map<string, AssetRead>();
    for (const entry of targets.values()) {
      try {
        let value = entry.storage === "localStorage"
          ? await ports.readLocal(entry.key)
          : entry.record === "presentScenes"
            ? await (ports.readPresentScenes?.(entry.key) ?? Promise.resolve(null))
            : entry.record === "collaborationPins"
              ? await (ports.readCollaborationPins?.(entry.key) ?? Promise.resolve(null))
              : entry.record === "projectMemory"
                ? await (ports.readProjectMemory?.(entry.key) ?? Promise.resolve(null))
                : await ports.readMaterials(entry.key);
        if (value === null && entry.storage === "localStorage" && typeof indexedDB !== "undefined" && indexedDB !== null) {
          if (entry.record === "priceBooks") {
            value = await readModuleRecordAsync(entry.key, null);
          } else if (entry.record === "architecture" && entry.owner) {
            value = await readArchitectRawForBackup(entry.owner.id);
          }
        }
        if (value !== null && (typeof value !== "string" || new Blob([value]).size > MAX_RECORD_BYTES)) throw Error("Unreadable record");
        raw.set(entry.id, { raw: value, digest: value === null ? null : await backupDigest(value), error: false });
      } catch { raw.set(entry.id, { raw: null, digest: null, error: true }); }
    }
    for (const [id, original] of originals) {
      try {
        const content = original.kind === "plan"
          ? await ports.plan(original.projectId!, original.planRevision!)
          : await ports.photo(original.projectId!, original.id, original.photoRevision!);
        if (!content) { assets.set(id, { present: false, metadata: null, digest: null, error: false, currentMismatch: false }); continue; }
        if (!(content.bytes instanceof ArrayBuffer) || content.bytes.byteLength > (original.kind === "plan" ? MAX_PLAN_BYTES : MAX_PHOTO_BYTES)) throw Error("Unreadable original");
        const digest = await backupDigest(content.bytes);
        let metadata: string;
        if (original.kind === "plan") {
          const plan = content as ProjectStoredPlanContent;
          if (plan.projectId !== original.projectId || plan.sizeBytes !== plan.bytes.byteLength || plan.documentId !== original.id)
            throw Error("Original metadata mismatch");
          metadata = JSON.stringify({ projectId: plan.projectId, id: plan.documentId, name: plan.name,
            kind: plan.kind, mimeType: plan.mimeType, sha256: plan.sha256 });
        } else {
          const photo = content as StoredPhotoContent;
          if (photo.projectId !== original.projectId || photo.id !== original.id) throw Error("Original project identity mismatch");
          metadata = JSON.stringify({ projectId: photo.projectId, id: photo.id, name: photo.name, mimeType: photo.mimeType, sha256: photo.sha256 });
        }
        const expectedCurrent = original.currentPlan ?? original.currentPhoto;
        const currentMismatch = !!expectedCurrent && (expectedCurrent.name !== content.name || expectedCurrent.sha256 !== digest ||
          (original.currentPlan ? (expectedCurrent as DocumentRevision).kind !== (content as ProjectStoredPlanContent).kind :
            original.currentPhoto!.mimeType !== content.mimeType || original.currentPhoto!.sizeBytes !== content.bytes.byteLength));
        assets.set(id, { present: true, metadata, digest, error: digest !== content.sha256, currentMismatch });
      } catch { assets.set(id, { present: true, metadata: null, digest: null, error: true, currentMismatch: false }); }
    }
    return { liveJob, raw, assets };
  }
  const snapshotValue = (snapshot: Snapshot) => JSON.stringify({ backupSha256, restoreReferenceRates: options.restoreReferenceRates === true, liveJob: snapshot.liveJob,
    records: [...snapshot.raw].map(([id, value]) => [id, value.digest, value.error]), assets: [...snapshot.assets] });
  const first = await capture(), second = await capture();
  const fingerprint = await backupDigest(snapshotValue(second));
  if (first.liveJob !== currentText || second.liveJob !== currentText || snapshotValue(first) !== snapshotValue(second)) blockingIssues.push("The editing project or a saved target changed while this review was being prepared. Run the impact review again.");
  if (options.expectedFingerprint !== undefined && options.expectedFingerprint !== fingerprint) blockingIssues.push("The backup, editing project or target storage changed since the previous review. The earlier review is stale.");
  const activeRaw = second.raw.get(local(FENCING_JOB_STORAGE_KEY))!, legacyRaw = second.raw.get(local(LEGACY_FENCING_JOB_STORAGE_KEY))!;
  try {
    const stored = activeRaw.raw ?? legacyRaw.raw;
    if (stored === null) warnings.push("The current editing project has no saved main-job record. A recoverable before-restore snapshot has not been established.");
    else if (JSON.stringify(parseFencingJob(JSON.parse(stored))) !== currentText) blockingIssues.push("The open project differs from the saved main-job record. Preserve or reload the latest work before considering recovery.");
  } catch { blockingIssues.push("The existing main-job record is corrupt or unsupported. It has been preserved; resolve that recovery issue first."); }
  for (const entry of targets.values()) {
    const before = second.raw.get(entry.id)!;
    let action: RestoreImpactAction = entry.policy === "preserve" ? "preserve" : entry.policy === "unsupported" ? "unsupported"
      : before.raw === (entry.next ?? null) ? "unchanged" : entry.next == null ? "remove" : before.raw === null ? "add" : "replace";
    // A kept address with nothing saved at it is not an existing value (B-09, Codex A finding 9).
    let message = action === "preserve" ? before.raw === null ? "Nothing is saved here, and a restore writes nothing here." : "Existing value remains untouched."
      : action === "unsupported" ? "Not captured by this package; absence cannot be inferred."
      : action === "remove" ? "The package records absence; a future restore would remove this saved target value after preserving a recovery copy."
      : action === "replace" ? "Different saved target data exists; a recovery before-image and explicit replacement review would be required."
      : action === "add" ? "No saved value exists at this exact target address."
      : before.raw === null ? "Nothing is saved here and the package has none; a restore writes nothing here." : "Saved value matches the package exactly.";
    if (before.error) { action = "conflict"; message = "Existing storage could not be read safely; no absence or replacement assumption is valid."; blockingIssues.push(`${entry.label}: existing storage is unreadable.`); }
    else if (before.raw !== null && entry.modelViewIdentity) {
      if (!parseStoredModelViewRecord(before.raw, entry.modelViewIdentity.projectId, entry.modelViewIdentity.documentId, entry.modelViewIdentity.sourceSha256)) {
        action = "conflict"; message = "Existing recorded-view bytes are unreadable or belong to a different source. They have been preserved.";
        blockingIssues.push(`${entry.label}: existing recorded view failed source validation.`);
      }
    }
    else if (before.raw !== null && entry.record && entry.scope !== "global") {
      try {
        if (entry.record === "priceBooks") parsePriceBookLibrary(before.raw, entry.owner!.id);
        else if (entry.record === "sheetMetadata") {
          const sheets = validateJobSheetMetadata(`[${before.raw}]`, entry.owner!);
          if (sheets.length !== 1 || sheetLifecycleStorageKey(sheets[0].identity) !== entry.key) throw Error("Wrong source key");
        } else await validateBackupRecords({ ...emptyBackupRecords(), [entry.record]: before.raw }, entry.owner!.id);
      } catch {
        action = "conflict"; message = "Existing project data is corrupt, unsupported or belongs to another identity. It has been preserved.";
        blockingIssues.push(`${entry.label}: existing project data failed validation.`);
      }
    }
    rows.push({ id: entry.id, label: entry.label, storage: entry.storage, key: entry.key, database: entry.database, store: entry.store, scope: entry.scope,
      action, existing: before.raw !== null || before.error, incoming: entry.next != null, message });
  }
  for (const [id, original] of originals) {
    const before = second.assets.get(id)!;
    const currentReferenced = !!(original.currentPlan || original.currentPhoto);
    const conflict = before.error || before.currentMismatch || (currentReferenced && !before.present) || (original.incoming && before.present && before.metadata !== original.expected);
    const action: RestoreImpactAction = conflict ? "conflict" : original.incoming ? before.present ? "unchanged" : "add" : "preserve";
    if (before.error || (original.incoming && before.present && before.metadata !== original.expected)) blockingIssues.push(`Original ${original.kind} “${original.name}” has a reused identity, different metadata or corrupt bytes. Existing originals must not be overwritten.`);
    if (currentReferenced && !before.present) blockingIssues.push(`Current original ${original.kind} “${original.name}” is missing; a complete before-restore backup cannot yet be made.`);
    if (before.currentMismatch) blockingIssues.push(`Current original ${original.kind} “${original.name}” does not match the open project's metadata; a complete before-restore backup cannot yet be made.`);
    rows.push({ id, label: `Original ${original.kind}: ${original.name}`, storage: "IndexedDB",
      key: `${original.projectId}:${original.id}`,
      database: original.kind === "plan" ? PLAN_CONTENT_DB : PHOTO_CONTENT_DB, store: original.kind === "plan" ? PLAN_CONTENT_STORE : PHOTO_CONTENT_STORE,
      scope: original.incoming ? "target-project" : "current-project", action, existing: before.present, incoming: original.incoming,
      message: conflict ? currentReferenced && !before.present ? "A current-project original is missing; incoming bytes do not establish a complete before-restore backup."
        : "Identity collision or corruption blocks reuse; no original was changed." : original.incoming ? before.present ? "Stored original metadata and actual byte digest match the verified package." : "Verified package original is absent locally; a future restore would add it without replacing other originals." : "Current-project original is retained." });
  }
  return { project: { current: describeJob(current), target: describeJob(target.job), sameProject: current.id === target.job.id }, rows, warnings,
    blockingIssues: [...new Set(blockingIssues)], fingerprint, backupSha256, canApply: false };
}
