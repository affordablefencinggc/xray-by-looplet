import assert from "node:assert/strict";
import test from "node:test";
import { joinCircuitsToBoards, phaseUnknownSentence } from "./circuitBoardJoin.ts";
import { checkBoardSchedule } from "./boardSchedule.ts";

const circuit = (id: string, boardId = "DB-1") => ({ id, boardId });
const way = (circuitId: string, wayNumber: number, boardId = "DB-1") => ({ boardId, circuitId, wayNumber });

test("registry and board schedule that agree are consistent but stay draft", () => {
  const result = joinCircuitsToBoards({ circuits: [circuit("C1"), circuit("C2", "DB-2")], assignments: [way("C1", 1), way("C2", 4, "DB-2")] });
  assert.equal(result.consistent, true);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
});

test("an assigned circuit that the registry does not have is reported", () => {
  const result = joinCircuitsToBoards({ circuits: [circuit("C1")], assignments: [way("C1", 1), way("C9", 2)] });
  assert.deepEqual(result.issues, [{ kind: "assigned-circuit-not-in-registry", circuitId: "C9", boardId: "DB-1", wayNumber: 2 }]);
});

test("a circuit on a different board than the registry says is reported", () => {
  const result = joinCircuitsToBoards({ circuits: [circuit("C1")], assignments: [way("C1", 3, "DB-2")] });
  assert.deepEqual(result.issues, [{ kind: "assigned-to-other-board", circuitId: "C1", registryBoardId: "DB-1", assignedBoardId: "DB-2", wayNumber: 3 }]);
});

test("a registry circuit with no way is reported, and case differences are not merged", () => {
  const result = joinCircuitsToBoards({ circuits: [circuit("C1"), circuit("C2")], assignments: [way("C1", 1), way("c2", 2)] });
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["assigned-circuit-not-in-registry", "circuit-has-no-way"]);
});

test("a multi-pole device entered one way each passes the join, and the board check flags it separately", () => {
  const input = { circuits: [circuit("C1")], assignments: [way("C1", 1), way("C1", 2)] };
  assert.equal(joinCircuitsToBoards(input).consistent, true);
  const board = checkBoardSchedule({ boards: [{ boardId: "DB-1", totalWays: 4, sourceReference: "Synthetic" }], assignments: input.assignments });
  assert.deepEqual(board.issues.map((issue) => issue.kind), ["circuit-on-several-ways"]);
});

test("empty registry, malformed ways and extra keys are rejected, input unchanged", () => {
  assert.throws(() => joinCircuitsToBoards({ circuits: [], assignments: [] }));
  assert.throws(() => joinCircuitsToBoards({ circuits: [circuit("C1")], assignments: [way("C1", 0)] }));
  assert.throws(() => joinCircuitsToBoards({ circuits: [circuit("C1")], assignments: [], extra: 1 }));
  const input = { circuits: [circuit("C1")], assignments: [way("C1", 1)] };
  const snapshot = JSON.stringify(input);
  joinCircuitsToBoards(input);
  assert.equal(JSON.stringify(input), snapshot);
});


test("a circuit phase mismatch names the exact board way and both phases", () => {
  const result = joinCircuitsToBoards({
    circuits: [{ ...circuit("C1"), phase: "L1" }],
    assignments: [{ ...way("C1", 4), phase: "L2" }],
  });
  assert.deepEqual(result.issues, [{
    kind: "way-phase-mismatch", circuitId: "C1", boardId: "DB-1", wayNumber: 4, circuitPhase: "L1", wayPhase: "L2",
  }]);
  assert.equal(result.phaseReconciled, false);
});

test("a three-phase circuit needs one assigned way on each stated phase", () => {
  const result = joinCircuitsToBoards({
    circuits: [{ ...circuit("C3"), phase: "3-phase" }],
    assignments: [
      { ...way("C3", 1), phase: "L1" },
      { ...way("C3", 2), phase: "L1" },
      { ...way("C3", 3), phase: "L3" },
    ],
  });
  assert.deepEqual(result.issues, [{
    kind: "three-phase-way-missing", circuitId: "C3", boardId: "DB-1", missingPhase: "L2",
  }]);
  assert.equal(result.phaseReconciled, false);
});

test("a three-phase circuit with no way at all is one finding, not one for the circuit and one for each phase", () => {
  const result = joinCircuitsToBoards({
    circuits: [{ ...circuit("C3"), phase: "3-phase" }],
    assignments: [],
  });
  assert.deepEqual(result.issues, [{ kind: "circuit-has-no-way", circuitId: "C3", boardId: "DB-1" }]);
  assert.equal(result.consistent, false);
  // Nothing was compared, so phase agreement is unknown, exactly as for a single-phase circuit with no way; it is not a mismatch.
  assert.equal(result.phaseReconciled, null);
});

test("the one-finding rule is only for a circuit with no way: a three-phase circuit that has ways still gets one finding per missing phase", () => {
  const result = joinCircuitsToBoards({
    circuits: [{ ...circuit("C3"), phase: "3-phase" }, { ...circuit("C4"), phase: "3-phase" }, { ...circuit("C1"), phase: "L1" }],
    assignments: [
      { ...way("C4", 1), phase: "L1" },
      { ...way("C4", 2), phase: "L2" },
      { ...way("C1", 3), phase: "L1" },
    ],
  });
  assert.deepEqual(result.issues, [
    { kind: "circuit-has-no-way", circuitId: "C3", boardId: "DB-1" },
    { kind: "three-phase-way-missing", circuitId: "C4", boardId: "DB-1", missingPhase: "L3" },
  ]);
  assert.equal(result.phaseReconciled, false);
});

test("legacy phase records remain explicitly unknown instead of being guessed", () => {
  const result = joinCircuitsToBoards({ circuits: [circuit("C1")], assignments: [way("C1", 1)] });
  assert.deepEqual(result.issues, []);
  assert.equal(result.phaseReconciled, null);
});

test("a three-phase way with no stated way phase is explicitly uncheckable", () => {
  const result = joinCircuitsToBoards({
    circuits: [{ ...circuit("C3"), phase: "3-phase" }],
    assignments: [{ ...way("C3", 1), phase: "not stated" }],
  });
  assert.equal(result.phaseReconciled, null);
  assert.deepEqual(result.phaseUnknowns, [{
    circuitId: "C3", boardId: "DB-1", wayNumber: 1, circuitPhase: "3-phase", wayPhase: "not stated",
  }]);
  assert.equal(
    phaseUnknownSentence(result.phaseUnknowns[0]),
    "Phase comparison for circuit C3 at board DB-1 way 1 could not be checked: circuit phase 3-phase, way phase not stated. For a 3-phase circuit, record three ways, one each for L1, L2 and L3. The supplied records do not show which arrangement applies, so this tool cannot tell.",
  );
});

test("the advice for an unstated three-phase way offers only what the join reads: three ways, never a device", () => {
  const sentence = phaseUnknownSentence({ circuitId: "C3", boardId: "DB-1", wayNumber: 1, circuitPhase: "3-phase", wayPhase: "not stated" });
  assert.match(sentence, /record three ways, one each for L1, L2 and L3\./);
  assert.doesNotMatch(sentence, /3-pole|device|equipment/i);
  // The join reads circuit ids, boards, way numbers and phases only: a way that carries a device is not accepted as extra evidence.
  assert.throws(() => joinCircuitsToBoards({ circuits: [{ ...circuit("C3"), phase: "3-phase" }], assignments: [{ ...way("C3", 1), phase: "not stated", deviceId: "3P-MCB-1" }] }));
});
