import assert from "node:assert/strict";
import test from "node:test";
import { calculateLoadScheduleDraft } from "./loadSchedule.ts";

const operand = (value: number) => ({ value, sourceReference: "Synthetic load schedule, revision A" });
const load = (circuitId: string, kw: number, boardId = "DB-1", factor?: number) => ({
  circuitId, boardId, connectedKw: operand(kw), ...(factor === undefined ? {} : { diversityFactor: operand(factor) }),
});

test("connected load sums per board and across boards", () => {
  const result = calculateLoadScheduleDraft({ loads: [load("C1", 2.5), load("C2", 1.5), load("C3", 4, "DB-2")] });
  assert.equal(result.boards[0].connectedKw, 4);
  assert.equal(result.boards[1].connectedKw, 4);
  assert.equal(result.connectedKw, 8);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
});

test("demand applies each supplied diversity factor", () => {
  const result = calculateLoadScheduleDraft({ loads: [load("C1", 10, "DB-1", 0.5), load("C2", 4, "DB-1", 1)] });
  assert.equal(result.boards[0].demandKw, 9);
  assert.equal(result.demandKw, 9);
});

test("a missing factor leaves demand unknown, never zero", () => {
  const result = calculateLoadScheduleDraft({ loads: [load("C1", 10, "DB-1", 0.5), load("C2", 4, "DB-1")] });
  assert.equal(result.boards[0].demandKw, null);
  assert.equal(result.demandKw, null);
  assert.equal(result.connectedKw, 14);
});

test("a missing factor stays unknown even when later loads have factors", () => {
  const result = calculateLoadScheduleDraft({ loads: [load("C1", 4, "DB-1"), load("C2", 10, "DB-1", 0.5)] });
  assert.equal(result.boards[0].demandKw, null);
  assert.equal(result.demandKw, null);
});

test("an unknown factor on one board does not hide another board's demand", () => {
  const result = calculateLoadScheduleDraft({ loads: [load("C1", 10, "DB-1", 0.5), load("C2", 4, "DB-2")] });
  assert.equal(result.boards[0].demandKw, 5);
  assert.equal(result.boards[1].demandKw, null);
  assert.equal(result.demandKw, null);
});

test("declared board totals reconcile or are reported", () => {
  const loads = [load("C1", 2.5), load("C2", 1.5)];
  assert.equal(calculateLoadScheduleDraft({ loads, declaredBoardTotals: [{ boardId: "DB-1", connectedKw: operand(4) }] }).reconciled, true);
  const bad = calculateLoadScheduleDraft({ loads, declaredBoardTotals: [{ boardId: "DB-1", connectedKw: operand(3.5) }, { boardId: "DB-9", connectedKw: operand(1) }] });
  assert.deepEqual(bad.issues, [
    { kind: "declared-total-mismatch", boardId: "DB-1", declaredKw: 3.5, computedKw: 4 },
    { kind: "declared-total-unknown-board", boardId: "DB-9" },
  ]);
});

test("a duplicated circuit is counted once and reported", () => {
  const result = calculateLoadScheduleDraft({ loads: [load("C1", 2), load("C1", 7)] });
  assert.equal(result.connectedKw, 2);
  assert.deepEqual(result.issues, [{ kind: "duplicate-circuit", circuitId: "C1" }]);
});

test("zero, negative, over-1 factors and extra keys are rejected", () => {
  assert.throws(() => calculateLoadScheduleDraft({ loads: [load("C1", 0)] }));
  assert.throws(() => calculateLoadScheduleDraft({ loads: [load("C1", 1, "DB-1", 1.2)] }));
  assert.throws(() => calculateLoadScheduleDraft({ loads: [load("C1", 1, "DB-1", 0)] }));
  assert.throws(() => calculateLoadScheduleDraft({ loads: [load("C1", 1)], extra: true }));
});

test("N-02 reports connected load by stated phase and the largest imbalance against the sourced threshold", () => {
  const result = calculateLoadScheduleDraft({
    loads: [
      { ...load("C1", 9), phase: "L1" },
      { ...load("C2", 3), phase: "L2" },
      { ...load("C3", 6), phase: "L3" },
    ],
    phaseBalanceThresholds: [{ boardId: "DB-1", thresholdPercent: operand(20) }],
    wayAssignments: [
      { boardId: "DB-1", circuitId: "C1", wayNumber: 1, phase: "L1" },
      { boardId: "DB-1", circuitId: "C2", wayNumber: 2, phase: "L2" },
      { boardId: "DB-1", circuitId: "C3", wayNumber: 3, phase: "L3" },
    ],
  });
  const board = result.boards[0];
  assert.deepEqual(board.phaseConnectedKw, { L1: 9, L2: 3, L3: 6 });
  assert.equal(board.phaseBalance.largestImbalancePercent, (9 - 3) / 9 * 100);
  assert.equal(board.phaseBalance.heaviestPhase, "L1");
  assert.equal(board.phaseBalance.lightestPhase, "L2");
  assert.equal(board.phaseBalance.thresholdPercent, 20);
  assert.equal(board.phaseBalance.withinThreshold, false);
  assert.deepEqual(result.issues.at(-1), {
    kind: "phase-imbalance-exceeds-threshold", boardId: "DB-1", heaviestPhase: "L1", lightestPhase: "L2",
    imbalancePercent: (9 - 3) / 9 * 100, thresholdPercent: 20, thresholdSourceReference: "Synthetic load schedule, revision A",
    wayReferences: [{ circuitId: "C1", wayNumber: 1 }],
  });
});

test("N-02 accepts a zero threshold, and an unstated phase makes per-phase totals and balance unknown", () => {
  const balanced = calculateLoadScheduleDraft({
    loads: [
      { ...load("C1", 3), phase: "L1" },
      { ...load("C2", 3), phase: "L2" },
      { ...load("C3", 3), phase: "L3" },
    ],
    phaseBalanceThresholds: [{ boardId: "DB-1", thresholdPercent: operand(0) }],
  });
  assert.equal(balanced.boards[0].phaseBalance.largestImbalancePercent, 0);
  assert.equal(balanced.boards[0].phaseBalance.heaviestPhase, null);
  assert.equal(balanced.boards[0].phaseBalance.lightestPhase, null);
  assert.equal(balanced.boards[0].phaseBalance.withinThreshold, true);
  assert.equal(balanced.issues.some((issue) => issue.kind === "phase-imbalance-exceeds-threshold"), false);

  const unknown = calculateLoadScheduleDraft({
    loads: [load("OLD-C1", 7)],
    phaseBalanceThresholds: [{ boardId: "DB-1", thresholdPercent: operand(0) }],
  });
  assert.deepEqual(unknown.boards[0].phaseConnectedKw, { L1: null, L2: null, L3: null });
  assert.equal(unknown.boards[0].phaseBalance.largestImbalancePercent, null);
  assert.equal(unknown.boards[0].phaseBalance.withinThreshold, null);
});

test("N-02 divides a three-phase connected kW total evenly for the displayed balance estimate", () => {
  const result = calculateLoadScheduleDraft({ loads: [{ ...load("C3", 9), phase: "3-phase" }] });
  assert.deepEqual(result.boards[0].phaseConnectedKw, { L1: 3, L2: 3, L3: 3 });
  assert.equal(result.boards[0].phaseBalance.largestImbalancePercent, 0);
  assert.equal(result.boards[0].phaseBalance.withinThreshold, null, "without a user threshold the metric is not judged");
});
