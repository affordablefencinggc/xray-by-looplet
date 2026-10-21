import assert from "node:assert/strict";
import test from "node:test";
import { checkPlumbingNetworkDraft } from "./networkConnectivity.ts";

const node = (nodeId: string, extra: Record<string, unknown> = {}) => ({ nodeId, ...extra });
const pipe = (pipeId: string, fromNodeId: string, toNodeId: string, extra: Record<string, unknown> = {}) => ({
  pipeId, fromNodeId, toNodeId, ...extra,
});

test("a connected network is one component with no issues and stays draft", () => {
  const result = checkPlumbingNetworkDraft({
    nodes: [node("N1"), node("N2"), node("N3")],
    pipes: [pipe("P1", "N1", "N2"), pipe("P2", "N2", "N3")],
  });
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.components, [{ nodeIds: ["N1", "N2", "N3"] }]);
  assert.equal(result.connected, true);
  assert.equal(result.nodeCount, 3);
  assert.equal(result.pipeCount, 2);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.equal(result.ruleset, "plumbing-network-connectivity-v1");
  assert.equal(result.estimateLabel.length > 0, true);
  assert.equal(result.exclusions.every((item) => typeof item === "string" && item.length > 0), true);
});

test("a repeated node id is reported and the first occurrence defines the node", () => {
  const result = checkPlumbingNetworkDraft({
    nodes: [node("N1"), node("N1"), node("N2")],
    pipes: [pipe("P1", "N1", "N2")],
  });
  assert.deepEqual(result.issues, [{ kind: "duplicate-node-id", nodeId: "N1" }]);
  assert.equal(result.nodeCount, 2);
  assert.deepEqual(result.components, [{ nodeIds: ["N1", "N2"] }]);
  assert.equal(result.connected, false);
});

test("a repeated pipe id is reported and the first occurrence defines the pipe", () => {
  const result = checkPlumbingNetworkDraft({
    nodes: [node("N1"), node("N2")],
    pipes: [pipe("P1", "N1", "N2"), pipe("P1", "N2", "N1")],
  });
  assert.deepEqual(result.issues, [{ kind: "duplicate-pipe-id", pipeId: "P1" }]);
  assert.equal(result.pipeCount, 1);
  assert.deepEqual(result.components, [{ nodeIds: ["N1", "N2"] }]);
});

test("a pipe naming a node that is not declared is reported and creates no node", () => {
  const result = checkPlumbingNetworkDraft({
    nodes: [node("N1"), node("N2")],
    pipes: [pipe("P1", "N1", "N2"), pipe("P2", "N1", "NX")],
  });
  assert.deepEqual(result.issues, [{ kind: "unknown-node", pipeId: "P2", nodeId: "NX" }]);
  assert.equal(result.nodeCount, 2);
  assert.deepEqual(result.components, [{ nodeIds: ["N1", "N2"] }]);
  assert.equal(result.connected, false);
});

test("a pipe whose two ends are the same node is reported as a self loop", () => {
  const result = checkPlumbingNetworkDraft({
    nodes: [node("N1"), node("N2")],
    pipes: [pipe("P1", "N1", "N1"), pipe("P2", "N1", "N2")],
  });
  assert.deepEqual(result.issues, [{ kind: "self-loop", pipeId: "P1", nodeId: "N1" }]);
  assert.deepEqual(result.components, [{ nodeIds: ["N1", "N2"] }]);
  assert.equal(result.connected, false);
});

test("a network in two components is reported with each component's node ids", () => {
  const result = checkPlumbingNetworkDraft({
    nodes: [node("N1"), node("N2"), node("N3"), node("N4")],
    pipes: [pipe("P1", "N1", "N2"), pipe("P2", "N3", "N4")],
  });
  assert.deepEqual(result.issues, [{
    kind: "disconnected-components",
    componentCount: 2,
    components: [{ nodeIds: ["N1", "N2"] }, { nodeIds: ["N3", "N4"] }],
  }]);
  assert.deepEqual(result.components, [{ nodeIds: ["N1", "N2"] }, { nodeIds: ["N3", "N4"] }]);
  assert.equal(result.connected, false);
});

test("a node no pipe touches is a component of its own", () => {
  const result = checkPlumbingNetworkDraft({
    nodes: [node("N1"), node("N2"), node("N3")],
    pipes: [pipe("P1", "N1", "N2")],
  });
  assert.deepEqual(result.components, [{ nodeIds: ["N1", "N2"] }, { nodeIds: ["N3"] }]);
  assert.equal(result.issues.length, 1);
  assert.equal(result.issues[0].kind, "disconnected-components");
});

test("a self loop and a pipe with an unknown end join no two nodes", () => {
  const result = checkPlumbingNetworkDraft({
    nodes: [node("N1"), node("N2")],
    pipes: [pipe("P1", "N1", "N1"), pipe("P2", "N1", "NX")],
  });
  assert.deepEqual(result.components, [{ nodeIds: ["N1"] }, { nodeIds: ["N2"] }]);
  assert.equal(result.nodeCount, 2);
  assert.equal(result.issues.some((issue) => issue.kind === "unknown-node"), true);
  assert.equal(result.connected, false);
});

test("components are ordered by their first node id and their node ids are sorted", () => {
  const result = checkPlumbingNetworkDraft({
    nodes: [node("N3"), node("N1"), node("N2")],
    pipes: [pipe("P1", "N2", "N3")],
  });
  assert.deepEqual(result.components, [{ nodeIds: ["N1"] }, { nodeIds: ["N2", "N3"] }]);
});

test("a padded identifier is the same identifier once trimmed", () => {
  const result = checkPlumbingNetworkDraft({
    nodes: [node("N1"), node(" N1 ")],
    pipes: [pipe("P1", "N1", "N1")],
  });
  assert.equal(result.issues.some((issue) => issue.kind === "duplicate-node-id"), true);
  assert.equal(result.nodeCount, 1);
});

test("empty node and pipe arrays, extra keys and blank identifiers are rejected", () => {
  assert.throws(() => checkPlumbingNetworkDraft({ nodes: [], pipes: [pipe("P1", "N1", "N2")] }));
  assert.throws(() => checkPlumbingNetworkDraft({ nodes: [node("N1")], pipes: [] }));
  assert.throws(() => checkPlumbingNetworkDraft({ nodes: [node("N1")], pipes: [pipe("P1", "N1", "N2")], extra: true }));
  assert.throws(() => checkPlumbingNetworkDraft({ nodes: [node("N1", { label: "synthetic" })], pipes: [pipe("P1", "N1", "N1")] }));
  assert.throws(() => checkPlumbingNetworkDraft({ nodes: [node("N1")], pipes: [pipe("P1", "N1", "N1", { lengthM: 3 })] }));
  assert.throws(() => checkPlumbingNetworkDraft({ nodes: [node("   ")], pipes: [pipe("P1", "N1", "N1")] }));
  assert.throws(() => checkPlumbingNetworkDraft({ nodes: [node("N1")], pipes: [pipe("", "N1", "N1")] }));
  assert.throws(() => checkPlumbingNetworkDraft({ nodes: [node("N1")], pipes: [pipe("P1", " ", "N1")] }));
  assert.throws(() => checkPlumbingNetworkDraft({ nodes: [{}], pipes: [pipe("P1", "N1", "N1")] }));
  assert.throws(() => checkPlumbingNetworkDraft({ nodes: [node("N1")], pipes: [{ pipeId: "P1", fromNodeId: "N1" }] }));
});

test("the input is not mutated", () => {
  const input = {
    nodes: [node("N1"), node("N2")],
    pipes: [pipe("P1", "N1", "N2"), pipe("P2", "N2", "NX")],
  };
  const snapshot = JSON.stringify(input);
  checkPlumbingNetworkDraft(input);
  assert.equal(JSON.stringify(input), snapshot);
});
