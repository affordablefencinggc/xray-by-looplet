import { backupDigest, backupPhotos, captureProjectBackup, decodeBackupBytes, parseProjectBackup, type ProjectBackup } from "./projectBackup.ts";
import { readBackupRecords, readProjectBackup, storeProjectBackup } from "./projectBackupStorage.ts";
import { assessBackupRestore } from "./backupRestorePreflight.ts";
import { planRestoreMutations, validateRestorePlan } from "./workspaceRestorePlan.ts";
import { restoreOperationSchema, type RestoreMutation, type RestoreOperation, type RestorePorts } from "./workspaceRestore.ts";
import { loadFencingJob } from "./persistence.ts";
import { createBrowserPlanStore } from "./documents.ts";
import { createBrowserPhotoStore } from "./evidence.ts";
import { MATERIALS_DB, restoreMaterialDatabase } from "./projectMaterialsPersistence.ts";
import { PRESENT_SCENES_DB, PRESENT_SCENES_STORE, readRawPresentScenes } from "./presentMode.ts";
import { COLLAB_PINS_DB, COLLAB_PINS_STORE, readRawProjectPins } from "./collaborationPins.ts";
import { compareWriteRawProjectMemory, readRawProjectMemory } from "./assistant/contextLogStore.ts";
import { MAX_LOCAL_MIRROR_CHARS, readArchitectRawForBackup, syncRestoredArchitectToIdb } from "./architect/architectIdb.ts";
import { readModuleRecordAsync, syncRestoredModuleToIdb } from "./persistence/moduleIdbCache.ts";

export const RESTORE_DATABASE = "xray-workspace-restore-v1";
const JOURNAL_STORE = "journal";
type Envelope = { serialized: string; sha256: string };

async function transaction<T>(database: string, storeName: string, keyPath: string | undefined, mode: IDBTransactionMode,
  issue: (store: IDBObjectStore, done: (v: T) => void, fail: (e: Error) => void) => void): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, keyPath ? { keyPath } : undefined);
    request.onerror = () => reject(request.error ?? Error("Workspace storage could not be opened."));
    request.onblocked = () => reject(Error("Another X-Ray window is blocking workspace storage."));
    request.onsuccess = () => resolve(request.result);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode); let result: T, failure: Error | undefined;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(failure ?? tx.error ?? Error("Workspace storage transaction failed."));
      tx.onerror = () => {};
      const fail = (e: Error) => { failure = e; tx.abort(); };
      try { issue(tx.objectStore(storeName), v => { result = v; }, fail); } catch (e) { fail(e instanceof Error ? e : Error(String(e))); }
    });
  } finally { db.close(); }
}
const journalTransaction = <T>(mode: IDBTransactionMode, issue: Parameters<typeof transaction<T>>[4]) => transaction(RESTORE_DATABASE, JOURNAL_STORE, undefined, mode, issue);
async function decodeEnvelope(value: unknown): Promise<RestoreOperation> {
  const envelope = value as Envelope | undefined;
  if (!envelope || typeof envelope.serialized !== "string" || await backupDigest(envelope.serialized) !== envelope.sha256)
    throw Error("Restore journal failed integrity checks. Editing is paused; stored data is preserved.");
  const operation = restoreOperationSchema.parse(JSON.parse(envelope.serialized));
  const backup = await parseProjectBackup(operation.backup);
  await validateRestorePlan(operation, backup);
  return operation;
}
export async function readPendingRestore(): Promise<RestoreOperation | null> {
  const value = await journalTransaction<unknown>("readonly", (store, done, fail) => {
    const pointer = store.get("active");
    pointer.onsuccess = () => {
      if (pointer.result === undefined) { done(null); return; }
      if (typeof pointer.result !== "string") { fail(Error("Restore journal pointer is unreadable.")); return; }
      const record = store.get(pointer.result); record.onsuccess = () => {
        if (!record.result) { fail(Error("Pending restore journal is missing. Editing remains paused.")); return; }
        done(record.result);
      };
    };
  });
  return value === null ? null : decodeEnvelope(value);
}
async function writeJournal(next: RestoreOperation, previous: RestoreOperation | null) {
  const serialized = JSON.stringify(restoreOperationSchema.parse(next));
  const envelope: Envelope = { serialized, sha256: await backupDigest(serialized) };
  await journalTransaction<void>("readwrite", (store, done, fail) => {
    const pointer = store.get("active"); pointer.onsuccess = () => {
      if (!previous) {
        if (pointer.result !== undefined) { fail(Error("A restore is already pending. Reload to review it.")); return; }
        store.add(envelope, next.id); store.put(next.id, "active"); done(); return;
      }
      if (pointer.result !== previous.id) { fail(Error("Pending restore changed in another window.")); return; }
      const record = store.get(previous.id); record.onsuccess = () => {
        if (record.result?.serialized !== JSON.stringify(previous)) { fail(Error("Restore journal changed. Reload to recover its latest saved state.")); return; }
        store.put(envelope, next.id); done();
      };
    };
  });
}
export async function stageWorkspaceRestore(backup: ProjectBackup, expectedFingerprint: string, restoreReferenceRates: boolean) {
  if (!navigator.locks) throw Error("This browser cannot protect a restore across open windows.");
  const serialized = JSON.stringify(await parseProjectBackup(JSON.stringify(backup)));
  const review = await assessBackupRestore(serialized, browserReadPorts(), { expectedFingerprint, restoreReferenceRates });
  if (review.blockingIssues.length) throw Error(review.blockingIssues.join(" "));
  // Validate compatibility before staging. Preparation repeats this under the exclusive startup lease.
  await planRestoreMutations(backup, restoreReferenceRates, readRecord);
  const operation = restoreOperationSchema.parse({ schema: "xray.restore/v1", id: crypto.randomUUID(), revision: 1,
    createdAt: new Date().toISOString(), phase: "requested", backup: serialized, expectedFingerprint,
    restoreReferenceRates, progress: 0, message: "Restore requested. Close other X-Ray tabs before continuing." });
  await writeJournal(operation, null);
}
export async function finishPendingRestore(previous: RestoreOperation) {
  if (!["requested", "verified", "rolled-back"].includes(previous.phase)) throw Error("Recovery must finish before editing can resume.");
  await journalTransaction<void>("readwrite", (store, done, fail) => {
    const pointer = store.get("active"); pointer.onsuccess = () => {
      if (pointer.result !== previous.id) { fail(Error("Pending restore changed.")); return; }
      const record = store.get(previous.id); record.onsuccess = () => {
        if (record.result?.serialized !== JSON.stringify(previous)) { fail(Error("Restore journal changed. Reload before continuing.")); return; }
        store.delete("active"); done(); // Retain the immutable operation history and recovery package.
      };
    };
  });
}
function currentJob() {
  const result = loadFencingJob();
  if (result.error || !result.job) throw Error(result.error ?? "Save the current workspace before restoring.");
  return result.job;
}
function browserReadPorts() {
  const plans = createBrowserPlanStore(), photos = createBrowserPhotoStore();
  return { currentJob, readLocal: (key: string) => readRecord("local", key),
    readMaterials: async (id: string) => {
      const result = await restoreMaterialDatabase(id);
      if (result.blocked || result.error) throw Error(result.error ?? "Materials cannot be read.");
      return result.raw;
    },
    readPresentScenes: readRawPresentScenes,
    readCollaborationPins: readRawProjectPins,
    readProjectMemory: readRawProjectMemory,
    plan: (projectId: string, revision: ProjectBackup["job"]["documents"][number]) => plans.get(projectId, revision),
    photo: (projectId: string, id: string, expected: ProjectBackup["job"]["photos"][number]) => photos.get(projectId, id, expected) };
}
async function readRecord(storage: RestoreMutation["storage"], key: string): Promise<string | null> {
  if (storage === "local") {
    if (key.startsWith("xray:price-books:v1:")) {
      return await readModuleRecordAsync(key, localStorage);
    }
    if (key.startsWith("xray:architect:v1:")) {
      const localVal = localStorage.getItem(key);
      if (localVal !== null) return localVal;
      const projectId = decodeURIComponent(key.slice("xray:architect:v1:".length));
      return await readArchitectRawForBackup(projectId);
    }
    return localStorage.getItem(key);
  }
  if (storage === "projectMemory") {
    return readRawProjectMemory(key);
  }
  const [database, storeName, label] = storage === "presentScenes"
    ? [PRESENT_SCENES_DB, PRESENT_SCENES_STORE, "Present Mode scenes"]
    : storage === "collaborationPins"
      ? [COLLAB_PINS_DB, COLLAB_PINS_STORE, "Approval tags"]
      : [MATERIALS_DB, "inventories", "Materials"];
  return transaction(database, storeName, undefined, "readonly", (store, done, fail) => {
    const req = store.get(key); req.onsuccess = () => {
      if (req.result !== undefined && typeof req.result !== "string") { fail(Error(`${label} storage is unreadable.`)); return; }
      done(req.result ?? null);
    };
  });
}
/** Serialized with draft autosaves; CAS is checked only after acquiring their key lock. */
export async function compareWriteLocalRestore(item: RestoreMutation, expected: string | null, value: string | null) {
  if (item.key.startsWith("xray:price-books:v1:")) {
    if (await readModuleRecordAsync(item.key, localStorage) !== expected) throw Error(`${item.label} changed before restoration.`);
    await syncRestoredModuleToIdb(item.key, value, localStorage);
    return;
  }
  if (item.key.startsWith("xray:architect:v1:")) {
    const projectId = decodeURIComponent(item.key.slice("xray:architect:v1:".length));
    const current = localStorage.getItem(item.key) ?? await readArchitectRawForBackup(projectId);
    if (current !== expected) throw Error(`${item.label} changed before restoration.`);
    const hasIdb = typeof indexedDB !== "undefined" && indexedDB !== null;
    if (value === null || (hasIdb && value.length > MAX_LOCAL_MIRROR_CHARS)) {
      localStorage.removeItem(item.key);
    } else {
      try {
        localStorage.setItem(item.key, value);
      } catch (err) {
        if (!hasIdb) throw err;
        localStorage.removeItem(item.key);
      }
    }
    await syncRestoredArchitectToIdb(projectId, value);
    return;
  }
  const write = () => {
    if (localStorage.getItem(item.key) !== expected) throw Error(`${item.label} changed before restoration.`);
    if (value === null) localStorage.removeItem(item.key); else localStorage.setItem(item.key, value);
  };
  if (item.key.startsWith("xray.industry-drafts.v1:")) {
    if (!navigator.locks) throw Error("This browser cannot protect industry draft restoration.");
    await navigator.locks.request(item.key, { mode: "exclusive" }, write);
  } else write();
}
async function compareWrite(item: RestoreMutation, expected: string | null, value: string | null) {
  if (item.storage === "local") return compareWriteLocalRestore(item, expected, value);
  if (item.storage === "projectMemory") return compareWriteRawProjectMemory(item.key, expected, value);
  const [database, storeName, label] = item.storage === "presentScenes"
    ? [PRESENT_SCENES_DB, PRESENT_SCENES_STORE, "Present Mode scenes"]
    : item.storage === "collaborationPins"
      ? [COLLAB_PINS_DB, COLLAB_PINS_STORE, "Approval tags"]
      : [MATERIALS_DB, "inventories", "Materials"];
  await transaction<void>(database, storeName, undefined, "readwrite", (store, done, fail) => {
    const req = store.get(item.key); req.onsuccess = () => {
      if ((req.result ?? null) !== expected) { fail(Error(`${label} changed before restoration.`)); return; }
      if (value === null) store.delete(item.key); else store.put(value, item.key); done();
    };
  });
}
async function originals(serialized: string, insert: boolean) {
  const backup = await parseProjectBackup(serialized);
  const plans = createBrowserPlanStore(), photos = createBrowserPhotoStore();
  for (const asset of backup.assets) {
    const bytes = decodeBackupBytes(asset.bytesBase64), plan = asset.kind === "plan";
    if (plan) {
      const revision = backup.job.documents.find(d => d.id === asset.id);
      if (!revision) throw Error(`Original plan “${asset.name}” has no target-project revision.`);
      if (revision.kind !== "pdf" && revision.kind !== "dxf" && revision.kind !== "svg" && revision.kind !== "dwg")
        throw Error(`Original plan “${asset.name}” has an unsupported target-project type.`);
      const wanted = { documentId: asset.id, name: asset.name, kind: revision.kind, mimeType: asset.mimeType,
        sizeBytes: bytes.byteLength, sha256: asset.sha256, bytes };
      if (insert) {
        // Plan bytes are always written through the project namespace; matching document IDs in
        // another project are neither looked up nor overwritten here.
        await plans.put(backup.job.id, wanted);
      } else {
        const existing = await plans.get(backup.job.id, revision);
        const actualBytes = existing?.bytes instanceof ArrayBuffer ? new Uint8Array(existing.bytes) : null;
        if (!existing || existing.projectId !== backup.job.id || existing.documentId !== asset.id ||
          existing.name !== asset.name || existing.kind !== revision.kind || existing.mimeType !== asset.mimeType ||
          existing.sha256 !== asset.sha256 || existing.sizeBytes !== bytes.byteLength || !actualBytes ||
          actualBytes.length !== bytes.byteLength || !new Uint8Array(bytes).every((v, i) => actualBytes[i] === v))
          throw Error(`Original file “${asset.name}” is missing or conflicts in the target project. Its stored bytes were not overwritten.`);
      }
      continue;
    }
    const expected = backupPhotos(backup.job).find(photo => photo.id === asset.id);
    if (!expected) throw Error(`Original photo “${asset.name}” has no target-project evidence record.`);
    const projectId = backup.job.id;
    const wanted = { projectId, id: asset.id, name: asset.name, mimeType: asset.mimeType as "image/jpeg" | "image/png" | "image/webp", sha256: asset.sha256, bytes };
    const existing = await photos.get(projectId, asset.id, expected);
    if (!existing && insert) {
      if (!photos.putNew) throw Error("Project-scoped photo storage is unavailable; restore was stopped before writing.");
      await photos.putNew(projectId, wanted);
      continue;
    }
    const existingBytes = existing?.bytes instanceof ArrayBuffer ? new Uint8Array(existing.bytes) : null;
    if (!existing || existing.projectId !== projectId || existing.id !== asset.id || existing.name !== wanted.name ||
      existing.mimeType !== wanted.mimeType || existing.sha256 !== wanted.sha256 || existing.bytes.byteLength !== bytes.byteLength ||
      !existingBytes || !new Uint8Array(bytes).every((v, i) => existingBytes[i] === v))
      throw Error(`Original file “${asset.name}” is missing or conflicts in the target project. Its stored bytes were not overwritten.`);
  }
}
export function browserRestorePorts(): RestorePorts {
  return {
    async prepare(operation) {
      const backup = await parseProjectBackup(operation.backup), ports = browserReadPorts();
      const review = await assessBackupRestore(backup, ports, { expectedFingerprint: operation.expectedFingerprint, restoreReferenceRates: operation.restoreReferenceRates });
      if (review.blockingIssues.length) throw Error(review.blockingIssues.join(" "));
      const mutations = await planRestoreMutations(backup, operation.restoreReferenceRates, readRecord);
      const previous = currentJob();
      const recovery = await captureProjectBackup(previous, `Before restore — ${previous.name}`.slice(0, 120), { ...ports, records: readBackupRecords });
      const saved = await storeProjectBackup(recovery); await readProjectBackup(saved.id);
      return { mutations, recoveryBackupId: saved.id, targetId: backup.job.id, targetName: backup.job.name };
    },
    read: item => readRecord(item.storage, item.key), compareWrite,
    ensureAssets: serialized => originals(serialized, true), verifyAssets: serialized => originals(serialized, false),
    async journal(next, expectedRevision) {
      const previous = await readPendingRestore();
      if (!previous || previous.id !== next.id || previous.revision !== expectedRevision) throw Error("Restore journal revision changed.");
      await writeJournal(next, previous);
    },
  };
}
