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

Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: { localStorage: storage, addEventListener() {} },
});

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

beforeEach(() => {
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
