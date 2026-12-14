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
const MAX_LOCAL_MIRROR_CHARS = 150_000;

type DesignRecord = { projectId: string; raw: string; revision: number; updatedAt: string };
type HistoryRecord = { projectId: string; raw: string; baseRevision: number; updatedAt: string };
type RecoveryRecord = { key: string; projectId: string; raw: string; savedAt: string };

const sessionCache = new Map<string, ArchitectSession>();
const cacheListeners = new Set<(projectId: string) => void>();
const pendingWrites = new Set<Promise<unknown>>();

function trackWrite<T>(promise: Promise<T>): Promise<T> {
  pendingWrites.add(promise);
  void promise.finally(() => pendingWrites.delete(promise));
  return promise;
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

  const durable = trackWrite((async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      if (recovery && session.raw !== null) {
        const recKey = `${value.id}:recovery:${Date.now()}`;
        await idbPut<RecoveryRecord>(STORE_RECOVERY, {
          key: recKey,
          projectId: value.id,
          raw: session.raw,
          savedAt: new Date().toISOString(),
        });
      }
      await idbPut<DesignRecord>(STORE_DESIGNS, {
        projectId: value.id,
        raw,
        revision: value.revision,
        updatedAt: new Date().toISOString(),
      });
      const readback = await idbGet<DesignRecord>(STORE_DESIGNS, value.id);
      if (readback?.raw !== raw) {
        throw Error("Saved design readback differed in IndexedDB.");
      }
      reportModuleSaved(value.id, "design");
      return { ok: true };
    } catch (err) {
      const errText = isQuotaError(err)
        ? STORAGE_FULL_MESSAGE
        : "Design was not saved: " + (err instanceof Error ? err.message : "IndexedDB unavailable.");
      reportModuleSaveFailure(value.id, "design", errText);
      return { ok: false, error: errText };
    }
  })());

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
  if (raw === null) {
    await idbDelete(STORE_DESIGNS, projectId);
    await idbDelete(STORE_HISTORY, projectId);
    return;
  }
  const value = validateProject(JSON.parse(raw));
  if (value.id !== projectId) throw Error("Restored architectural design belongs to a different project.");
  await idbPut<DesignRecord>(STORE_DESIGNS, {
    projectId,
    raw,
    revision: value.revision,
    updatedAt: new Date().toISOString(),
  });
  await idbDelete(STORE_HISTORY, projectId);
}

/** Remove a project's design and history from IndexedDB (e.g. recycle bin purge). */
export async function deleteArchitectFromIdb(projectId: string): Promise<void> {
  clearCachedArchitectSession(projectId);
  if (!hasIndexedDb()) return;
  try {
    await idbDelete(STORE_DESIGNS, projectId);
    await idbDelete(STORE_HISTORY, projectId);
  } catch {
    /* ignore */
  }
}
