import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createDefaultJob } from "../domain.ts";
import { FENCING_JOB_STORAGE_KEY, LEGACY_FENCING_JOB_STORAGE_KEY } from "../persistence.ts";
import { RECOVERY_JOURNAL_SCHEMA, digestText, type InterruptedSave } from "./recoveryJournal.ts";
import { describeInterruptedSave, readInterruptedSaveNote, rememberInterruptedSave, forgetInterruptedSave, INTERRUPTED_SAVE_NOTE_KEY } from "./interruptedSave.ts";

/** Synthetic Z-10 fixtures: an invented project, no customer data. */
const T = "2026-10-27T01:02:03.000Z";
function interrupted(targetKey: string, restoredText: string | null, operation = "save-project"): InterruptedSave {
  return { entry: { format: RECOVERY_JOURNAL_SCHEMA, sequence: 4, operation, targetKey, beforeSha256: restoredText === null ? null : digestText(restoredText), afterSha256: digestText("unconfirmed"), startedAt: T, committedAt: null }, restoredText };
}
class MemoryStorage {
  readonly map = new Map<string, string>();
  getItem(key: string) { return this.map.has(key) ? this.map.get(key)! : null; }
  setItem(key: string, value: string) { this.map.set(key, value); }
  removeItem(key: string) { this.map.delete(key); }
}

describe("Z-10 interrupted save notice", () => {
  it("says which confirmed save was put back when the project record had an earlier revision", () => {
    const job = { ...createDefaultJob(T), name: "Garden wall", revision: 7 };
    const note = describeInterruptedSave(interrupted(FENCING_JOB_STORAGE_KEY, JSON.stringify(job)), () => false);
    assert.equal(note.restored.kind, "project");
    if (note.restored.kind !== "project") return;
    assert.equal(note.restored.name, "Garden wall");
    assert.equal(note.restored.revision, 7);
    assert.equal(note.startedAt, T);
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
    const note = describeInterruptedSave(interrupted(FENCING_JOB_STORAGE_KEY, JSON.stringify({ ...createDefaultJob(T), revision: 2 })), () => false);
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
