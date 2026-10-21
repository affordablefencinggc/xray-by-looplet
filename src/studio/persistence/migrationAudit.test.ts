import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultJob } from "../domain.ts";
import { FENCING_JOB_STORAGE_KEY, LEGACY_FENCING_JOB_STORAGE_KEY, clearFencingJob, loadFencingJob, saveFencingJob } from "../persistence.ts";
import { discardMigrationOriginal, migrationAuditKey, readMigrationAudit, reverseProjectMigration } from "./migrationAudit.ts";
import { sha256Hex } from "../architect/designedScene.ts";

/** Synthetic B-14 fixture: an invented legacy (schema 1) project record. */
const T = "2026-09-04T00:00:00.000Z";
function world() {
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  const job = { ...createDefaultJob(T), name: "Legacy garden wall" };
  const legacyRaw = JSON.stringify({ ...job, schemaVersion: 1 });
  store.set(LEGACY_FENCING_JOB_STORAGE_KEY, legacyRaw);
  return { store, storage, job, legacyRaw };
}
const NOW = "2026-10-22T01:00:00.000Z";

test("the first save of a migrated legacy project records an audit entry and keeps the original bytes", () => {
  const w = world();
  const loaded = loadFencingJob(w.storage);
  assert.equal(loaded.job?.name, "Legacy garden wall");
  const saved = saveFencingJob(loaded.job!, w.storage, { expectedRaw: loaded.raw });
  assert.equal(saved.ok, true, saved.error ?? undefined);
  const entries = readMigrationAudit(w.storage, loaded.job!.id);
  assert.equal(entries.length, 1);
  const [e] = entries;
  assert.deepEqual({ kind: e.kind, from: e.fromVersion, to: e.toVersion, status: e.status, originalKey: e.originalKey }, { kind: "project-record", from: 1, to: 2, status: "applied", originalKey: LEGACY_FENCING_JOB_STORAGE_KEY });
  assert.equal(e.originalSha256, sha256Hex(w.legacyRaw));
  assert.equal(e.originalBytes, new TextEncoder().encode(w.legacyRaw).length);
  assert.equal(e.resultSha256, sha256Hex(w.store.get(FENCING_JOB_STORAGE_KEY)!));
  assert.equal(w.store.get(LEGACY_FENCING_JOB_STORAGE_KEY), w.legacyRaw, "original bytes untouched");
  const again = saveFencingJob({ ...loaded.job!, revision: loaded.job!.revision + 1 }, w.storage, { expectedRaw: saved.raw });
  assert.equal(again.ok, true);
  assert.equal(readMigrationAudit(w.storage, loaded.job!.id).length, 1, "only the migrating save is audited");
});

test("a project that was never legacy gets no audit entry", () => {
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  const job = createDefaultJob(T);
  assert.equal(saveFencingJob(job, storage, { expectedRaw: null }).ok, true);
  assert.deepEqual(readMigrationAudit(storage, job.id), []);
});

test("reversal restores the pre-migration state exactly and the project loads from the original bytes again", () => {
  const w = world();
  const loaded = loadFencingJob(w.storage);
  saveFencingJob(loaded.job!, w.storage, { expectedRaw: loaded.raw });
  const result = reverseProjectMigration(w.storage, { main: FENCING_JOB_STORAGE_KEY, legacy: LEGACY_FENCING_JOB_STORAGE_KEY }, loaded.job!.id, NOW);
  assert.equal(result.reversed, true);
  assert.equal(w.store.has(FENCING_JOB_STORAGE_KEY), false);
  assert.equal(w.store.get(LEGACY_FENCING_JOB_STORAGE_KEY), w.legacyRaw);
  const [e] = readMigrationAudit(w.storage, loaded.job!.id);
  assert.deepEqual({ status: e.status, reversedAt: e.reversedAt }, { status: "reversed", reversedAt: NOW });
  const reloaded = loadFencingJob(w.storage);
  assert.equal(reloaded.raw, w.legacyRaw);
  assert.equal(reloaded.job?.name, "Legacy garden wall");
  saveFencingJob(reloaded.job!, w.storage, { expectedRaw: reloaded.raw });
  assert.equal(readMigrationAudit(w.storage, loaded.job!.id).length, 2, "migrating again is audited again; history is kept");
});

test("reversal after later edits is refused unless discarding them is explicit, and the later bytes are archived exactly", () => {
  const w = world();
  const slots = { main: FENCING_JOB_STORAGE_KEY, legacy: LEGACY_FENCING_JOB_STORAGE_KEY };
  const loaded = loadFencingJob(w.storage);
  const first = saveFencingJob(loaded.job!, w.storage, { expectedRaw: loaded.raw });
  const edited = saveFencingJob({ ...loaded.job!, name: "Edited after migration", revision: loaded.job!.revision + 1 }, w.storage, { expectedRaw: first.raw });
  assert.equal(edited.ok, true);
  const refused = reverseProjectMigration(w.storage, slots, loaded.job!.id, NOW);
  assert.equal(refused.reversed, false);
  assert.match(refused.reason!, /edited since/i);
  assert.equal(w.store.get(FENCING_JOB_STORAGE_KEY), edited.raw, "nothing changed");
  const forced = reverseProjectMigration(w.storage, slots, loaded.job!.id, NOW, { discardLaterEdits: true });
  assert.equal(forced.reversed, true);
  const [e] = readMigrationAudit(w.storage, loaded.job!.id);
  assert.equal(w.store.get(e.laterEditsKey!), edited.raw, "the edited bytes are kept, byte for byte");
  assert.equal(e.laterEditsSha256, sha256Hex(edited.raw!));
});

test("reversal is refused when the original bytes are missing or changed", () => {
  const w = world();
  const slots = { main: FENCING_JOB_STORAGE_KEY, legacy: LEGACY_FENCING_JOB_STORAGE_KEY };
  const loaded = loadFencingJob(w.storage);
  saveFencingJob(loaded.job!, w.storage, { expectedRaw: loaded.raw });
  w.store.set(LEGACY_FENCING_JOB_STORAGE_KEY, w.legacyRaw + " ");
  assert.match(reverseProjectMigration(w.storage, slots, loaded.job!.id, NOW).reason!, /original.*no longer|changed/i);
  w.store.delete(LEGACY_FENCING_JOB_STORAGE_KEY);
  assert.match(reverseProjectMigration(w.storage, slots, loaded.job!.id, NOW).reason!, /original.*no longer|missing/i);
  assert.equal(w.store.has(FENCING_JOB_STORAGE_KEY), true);
});

test("discarding the original needs the exact confirmation, keeps the audit entry and ends reversibility", () => {
  const w = world();
  const slots = { main: FENCING_JOB_STORAGE_KEY, legacy: LEGACY_FENCING_JOB_STORAGE_KEY };
  const loaded = loadFencingJob(w.storage);
  saveFencingJob(loaded.job!, w.storage, { expectedRaw: loaded.raw });
  assert.throws(() => discardMigrationOriginal(w.storage, slots, loaded.job!.id, "discard", NOW), /type discard original/i);
  assert.equal(w.store.has(LEGACY_FENCING_JOB_STORAGE_KEY), true);
  discardMigrationOriginal(w.storage, slots, loaded.job!.id, "discard original", NOW);
  assert.equal(w.store.has(LEGACY_FENCING_JOB_STORAGE_KEY), false);
  const [e] = readMigrationAudit(w.storage, loaded.job!.id);
  assert.deepEqual({ status: e.status, discardedAt: e.discardedAt }, { status: "original-discarded", discardedAt: NOW });
  assert.match(reverseProjectMigration(w.storage, slots, loaded.job!.id, NOW).reason!, /discarded/i);
  assert.equal(w.store.has(FENCING_JOB_STORAGE_KEY), true);
});

test("if the audit cannot be written the migrating save is refused and nothing changes", () => {
  const w = world();
  const loaded = loadFencingJob(w.storage);
  const failing = { ...w.storage, setItem: (k: string, v: string) => { if (k.startsWith("xray:migration-audit:")) throw Error("quota"); w.store.set(k, v); } };
  const result = saveFencingJob(loaded.job!, failing, { expectedRaw: loaded.raw });
  assert.equal(result.ok, false);
  assert.match(result.error!, /migration audit/i);
  assert.equal(w.store.has(FENCING_JOB_STORAGE_KEY), false);
  assert.equal(w.store.get(LEGACY_FENCING_JOB_STORAGE_KEY), w.legacyRaw);
});

test("audit history is retained when the project record is cleared", () => {
  const w = world();
  const loaded = loadFencingJob(w.storage);
  saveFencingJob(loaded.job!, w.storage, { expectedRaw: loaded.raw });
  clearFencingJob(w.storage);
  assert.equal(readMigrationAudit(w.storage, loaded.job!.id).length, 1);
  assert.ok(w.store.has(migrationAuditKey(loaded.job!.id)));
});
