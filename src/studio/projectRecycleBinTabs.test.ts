import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultJob } from "./domain.ts";
import { PROJECT_REGISTRY_KEY, ASSISTANT_PROJECT_TABS_KEY, emptyRegistry, serializeRegistry, shelfKey, upsertEntry, readTabs, writeTabs } from "./projectRegistry.ts";
import { FENCING_JOB_STORAGE_KEY } from "./persistence.ts";
import { moveProjectToBin, permanentlyDeleteProject, restoreProjectFromBin } from "./projectRecycleBin.ts";
import { projectLocalKeys } from "./projectData.ts";

/**
 * B-08 (wk-b12, 2026-11-07): "Restore brings it back exactly as it was" has to include the project's place among the assistant's project tabs.
 * The assistant prunes the tab of a project that is no longer indexed (LiveAssistant.tsx, simulated below by writing the tab list without it), so the bin has to remember it.
 * Synthetic fixture: invented projects, no customer data. This suite imports only the existing modules, so on code without the fix it fails on its assertions.
 */
const T = "2026-11-07T00:00:00.000Z";
const MEMORY_KEY = "xray:assistant-project-tabs:binned:v1";
const job = (id: string, name: string) => ({ ...createDefaultJob(T), id, name });
function world(tabs: string[]) {
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k),
    get length() { return store.size; }, key: (i: number) => [...store.keys()][i] ?? null };
  const open = job("job-open", "Open project"), a = job("job-a", "Project A"), b = job("job-b", "Project B"), c = job("job-c", "Project C");
  store.set(FENCING_JOB_STORAGE_KEY, JSON.stringify(open));
  let registry = emptyRegistry();
  for (const j of [open, a, b, c]) registry = upsertEntry(registry, j);
  store.set(PROJECT_REGISTRY_KEY, serializeRegistry(registry));
  for (const j of [a, b, c]) { store.set(shelfKey(j.id), JSON.stringify(j)); store.set(`xray:architect:v1:${j.id}`, "arch-" + j.id); }
  store.set(ASSISTANT_PROJECT_TABS_KEY, JSON.stringify(tabs));
  const raw = () => store.get(PROJECT_REGISTRY_KEY)!;
  const bin = (id: string) => moveProjectToBin(storage, id, raw(), T);
  const restore = (id: string) => restoreProjectFromBin(storage, id, raw());
  /** The assistant's effect: a tab whose project is no longer indexed (binned) is pruned from storage. */
  const assistantPrunes = (gone: string[]) => writeTabs(storage, readTabs(storage).filter((tab) => !gone.includes(tab)));
  return { store, storage, raw, bin, restore, assistantPrunes };
}

test("Restore puts the project's assistant tab back where it was", () => {
  const w = world(["job-a", "job-b", "job-open"]);
  w.bin("job-a"); w.assistantPrunes(["job-a"]);
  assert.deepEqual(readTabs(w.storage), ["job-b", "job-open"], "binned: the tab is pruned");
  w.restore("job-a");
  assert.deepEqual(readTabs(w.storage), ["job-a", "job-b", "job-open"], "restored: the tab is back at its place");
});

test("a project that was not an assistant tab does not become one", () => {
  const w = world(["job-b", "job-open"]);
  w.bin("job-a"); w.assistantPrunes(["job-a"]);
  w.restore("job-a");
  assert.deepEqual(readTabs(w.storage), ["job-b", "job-open"]);
});

test("the tab comes back at its place even when the other tabs changed in the meantime", () => {
  const w = world(["job-a", "job-b", "job-open"]);
  w.bin("job-b"); w.assistantPrunes(["job-b"]);
  writeTabs(w.storage, [...readTabs(w.storage), "job-c"]);
  w.restore("job-b");
  assert.deepEqual(readTabs(w.storage), ["job-a", "job-b", "job-open", "job-c"], "place 1 of the list as it is now");
  const short = world(["job-a", "job-b", "job-open"]);
  short.bin("job-open" === "job-open" ? "job-b" : "job-b"); short.assistantPrunes(["job-b", "job-open"]);
  short.restore("job-b");
  assert.deepEqual(readTabs(short.storage), ["job-a", "job-b"], "a place beyond the list is the end of it");
});

test("two binned projects each come back to their own place, in either order", () => {
  const w = world(["job-a", "job-b", "job-c", "job-open"]);
  w.bin("job-a"); w.assistantPrunes(["job-a"]);
  w.bin("job-c"); w.assistantPrunes(["job-c"]);
  w.restore("job-c");
  assert.deepEqual(readTabs(w.storage), ["job-b", "job-c", "job-open"]);
  w.restore("job-a");
  assert.deepEqual(readTabs(w.storage), ["job-a", "job-b", "job-c", "job-open"]);
});

test("Restore still returns the registry to its exact bytes, and a bin move and restore touch no project record", () => {
  const w = world(["job-a", "job-open"]);
  const registryBefore = w.raw(), records = (): Record<string, string | null> => Object.fromEntries(projectLocalKeys(w.storage as never, "job-a").map((k) => [k, w.storage.getItem(k)]));
  const recordsBefore = records();
  w.bin("job-a"); w.assistantPrunes(["job-a"]);
  assert.deepEqual(records(), recordsBefore, "binned: every record of the project unchanged");
  w.restore("job-a");
  assert.equal(w.raw(), registryBefore, "the registry is back to its exact bytes");
  assert.deepEqual(records(), recordsBefore, "restored: every record of the project unchanged");
});

test("the remembered place is not one of the project's own records and is gone after a restore", () => {
  const w = world(["job-a", "job-open"]);
  w.bin("job-a");
  assert.ok(!projectLocalKeys(w.storage as never, "job-a").includes(MEMORY_KEY), "not counted as the project's record");
  w.assistantPrunes(["job-a"]); w.restore("job-a");
  assert.equal(w.storage.getItem(MEMORY_KEY), null, "nothing is left after the restore");
});

test("a permanent delete forgets the remembered place and leaves other projects' memory alone", async () => {
  const w = world(["job-a", "job-b", "job-open"]);
  w.bin("job-a"); w.assistantPrunes(["job-a"]); w.bin("job-b"); w.assistantPrunes(["job-b"]);
  const stores = { plans: { remove: async () => undefined }, photos: { delete: async () => undefined, list: async () => [] as never } };
  await permanentlyDeleteProject(w.storage as never, "job-a", w.raw(), "Project A", stores);
  const memory = JSON.parse(w.storage.getItem(MEMORY_KEY) ?? "[]") as { id: string }[];
  assert.ok(!memory.some((item) => item.id === "job-a"), "the deleted project is forgotten");
  w.restore("job-b");
  assert.deepEqual(readTabs(w.storage), ["job-b", "job-open"], "the other project's place is still remembered");
});
