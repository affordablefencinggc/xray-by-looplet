import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createDefaultJob } from "./domain.ts";
import { FENCING_JOB_STORAGE_KEY, saveFencingJob } from "./persistence.ts";
import {
  PROJECT_REGISTRY_KEY,
  emptyRegistry,
  serializeRegistry,
  shelfKey,
  upsertEntry,
  type StorageLike,
} from "./projectRegistry.ts";
import { switchProject } from "./assistant/projectSwitch.ts";
import { projectWorkspaceSettingsKey, saveProjectWorkspaceSettings } from "./projectWorkspaceSettings.ts";

const data = new Map<string, string>();
const storage: StorageLike = {
  getItem(key) { return data.get(key) ?? null; },
  setItem(key, value) { data.set(key, value); },
  removeItem(key) { data.delete(key); },
};

// The store listens for other windows' writes with a "storage" listener; keep them so a test can deliver one.
const storageListeners: Array<(event: { key: string | null; newValue: string | null; storageArea?: unknown }) => void> = [];
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: { localStorage: storage, addEventListener(type: string, listener: (event: never) => void) { if (type === "storage") storageListeners.push(listener as never); } },
});
const otherWindowWrites = (key: string, value: string) => { data.set(key, value); for (const listener of storageListeners) listener({ key, newValue: value }); };

const { useStudio, resetStudioHydrationForTests } = await import("./store.ts");

function setupProjects() {
  const a = createDefaultJob("2026-10-20T00:00:00.000Z");
  a.name = "Synthetic project A";
  const b = createDefaultJob("2026-10-20T00:01:00.000Z");
  b.name = "Synthetic project B";
  data.set(FENCING_JOB_STORAGE_KEY, JSON.stringify(a));
  data.set(shelfKey(b.id), JSON.stringify(b));
  data.set(PROJECT_REGISTRY_KEY, serializeRegistry(upsertEntry(emptyRegistry(), b)));
  saveProjectWorkspaceSettings(a.id, { skin: "navy", snappingEnabled: false, showSrc: false, showMan: true }, storage);
  saveProjectWorkspaceSettings(b.id, { skin: "paper", snappingEnabled: true, showSrc: true, showMan: false }, storage);
  return { a, b };
}

let failWrites = false;
const originalSetItem = storage.setItem.bind(storage);
storage.setItem = (key, value) => { if (failWrites) throw new DOMException("Failed to execute 'setItem' on 'Storage': Setting the value of '" + key + "' exceeded the quota.", "QuotaExceededError"); originalSetItem(key, value); };

beforeEach(() => {
  failWrites = false;
  resetStudioHydrationForTests();
  useStudio.setState(useStudio.getInitialState(), true);
  data.clear();
});

test("a normal project switch restores only the target project's workspace and measurement choices", async () => {
  const { a, b } = setupProjects();
  await useStudio.getState().hydratePersistence();
  assert.equal(useStudio.getState().job.id, a.id);
  assert.deepEqual(
    { skin: useStudio.getState().skin, snappingEnabled: useStudio.getState().snappingEnabled, showSrc: useStudio.getState().showSrc, showMan: useStudio.getState().showMan },
    { skin: "navy", snappingEnabled: false, showSrc: false, showMan: true },
  );

  useStudio.getState().setSkin("paper", a.id);
  useStudio.getState().toggle("showMan", a.id);
  assert.deepEqual(
    JSON.parse(data.get(projectWorkspaceSettingsKey(a.id))!),
    { projectId: a.id, skin: "paper", snappingEnabled: false, showSrc: false, showMan: false },
  );

  const result = await switchProject(b.id, {
    store: useStudio,
    storage,
    saveJob: (job, options) => saveFencingJob(job, storage, options),
    busy: false,
  });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(useStudio.getState().job.id, b.id);
  assert.deepEqual(
    { skin: useStudio.getState().skin, snappingEnabled: useStudio.getState().snappingEnabled, showSrc: useStudio.getState().showSrc, showMan: useStudio.getState().showMan },
    { skin: "paper", snappingEnabled: true, showSrc: true, showMan: false },
  );

  // A handler created by project A cannot mutate or save the newly opened B project.
  useStudio.getState().setSkin("navy", a.id);
  useStudio.getState().toggleSnapping(a.id);
  assert.equal(useStudio.getState().skin, "paper");
  assert.equal(useStudio.getState().snappingEnabled, true);
  assert.deepEqual(
    JSON.parse(data.get(projectWorkspaceSettingsKey(b.id))!),
    { projectId: b.id, skin: "paper", snappingEnabled: true, showSrc: true, showMan: false },
  );

  const back = await switchProject(a.id, {
    store: useStudio,
    storage,
    saveJob: (job, options) => saveFencingJob(job, storage, options),
    busy: false,
  });
  assert.equal(back.ok, true, JSON.stringify(back));
  assert.deepEqual(
    { skin: useStudio.getState().skin, snappingEnabled: useStudio.getState().snappingEnabled, showSrc: useStudio.getState().showSrc, showMan: useStudio.getState().showMan },
    { skin: "paper", snappingEnabled: false, showSrc: false, showMan: false },
    "Project A retains its own saved controls after returning.",
  );
});

test("direct replacement and an in-flight reload never expose the outgoing project's drawing choices", async () => {
  const { a, b } = setupProjects();
  await useStudio.getState().hydratePersistence();
  // Allow the store's hydration-finalizer to release its single-flight token before simulating a
  // later recovery reload, as a browser event would run in a subsequent task.
  await new Promise<void>((resolve) => setTimeout(resolve, 0));

  // Recovery and test harnesses can replace the project record directly. The store synchronously
  // installs B's scoped values instead of keeping A's display state in the new project.
  useStudio.setState({ job: b });
  assert.equal(useStudio.getState().workspaceSettingsProjectId, b.id);
  assert.deepEqual(
    { skin: useStudio.getState().skin, snappingEnabled: useStudio.getState().snappingEnabled, showSrc: useStudio.getState().showSrc, showMan: useStudio.getState().showMan },
    { skin: "paper", snappingEnabled: true, showSrc: true, showMan: false },
  );

  // Return to A, then make B the persisted target. `retryProjectLoad` clears the owner and values
  // before its asynchronous load begins, so an outgoing settings click cannot become a B write.
  useStudio.setState({ job: a });
  data.set(FENCING_JOB_STORAGE_KEY, JSON.stringify(b));
  // The production store releases this token in the hydration finalizer. Reset it here because
  // this synthetic direct-replacement test has deliberately bypassed the normal lifecycle path.
  resetStudioHydrationForTests();
  useStudio.setState({ persistenceRecoveryBlocked: true });
  const delayedReload = useStudio.getState().retryProjectLoad();
  assert.equal(useStudio.getState().workspaceSettingsProjectId, null);
  assert.deepEqual(
    { skin: useStudio.getState().skin, snappingEnabled: useStudio.getState().snappingEnabled, showSrc: useStudio.getState().showSrc, showMan: useStudio.getState().showMan },
    { skin: "paper", snappingEnabled: true, showSrc: true, showMan: true },
  );
  useStudio.getState().toggle("showSrc", a.id);
  useStudio.getState().setSkin("navy", a.id);
  assert.equal(data.get(projectWorkspaceSettingsKey(b.id))!, JSON.stringify({ projectId: b.id, skin: "paper", snappingEnabled: true, showSrc: true, showMan: false }));

  await delayedReload;
  assert.equal(useStudio.getState().job.id, b.id);
  assert.deepEqual(
    { skin: useStudio.getState().skin, snappingEnabled: useStudio.getState().snappingEnabled, showSrc: useStudio.getState().showSrc, showMan: useStudio.getState().showMan },
    { skin: "paper", snappingEnabled: true, showSrc: true, showMan: false },
  );
});

// B-12: two windows share one stored record of a project's display and measurement choices. Each setter used to write all four fields from this window's memory, so a
// window that had been taken over and then taken back silently reverted the other window's change (measured with real clicks and the lease honoured).
test("a change in this window keeps the other window's other choices, and the other window's write reaches this window when it happens", async () => {
  const { a } = setupProjects();
  await useStudio.getState().hydratePersistence();
  const key = projectWorkspaceSettingsKey(a.id);
  // Another window changes the skin and snapping; the storage event reaches this window, so the screen follows.
  otherWindowWrites(key, JSON.stringify({ projectId: a.id, skin: "paper", snappingEnabled: true, showSrc: false, showMan: true }));
  assert.equal(useStudio.getState().skin, "paper", "this window adopts the other window's skin");
  assert.equal(useStudio.getState().snappingEnabled, true, "and its snapping choice");
  // The same change without an event (a missed event, an older build): the write still re-reads before it writes.
  data.set(key, JSON.stringify({ projectId: a.id, skin: "navy", snappingEnabled: false, showSrc: false, showMan: true }));
  useStudio.getState().toggle("showMan", a.id);
  assert.deepEqual(JSON.parse(data.get(key)!), { projectId: a.id, skin: "navy", snappingEnabled: false, showSrc: false, showMan: false },
    "only the field this window changed differs from what the other window saved");
  assert.equal(useStudio.getState().skin, "navy", "and this window shows the merged result");
  assert.equal(useStudio.getState().snappingEnabled, false);
});

test("a full browser keeps the choice on screen for this visit, says it will not survive a reload in words, and clears that once a save works", async () => {
  const { a } = setupProjects();
  await useStudio.getState().hydratePersistence();
  const key = projectWorkspaceSettingsKey(a.id);
  const before = data.get(key)!;
  failWrites = true;
  useStudio.getState().toggle("showMan", a.id);
  assert.equal(useStudio.getState().showMan, false, "the choice applies on screen for this visit");
  assert.equal(data.get(key), before, "the stored settings are exactly as they were");
  const message = useStudio.getState().workspaceSettingsSaveError;
  assert.ok(message && message.includes("This browser's storage is full"), String(message));
  assert.ok(!/setItem|Failed to execute|exceeded the quota/.test(message!), message!);
  failWrites = false;
  // The next change that can be stored carries the choice that could not be: it was made, it showed on screen, and it must not quietly vanish.
  useStudio.getState().toggleSnapping(a.id);
  assert.equal(useStudio.getState().workspaceSettingsSaveError, null, "a save that works clears the warning");
  const stored = JSON.parse(data.get(key)!);
  assert.equal(stored.showMan, false, "the earlier choice that could not be stored is stored with the next change");
  assert.equal(stored.snappingEnabled, !JSON.parse(before).snappingEnabled, "and so is the new one");
  assert.equal(useStudio.getState().showMan, false, "the screen never flipped back");
});
