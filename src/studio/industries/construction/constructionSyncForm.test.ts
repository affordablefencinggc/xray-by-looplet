import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateConstructionForm,
  constructionFormSchema,
  createEmptyConstructionForm,
  createEmptyConstructionSyncPush,
  createEmptyConstructionSyncServer,
  type ConstructionForm,
} from "./constructionForm.ts";
import { constructionIssueSentence } from "./constructionIssueText.ts";

const h = (c: string) => c.repeat(64);
const server = (over = {}) => ({ ...createEmptyConstructionSyncServer(), recordId: "R1", version: "3", sha256: h("a"), ...over });
const push = (over = {}) => ({ ...createEmptyConstructionSyncPush(), device: "Tablet-1", recordId: "R1", baseVersion: "3", sha256: h("c"), editedAt: "2026-10-20T09:00:00+10:00", ...over });
const form = (over: Partial<ConstructionForm> = {}): ConstructionForm => ({ ...createEmptyConstructionForm(), syncServer: [server(), server({ recordId: "R2", version: "1", sha256: h("b") })], syncPushes: [push()], ...over });
const outcome = (result: ReturnType<typeof calculateConstructionForm>, device: string, record: string) => result.syncConflicts!.outcomes.find((entry) => entry.device === device && entry.recordId === record)!.outcome;

test("a push from the current version applies cleanly and needs no one", () => {
  const result = calculateConstructionForm(form());
  assert.equal(outcome(result, "Tablet-1", "R1"), "fast-forward");
  assert.equal(result.syncConflicts!.needsResolution, 0);
  assert.deepEqual(result.syncConflicts!.issues, []);
  assert.equal(result.rfiRegister, null);
});

test("two devices changing a record from the current version differently disagree and neither is applied", () => {
  const result = calculateConstructionForm(form({ syncPushes: [push(), push({ device: "Tablet-2", sha256: h("d") })] }));
  assert.equal(outcome(result, "Tablet-1", "R1"), "disagrees-with-another-device");
  assert.equal(outcome(result, "Tablet-2", "R1"), "disagrees-with-another-device");
  assert.equal(result.syncConflicts!.needsResolution, 2);
  assert.deepEqual(result.syncConflicts!.issues, [{ kind: "devices-disagree", recordId: "R1", devices: ["Tablet-1", "Tablet-2"] }]);
});

test("an edit from an old version is a conflict when it differs and stale with nothing lost when it matches the server", () => {
  const result = calculateConstructionForm(form({ syncPushes: [push({ baseVersion: "2" }), push({ device: "Tablet-2", recordId: "R2", baseVersion: "0", sha256: h("e") }), push({ device: "Tablet-3", recordId: "R2", baseVersion: "0", sha256: h("b") })] }));
  assert.equal(outcome(result, "Tablet-1", "R1"), "conflict");
  assert.equal(outcome(result, "Tablet-2", "R2"), "conflict");
  assert.equal(outcome(result, "Tablet-3", "R2"), "stale-nothing-lost");
  assert.equal(result.syncConflicts!.needsResolution, 2);
});

test("a push for an unknown record, from a version the server does not have, or sent twice is rejected or flagged", () => {
  const result = calculateConstructionForm(form({ syncPushes: [push({ recordId: "R9" }), push({ device: "Tablet-2", baseVersion: "9" }), push({ device: "Tablet-3" }), push({ device: "Tablet-3" })] }));
  assert.equal(outcome(result, "Tablet-1", "R9"), "rejected-unknown-record");
  assert.equal(outcome(result, "Tablet-2", "R1"), "rejected-base-ahead-of-server");
  const kinds: string[] = result.syncConflicts!.issues.map((issue) => issue.kind);
  for (const kind of ["push-for-unknown-record", "base-version-ahead-of-server", "device-pushed-record-twice"]) assert.ok(kinds.includes(kind), kind);
});

test("bad values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<ConstructionForm>, RegExp]> = [
    [{ syncPushes: [] }, /Synchronisation: enter at least one push from a device/],
    [{ syncServer: [server({ recordId: " " })] }, /Server record 1 id: enter the identifier/],
    [{ syncServer: [server({ version: "" })] }, /Server record 1 version: enter the revision number/],
    [{ syncServer: [server({ version: "1.5" })] }, /Server record 1 version: enter a whole number, 0 or more/],
    [{ syncServer: [server({ sha256: "xyz" })] }, /Server record 1 fingerprint: enter the 64-character lowercase hex SHA-256/],
    [{ syncPushes: [push({ device: "" })] }, /Push 1 device: enter the identifier/],
    [{ syncPushes: [push({ baseVersion: "-1" })] }, /Push 1 base version: enter a whole number, 0 or more/],
    [{ syncPushes: [push({ sha256: "" })] }, /Push 1 fingerprint: enter the 64-character lowercase hex SHA-256/],
    [{ syncPushes: [push({ editedAt: "yesterday" })] }, /Push 1 edit time: enter a real date and time with its time zone/],
    [{ syncPushes: [push({ editedAt: "" })] }, /Push 1 edit time: enter the date and time with its time zone/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateConstructionForm(form(over)), message);
});

test("blank rows are skipped and an older saved draft without sync fields still opens", () => {
  const blank = { ...createEmptyConstructionForm(), syncServer: [createEmptyConstructionSyncServer()], syncPushes: [createEmptyConstructionSyncPush()] };
  assert.equal(calculateConstructionForm(blank).syncConflicts, null);
  const { syncServer, syncPushes, ...older } = createEmptyConstructionForm();
  void syncServer; void syncPushes;
  const parsed = constructionFormSchema.parse(older);
  assert.deepEqual([parsed.syncServer, parsed.syncPushes], [[], []]);
});

test("each synchronisation issue reads as one plain sentence", () => {
  assert.equal(constructionIssueSentence({ kind: "duplicate-server-record", recordId: "R1" }), "Server record R1 is listed more than once. Only the first entry is used.");
  assert.equal(constructionIssueSentence({ kind: "push-for-unknown-record", device: "Tablet-1", recordId: "R9" }), "Tablet-1 pushed record R9, which is not on the server. It is rejected.");
  assert.equal(constructionIssueSentence({ kind: "device-pushed-record-twice", device: "Tablet-3", recordId: "R1" }), "Tablet-3 pushed record R1 more than once. Only the first push is checked.");
  assert.equal(constructionIssueSentence({ kind: "base-version-ahead-of-server", device: "Tablet-2", recordId: "R1", baseVersion: 9, serverVersion: 3 }), "Tablet-2 edited record R1 from version 9, but the server is only at version 3. It is rejected.");
  assert.equal(constructionIssueSentence({ kind: "stale-base-same-content", device: "Tablet-3", recordId: "R2" }), "Tablet-3 pushed record R2 from an old version, but its content already matches the server. Nothing is lost.");
  assert.equal(constructionIssueSentence({ kind: "conflict-stale-base-different-content", device: "Tablet-2", recordId: "R2", baseVersion: 0, serverVersion: 1 }), "Tablet-2 edited record R2 from version 0, but the server has moved on to version 1 with different content. Both versions are kept for a person to resolve.");
  assert.equal(constructionIssueSentence({ kind: "devices-disagree", recordId: "R1", devices: ["Tablet-1", "Tablet-2"] }), "Tablet-1 and Tablet-2 each changed record R1 from the current version, with different content. Neither is applied; a person must choose.");
});
