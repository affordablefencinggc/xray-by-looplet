import assert from "node:assert/strict";
import test from "node:test";
import { checkOfflinePackage } from "./offlinePackage.ts";

const h = (c: string) => c.repeat(64);
const need = (itemId: string, kind: "drawing" | "checklist" = "drawing", revision = "B") => ({ itemId, kind, revision });
const have = (itemId: string, c = "a", revision = "B", sizeBytes = 1000) => ({ itemId, revision, sha256: h(c), sizeBytes });
const exp = (itemId: string, c = "a") => ({ itemId, sha256: h(c) });
const clean = () => ({
  required: [need("A-101"), need("CL-1", "checklist", "A")],
  bundled: [have("A-101"), have("CL-1", "b", "A", 500)],
  expectedHashes: [exp("A-101"), exp("CL-1", "b")],
});

test("a complete package is complete and totals its bytes", () => {
  const result = checkOfflinePackage(clean());
  assert.equal(result.complete, true);
  assert.equal(result.totalBytes, 1500);
  assert.equal(result.status, "draft-unverified");
});

test("a required item missing from the package is reported", () => {
  const input = clean();
  input.bundled = [have("A-101")];
  assert.deepEqual(checkOfflinePackage(input).issues, [{ kind: "missing-from-package", itemId: "CL-1" }]);
});

test("a superseded revision in the bundle is reported", () => {
  const input = clean();
  input.bundled[0] = have("A-101", "a", "A");
  assert.deepEqual(checkOfflinePackage(input).issues, [{ kind: "wrong-revision", itemId: "A-101", requiredRevision: "B", bundledRevision: "A" }]);
});

test("a bundled copy that no longer matches its assembly hash is reported", () => {
  const input = clean();
  input.bundled[0] = have("A-101", "c");
  assert.deepEqual(checkOfflinePackage(input).issues, [{ kind: "hash-mismatch", itemId: "A-101" }]);
});

test("a bundled item with no recorded assembly hash is not trusted", () => {
  const input = clean();
  input.expectedHashes = [exp("CL-1", "b")];
  assert.deepEqual(checkOfflinePackage(input).issues, [{ kind: "no-expected-hash", itemId: "A-101" }]);
});

test("extra and duplicate items are reported, ids match exactly", () => {
  const input = clean();
  input.bundled.push(have("A-999"), have("a-101"));
  input.required.push(need("A-101"));
  const kinds = checkOfflinePackage(input).issues.map((issue) => issue.kind);
  assert.deepEqual(kinds, ["duplicate-required-item", "not-required", "not-required"]);
});

test("bad hashes, empty requirements, negative sizes and extra keys are rejected, input unchanged", () => {
  assert.throws(() => checkOfflinePackage({ ...clean(), bundled: [{ ...have("A-101"), sha256: "zz" }] }));
  assert.throws(() => checkOfflinePackage({ ...clean(), required: [] }));
  assert.throws(() => checkOfflinePackage({ ...clean(), bundled: [have("A-101", "a", "B", -1)] }));
  assert.throws(() => checkOfflinePackage({ ...clean(), extra: 1 }));
  const input = clean();
  const snapshot = JSON.stringify(input);
  checkOfflinePackage(input);
  assert.equal(JSON.stringify(input), snapshot);
});

test("two different expected hashes for one item are reported, not settled by whichever comes last", () => {
  // The bundled copy matches the first expected hash and not the second. If the last one silently won, this would read as a mismatch;
  // if the first won it would read as clean. Neither is safe to trust: it is reported as a conflict and the hash is not compared.
  const input = clean();
  input.expectedHashes = [exp("A-101", "a"), exp("A-101", "c"), exp("CL-1", "b")];
  const result = checkOfflinePackage(input);
  assert.deepEqual(result.issues, [{ kind: "conflicting-expected-hashes", itemId: "A-101" }]);
  assert.equal(result.complete, false);
  // The same expected hash listed twice is harmless and raises nothing.
  const same = clean();
  same.expectedHashes = [exp("A-101", "a"), exp("A-101", "a"), exp("CL-1", "b")];
  assert.deepEqual(checkOfflinePackage(same).issues, []);
});
