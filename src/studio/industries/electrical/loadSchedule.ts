import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";
import { circuitPhaseSchema, ELECTRICAL_PHASES, wayPhaseSchema, type CircuitPhase, type WayPhase } from "./boardSchedule.ts";

const text = z.string().trim().min(1);
const operand = (max: number) => z.object({
  value: z.number().finite().positive().max(max),
  sourceReference: text,
}).strict();

const thresholdOperand = z.object({
  value: z.number().finite().min(0).max(100),
  sourceReference: text,
}).strict();

const loadSchema = z.object({
  circuitId: text,
  boardId: text,
  phase: circuitPhaseSchema.default("not stated"),
  connectedKw: operand(Number.MAX_SAFE_INTEGER),
  // Supplied by the designer from a cited basis; never defaulted here. 1 means no diversity.
  diversityFactor: operand(1).optional(),
}).strict();

const declaredTotalSchema = z.object({
  boardId: text,
  connectedKw: operand(Number.MAX_SAFE_INTEGER),
}).strict();

const phaseBalanceThresholdSchema = z.object({
  boardId: text,
  thresholdPercent: thresholdOperand,
}).strict();

const wayAssignmentSchema = z.object({
  boardId: text,
  circuitId: text,
  wayNumber: z.number().int().positive(),
  phase: wayPhaseSchema.default("not stated"),
}).strict();

export const loadScheduleInputSchema = z.object({
  loads: z.array(loadSchema).min(1),
  declaredBoardTotals: z.array(declaredTotalSchema).default([]),
  phaseBalanceThresholds: z.array(phaseBalanceThresholdSchema).default([]),
  wayAssignments: z.array(wayAssignmentSchema).default([]),
}).strict();

export type LoadScheduleIssue =
  | { kind: "duplicate-circuit"; circuitId: string }
  | { kind: "declared-total-mismatch"; boardId: string; declaredKw: number; computedKw: number }
  | { kind: "declared-total-unknown-board"; boardId: string }
  | { kind: "duplicate-declared-total"; boardId: string }
  | { kind: "duplicate-phase-balance-threshold"; boardId: string }
  | { kind: "phase-balance-threshold-unknown-board"; boardId: string }
  | {
      kind: "phase-imbalance-exceeds-threshold";
      boardId: string;
      heaviestPhase: ElectricalPhase;
      lightestPhase: ElectricalPhase;
      imbalancePercent: number;
      thresholdPercent: number;
      thresholdSourceReference: string;
      wayReferences: Array<{ circuitId: string; wayNumber: number }>;
    };

export type ElectricalPhase = typeof ELECTRICAL_PHASES[number];

const TOLERANCE_KW = 1e-9;

type BoardTotals = {
  circuitIds: string[];
  connectedKw: number;
  demandKw: number | null;
  phaseConnectedKw: Record<ElectricalPhase, number>;
  phaseCircuitIds: Record<ElectricalPhase, string[]>;
  phaseComplete: boolean;
};

const emptyBoardTotals = (): BoardTotals => ({
  circuitIds: [],
  connectedKw: 0,
  demandKw: 0,
  phaseConnectedKw: { L1: 0, L2: 0, L3: 0 },
  phaseCircuitIds: { L1: [], L2: [], L3: [] },
  phaseComplete: true,
});

/**
 * Sums connected load per board and compares it with totals declared on a schedule.
 * Demand is connected x diversity only where every load on the board has a supplied
 * factor; otherwise it stays null. Per-phase figures use the stated circuit phase;
 * a three-phase total is divided evenly across L1, L2 and L3 for this estimate.
 * An unstated phase makes phase totals and balance unknown. No threshold is assumed.
 */
export function calculateLoadScheduleDraft(input: unknown) {
  const parsed = loadScheduleInputSchema.parse(input);
  const issues: LoadScheduleIssue[] = [];

  const seen = new Set<string>();
  const boards = new Map<string, BoardTotals>();
  for (const load of parsed.loads) {
    if (seen.has(load.circuitId)) {
      issues.push({ kind: "duplicate-circuit", circuitId: load.circuitId });
      continue;
    }
    seen.add(load.circuitId);
    const board = boards.get(load.boardId) ?? emptyBoardTotals();
    board.circuitIds.push(load.circuitId);
    board.connectedKw += load.connectedKw.value;
    board.demandKw = board.demandKw !== null && load.diversityFactor
      ? board.demandKw + load.connectedKw.value * load.diversityFactor.value
      : null;

    if (load.phase === "not stated") {
      board.phaseComplete = false;
    } else if (load.phase === "3-phase") {
      const perPhaseKw = load.connectedKw.value / 3;
      for (const phase of ELECTRICAL_PHASES) {
        board.phaseConnectedKw[phase] += perPhaseKw;
        board.phaseCircuitIds[phase].push(load.circuitId);
      }
    } else {
      board.phaseConnectedKw[load.phase] += load.connectedKw.value;
      board.phaseCircuitIds[load.phase].push(load.circuitId);
    }
    boards.set(load.boardId, board);
  }

  const declared = new Set<string>();
  for (const total of parsed.declaredBoardTotals) {
    if (declared.has(total.boardId)) {
      issues.push({ kind: "duplicate-declared-total", boardId: total.boardId });
      continue;
    }
    declared.add(total.boardId);
    const board = boards.get(total.boardId);
    if (!board) {
      issues.push({ kind: "declared-total-unknown-board", boardId: total.boardId });
    } else if (Math.abs(board.connectedKw - total.connectedKw.value) > TOLERANCE_KW) {
      issues.push({ kind: "declared-total-mismatch", boardId: total.boardId, declaredKw: total.connectedKw.value, computedKw: board.connectedKw });
    }
  }

  const thresholds = new Map<string, z.infer<typeof phaseBalanceThresholdSchema>["thresholdPercent"]>();
  for (const threshold of parsed.phaseBalanceThresholds) {
    if (thresholds.has(threshold.boardId)) {
      issues.push({ kind: "duplicate-phase-balance-threshold", boardId: threshold.boardId });
      continue;
    }
    thresholds.set(threshold.boardId, threshold.thresholdPercent);
  }
  for (const boardId of thresholds.keys()) {
    if (!boards.has(boardId)) issues.push({ kind: "phase-balance-threshold-unknown-board", boardId });
  }

  const phaseAssignments = parsed.wayAssignments;
  const boardList = [...boards.entries()].map(([boardId, board]) => {
    const threshold = thresholds.get(boardId);
    let largestImbalancePercent: number | null = null;
    let heaviestPhase: ElectricalPhase | null = null;
    let lightestPhase: ElectricalPhase | null = null;
    const phaseConnectedKw: Record<ElectricalPhase, number | null> = board.phaseComplete
      ? { ...board.phaseConnectedKw }
      : { L1: null, L2: null, L3: null };

    if (board.phaseComplete) {
      const highest = Math.max(...ELECTRICAL_PHASES.map((phase) => board.phaseConnectedKw[phase]));
      const lowest = Math.min(...ELECTRICAL_PHASES.map((phase) => board.phaseConnectedKw[phase]));
      if (highest > 0) {
        const difference = highest - lowest;
        if (difference <= TOLERANCE_KW) {
          largestImbalancePercent = 0;
        } else {
          heaviestPhase = ELECTRICAL_PHASES.find((phase) => board.phaseConnectedKw[phase] === highest)!;
          lightestPhase = ELECTRICAL_PHASES.find((phase) => board.phaseConnectedKw[phase] === lowest)!;
          largestImbalancePercent = (difference / highest) * 100;
        }
      }
    }

    const phaseBalance = {
      largestImbalancePercent,
      heaviestPhase,
      lightestPhase,
      thresholdPercent: threshold?.value ?? null,
      thresholdSourceReference: threshold?.sourceReference ?? null,
      withinThreshold: largestImbalancePercent === null || threshold === undefined
        ? null
        : largestImbalancePercent <= threshold.value,
    };

    if (largestImbalancePercent !== null && heaviestPhase !== null && lightestPhase !== null && threshold !== undefined && largestImbalancePercent > threshold.value) {
      const circuitsOnHeaviestPhase = new Set(board.phaseCircuitIds[heaviestPhase]);
      const wayReferences = phaseAssignments
        .filter((assignment) => assignment.boardId === boardId
          && assignment.phase === heaviestPhase
          && circuitsOnHeaviestPhase.has(assignment.circuitId))
        .map((assignment) => ({ circuitId: assignment.circuitId, wayNumber: assignment.wayNumber }))
        .sort((left, right) => left.wayNumber - right.wayNumber || left.circuitId.localeCompare(right.circuitId));
      issues.push({
        kind: "phase-imbalance-exceeds-threshold",
        boardId,
        heaviestPhase,
        lightestPhase,
        imbalancePercent: largestImbalancePercent,
        thresholdPercent: threshold.value,
        thresholdSourceReference: threshold.sourceReference,
        wayReferences,
      });
    }

    return {
      boardId,
      circuitIds: board.circuitIds,
      connectedKw: board.connectedKw,
      demandKw: board.demandKw,
      phaseConnectedKw,
      phaseBalance,
    };
  });
  return {
    status: "draft-unverified" as const,
    estimateLabel: ELECTRICAL_ESTIMATE_LABEL,
    scopeRule: ELECTRICAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "electrical-load-schedule-v1" as const,
    boards: boardList,
    connectedKw: boardList.reduce((sum, board) => sum + board.connectedKw, 0),
    demandKw: boardList.every((board) => board.demandKw !== null)
      ? boardList.reduce((sum, board) => sum + board.demandKw!, 0)
      : null,
    reconciled: issues.length === 0,
    issues,
  };
}
