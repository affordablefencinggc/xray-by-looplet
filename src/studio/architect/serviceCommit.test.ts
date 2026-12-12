import assert from "node:assert/strict";
import { test } from "node:test";
import { createDefaultJob } from "../domain.ts";
import { FENCING_JOB_STORAGE_KEY, loadFencingJob, saveFencingJob } from "../persistence.ts";
import { emptyProject } from "./model.ts";
import { persistRouteChange, ServiceWriteConflict } from "./serviceCommit.ts";
import { setReadOnlyWindow } from "../persistence/readOnlyWindow.ts";
import { validatedStudy } from "./serviceStudy.fixture.ts";

class MemoryStorage {
  data = new Map<string, string>();
  full = false;
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) {
    if (this.full) throw new DOMException("Storage quota exceeded", "QuotaExceededError");
    this.data.set(key, value);
  }
  removeItem(key: string) { this.data.delete(key); }
}

function room() {
  const job = createDefaultJob();
  job.bom = [{ id: "existing-item", item: "Existing line", quantity: 4, unit: "m", formula: "4",
    confidenceTier: "single-source", evidenceIds: [], rate: 10, amount: 40, reviewRequired: false }];
  job.quoteDraft = { id: "quote-existing", createdAt: job.createdAt, status: "ready", lines: structuredClone(job.bom),
    subtotal: 40, tax: 4, total: 44, loopletReceipt: null };
  const project = emptyProject(job.id);
  const storage = new MemoryStorage();
  assert.equal(saveFencingJob(job, storage, { expectedRaw: null }).ok, true);
  function reopen() {
    const { job, raw, error } = loadFencingJob(storage);
    assert.equal(error, null);
    assert.ok(job && raw);
    return { job, lastSavedJobRaw: raw, persistenceHydrated: true, persistenceRecoveryBlocked: false, hydrationStatus: "ready" };
  }
  return { storage, project, reopen, state: reopen(), study: validatedStudy(project) };
}

test("save and reopen publishes only the route transaction and its job revision, preserving the existing quote and BOM", () => {
  const { storage, project, reopen, state, study } = room();
  const before = structuredClone({ state, project, study });
  const saved = persistRouteChange(state, project, undefined, { kind: "accept", study }, storage);
  assert.deepEqual({ state, project, study }, before);
  assert.equal(saved.lastSavedJobRevision, state.job.revision + 1);
  assert.equal(saved.lastSavedJobRaw, storage.getItem(FENCING_JOB_STORAGE_KEY));
  assert.equal(saved.persistenceError, null);
  assert.deepEqual(reopen().job, saved.job);
  assert.deepEqual(saved.job.serviceBook?.current, study);
  assert.equal(saved.job.revisionHistory.length, 1);
  assert.match(saved.job.revisionHistory[0].summary, /1200 mm/);
  const stripEdit = ({ revision, updatedAt, serviceBook, revisionHistory, ...rest }: typeof state.job) => rest;
  assert.deepEqual(stripEdit(saved.job), stripEdit(state.job));
  assert.equal(saved.job.quoteDraft?.total, 44);
  assert.equal(saved.job.bom.length, 1);
});

test("undo, redo and removal survive reopening with no fallback to earlier active geometry", () => {
  const { storage, project, reopen, state, study } = room();
  persistRouteChange(state, project, undefined, { kind: "accept", study }, storage);
  for (const [kind, active] of [["undo", false], ["redo", true], ["remove", false], ["undo", true], ["redo", false]] as const) {
    const current = reopen();
    persistRouteChange(current, project, current.job.serviceBook, { kind }, storage);
    const next = reopen();
    assert.deepEqual(next.job.serviceBook?.current, active ? study : null);
    assert.deepEqual(next.job.quoteDraft, state.job.quoteDraft);
    assert.deepEqual(next.job.bom, state.job.bom);
    assert.equal(next.job.revision, current.job.revision + 1);
  }
});

test("a superseded window cannot erase the other window's newer job or accept a stale panel action", () => {
  const { storage, project, reopen, state, study } = room();
  persistRouteChange(state, project, undefined, { kind: "accept", study }, storage);
  const newer = reopen(), unchanged = structuredClone(storage.data);
  assert.throws(() => persistRouteChange(state, project, undefined, { kind: "accept", study }, storage), ServiceWriteConflict);
  assert.throws(() => persistRouteChange(newer, project, undefined, { kind: "remove" }, storage), /changed/i);
  assert.deepEqual(storage.data, unchanged);
  assert.deepEqual(reopen(), newer);
  assert.equal(state.job.serviceBook, undefined);
});

test("quota failure on replacement leaves the prior active set and the job bytes intact", () => {
  const { storage, project, reopen, state, study } = room();
  persistRouteChange(state, project, undefined, { kind: "accept", study }, storage);
  const current = reopen(), before = structuredClone(current);
  const raw = storage.getItem(FENCING_JOB_STORAGE_KEY);
  storage.full = true;
  assert.throws(() => persistRouteChange(current, project, current.job.serviceBook,
    { kind: "accept", study: validatedStudy(project, 900) }, storage));
  assert.deepEqual(current, before);
  assert.equal(storage.getItem(FENCING_JOB_STORAGE_KEY), raw);
  assert.deepEqual(reopen(), before);
});

test("unready, recovering, foreign, stale or malformed actions never write to the active job", () => {
  const { storage, project, state, study } = room();
  const raw = structuredClone(storage.data);
  const change = { kind: "accept", study } as const;
  for (const patch of [{ persistenceHydrated: false }, { persistenceRecoveryBlocked: true }, { hydrationStatus: "opening" }])
    assert.throws(() => persistRouteChange({ ...state, ...patch }, project, undefined, change, storage));
  assert.throws(() => persistRouteChange(state, emptyProject("another"), undefined, change, storage));
  assert.throws(() => persistRouteChange(state, { ...project, revision: project.revision + 1 }, undefined, change, storage));
  assert.throws(() => persistRouteChange(state, project, undefined, { ...change, study: { ...study, routes: [] } }, storage));
  assert.deepEqual(storage.data, raw);
  assert.equal(state.job.serviceBook, undefined);
});

test("damaged geometry is refused on reopen and the exact malformed bytes are kept for recovery", () => {
  const { storage, project, reopen, state, study } = room();
  persistRouteChange(state, project, undefined, { kind: "accept", study }, storage);
  const { job } = reopen();
  job.serviceBook!.current!.routes[0].points[1][0]++;
  const damaged = JSON.stringify(job);
  storage.setItem(FENCING_JOB_STORAGE_KEY, damaged);
  const result = loadFencingJob(storage);
  assert.equal(result.job, null);
  assert.match(result.error!, /validation/i);
  assert.equal(result.raw, damaged);
  assert.equal(storage.getItem(FENCING_JOB_STORAGE_KEY), damaged);
});

test("a read-only window cannot save, remove or navigate route history", () => {
  const { storage, project, state, study } = room();
  const before = structuredClone(storage.data);
  setReadOnlyWindow(true);
  try {
    for (const action of [{kind: "accept", study}, {kind: "remove"}, {kind: "undo"}, {kind: "redo"}] as const)
      assert.throws(() => persistRouteChange(state, project, undefined, action, storage), /read-only/i);
    assert.deepEqual(storage.data, before);
  } finally { setReadOnlyWindow(false); }
});

test("a malformed action at runtime cannot act as removal of an existing saved set", () => {
  const { storage, project, reopen, state, study } = room();
  persistRouteChange(state, project, undefined, { kind: "accept", study }, storage);
  const saved = reopen();
  for (const action of [{}, { kind: "unrecognised" }]) {
    assert.throws(() => persistRouteChange(saved, project, saved.job.serviceBook, action as never, storage));
    assert.deepEqual(reopen(), saved);
  }
});
