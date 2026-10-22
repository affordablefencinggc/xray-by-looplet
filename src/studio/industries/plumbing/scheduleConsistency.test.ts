import assert from "node:assert/strict";
import test from "node:test";
import { checkScheduleConsistencyDraft } from "./scheduleConsistency.ts";

const operand = (value: number) => ({ value, sourceReference: "Synthetic riser schedule, revision A" });

const riser = (riserId: string, over: Record<string, unknown> = {}) => ({
  riserId, service: "cold water", branchId: "BR-1", nodeId: `N-${riserId}`,
  nominalDiameterMm: operand(22), ...over,
});
const fixture = (fixtureId: string, riserId: string, over: Record<string, unknown> = {}) => ({
  fixtureId, riserId, branchId: "BR-1", loadingUnits: operand(2), ...over,
});
const run = (runId: string, riserId: string, over: Record<string, unknown> = {}) => ({
  runId, riserId, material: "Copper", nominalDiameterMm: operand(22), lengthM: operand(12), ...over,
});
// The schematic carries a node for every riser under test, plus any extra node the
// case needs, and a pipe between the first and the last of them.
const schematicFor = (riserIds: string[], extraNodes: string[] = []) => ({
  nodes: [...riserIds.map((id) => ({ nodeId: `N-${id}` })), ...extraNodes.map((nodeId) => ({ nodeId }))],
  pipes: [{ pipeId: "P1", fromNodeId: `N-${riserIds[0]}`, toNodeId: `N-${riserIds[riserIds.length - 1]}` }],
});

test("the representations agree and the risers carry their quantities", () => {
  const result = checkScheduleConsistencyDraft({
    risers: [riser("R1"), riser("R2")],
    fixtures: [fixture("F1", "R1"), fixture("F2", "R1"), fixture("F3", "R2")],
    runs: [run("PR-1", "R1"), run("PR-2", "R2")],
    schematic: schematicFor(["R1", "R2"]),
  });
  assert.equal(result.consistent, true);
  assert.deepEqual(result.issues, []);
  assert.equal(result.risers[0].riserId, "R1");
  assert.deepEqual(result.risers[0].fixtureIds, ["F1", "F2"]);
  assert.equal(result.risers[0].totalLoadingUnits, 4);
  assert.equal(result.risers[0].totalPipeLengthM, 12);
  assert.equal(result.totals.fixtureCount, 3);
  assert.equal(result.totals.totalPipeLengthM, 24);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
});

test("a fixture on a riser the schedule does not declare is reported", () => {
  const result = checkScheduleConsistencyDraft({
    risers: [riser("R1")],
    fixtures: [fixture("F1", "R1"), fixture("F9", "R9")],
    runs: [run("PR-1", "R1")],
    schematic: schematicFor(["R1"]),
  });
  assert.equal(result.consistent, false);
  assert.deepEqual(result.issues, [{ kind: "fixture-on-undeclared-riser", fixtureId: "F9", riserId: "R9" }]);
  assert.equal(result.fixtures[1].onDeclaredRiser, false);
});

test("a takeoff run on an undeclared riser is reported", () => {
  const result = checkScheduleConsistencyDraft({
    risers: [riser("R1")],
    fixtures: [fixture("F1", "R1")],
    runs: [run("PR-1", "R1"), run("PR-9", "R9")],
    schematic: schematicFor(["R1"]),
  });
  assert.deepEqual(result.issues, [{ kind: "run-on-undeclared-riser", runId: "PR-9", riserId: "R9" }]);
});

test("a fixture whose branch disagrees with its riser's is reported", () => {
  const result = checkScheduleConsistencyDraft({
    risers: [riser("R1")],
    fixtures: [fixture("F1", "R1", { branchId: "BR-2" })],
    runs: [run("PR-1", "R1")],
    schematic: schematicFor(["R1"]),
  });
  assert.deepEqual(result.issues, [{
    kind: "fixture-branch-disagrees",
    fixtureId: "F1",
    riserBranchId: "BR-1",
    fixtureBranchId: "BR-2",
  }]);
});

test("a takeoff run whose diameter has drifted from its riser's is reported", () => {
  const result = checkScheduleConsistencyDraft({
    risers: [riser("R1")],
    fixtures: [fixture("F1", "R1")],
    runs: [run("PR-1", "R1", { nominalDiameterMm: operand(15) })],
    schematic: schematicFor(["R1"]),
  });
  assert.deepEqual(result.issues, [{
    kind: "run-diameter-disagrees",
    runId: "PR-1",
    riserDiameterMm: 22,
    runDiameterMm: 15,
  }]);
});

test("a riser that neither a fixture nor a run reaches is reported", () => {
  const result = checkScheduleConsistencyDraft({
    risers: [riser("R1"), riser("R2")],
    fixtures: [fixture("F1", "R1")],
    runs: [run("PR-1", "R1")],
    schematic: schematicFor(["R1", "R2"]),
  });
  assert.deepEqual(result.issues, [{ kind: "riser-without-fixtures-or-runs", riserId: "R2" }]);
});

test("a riser that never reaches the schematic is reported, and a node no riser claims is reported", () => {
  const missing = checkScheduleConsistencyDraft({
    risers: [riser("R1"), riser("R2", { nodeId: "N-MISSING" })],
    fixtures: [fixture("F1", "R1"), fixture("F2", "R2")],
    runs: [run("PR-1", "R1"), run("PR-2", "R2")],
    schematic: schematicFor(["R1", "R2"]),
  });
  assert.deepEqual(missing.issues, [{ kind: "riser-not-in-schematic", riserId: "R2", nodeId: "N-MISSING" }]);

  const unused = checkScheduleConsistencyDraft({
    risers: [riser("R1")],
    fixtures: [fixture("F1", "R1")],
    runs: [run("PR-1", "R1")],
    schematic: schematicFor(["R1"], ["N-LEFT"]),
  });
  assert.deepEqual(unused.issues, [{ kind: "schematic-node-unused", nodeId: "N-LEFT" }]);
});

test("a repeated id in any representation is reported and counted once", () => {
  const result = checkScheduleConsistencyDraft({
    risers: [riser("R1"), riser("R1")],
    fixtures: [fixture("F1", "R1"), fixture("F1", "R1")],
    runs: [run("PR-1", "R1"), run("PR-1", "R1")],
    schematic: schematicFor(["R1"]),
  });
  assert.deepEqual(result.issues, [
    { kind: "duplicate-riser-id", riserId: "R1" },
    { kind: "duplicate-fixture-id", fixtureId: "F1" },
    { kind: "duplicate-run-id", runId: "PR-1" },
  ]);
  assert.equal(result.risers.length, 1);
  assert.equal(result.fixtures.length, 1);
  assert.equal(result.runs.length, 1);
});

test("an unsupplied insulation length on a riser reads null, never zero", () => {
  const result = checkScheduleConsistencyDraft({
    risers: [riser("R1")],
    fixtures: [fixture("F1", "R1")],
    runs: [run("PR-1", "R1")],
    schematic: schematicFor(["R1"]),
  });
  assert.equal(result.risers[0].insulationLengthM, null);
  assert.notEqual(result.risers[0].insulationLengthM, 0);
});

test("zero, negative, over-cap and non-finite operands are rejected", () => {
  const base = { risers: [riser("R1")], fixtures: [fixture("F1", "R1")], runs: [run("PR-1", "R1")], schematic: schematicFor(["R1"]) };
  assert.throws(() => checkScheduleConsistencyDraft({ ...base, risers: [riser("R1", { nominalDiameterMm: operand(0) })] }));
  assert.throws(() => checkScheduleConsistencyDraft({ ...base, fixtures: [fixture("F1", "R1", { loadingUnits: operand(-1) })] }));
  assert.throws(() => checkScheduleConsistencyDraft({ ...base, runs: [run("PR-1", "R1", { lengthM: operand(Number.MAX_SAFE_INTEGER + 10) })] }));
  assert.throws(() => checkScheduleConsistencyDraft({ ...base, runs: [run("PR-1", "R1", { lengthM: operand(Number.POSITIVE_INFINITY) })] }));
});

test("an operand without a source reference is rejected, as are extra keys and empty lists", () => {
  const base = { risers: [riser("R1")], fixtures: [fixture("F1", "R1")], runs: [run("PR-1", "R1")], schematic: schematicFor(["R1"]) };
  assert.throws(() => checkScheduleConsistencyDraft({ ...base, runs: [run("PR-1", "R1", { lengthM: { value: 12 } })] }));
  assert.throws(() => checkScheduleConsistencyDraft({ ...base, extra: true }));
  assert.throws(() => checkScheduleConsistencyDraft({ ...base, risers: [] }));
  assert.throws(() => checkScheduleConsistencyDraft({ ...base, schematic: { nodes: [], pipes: [] } }));
});

test("the input is not mutated", () => {
  const input = { risers: [riser("R1")], fixtures: [fixture("F1", "R1")], runs: [run("PR-1", "R1")], schematic: schematicFor(["R1"]) };
  const snapshot = JSON.stringify(input);
  checkScheduleConsistencyDraft(input);
  assert.equal(JSON.stringify(input), snapshot);
});
