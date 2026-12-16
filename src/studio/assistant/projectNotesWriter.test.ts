import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_PROJECT_NOTES } from "./contextProfile.ts";
import { appendProjectNote, createProjectNotesWriter } from "./projectNotesWriter.ts";

/** A saved-notes store whose reads and writes finish after a short, uneven delay, like IndexedDB under load. */
function slowStore(initial: string[] = []) {
  let saved = [...initial], tick = 0;
  const later = <T>(value: () => T) => new Promise<T>((resolve) => setTimeout(() => resolve(value()), (tick++ * 7) % 5));
  return {
    saved: () => [...saved],
    read: () => later(() => [...saved]),
    write: (next: string[]) => later(() => { saved = [...next]; return [...saved]; }),
  };
}

test("notes added quickly one after another are all kept, in the order they were added", async () => {
  const store = slowStore(["Existing note"]), write = createProjectNotesWriter(store);
  const notes = Array.from({ length: 19 }, (_, index) => `Synthetic memory note ${index + 1}`);
  await Promise.all(notes.map((note) => write(appendProjectNote(note))));
  assert.deepEqual(store.saved(), ["Existing note", ...notes]);
});

test("a failed save does not stop the notes queued after it, and later changes start from what was saved", async () => {
  const store = slowStore(), write = createProjectNotesWriter({
    read: store.read,
    write: (next) => (next.includes("Refused note") ? Promise.reject(Error("Storage refused the write")) : store.write(next)),
  });
  const results = await Promise.allSettled([write(appendProjectNote("First")), write(appendProjectNote("Refused note")), write(appendProjectNote("Third"))]);
  assert.deepEqual(results.map((result) => result.status), ["fulfilled", "rejected", "fulfilled"]);
  assert.deepEqual(store.saved(), ["First", "Third"]);
});

test("adding stops at the most notes a project keeps", async () => {
  const full = Array.from({ length: MAX_PROJECT_NOTES }, (_, index) => `Note ${index + 1}`);
  const store = slowStore(full), write = createProjectNotesWriter(store);
  await write(appendProjectNote("One too many"));
  assert.deepEqual(store.saved(), full);
});
