import assert from "node:assert/strict";
import { test } from "node:test";
import {
  invalidateModelViews, loadRecordedModelView, modelViewRecordKey, pruneStoredModelViews, publishModelView, recordModelView, recordedModelView, recordedViewIsSaved, writeStoredModelView,
} from "./modelViewSnapshot.ts";
import { CAMERA_NEWER_COPY } from "./singleRecordGuard.ts";

// B-12: a stale window must not silently replace a recorded model view that another window recorded after this window read or wrote it. "Another window" is a
// writer with no guard (an older build, or a window that lost the lease and kept running) that writes straight into the shared storage, as the browser proof does.

const project = "project-b12-camera", doc = "plan-a", source = "a".repeat(64);
const input = (selection: string | null = "wall-3") => ({
  projectId: project, documentId: doc, sourceSha256: source, sceneId: "caroline", sceneSha256: "c".repeat(64), selection,
  view: { wireframe: false, roof: true, cutaway: false, explode: false, plan: false, level: "all" },
  camera: { projection: "perspective" as const, position: [2, 2, 2] as [number, number, number], target: [0, 0, 0] as [number, number, number], up: [0, 1, 0] as [number, number, number], zoom: 1, near: 0.1, far: 100,
    projectionMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] },
});
function memory(failWrites = () => false) {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; }, key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { if (failWrites()) throw new DOMException("The quota has been exceeded.", "QuotaExceededError"); data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  };
}
/** Run `body` with a fresh device storage, as a fresh window would have one. */
function withDevice<T>(storage: ReturnType<typeof memory>, body: () => T): T {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  try { invalidateModelViews(null, null, null); return body(); }
  finally { invalidateModelViews(null, null, null); if (previous) Object.defineProperty(globalThis, "localStorage", previous); else Reflect.deleteProperty(globalThis, "localStorage"); }
}
const key = modelViewRecordKey(project, doc, source);
const record = (note: string, selection: string | null = "wall-3") => { publishModelView(input(selection)); return recordModelView(project, doc, source, note); };
/** What the other window stores: this window's record with another note, written by the plain writer. */
function otherWindowRecords(storage: ReturnType<typeof memory>, note: string) {
  const stored = JSON.parse(storage.getItem(key)!);
  assert.equal(writeStoredModelView(storage, { ...stored, annotation: note, capturedAt: "2099-01-01T00:00:00.000Z" }), true);
}

test("camera: a stale window's recording is refused, the newer bytes stay exactly as they were, and the newer record is shown", () => {
  const storage = memory();
  withDevice(storage, () => {
    record("Note from this window, first");
    otherWindowRecords(storage, "Note from the other window");
    const newerBytes = storage.getItem(key);
    publishModelView(input());
    assert.throws(() => recordModelView(project, doc, source, "Note from this window, second"), (error: Error) => error.message === CAMERA_NEWER_COPY);
    assert.equal(storage.getItem(key), newerBytes, "byte for byte");
    assert.equal(recordedModelView()?.annotation, "Note from the other window", "the page now shows the newer record");
    assert.equal(recordedViewIsSaved(), true);
    // the window has read the newer record: recording again is built on it and goes through
    publishModelView(input());
    assert.equal(recordModelView(project, doc, source, "Note from this window, second").annotation, "Note from this window, second");
    assert.equal(JSON.parse(storage.getItem(key)!).annotation, "Note from this window, second");
  });
});

test("camera: a window that only READ the stored record (it never wrote one) is refused too when another window recorded after that", () => {
  // The record was made by another window's storage object, so this window has no memory of writing it: what it remembers is only what loadRecordedModelView read.
  const seed = memory(); let seeded: string | null = null;
  withDevice(seed, () => { record("Recorded before this window opened"); seeded = seed.getItem(key); });
  const storage = memory(); storage.setItem(key, seeded!);
  withDevice(storage, () => {
    assert.equal(recordedModelView(), null);                          // this window starts with nothing in its session
    assert.equal(loadRecordedModelView(project, doc, source)?.annotation, "Recorded before this window opened");
    otherWindowRecords(storage, "Recorded by the other window after that");
    const newerBytes = storage.getItem(key);
    publishModelView(input());
    assert.throws(() => recordModelView(project, doc, source, "Mine"), (error: Error) => error.message === CAMERA_NEWER_COPY);
    assert.equal(storage.getItem(key), newerBytes);
    assert.equal(recordedModelView()?.annotation, "Recorded by the other window after that");
  });
});

test("camera: one window recording again is saved each time and is never told about another window", () => {
  const storage = memory();
  withDevice(storage, () => {
    assert.equal(record("One").annotation, "One");
    assert.equal(record("Two").annotation, "Two");
    assert.equal(record("Three", null).annotation, "Three");
    assert.equal(JSON.parse(storage.getItem(key)!).annotation, "Three");
  });
});

test("camera: a storage that refuses the write keeps the session snapshot as 'not saved' and is not reported as a newer copy", () => {
  let full = false;
  const storage = memory(() => full);
  withDevice(storage, () => {
    record("Saved");
    const savedBytes = storage.getItem(key);
    full = true;
    publishModelView(input());
    assert.equal(recordModelView(project, doc, source, "Refused by the browser").annotation, "Refused by the browser");
    assert.equal(recordedViewIsSaved(), false);
    assert.equal(storage.getItem(key), savedBytes, "the previous saved copy is unchanged");
    full = false;
    publishModelView(input());
    assert.equal(recordModelView(project, doc, source, "Saved at last").annotation, "Saved at last");
    assert.equal(recordedViewIsSaved(), true);
  });
});

test("camera: a record that was pruned from storage can be recorded again without being mistaken for another window's", () => {
  const storage = memory();
  withDevice(storage, () => {
    record("Before the prune");
    assert.deepEqual(pruneStoredModelViews(project, [{ id: "plan-z", sha256: "d".repeat(64) }]), { removed: 1 });
    assert.equal(storage.getItem(key), null);
    assert.equal(record("After the prune").annotation, "After the prune");
    assert.equal(JSON.parse(storage.getItem(key)!).annotation, "After the prune");
  });
});
