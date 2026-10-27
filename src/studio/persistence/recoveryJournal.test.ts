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
import { FENCING_JOB_STORAGE_KEY, LEGACY_FENCING_JOB_STORAGE_KEY } from "../persistence.ts";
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
