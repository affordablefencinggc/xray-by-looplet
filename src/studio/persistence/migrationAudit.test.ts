import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultJob } from "../domain.ts";
import { FENCING_JOB_STORAGE_KEY, LEGACY_FENCING_JOB_STORAGE_KEY, clearFencingJob, loadFencingJob, saveFencingJob } from "../persistence.ts";
import { beginModuleUpgradeAudit, discardMigrationOriginal, discardModuleOriginal, markMigrationApplied, migrationAuditKey, originalRetention, readMigrationAudit, reverseModuleMigration, reverseProjectMigration } from "./migrationAudit.ts";
import { sha256Hex } from "../architect/designedScene.ts";
import { BIN_RETENTION_DAYS, ORIGINAL_RETENTION_DAYS, retentionOf, describeRetention } from "./retention.ts";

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

// ---- B-14 boundary work: module records share the history, a kept original has a retention period.
const moduleInput = (over: Partial<Parameters<typeof beginModuleUpgradeAudit>[1]> = {}) => ({ projectId: "job-m", module: "source-takeoff", mainKey: "xray:source-takeoff:v1:job-m:abc", originalRaw: "{\"v\":1}", resultRaw: "{\"v\":2}", fromVersion: 1, toVersion: 2, resultRevision: 3, now: NOW, ...over });
function moduleWorld() {
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  store.set("xray:source-takeoff:v1:job-m:abc", "{\"v\":1}");
  return { store, storage };
}

test("a module upgrade is audited with its original bytes archived BEFORE the record is rewritten", () => {
  const { store, storage } = moduleWorld();
  const id = beginModuleUpgradeAudit(storage, moduleInput());
  const [e] = readMigrationAudit(storage, "job-m");
  assert.equal(e.id, id);
  assert.deepEqual({ kind: e.kind, module: e.module, status: e.status }, { kind: "module-record", module: "source-takeoff", status: "pending" });
  assert.equal(store.get(e.originalKey), "{\"v\":1}");
  assert.equal(e.originalSha256, sha256Hex("{\"v\":1}"));
  assert.ok(e.originalKey.split(":").includes("job-m"), "the archive key names the project, so deleting the project finds it");
  markMigrationApplied(storage, "job-m", id);
  assert.equal(readMigrationAudit(storage, "job-m")[0].status, "applied");
});

test("if the archive or the entry cannot be stored the whole module audit is refused and nothing is left behind", () => {
  const { store, storage } = moduleWorld();
  for (const failOn of [(k: string) => k.includes(":original:"), (k: string) => k.startsWith("xray:migration-audit:") && !k.includes(":original:")]) {
    const failing = { ...storage, setItem: (k: string, v: string) => { if (failOn(k)) throw Error("quota"); store.set(k, v); } };
    assert.throws(() => beginModuleUpgradeAudit(failing, moduleInput()), /quota/);
    assert.deepEqual([...store.keys()].filter(k => k.startsWith("xray:migration-")), [], String(failOn));
  }
});

test("the project record's reverse and discard ignore module entries, and module entries are reversed on their own", () => {
  const w = world();
  const loaded = loadFencingJob(w.storage);
  saveFencingJob(loaded.job!, w.storage, { expectedRaw: loaded.raw });
  const projectId = loaded.job!.id;
  w.store.set("xray:source-takeoff:v1:" + projectId + ":abc", "{\"v\":2}");
  const id = beginModuleUpgradeAudit(w.storage, moduleInput({ projectId, mainKey: "xray:source-takeoff:v1:" + projectId + ":abc", resultRaw: "{\"v\":2}" }));
  markMigrationApplied(w.storage, projectId, id);
  const slots = { main: FENCING_JOB_STORAGE_KEY, legacy: LEGACY_FENCING_JOB_STORAGE_KEY };
  assert.equal(reverseProjectMigration(w.storage, slots, projectId, NOW).reversed, true, "the project record is reversed, not the later module entry");
  const entries = readMigrationAudit(w.storage, projectId);
  assert.deepEqual(entries.map(e => [e.kind, e.status]), [["project-record", "reversed"], ["module-record", "applied"]]);
  assert.equal(reverseModuleMigration(w.storage, projectId, id, NOW).reversed, true);
  assert.equal(w.store.get("xray:source-takeoff:v1:" + projectId + ":abc"), "{\"v\":1}");
});

test("discarding a module original needs the exact phrase, removes the archive and keeps the entry", () => {
  const { store, storage } = moduleWorld();
  const id = beginModuleUpgradeAudit(storage, moduleInput());
  markMigrationApplied(storage, "job-m", id);
  const [e] = readMigrationAudit(storage, "job-m");
  assert.throws(() => discardModuleOriginal(storage, "job-m", id, "discard", NOW), /type discard original/i);
  assert.ok(store.has(e.originalKey));
  discardModuleOriginal(storage, "job-m", id, "discard original", NOW);
  assert.equal(store.has(e.originalKey), false);
  assert.equal(readMigrationAudit(storage, "job-m")[0].status, "original-discarded");
  assert.match(reverseModuleMigration(storage, "job-m", id, NOW).reason!, /discarded/i);
});

test("two applied upgrades of the same original bytes keep separate archives, so discarding one never discards the other's", () => {
  const { store, storage } = moduleWorld();
  const first = beginModuleUpgradeAudit(storage, moduleInput());
  markMigrationApplied(storage, "job-m", first);
  const second = beginModuleUpgradeAudit(storage, moduleInput({ resultRaw: "{\"v\":2,\"again\":true}" }));
  markMigrationApplied(storage, "job-m", second);
  const [a, b] = readMigrationAudit(storage, "job-m");
  assert.notEqual(a.originalKey, b.originalKey, "each entry has its own archive");
  discardModuleOriginal(storage, "job-m", first, "discard original", NOW);
  assert.equal(store.get(b.originalKey), "{\"v\":1}", "the second entry's original is still stored");
  store.set("xray:source-takeoff:v1:job-m:abc", "{\"v\":2,\"again\":true}");
  assert.equal(reverseModuleMigration(storage, "job-m", second, NOW).reversed, true);
  assert.equal(store.get("xray:source-takeoff:v1:job-m:abc"), "{\"v\":1}");
});

test("a kept original reports a 90 day retention from the upgrade, only while it is kept and reversible", () => {
  const { storage } = moduleWorld();
  const id = beginModuleUpgradeAudit(storage, moduleInput({ now: "2026-07-01T00:00:00.000Z" }));
  markMigrationApplied(storage, "job-m", id);
  const [e] = readMigrationAudit(storage, "job-m");
  assert.equal(originalRetention(e, new Date("2026-07-31T00:00:00.000Z"))!.daysLeft, 60);
  assert.equal(originalRetention(e, new Date("2026-09-29T00:00:00.000Z"))!.expired, true);
  assert.equal(originalRetention({ ...e, status: "reversed" }, new Date("2026-07-31T00:00:00.000Z")), null);
  assert.equal(originalRetention({ ...e, status: "original-discarded" }, new Date("2026-07-31T00:00:00.000Z")), null);
  assert.equal(originalRetention({ ...e, status: "pending" }, new Date("2026-07-31T00:00:00.000Z")), null);
});

test("audit history is retained when the project record is cleared", () => {
  const w = world();
  const loaded = loadFencingJob(w.storage);
  saveFencingJob(loaded.job!, w.storage, { expectedRaw: loaded.raw });
  clearFencingJob(w.storage);
  assert.equal(readMigrationAudit(w.storage, loaded.job!.id).length, 1);
  assert.ok(w.store.has(migrationAuditKey(loaded.job!.id)));
});

// ---- B-08 / B-14: the retention periods (moved with the audit tests).
/** Synthetic B-08 / B-14 fixtures: invented times only. */
const START = "2026-10-01T00:00:00.000Z";
const at = (iso: string) => new Date(iso);

test("the periods are fixed and stated: a binned project is kept 30 days, a kept original 90 days", () => {
  assert.equal(BIN_RETENTION_DAYS, 30);
  assert.equal(ORIGINAL_RETENTION_DAYS, 90);
});

test("a binned project reports the day it becomes eligible and the whole days left, rounding up so the last day still counts", () => {
  const r = retentionOf(START, BIN_RETENTION_DAYS, at("2026-10-01T00:00:00.000Z"));
  assert.equal(r.expiresAt, "2026-10-31T00:00:00.000Z");
  assert.equal(r.expired, false);
  assert.equal(r.daysLeft, 30);
  assert.equal(retentionOf(START, 30, at("2026-10-30T23:00:00.000Z")).daysLeft, 1, "an hour short of the end is still one day left");
  assert.equal(retentionOf(START, 30, at("2026-10-15T12:00:00.000Z")).daysLeft, 16);
});

test("the period is over exactly at the expiry time, not a moment before", () => {
  assert.equal(retentionOf(START, 30, at("2026-10-30T23:59:59.999Z")).expired, false);
  const over = retentionOf(START, 30, at("2026-10-31T00:00:00.000Z"));
  assert.equal(over.expired, true);
  assert.equal(over.daysLeft, 0);
  assert.equal(retentionOf(START, 30, at("2027-03-01T00:00:00.000Z")).expired, true);
});

test("a start time that cannot be read never counts as expired, so nothing becomes deletable by a damaged date", () => {
  for (const bad of ["", "not a date", "2026-13-45T00:00:00Z", "0"]) {
    const r = retentionOf(bad, 30, at("2030-01-01T00:00:00.000Z"));
    assert.equal(r.expired, false, bad);
    assert.equal(r.known, false, bad);
  }
  assert.equal(retentionOf(undefined, 30, at("2030-01-01T00:00:00.000Z")).expired, false);
});

test("a start time in the future (a clock that went back) is not expired and keeps the full period", () => {
  const r = retentionOf("2026-11-01T00:00:00.000Z", 30, at("2026-10-01T00:00:00.000Z"));
  assert.equal(r.expired, false);
  assert.equal(r.daysLeft, 30);
});

test("the words say what happens and never promise an automatic deletion", () => {
  assert.match(describeRetention(retentionOf(START, 30, at("2026-10-15T12:00:00.000Z"))), /16 days left/);
  assert.match(describeRetention(retentionOf(START, 30, at("2026-10-30T23:00:00.000Z"))), /1 day left/);
  const over = describeRetention(retentionOf(START, 30, at("2026-12-01T00:00:00.000Z")));
  assert.match(over, /retention period has passed/i);
  assert.match(over, /nothing is deleted until you choose/i);
  assert.doesNotMatch(describeRetention(retentionOf("garbage", 30, at("2026-12-01T00:00:00.000Z"))), /passed|days left/);
});
