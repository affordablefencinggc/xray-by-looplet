import assert from "node:assert/strict";
import test from "node:test";
import { checkSyncConflicts } from "./syncConflicts.ts";

const H = (c: string) => c.repeat(64);
const srv = (recordId: string, version: number, hash: string) => ({ recordId, version, contentSha256: H(hash) });
const push = (device: string, recordId: string, baseVersion: number, hash: string) => ({ device, recordId, baseVersion, contentSha256: H(hash), editedAt: "2026-10-21T10:00:00+10:00" });
const input = (server: unknown[], pushes: unknown[]) => ({ server, pushes });
const outcome = (result: ReturnType<typeof checkSyncConflicts>, device: string, recordId = "R1") => result.outcomes.find((entry) => entry.device === device && entry.recordId === recordId)!.outcome;

test("a push from the current base is a clean fast-forward with nothing to resolve", () => {
  const result = checkSyncConflicts(input([srv("R1", 3, "a")], [push("tablet", "R1", 3, "b")]));
  assert.equal(outcome(result, "tablet"), "fast-forward");
  assert.equal(result.needsResolution, 0);
  assert.deepEqual(result.issues, []);
  assert.equal(result.status, "draft-unverified");
});

test("a push from an older base with different content is a conflict and is not applied", () => {
  const result = checkSyncConflicts(input([srv("R1", 5, "a")], [push("tablet", "R1", 3, "b")]));
  assert.equal(outcome(result, "tablet"), "conflict");
  assert.equal(result.needsResolution, 1);
  assert.deepEqual(result.issues, [{ kind: "conflict-stale-base-different-content", device: "tablet", recordId: "R1", baseVersion: 3, serverVersion: 5 }]);
});

test("a push from an older base that already equals the server's content loses nothing", () => {
  const result = checkSyncConflicts(input([srv("R1", 5, "a")], [push("tablet", "R1", 3, "a")]));
  assert.equal(outcome(result, "tablet"), "stale-nothing-lost");
  assert.equal(result.needsResolution, 0);
});

test("two devices pushing the same record from the current base with different content disagree and neither applies", () => {
  const result = checkSyncConflicts(input([srv("R1", 3, "a")], [push("tablet", "R1", 3, "b"), push("phone", "R1", 3, "c")]));
  assert.equal(outcome(result, "tablet"), "disagrees-with-another-device");
  assert.equal(outcome(result, "phone"), "disagrees-with-another-device");
  assert.equal(result.needsResolution, 2);
  assert.deepEqual(result.issues, [{ kind: "devices-disagree", recordId: "R1", devices: ["tablet", "phone"] }]);
});

test("two devices pushing identical content from the current base both fast-forward", () => {
  const result = checkSyncConflicts(input([srv("R1", 3, "a")], [push("tablet", "R1", 3, "b"), push("phone", "R1", 3, "b")]));
  assert.equal(outcome(result, "tablet"), "fast-forward");
  assert.equal(outcome(result, "phone"), "fast-forward");
  assert.deepEqual(result.issues, []);
});

test("a base version ahead of the server and a push for an unknown record are rejected, not guessed", () => {
  const ahead = checkSyncConflicts(input([srv("R1", 3, "a")], [push("tablet", "R1", 4, "b")]));
  assert.equal(outcome(ahead, "tablet"), "rejected-base-ahead-of-server");
  assert.deepEqual(ahead.issues, [{ kind: "base-version-ahead-of-server", device: "tablet", recordId: "R1", baseVersion: 4, serverVersion: 3 }]);
  const unknown = checkSyncConflicts(input([srv("R1", 3, "a")], [push("tablet", "R9", 0, "b")]));
  assert.equal(outcome(unknown, "tablet", "R9"), "rejected-unknown-record");
});

test("records are judged independently and a conflict on one does not touch another", () => {
  const result = checkSyncConflicts(input([srv("R1", 5, "a"), srv("R2", 2, "a")], [push("tablet", "R1", 3, "b"), push("tablet", "R2", 2, "c")]));
  assert.equal(outcome(result, "tablet", "R1"), "conflict");
  assert.equal(outcome(result, "tablet", "R2"), "fast-forward");
  assert.equal(result.needsResolution, 1);
});

test("a device pushing a record twice and duplicate server records are reported; the first push counts", () => {
  const twice = checkSyncConflicts(input([srv("R1", 3, "a")], [push("tablet", "R1", 3, "b"), push("tablet", "R1", 3, "c")]));
  assert.deepEqual(twice.issues, [{ kind: "device-pushed-record-twice", device: "tablet", recordId: "R1" }]);
  assert.equal(twice.outcomes.length, 1);
  assert.equal(outcome(twice, "tablet"), "fast-forward");
  const dup = checkSyncConflicts(input([srv("R1", 3, "a"), srv("R1", 9, "b")], []));
  assert.deepEqual(dup.issues, [{ kind: "duplicate-server-record", recordId: "R1" }]);
});

test("device names match as exact text, bad hashes, negative versions and extra keys are rejected, input unchanged", () => {
  const result = checkSyncConflicts(input([srv("R1", 3, "a")], [push("Tablet", "R1", 3, "b"), push("tablet", "R1", 3, "c")]));
  assert.equal(result.needsResolution, 2);
  assert.throws(() => checkSyncConflicts(input([{ recordId: "R1", version: 1, contentSha256: "zz" }], [])));
  assert.throws(() => checkSyncConflicts(input([srv("R1", -1, "a")], [])));
  assert.throws(() => checkSyncConflicts({ ...input([], []), extra: 1 }));
  const given = input([srv("R1", 3, "a")], [push("tablet", "R1", 3, "b")]);
  const snapshot = JSON.stringify(given);
  checkSyncConflicts(given);
  assert.equal(JSON.stringify(given), snapshot);
});
