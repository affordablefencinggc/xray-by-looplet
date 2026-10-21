import assert from "node:assert/strict";
import test from "node:test";
import { joinCircuitsToBoards } from "./circuitBoardJoin.ts";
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
