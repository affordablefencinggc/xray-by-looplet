import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  RECOVERY_BEFORE_STORAGE_KEY,
  RECOVERY_JOURNAL_SCHEMA,
  RECOVERY_JOURNAL_STORAGE_KEY,
  commitStagedWrite,
  digestText,
  emptyRecoveryJournal,
  parseRecoveryJournal,
  playbackRecoveryJournal,
  recoverStoredJournal,
  stageJournalledWrite,
  type JournalEntry,
  type JournalStorage,
} from "./recoveryJournal.ts";
import type { InterruptedSave } from "./recoveryJournal.ts";
import { createDefaultJob } from "../domain.ts";
import { FENCING_JOB_STORAGE_KEY, LEGACY_FENCING_JOB_STORAGE_KEY, loadFencingJob, saveFencingJob } from "../persistence.ts";
import { describeInterruptedSave, readInterruptedSaveNote, rememberInterruptedSave, forgetInterruptedSave, INTERRUPTED_SAVE_NOTE_KEY } from "./interruptedSave.ts";
import { PROJECT_NOTE_EVENT, announceProjectNote, noteFromEvent } from "./projectNote.ts";

const PROJECT = "project-1";
const NOW = new Date("2026-09-22T00:00:00.000Z");
const LATER = new Date("2026-09-22T00:00:01.000Z");

class MemoryStorage implements JournalStorage {
  readonly map = new Map<string, string>();
  getItem(key: string) { return this.map.has(key) ? this.map.get(key)! : null; }
  setItem(key: string, value: string) { this.map.set(key, value); }
  removeItem(key: string) { this.map.delete(key); }
}

function entry(sequence: number, committedAt: string | null, targetKey = `key-${sequence}`, text = `value-${sequence}`): JournalEntry {
  const before = sequence === 1 ? null : `before-${sequence}`;
  return {
    format: RECOVERY_JOURNAL_SCHEMA,
    sequence,
    operation: "save-project",
    targetKey,
    beforeSha256: before === null ? null : digestText(before),
    afterSha256: digestText(text),
    startedAt: NOW.toISOString(),
    committedAt,
  };
}

describe("SC-16 recovery journal", () => {
  it("B3 rejects a journal whose sequences go backwards", async () => {
    const journal = {
      ...emptyRecoveryJournal(PROJECT),
      entries: [entry(1, NOW.toISOString()), entry(3, NOW.toISOString()), entry(2, NOW.toISOString())],
    };
    await assert.rejects(async () => parseRecoveryJournal(journal), /strictly increase/);
  });

  it("B4 rejects two uncommitted entries", async () => {
    const journal = { ...emptyRecoveryJournal(PROJECT), entries: [entry(1, null), entry(2, null)] };
    await assert.rejects(async () => parseRecoveryJournal(journal), /more than one uncommitted/);
  });

  it("B8 rolls back the in-flight save and leaves the committed entry", () => {
    const storage = new MemoryStorage();
    const committed = entry(1, NOW.toISOString(), "kept", "kept-after");
    const staged = stageJournalledWrite({
      storage, projectId: PROJECT, operation: "save-project", targetKey: "draft", next: "new-draft", now: LATER,
    });
    assert.equal(staged.status, "staged");
    commitStagedWrite(storage, LATER);
    storage.setItem("kept", "kept-after");
    const second = stageJournalledWrite({
      storage, projectId: PROJECT, operation: "save-project", targetKey: "draft", next: "crashed-draft", now: new Date("2026-09-22T00:00:02.000Z"),
    });
    assert.equal(second.status, "staged");
    assert.equal(storage.getItem("draft"), "crashed-draft");
    const played = recoverStoredJournal(storage);
    assert.equal(played.status, "rolled-back");
    if (played.status !== "rolled-back") return;
    assert.equal(storage.getItem("draft"), "new-draft");
    assert.equal(storage.getItem("kept"), "kept-after");
    assert.equal(played.journal.entries.length, 1);
    assert.equal(played.journal.entries[0].committedAt, LATER.toISOString());
    assert.equal(played.journal.entries[0].targetKey, "draft");
    assert.equal(storage.getItem(RECOVERY_BEFORE_STORAGE_KEY), null);
    assert.equal(committed.targetKey, "kept");
    const again = recoverStoredJournal(storage);
    assert.equal(again.status, "clean");
  });

  it("Z-10 a rolled-back result names the interrupted save and the bytes it put back, so the person can be told", () => {
    const storage = new MemoryStorage();
    storage.setItem("draft", "confirmed-bytes");
    const staged = stageJournalledWrite({
      storage, projectId: PROJECT, operation: "save-project", targetKey: "draft", next: "unconfirmed-bytes", now: LATER,
    });
    assert.equal(staged.status, "staged");
    const played = recoverStoredJournal(storage);
    assert.equal(played.status, "rolled-back");
    if (played.status !== "rolled-back") return;
    assert.equal(storage.getItem("draft"), "confirmed-bytes");
    assert.equal(played.interrupted.entry.operation, "save-project");
    assert.equal(played.interrupted.entry.targetKey, "draft");
    assert.equal(played.interrupted.entry.startedAt, LATER.toISOString());
    assert.equal(played.interrupted.restoredText, "confirmed-bytes");
    assert.equal(played.journal.entries.some((item) => item.committedAt === null), false, "the interrupted entry is not kept in flight");
  });

  it("Z-10 a save that was interrupted before the target was written still reports it, with the bytes that were never replaced", () => {
    const storage = new MemoryStorage();
    storage.setItem("draft", "confirmed-bytes");
    stageJournalledWrite({ storage, projectId: PROJECT, operation: "save-project", targetKey: "draft", next: "unconfirmed-bytes", now: LATER });
    storage.setItem("draft", "confirmed-bytes"); // the crash came before the target write reached storage
    const played = recoverStoredJournal(storage);
    assert.equal(played.status, "rolled-back");
    if (played.status !== "rolled-back") return;
    assert.equal(played.interrupted.restoredText, "confirmed-bytes");
    assert.equal(storage.getItem("draft"), "confirmed-bytes");
  });

  it("Z-10 an interrupted first write of a record reports that nothing was there before, and removes it", () => {
    const storage = new MemoryStorage();
    stageJournalledWrite({ storage, projectId: PROJECT, operation: "save-project", targetKey: "main", next: "first-bytes", now: LATER });
    assert.equal(storage.getItem("main"), "first-bytes");
    const played = recoverStoredJournal(storage);
    assert.equal(played.status, "rolled-back");
    if (played.status !== "rolled-back") return;
    assert.equal(played.interrupted.restoredText, null);
    assert.equal(storage.getItem("main"), null);
  });

  it("B9 quarantines two in-flight entries and does not change stored bytes", () => {
    const storage = new MemoryStorage();
    storage.setItem("draft", "untouched");
    const raw = { ...emptyRecoveryJournal(PROJECT), entries: [entry(1, null, "draft", "one"), entry(2, null, "draft", "two")] };
    storage.setItem(RECOVERY_JOURNAL_STORAGE_KEY, JSON.stringify(raw));
    const calls: string[] = [];
    const played = playbackRecoveryJournal(raw, null, (key) => {
      calls.push(key);
      return storage.getItem(key);
    });
    assert.equal(played.status, "quarantined");
    if (played.status === "quarantined") assert.match(played.reason, /more than one uncommitted/);
    assert.deepEqual(calls, []);
    const recovered = recoverStoredJournal(storage);
    assert.equal(recovered.status, "quarantined");
    assert.equal(storage.getItem("draft"), "untouched");
    assert.equal(storage.getItem(RECOVERY_JOURNAL_STORAGE_KEY), JSON.stringify(raw));
  });

  it("refuses a second staged write while one save is in flight", () => {
    const storage = new MemoryStorage();
    assert.equal(stageJournalledWrite({
      storage, projectId: PROJECT, operation: "save-project", targetKey: "draft", next: "first", now: NOW,
    }).status, "staged");
    const second = stageJournalledWrite({
      storage, projectId: PROJECT, operation: "save-project", targetKey: "draft", next: "second", now: LATER,
    });
    assert.equal(second.status, "quarantined");
    assert.equal(storage.getItem("draft"), "first");
  });

  it("moves a fully committed journal to the next project saved, but refuses while another project's save is in flight", () => {
    const storage = new MemoryStorage();
    stageJournalledWrite({ storage, projectId: PROJECT, operation: "save-project", targetKey: "main", next: "a", now: NOW });
    const other = { storage, projectId: "project-2", operation: "save-project", targetKey: "main", next: "b", now: LATER };
    const blocked = stageJournalledWrite(other);
    assert.deepEqual(blocked, { status: "quarantined", reason: "Recovery journal belongs to another project. The target was not written." });
    assert.equal(storage.getItem("main"), "a");
    commitStagedWrite(storage, NOW);
    const moved = stageJournalledWrite(other);
    assert.equal(moved.status, "staged");
    assert.equal(storage.getItem("main"), "b");
    const journal = parseRecoveryJournal(JSON.parse(storage.getItem(RECOVERY_JOURNAL_STORAGE_KEY)!));
    assert.equal(journal.projectId, "project-2");
    assert.deepEqual(journal.entries.map((item) => [item.sequence, item.committedAt]), [[1, null]]);
    assert.equal(recoverStoredJournal(storage).status, "rolled-back");
    assert.equal(storage.getItem("main"), "a", "an interrupted save of the new project still rolls back to the old bytes");
  });
});

// ---- Z-10: the plain-words note for an interrupted save.
/** Synthetic Z-10 fixtures: an invented project, no customer data. */
const T_NOTE = "2026-10-27T01:02:03.000Z";
function interrupted(targetKey: string, restoredText: string | null, operation = "save-project"): InterruptedSave {
  return { entry: { format: RECOVERY_JOURNAL_SCHEMA, sequence: 4, operation, targetKey, beforeSha256: restoredText === null ? null : digestText(restoredText), afterSha256: digestText("unconfirmed"), startedAt: T_NOTE, committedAt: null }, restoredText };
}

describe("Z-10 interrupted save notice", () => {
  it("says which confirmed save was put back when the project record had an earlier revision", () => {
    const job = { ...createDefaultJob(T_NOTE), name: "Garden wall", revision: 7 };
    const note = describeInterruptedSave(interrupted(FENCING_JOB_STORAGE_KEY, JSON.stringify(job)), () => false);
    assert.equal(note.restored.kind, "project");
    if (note.restored.kind !== "project") return;
    assert.equal(note.restored.name, "Garden wall");
    assert.equal(note.restored.revision, 7);
    assert.equal(note.startedAt, T_NOTE);
    assert.match(note.body, /last confirmed save/i);
    assert.match(note.body, /Garden wall/);
    assert.match(note.body, /revision 7/);
    assert.match(note.body, /change that was being saved was not kept/i);
  });

  it("explains the first upgrade of an older record: the older record is back and the upgrade runs again at the next save", () => {
    const note = describeInterruptedSave(interrupted(FENCING_JOB_STORAGE_KEY, null), key => key === LEGACY_FENCING_JOB_STORAGE_KEY);
    assert.equal(note.restored.kind, "older-record");
    assert.match(note.body, /older saved project record/i);
    assert.match(note.body, /upgrade/i);
    assert.match(note.body, /next save/i);
  });

  it("explains a first write with nothing earlier to put back", () => {
    const note = describeInterruptedSave(interrupted(FENCING_JOB_STORAGE_KEY, null), () => false);
    assert.equal(note.restored.kind, "nothing-earlier");
    assert.match(note.body, /no earlier confirmed save/i);
  });

  it("does not claim a project name for a record it cannot read, and still reports the interrupted save", () => {
    const note = describeInterruptedSave(interrupted(FENCING_JOB_STORAGE_KEY, "{not json"), () => false);
    assert.equal(note.restored.kind, "unreadable");
    assert.match(note.body, /could not be read/i);
    assert.doesNotMatch(note.body, /undefined|null/);
  });

  it("reports a save of anything else in general words, without inventing a project name", () => {
    const note = describeInterruptedSave(interrupted("xray:price-books:v1:job-1", "{\"x\":1}", "save-price-books"), () => false);
    assert.equal(note.restored.kind, "other");
    assert.match(note.body, /last confirmed version/i);
  });

  it("keeps the note for a reload of the same tab until it is dismissed", () => {
    const storage = new MemoryStorage();
    const note = describeInterruptedSave(interrupted(FENCING_JOB_STORAGE_KEY, JSON.stringify({ ...createDefaultJob(T_NOTE), revision: 2 })), () => false);
    rememberInterruptedSave(storage, note);
    assert.deepEqual(readInterruptedSaveNote(storage), note);
    forgetInterruptedSave(storage);
    assert.equal(readInterruptedSaveNote(storage), null);
    assert.equal(storage.getItem(INTERRUPTED_SAVE_NOTE_KEY), null);
  });

  it("ignores a stored note that is damaged instead of showing it or throwing", () => {
    const storage = new MemoryStorage();
    storage.setItem(INTERRUPTED_SAVE_NOTE_KEY, "{broken");
    assert.equal(readInterruptedSaveNote(storage), null);
    storage.setItem(INTERRUPTED_SAVE_NOTE_KEY, JSON.stringify({ title: 5 }));
    assert.equal(readInterruptedSaveNote(storage), null);
  });
});

// ---- B-03: a note that is still there after the project switch (the project dialog closes when the copy opens).
describe("B-03 project note", () => {
  it("announces a note as an event any page host can listen for", () => {
    const seen: Event[] = [], target = new EventTarget();
    target.addEventListener(PROJECT_NOTE_EVENT, event => seen.push(event));
    announceProjectNote({ title: "Copy created", body: "Created Garden copy." }, target);
    assert.equal(seen.length, 1);
    assert.deepEqual(noteFromEvent(seen[0]), { title: "Copy created", body: "Created Garden copy." });
  });
  it("ignores an event whose detail is not a title and a body, so a stray event never renders as a note", () => {
    for (const detail of [null, "text", { title: 5, body: "x" }, { title: "x" }, {}]) assert.equal(noteFromEvent(new CustomEvent(PROJECT_NOTE_EVENT, { detail })), null);
    assert.equal(noteFromEvent(new Event(PROJECT_NOTE_EVENT)), null);
  });
  it("keeps a very long body within a readable size", () => {
    const body = "x".repeat(5000);
    const note = noteFromEvent(new CustomEvent(PROJECT_NOTE_EVENT, { detail: { title: "T", body } }));
    assert.ok(note && note.body.length <= 1200 && note.body.endsWith("..."));
  });
});

// ---- B-02 (wk-b02, 2026-11-06): a refused or dropped save puts the journal back, so the same save can be repeated.
// Found in a real browser: with room for the journal entry but not for the before-image or the record, the first save was refused in words and the in-flight
// entry was left behind, so "Retry saving project" answered "A journalled save is already in flight" for ever (only a reload cleared it, and it lost the edit).
const quota = () => Object.assign(new Error("Setting the value exceeded the quota."), { name: "QuotaExceededError" });

/** A storage that can refuse (throw), silently drop or have another writer interfere with the writes to chosen keys. */
class FaultStorage extends MemoryStorage {
  readonly rules = new Map<string, { mode: "throw" | "swallow"; times: number; before?: () => void }>();
  readonly failedKeys: string[] = [];
  readonly readFailures = new Map<string, Error>();
  readonly ops: string[] = [];
  readonly removeFailures = new Set<string>();
  override removeItem(key: string) { this.ops.push(`remove ${key}`); if (this.removeFailures.delete(key)) throw new Error("Storage remove denied"); super.removeItem(key); }
  failOn(key: string, mode: "throw" | "swallow", before?: () => void) { this.rules.set(key, { mode, times: 1, before }); }
  override getItem(key: string) { const failure = this.readFailures.get(key); if (failure) throw failure; return super.getItem(key); }
  override setItem(key: string, value: string) {
    const rule = this.rules.get(key);
    if (rule && rule.times > 0) {
      rule.times -= 1;
      this.failedKeys.push(key);
      rule.before?.();
      if (rule.mode === "throw") throw quota();
      return;
    }
    this.ops.push(`set ${key}`);
    super.setItem(key, value);
  }
}
/** A storage with a fixed capacity in characters (keys and values), like the browser's: a write that does not fit throws and changes nothing. */
class RoomStorage extends MemoryStorage {
  capacity = Number.POSITIVE_INFINITY;
  failedKey: string | null = null;
  used() { let n = 0; for (const [k, v] of this.map) n += k.length + v.length; return n; }
  override setItem(key: string, value: string) {
    const was = this.map.has(key) ? key.length + this.map.get(key)!.length : 0;
    if (this.used() - was + key.length + value.length > this.capacity) { this.failedKey = key; throw quota(); }
    super.setItem(key, value);
  }
}

const stage = (storage: JournalStorage, next: string, now = LATER) => stageJournalledWrite({ storage, projectId: PROJECT, operation: "save-project", targetKey: "main", next, now });
const inFlight = (storage: JournalStorage) => { const raw = storage.getItem(RECOVERY_JOURNAL_STORAGE_KEY); return raw === null ? 0 : parseRecoveryJournal(JSON.parse(raw)).entries.filter((e) => e.committedAt === null).length; };
/** A storage that already holds one confirmed save ("v1") and its committed journal entry: the state of a window that has been saving normally. */
function afterFirstSave<T extends MemoryStorage>(storage: T): T {
  assert.equal(stage(storage, "v1", NOW).status, "staged");
  commitStagedWrite(storage, NOW);
  return storage;
}
const snapshot = (storage: MemoryStorage) => ({ journal: storage.getItem(RECOVERY_JOURNAL_STORAGE_KEY), before: storage.getItem(RECOVERY_BEFORE_STORAGE_KEY), main: storage.getItem("main") });

describe("B-02 a save that could not be stored leaves the journal exactly as it was", () => {
  for (const [name, key] of [["the journal entry", RECOVERY_JOURNAL_STORAGE_KEY], ["the before-image", RECOVERY_BEFORE_STORAGE_KEY], ["the record itself", "main"]] as const) {
    it(`a refused write of ${name} rethrows, restores the previous journal text and leaves no before-image; the same save then works`, () => {
      const storage = afterFirstSave(new FaultStorage());
      const before = snapshot(storage);
      storage.failOn(key, "throw");
      assert.throws(() => stage(storage, "v2"), (error: unknown) => (error as Error).name === "QuotaExceededError");
      assert.deepEqual(snapshot(storage), before, "journal text, before-image and record are as before the attempt");
      assert.equal(inFlight(storage), 0);
      const retried = stage(storage, "v2", new Date("2026-09-22T00:00:05.000Z"));
      assert.equal(retried.status, "staged", "no 'already in flight' refusal");
      commitStagedWrite(storage, new Date("2026-09-22T00:00:06.000Z"));
      assert.equal(storage.getItem("main"), "v2");
      assert.equal(storage.getItem(RECOVERY_BEFORE_STORAGE_KEY), null);
    });
  }

  it("a refused first-ever save removes the journal it wrote instead of leaving an empty one behind", () => {
    const storage = new FaultStorage();
    storage.failOn("main", "throw");
    assert.throws(() => stage(storage, "v1"), (error: unknown) => (error as Error).name === "QuotaExceededError");
    assert.deepEqual(snapshot(storage), { journal: null, before: null, main: null });
    assert.equal(stage(storage, "v1").status, "staged");
  });

  it("a record write the browser silently drops is reported as not stored, with the journal put back and the old bytes untouched", () => {
    const storage = afterFirstSave(new FaultStorage());
    const before = snapshot(storage);
    storage.failOn("main", "swallow");
    const result = stage(storage, "v2");
    assert.equal(result.status, "not-stored");
    if (result.status === "not-stored") assert.match(result.reason, /could not be verified/);
    assert.deepEqual(snapshot(storage), before);
    assert.equal(stage(storage, "v2", new Date("2026-09-22T00:00:05.000Z")).status, "staged");
    assert.equal(storage.getItem("main"), "v2");
  });

  it("when another writer interfered with the record, the entry stays in flight for startup playback (nothing is guessed)", () => {
    const storage = afterFirstSave(new FaultStorage());
    storage.failOn("main", "swallow", () => storage.map.set("main", "foreign-bytes"));
    const result = stage(storage, "v2");
    assert.equal(result.status, "not-stored");
    assert.equal(storage.getItem("main"), "foreign-bytes", "the other writer's bytes are not touched");
    assert.equal(inFlight(storage), 1, "still in flight: playback decides");
  });

  it("when the record cannot be read back, the entry stays in flight (the write may have landed)", () => {
    const storage = afterFirstSave(new FaultStorage());
    storage.failOn("main", "swallow", () => { storage.map.set("main", "v2"); storage.readFailures.set("main", new Error("Storage read denied")); });
    assert.throws(() => stage(storage, "v2"), /Storage read denied/);
    storage.readFailures.clear();
    assert.equal(inFlight(storage), 1);
    assert.equal(storage.getItem("main"), "v2");
    const played = recoverStoredJournal(storage);
    assert.equal(played.status, "rolled-back");
    assert.equal(storage.getItem("main"), "v1", "startup rolls back exactly as it does for a crash");
  });

  it("when the record changed although a write threw, the entry stays in flight (the undo is only for a record that is verifiably as it was)", () => {
    const storage = afterFirstSave(new FaultStorage());
    storage.failOn("main", "throw", () => storage.map.set("main", "v2"));
    assert.throws(() => stage(storage, "v2"), (error: unknown) => (error as Error).name === "QuotaExceededError");
    assert.equal(inFlight(storage), 1);
    assert.equal(recoverStoredJournal(storage).status, "rolled-back");
    assert.equal(storage.getItem("main"), "v1");
  });

  it("the undo puts the journal back before it removes the before-image, so a crash between the two never leaves an in-flight entry without its before-image", () => {
    const storage = afterFirstSave(new FaultStorage());
    storage.failOn("main", "throw");
    storage.ops.length = 0;
    assert.throws(() => stage(storage, "v2"));
    const journalBack = storage.ops.indexOf(`set ${RECOVERY_JOURNAL_STORAGE_KEY}`, storage.ops.lastIndexOf(`set ${RECOVERY_BEFORE_STORAGE_KEY}`));
    const beforeGone = storage.ops.indexOf(`remove ${RECOVERY_BEFORE_STORAGE_KEY}`);
    assert.ok(journalBack >= 0 && beforeGone > journalBack, `operations: ${storage.ops.join(", ")}`);
  });

  it("a crash during the undo (the before-image cannot be removed) leaves a clean journal with an orphan before-image, which startup removes", () => {
    const storage = afterFirstSave(new FaultStorage());
    const before = snapshot(storage);
    storage.failOn("main", "throw");
    storage.removeFailures.add(RECOVERY_BEFORE_STORAGE_KEY);
    assert.throws(() => stage(storage, "v2"), (error: unknown) => (error as Error).name === "QuotaExceededError");
    assert.equal(storage.getItem(RECOVERY_JOURNAL_STORAGE_KEY), before.journal);
    assert.notEqual(storage.getItem(RECOVERY_BEFORE_STORAGE_KEY), null, "the orphan is there");
    const played = recoverStoredJournal(storage);
    assert.equal(played.status, "clean");
    assert.equal(storage.getItem(RECOVERY_BEFORE_STORAGE_KEY), null);
    assert.equal(storage.getItem("main"), "v1");
  });

  it("a journal that another window changed in the meantime is not overwritten by the undo", () => {
    const storage = afterFirstSave(new FaultStorage());
    storage.failOn(RECOVERY_BEFORE_STORAGE_KEY, "throw", () => storage.map.set(RECOVERY_JOURNAL_STORAGE_KEY, "text-written-by-another-window"));
    assert.throws(() => stage(storage, "v2"), (error: unknown) => (error as Error).name === "QuotaExceededError");
    assert.equal(storage.getItem(RECOVERY_JOURNAL_STORAGE_KEY), "text-written-by-another-window");
  });

  it("a commit that is refused for room (the entry grows by its commit time) puts the record back, leaves no entry in flight, and the save works again", () => {
    const storage = afterFirstSave(new FaultStorage());
    const before = snapshot(storage);
    assert.equal(stage(storage, "v2").status, "staged");
    assert.equal(storage.getItem("main"), "v2", "the record write landed");
    storage.failOn(RECOVERY_JOURNAL_STORAGE_KEY, "throw");
    assert.throws(() => commitStagedWrite(storage, LATER), (error: unknown) => (error as Error).name === "QuotaExceededError");
    assert.equal(inFlight(storage), 0);
    assert.equal(storage.getItem("main"), "v1", "the record is the one before the attempt, so the writer's compare-and-swap still matches");
    assert.equal(storage.getItem(RECOVERY_BEFORE_STORAGE_KEY), null);
    assert.equal(parseRecoveryJournal(JSON.parse(storage.getItem(RECOVERY_JOURNAL_STORAGE_KEY)!)).entries.length, JSON.parse(before.journal!).entries.length, "only committed entries remain");
    assert.equal(stage(storage, "v2", new Date("2026-09-22T00:00:05.000Z")).status, "staged");
    commitStagedWrite(storage, new Date("2026-09-22T00:00:06.000Z"));
    assert.equal(storage.getItem("main"), "v2");
  });

  it("a successful stage still leaves the entry in flight, and a crash after it still rolls back or completes exactly as before", () => {
    const storage = afterFirstSave(new MemoryStorage());
    assert.equal(stage(storage, "v2").status, "staged");
    assert.equal(inFlight(storage), 1);
    assert.equal(storage.getItem("main"), "v2");
    const played = recoverStoredJournal(storage);
    assert.equal(played.status, "rolled-back");
    assert.equal(storage.getItem("main"), "v1");
    assert.equal(inFlight(storage), 0);
    assert.equal(storage.getItem(RECOVERY_BEFORE_STORAGE_KEY), null);
    // and the crash that came before the record write reached storage
    assert.equal(stage(storage, "v3").status, "staged");
    storage.setItem("main", "v1");
    assert.equal(recoverStoredJournal(storage).status, "rolled-back");
    assert.equal(storage.getItem("main"), "v1");
  });

  it("the project save with room for the journal entry but not the rest is refused, leaves the journal as it was, and the same save works once there is room", () => {
    const failedAt = new Set<string>();
    const EDITED = "Edited while nearly full, with a name much longer than before so that the record grows by more than the journal entry does";
    for (let extra = 0; extra <= 4200; extra += 7) {
      const storage = new RoomStorage();
      const job = createDefaultJob("2026-09-22T00:00:00.000Z");
      const first = saveFencingJob(job, storage);
      assert.equal(first.ok, true);
      const edited = { ...job, name: EDITED, revision: job.revision + 1 };
      const before = snapshot(storage), project = storage.getItem(FENCING_JOB_STORAGE_KEY);
      storage.capacity = storage.used() + extra;
      const refused = saveFencingJob(edited, storage, { expectedRaw: first.raw });
      if (refused.ok) { assert.equal(storage.getItem(FENCING_JOB_STORAGE_KEY)?.includes(EDITED), true); continue; }
      failedAt.add(storage.failedKey ?? "none");
      assert.equal(storage.getItem(FENCING_JOB_STORAGE_KEY), project, `extra ${extra}: the stored project is the one before the attempt`);
      assert.equal(storage.getItem(RECOVERY_JOURNAL_STORAGE_KEY), before.journal, `extra ${extra}: the journal is as before the attempt`);
      assert.equal(storage.getItem(RECOVERY_BEFORE_STORAGE_KEY), before.before, `extra ${extra}: no orphan before-image`);
      storage.capacity = Number.POSITIVE_INFINITY;
      const retried = saveFencingJob(edited, storage, { expectedRaw: first.raw });
      assert.equal(retried.ok, true, `extra ${extra}: the same save works once there is room (${retried.error})`);
      assert.equal(loadFencingJob(storage).job?.name, EDITED);
      assert.equal(storage.getItem(RECOVERY_BEFORE_STORAGE_KEY), null);
    }
    assert.deepEqual([...failedAt].sort(), [FENCING_JOB_STORAGE_KEY, RECOVERY_BEFORE_STORAGE_KEY, RECOVERY_JOURNAL_STORAGE_KEY].sort(), "the sweep refused a write at each of the three steps");
  });

  it("a project record write the browser silently drops is refused, leaves the journal as it was, and the same save works afterwards", () => {
    const storage = new FaultStorage();
    const job = createDefaultJob("2026-09-22T00:00:00.000Z");
    const first = saveFencingJob(job, storage);
    assert.equal(first.ok, true);
    const before = snapshot(storage);
    const edited = { ...job, name: "Edited while dropped", revision: job.revision + 1 };
    storage.failOn(FENCING_JOB_STORAGE_KEY, "swallow");
    const dropped = saveFencingJob(edited, storage, { expectedRaw: first.raw });
    assert.equal(dropped.ok, false);
    assert.match(dropped.error ?? "", /could not be verified/);
    assert.deepEqual({ journal: storage.getItem(RECOVERY_JOURNAL_STORAGE_KEY), before: storage.getItem(RECOVERY_BEFORE_STORAGE_KEY) }, { journal: before.journal, before: before.before });
    assert.equal(saveFencingJob(edited, storage, { expectedRaw: first.raw }).ok, true);
    assert.equal(loadFencingJob(storage).job?.name, "Edited while dropped");
  });
});
