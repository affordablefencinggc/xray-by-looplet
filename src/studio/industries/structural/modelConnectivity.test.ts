import assert from "node:assert/strict";
import test from "node:test";
import { checkStructuralModelDraft } from "./modelConnectivity.ts";

const node = (nodeId: string, x: number, y: number, z: number) => ({ nodeId, x, y, z });
const member = (memberId: string, startNodeId: string, endNodeId: string) => ({ memberId, startNodeId, endNodeId });
// A portal frame: two columns and a beam.
const frame = () => ({
  nodes: [node("N1", 0, 0, 0), node("N2", 0, 0, 3), node("N3", 6, 0, 3), node("N4", 6, 0, 0)],
  members: [member("C1", "N1", "N2"), member("B1", "N2", "N3"), member("C2", "N3", "N4")],
});

test("a clean portal frame is consistent, with exact member lengths and one component", () => {
  const result = checkStructuralModelDraft(frame());
  assert.deepEqual(result.issues, []);
  assert.equal(result.consistent, true);
  assert.equal(result.componentCount, 1);
  assert.equal(result.memberCount, 3);
  assert.deepEqual(result.members.map((entry) => entry.lengthM), [3, 6, 3]);
  assert.equal(result.totalMemberLength, 12);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.ok(result.exclusions.includes("analysis"));
});

test("a diagonal member length is the exact straight-line distance (3-4-5 and 3D)", () => {
  const result = checkStructuralModelDraft({ nodes: [node("A", 0, 0, 0), node("B", 3, 4, 0), node("C", 3, 4, 12)], members: [member("M1", "A", "B"), member("M2", "B", "C")] });
  assert.deepEqual(result.members.map((entry) => entry.lengthM), [5, 12]);
  const diag = checkStructuralModelDraft({ nodes: [node("A", 0, 0, 0), node("B", 2, 3, 6)], members: [member("M1", "A", "B")] });
  assert.equal(diag.members[0].lengthM, 7);
});

test("a member naming a node that does not exist is reported and not counted", () => {
  const input = frame();
  input.members.push(member("X1", "N1", "N9"));
  const result = checkStructuralModelDraft(input);
  assert.deepEqual(result.issues, [{ kind: "member-has-unknown-node", memberId: "X1", nodeId: "N9" }]);
  assert.equal(result.memberCount, 3);
});

test("a member with the same node at both ends, or ends at identical coordinates, has zero length", () => {
  const same = frame();
  same.members.push(member("Z1", "N1", "N1"));
  assert.deepEqual(checkStructuralModelDraft(same).issues, [{ kind: "zero-length-member", memberId: "Z1" }]);
  const coincident = checkStructuralModelDraft({ nodes: [node("A", 1, 1, 1), node("B", 1, 1, 1), node("C", 5, 1, 1)], members: [member("M1", "A", "B"), member("M2", "B", "C")] });
  assert.deepEqual(coincident.issues, [{ kind: "coincident-nodes", nodeIds: ["A", "B"] }, { kind: "zero-length-member", memberId: "M1" }]);
});

test("different nodes at identical coordinates are reported and never merged; near-identical ones are not", () => {
  const result = checkStructuralModelDraft({ nodes: [node("A", 0, 0, 0), node("B", 0, 0, 0.0001), node("C", 5, 0, 0)], members: [member("M1", "A", "C"), member("M2", "B", "C")] });
  assert.deepEqual(result.issues, []);
  assert.equal(result.memberCount, 2);
});

test("a node no member uses is reported", () => {
  const input = frame();
  input.nodes.push(node("N5", 9, 9, 9));
  assert.deepEqual(checkStructuralModelDraft(input).issues, [{ kind: "node-with-no-member", nodeId: "N5" }]);
});

test("two separate parts are reported as a disconnected model with each component listed", () => {
  const result = checkStructuralModelDraft({
    nodes: [node("A", 0, 0, 0), node("B", 1, 0, 0), node("C", 10, 0, 0), node("D", 11, 0, 0)],
    members: [member("M1", "A", "B"), member("M2", "C", "D")],
  });
  assert.deepEqual(result.issues, [{ kind: "disconnected-model", components: [["A", "B"], ["C", "D"]] }]);
  assert.equal(result.componentCount, 2);
});

test("duplicate node and member ids are reported and counted once", () => {
  const input = frame();
  input.nodes.push(node("N1", 99, 99, 99));
  input.members.push(member("C1", "N1", "N3"));
  const result = checkStructuralModelDraft(input);
  assert.deepEqual(result.issues, [{ kind: "duplicate-node-id", nodeId: "N1" }, { kind: "duplicate-member-id", memberId: "C1" }]);
  assert.equal(result.memberCount, 3);
});

test("a model with no members has no total length (null, not zero) and reports its nodes as unused", () => {
  const result = checkStructuralModelDraft({ nodes: [node("A", 0, 0, 0)], members: [] });
  assert.equal(result.totalMemberLength, null);
  assert.deepEqual(result.issues, [{ kind: "node-with-no-member", nodeId: "A" }]);
});

test("non-finite or huge coordinates, empty nodes and extra keys are rejected, input unchanged", () => {
  assert.throws(() => checkStructuralModelDraft({ ...frame(), nodes: [node("A", Number.NaN, 0, 0)] }));
  assert.throws(() => checkStructuralModelDraft({ ...frame(), nodes: [node("A", 2_000_000, 0, 0)] }));
  assert.throws(() => checkStructuralModelDraft({ nodes: [], members: [] }));
  assert.throws(() => checkStructuralModelDraft({ ...frame(), extra: 1 }));
  const given = frame();
  const snapshot = JSON.stringify(given);
  checkStructuralModelDraft(given);
  assert.equal(JSON.stringify(given), snapshot);
});
