import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultJob } from "./domain.ts";
import {
  PROJECT_REGISTRY_KEY, ASSISTANT_PROJECT_TABS_KEY, emptyRegistry, parseRegistry, serializeRegistry, shelfKey, upsertEntry, readRegistryStrict,
} from "./projectRegistry.ts";
import { FENCING_JOB_STORAGE_KEY } from "./persistence.ts";
import { libraryEntries, moveProjectToBin, permanentlyDeleteProject, restoreProjectFromBin } from "./projectRecycleBin.ts";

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
