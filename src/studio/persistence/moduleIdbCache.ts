export const MODULE_CACHE_DB_NAME = "xray-workspace-modules-v1";
export const MODULE_CACHE_DB_VERSION = 1;
export const MODULE_CACHE_STORE = "modules";
export const MAX_MODULE_LOCAL_MIRROR_CHARS = 150_000;

const PRICE_BOOK_PREFIX = "xray:price-books:v1:";
const EXPORT_LOG_PREFIX = "xray:export-log:v1:";

export type ModuleKind = "priceBooks" | "exportLog";

export type ModuleIdbRecord = {
  key: string;
  projectId: string;
  kind: ModuleKind;
  raw: string;
  updatedAt: string;
};

export type ModuleStorageLike = Pick<Storage, "getItem" | "setItem"> &
  Partial<Pick<Storage, "removeItem" | "length" | "key">>;

export type ModuleCacheIdbPorts = {
  get: (key: string) => Promise<ModuleIdbRecord | null>;
  getAll: () => Promise<ModuleIdbRecord[]>;
  put: (record: ModuleIdbRecord) => Promise<void>;
  delete: (key: string) => Promise<void>;
};

export type ModuleIdbHydrationOptions = {
  /**
   * PriceBookPanel still reads active priceBooks synchronously from localStorage via readBrowserPriceBooks.
   * Offloading active-project priceBooks from localStorage is therefore opt-in unless localStorage fails quota,
   * whereas inactive-project priceBooks and all oversized/inactive exportLog records are always offloaded.
   */
  offloadActiveOversizedPriceBooks?: boolean;
};

export type ModuleIdbHydrationReport = {
  hydratedFromIdb: number;
  migratedToIdb: number;
  offloadedLocalKeys: number;
  restoredActiveKeys: number;
  skippedCorrupt: number;
  freedBytes: number;
};

const moduleCache = new Map<string, string>();
const pendingWrites = new Set<Promise<unknown>>();
const moduleWriteTails = new Map<string, Promise<unknown>>();
let cacheHydrated = false;
let currentActiveProjectId: string | null = null;

function trackWrite<T>(promise: Promise<T>): Promise<T> {
  pendingWrites.add(promise);
  void promise.finally(() => pendingWrites.delete(promise));
  return promise;
}

function serializeModuleWrite<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const previous = moduleWriteTails.get(key) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(fn);
  const tail = next.catch(() => undefined);
  moduleWriteTails.set(key, tail);
  void tail.finally(() => {
    if (moduleWriteTails.get(key) === tail) {
      moduleWriteTails.delete(key);
    }
  });
  return trackWrite(next);
}

export async function flushPendingModuleWrites(): Promise<void> {
  if (!pendingWrites.size) return;
  await Promise.allSettled([...pendingWrites]);
}

export function resetModuleIdbCacheForTests(): void {
  moduleCache.clear();
  cacheHydrated = false;
  currentActiveProjectId = null;
}

export function isModuleIdbCacheHydrated(): boolean {
  return cacheHydrated;
}

function safeLocalStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

function hasIndexedDb(): boolean {
  try {
    return typeof indexedDB !== "undefined" && indexedDB !== null;
  } catch {
    return false;
  }
}

export function parseModuleKey(key: string): { kind: ModuleKind; projectId: string } | null {
  if (!key || key.includes(":recovery:")) return null;
  if (key.startsWith(PRICE_BOOK_PREFIX)) {
    try {
      const projectId = decodeURIComponent(key.slice(PRICE_BOOK_PREFIX.length));
      return projectId ? { kind: "priceBooks", projectId } : null;
    } catch {
      return null;
    }
  }
  if (key.startsWith(EXPORT_LOG_PREFIX)) {
    try {
      const projectId = decodeURIComponent(key.slice(EXPORT_LOG_PREFIX.length));
      return projectId ? { kind: "exportLog", projectId } : null;
    } catch {
      return null;
    }
  }
  return null;
}

function validateModulePayload(kind: ModuleKind, projectId: string, raw: string): boolean {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return false;
    if (kind === "priceBooks") {
      return parsed.schema === "xray.price-books/v1" && parsed.jobId === projectId;
    }
    return parsed.projectId === projectId && Array.isArray(parsed.entries);
  } catch {
    return false;
  }
}

function openModulesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new Error("IndexedDB is unavailable in this environment."));
      return;
    }
    const req = indexedDB.open(MODULE_CACHE_DB_NAME, MODULE_CACHE_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MODULE_CACHE_STORE)) {
        db.createObjectStore(MODULE_CACHE_STORE, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open workspace modules database."));
    req.onblocked = () => reject(new Error("Workspace modules database is blocked by another window."));
  });
}

const defaultIdbPorts: ModuleCacheIdbPorts = {
  async get(key) {
    const db = await openModulesDb();
    try {
      return await new Promise<ModuleIdbRecord | null>((resolve, reject) => {
        const tx = db.transaction(MODULE_CACHE_STORE, "readonly");
        const req = tx.objectStore(MODULE_CACHE_STORE).get(key);
        req.onsuccess = () => resolve((req.result as ModuleIdbRecord | undefined) ?? null);
        req.onerror = () => reject(req.error ?? new Error("IndexedDB module read failed."));
      });
    } finally {
      db.close();
    }
  },
  async getAll() {
    const db = await openModulesDb();
    try {
      return await new Promise<ModuleIdbRecord[]>((resolve, reject) => {
        const tx = db.transaction(MODULE_CACHE_STORE, "readonly");
        const req = tx.objectStore(MODULE_CACHE_STORE).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as ModuleIdbRecord[]) : []);
        req.onerror = () => reject(req.error ?? new Error("IndexedDB module scan failed."));
      });
    } finally {
      db.close();
    }
  },
  async put(record) {
    const db = await openModulesDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(MODULE_CACHE_STORE, "readwrite");
        tx.objectStore(MODULE_CACHE_STORE).put(record);
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error ?? new Error("IndexedDB module write aborted."));
        tx.onerror = () => reject(tx.error ?? new Error("IndexedDB module write failed."));
      });
    } finally {
      db.close();
    }
  },
  async delete(key) {
    const db = await openModulesDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(MODULE_CACHE_STORE, "readwrite");
        tx.objectStore(MODULE_CACHE_STORE).delete(key);
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error ?? new Error("IndexedDB module delete aborted."));
        tx.onerror = () => reject(tx.error ?? new Error("IndexedDB module delete failed."));
      });
    } finally {
      db.close();
    }
  },
};

function shouldOffloadLocalCopy(
  meta: { kind: ModuleKind; projectId: string },
  raw: string,
  activeProjectId: string | null,
  options: ModuleIdbHydrationOptions = {},
): boolean {
  const isInactive = activeProjectId !== null && meta.projectId !== activeProjectId;
  if (isInactive) return true;
  if (raw.length <= MAX_MODULE_LOCAL_MIRROR_CHARS) return false;
  if (meta.kind === "exportLog") return true;
  return options.offloadActiveOversizedPriceBooks ?? true;
}

/**
 * Hydrate the synchronous in-memory module cache from `xray-workspace-modules-v1` IDB,
 * mirror any localStorage `priceBooks` / `exportLog` keys to IDB with readback verification,
 * and offload oversized (> 150 KB) or inactive-project records from localStorage while
 * leaving corrupt bytes untouched.
 */
export async function hydrateModuleIdbCache(
  activeProjectId: string | null,
  storage: ModuleStorageLike | null = safeLocalStorage(),
  ports?: ModuleCacheIdbPorts,
  options: ModuleIdbHydrationOptions = {},
): Promise<ModuleIdbHydrationReport> {
  currentActiveProjectId = activeProjectId;
  const report: ModuleIdbHydrationReport = {
    hydratedFromIdb: 0,
    migratedToIdb: 0,
    offloadedLocalKeys: 0,
    restoredActiveKeys: 0,
    skippedCorrupt: 0,
    freedBytes: 0,
  };
  const io = ports ?? (hasIndexedDb() ? defaultIdbPorts : null);

  if (io) {
    try {
      const records = await io.getAll();
      for (const rec of records) {
        if (!rec || typeof rec.key !== "string" || typeof rec.raw !== "string") continue;
        const meta = parseModuleKey(rec.key);
        if (!meta || !validateModulePayload(meta.kind, meta.projectId, rec.raw)) continue;
        moduleCache.set(rec.key, rec.raw);
        report.hydratedFromIdb++;
      }
      cacheHydrated = true;
    } catch {
      /* IDB unavailable — fall back to localStorage below */
    }
  }

  if (!storage || typeof storage.length !== "number" || typeof storage.key !== "function") {
    return report;
  }

  const keys: string[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k && parseModuleKey(k)) keys.push(k);
    }
  } catch {
    return report;
  }

  for (const key of keys) {
    const meta = parseModuleKey(key);
    if (!meta) continue;
    let raw: string | null = null;
    try {
      raw = storage.getItem(key);
    } catch {
      continue;
    }
    if (raw === null) continue;
    if (!validateModulePayload(meta.kind, meta.projectId, raw)) {
      // Preserve corrupt/unparseable bytes untouched for recovery.
      report.skippedCorrupt++;
      continue;
    }

    moduleCache.set(key, raw);

    if (!io) continue;
    try {
      await serializeModuleWrite(key, async () => {
        const existing = await io.get(key);
        if (existing?.raw !== raw) {
          await io.put({
            key,
            projectId: meta.projectId,
            kind: meta.kind,
            raw,
            updatedAt: new Date().toISOString(),
          });
          const verify = await io.get(key);
          if (verify?.raw !== raw) return;
          report.migratedToIdb++;
        }

        if (typeof storage.removeItem === "function" && shouldOffloadLocalCopy(meta, raw, activeProjectId, options)) {
          storage.removeItem(key);
          report.offloadedLocalKeys++;
          report.freedBytes += (key.length + raw.length) * 2;
        }
      });
    } catch {
      /* keep localStorage intact if IDB write/verify fails */
    }
  }

  // Ensure the active project's small priceBooks / exportLog records are mirrored back to localStorage
  // when switching back to a previously offloaded project so synchronous localStorage readers find them.
  if (activeProjectId !== null) {
    for (const [key, raw] of moduleCache.entries()) {
      const meta = parseModuleKey(key);
      if (!meta || meta.projectId !== activeProjectId) continue;
      if (shouldOffloadLocalCopy(meta, raw, activeProjectId, options)) continue;
      try {
        if (storage.getItem(key) === null) {
          storage.setItem(key, raw);
          if (storage.getItem(key) === raw) report.restoredActiveKeys++;
        }
      } catch {
        /* localStorage full — moduleCache and IDB still hold the authoritative copy */
      }
    }
  }

  return report;
}

/** Read a module record synchronously from storage first, then the hydrated in-memory IDB cache. */
export function readModuleRecordSync(
  key: string,
  storage: Pick<Storage, "getItem"> | null = safeLocalStorage(),
): string | null {
  try {
    const local = storage?.getItem(key) ?? null;
    if (local !== null) return local;
  } catch {
    /* ignore storage error */
  }
  const ls = safeLocalStorage();
  if (storage === null || storage === ls) {
    return moduleCache.get(key) ?? null;
  }
  return null;
}

/** Read a module record asynchronously from storage, in-memory cache, or IndexedDB. */
export async function readModuleRecordAsync(
  key: string,
  storage: Pick<Storage, "getItem"> | null = safeLocalStorage(),
  ports?: ModuleCacheIdbPorts,
): Promise<string | null> {
  try {
    const local = storage?.getItem(key) ?? null;
    if (local !== null) return local;
  } catch {
    /* ignore storage error */
  }
  const cached = moduleCache.get(key);
  if (cached !== undefined) return cached;
  const io = ports ?? (hasIndexedDb() ? defaultIdbPorts : null);
  if (!io) return null;
  try {
    const rec = await io.get(key);
    if (rec && typeof rec.raw === "string") {
      moduleCache.set(key, rec.raw);
      return rec.raw;
    }
  } catch {
    /* ignore IDB read failure */
  }
  return null;
}

/**
 * Write a module record to the synchronous cache, mirror to IndexedDB, and keep/offload
 * the localStorage copy based on size (> 150 KB) and active project identity.
 */
export function writeModuleRecord(
  key: string,
  raw: string,
  storage: ModuleStorageLike | null = safeLocalStorage(),
  options: { activeProjectId?: string | null; ports?: ModuleCacheIdbPorts; offloadActiveOversizedPriceBooks?: boolean } = {},
): void {
  const meta = parseModuleKey(key);
  if (!meta) {
    storage?.setItem(key, raw);
    return;
  }

  moduleCache.set(key, raw);
  const io = options.ports ?? (hasIndexedDb() ? defaultIdbPorts : null);
  const activeId = options.activeProjectId !== undefined ? options.activeProjectId : currentActiveProjectId;

  if (io) {
    void serializeModuleWrite(key, async () => {
      try {
        await io.put({
          key,
          projectId: meta.projectId,
          kind: meta.kind,
          raw,
          updatedAt: new Date().toISOString(),
        });
      } catch {
        /* ignore IDB write error */
      }
    });
  }

  if (!storage) return;
  const shouldOffload = !!io && shouldOffloadLocalCopy(meta, raw, activeId, {
    offloadActiveOversizedPriceBooks: options.offloadActiveOversizedPriceBooks ?? true,
  });
  if (shouldOffload && typeof storage.removeItem === "function") {
    try {
      storage.removeItem(key);
    } catch {
      /* ignore */
    }
    return;
  }
  try {
    storage.setItem(key, raw);
  } catch (err) {
    if (!io) throw err;
    try {
      storage.removeItem?.(key);
    } catch {
      /* ignore quota error when IDB owns the record */
    }
  }
}

export function removeModuleRecord(
  key: string,
  storage: Partial<Pick<Storage, "removeItem">> | null = safeLocalStorage(),
  ports?: ModuleCacheIdbPorts,
): void {
  moduleCache.delete(key);
  try {
    storage?.removeItem?.(key);
  } catch {
    /* ignore */
  }
  const io = ports ?? (hasIndexedDb() ? defaultIdbPorts : null);
  if (io) {
    void serializeModuleWrite(key, async () => {
      try {
        await io.delete(key);
      } catch {
        /* ignore */
      }
    });
  }
}

/**
 * Synchronize a workspace-restored module record (including rollback to older revisions or explicit null)
 * across localStorage, moduleCache, and IndexedDB.
 */
export async function syncRestoredModuleToIdb(
  key: string,
  value: string | null,
  storage: ModuleStorageLike | null = safeLocalStorage(),
  ports?: ModuleCacheIdbPorts,
): Promise<void> {
  const meta = parseModuleKey(key);
  if (!meta) {
    if (value === null) storage?.removeItem?.(key);
    else storage?.setItem(key, value);
    return;
  }
  const io = ports ?? (hasIndexedDb() ? defaultIdbPorts : null);
  await serializeModuleWrite(key, async () => {
    if (value === null) {
      moduleCache.delete(key);
      try {
        storage?.removeItem?.(key);
      } catch {
        /* ignore */
      }
      if (io) {
        await io.delete(key);
      }
      return;
    }
    moduleCache.set(key, value);
    if (io) {
      await io.put({
        key,
        projectId: meta.projectId,
        kind: meta.kind,
        raw: value,
        updatedAt: new Date().toISOString(),
      });
      const verify = await io.get(key);
      if (verify?.raw !== value) {
        throw Error("Restored module record readback differed in IndexedDB.");
      }
    }
    if (storage) {
      const shouldOffload = !!io && shouldOffloadLocalCopy(meta, value, currentActiveProjectId, {
        offloadActiveOversizedPriceBooks: true,
      });
      if (shouldOffload && typeof storage.removeItem === "function") {
        try {
          storage.removeItem(key);
        } catch {
          /* ignore */
        }
      } else {
        try {
          storage.setItem(key, value);
        } catch (err) {
          if (!io) throw err;
          try {
            storage.removeItem?.(key);
          } catch {
            /* ignore quota error when IDB owns the record */
          }
        }
      }
    }
  });
}

export async function deleteModuleRecordsFromIdb(
  projectId: string,
  ports?: ModuleCacheIdbPorts,
  storage: Partial<Pick<Storage, "removeItem">> | null = safeLocalStorage(),
): Promise<void> {
  if (!projectId.trim()) return;
  const encoded = encodeURIComponent(projectId);
  const keys = [`${PRICE_BOOK_PREFIX}${encoded}`, `${EXPORT_LOG_PREFIX}${encoded}`];
  for (const key of keys) {
    moduleCache.delete(key);
    try {
      storage?.removeItem?.(key);
    } catch {
      /* ignore */
    }
  }
  const io = ports ?? (hasIndexedDb() ? defaultIdbPorts : null);
  if (!io) return;
  for (const key of keys) {
    try {
      await io.delete(key);
    } catch {
      /* ignore */
    }
  }
}

/**
 * Create a synchronous `Storage`-compatible adapter backed by `moduleCache` + IDB mirroring.
 * Non-module keys (including `:recovery:` keys) pass directly through to `storage`.
 */
export function createModuleStorageAdapter(
  storage: ModuleStorageLike | null,
  activeProjectId: string | null = currentActiveProjectId,
): Pick<Storage, "getItem" | "setItem" | "removeItem"> | null {
  if (!storage && !hasIndexedDb() && moduleCache.size === 0) return null;
  return {
    getItem(key: string): string | null {
      const meta = parseModuleKey(key);
      if (!meta) return storage?.getItem(key) ?? null;
      const fromStorage = (() => {
        try {
          return storage?.getItem(key) ?? null;
        } catch {
          return null;
        }
      })();
      if (fromStorage !== null) return fromStorage;
      return moduleCache.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      const meta = parseModuleKey(key);
      if (!meta) {
        if (!storage) throw new Error("Storage is unavailable.");
        storage.setItem(key, value);
        return;
      }
      writeModuleRecord(key, value, storage, { activeProjectId });
    },
    removeItem(key: string): void {
      const meta = parseModuleKey(key);
      if (!meta) {
        storage?.removeItem?.(key);
        return;
      }
      removeModuleRecord(key, storage);
    },
  };
}

/**
 * Wrap `storage` with the IDB-backed module adapter ONLY when `storage` is the browser's `localStorage`.
 * Any custom `StorageLike` object passed by synchronous unit tests passes straight through untouched.
 */
export function wrapModuleStorageIfBrowser<T extends Pick<Storage, "getItem" | "setItem">>(
  storage: T,
  activeProjectId: string | null = currentActiveProjectId,
): T {
  const ls = safeLocalStorage();
  if (ls && (storage as unknown) === ls) {
    return createModuleStorageAdapter(ls, activeProjectId) as unknown as T;
  }
  return storage;
}

export function measureModuleIdbCacheStats(): { cachedKeys: number; cachedBytes: number } {
  let cachedBytes = 0;
  for (const [key, raw] of moduleCache.entries()) {
    cachedBytes += (key.length + raw.length) * 2;
  }
  return { cachedKeys: moduleCache.size, cachedBytes };
}
