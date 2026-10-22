import assert from "node:assert/strict";
import test from "node:test";
import { checkAsBuiltMarkup } from "./asBuiltMarkup.ts";

const sources = () => [{ drawingId: "A-101", revision: "B", objectIds: ["W1", "W2", "D1"] }];
const base = { source: { drawingId: "A-101", revision: "B" }, capturedBy: "Synthetic Foreman", capturedAt: "2026-10-21T10:00:00+10:00" };
const move = (redlineId: string, targetObjectId = "W1", over: Record<string, unknown> = {}) => ({ redlineId, ...base, change: "move", targetObjectId, from: { x: 0, y: 0 }, to: { x: 0.2, y: 0 }, ...over });
const add = (redlineId: string, over: Record<string, unknown> = {}) => ({ redlineId, ...base, change: "add", to: { x: 3, y: 4 }, ...over });
const remove = (redlineId: string, targetObjectId = "D1") => ({ redlineId, ...base, change: "remove", targetObjectId });
const input = (redlines: unknown[], src: unknown = sources()) => ({ sources: src, redlines });

test("linked redlines are counted and nothing is flagged", () => {
  const result = checkAsBuiltMarkup(input([move("R1"), add("R2"), remove("R3")]));
  assert.equal(result.linkedRedlineCount, 3);
  assert.deepEqual(result.issues, []);
  assert.equal(result.status, "draft-unverified");
});

test("a redline on a superseded revision is reported and not linked", () => {
  const result = checkAsBuiltMarkup(input([move("R1", "W1", { source: { drawingId: "A-101", revision: "A" } })]));
  assert.deepEqual(result.issues, [{ kind: "superseded-revision", redlineId: "R1", drawingId: "A-101", markedRevision: "A", currentRevision: "B" }]);
  assert.equal(result.linkedRedlineCount, 0);
});

test("an unknown drawing and a target missing from the drawing are reported", () => {
  const result = checkAsBuiltMarkup(input([move("R1", "W1", { source: { drawingId: "Z-9", revision: "B" } }), move("R2", "W99")]));
  assert.deepEqual(result.issues, [
    { kind: "unknown-drawing", redlineId: "R1", drawingId: "Z-9" },
    { kind: "target-not-in-drawing", redlineId: "R2", targetObjectId: "W99" },
  ]);
});

test("two redlines on the same object conflict and are not merged, even different change kinds", () => {
  const result = checkAsBuiltMarkup(input([move("R1", "W1"), remove("R2", "W1"), move("R3", "W2")]));
  assert.deepEqual(result.issues, [{ kind: "conflicting-redlines", targetObjectId: "W1", redlineIds: ["R1", "R2"] }]);
  assert.equal(result.linkedRedlineCount, 3);
});

test("the same object id in a different drawing is not a conflict", () => {
  const two = [{ drawingId: "A-101", revision: "B", objectIds: ["W1"] }, { drawingId: "A-102", revision: "B", objectIds: ["W1"] }];
  const result = checkAsBuiltMarkup(input([move("R1", "W1"), move("R2", "W1", { source: { drawingId: "A-102", revision: "B" } })], two));
  assert.deepEqual(result.issues, []);
});

test("a redline shape must match its change kind", () => {
  assert.throws(() => checkAsBuiltMarkup(input([move("R1", "W1", { targetObjectId: undefined })])));
  assert.throws(() => checkAsBuiltMarkup(input([move("R1", "W1", { from: undefined })])));
  assert.throws(() => checkAsBuiltMarkup(input([add("R1", { to: undefined })])));
  assert.throws(() => checkAsBuiltMarkup(input([add("R1", { targetObjectId: "W1" })])));
  assert.throws(() => checkAsBuiltMarkup(input([{ ...remove("R1"), to: { x: 1, y: 1 } }])));
  assert.throws(() => checkAsBuiltMarkup(input([move("R1", "W1", { source: { drawingId: "A-101", revision: " " } })])));
});

test("a duplicate redline id is reported once; revisions and ids match as exact text", () => {
  const dup = checkAsBuiltMarkup(input([move("R1"), move("R1", "W2")]));
  assert.deepEqual(dup.issues, [{ kind: "duplicate-redline-id", redlineId: "R1" }]);
  assert.equal(dup.redlineCount, 1);
  const exact = checkAsBuiltMarkup(input([move("R1", "w1")]));
  assert.equal(exact.issues[0].kind, "target-not-in-drawing");
});

test("non-finite positions, empty sources and extra keys are rejected, input unchanged", () => {
  assert.throws(() => checkAsBuiltMarkup(input([add("R1", { to: { x: Number.NaN, y: 1 } })])));
  assert.throws(() => checkAsBuiltMarkup(input([], [])));
  assert.throws(() => checkAsBuiltMarkup({ ...input([move("R1")]), extra: 1 }));
  const given = input([move("R1"), add("R2")]);
  const snapshot = JSON.stringify(given);
  checkAsBuiltMarkup(given);
  assert.equal(JSON.stringify(given), snapshot);
});
