import assert from "node:assert/strict";
import { test } from "node:test";
import { createModelRevision, diffModelRevisions, parseModelRevisionArchive, modelRevisionArchive } from "./modelComparison.ts";

const identity = { projectId: "project-1", documentId: "drawing-1", sourceSha256: "a".repeat(64), sceneId: "designed", sceneSha256: "b".repeat(64) };
const object = (id: string, label = id, vertices = [0, 0, 0, 1, 0, 0, 0, 1, 0]) => ({ id, label, role: "wall", properties: ["brick", "ground"], vertices, indices: [0, 1, 2] });

test("revision comparison classifies added, removed and changed objects by stable identity", () => {
  const baseline = createModelRevision({ identity, label: "Baseline", objects: [object("wall-a"), object("door-old")] }, { id: "rev-a", now: "2026-10-28T00:00:00.000Z" });
  const current = createModelRevision({ identity: { ...identity, sceneSha256: "c".repeat(64) }, label: "Option B", objects: [object("wall-a", "Wall A", [0, 0, 0, 2, 0, 0, 0, 1, 0]), object("window-new")] }, { id: "rev-b", now: "2026-10-28T00:01:00.000Z" });
  const diff = diffModelRevisions(baseline, current);
  assert.deepEqual(diff.added.map(item => item.id), ["window-new"]);
  assert.deepEqual(diff.removed.map(item => item.id), ["door-old"]);
  assert.deepEqual(diff.changed.map(item => item.id), ["wall-a"]);
  assert.equal(diff.unchangedCount, 0);
});

test("revision comparison does not treat input order as object identity", () => {
  const baseline = createModelRevision({ identity, label: "A", objects: [object("wall"), object("door")] }, { id: "rev-a", now: "2026-10-28T00:00:00.000Z" });
  const current = createModelRevision({ identity: { ...identity, sceneSha256: "c".repeat(64) }, label: "B", objects: [object("door"), object("wall")] }, { id: "rev-b", now: "2026-10-28T00:01:00.000Z" });
  const diff = diffModelRevisions(baseline, current);
  assert.deepEqual(diff.added, []);
  assert.deepEqual(diff.removed, []);
  assert.deepEqual(diff.changed, []);
  assert.equal(diff.unchangedCount, 2);
});

test("revision creation refuses aggregate geometry above the local hashing bound", () => {
  const sparseLargeArray = { length: 1_000_001, 0: 0 } as ArrayLike<number>;
  assert.throws(() => createModelRevision({ identity, label: "Oversized", objects: [
    { id: "part-a", label: "Part A", vertices: sparseLargeArray },
    { id: "part-b", label: "Part B", vertices: sparseLargeArray },
  ] }, { id: "rev-large", now: "2026-10-28T00:00:00.000Z" }), /at most 2,000,000 geometry values/i);
});

test("revision archives validate their project and scene boundary", () => {
  const revision = createModelRevision({ identity, label: "Baseline", objects: [object("wall")] }, { id: "rev-a", now: "2026-10-28T00:00:00.000Z" });
  const archived = modelRevisionArchive("project-1", "designed", [revision]);
  assert.equal(parseModelRevisionArchive(archived, "project-1", "designed")[0]?.id, "rev-a");
  assert.throws(() => parseModelRevisionArchive(archived, "project-2", "designed"), /different project/i);
  assert.throws(() => parseModelRevisionArchive(archived, "project-1", "catalog"), /different scene/i);
});

test("revision comparison refuses a different project, document or scene", () => {
  const baseline = createModelRevision({ identity, label: "Baseline", objects: [object("wall")] }, { id: "rev-a", now: "2026-10-28T00:00:00.000Z" });
  for (const change of [{ projectId: "other-project" }, { documentId: "other-drawing" }, { sceneId: "other-model" }]) {
    const current = createModelRevision({ identity: { ...identity, ...change }, label: "Other", objects: [object("wall")] }, { id: `rev-${Object.keys(change)[0]}`, now: "2026-10-28T00:01:00.000Z" });
    assert.throws(() => diffModelRevisions(baseline, current), /same project, drawing and model/i);
  }
});
