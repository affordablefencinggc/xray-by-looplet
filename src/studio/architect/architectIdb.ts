import { emptyProject, validateProject, type ArchitectProject } from "./model.ts";
import { architectKey, loadArchitect, saveArchitect, STORAGE_FULL_MESSAGE, type ArchitectSession } from "./persistence.ts";
import {
  architectHistoryKey,
  decodeArchitectHistory,
  encodeArchitectHistoryDiff,
  MAX_IDB_HISTORY_CHARS,
  MAX_IDB_HISTORY_STEPS,
  type ArchitectHistory,
} from "./history.ts";
import { isQuotaError } from "../../lib/storageErrors.ts";
import { reportModuleSaved, reportModuleSaveFailure } from "../persistence/moduleSaveStatus.ts";

/**
 * #226: IndexedDB primary storage for architectural designs and diff-compressed undo history.
 *
 * Keeps an in-memory authoritative cache for synchronous callers (Live Assistant snapshots,
 * ShowDesignButton, ArchitectWorkspace) while persisting arbitrarily large designs (400 KB–50 MB+)
 * in IndexedDB instead of the ~10 MB localStorage cap. Legacy `xray:architect:v1:<id>` and
 * `xray:architect:history:v1:<id>` keys are migrated automatically on first load and freed once
 * verified in IndexedDB.
 */

const ARCHITECT_IDB_NAME = "xray-architect-store";
const ARCHITECT_IDB_VERSION = 1;
const STORE_DESIGNS = "designs";
const STORE_HISTORY = "history";
const STORE_RECOVERY = "recovery";
export const MAX_LOCAL_MIRROR_CHARS = 150_000;

type DesignRecord = { projectId: string; raw: string; revision: number; updatedAt: string };
type HistoryRecord = { projectId: string; raw: string; baseRevision: number; updatedAt: string };
type RecoveryRecord = { key: string; projectId: string; raw: string; savedAt: string };

const sessionCache = new Map<string, ArchitectSession>();
const cacheListeners = new Set<(projectId: string) => void>();
const pendingWrites = new Set<Promise<unknown>>();
const projectWriteTails = new Map<string, Promise<unknown>>();

function trackWrite<T>(promise: Promise<T>): Promise<T> {
  pendingWrites.add(promise);
  void promise.finally(() => pendingWrites.delete(promise));
  return promise;
}

function serializeProjectWrite<T>(projectId: string, fn: () => Promise<T>): Promise<T> {
  const previous = projectWriteTails.get(projectId) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(fn);
  const tail = next.catch(() => undefined);
  projectWriteTails.set(projectId, tail);
  void tail.finally(() => {
    if (projectWriteTails.get(projectId) === tail) {
      projectWriteTails.delete(projectId);
    }
  });
  return trackWrite(next);
}

/** Wait for all in-flight IndexedDB design and history writes to settle. */
export async function flushPendingArchitectWrites(): Promise<void> {
  if (!pendingWrites.size) return;
  await Promise.allSettled([...pendingWrites]);
}

export function subscribeCachedArchitect(listener: (projectId: string) => void): () => void {
  cacheListeners.add(listener);
  return () => {
    cacheListeners.delete(listener);
  };
}

function notifyCache(projectId: string): void {
  for (const listener of cacheListeners) {
    try {
      listener(projectId);
    } catch {
      /* ignore subscriber errors */
    }
  }
}

export function getCachedArchitectSession(projectId: string): ArchitectSession | null {
  return sessionCache.get(projectId) ?? null;
}

export function setCachedArchitectSession(session: ArchitectSession): void {
  sessionCache.set(session.value.id, session);
  notifyCache(session.value.id);
}

export function clearCachedArchitectSession(projectId: string): void {
  sessionCache.delete(projectId);
  notifyCache(projectId);
}

function hasIndexedDb(): boolean {
  try {
    return typeof indexedDB !== "undefined" && indexedDB !== null;
  } catch {
    return false;
  }
}

function openArchitectDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new Error("IndexedDB is unavailable in this environment."));
      return;
    }
    const req = indexedDB.open(ARCHITECT_IDB_NAME, ARCHITECT_IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DESIGNS)) db.createObjectStore(STORE_DESIGNS, { keyPath: "projectId" });
      if (!db.objectStoreNames.contains(STORE_HISTORY)) db.createObjectStore(STORE_HISTORY, { keyPath: "projectId" });
      if (!db.objectStoreNames.contains(STORE_RECOVERY)) db.createObjectStore(STORE_RECOVERY, { keyPath: "key" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open architectural design database."));
    req.onblocked = () => reject(new Error("Architectural design database is blocked by another window."));
  });
}

async function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  const db = await openArchitectDb();
  try {
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error("IndexedDB read failed."));
    });
  } finally {
    db.close();
  }
}

async function idbPut<T>(storeName: string, record: T): Promise<void> {
  const db = await openArchitectDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).put(record);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB write aborted."));
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write failed."));
    });
  } finally {
    db.close();
  }
}

async function idbDelete(storeName: string, key: string): Promise<void> {
  const db = await openArchitectDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB delete aborted."));
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB delete failed."));
    });
  } finally {
    db.close();
  }
}

async function idbPutAndVerifyDesign(
  record: DesignRecord,
  recoveryRecord?: RecoveryRecord,
): Promise<void> {
  const db = await openArchitectDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const storeNames = recoveryRecord ? [STORE_RECOVERY, STORE_DESIGNS] : [STORE_DESIGNS];
      const tx = db.transaction(storeNames, "readwrite");
      let readbackRaw: string | undefined;
      let readbackCompleted = false;
      tx.oncomplete = () => {
        if (!readbackCompleted || readbackRaw !== record.raw) {
          reject(Error("Saved design readback differed in IndexedDB."));
          return;
        }
        resolve();
      };
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB write aborted."));
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write failed."));
      if (recoveryRecord) {
        tx.objectStore(STORE_RECOVERY).put(recoveryRecord);
      }
      const designsStore = tx.objectStore(STORE_DESIGNS);
      designsStore.put(record);
      const getReq = designsStore.get(record.projectId);
      getReq.onsuccess = () => {
        readbackCompleted = true;
        readbackRaw = (getReq.result as DesignRecord | undefined)?.raw;
      };
      getReq.onerror = () => {
        reject(getReq.error ?? new Error("IndexedDB readback failed."));
      };
    });
  } finally {
    db.close();
  }
}

function parseDesignSession(projectId: string, raw: string | null): ArchitectSession {
  if (raw === null) return { value: emptyProject(projectId), raw: null, blocked: false, error: null };
  try {
    const value = validateProject(JSON.parse(raw));
    if (value.id !== projectId) throw Error("Wrong project identity.");
    return { value, raw, blocked: false, error: null };
  } catch (e) {
    return {
      value: emptyProject(projectId),
      raw,
      blocked: true,
      error:
        "Saved design could not be restored. Original bytes preserved; editing and autosave blocked. " +
        (e instanceof Error ? e.message : "Storage unavailable."),
    };
  }
}

function safeLocalStorage(): Storage | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Load a project's design synchronously from the in-memory IDB cache if hydrated, otherwise
 * fall back to localStorage. Used by synchronous callers (work packets, ShowDesignButton).
 */
export function loadArchitectSyncPreferred(projectId: string): ArchitectSession {
  const cached = sessionCache.get(projectId);
  if (cached) return cached;
  const ls = safeLocalStorage();
  if (!ls) return { value: emptyProject(projectId), raw: null, blocked: false, error: null };
  return loadArchitect(projectId, ls);
}

/**
 * Load a project's design asynchronously from IndexedDB, automatically migrating legacy
 * localStorage keys (`xray:architect:v1:<id>` + `xray:architect:history:v1:<id>`) into IndexedDB
 * and removing the migrated localStorage copies once readback-verified.
 */
export async function loadArchitectFromIdb(projectId: string): Promise<ArchitectSession> {
  const ls = safeLocalStorage();
  const lsKey = architectKey(projectId);
  const lsRaw = (() => {
    try {
      return ls?.getItem(lsKey) ?? null;
    } catch {
      return null;
    }
  })();

  if (!hasIndexedDb()) {
    const fallback = ls ? loadArchitect(projectId, ls) : { value: emptyProject(projectId), raw: null, blocked: false, error: null };
    setCachedArchitectSession(fallback);
    return fallback;
  }

  try {
    const existing = await idbGet<DesignRecord>(STORE_DESIGNS, projectId);
    if (existing && typeof existing.raw === "string") {
      const idbSession = parseDesignSession(projectId, existing.raw);
      // If a newer valid revision exists in localStorage (e.g. written by a legacy code path or restore), adopt & migrate it.
      if (!idbSession.blocked && lsRaw && lsRaw !== existing.raw) {
        const lsSession = parseDesignSession(projectId, lsRaw);
        if (!lsSession.blocked && lsSession.value.revision > idbSession.value.revision) {
          const rec: DesignRecord = {
            projectId,
            raw: lsRaw,
            revision: lsSession.value.revision,
            updatedAt: new Date().toISOString(),
          };
          await idbPut(STORE_DESIGNS, rec);
          const verify = await idbGet<DesignRecord>(STORE_DESIGNS, projectId);
          if (verify?.raw === lsRaw) {
            try {
              if (lsRaw.length > MAX_LOCAL_MIRROR_CHARS) ls?.removeItem(lsKey);
            } catch {
              /* ignore */
            }
            setCachedArchitectSession(lsSession);
            return lsSession;
          }
        }
      }
      // Clean up large legacy localStorage duplicate now that IndexedDB owns the record.
      if (!idbSession.blocked && lsRaw && lsRaw.length > MAX_LOCAL_MIRROR_CHARS) {
        try {
          ls?.removeItem(lsKey);
        } catch {
          /* ignore */
        }
      }
      setCachedArchitectSession(idbSession);
      return idbSession;
    }

    // Migrate legacy localStorage design into IndexedDB.
    if (lsRaw !== null) {
      const migrated = parseDesignSession(projectId, lsRaw);
      if (!migrated.blocked) {
        const rec: DesignRecord = {
          projectId,
          raw: lsRaw,
          revision: migrated.value.revision,
          updatedAt: new Date().toISOString(),
        };
        await idbPut(STORE_DESIGNS, rec);
        const verify = await idbGet<DesignRecord>(STORE_DESIGNS, projectId);
        if (verify?.raw === lsRaw) {
          try {
            ls?.removeItem(lsKey);
          } catch {
            /* ignore */
          }
        }
      }
      setCachedArchitectSession(migrated);
      return migrated;
    }

    const fresh: ArchitectSession = { value: emptyProject(projectId), raw: null, blocked: false, error: null };
    setCachedArchitectSession(fresh);
    return fresh;
  } catch (err) {
    // IndexedDB unavailable/failed — fall back gracefully to localStorage.
    if (ls) {
      const fallback = loadArchitect(projectId, ls);
      setCachedArchitectSession(fallback);
      return fallback;
    }
    const blocked: ArchitectSession = {
      value: emptyProject(projectId),
      raw: null,
      blocked: true,
      error: "Saved design storage is unavailable. " + (err instanceof Error ? err.message : String(err)),
    };
    setCachedArchitectSession(blocked);
    return blocked;
  }
}

/**
 * Save a design with IndexedDB as the primary authoritative store (#226).
 * Updates the in-memory session cache immediately so subsequent synchronous reads see the
 * new revision right away, persists durably to IndexedDB without failing when localStorage
 * is full, and mirrors small designs (<= 150 KB) to localStorage on a best-effort basis.
 */
export function saveArchitectPrimary(
  session: ArchitectSession,
  next: ArchitectProject,
  recovery = false,
  options: { prevalidated?: boolean } = {},
): { session: ArchitectSession; durable: Promise<{ ok: boolean; error?: string }> } {
  if (session.blocked && !recovery) {
    return { session, durable: Promise.resolve({ ok: false, error: session.error ?? "Design is blocked." }) };
  }
  let value: ArchitectProject;
  let raw: string;
  try {
    value = options.prevalidated ? next : validateProject(next);
    if (value.id !== session.value.id) throw Error("Design identity changed.");
    raw = JSON.stringify(value);
  } catch (e) {
    const errText = "Design was not saved: " + (e instanceof Error ? e.message : "Invalid design.");
    reportModuleSaveFailure(session.value.id, "design", errText);
    return {
      session: { ...session, error: errText },
      durable: Promise.resolve({ ok: false, error: errText }),
    };
  }

  const nextSession: ArchitectSession = { value, raw, blocked: false, error: null };
  const ls = safeLocalStorage();
  const lsKey = architectKey(value.id);

  // If IndexedDB is not available in this environment, use the legacy localStorage store.
  if (!hasIndexedDb()) {
    if (!ls) {
      const errText = "Design was not saved: browser storage is unavailable.";
      reportModuleSaveFailure(value.id, "design", errText);
      return { session: { ...session, error: errText }, durable: Promise.resolve({ ok: false, error: errText }) };
    }
    const legacySaved = saveArchitect(session, value, ls, recovery, { prevalidated: true });
    if (!legacySaved.error) setCachedArchitectSession(legacySaved);
    return {
      session: legacySaved,
      durable: Promise.resolve(legacySaved.error ? { ok: false, error: legacySaved.error } : { ok: true }),
    };
  }

  // Optimistically publish to in-memory cache so live snapshots & UI stay instant (< 1 ms).
  setCachedArchitectSession(nextSession);

  // Best-effort small mirror to localStorage; if too large or quota full, remove any stale localStorage copy
  // so IndexedDB remains the sole authoritative copy and NEVER blocks saving!
  if (ls) {
    try {
      if (raw.length <= MAX_LOCAL_MIRROR_CHARS) {
        ls.setItem(lsKey, raw);
      } else {
        ls.removeItem(lsKey);
      }
    } catch {
      try {
        ls.removeItem(lsKey);
      } catch {
        /* ignore quota error — IndexedDB owns persistence */
      }
    }
  }

  const durable = serializeProjectWrite(value.id, async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const recoveryRecord: RecoveryRecord | undefined =
        recovery && session.raw !== null
          ? {
              key: `${value.id}:recovery:${Date.now()}`,
              projectId: value.id,
              raw: session.raw,
              savedAt: new Date().toISOString(),
            }
          : undefined;
      await idbPutAndVerifyDesign(
        {
          projectId: value.id,
          raw,
          revision: value.revision,
          updatedAt: new Date().toISOString(),
        },
        recoveryRecord,
      );
      reportModuleSaved(value.id, "design");
      return { ok: true };
    } catch (err) {
      const errText = isQuotaError(err)
        ? STORAGE_FULL_MESSAGE
        : "Design was not saved: " + (err instanceof Error ? err.message : "IndexedDB unavailable.");
      reportModuleSaveFailure(value.id, "design", errText);
      return { ok: false, error: errText };
    }
  });

  return { session: nextSession, durable };
}

/** Load compact diff-based undo/redo history from IndexedDB (migrating legacy localStorage history). */
export async function loadArchitectHistoryFromIdb(project: ArchitectProject): Promise<ArchitectHistory> {
  const ls = safeLocalStorage();
  const lsHistKey = architectHistoryKey(project.id);
  const lsRaw = (() => {
    try {
      return ls?.getItem(lsHistKey) ?? null;
    } catch {
      return null;
    }
  })();

  if (!hasIndexedDb()) {
    return decodeArchitectHistory(lsRaw, project, { maxSteps: MAX_IDB_HISTORY_STEPS });
  }

  try {
    const rec = await idbGet<HistoryRecord>(STORE_HISTORY, project.id);
    if (rec && typeof rec.raw === "string") {
      if (lsRaw) {
        try {
          ls?.removeItem(lsHistKey);
        } catch {
          /* ignore */
        }
      }
      return decodeArchitectHistory(rec.raw, project, { maxSteps: MAX_IDB_HISTORY_STEPS });
    }
    if (lsRaw) {
      const decoded = decodeArchitectHistory(lsRaw, project, { maxSteps: MAX_IDB_HISTORY_STEPS });
      const compacted = encodeArchitectHistoryDiff(project, decoded.undo, decoded.redo, {
        maxSteps: MAX_IDB_HISTORY_STEPS,
        maxChars: MAX_IDB_HISTORY_CHARS,
      });
      if (compacted) {
        await idbPut<HistoryRecord>(STORE_HISTORY, {
          projectId: project.id,
          raw: compacted,
          baseRevision: project.revision,
          updatedAt: new Date().toISOString(),
        });
      }
      try {
        ls?.removeItem(lsHistKey);
      } catch {
        /* ignore */
      }
      return decoded;
    }
    return { undo: [], redo: [] };
  } catch {
    return decodeArchitectHistory(lsRaw, project, { maxSteps: MAX_IDB_HISTORY_STEPS });
  }
}

/** Save undo/redo history as compact entity-level diffs in IndexedDB (capped at 30 steps / 20 MB). */
export async function saveArchitectHistoryToIdb(
  project: ArchitectProject,
  undo: ArchitectProject[],
  redo: ArchitectProject[],
): Promise<boolean> {
  const encoded = encodeArchitectHistoryDiff(project, undo, redo, {
    maxSteps: MAX_IDB_HISTORY_STEPS,
    maxChars: MAX_IDB_HISTORY_CHARS,
  });
  if (!encoded) return false;
  const ls = safeLocalStorage();
  const lsHistKey = architectHistoryKey(project.id);
  if (!hasIndexedDb()) {
    try {
      ls?.setItem(lsHistKey, encoded);
      return true;
    } catch {
      return false;
    }
  }
  return serializeProjectWrite(project.id, async () => {
    try {
      await idbPut<HistoryRecord>(STORE_HISTORY, {
        projectId: project.id,
        raw: encoded,
        baseRevision: project.revision,
        updatedAt: new Date().toISOString(),
      });
      // Free any old localStorage history key once stored in IndexedDB.
      try {
        ls?.removeItem(lsHistKey);
      } catch {
        /* ignore */
      }
      return true;
    } catch {
      return false;
    }
  });
}

/** Read raw architectural design JSON for full workspace backup (IndexedDB first, then localStorage). */
export async function readArchitectRawForBackup(projectId: string): Promise<string | null> {
  const cached = sessionCache.get(projectId);
  if (cached && !cached.blocked && cached.raw !== null) return cached.raw;
  if (hasIndexedDb()) {
    try {
      const rec = await idbGet<DesignRecord>(STORE_DESIGNS, projectId);
      if (rec && typeof rec.raw === "string") return rec.raw;
    } catch {
      /* fall back to localStorage */
    }
  }
  try {
    return safeLocalStorage()?.getItem(architectKey(projectId)) ?? null;
  } catch {
    return null;
  }
}

/** Synchronize a workspace-restored architectural design (including rollback to older revisions or absence) into IndexedDB. */
export async function syncRestoredArchitectToIdb(projectId: string, raw: string | null): Promise<void> {
  clearCachedArchitectSession(projectId);
  if (!hasIndexedDb()) return;
  await serializeProjectWrite(projectId, async () => {
    if (raw === null) {
      await idbDelete(STORE_DESIGNS, projectId);
      await idbDelete(STORE_HISTORY, projectId);
      return;
    }
    const value = validateProject(JSON.parse(raw));
    if (value.id !== projectId) throw Error("Restored architectural design belongs to a different project.");
    await idbPutAndVerifyDesign({
      projectId,
      raw,
      revision: value.revision,
      updatedAt: new Date().toISOString(),
    });
    await idbDelete(STORE_HISTORY, projectId);
    setCachedArchitectSession({ value, raw, blocked: false, error: null });
  });
}

/** Remove a project's design and history from IndexedDB (e.g. recycle bin purge). */
export async function deleteArchitectFromIdb(projectId: string): Promise<void> {
  clearCachedArchitectSession(projectId);
  if (!hasIndexedDb()) return;
  await serializeProjectWrite(projectId, async () => {
    try {
      await idbDelete(STORE_DESIGNS, projectId);
      await idbDelete(STORE_HISTORY, projectId);
    } catch {
      /* ignore */
    }
  });
}

const LEGACY_DESIGN_PREFIX = "xray:architect:v1:";
const LEGACY_HISTORY_PREFIX = "xray:architect:history:v1:";
const LEGACY_UNDERSCORE_HISTORY_PREFIX = "xray_architect_history_";
const LEGACY_UNDERSCORE_DESIGN_PREFIX = "xray_architect_";
const TRANSIENT_RENDER_CACHE_KEY = "transient-render-cache";

export type StorageScanLike = {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  removeItem(key: string): void;
};

export type LocalStorageUsageSummary = {
  totalBytes: number;
  keyCount: number;
  legacyArchitectKeys: number;
  legacyArchitectBytes: number;
};

/** Measure current localStorage UTF-16 byte usage and remaining legacy architect keys. */
export function measureLocalStorageUsage(storage: StorageScanLike | null = safeLocalStorage()): LocalStorageUsageSummary {
  if (!storage) return { totalBytes: 0, keyCount: 0, legacyArchitectKeys: 0, legacyArchitectBytes: 0 };
  let totalBytes = 0;
  let keyCount = 0;
  let legacyArchitectKeys = 0;
  let legacyArchitectBytes = 0;
  try {
    const n = storage.length;
    for (let i = 0; i < n; i++) {
      const k = storage.key(i);
      if (!k) continue;
      const v = storage.getItem(k) ?? "";
      const bytes = (k.length + v.length) * 2;
      totalBytes += bytes;
      keyCount++;
      if (
        (k.startsWith(LEGACY_DESIGN_PREFIX) && !k.includes(":recovery:")) ||
        k.startsWith(LEGACY_HISTORY_PREFIX) ||
        k.startsWith(LEGACY_UNDERSCORE_DESIGN_PREFIX)
      ) {
        legacyArchitectKeys++;
        legacyArchitectBytes += bytes;
      }
    }
  } catch {
    /* storage blocked */
  }
  return { totalBytes, keyCount, legacyArchitectKeys, legacyArchitectBytes };
}

export type LegacyMigrationReport = {
  migratedDesigns: number;
  migratedHistories: number;
  removedStaleDuplicates: number;
  skippedCorrupt: number;
  freedBytes: number;
};

export type LegacyMigrationOptions = {
  evictTransientCache?: boolean;
};

export type LegacyMigrationPorts = {
  getDesign: (projectId: string) => Promise<DesignRecord | null>;
  putDesign: (record: DesignRecord) => Promise<void>;
  getHistory: (projectId: string) => Promise<HistoryRecord | null>;
  putHistory: (record: HistoryRecord) => Promise<void>;
};

const defaultMigrationPorts: LegacyMigrationPorts = {
  getDesign: (projectId) => idbGet<DesignRecord>(STORE_DESIGNS, projectId),
  putDesign: (record) => idbPut<DesignRecord>(STORE_DESIGNS, record),
  getHistory: (projectId) => idbGet<HistoryRecord>(STORE_HISTORY, projectId),
  putHistory: (record) => idbPut<HistoryRecord>(STORE_HISTORY, record),
};

let inFlightMigrationPromise: Promise<LegacyMigrationReport> | null = null;
let inFlightMigrationStorage: StorageScanLike | null = null;

/**
 * #226 / Sprint A #2: Background startup migration sweep moving ALL legacy
 * `xray:architect:v1:<id>`, `xray:architect:history:v1:<id>`, and `xray_architect_*`
 * keys from localStorage into IndexedDB — including projects the user has not opened yet —
 * and removing each legacy key ONLY after byte-exact readback verification from IndexedDB.
 * Corrupt or unparseable legacy keys are never deleted.
 * Concurrent calls targeting the same storage coalesce onto a single in-flight sweep.
 */
export function migrateAllLegacyArchitectKeysToIdb(
  storage: StorageScanLike | null = safeLocalStorage(),
  ports?: LegacyMigrationPorts,
  options: LegacyMigrationOptions = {},
): Promise<LegacyMigrationReport> {
  if (!ports && storage && inFlightMigrationPromise && inFlightMigrationStorage === storage) {
    return inFlightMigrationPromise;
  }
  const run = runMigrateAllLegacyArchitectKeysToIdb(storage, ports, options);
  if (!ports && storage) {
    inFlightMigrationStorage = storage;
    inFlightMigrationPromise = run;
    void run.finally(() => {
      if (inFlightMigrationPromise === run) {
        inFlightMigrationPromise = null;
        inFlightMigrationStorage = null;
      }
    });
  }
  return run;
}

async function runMigrateAllLegacyArchitectKeysToIdb(
  storage: StorageScanLike | null = safeLocalStorage(),
  ports?: LegacyMigrationPorts,
  options: LegacyMigrationOptions = {},
): Promise<LegacyMigrationReport> {
  const report: LegacyMigrationReport = {
    migratedDesigns: 0,
    migratedHistories: 0,
    removedStaleDuplicates: 0,
    skippedCorrupt: 0,
    freedBytes: 0,
  };
  if (!storage || (!ports && !hasIndexedDb())) return report;
  const io = ports ?? defaultMigrationPorts;

  const designKeys: string[] = [];
  const historyKeys: string[] = [];
  let hasTransientCache = false;
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (!k) continue;
      if (k === TRANSIENT_RENDER_CACHE_KEY) {
        hasTransientCache = true;
      } else if (k.startsWith(LEGACY_DESIGN_PREFIX) && !k.includes(":recovery:")) {
        designKeys.push(k);
      } else if (k.startsWith(LEGACY_HISTORY_PREFIX) && !k.includes(":recovery:")) {
        historyKeys.push(k);
      } else if (k.startsWith(LEGACY_UNDERSCORE_HISTORY_PREFIX)) {
        historyKeys.push(k);
      } else if (k.startsWith(LEGACY_UNDERSCORE_DESIGN_PREFIX)) {
        designKeys.push(k);
      }
    }
  } catch {
    return report;
  }

  // Migrate design keys first so history keys can validate against the migrated project.
  for (const key of designKeys) {
    let raw: string | null = null;
    try {
      raw = storage.getItem(key);
    } catch {
      continue;
    }
    if (raw === null) continue;
    let projectId: string;
    try {
      const suffix = key.startsWith(LEGACY_DESIGN_PREFIX)
        ? key.slice(LEGACY_DESIGN_PREFIX.length)
        : key.slice(LEGACY_UNDERSCORE_DESIGN_PREFIX.length);
      projectId = decodeURIComponent(suffix);
    } catch {
      report.skippedCorrupt++;
      continue;
    }
    const parsed = parseDesignSession(projectId, raw);
    if (parsed.blocked) {
      // Never delete unparseable legacy bytes — preserve for user recovery.
      report.skippedCorrupt++;
      continue;
    }
    try {
      const existing = await io.getDesign(projectId);
      const existingParsed = existing && typeof existing.raw === "string"
        ? parseDesignSession(projectId, existing.raw)
        : null;
      const shouldWrite = !existingParsed || existingParsed.blocked || parsed.value.revision > existingParsed.value.revision;
      if (shouldWrite) {
        await io.putDesign({
          projectId,
          raw,
          revision: parsed.value.revision,
          updatedAt: new Date().toISOString(),
        });
        const verify = await io.getDesign(projectId);
        if (verify?.raw !== raw) continue;
        storage.removeItem(key);
        report.migratedDesigns++;
        report.freedBytes += (key.length + raw.length) * 2;
      } else {
        // IndexedDB already owns an equal or newer valid copy; safely free the localStorage duplicate.
        storage.removeItem(key);
        report.removedStaleDuplicates++;
        report.freedBytes += (key.length + raw.length) * 2;
      }
    } catch {
      /* leave legacy key untouched on IDB failure */
    }
  }

  for (const key of historyKeys) {
    let raw: string | null = null;
    try {
      raw = storage.getItem(key);
    } catch {
      continue;
    }
    if (raw === null) continue;
    let projectId: string;
    try {
      const suffix = key.startsWith(LEGACY_HISTORY_PREFIX)
        ? key.slice(LEGACY_HISTORY_PREFIX.length)
        : key.slice(LEGACY_UNDERSCORE_HISTORY_PREFIX.length);
      projectId = decodeURIComponent(suffix);
    } catch {
      report.skippedCorrupt++;
      continue;
    }
    try {
      // Ensure JSON parses cleanly before migrating; leave corrupt bytes intact.
      const decodedJson = JSON.parse(raw) as { baseRevision?: unknown };
      const existingHist = await io.getHistory(projectId);
      if (existingHist && typeof existingHist.raw === "string") {
        storage.removeItem(key);
        report.removedStaleDuplicates++;
        report.freedBytes += (key.length + raw.length) * 2;
        continue;
      }
      const baseRevision = typeof decodedJson?.baseRevision === "number" && Number.isFinite(decodedJson.baseRevision)
        ? decodedJson.baseRevision
        : 0;
      await io.putHistory({
        projectId,
        raw,
        baseRevision,
        updatedAt: new Date().toISOString(),
      });
      const verify = await io.getHistory(projectId);
      if (verify?.raw !== raw) continue;
      storage.removeItem(key);
      report.migratedHistories++;
      report.freedBytes += (key.length + raw.length) * 2;
    } catch {
      report.skippedCorrupt++;
    }
  }

  if (hasTransientCache) {
    try {
      const cacheRaw = storage.getItem(TRANSIENT_RENDER_CACHE_KEY);
      if (cacheRaw !== null && (options.evictTransientCache || cacheRaw.length > MAX_LOCAL_MIRROR_CHARS)) {
        storage.removeItem(TRANSIENT_RENDER_CACHE_KEY);
        report.freedBytes += (TRANSIENT_RENDER_CACHE_KEY.length + cacheRaw.length) * 2;
      }
    } catch {
      /* leave transient cache untouched on storage failure */
    }
  }

  return report;
}
