import type { MaterialsRecordPort } from "./projectDuplicateModules.ts";
import type { ProjectRecordStore } from "./projectData.ts";
import { SITE_BACKDROP_DB } from "./siteBackdropStore.ts";

/**
 * B-08 / B-03: the browser (IndexedDB) side of a project's stored records.
 *
 * Each store here belongs to another module, which owns its schema. Deleting or counting a project's rows must never
 * CREATE a database that the app has not made yet (a bare database with no stores would break that module the next time it
 * opens it), so the databases are opened only if they already exist: the version-change request is aborted when the
 * database would have been new. The names below are the owning modules' own; the browser journey in
 * proof/growth/2026-10-27-b08-bin-retention seeds every one through that module's own save function and then deletes, so a
 * renamed store shows up as a failed journey.
 */
const MATERIALS_DB = "xray-project-materials-v1", CHAT_DB = "xray-chat-history-v1", FILES_DB = "xray-assistant-files-v1",
  WORK_DB = "xray-governed-work-v1", SITES_DB = "xray-project-sites-v1", CONTEXT_DB = "xray-assistant-context-v1";

function openExisting(name: string): Promise<IDBDatabase | null> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { resolve(null); return; }
    const request = indexedDB.open(name, 1);
    let absent = false;
    request.onupgradeneeded = () => { absent = true; request.transaction?.abort(); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { if (absent) resolve(null); else reject(request.error ?? Error(`${name} could not be opened.`)); };
    request.onblocked = () => reject(Error(`${name} is blocked by another open window.`));
  });
}
const done = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error ?? Error("Storage request failed.")); });
const finished = (tx: IDBTransaction) => new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error ?? Error("Storage transaction was aborted.")); tx.onerror = () => { /* the abort reports it */ }; });

/** Runs `use` on the database if it exists; `none` when it does not. The connection is always closed. */
async function withExisting<T>(name: string, none: T, use: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await openExisting(name);
  if (!db) return none;
  try { return await use(db); } finally { db.close(); }
}

// A materials restore keeps the replaced register beside the live one, keyed "<projectId>:recovery:<uuid>"; those rows are the project's too.
const recoveryRows = (projectId: string) => IDBKeyRange.bound(projectId + ":recovery:", projectId + ":recovery:" + String.fromCharCode(0xffff));
const materials: ProjectRecordStore = {
  id: "materials", label: "Project materials",
  count: projectId => withExisting(MATERIALS_DB, 0, async db => {
    const store = db.transaction("inventories").objectStore("inventories");
    return (await done(store.count(projectId))) + (await done(store.count(recoveryRows(projectId))));
  }),
  remove: projectId => withExisting(MATERIALS_DB, 0, async db => {
    const tx = db.transaction("inventories", "readwrite"), store = tx.objectStore("inventories");
    const n = (await done(store.count(projectId))) + (await done(store.count(recoveryRows(projectId))));
    store.delete(projectId); store.delete(recoveryRows(projectId)); await finished(tx); return n;
  }),
};

// The assistant's rolling context log (assistant/contextLogStore.ts): one row per finished turn, indexed by jobId, and one profile
// row keyed by jobId. Both describe the project in the person's own words.
const contextLog: ProjectRecordStore = {
  id: "context-log", label: "Assistant context notes",
  count: projectId => withExisting(CONTEXT_DB, 0, async db => {
    const tx = db.transaction(["entries", "profile"]);
    return (await done(tx.objectStore("entries").index("jobId").count(projectId))) + (await done(tx.objectStore("profile").count(projectId)));
  }),
  remove: projectId => withExisting(CONTEXT_DB, 0, async db => {
    const tx = db.transaction(["entries", "profile"], "readwrite"), entries = tx.objectStore("entries"), profile = tx.objectStore("profile");
    const keys = await done(entries.index("jobId").getAllKeys(projectId)), profiles = await done(profile.count(projectId));
    for (const key of keys) entries.delete(key);
    profile.delete(projectId);
    await finished(tx); return keys.length + profiles;
  }),
};

const chat: ProjectRecordStore = {
  id: "chat", label: "Assistant conversations",
  count: projectId => withExisting(CHAT_DB, 0, async db => {
    const found = await done(db.transaction("projects").objectStore("projects").get(projectId)) as { threads?: unknown[] } | undefined;
    return found ? (Array.isArray(found.threads) ? found.threads.length : 1) : 0;
  }),
  remove: projectId => withExisting(CHAT_DB, 0, async db => {
    const tx = db.transaction("projects", "readwrite"), store = tx.objectStore("projects");
    const found = await done(store.get(projectId)) as { threads?: unknown[] } | undefined;
    store.delete(projectId); await finished(tx);
    return found ? (Array.isArray(found.threads) ? found.threads.length : 1) : 0;
  }),
};

const files: ProjectRecordStore = {
  id: "assistant-files", label: "Assistant files",
  count: projectId => withExisting(FILES_DB, 0, db => done(db.transaction("metadata").objectStore("metadata").index("projectId").count(projectId))),
  remove: projectId => withExisting(FILES_DB, 0, async db => {
    const tx = db.transaction(["metadata", "content"], "readwrite"), metadata = tx.objectStore("metadata"), content = tx.objectStore("content");
    const ids = await done(metadata.index("projectId").getAllKeys(projectId));
    for (const id of ids) { content.delete(id); metadata.delete(id); }
    await finished(tx); return ids.length;
  }),
};

const work: ProjectRecordStore = {
  id: "work-packets", label: "Assistant task records",
  count: projectId => withExisting(WORK_DB, 0, db => done(db.transaction("packets").objectStore("packets").index("projectId").count(projectId))),
  remove: projectId => withExisting(WORK_DB, 0, async db => {
    const tx = db.transaction(["packets", "events"], "readwrite"), packets = tx.objectStore("packets"), events = tx.objectStore("events");
    const ids = await done(packets.index("projectId").getAllKeys(projectId));
    for (const id of ids) {
      const eventKeys = await done(events.index("packetId").getAllKeys(id as IDBValidKey));
      for (const key of eventKeys) events.delete(key);
      packets.delete(id);
    }
    await finished(tx); return ids.length;
  }),
};

// Saved sites are keyed [projectId, id] in both stores, so one key range covers a project.
const siteRange = (projectId: string) => IDBKeyRange.bound([projectId], [projectId, []]);
const sites: ProjectRecordStore = {
  id: "sites", label: "Saved site models",
  count: projectId => withExisting(SITES_DB, 0, db => done(db.transaction("summaries").objectStore("summaries").count(siteRange(projectId)))),
  remove: projectId => withExisting(SITES_DB, 0, async db => {
    const tx = db.transaction(["summaries", "files"], "readwrite"), summaries = tx.objectStore("summaries"), n = await done(summaries.count(siteRange(projectId)));
    summaries.delete(siteRange(projectId)); tx.objectStore("files").delete(siteRange(projectId));
    await finished(tx); return n;
  }),
};

// A single row holds the local panorama and measured boxes. Count by key without decoding the image.
const backdrop: ProjectRecordStore = {
  id: "site-backdrop", label: "Site backdrop and measured objects",
  count: projectId => withExisting(SITE_BACKDROP_DB, 0, db => done(db.transaction("backdrops").objectStore("backdrops").count(projectId))),
  remove: projectId => withExisting(SITE_BACKDROP_DB, 0, async db => {
    const tx = db.transaction("backdrops", "readwrite"), store = tx.objectStore("backdrops");
    const count = await done(store.count(projectId));
    if (count) store.delete(projectId);
    await finished(tx);
    return count;
  }),
};

/** Every IndexedDB record family a project owns that a permanent delete removes. Saved backups are deliberately not in it. */
export const browserProjectRecordStores = (): ProjectRecordStore[] => [materials, chat, contextLog, files, work, sites, backdrop];

/** The project materials database, for copying a project's materials into its duplicate. */
export function browserMaterialsPort(): MaterialsRecordPort {
  const open = () => new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(MATERIALS_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("inventories");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? Error("The material database could not be opened."));
    request.onblocked = () => reject(Error("Material database is blocked by another open version."));
  });
  return {
    read: async projectId => withExisting(MATERIALS_DB, null as string | null, async db => {
      const value = await done(db.transaction("inventories").objectStore("inventories").get(projectId));
      return typeof value === "string" ? value : null;
    }),
    write: async (projectId, raw) => {
      const db = await open();
      try { const tx = db.transaction("inventories", "readwrite"), store = tx.objectStore("inventories"); if (await done(store.count(projectId))) throw Error("The new project already has project materials; refusing to overwrite them."); store.put(raw, projectId); await finished(tx); }
      finally { db.close(); }
    },
    remove: async projectId => { await materials.remove(projectId); },
  };
}
