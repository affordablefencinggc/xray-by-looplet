import assert from "node:assert/strict";
import { test } from "node:test";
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

const data = new Map<string, string>();
let denyWrites = false;
const storage: StorageLike = {
  getItem(key) { return data.get(key) ?? null; },
  setItem(key, value) {
    if (denyWrites) throw Error("Quota exceeded");
    data.set(key, value);
  },
  removeItem(key) { data.delete(key); },
};
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: { localStorage: storage, addEventListener() {} },
});

const { useStudio, resetStudioHydrationForTests } = await import("./store.ts");

test("workflow selection is saved and restored with its own project across switches", async () => {
  const originalState = useStudio.getState();
  try {
    resetStudioHydrationForTests();
    data.clear();
    denyWrites = false;

    const first = createDefaultJob("2026-10-19T00:00:00.000Z");
    first.name = "Synthetic project A";
    const second = createDefaultJob("2026-10-19T00:01:00.000Z");
    second.name = "Synthetic project B";
    delete second.disciplineId;
    data.set(FENCING_JOB_STORAGE_KEY, JSON.stringify(first));
    data.set(shelfKey(second.id), JSON.stringify(second));
    data.set(PROJECT_REGISTRY_KEY, serializeRegistry(upsertEntry(emptyRegistry(), second)));

    await useStudio.getState().hydratePersistence();
    assert.equal(useStudio.getState().discipline, "auto");
    assert.equal(useStudio.getState().job.disciplineId, "auto");

    const firstRevision = useStudio.getState().job.revision;
    useStudio.getState().setDiscipline("building");
    assert.equal(useStudio.getState().discipline, "building");
    assert.equal(useStudio.getState().job.disciplineId, "building");
    assert.equal(useStudio.getState().job.revision, firstRevision + 1, "selection changes use the normal job revision path");
    assert.equal(JSON.parse(data.get(FENCING_JOB_STORAGE_KEY)!).disciplineId, "building");

    const switchDeps = {
      store: useStudio,
      storage,
      saveJob: (job: Parameters<typeof saveFencingJob>[0], options: Parameters<typeof saveFencingJob>[2]) => saveFencingJob(job, storage, options),
      busy: false,
    };
    const toSecond = await switchProject(second.id, switchDeps);
    assert.equal(toSecond.ok, true, JSON.stringify(toSecond));
    assert.equal(useStudio.getState().job.id, second.id);
    assert.equal(useStudio.getState().discipline, "auto", "the older target defaults independently to Auto-detect");

    useStudio.getState().setDiscipline("civil");
    assert.equal(JSON.parse(data.get(FENCING_JOB_STORAGE_KEY)!).disciplineId, "civil");

    const toFirst = await switchProject(first.id, switchDeps);
    assert.equal(toFirst.ok, true, JSON.stringify(toFirst));
    assert.equal(useStudio.getState().job.id, first.id);
    assert.equal(useStudio.getState().discipline, "building");

    const backToSecond = await switchProject(second.id, switchDeps);
    assert.equal(backToSecond.ok, true, JSON.stringify(backToSecond));
    assert.equal(useStudio.getState().job.id, second.id);
    assert.equal(useStudio.getState().discipline, "civil");

    const savedRevision = useStudio.getState().lastSavedJobRevision;
    const savedProfile = JSON.parse(data.get(FENCING_JOB_STORAGE_KEY)!).disciplineId;
    denyWrites = true;
    useStudio.getState().setDiscipline("electrical");
    assert.equal(useStudio.getState().discipline, "electrical", "the unsaved in-memory choice remains visible for recovery");
    assert.equal(useStudio.getState().lastSavedJobRevision, savedRevision, "failed persistence does not advance the saved revision");
    assert.equal(useStudio.getState().job.revision > (savedRevision ?? 0), true);
    assert.equal(JSON.parse(data.get(FENCING_JOB_STORAGE_KEY)!).disciplineId, savedProfile, "failed persistence preserves the previously saved project profile");
    assert.match(useStudio.getState().persistenceError ?? "", /Quota exceeded/);
  } finally {
    denyWrites = false;
    useStudio.setState(originalState, true);
    resetStudioHydrationForTests();
    data.clear();
    Reflect.deleteProperty(globalThis, "window");
  }
});
