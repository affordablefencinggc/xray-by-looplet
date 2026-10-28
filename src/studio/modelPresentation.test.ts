import assert from "node:assert/strict";
import { test } from "node:test";
import { publishModelView } from "./modelViewSnapshot.ts";
import { addPresentationComment, createModelPresentation, parseModelPresentation, readModelPresentation, recordPresentationDecision, modelPresentationArchive, writeModelPresentation } from "./modelPresentation.ts";

const identity = { projectId: "project-1", documentId: "drawing-1", sourceSha256: "a".repeat(64), sceneId: "designed", sceneSha256: "b".repeat(64) };
function view(sceneSha256 = identity.sceneSha256) {
  return publishModelView({ ...identity, sceneSha256, view: { wireframe: false, roof: true, cutaway: false, explode: false, plan: false, level: "all" }, selection: "wall-1", camera: {
    projection: "perspective", position: [2, 2, 2], target: [0, 0, 0], up: [0, 1, 0], zoom: 1, near: 0.1, far: 100, projectionMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  } });
}

test("a presentation view is bound to one exact project, drawing and scene revision", () => {
  const record = createModelPresentation(identity, view(), { id: "presentation-1", now: "2026-10-28T00:00:00.000Z" });
  assert.equal(record.sceneSha256, identity.sceneSha256);
  assert.throws(() => createModelPresentation(identity, view("c".repeat(64)), { id: "bad", now: "2026-10-28T00:00:00.000Z" }), /does not match the presented revision/i);
});

test("viewer comments and a typed decision are saved to the same revision record", () => {
  const initial = createModelPresentation(identity, view(), { id: "presentation-1", now: "2026-10-28T00:00:00.000Z" });
  const commented = addPresentationComment(initial, { author: "Review name", text: "Check the stair opening." }, { id: "comment-1", now: "2026-10-28T00:01:00.000Z" });
  const decided = recordPresentationDecision(commented, { decision: "changes-requested", name: "Review name", date: "2026-10-29" }, "2026-10-28T00:02:00.000Z");
  const parsed = parseModelPresentation(modelPresentationArchive(decided));
  assert.deepEqual(parsed.comments.map(comment => comment.text), ["Check the stair opening."]);
  assert.deepEqual(parsed.decisions, [{ decision: "changes-requested", name: "Review name", date: "2026-10-29", recordedAt: "2026-10-28T00:02:00.000Z" }]);
  assert.equal(parsed.sceneSha256, identity.sceneSha256);
});

test("presentation records roundtrip through the exact-revision local storage key", () => {
  const data = new Map<string, string>();
  const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
  const record = createModelPresentation(identity, view(), { id: "presentation-1", now: "2026-10-28T00:00:00.000Z" });
  assert.equal(writeModelPresentation(storage, record), true);
  assert.deepEqual(readModelPresentation(storage, identity), record);
});

test("presentation comments and decisions require typed names, real dates and bounded text", () => {
  const initial = createModelPresentation(identity, view(), { id: "presentation-1", now: "2026-10-28T00:00:00.000Z" });
  assert.throws(() => addPresentationComment(initial, { author: " ", text: "Note" }, { id: "c1", now: "2026-10-28T00:01:00.000Z" }), /author/i);
  assert.throws(() => addPresentationComment(initial, { author: "Name", text: "x".repeat(2001) }, { id: "c1", now: "2026-10-28T00:01:00.000Z" }), /2000/i);
  assert.throws(() => recordPresentationDecision(initial, { decision: "approved", name: " ", date: "2026-10-29" }, "2026-10-28T00:02:00.000Z"), /name/i);
  assert.throws(() => recordPresentationDecision(initial, { decision: "approved", name: "Name", date: "2026-02-30" }, "2026-10-28T00:02:00.000Z"), /real calendar date/i);
});
