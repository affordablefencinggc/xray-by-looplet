import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyProject, revise, type ArchitectProject } from "./model.ts";
import {
  ARCHITECT_HISTORY_SCHEMA,
  architectHistoryKey,
  loadArchitectHistory,
  saveArchitectHistory,
} from "./history.ts";

const storage = () => {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
};

const withLine = (project: ArchitectProject, id: string, y = 0) => {
  const draft = structuredClone(project);
  draft.lines.push({
    id,
    revision: 1,
    levelId: project.levels[0].id,
    a: [0, y],
    b: [1000, y],
  });
  return revise(project, draft);
};

const payload = (project: ArchitectProject, undo: ArchitectProject[], redo: ArchitectProject[]) =>
  JSON.stringify({
    schema: ARCHITECT_HISTORY_SCHEMA,
    projectId: project.id,
    baseRevision: project.revision,
    undo,
    redo,
  });

test("round-trips both stacks against a matching base revision", () => {
  const subject = storage();
  const before = emptyProject("synthetic-history-project");
  const after = withLine(before, "synthetic-history-line");
  assert.equal(saveArchitectHistory(after, [before], [before], subject), true);
  assert.deepEqual(loadArchitectHistory(after, subject), { undo: [before], redo: [before] });
  assert.equal(subject.values.has(architectHistoryKey(after.id)), true);
});

test("rejects a stack whose base revision no longer matches the saved project", () => {
  const subject = storage();
  const before = emptyProject("synthetic-history-project");
  const after = withLine(before, "synthetic-history-line");
  const later = withLine(after, "synthetic-history-line-2");
  assert.equal(saveArchitectHistory(after, [before], [], subject), true);
  assert.deepEqual(loadArchitectHistory(later, subject), { undo: [], redo: [] });
  assert.equal(subject.values.has(architectHistoryKey(after.id)), true, "the stale entry is retained but ignored");
});

test("rejects a different project identity, corrupt JSON and malformed snapshots", () => {
  const subject = storage();
  const project = emptyProject("synthetic-history-project");
  const other = emptyProject("synthetic-history-other");
  assert.equal(saveArchitectHistory(project, [project], [], subject), true);
  assert.deepEqual(loadArchitectHistory(other, subject), { undo: [], redo: [] });

  subject.setItem(
    architectHistoryKey(other.id),
    JSON.stringify({
      schema: ARCHITECT_HISTORY_SCHEMA,
      projectId: project.id,
      baseRevision: other.revision,
      undo: [other],
      redo: [],
    }),
  );
  assert.deepEqual(loadArchitectHistory(other, subject), { undo: [], redo: [] });

  subject.setItem(architectHistoryKey(other.id), "{");
  assert.deepEqual(loadArchitectHistory(other, subject), { undo: [], redo: [] });

  subject.setItem(
    architectHistoryKey(other.id),
    JSON.stringify({
      schema: ARCHITECT_HISTORY_SCHEMA,
      projectId: other.id,
      baseRevision: other.revision,
      undo: [{ id: other.id }],
      redo: [],
    }),
  );
  assert.deepEqual(loadArchitectHistory(other, subject), { undo: [], redo: [] });
});

test("caps the number of restored steps and keeps the most recent snapshots", () => {
  const subject = storage();
  const current = emptyProject("synthetic-history-project");
  const snapshots = Array.from({ length: 70 }, (_, index) => ({
    ...structuredClone(current),
    name: "snapshot-" + index,
  }));
  assert.equal(saveArchitectHistory(current, snapshots, [], subject, { maxSteps: 60 }), true);
  const restored = loadArchitectHistory(current, subject, { maxSteps: 60 });
  assert.equal(restored.undo.length, 60);
  assert.equal(restored.undo[0].name, "snapshot-10");
  assert.equal(restored.undo[59].name, "snapshot-69");
});

test("drops a redo snapshot before a same-size undo snapshot at the size cap", () => {
  const subject = storage();
  const before = emptyProject("synthetic-history-project");
  const current = withLine(before, "synthetic-history-line");
  const one = payload(current, [before], []);
  const two = payload(current, [before], [before]);
  const maxChars = one.length + 10;
  assert.ok(two.length > maxChars, "the two-snapshot payload must exceed the test boundary");
  assert.equal(saveArchitectHistory(current, [before], [before], subject, { maxChars }), true);
  assert.deepEqual(loadArchitectHistory(current, subject), { undo: [before], redo: [] });
});

test("a history that cannot fit the size boundary is not written", () => {
  const subject = storage();
  const current = emptyProject("synthetic-history-project");
  assert.equal(saveArchitectHistory(current, [current], [], subject, { maxChars: 1 }), false);
  assert.equal(subject.values.has(architectHistoryKey(current.id)), false);
});

test("storage failures are contained: unreadable history is empty, unwritable history is not fatal", () => {
  const current = emptyProject("synthetic-history-project");
  const unreadable = {
    getItem: () => {
      throw Error("storage denied");
    },
    setItem: () => {},
  };
  assert.deepEqual(loadArchitectHistory(current, unreadable), { undo: [], redo: [] });

  const unwritable = {
    getItem: () => null,
    setItem: () => {
      throw Error("quota exceeded");
    },
  };
  assert.equal(saveArchitectHistory(current, [current], [], unwritable), false);
});

test("the history key is project-scoped and URI-encoded", () => {
  assert.equal(
    architectHistoryKey("job:a/b"),
    "xray:architect:history:v1:" + encodeURIComponent("job:a/b"),
  );
});
