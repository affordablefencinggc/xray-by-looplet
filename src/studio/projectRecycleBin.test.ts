import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultJob } from "./domain.ts";
import {
  PROJECT_REGISTRY_KEY, ASSISTANT_PROJECT_TABS_KEY, emptyRegistry, parseRegistry, serializeRegistry, shelfKey, upsertEntry, readRegistryStrict,
} from "./projectRegistry.ts";
import { FENCING_JOB_STORAGE_KEY } from "./persistence.ts";
import { compressBinnedProject, PURGE_EXPIRED_CONFIRMATION, binRetention, describeProjectDeletion, expiredBinEntries, libraryEntries, moveProjectToBin, permanentlyDeleteProject, purgeExpiredBin, restoreProjectFromBin } from "./projectRecycleBin.ts";
import { keyBelongsToProject, projectLocalKeys } from "./projectData.ts";

/** Synthetic B-08 fixture: invented projects, no customer data. */
const T = "2026-10-22T00:00:00.000Z";
const doc = { id: "doc-a", name: "plan.svg", kind: "svg" as const, importedAt: T, pageCount: 1, sha256: "a".repeat(64), source: "web" as const };
function job(id: string, name: string) { return { ...createDefaultJob(T), id, name, documents: id === "job-open" ? [] : [doc], activeDocumentId: id === "job-open" ? null : doc.id }; }
function world() {
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k),
    get length() { return store.size; }, key: (i: number) => [...store.keys()][i] ?? null };
  const open = job("job-open", "Open project"), target = job("job-1", "Garden wall"), sibling = job("job-10", "Garden wall two");
  store.set(FENCING_JOB_STORAGE_KEY, JSON.stringify(open));
  let registry = emptyRegistry();
  for (const j of [open, target, sibling]) registry = upsertEntry(registry, j);
  store.set(PROJECT_REGISTRY_KEY, serializeRegistry(registry));
  for (const j of [target, sibling]) {
    store.set(shelfKey(j.id), JSON.stringify(j));
    store.set(`xray:price-books:v1:${j.id}`, "books-" + j.id);
    store.set(`xray:architect:v1:${j.id}`, "arch-" + j.id);
    store.set(`xray:bom-state:v1:${j.id}`, "bom-" + j.id);
  }
  store.set("xray:reference-price-sheet:v2", "global rates");
  store.set(ASSISTANT_PROJECT_TABS_KEY, JSON.stringify(["job-1", "job-10", "job-open"]));
  const plans = new Map<string, Set<string>>([["job-1", new Set(["doc-a"])], ["job-10", new Set(["doc-a"])]]);
  const photos = new Map<string, Set<string>>([["job-1", new Set(["p1", "p2"])], ["job-10", new Set(["p1"])]]);
  const stores = {
    plans: { remove: async (p: string, d: string) => void plans.get(p)?.delete(d) },
    photos: { delete: async (p: string, id: string) => void photos.get(p)?.delete(id), list: async (p: string) => [...(photos.get(p) ?? [])].map(id => ({ id })) as never },
  };
  return { store, storage, stores, plans, photos, raw: () => store.get(PROJECT_REGISTRY_KEY)! };
}

test("moving to the bin only flags the registry entry; every record, shelf and asset stays", () => {
  const w = world(), before = new Map(w.store);
  const next = moveProjectToBin(w.storage, "job-1", w.raw(), T);
  assert.equal(next.entries.find(e => e.id === "job-1")!.deletedAt, T);
  for (const [k, v] of before) if (k !== PROJECT_REGISTRY_KEY) assert.equal(w.store.get(k), v, k);
  assert.deepEqual(w.plans.get("job-1"), new Set(["doc-a"]));
  assert.equal(readRegistryStrict(w.storage).entries.find(e => e.id === "job-1")!.deletedAt, T);
});

test("restoring returns the registry to exactly what it was", () => {
  const w = world(), original = w.raw();
  moveProjectToBin(w.storage, "job-1", w.raw(), T);
  restoreProjectFromBin(w.storage, "job-1", w.raw());
  assert.equal(w.raw(), original);
});

test("the open project, a stale registry, a missing shelf and a repeat move are all refused", () => {
  const w = world();
  assert.throws(() => moveProjectToBin(w.storage, "job-open", w.raw(), T), /open another project/i);
  assert.throws(() => moveProjectToBin(w.storage, "job-1", w.raw() + " ", T), /changed/i);
  w.store.delete(shelfKey("job-10"));
  assert.throws(() => moveProjectToBin(w.storage, "job-10", w.raw(), T), /saved record/i);
  moveProjectToBin(w.storage, "job-1", w.raw(), T);
  assert.throws(() => moveProjectToBin(w.storage, "job-1", w.raw(), T), /already/i);
});

test("the library views keep binned projects out of Active and Archived", () => {
  const w = world();
  moveProjectToBin(w.storage, "job-1", w.raw(), T);
  const reg = readRegistryStrict(w.storage);
  assert.deepEqual(libraryEntries(reg, "active").map(e => e.id).sort(), ["job-10", "job-open"]);
  assert.deepEqual(libraryEntries(reg, "bin").map(e => e.id), ["job-1"]);
  assert.deepEqual(libraryEntries(reg, "archived"), []);
});

test("the deleted flag survives registry parse, serialize and a later save of the same project", () => {
  const w = world();
  moveProjectToBin(w.storage, "job-1", w.raw(), T);
  const reg = parseRegistry(w.raw());
  assert.equal(parseRegistry(serializeRegistry(reg)).entries.find(e => e.id === "job-1")!.deletedAt, T);
  const again = upsertEntry(reg, { ...job("job-1", "Garden wall"), updatedAt: "2026-10-23T00:00:00.000Z" });
  assert.equal(again.entries.find(e => e.id === "job-1")!.deletedAt, T);
});

test("permanent delete needs the project in the bin and its exact name typed", async () => {
  const w = world();
  await assert.rejects(permanentlyDeleteProject(w.storage, "job-1", w.raw(), "Garden wall", w.stores), /recycle bin/i);
  moveProjectToBin(w.storage, "job-1", w.raw(), T);
  for (const wrong of ["", "garden wall", "Garden wall ", "Garden"]) await assert.rejects(permanentlyDeleteProject(w.storage, "job-1", w.raw(), wrong, w.stores), /type the project name/i);
  assert.ok(w.store.has(shelfKey("job-1")));
});

test("permanent delete removes only that project's records, assets and tab", async () => {
  const w = world();
  moveProjectToBin(w.storage, "job-1", w.raw(), T);
  const result = await permanentlyDeleteProject(w.storage, "job-1", w.raw(), "Garden wall", w.stores);
  assert.deepEqual([...w.store.keys()].filter(k => /job-1(?![0-9])/.test(k)), [], "no key of the deleted project remains");
  for (const key of [shelfKey("job-1"), "xray:price-books:v1:job-1", "xray:architect:v1:job-1", "xray:bom-state:v1:job-1"]) assert.equal(w.store.has(key), false, key);
  for (const key of [shelfKey("job-10"), "xray:price-books:v1:job-10", "xray:architect:v1:job-10", "xray:reference-price-sheet:v2", FENCING_JOB_STORAGE_KEY]) assert.equal(w.store.has(key), true, key);
  assert.equal(readRegistryStrict(w.storage).entries.some(e => e.id === "job-1"), false);
  assert.deepEqual(JSON.parse(w.store.get(ASSISTANT_PROJECT_TABS_KEY)!), ["job-10", "job-open"]);
  assert.deepEqual(w.plans.get("job-1"), new Set());
  assert.deepEqual(w.photos.get("job-1"), new Set());
  assert.deepEqual(w.plans.get("job-10"), new Set(["doc-a"]), "the other project's plan is untouched");
  assert.deepEqual(w.photos.get("job-10"), new Set(["p1"]));
  assert.equal(result.removedPhotos, 2);
  assert.equal(result.removedPlans, 1);
});

test("a failed asset removal leaves the project in the bin with its records intact for a retry", async () => {
  const w = world();
  moveProjectToBin(w.storage, "job-1", w.raw(), T);
  const failing = { ...w.stores, photos: { ...w.stores.photos, delete: async () => { throw Error("disk error"); } } };
  await assert.rejects(permanentlyDeleteProject(w.storage, "job-1", w.raw(), "Garden wall", failing), /disk error/);
  assert.equal(readRegistryStrict(w.storage).entries.find(e => e.id === "job-1")!.deletedAt, T);
  assert.ok(w.store.has(shelfKey("job-1")));
  assert.ok(w.store.has("xray:price-books:v1:job-1"));
  await permanentlyDeleteProject(w.storage, "job-1", w.raw(), "Garden wall", w.stores);
  assert.equal(w.store.has(shelfKey("job-1")), false);
});

// ---- B-08 boundary work: every key shape, every record store, a retention period and an explicit purge of expired items.
const trialSha = "c".repeat(64), docSha = "a".repeat(64);
const extraKeys = (id: string) => [
  `xray:connection-trial:${id}:${trialSha}`, `xray.industry-drafts.v1:${id}`,
  `xray.sheet-lifecycle.v1:${JSON.stringify([id, "doc-a", docSha, "2026-10-22T00:00:00.000Z", 1])}`,
  `xray:architect:history:v1:${id}`, `xray:migration-audit:v1:${id}`, `xray:framing-defaults:v3:${id}`, `xray:source-takeoff:v1:${id}:${docSha}`,
];
function recordStores() {
  const rows = new Map<string, Map<string, number>>();
  for (const store of ["materials", "chat", "files"]) rows.set(store, new Map([["job-1", store === "files" ? 2 : 1], ["job-10", 1]]));
  const log: string[] = [];
  const make = (id: string, label: string) => ({ id, label,
    count: async (projectId: string) => rows.get(id)!.get(projectId) ?? 0,
    remove: async (projectId: string) => { log.push(`${id}:${projectId}`); const n = rows.get(id)!.get(projectId) ?? 0; rows.get(id)!.delete(projectId); return n; } });
  return { rows, log, list: [make("materials", "Project materials"), make("chat", "Assistant conversations"), make("files", "Assistant files")] };
}

test("permanent delete removes every key shape the app writes for the project, and none of a neighbour's", async () => {
  const w = world();
  for (const key of [...extraKeys("job-1"), ...extraKeys("job-10")]) w.store.set(key, "x");
  moveProjectToBin(w.storage, "job-1", w.raw(), T);
  const result = await permanentlyDeleteProject(w.storage, "job-1", w.raw(), "Garden wall", w.stores);
  for (const key of extraKeys("job-1")) assert.equal(w.store.has(key), false, `${key} should be gone`);
  for (const key of extraKeys("job-10")) assert.equal(w.store.has(key), true, `${key} belongs to job-10 and must stay`);
  assert.equal(result.removedKeys.length, 4 + extraKeys("job-1").length, "the shelf, price books, architect and BOM keys plus every extra shape");
});

test("permanent delete also removes the project's records held outside localStorage, by exact project id", async () => {
  const w = world(), records = recordStores();
  moveProjectToBin(w.storage, "job-1", w.raw(), T);
  const result = await permanentlyDeleteProject(w.storage, "job-1", w.raw(), "Garden wall", { ...w.stores, records: records.list });
  assert.deepEqual(records.log.sort(), ["chat:job-1", "files:job-1", "materials:job-1"]);
  assert.deepEqual(result.removedRecords.map(r => [r.id, r.count]), [["materials", 1], ["chat", 1], ["files", 2]]);
  for (const store of records.rows.values()) assert.equal(store.get("job-10"), 1, "the neighbour's records are untouched");
});

test("a record store that fails leaves the project in the bin, with its local records, for a retry", async () => {
  const w = world(), records = recordStores();
  moveProjectToBin(w.storage, "job-1", w.raw(), T);
  const failing = { ...records.list[1], remove: async () => { throw Error("chat storage is locked"); } };
  await assert.rejects(permanentlyDeleteProject(w.storage, "job-1", w.raw(), "Garden wall", { ...w.stores, records: [records.list[0], failing, records.list[2]] }), /chat storage is locked/);
  assert.equal(readRegistryStrict(w.storage).entries.find(e => e.id === "job-1")!.deletedAt, T);
  assert.ok(w.store.has(shelfKey("job-1")) && w.store.has("xray:price-books:v1:job-1"));
  await permanentlyDeleteProject(w.storage, "job-1", w.raw(), "Garden wall", { ...w.stores, records: records.list });
  assert.equal(w.store.has(shelfKey("job-1")), false);
});

test("the delete review counts exactly what would go before anything is deleted", async () => {
  const w = world(), records = recordStores();
  for (const key of extraKeys("job-1")) w.store.set(key, "x");
  const photo = (pid: string, order: number) => ({ id: pid, revision: 1, name: pid + ".png", mimeType: "image/png", sizeBytes: 10, sha256: "d".repeat(64), order, addedAt: T, updatedAt: T, capturedAt: null, source: "web" as const, caption: "", runIds: [], gateIds: [] });
  w.store.set(shelfKey("job-1"), JSON.stringify({ ...job("job-1", "Garden wall"), photos: [photo("p1", 0), photo("p2", 1)] }));
  const review = await describeProjectDeletion(w.storage, "job-1", w.stores, records.list);
  assert.equal(review.keys, 4 + extraKeys("job-1").length);
  assert.deepEqual(review.records.map(r => [r.label, r.count]), [["Project materials", 1], ["Assistant conversations", 1], ["Assistant files", 2]]);
  assert.equal(review.plans, 1);
  assert.equal(review.photos, 2);
  assert.ok(w.store.has(shelfKey("job-1")), "describing deletes nothing");
  assert.deepEqual(records.log, []);
});

test("the built-in sample drawing is not counted or reported as a stored original", async () => {
  const w = world(), records = recordStores();
  const sample = { ...doc, id: "doc-sample", source: "sample" as const };
  const withSample = { ...job("job-1", "Garden wall"), documents: [doc, sample] };
  w.store.set(shelfKey("job-1"), JSON.stringify(withSample));
  assert.equal((await describeProjectDeletion(w.storage, "job-1", w.stores, records.list)).plans, 1);
  moveProjectToBin(w.storage, "job-1", w.raw(), T);
  assert.equal((await permanentlyDeleteProject(w.storage, "job-1", w.raw(), "Garden wall", w.stores)).removedPlans, 1);
});

test("a binned project reports its retention: 30 days from the day it was binned", () => {
  const w = world();
  moveProjectToBin(w.storage, "job-1", w.raw(), "2026-10-01T00:00:00.000Z");
  const entry = readRegistryStrict(w.storage).entries.find(e => e.id === "job-1")!;
  assert.equal(binRetention(entry, new Date("2026-10-10T00:00:00.000Z")).daysLeft, 21);
  assert.equal(binRetention(entry, new Date("2026-10-31T00:00:00.000Z")).expired, true);
  assert.equal(binRetention({ ...entry, deletedAt: undefined }, new Date("2030-01-01T00:00:00.000Z")).expired, false, "a project that is not binned is never expired");
});

test("only binned projects past their period are listed as expired; a young one, an unbinned one and a damaged date are not", () => {
  const w = world();
  moveProjectToBin(w.storage, "job-1", w.raw(), "2026-09-01T00:00:00.000Z");
  moveProjectToBin(w.storage, "job-10", w.raw(), "2026-10-20T00:00:00.000Z");
  const now = new Date("2026-10-25T00:00:00.000Z");
  assert.deepEqual(expiredBinEntries(readRegistryStrict(w.storage), now).map(e => e.id), ["job-1"]);
  const damaged = { ...readRegistryStrict(w.storage), entries: readRegistryStrict(w.storage).entries.map(e => e.id === "job-10" ? { ...e, deletedAt: "garbage" } : e) };
  assert.deepEqual(expiredBinEntries(damaged, new Date("2030-01-01T00:00:00.000Z")).map(e => e.id), ["job-1"]);
});

test("purging expired items needs the typed phrase, removes only expired binned projects, and never the open or a young one", async () => {
  const w = world(), records = recordStores();
  moveProjectToBin(w.storage, "job-1", w.raw(), "2026-09-01T00:00:00.000Z");
  moveProjectToBin(w.storage, "job-10", w.raw(), "2026-10-24T00:00:00.000Z");
  const now = new Date("2026-10-25T00:00:00.000Z"), stores = { ...w.stores, records: records.list };
  for (const wrong of ["", "Delete expired", "delete", "delete all"]) await assert.rejects(purgeExpiredBin(w.storage, wrong, now, stores), /type delete expired/i);
  assert.ok(w.store.has(shelfKey("job-1")), "a wrong phrase deletes nothing");
  const result = await purgeExpiredBin(w.storage, PURGE_EXPIRED_CONFIRMATION, now, stores);
  assert.deepEqual(result.deleted, ["job-1"]);
  assert.deepEqual(result.failed, []);
  assert.equal(w.store.has(shelfKey("job-1")), false);
  assert.ok(w.store.has(shelfKey("job-10")), "the project binned yesterday is kept");
  assert.equal(readRegistryStrict(w.storage).entries.some(e => e.id === "job-open"), true, "the open project is untouched");
});

test("a purge carries on past one project that cannot be deleted and says which one failed", async () => {
  const w = world(), records = recordStores();
  moveProjectToBin(w.storage, "job-1", w.raw(), "2026-08-01T00:00:00.000Z");
  moveProjectToBin(w.storage, "job-10", w.raw(), "2026-08-02T00:00:00.000Z");
  const stores = { ...w.stores, records: [{ ...records.list[0], remove: async (id: string) => { if (id === "job-1") throw Error("materials locked"); return records.list[0].remove(id); } }] };
  const result = await purgeExpiredBin(w.storage, PURGE_EXPIRED_CONFIRMATION, new Date("2026-10-25T00:00:00.000Z"), stores);
  assert.deepEqual(result.deleted, ["job-10"]);
  assert.equal(result.failed.length, 1);
  assert.equal(result.failed[0].id, "job-1");
  assert.match(result.failed[0].error, /materials locked/);
  assert.equal(readRegistryStrict(w.storage).entries.find(e => e.id === "job-1")!.deletedAt, "2026-08-01T00:00:00.000Z", "the failed one stays in the bin");
});

// ---- B-08: which stored keys belong to a project (moved with the recycle bin tests).
{
/** Synthetic B-08 fixture: invented project ids and the key shapes the app really writes. */
const id = "job-1";
function storageOf(keys: string[]) {
  const store = new Map(keys.map(key => [key, "x"]));
  return { store, getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k),
    get length() { return store.size; }, key: (i: number) => [...store.keys()][i] ?? null };
}
const sheetKey = (jobId: string) => `xray.sheet-lifecycle.v1:${JSON.stringify([jobId, "doc-a", "a".repeat(64), "2026-10-27T01:02:03.000Z", 3])}`;

test("every key shape the app writes for a project is recognised, including the ones with the id in an odd place", () => {
  const owned = [
    `xray:architect:v1:${id}`, `xray:architect:v1:${id}:recovery:1761500000000`, `xray:architect:history:v1:${id}`,
    `xray:bom-state:v1:${id}`, `xray:component-inventory:v1:${id}`, `xray:fencing-recipe-state:v1:${id}`,
    `xray:source-takeoff:v1:${id}:${"b".repeat(64)}`, `xray:connection-trial:${id}:${"c".repeat(64)}`,
    `xray:price-books:v1:${id}`, `xray:reference-price-sheet:v2:${id}`, `xray.industry-drafts.v1:${id}`, sheetKey(id),
    `xray:project-shelf:v1:${id}`, `xray:migration-audit:v1:${id}`, `xray:migration-audit:v1:${id}:later:abc`, `xray:framing-defaults:v3:${id}`,
    `xray:last-pane:v1:${id}`, `xray:assistant-project-ui:v1:${id}`, `xray:project-workspace-settings:v1:${id}`,
  ];
  for (const key of owned) assert.equal(keyBelongsToProject(key, id), true, key);
});

test("a project id never claims a neighbour's key: job-1 is not job-10, job-1-copy or xjob-1", () => {
  for (const other of ["job-10", "job-1-copy", "xjob-1", "job-11", "job-1x"]) {
    for (const key of [`xray:price-books:v1:${other}`, `xray:connection-trial:${other}:${"c".repeat(64)}`, `xray.industry-drafts.v1:${other}`, sheetKey(other), `xray:architect:v1:${other}:recovery:1`])
      assert.equal(keyBelongsToProject(key, id), false, `${key} must not belong to ${id}`);
  }
});

test("an id with characters that need escaping is matched in its encoded form", () => {
  const odd = "job a/b#1";
  assert.equal(keyBelongsToProject(`xray:price-books:v1:${encodeURIComponent(odd)}`, odd), true);
  assert.equal(keyBelongsToProject(`xray:price-books:v1:${encodeURIComponent("job a/b#10")}`, odd), false);
});

test("the library lists, the tab list, the open project's record, other apps' keys and global settings are never a project's", () => {
  for (const key of [PROJECT_REGISTRY_KEY, ASSISTANT_PROJECT_TABS_KEY, "xray:fencing-job:v2", "xray:fencing-job:v1", "xray.recovery-journal/v1", "xray:rail-layout", "other:price-books:v1:job-1", "theme"])
    assert.equal(keyBelongsToProject(key, id), false, key);
});

test("projectLocalKeys returns exactly the project's keys, sorted, and leaves the neighbours", () => {
  const s = storageOf([`xray:price-books:v1:job-1`, `xray:price-books:v1:job-10`, `xray:connection-trial:job-1:${"c".repeat(64)}`, `xray:architect:v1:job-2`, sheetKey("job-1"), sheetKey("job-10"), PROJECT_REGISTRY_KEY, "xray:rail-layout"]);
  assert.deepEqual(projectLocalKeys(s, "job-1"), [`xray.sheet-lifecycle.v1:${JSON.stringify(["job-1", "doc-a", "a".repeat(64), "2026-10-27T01:02:03.000Z", 3])}`, `xray:connection-trial:job-1:${"c".repeat(64)}`, `xray:price-books:v1:job-1`].sort());
});

test("an empty id claims nothing", () => {
  assert.equal(keyBelongsToProject("xray:price-books:v1:", ""), false);
  assert.deepEqual(projectLocalKeys(storageOf(["xray:price-books:v1:"]), ""), []);
});

// Review 2026-10-28: the two key shapes with the id inside a JSON list, and ids that equal a key's module or version token.
test("recorded 3D views, component location notes and the capabilities checklist are the project's keys", () => {
  const view = `xray:model-view-record:v2:${JSON.stringify([id, "doc-a", "a".repeat(64)])}`;
  const note = `xray.component-location.v2:${JSON.stringify([id, "doc-a", "a".repeat(64), "part-7"])}`;
  for (const key of [view, note, `xray.capabilities-checklist.v1:${id}`, `xray:model-view-record:v1:${id}`, `xray:sheet-references:v1:${id}`, `xray:building-appearance:v2:${id}`, `xray:scale-recovery:${id}:3:0`, `xray:export-log:v1:${id}`])
    assert.equal(keyBelongsToProject(key, id), true, key);
  for (const key of [view.replace(id, "job-10"), note.replace(id, "job-10")]) assert.equal(keyBelongsToProject(key, id), false, key);
});

test("a project whose id equals a key's module, version or suffix token claims no other project's key", () => {
  const others = ["xray:project-shelf:v1:job-x", "xray:price-books:v1:job-x", "xray:architect:v1:job-x", "xray:architect:v1:job-x:recovery:1761500000000", "xray:architect:history:v1:job-x",
    "xray:bom-state:v1:job-x", "xray:source-takeoff:v1:job-x:" + "b".repeat(64), "xray:migration-audit:v1:job-x:original:source-takeoff:abc", "xray:editing-workspace:v1", "xray:workspace-lock:v1",
    "xray:top-row:v2:job-x:header", "xray.industry-drafts.v1:job-x"];
  for (const token of ["v1", "v2", "project-shelf", "price-books", "architect", "history", "recovery", "original", "source-takeoff", "header", "editing-workspace", "xray"]) {
    const s = storageOf(others);
    assert.deepEqual(projectLocalKeys(s, token), [], `a project called ${token} must not own any of these keys`);
  }
});
}

test("permanent delete also removes this project's original record kept in the legacy slot after an upgrade, never another project's", async () => {
  const w = world();
  w.store.set("xray:fencing-job:v1", JSON.stringify({ ...job("job-1", "Garden wall"), schemaVersion: 1 }));
  moveProjectToBin(w.storage, "job-1", w.raw(), T);
  const review = await describeProjectDeletion(w.storage, "job-1", w.stores, []);
  assert.equal(review.keys, 5, "the shelf, three module records and the kept original");
  const result = await permanentlyDeleteProject(w.storage, "job-1", w.raw(), "Garden wall", w.stores);
  assert.equal(w.store.has("xray:fencing-job:v1"), false);
  assert.ok(result.removedKeys.includes("xray:fencing-job:v1"));
  const other = world();
  other.store.set("xray:fencing-job:v1", JSON.stringify({ ...job("job-10", "Other"), schemaVersion: 1 }));
  moveProjectToBin(other.storage, "job-1", other.raw(), T);
  await permanentlyDeleteProject(other.storage, "job-1", other.raw(), "Garden wall", other.stores);
  assert.ok(other.store.has("xray:fencing-job:v1"), "another project's kept original stays");
});

test("the delete review counts the photos the project record names, without reading their bytes", async () => {
  const w = world();
  const photo = (pid: string, order: number) => ({ id: pid, revision: 1, name: pid + ".png", mimeType: "image/png", sizeBytes: 10, sha256: "d".repeat(64), order, addedAt: T, updatedAt: T, capturedAt: null, source: "web" as const, caption: "", runIds: [], gateIds: [] });
  w.store.set(shelfKey("job-1"), JSON.stringify({ ...job("job-1", "Garden wall"), photos: [photo("p1", 0), photo("p2", 1), photo("p3", 2)] }));
  let listed = 0;
  const stores = { ...w.stores, photos: { ...w.stores.photos, list: async () => { listed += 1; return []; } } };
  const review = await describeProjectDeletion(w.storage, "job-1", stores, []);
  assert.equal(review.photos, 3);
  assert.equal(listed, 0, "no photo content was listed to count them");
});

test("the browser delete covers the assistant context log as well as the other IndexedDB families", async () => {
  const { browserProjectRecordStores } = await import("./projectDataBrowser.ts");
  assert.deepEqual(browserProjectRecordStores().map(store => store.id).sort(), ["assistant-files", "chat", "context-log", "materials", "site-backdrop", "sites", "work-packets"]);
});

// Synthetic high-pressure local store. The real browser data is never opened here.
function largeBin() {
  const w = world();
  for (let i = 0; i < 150; i++) w.store.set(`xray:scale-recovery:job-1:${i}:0`, JSON.stringify({ value: "historical fence \u{1F33F} ".repeat(420), i }));
  moveProjectToBin(w.storage, "job-1", w.raw(), T);
  return w;
}

test("Compress at capacity shrinks only binned records, retains ownership and restores every byte", async () => {
  const w = largeBin(), before = new Map(w.store);
  const full = { ...w.storage, setItem(k: string, v: string) {
    assert.ok(v.length <= w.store.get(k)!.length, "no scratch storage available");
    w.storage.setItem(k, v);
  }};
  const saved = compressBinnedProject(full, "job-1", w.raw());
  assert.ok(saved > 1_000_000);
  assert.equal(JSON.parse(w.store.get(shelfKey("job-1"))!).documents[0].id, "doc-a");
  for (const [k, v] of before) if (!keyBelongsToProject(k, "job-1")) assert.equal(w.store.get(k), v, k);
  assert.equal(compressBinnedProject(w.storage, "job-1", w.raw()), 0);
  const counts = await describeProjectDeletion(w.storage, "job-1", w.stores);
  assert.equal(counts.plans, 1);
  assert.equal(counts.keys, 154);
  restoreProjectFromBin(w.storage, "job-1", w.raw());
  for (const [k, v] of before) if (keyBelongsToProject(k, "job-1")) assert.equal(w.store.get(k), v, k);
});

test("No compaction for a stale, open or non-binned selection", () => {
  const w = largeBin(), before = new Map(w.store);
  for (const id of ["job-open", "job-10"]) assert.throws(() => compressBinnedProject(w.storage, id, w.raw()));
  assert.throws(() => compressBinnedProject(w.storage, "job-1", w.raw() + " "));
  assert.deepEqual(w.store, before);
});

test("a quota failure part way through restore keeps the project binned and retryable", () => {
  const w = largeBin(), before = new Map(w.store);
  compressBinnedProject(w.storage, "job-1", w.raw());
  const compact = new Map(w.store);
  let writes = 0;
  const full = { ...w.storage, setItem(k: string, v: string) {
    if (++writes === 3) throw new DOMException("Full", "QuotaExceededError");
    w.storage.setItem(k, v);
  }};
  assert.throws(() => restoreProjectFromBin(full, "job-1", w.raw()), /space/);
  assert.equal(w.raw(), before.get(PROJECT_REGISTRY_KEY));
  assert.deepEqual(w.store, compact);
  restoreProjectFromBin(w.storage, "job-1", w.raw());
  for (const [k, v] of before) if (keyBelongsToProject(k, "job-1")) assert.equal(w.store.get(k), v, k);
});

test("restore rejects a missing or swapped packed record before writing anything", () => {
  const w = largeBin();
  compressBinnedProject(w.storage, "job-1", w.raw());
  const k = "xray:scale-recovery:job-1:7:0";
  w.store.set(k, w.store.get("xray:scale-recovery:job-1:8:0")!);
  const snapshot = new Map(w.store);
  assert.throws(() => restoreProjectFromBin(w.storage, "job-1", w.raw()), /check|damaged|unreadable/);
  assert.deepEqual(w.store, snapshot);
  w.store.delete(k);
  assert.throws(() => restoreProjectFromBin(w.storage, "job-1", w.raw()));
});

test("partial compression leaves a readable bin record, with no missing originals", () => {
  const w = largeBin(), before = new Map(w.store);
  let writes = 0;
  const stopped = { ...w.storage, setItem(k: string, v: string) {
    if (++writes === 4) throw Error("interrupted");
    w.storage.setItem(k, v);
  }};
  assert.throws(() => compressBinnedProject(stopped, "job-1", w.raw()));
  restoreProjectFromBin(w.storage, "job-1", w.raw());
  for (const [k, v] of before) if (keyBelongsToProject(k, "job-1")) assert.equal(w.store.get(k), v, k);
});

test("Compress never rewrites similarly named shelves, issued books, unknown records or foreign modules", () => {
  const w = largeBin();
  const other = job("job-1:copy", "Different project");
  const untouched = [shelfKey(other.id), "xray:architect:v1:job-1:copy", "xray:unknown:v1:job-1", "xray:price-books:v1:job-1"];
  for (const k of untouched) w.store.set(k, JSON.stringify(other));
  assert.ok(compressBinnedProject(w.storage, "job-1", w.raw()) > 0);
  for (const k of untouched) assert.equal(w.store.get(k), JSON.stringify(other), k);
  restoreProjectFromBin(w.storage, "job-1", w.raw());
  for (const k of untouched) assert.equal(w.store.get(k), JSON.stringify(other), k);
});

test("restore refuses a replaced shelf or a changed drawing ownership index", () => {
  const w = largeBin(), k = shelfKey("job-1"), raw = w.store.get(k)!;
  compressBinnedProject(w.storage, "job-1", w.raw());
  const envelope = JSON.parse(w.store.get(k)!);
  for (const tampered of [raw, JSON.stringify({ ...envelope, documents: [] })]) {
    w.store.set(k, tampered);
    const before = new Map(w.store);
    assert.throws(() => restoreProjectFromBin(w.storage, "job-1", w.raw()), /checks/);
    assert.deepEqual(w.store, before);
  }
});
