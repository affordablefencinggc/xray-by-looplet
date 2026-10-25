import assert from "node:assert/strict";
import test from "node:test";
import { checkBoardSchedule } from "./boardSchedule.ts";

const board = (boardId: string, totalWays: number) => ({ boardId, totalWays, sourceReference: "Synthetic board schedule, revision A" });
const way = (boardId: string, circuitId: string, wayNumber: number) => ({ boardId, circuitId, wayNumber });

test("used and spare ways are counted exactly and spare numbers listed", () => {
  const result = checkBoardSchedule({ boards: [board("DB-1", 6)], assignments: [way("DB-1", "C1", 1), way("DB-1", "C2", 2), way("DB-1", "C3", 5)] });
  assert.equal(result.consistent, true);
  assert.deepEqual(result.boards[0], { boardId: "DB-1", totalWays: 6, usedWays: 3, spareWays: 3, spareWayNumbers: [3, 4, 6] });
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
});

test("a way beyond the board's total is reported and not counted as used", () => {
  const result = checkBoardSchedule({ boards: [board("DB-1", 4)], assignments: [way("DB-1", "C1", 5)] });
  assert.deepEqual(result.issues, [{ kind: "way-out-of-range", boardId: "DB-1", circuitId: "C1", wayNumber: 5, totalWays: 4 }]);
  assert.equal(result.boards[0].usedWays, 0);
  assert.equal(result.boards[0].spareWays, 4);
});

test("two circuits on one way are reported with both ids", () => {
  const result = checkBoardSchedule({ boards: [board("DB-1", 4)], assignments: [way("DB-1", "C1", 2), way("DB-1", "C2", 2)] });
  assert.deepEqual(result.issues, [{ kind: "way-used-twice", boardId: "DB-1", wayNumber: 2, circuitIds: ["C1", "C2"] }]);
  assert.equal(result.boards[0].usedWays, 1);
});

test("the same way number on different boards is not a clash", () => {
  const result = checkBoardSchedule({ boards: [board("DB-1", 4), board("DB-2", 4)], assignments: [way("DB-1", "C1", 1), way("DB-2", "C2", 1)] });
  assert.equal(result.consistent, true);
});

test("a circuit on two ways or two boards is reported", () => {
  const result = checkBoardSchedule({ boards: [board("DB-1", 4), board("DB-2", 4)], assignments: [way("DB-1", "C1", 1), way("DB-2", "C1", 3)] });
  assert.deepEqual(result.issues, [{ kind: "circuit-on-several-ways", circuitId: "C1", locations: [{ boardId: "DB-1", wayNumber: 1 }, { boardId: "DB-2", wayNumber: 3 }] }]);
});

test("unknown and duplicate boards are reported", () => {
  const result = checkBoardSchedule({ boards: [board("DB-1", 4), board("DB-1", 8)], assignments: [way("DB-9", "C1", 1)] });
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["duplicate-board", "unknown-board"]);
  assert.equal(result.boards[0].totalWays, 4);
});

test("zero or fractional ways, empty boards and extra keys are rejected, input unchanged", () => {
  assert.throws(() => checkBoardSchedule({ boards: [board("DB-1", 0)], assignments: [] }));
  assert.throws(() => checkBoardSchedule({ boards: [board("DB-1", 4)], assignments: [way("DB-1", "C1", 1.5)] }));
  assert.throws(() => checkBoardSchedule({ boards: [], assignments: [] }));
  assert.throws(() => checkBoardSchedule({ boards: [board("DB-1", 4)], assignments: [], extra: 1 }));
  const input = { boards: [board("DB-1", 4)], assignments: [way("DB-1", "C1", 1)] };
  const snapshot = JSON.stringify(input);
  checkBoardSchedule(input);
  assert.equal(JSON.stringify(input), snapshot);
});


test("N-07 keeps phase and equipment recorded on each assigned way and leaves old values unstated", () => {
  const result = checkBoardSchedule({
    boards: [board("DB-1", 4)],
    assignments: [{
      ...way("DB-1", "C1", 2),
      phase: "L1",
      deviceId: "CB-SYN-1",
      equipmentRatingA: { value: 37, sourceReference: "SYNTHETIC TEST TABLE - not a standard, revision A" },
      equipmentRevision: "SYNTH-REV-A",
      sourceReference: "Synthetic board import, line 2",
    }],
  });
  assert.deepEqual(result.assignments[0], {
    boardId: "DB-1", circuitId: "C1", wayNumber: 2, phase: "L1",
    deviceId: "CB-SYN-1",
    equipmentRatingA: { value: 37, sourceReference: "SYNTHETIC TEST TABLE - not a standard, revision A" },
    equipmentRevision: "SYNTH-REV-A",
    sourceReference: "Synthetic board import, line 2",
  });

  const old = checkBoardSchedule({ boards: [board("DB-1", 4)], assignments: [way("DB-1", "C2", 3)] });
  assert.equal(old.assignments[0].phase, "not stated");
  assert.equal(old.assignments[0].deviceId, "");
  assert.equal(old.assignments[0].equipmentRatingA, undefined);
  assert.equal(old.assignments[0].equipmentRevision, "");
});

test("an equipment record with missing details is reported and an invalid phase is refused", () => {
  const incomplete = checkBoardSchedule({
    boards: [board("DB-1", 4)],
    assignments: [{ ...way("DB-1", "C1", 1), phase: "L2", deviceId: "CB-SYN-1" }],
  });
  assert.deepEqual(incomplete.issues, [{ kind: "equipment-details-incomplete", boardId: "DB-1", circuitId: "C1", wayNumber: 1 }]);
  assert.throws(() => checkBoardSchedule({
    boards: [board("DB-1", 4)],
    assignments: [{ ...way("DB-1", "C1", 1), phase: "L4" }],
  }));
});
