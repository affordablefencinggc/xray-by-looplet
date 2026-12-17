import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, describe, it } from "node:test";
import {
  clearCachedArchitectSession,
  deleteArchitectFromIdb,
  flushPendingArchitectWrites,
  loadArchitectFromIdb,
  loadArchitectSyncPreferred,
  measureLocalStorageUsage,
  migrateAllLegacyArchitectKeysToIdb,
  readArchitectRawForBackup,
  saveArchitectPrimary,
  subscribeCachedArchitect,
} from "./architectIdb.ts";
import { demonstration, emptyProject, revise, validateProject } from "./model.ts";
import { architectKey, loadArchitect } from "./persistence.ts";
import { architectHistoryKey, encodeArchitectHistoryDiff } from "./history.ts";
import {
  createModuleStorageAdapter,
  deleteModuleRecordsFromIdb,
  flushPendingModuleWrites,
  hydrateModuleIdbCache,
  readModuleRecordAsync,
  readModuleRecordSync,
  resetModuleIdbCacheForTests,
  wrapModuleStorageIfBrowser,
  writeModuleRecord,
} from "../persistence/moduleIdbCache.ts";
import {
  appendPriceBookRevision,
  emptyPriceBookLibrary,
  priceBookKey,
  readBrowserPriceBooks,
  savePriceBooks,
  type PriceImport,
} from "../pricing/priceBooks.ts";
import { exportLogKey } from "../exportLog.ts";
import { compareWriteLocalRestore } from "../workspaceRestoreStorage.ts";

class FakeStorage implements Storage {
  private map = new Map<string, string>();
  public quotaChars: number | null = null;

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.quotaChars !== null) {
      let total = key.length + value.length;
      for (const [k, v] of this.map.entries()) {
        if (k !== key) total += k.length + v.length;
      }
      if (total > this.quotaChars) {
        const err = new Error("QuotaExceededError");
        err.name = "QuotaExceededError";
        throw err;
      }
    }
    this.map.set(key, String(value));
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  has(key: string): boolean {
    return this.map.has(key);
  }
}

class FakeIndexedDbFactory {
  private dbs = new Map<string, Map<string, Map<string, unknown>>>();
  public tamperReadbackStore: string | null = null;
  public delayDesignPutByRevision = new Map<number, number>();

  private getStores(name: string): Map<string, Map<string, unknown>> {
    let stores = this.dbs.get(name);
    if (!stores) {
      stores = new Map();
      this.dbs.set(name, stores);
    }
    return stores;
  }

  open(name: string, _version?: number): IDBOpenDBRequest {
    const stores = this.getStores(name);
    const keyPaths = new Map<string, string | undefined>();
    const req: Record<string, unknown> = {
      result: null,
      error: null,
      onsuccess: null,
      onerror: null,
      onupgradeneeded: null,
      onblocked: null,
    };

    const db: Record<string, unknown> = {
      name,
      objectStoreNames: {
        contains: (storeName: string) => stores.has(storeName),
      },
      createObjectStore: (storeName: string, opts?: { keyPath?: string }) => {
        if (!stores.has(storeName)) stores.set(storeName, new Map());
        keyPaths.set(storeName, opts?.keyPath);
        return {};
      },
      close: () => {},
      transaction: (storeNames: string | string[], _mode?: IDBTransactionMode) => {
        const names = Array.isArray(storeNames) ? storeNames : [storeNames];
        for (const s of names) {
          if (!stores.has(s)) stores.set(s, new Map());
        }
        let pendingOps = 0;
        let scheduledComplete = false;
        let aborted = false;
        let opChain: Promise<void> = Promise.resolve();
        const maybeComplete = () => {
          if (aborted || pendingOps > 0 || scheduledComplete) return;
          scheduledComplete = true;
          queueMicrotask(() => {
            if (!aborted && pendingOps === 0) {
              (tx.oncomplete as (() => void) | null)?.();
            } else {
              scheduledComplete = false;
            }
          });
        };
        const tx: Record<string, unknown> = {
          error: null,
          oncomplete: null,
          onabort: null,
          onerror: null,
          abort: () => {
            aborted = true;
            queueMicrotask(() => (tx.onabort as (() => void) | null)?.());
          },
          objectStore: (storeName: string) => {
            const storeMap = stores.get(storeName)!;
            const keyPath =
              keyPaths.get(storeName) ??
              (storeName === "designs" || storeName === "history"
                ? "projectId"
                : storeName === "recovery" || storeName === "modules"
                  ? "key"
                  : undefined);
            const makeReq = <T>(exec: () => T, delayMs = 0): IDBRequest<T> => {
              const r: Record<string, unknown> = {
                result: undefined,
                error: null,
                onsuccess: null,
                onerror: null,
              };
              pendingOps++;
              opChain = opChain.then(
                () =>
                  new Promise<void>((resolve) => {
                    const finish = () => {
                      try {
                        r.result = exec();
                        (r.onsuccess as (() => void) | null)?.();
                      } catch (err) {
                        r.error = err;
                        tx.error = err;
                        (r.onerror as (() => void) | null)?.();
                      } finally {
                        pendingOps--;
                        maybeComplete();
                        resolve();
                      }
                    };
                    if (delayMs > 0) setTimeout(finish, delayMs);
                    else queueMicrotask(finish);
                  }),
              );
              return r as unknown as IDBRequest<T>;
            };
            return {
              get: (k: string) =>
                makeReq(() => {
                  const v = storeMap.get(k);
                  if (v && this.tamperReadbackStore === storeName && typeof v === "object") {
                    return { ...(v as Record<string, unknown>), raw: "tampered" };
                  }
                  return v === undefined ? undefined : structuredClone(v);
                }),
              getAll: () =>
                makeReq(() => [...storeMap.values()].map((v) => structuredClone(v))),
              put: (value: unknown, explicitKey?: string) => {
                const rev =
                  storeName === "designs" && value && typeof value === "object"
                    ? Number((value as Record<string, unknown>).revision)
                    : NaN;
                const delayMs = Number.isFinite(rev) ? (this.delayDesignPutByRevision.get(rev) ?? 0) : 0;
                return makeReq(() => {
                  const recKey =
                    explicitKey ??
                    (keyPath && value && typeof value === "object"
                      ? String((value as Record<string, unknown>)[keyPath])
                      : undefined);
                  if (!recKey) throw new Error("Missing IDB key.");
                  storeMap.set(recKey, structuredClone(value));
                  return recKey;
                }, delayMs);
              },
              delete: (k: string) =>
                makeReq(() => {
                  storeMap.delete(k);
                  return undefined;
                }),
            };
          },
        };
        queueMicrotask(maybeComplete);
        return tx;
      },
    };

    req.result = db;
    queueMicrotask(() => {
      if (stores.size === 0) {
        (req.onupgradeneeded as (() => void) | null)?.();
      }
      (req.onsuccess as (() => void) | null)?.();
    });

    return req as unknown as IDBOpenDBRequest;
  }
}

const origWindow = (globalThis as { window?: unknown }).window;
const origIndexedDb = (globalThis as { indexedDB?: unknown }).indexedDB;
const origLocalStorageDesc = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
const origNavigatorDesc = Object.getOwnPropertyDescriptor(globalThis, "navigator");

function installBrowserEnv() {
  const storage = new FakeStorage();
  const idb = new FakeIndexedDbFactory();
  (globalThis as { window: unknown }).window = { localStorage: storage };
  (globalThis as { indexedDB: unknown }).indexedDB = idb;
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      locks: {
        request: async <T>(_name: string, fn: () => T | Promise<T>): Promise<T> => await fn(),
      },
    },
  });
  return { storage, idb };
}

afterEach(async () => {
  await flushPendingArchitectWrites();
  await flushPendingModuleWrites();
  resetModuleIdbCacheForTests();
  if (origWindow === undefined) delete (globalThis as { window?: unknown }).window;
  else (globalThis as { window?: unknown }).window = origWindow;
  if (origIndexedDb === undefined) delete (globalThis as { indexedDB?: unknown }).indexedDB;
  else (globalThis as { indexedDB?: unknown }).indexedDB = origIndexedDb;
  if (origLocalStorageDesc) Object.defineProperty(globalThis, "localStorage", origLocalStorageDesc);
  else Reflect.deleteProperty(globalThis, "localStorage");
  if (origNavigatorDesc) Object.defineProperty(globalThis, "navigator", origNavigatorDesc);
  else Reflect.deleteProperty(globalThis, "navigator");
});

describe("architectIdb & moduleIdbCache (#2)", () => {
  it("saves via saveArchitectPrimary, verifies readback, and reloads via loadArchitectFromIdb", async () => {
    const { storage } = installBrowserEnv();
    const projectId = "arch-idb-roundtrip";
    const initial = emptyProject(projectId);
    const updated = revise(initial, { ...structuredClone(initial), name: "Updated Residence" });
    const session = loadArchitect(projectId, storage);

    const { session: saved, durable } = saveArchitectPrimary(session, updated);
    assert.equal(saved.blocked, false);
    assert.equal(saved.value.name, "Updated Residence");
    assert.equal(loadArchitectSyncPreferred(projectId).value.name, "Updated Residence");

    const outcome = await durable;
    assert.deepEqual(outcome, { ok: true });
    assert.ok(storage.has(architectKey(projectId)), "small design mirrors to localStorage");

    clearCachedArchitectSession(projectId);
    const reloaded = await loadArchitectFromIdb(projectId);
    assert.equal(reloaded.blocked, false);
    assert.equal(reloaded.value.revision, updated.revision);
    assert.equal(reloaded.value.name, "Updated Residence");

    await deleteArchitectFromIdb(projectId);
  });

  it("offloads oversized (> 150 KB) designs from localStorage and survives localStorage quota exhaustion", async () => {
    const { storage } = installBrowserEnv();
    const projectId = "arch-idb-oversized";
    const base = emptyProject(projectId);
    const levelId = base.levels[0]!.id;
    const bigLines = Array.from({ length: 1400 }, (_, i) => ({
      id: `line-${i}`,
      revision: 1,
      levelId,
      a: [i * 10, 0] as [number, number],
      b: [i * 10 + 500, 1000] as [number, number],
    }));
    const large = validateProject({ ...structuredClone(base), revision: 2, lines: bigLines });
    assert.ok(JSON.stringify(large).length > 150_000, "fixture exceeds 150 KB mirror cap");

    storage.setItem(architectKey(projectId), JSON.stringify(base));
    storage.quotaChars = 100; // Simulate full localStorage

    const session = { value: base, raw: JSON.stringify(base), blocked: false, error: null };
    const { durable } = saveArchitectPrimary(session, large, false, { prevalidated: true });
    const outcome = await durable;
    assert.deepEqual(outcome, { ok: true });
    assert.equal(storage.has(architectKey(projectId)), false, "oversized design removes localStorage copy");

    clearCachedArchitectSession(projectId);
    const loaded = await loadArchitectFromIdb(projectId);
    assert.equal(loaded.blocked, false);
    assert.equal(loaded.value.lines.length, 1400);
  });

  it("reports readback verification failure when IndexedDB returns mismatched bytes", async () => {
    const { idb } = installBrowserEnv();
    const projectId = "arch-idb-readback-fail";
    const base = emptyProject(projectId);
    const next = revise(base, { ...structuredClone(base), name: "Tamper Check" });
    idb.tamperReadbackStore = "designs";

    const { durable } = saveArchitectPrimary(
      { value: base, raw: JSON.stringify(base), blocked: false, error: null },
      next,
    );
    const outcome = await durable;
    assert.equal(outcome.ok, false);
    assert.match(outcome.error ?? "", /readback differed/i);
  });

  it("preserves corrupt legacy keys and recovery snapshots while migrating valid legacy designs & histories", async () => {
    const { storage } = installBrowserEnv();
    const projA = emptyProject("legacy-proj-a");
    const projB = emptyProject("legacy-proj-b");
    const projAUpdated = revise(projA, { ...structuredClone(projA), name: "Legacy A" });
    const histA = encodeArchitectHistoryDiff(projAUpdated, [projA], []);
    assert.ok(histA);

    storage.setItem(architectKey(projAUpdated.id), JSON.stringify(projAUpdated));
    storage.setItem(architectHistoryKey(projAUpdated.id), histA);
    storage.setItem(`xray_architect_${projB.id}`, JSON.stringify(projB));
    storage.setItem(`xray_architect_history_${projB.id}`, histA);
    storage.setItem(`${architectKey(projAUpdated.id)}:recovery:1700000000`, "{recovery-snapshot");
    storage.setItem(architectKey("corrupt-proj"), "{not-valid-json");
    storage.setItem(architectKey("wrong-id-proj"), JSON.stringify(emptyProject("actual-other-id")));
    storage.setItem("transient-render-cache", "x".repeat(160_000));

    const beforeUsage = measureLocalStorageUsage(storage);
    assert.equal(beforeUsage.legacyArchitectKeys, 6); // 4 valid + 2 corrupt (recovery excluded)
    assert.ok(beforeUsage.totalBytes > 320_000);

    const report = await migrateAllLegacyArchitectKeysToIdb(storage);
    assert.equal(report.migratedDesigns, 2);
    assert.equal(report.migratedHistories, 2);
    assert.equal(report.skippedCorrupt, 2);
    assert.ok(report.freedBytes > 320_000);

    // Valid keys freed after readback verification
    assert.equal(storage.has(architectKey(projAUpdated.id)), false);
    assert.equal(storage.has(architectHistoryKey(projAUpdated.id)), false);
    assert.equal(storage.has(`xray_architect_${projB.id}`), false);
    assert.equal(storage.has(`xray_architect_history_${projB.id}`), false);
    assert.equal(storage.has("transient-render-cache"), false);

    // Corrupt keys & recovery snapshots preserved untouched
    assert.equal(storage.getItem(architectKey("corrupt-proj")), "{not-valid-json");
    assert.ok(storage.has(architectKey("wrong-id-proj")));
    assert.equal(storage.getItem(`${architectKey(projAUpdated.id)}:recovery:1700000000`), "{recovery-snapshot");

    // Migrated designs load cleanly from IDB
    clearCachedArchitectSession(projAUpdated.id);
    const loadedA = await loadArchitectFromIdb(projAUpdated.id);
    assert.equal(loadedA.blocked, false);
    assert.equal(loadedA.value.name, "Legacy A");

    const afterUsage = measureLocalStorageUsage(storage);
    assert.equal(afterUsage.legacyArchitectKeys, 2); // only the 2 preserved corrupt keys remain
    assert.ok(afterUsage.totalBytes < 100_000);
  });

  it("leaves legacy key untouched if migration readback verification fails", async () => {
    const storage = new FakeStorage();
    const proj = emptyProject("verify-fail-proj");
    const raw = JSON.stringify(proj);
    storage.setItem(architectKey(proj.id), raw);

    const report = await migrateAllLegacyArchitectKeysToIdb(storage, {
      getDesign: async () => ({ projectId: proj.id, raw: "corrupted-readback", revision: 1, updatedAt: "" }),
      putDesign: async () => {},
      getHistory: async () => null,
      putHistory: async () => {},
    });
    assert.equal(report.migratedDesigns, 0);
    assert.equal(storage.getItem(architectKey(proj.id)), raw);
  });

  it("hydrates xray-workspace-modules-v1 IDB cache, offloads inactive/oversized records, and preserves corrupt bytes", async () => {
    const { storage } = installBrowserEnv();
    const activeId = "mod-active";
    const inactiveId = "mod-inactive";
    const activeBooks = JSON.stringify(emptyPriceBookLibrary(activeId));
    const inactiveBooks = JSON.stringify(emptyPriceBookLibrary(inactiveId));
    const oversizedLog = JSON.stringify({
      projectId: activeId,
      entries: [
        {
          id: "e1",
          kind: "takeoff-summary-csv",
          filename: "a".repeat(160_000) + ".csv",
          at: "2026-12-14T00:00:00.000Z",
          basis: "project",
          revision: 1,
          sha256: "a".repeat(64),
          bytes: 10,
        },
      ],
    });
    const corruptBooksKey = priceBookKey("corrupt-books");

    storage.setItem(priceBookKey(activeId), activeBooks);
    storage.setItem(priceBookKey(inactiveId), inactiveBooks);
    storage.setItem(exportLogKey(activeId), oversizedLog);
    storage.setItem(corruptBooksKey, "{corrupt-pricebooks");

    const report = await hydrateModuleIdbCache(activeId, storage);
    assert.equal(report.migratedToIdb, 3);
    assert.equal(report.offloadedLocalKeys, 2); // inactiveBooks + oversizedLog
    assert.equal(report.skippedCorrupt, 1);

    // Active small priceBooks remains in localStorage for synchronous PriceBookPanel reads;
    // inactive priceBooks & oversized exportLog are offloaded from localStorage
    assert.equal(storage.getItem(priceBookKey(activeId)), activeBooks);
    assert.equal(storage.has(priceBookKey(inactiveId)), false);
    assert.equal(storage.has(exportLogKey(activeId)), false);
    assert.equal(storage.getItem(corruptBooksKey), "{corrupt-pricebooks");

    // Synchronous and async reads still resolve offloaded records
    assert.equal(readModuleRecordSync(priceBookKey(inactiveId), storage), inactiveBooks);
    assert.equal(readModuleRecordSync(exportLogKey(activeId), storage), oversizedLog);
    assert.equal(await readModuleRecordAsync(priceBookKey(inactiveId), storage), inactiveBooks);

    // Adapter mirrors writes and offloads inactive/oversized records while custom mock Storage passes through
    const adapter = createModuleStorageAdapter(storage, activeId)!;
    assert.equal(adapter.getItem(exportLogKey(activeId)), oversizedLog);
    const customMock = new FakeStorage();
    assert.equal(wrapModuleStorageIfBrowser(customMock, activeId), customMock);
    assert.notEqual(wrapModuleStorageIfBrowser(storage, activeId), storage);

    // Switching to inactiveId restores its small priceBooks copy into localStorage
    const switchReport = await hydrateModuleIdbCache(inactiveId, storage);
    assert.equal(switchReport.restoredActiveKeys, 1);
    assert.equal(storage.getItem(priceBookKey(inactiveId)), inactiveBooks);
    assert.equal(storage.has(priceBookKey(activeId)), false);

    writeModuleRecord(exportLogKey(inactiveId), oversizedLog, storage, { activeProjectId: inactiveId });
    assert.equal(storage.has(exportLogKey(inactiveId)), false);
    assert.equal(readModuleRecordSync(exportLogKey(inactiveId), storage), oversizedLog);

    await deleteModuleRecordsFromIdb(inactiveId);
    assert.equal(await readModuleRecordAsync(priceBookKey(inactiveId), storage), null);
  });

  it("serializes concurrent saveArchitectPrimary writes per projectId so a slower rev2 never overwrites a faster rev3", async () => {
    const { idb, storage } = installBrowserEnv();
    const projectId = "arch-concurrent-write";
    const rev1 = emptyProject(projectId);
    const rev2 = revise(rev1, { ...structuredClone(rev1), name: "Revision 2 (slow)" });
    const rev3 = revise(rev2, { ...structuredClone(rev2), name: "Revision 3 (fast)" });

    idb.delayDesignPutByRevision.set(rev2.revision, 30);
    idb.delayDesignPutByRevision.set(rev3.revision, 0);

    const session1 = loadArchitect(projectId, storage);
    const first = saveArchitectPrimary(session1, rev2);
    const second = saveArchitectPrimary(first.session, rev3);

    const [outcome2, outcome3] = await Promise.all([first.durable, second.durable]);
    assert.deepEqual(outcome2, { ok: true });
    assert.deepEqual(outcome3, { ok: true });

    clearCachedArchitectSession(projectId);
    const reloaded = await loadArchitectFromIdb(projectId);
    assert.equal(reloaded.blocked, false);
    assert.equal(reloaded.value.revision, rev3.revision);
    assert.equal(reloaded.value.name, "Revision 3 (fast)");
  });

  it("coalesces concurrent migrateAllLegacyArchitectKeysToIdb() calls onto a single in-flight sweep", async () => {
    const { storage } = installBrowserEnv();
    const proj = emptyProject("single-flight-legacy");
    storage.setItem(architectKey(proj.id), JSON.stringify(proj));

    const first = migrateAllLegacyArchitectKeysToIdb(storage);
    const second = migrateAllLegacyArchitectKeysToIdb(storage);
    assert.equal(first, second, "concurrent calls share the exact same in-flight promise");

    const [r1, r2] = await Promise.all([first, second]);
    assert.equal(r1, r2);
    assert.equal(r1.migratedDesigns, 1);
    assert.equal(storage.has(architectKey(proj.id)), false);
  });

  it("keeps readBrowserPriceBooks, savePriceBooks, hydrateModuleIdbCache, and workspaceRestoreStorage coherent for > 150 KB offloaded records", async () => {
    const { storage } = installBrowserEnv();
    const projectId = "pricebooks-coherence-large";
    const rows = Array.from({ length: 1200 }, (_, i) => ({
      sourceLine: i + 1,
      stockCode: `CODE-${i}`,
      description: `Galvanised structural post & hardware specification item ${i} with extended description`,
      unit: "each",
      rate: 25.5,
    }));
    const largeImport: PriceImport = {
      metadata: {
        supplier: "Coherence Supplier",
        currency: "AUD",
        amountDecimals: 2,
        taxBasis: "exclusive",
        taxPercent: 10,
        effectiveDate: "2026-12-14",
        sourceReference: "Coherence test",
      },
      source: {
        fileName: "large.csv",
        sha256: "a".repeat(64),
        sizeBytes: 120_000,
        delimiter: ",",
        kind: "csv",
        headers: ["Stock code", "Description", "Unit", "Rate"],
        mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 },
      },
      rows,
    };

    const initialSession = readBrowserPriceBooks(projectId);
    const nextLibrary = appendPriceBookRevision(
      initialSession.value,
      largeImport,
      "Large Supplier Book",
      null,
      () => "00000000-0000-4000-8000-000000000101",
      "2026-12-14T00:00:00.000Z",
    );
    const largeRaw = JSON.stringify(nextLibrary);
    assert.ok(largeRaw.length > 150_000, `expected > 150 KB payload, got ${largeRaw.length}`);

    const saved = await savePriceBooks(initialSession, nextLibrary);
    assert.equal(saved.blocked, false);
    assert.equal(storage.has(priceBookKey(projectId)), false, "> 150 KB active priceBooks is offloaded from localStorage");

    // Re-hydrating on reload keeps > 150 KB active priceBooks offloaded while readBrowserPriceBooks still reads all 1200 rows
    const hydrateReport = await hydrateModuleIdbCache(projectId, storage);
    assert.equal(hydrateReport.restoredActiveKeys, 0);
    assert.equal(storage.has(priceBookKey(projectId)), false);

    const reopened = readBrowserPriceBooks(projectId);
    assert.equal(reopened.blocked, false);
    assert.equal(reopened.value.books[0]?.revisions[0]?.rows.length, 1200);

    // workspaceRestoreStorage CAS detects mismatch and cleanly restores to a smaller library
    const pbKey = priceBookKey(projectId);
    await assert.rejects(
      compareWriteLocalRestore(
        { storage: "local", key: pbKey, label: "Supplier price books", before: "wrong", after: largeRaw },
        "wrong",
        largeRaw,
      ),
      /changed before restoration/i,
    );

    const smallRestored = JSON.stringify(emptyPriceBookLibrary(projectId));
    await compareWriteLocalRestore(
      { storage: "local", key: pbKey, label: "Supplier price books", before: largeRaw, after: smallRestored },
      largeRaw,
      smallRestored,
    );
    assert.equal(storage.getItem(pbKey), smallRestored);
    assert.equal(readBrowserPriceBooks(projectId).value.books.length, 0);

    // Offloaded architectural design CAS & restore coherence via compareWriteLocalRestore
    const archProj = emptyProject(projectId);
    const archNext = revise(archProj, { ...structuredClone(archProj), name: "Restored Offloaded Design" });
    const archRaw = JSON.stringify(archProj);
    const archNextRaw = JSON.stringify(archNext);
    await saveArchitectPrimary(loadArchitect(projectId, storage), archProj).durable;
    storage.removeItem(architectKey(projectId)); // Simulate offloaded localStorage absence
    clearCachedArchitectSession(projectId);
    assert.equal(await readArchitectRawForBackup(projectId), archRaw);

    await assert.rejects(
      compareWriteLocalRestore(
        { storage: "local", key: architectKey(projectId), label: "Architectural design", before: "stale", after: archNextRaw },
        "stale",
        archNextRaw,
      ),
      /changed before restoration/i,
    );
    await compareWriteLocalRestore(
      { storage: "local", key: architectKey(projectId), label: "Architectural design", before: archRaw, after: archNextRaw },
      archRaw,
      archNextRaw,
    );
    assert.equal((await loadArchitectFromIdb(projectId)).value.name, "Restored Offloaded Design");
  });

  it("hydrates restored architectural designs from IndexedDB into ModelCheckPanel & Studio even after startup migration clears localStorage", async () => {
    const { storage } = installBrowserEnv();
    const projectId = "restored-checks-hydration";
    const base = demonstration(projectId);
    const restored = revise(base, {
      ...structuredClone(base),
      name: "Lot 412 Restored House",
    });
    const restoredRaw = JSON.stringify(restored);
    const expectedWalls = restored.walls.length;
    assert.ok(expectedWalls >= 4);

    // 1. Simulate clean-profile restore writing the architectural design
    await compareWriteLocalRestore(
      { storage: "local", key: architectKey(projectId), label: "Architectural design", before: null, after: restoredRaw },
      null,
      restoredRaw,
    );
    assert.equal(loadArchitectSyncPreferred(projectId).value.walls.length, expectedWalls);

    // 2. Simulate full reload + Studio startup migration clearing the duplicate localStorage key
    clearCachedArchitectSession(projectId);
    const mig = await migrateAllLegacyArchitectKeysToIdb(storage);
    assert.equal(mig.removedStaleDuplicates, 1);
    assert.equal(storage.getItem(architectKey(projectId)), null);

    // Without loadArchitectFromIdb, a sync-only reader sees an empty design!
    assert.equal(loadArchitectSyncPreferred(projectId).raw, null);

    // 3. Subscribing + hydrating via loadArchitectFromIdb (the ModelCheckPanel & Studio pattern) restores live access
    const notified: string[] = [];
    const unsub = subscribeCachedArchitect((id) => notified.push(id));
    try {
      const hydrated = await loadArchitectFromIdb(projectId);
      assert.equal(hydrated.blocked, false);
      assert.equal(hydrated.value.walls.length, expectedWalls);
      assert.equal(hydrated.value.name, "Lot 412 Restored House");
      assert.ok(notified.includes(projectId));
      assert.equal(loadArchitectSyncPreferred(projectId).value.walls.length, expectedWalls);
    } finally {
      unsub();
    }

    // 4. Static regression contract: both ModelCheckPanel and Studio must hydrate active projects from IndexedDB
    const modelCheckSrc = readFileSync(new URL("../ModelCheckPanel.tsx", import.meta.url), "utf8");
    const studioSrc = readFileSync(new URL("../Studio.tsx", import.meta.url), "utf8");
    assert.match(modelCheckSrc, /loadArchitectFromIdb\s*\(\s*projectId\s*\)/);
    assert.match(studioSrc, /loadArchitectFromIdb\s*\(/);
  });
});
