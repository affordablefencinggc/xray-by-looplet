import test from "node:test";
import assert from "node:assert/strict";
import { ASSISTANT_PROJECT_TABS_KEY, MAX_PROJECT_TABS, readTabs, writeTabs } from "./projectRegistry.ts";
import { BINNED_TABS_KEY, MAX_REMEMBERED_TABS, forgetBinnedTab, rememberBinnedTab, rememberedBinnedTabs, restoreBinnedTab } from "./projectBinTabs.ts";

/** B-08 (wk-b12, 2026-11-07): the place a binned project held among the assistant's tabs. Synthetic ids only. */
function memory(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  const log: string[] = [];
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { log.push("set " + k); store.set(k, v); }, removeItem: (k: string) => { log.push("remove " + k); store.delete(k); },
    get length() { return store.size; }, key: (i: number) => [...store.keys()][i] ?? null };
  return { store, storage, log };
}
const tabs = (ids: string[]) => ({ [ASSISTANT_PROJECT_TABS_KEY]: JSON.stringify(ids) });

test("the key is a global list under the assistant's tab family, not a key that names a project", async () => {
  assert.equal(BINNED_TABS_KEY, "xray:assistant-project-tabs:binned:v1");
  const { projectPlaceOf } = await import("./projectData.ts");
  assert.equal(projectPlaceOf(BINNED_TABS_KEY), null);
});

test("a tab is remembered at its place, a project that was not a tab is not", () => {
  const m = memory(tabs(["a", "b", "c"]));
  rememberBinnedTab(m.storage, "b");
  assert.deepEqual(rememberedBinnedTabs(m.storage), [{ id: "b", index: 1 }]);
  rememberBinnedTab(m.storage, "z");
  assert.deepEqual(rememberedBinnedTabs(m.storage), [{ id: "b", index: 1 }], "z was not a tab: nothing added");
});

test("remembering a project again replaces its place, and a project that is no longer a tab loses its old place", () => {
  const m = memory(tabs(["a", "b", "c"]));
  rememberBinnedTab(m.storage, "b");
  writeTabs(m.storage, ["b", "a", "c"]);
  rememberBinnedTab(m.storage, "b");
  assert.deepEqual(rememberedBinnedTabs(m.storage), [{ id: "b", index: 0 }]);
  writeTabs(m.storage, ["a", "c"]);
  rememberBinnedTab(m.storage, "b");
  assert.deepEqual(rememberedBinnedTabs(m.storage), [], "binned while not a tab: the stale place is dropped, and the key is removed when nothing is left");
  assert.equal(m.store.has(BINNED_TABS_KEY), false);
});

test("restore puts the tab back at its place, clamps a place beyond the list, forgets it, and returns null when nothing was remembered", () => {
  const m = memory(tabs(["a", "b", "c"]));
  rememberBinnedTab(m.storage, "b");
  writeTabs(m.storage, ["a", "c"]);
  assert.deepEqual(restoreBinnedTab(m.storage, "b"), ["a", "b", "c"]);
  assert.deepEqual(readTabs(m.storage), ["a", "b", "c"]);
  assert.equal(m.store.has(BINNED_TABS_KEY), false, "forgotten once restored");
  assert.equal(restoreBinnedTab(m.storage, "b"), null, "nothing remembered any more");
  const far = memory(tabs(["a", "b", "c", "d"]));
  rememberBinnedTab(far.storage, "d");
  writeTabs(far.storage, ["a"]);
  assert.deepEqual(restoreBinnedTab(far.storage, "d"), ["a", "d"], "a place beyond the list is its end");
});

test("restore does not duplicate a tab that is already there and does not exceed the assistant's tab limit", () => {
  const m = memory(tabs(["a", "b"]));
  rememberBinnedTab(m.storage, "a");
  assert.deepEqual(restoreBinnedTab(m.storage, "a"), ["a", "b"], "already a tab: unchanged");
  const full = Array.from({ length: MAX_PROJECT_TABS }, (_, i) => "t" + i);
  const n = memory(tabs(["x", ...full.slice(1)]));
  rememberBinnedTab(n.storage, "x");
  writeTabs(n.storage, full.slice(1));
  const result = restoreBinnedTab(n.storage, "x");
  assert.ok(result && result.length <= MAX_PROJECT_TABS && result.includes("x"));
});

test("forgetting removes one project's place and leaves the others", () => {
  const m = memory(tabs(["a", "b", "c"]));
  rememberBinnedTab(m.storage, "a"); rememberBinnedTab(m.storage, "c");
  forgetBinnedTab(m.storage, "a");
  assert.deepEqual(rememberedBinnedTabs(m.storage), [{ id: "c", index: 2 }]);
  forgetBinnedTab(m.storage, "c");
  assert.equal(m.store.has(BINNED_TABS_KEY), false);
});

test("hostile bytes read as nothing remembered and never throw; the tab list is left alone", () => {
  for (const bytes of ["", "null", "{", "[", "42", "\"x\"", "[1,2]", "[{}]", "[{\"id\":\"\",\"index\":0}]", "[{\"id\":\"a\",\"index\":-1}]", "[{\"id\":\"a\",\"index\":1.5}]", "[{\"id\":\"a\",\"index\":1e9}]", "[{\"id\":7,\"index\":0}]", "x".repeat(200000)]) {
    const m = memory({ ...tabs(["a", "b"]), [BINNED_TABS_KEY]: bytes });
    assert.deepEqual(rememberedBinnedTabs(m.storage), [], bytes.slice(0, 20));
    assert.equal(restoreBinnedTab(m.storage, "a"), null);
    assert.deepEqual(readTabs(m.storage), ["a", "b"]);
  }
  const mixed = memory({ ...tabs(["a", "b"]), [BINNED_TABS_KEY]: JSON.stringify([{ id: "a", index: 0 }, { id: "a", index: 5 }, { id: "b", index: "no" }, { id: "c", index: 2 }]) });
  assert.deepEqual(rememberedBinnedTabs(mixed.storage), [{ id: "a", index: 0 }, { id: "c", index: 2 }], "valid entries kept once, bad ones dropped");
});

test("a storage that refuses reads or writes never makes any function throw, and a refused write leaves the old bytes", () => {
  const m = memory({ ...tabs(["a", "b"]), [BINNED_TABS_KEY]: JSON.stringify([{ id: "z", index: 0 }]) });
  const before = m.store.get(BINNED_TABS_KEY);
  const refusing = { getItem: m.storage.getItem, setItem: () => { throw new Error("QuotaExceededError"); }, removeItem: () => { throw new Error("denied"); }, length: 0, key: () => null };
  assert.doesNotThrow(() => rememberBinnedTab(refusing, "a"));
  assert.doesNotThrow(() => restoreBinnedTab(refusing, "z"));
  assert.doesNotThrow(() => forgetBinnedTab(refusing, "z"));
  assert.equal(m.store.get(BINNED_TABS_KEY), before);
  const blind = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); }, removeItem: () => { throw new Error("denied"); }, length: 0, key: () => null };
  assert.doesNotThrow(() => rememberBinnedTab(blind, "a"));
  assert.equal(restoreBinnedTab(blind, "a"), null);
  assert.deepEqual(rememberedBinnedTabs(blind), []);
});

test("the memory is bounded", () => {
  const ids = Array.from({ length: MAX_REMEMBERED_TABS + 20 }, (_, i) => "p" + i);
  const m = memory(tabs(ids.slice(0, MAX_PROJECT_TABS)));
  for (const id of ids.slice(0, MAX_PROJECT_TABS)) { rememberBinnedTab(m.storage, id); }
  assert.ok(rememberedBinnedTabs(m.storage).length <= MAX_REMEMBERED_TABS);
});

test("only the memory key is written by remember, restore and forget (plus the tab list on restore)", () => {
  const m = memory(tabs(["a", "b"]));
  rememberBinnedTab(m.storage, "a");
  assert.deepEqual(m.log, ["set " + BINNED_TABS_KEY]);
  m.log.length = 0;
  writeTabs(m.storage, ["b"]); m.log.length = 0;
  restoreBinnedTab(m.storage, "a");
  assert.deepEqual(m.log.sort(), ["remove " + BINNED_TABS_KEY, "set " + ASSISTANT_PROJECT_TABS_KEY].sort());
});
