import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createDefaultJob } from "./domain.ts";
import { recoverStoredJournal } from "./persistence/recoveryJournal.ts";
import { PROJECT_REGISTRY_KEY, emptyRegistry, serializeRegistry, shelfKey, upsertEntry } from "./projectRegistry.ts";
import {
  FENCING_JOB_STORAGE_KEY,
  LEGACY_FENCING_JOB_STORAGE_KEY,
  clearFencingJob,
  loadFencingJob,
  loadOrCreateProject,
  saveFencingJob,
} from "./persistence.ts";

class MemoryStorage {
  private values = new Map<string, string>();

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    this.values.set(key, value);
  }

  removeItem(key: string) {
    this.values.delete(key);
  }

  snapshot() {
    return [...this.values.entries()];
  }
}

describe("missing active project recovery", () => {
  function fixture() {
    const storage = new MemoryStorage();
    const job = { ...createDefaultJob("2026-09-04T00:00:00.000Z"), name: "In-progress boundary" };
    const raw = JSON.stringify(job, null, 2);
    const registry = upsertEntry(emptyRegistry(), job);
    storage.setItem(PROJECT_REGISTRY_KEY, serializeRegistry(registry));
    storage.setItem(shelfKey(job.id), raw);
    return { storage, job, raw, registry };
  }

  it("recovers the sole active shelf, verifies the saved identity and retains the original shelf bytes", () => {
    const { storage, job, raw, registry } = fixture();
    const fallback = createDefaultJob();
    const loaded = loadOrCreateProject(fallback, storage);
    assert.equal(loaded.error, null);
    assert.equal(loaded.job?.id, job.id);
    assert.equal(loaded.job?.name, job.name);
    assert.equal(loaded.job?.revision, job.revision);
    assert.equal(loaded.raw, storage.getItem(FENCING_JOB_STORAGE_KEY));
    assert.deepEqual(loadFencingJob(storage), loaded);
    assert.equal(storage.getItem(shelfKey(job.id)), raw);
    assert.equal(storage.getItem(PROJECT_REGISTRY_KEY), serializeRegistry(registry));
    const beforeReopen = storage.snapshot();
    assert.deepEqual(loadOrCreateProject(createDefaultJob(), storage), loaded);
    assert.deepEqual(storage.snapshot(), beforeReopen, "reopen does not rewrite recovered work");
  });

  it("blocks multiple candidates without choosing the most recently updated project", () => {
    const { storage, registry } = fixture();
    const newer = { ...createDefaultJob("2026-10-01T00:00:00.000Z"), name: "Newer work" };
    storage.setItem(PROJECT_REGISTRY_KEY, serializeRegistry(upsertEntry(registry, newer)));
    storage.setItem(shelfKey(newer.id), JSON.stringify(newer));
    const before = storage.snapshot();
    const loaded = loadOrCreateProject(createDefaultJob(), storage);
    assert.equal(loaded.job, null);
    assert.match(loaded.error ?? "", /2 saved projects.*cannot safely choose/i);
    assert.match(loaded.error ?? "", /recover the intended active project record.*retry/i);
    assert.deepEqual(storage.snapshot(), before);
  });

  it("allows a genuinely new project when only archived entries remain, preserving their bytes", () => {
    const { storage, job, registry } = fixture();
    const archived = serializeRegistry({ ...registry, entries: registry.entries.map(entry => ({ ...entry, archived: true })) });
    storage.setItem(PROJECT_REGISTRY_KEY, archived);
    storage.setItem(shelfKey(job.id), "{archived-unreadable");
    const fallback = createDefaultJob();
    assert.equal(loadOrCreateProject(fallback, storage).job?.id, fallback.id);
    assert.equal(storage.getItem(PROJECT_REGISTRY_KEY), archived);
    assert.equal(storage.getItem(shelfKey(job.id)), "{archived-unreadable");
  });

  it("recovers one active project even when other projects are archived", () => {
    const { storage, job, registry } = fixture();
    const archived = createDefaultJob();
    const next = upsertEntry(registry, archived);
    next.entries = next.entries.map(entry => entry.id === archived.id ? { ...entry, archived: true } : entry);
    storage.setItem(PROJECT_REGISTRY_KEY, serializeRegistry(next));
    assert.equal(loadOrCreateProject(createDefaultJob(), storage).job?.id, job.id);
    assert.equal(storage.getItem(shelfKey(archived.id)), null, "archived shelves are not required for active recovery");
  });

  for (const registryRaw of ["{broken", "", JSON.stringify({ schema: "unknown", entries: [] }), JSON.stringify({ schema: "xray.projects/v1", entries: [{}] })]) {
    it(`blocks a malformed registry instead of treating it as empty: ${registryRaw}`, () => {
      const { storage } = fixture();
      storage.setItem(PROJECT_REGISTRY_KEY, registryRaw);
      const before = storage.snapshot();
      const loaded = loadOrCreateProject(createDefaultJob(), storage);
      assert.equal(loaded.job, null);
      assert.match(loaded.error ?? "", /library is unreadable/i);
      assert.deepEqual(storage.snapshot(), before);
    });
  }

  for (const failure of ["missing", "json", "schema", "id", "revision"] as const) {
    it(`blocks a ${failure} shelf failure without writing a fallback`, () => {
      const { storage, job } = fixture();
      if (failure === "missing") storage.removeItem(shelfKey(job.id));
      else storage.setItem(shelfKey(job.id), failure === "json" ? "{broken" : JSON.stringify({
        ...job,
        ...(failure === "schema" ? { documents: "not an array" } : {}),
        ...(failure === "id" ? { id: "different-project" } : {}),
        ...(failure === "revision" ? { revision: job.revision + 1 } : {}),
      }));
      const before = storage.snapshot();
      const loaded = loadOrCreateProject(createDefaultJob(), storage);
      assert.equal(loaded.job, null);
      assert.match(loaded.error ?? "", /missing|unreadable|does not match/i);
      assert.deepEqual(storage.snapshot(), before);
    });
  }

  it("does not skip a broken active entry to recover its valid sibling", () => {
    const { storage, registry } = fixture();
    const missing = createDefaultJob();
    storage.setItem(PROJECT_REGISTRY_KEY, serializeRegistry(upsertEntry(registry, missing)));
    const before = storage.snapshot();
    const loaded = loadOrCreateProject(createDefaultJob(), storage);
    assert.equal(loaded.job, null);
    assert.match(loaded.error ?? "", /saved record.*missing/i);
    assert.deepEqual(storage.snapshot(), before);
  });

  for (const key of [FENCING_JOB_STORAGE_KEY, LEGACY_FENCING_JOB_STORAGE_KEY]) {
    it(`preserves a valid current record in ${key}, including an empty project, without consulting shelves`, () => {
      const { storage } = fixture();
      const current = createDefaultJob("2026-08-01T00:00:00.000Z");
      const raw = JSON.stringify({ ...current, schemaVersion: key === LEGACY_FENCING_JOB_STORAGE_KEY ? 1 : 2 });
      storage.setItem(key, raw);
      if (key === FENCING_JOB_STORAGE_KEY) storage.setItem(LEGACY_FENCING_JOB_STORAGE_KEY, JSON.stringify(createDefaultJob()));
      // Active records must win even when the registry is unreadable.
      storage.setItem(PROJECT_REGISTRY_KEY, "{broken");
      const before = storage.snapshot();
      const loaded = loadOrCreateProject(createDefaultJob(), storage);
      assert.equal(loaded.error, null);
      assert.equal(loaded.job?.id, current.id);
      assert.equal(loaded.raw, raw);
      assert.deepEqual(storage.snapshot(), before);
    });

    it(`blocks corrupt active bytes in ${key} even with a valid shelf available`, () => {
      const { storage } = fixture();
      storage.setItem(key, "{broken");
      if (key === FENCING_JOB_STORAGE_KEY) storage.setItem(LEGACY_FENCING_JOB_STORAGE_KEY, JSON.stringify(createDefaultJob()));
      const before = storage.snapshot();
      const loaded = loadOrCreateProject(createDefaultJob(), storage);
      assert.equal(loaded.job, null);
      assert.match(loaded.error ?? "", /not valid JSON/i);
      assert.equal(loaded.raw, "{broken");
      assert.deepEqual(storage.snapshot(), before);
    });

    it(`preserves a competing ${key} record written before the recovery CAS`, () => {
      const { storage, job, raw } = fixture();
      const winner = createDefaultJob();
      const winningRaw = JSON.stringify({ ...winner, schemaVersion: key === LEGACY_FENCING_JOB_STORAGE_KEY ? 1 : 2 });
      let writes = 0;
      const racing = {
        getItem(address: string) {
          const value = storage.getItem(address);
          if (address === shelfKey(job.id)) storage.setItem(key, winningRaw);
          return value;
        },
        setItem(address: string, value: string) { writes++; storage.setItem(address, value); },
        removeItem(address: string) { writes++; storage.removeItem(address); },
      };
      const loaded = loadOrCreateProject(createDefaultJob(), racing);
      assert.equal(loaded.error, null);
      assert.equal(loaded.job?.id, winner.id);
      assert.equal(loaded.raw, winningRaw);
      assert.equal(storage.getItem(key), winningRaw);
      assert.equal(storage.getItem(shelfKey(job.id)), raw);
      assert.equal(writes, 0, "recovery must not overwrite the winner or remove the shelf");
    });
  }

  for (const failure of ["registry", "shelf"] as const) {
    it(`blocks recovery when the ${failure} read throws`, () => {
      const { storage, job } = fixture();
      const before = storage.snapshot();
      const unreadable = {
        getItem(key: string) {
          if (key === (failure === "registry" ? PROJECT_REGISTRY_KEY : shelfKey(job.id))) throw Error("Storage read denied");
          return storage.getItem(key);
        },
        setItem: storage.setItem.bind(storage), removeItem: storage.removeItem.bind(storage),
      };
      const loaded = loadOrCreateProject(createDefaultJob(), unreadable);
      assert.equal(loaded.job, null);
      assert.match(loaded.error ?? "", /Storage read denied/);
      assert.deepEqual(storage.snapshot(), before);
    });
  }

  for (const failure of ["quota", "dropped"] as const) {
    it(`does not report a recovered job after a ${failure} main write`, () => {
      const { storage, job, raw } = fixture();
      const registryRaw = storage.getItem(PROJECT_REGISTRY_KEY);
      const failing = {
        getItem: storage.getItem.bind(storage),
        setItem(key: string, value: string) {
          if (key === FENCING_JOB_STORAGE_KEY) {
            if (failure === "quota") throw Error("Quota exceeded");
            return;
          }
          storage.setItem(key, value);
        },
        removeItem: storage.removeItem.bind(storage),
      };
      const loaded = loadOrCreateProject(createDefaultJob(), failing);
      assert.equal(loaded.job, null);
      assert.match(loaded.error ?? "", failure === "quota" ? /Quota exceeded/ : /could not be verified/i);
      assert.equal(storage.getItem(FENCING_JOB_STORAGE_KEY), null);
      assert.equal(storage.getItem(shelfKey(job.id)), raw);
      assert.equal(storage.getItem(PROJECT_REGISTRY_KEY), registryRaw);
    });
  }
});

describe("project persistence", () => {
  it("persists a new project identity before separate libraries are saved and reuses it after reopen", () => {
    const storage = new MemoryStorage(), first = createDefaultJob(), second = createDefaultJob();
    assert.notEqual(first.id, second.id);
    assert.equal(loadOrCreateProject(first, storage).job?.id, first.id);
    assert.equal(loadOrCreateProject(second, storage).job?.id, first.id);
    assert.equal(loadFencingJob(storage).job?.trade, "general");
  });
  it("never initializes over corrupt work and reports unavailable project storage", () => {
    const storage = new MemoryStorage(); storage.setItem(FENCING_JOB_STORAGE_KEY, "{broken");
    assert.equal(loadOrCreateProject(createDefaultJob(), storage).job, null);
    assert.equal(storage.getItem(FENCING_JOB_STORAGE_KEY), "{broken");
    const missing = loadOrCreateProject(createDefaultJob(), null);
    assert.equal(missing.job, null); assert.match(missing.error ?? "", /unavailable/i);
  });
  it("saves and loads a validated job", () => {
    const storage = new MemoryStorage();
    const job = createDefaultJob("2026-09-04T00:00:00.000Z");
    job.name = "Boundary replacement";

    const saved = saveFencingJob(job, storage);
    assert.deepEqual(saved, { ok: true, error: null, raw: storage.getItem(FENCING_JOB_STORAGE_KEY) });
    const loaded = loadFencingJob(storage);
    assert.equal(loaded.error, null);
    assert.deepEqual(loaded.job, job);
    assert.equal(loaded.raw, saved.raw, "the load reports the exact bytes it parsed");
  });

  it("refuses a stale write when storage holds bytes the writer never saw and leaves them untouched", () => {
    const storage = new MemoryStorage();
    const mine = createDefaultJob("2026-09-04T00:00:00.000Z");
    const first = saveFencingJob(mine, storage);
    const expectedRaw = first.raw ?? null;
    assert.equal(expectedRaw, storage.getItem(FENCING_JOB_STORAGE_KEY));

    // Another window saved a newer revision that this writer has not loaded.
    const other = { ...mine, name: "Other window revision", revision: mine.revision + 1 };
    const foreign = JSON.stringify(other);
    storage.setItem(FENCING_JOB_STORAGE_KEY, foreign);

    const attempt = saveFencingJob({ ...mine, name: "Stale window edit", revision: mine.revision + 1 }, storage, { expectedRaw });
    assert.equal(attempt.ok, false);
    assert.equal(attempt.stale, true);
    assert.match(attempt.error ?? "", /newer revision .* another window/i);
    assert.match(attempt.error ?? "", /reload/i);
    assert.equal(storage.getItem(FENCING_JOB_STORAGE_KEY), foreign, "the newer bytes are byte-identical after the refused write");
  });

  it("accepts a write whose expectedRaw matches the stored bytes and returns the bytes it wrote", () => {
    const storage = new MemoryStorage();
    const job = createDefaultJob("2026-09-04T00:00:00.000Z");
    const first = saveFencingJob(job, storage);
    const next = { ...job, name: "Same window edit", revision: job.revision + 1 };
    const saved = saveFencingJob(next, storage, { expectedRaw: first.raw ?? null });
    assert.equal(saved.ok, true);
    assert.equal(saved.stale, undefined);
    assert.equal(saved.raw, storage.getItem(FENCING_JOB_STORAGE_KEY));
    assert.equal(loadFencingJob(storage).raw, saved.raw);
    // Tracking the returned bytes keeps the next write valid.
    assert.equal(saveFencingJob({ ...next, revision: next.revision + 1 }, storage, { expectedRaw: saved.raw ?? null }).ok, true);
  });

  it("treats an empty slot as the expected state for a first write, and a filled slot as stale for it", () => {
    const storage = new MemoryStorage();
    const job = createDefaultJob("2026-09-04T00:00:00.000Z");
    assert.equal(saveFencingJob(job, storage, { expectedRaw: null }).ok, true);
    const stored = storage.getItem(FENCING_JOB_STORAGE_KEY);
    const second = saveFencingJob(createDefaultJob("2026-09-04T00:00:00.000Z"), storage, { expectedRaw: null });
    assert.equal(second.ok, false);
    assert.equal(second.stale, true);
    assert.equal(storage.getItem(FENCING_JOB_STORAGE_KEY), stored);
  });

  it("still fails on a readback mismatch when the compare-and-swap check passed", () => {
    const job = createDefaultJob();
    const replaced = { getItem: () => '{"another":"record"}', setItem: () => {}, removeItem: () => {} };
    const saved = saveFencingJob(job, replaced, { expectedRaw: '{"another":"record"}' });
    assert.equal(saved.ok, false);
    assert.equal(saved.stale, undefined);
    assert.match(saved.error ?? "", /could not be verified|Recovery journal could not be staged/);
  });

  it("reports a read failure during the compare-and-swap check instead of writing blind", () => {
    const backing = new MemoryStorage();
    const unreadable = { getItem: () => { throw Error("Storage read denied"); }, setItem: backing.setItem.bind(backing), removeItem: backing.removeItem.bind(backing) };
    const saved = saveFencingJob(createDefaultJob(), unreadable, { expectedRaw: null });
    assert.equal(saved.ok, false);
    assert.match(saved.error ?? "", /before saving.*Storage read denied/);
    assert.equal(backing.getItem(FENCING_JOB_STORAGE_KEY), null, "nothing was written");
  });

  it("fails closed when stored JSON is corrupt", () => {
    const storage = new MemoryStorage();
    storage.setItem(FENCING_JOB_STORAGE_KEY, "{not-json");

    const loaded = loadFencingJob(storage);
    assert.equal(loaded.job, null);
    assert.match(loaded.error ?? "", /not valid JSON/i);
  });

  it("fails closed for an unknown schema version", () => {
    const storage = new MemoryStorage();
    const value = { ...createDefaultJob(), schemaVersion: 99 };
    storage.setItem(FENCING_JOB_STORAGE_KEY, JSON.stringify(value));

    const loaded = loadFencingJob(storage);
    assert.equal(loaded.job, null);
    assert.match(loaded.error ?? "", /unsupported project schema version 99/i);
    assert.equal(loaded.raw, JSON.stringify(value), "the refused bytes are reported untouched");
    assert.equal(storage.getItem(FENCING_JOB_STORAGE_KEY), JSON.stringify(value), "the refused bytes stay in storage");
  });

  it("loads and migrates the legacy storage key without stranding saved work", () => {
    const storage = new MemoryStorage();
    const legacy = { ...createDefaultJob("2026-09-04T00:00:00.000Z"), schemaVersion: 1 };
    storage.setItem(LEGACY_FENCING_JOB_STORAGE_KEY, JSON.stringify(legacy));

    const loaded = loadFencingJob(storage);
    assert.equal(loaded.error, null);
    assert.equal(loaded.job?.schemaVersion, 2);
    assert.equal(loaded.job?.name, legacy.name);
    assert.equal(loaded.raw, JSON.stringify(legacy), "the legacy bytes are reported as the loaded raw");

    // A writer that loaded the legacy record may save with those bytes as its expectation.
    const saved = saveFencingJob({ ...loaded.job!, name: "Migrated edit", revision: loaded.job!.revision + 1 }, storage, { expectedRaw: loaded.raw });
    assert.equal(saved.ok, true);
    assert.equal(storage.getItem(LEGACY_FENCING_JOB_STORAGE_KEY), JSON.stringify(legacy), "legacy bytes stay intact");
    assert.equal(JSON.parse(storage.getItem(FENCING_JOB_STORAGE_KEY)!).name, "Migrated edit");
    // Once the v2 record exists, the legacy bytes are no longer the expected state.
    const stale = saveFencingJob(loaded.job!, storage, { expectedRaw: loaded.raw });
    assert.equal(stale.stale, true);
    assert.equal(storage.getItem(FENCING_JOB_STORAGE_KEY), saved.raw);
  });

  it("does not overwrite storage with an invalid job", () => {
    const storage = new MemoryStorage();
    const valid = createDefaultJob();
    saveFencingJob(valid, storage);
    const before = storage.getItem(FENCING_JOB_STORAGE_KEY);

    const invalid = { ...valid, name: "" };
    const saved = saveFencingJob(invalid as typeof valid, storage);
    assert.equal(saved.ok, false);
    assert.equal(storage.getItem(FENCING_JOB_STORAGE_KEY), before);
  });

  it("clears the saved job", () => {
    const storage = new MemoryStorage();
    saveFencingJob(createDefaultJob(), storage);

    assert.deepEqual(clearFencingJob(storage), { ok: true, error: null });
    assert.deepEqual(loadFencingJob(storage), { job: null, error: null, raw: null });
  });

  it("does not report success when storage silently drops or replaces a write", () => {
    const job = createDefaultJob();
    const dropped = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
    assert.equal(saveFencingJob(job, dropped).ok, false);
    const replaced = { ...dropped, getItem: () => '{"another":"record"}' };
    assert.match(saveFencingJob(job, replaced).error ?? "", /could not be verified|Recovery journal could not be staged/);
  });

  it("reports a failed readback and permits an explicit retry without mutating the open job", () => {
    const backing = new MemoryStorage(), job = createDefaultJob();
    const original = JSON.stringify(job);
    const unreadable = { getItem: () => { throw Error("Storage read denied"); }, setItem: backing.setItem.bind(backing), removeItem: backing.removeItem.bind(backing) };
    assert.equal(saveFencingJob(job, unreadable).ok, false);
    assert.equal(JSON.stringify(job), original);
    assert.equal(saveFencingJob(job, backing).ok, true);
    assert.deepEqual(loadFencingJob(backing).job, job);
  });

  it("rolls an interrupted project save back to the previous bytes on startup playback", () => {
    const storage = new MemoryStorage();
    const original = createDefaultJob("2026-09-22T00:00:00.000Z");
    const first = saveFencingJob(original, storage);
    assert.equal(first.ok, true);
    const previous = storage.getItem(FENCING_JOB_STORAGE_KEY);
    const edited = { ...original, name: "Interrupted edit" };
    const interrupted = saveFencingJob(edited, storage, {
      expectedRaw: previous,
      beforeCommit: () => { throw Error("process stopped"); },
    });
    assert.equal(interrupted.ok, false);
    assert.match(interrupted.error ?? "", /interrupted before its recovery journal committed/);
    assert.equal(storage.getItem(FENCING_JOB_STORAGE_KEY)?.includes("Interrupted edit"), true);
    const played = recoverStoredJournal(storage);
    assert.equal(played.status, "rolled-back");
    assert.equal(storage.getItem(FENCING_JOB_STORAGE_KEY), previous);
    assert.equal(loadFencingJob(storage).job?.name, original.name);
  });
});

// ---------------------------------------------------------------- B-02: a module record that did not save is named in the header
import { moduleSaveFailuresFor, reportModuleSaveFailure, reportModuleSaved, resetModuleSaveStatus } from "./persistence/moduleSaveStatus.ts";
import { saveStateOf } from "./projectIdentity.ts";
import { loadArchitect, saveArchitect, STORAGE_FULL_MESSAGE } from "./architect/persistence.ts";
import { emptyProject } from "./architect/model.ts";

describe("B-02 module save status", () => {
  it("keeps a failure per project and module until that module's next confirmed write", () => {
    resetModuleSaveStatus();
    reportModuleSaveFailure("job-a", "design", "Design was not saved.");
    reportModuleSaveFailure("job-b", "bom", "The bill of materials was not saved.");
    assert.deepEqual(moduleSaveFailuresFor("job-a").map((f) => [f.module, f.label]), [["design", "the design"]]);
    assert.deepEqual(moduleSaveFailuresFor("job-b").map((f) => f.module), ["bom"]);
    reportModuleSaved("job-a", "recipes");
    assert.equal(moduleSaveFailuresFor("job-a").length, 1, "another module's save does not clear it");
    reportModuleSaved("job-a", "design");
    assert.deepEqual(moduleSaveFailuresFor("job-a"), []);
    assert.equal(moduleSaveFailuresFor("job-b").length, 1, "another project's failure is untouched");
    resetModuleSaveStatus();
  });
  it("the header never says Saved while a module record of the open project did not save, and names it", () => {
    const base = { hydrated: true, error: false, savedRevision: 3, revision: 3 };
    assert.equal(saveStateOf(base).label, "Saved on this device");
    const one = saveStateOf({ ...base, moduleFailures: [{ label: "the design", message: "Design was not saved: this browser's storage is full." }] });
    assert.equal(one.state, "error");
    assert.equal(one.label, "Not saved: needs attention (the design)");
    assert.match(one.title, /The project record is saved, but the design was not: Design was not saved: this browser's storage is full\./);
    const two = saveStateOf({ ...base, moduleFailures: [{ label: "the bill of materials", message: "a" }, { label: "the design", message: "b" }] });
    assert.equal(two.label, "Not saved: needs attention (the bill of materials, the design)");
    assert.equal(saveStateOf({ ...base, error: true, moduleFailures: [{ label: "the design", message: "x" }] }).title,
      "The project could not be saved on this device. Open the Project menu to see why.", "a project record failure is still said first");
    assert.equal(saveStateOf({ ...base, hydrated: false, moduleFailures: [{ label: "the design", message: "x" }] }).state, "restoring");
  });
  it("a design write that fails is reported under the design, and the next one that lands clears it", () => {
    resetModuleSaveStatus();
    const id = "job-design-b02";
    const full = { getItem: (k: string) => store.get(k) ?? null, setItem: () => { throw Object.assign(new Error("Setting the value exceeded the quota."), { name: "QuotaExceededError" }); } };
    const store = new Map<string, string>();
    const ok = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } };
    const session = loadArchitect(id, ok);
    const failed = saveArchitect(session, { ...emptyProject(id), name: "Renamed" }, full);
    assert.equal(failed.error, STORAGE_FULL_MESSAGE);
    assert.deepEqual(moduleSaveFailuresFor(id).map((f) => [f.module, f.message]), [["design", STORAGE_FULL_MESSAGE]]);
    const saved = saveArchitect(session, { ...emptyProject(id), name: "Renamed" }, ok);
    assert.equal(saved.error, null);
    assert.deepEqual(moduleSaveFailuresFor(id), [], "the confirmed write cleared the failure");
    resetModuleSaveStatus();
  });
});
