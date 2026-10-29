import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";
import { circuitPhaseSchema, ELECTRICAL_PHASES, wayPhaseSchema, type CircuitPhase, type WayPhase } from "./boardSchedule.ts";

const text = z.string().trim().min(1);
const operand = (max = Number.MAX_SAFE_INTEGER) => z.object({
  value: z.number().finite().positive().max(max),
  sourceReference: text,
}).strict();
const diversityFactorOperand = z.object({
  value: z.number().finite().min(0).max(1),
  sourceReference: text,
}).strict();
const nonnegativeOperand = (max = Number.MAX_SAFE_INTEGER) => z.object({
  value: z.number().finite().min(0).max(max),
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
  diversityFactor: diversityFactorOperand.optional(),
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

const boardFeedSchema = z.object({
  boardId: text,
  feedType: z.enum(["not stated", "supply", "board"]),
  feedFromBoardId: z.string().trim().max(200),
  diversityFactor: diversityFactorOperand.optional(),
  submainDropV: nonnegativeOperand().optional(),
}).strict();

/** Feed links are optional. When supplied, they must describe a tree over the listed boards. */
export const electricalBoardFeedsSchema = z.array(boardFeedSchema).max(100).superRefine((feeds, context) => {
  const byId = new Map<string, number>();
  feeds.forEach((feed, index) => {
    if (byId.has(feed.boardId)) {
      context.addIssue({ code: "custom", path: [index, "boardId"], message: `Board ${feed.boardId} is listed more than once in the feed records.` });
    } else {
      byId.set(feed.boardId, index);
    }
  });

  feeds.forEach((feed, index) => {
    if (feed.feedType === "board") {
      if (feed.feedFromBoardId === "") {
        context.addIssue({ code: "custom", path: [index, "feedFromBoardId"], message: `Board ${feed.boardId} feed from: choose a listed board.` });
      } else if (feed.feedFromBoardId === feed.boardId) {
        context.addIssue({ code: "custom", path: [index, "feedFromBoardId"], message: `Board ${feed.boardId} cannot be fed from itself.` });
      } else if (!byId.has(feed.feedFromBoardId)) {
        context.addIssue({ code: "custom", path: [index, "feedFromBoardId"], message: `Board ${feed.boardId} feed from: ${feed.feedFromBoardId} is not in the listed boards.` });
      }
    } else {
      if (feed.feedFromBoardId !== "") {
        context.addIssue({ code: "custom", path: [index, "feedFromBoardId"], message: `Board ${feed.boardId}: clear the fed-from board id unless the feed type is board.` });
      }
      if (feed.diversityFactor !== undefined) {
        context.addIssue({ code: "custom", path: [index, "diversityFactor"], message: `Board ${feed.boardId}: feed diversity applies only when fed from another board.` });
      }
      if (feed.submainDropV !== undefined) {
        context.addIssue({ code: "custom", path: [index, "submainDropV"], message: `Board ${feed.boardId}: submain drop applies only when fed from another board.` });
      }
    }
  });

  const state = new Map<string, "visiting" | "done">();
  const path: string[] = [];
  const reportedCycles = new Set<string>();
  const visit = (boardId: string) => {
    if (state.get(boardId) === "done") return;
    if (state.get(boardId) === "visiting") {
      const start = path.indexOf(boardId);
      const cycle = [...path.slice(start), boardId];
      const signature = [...new Set(cycle)].sort().join("\u0000");
      if (!reportedCycles.has(signature)) {
        reportedCycles.add(signature);
        context.addIssue({ code: "custom", path: [], message: `Board feed cycle includes ${[...new Set(cycle)].join(", ")}.` });
      }
      return;
    }
    const feed = feeds[byId.get(boardId) ?? -1];
    if (!feed) return;
    state.set(boardId, "visiting");
    path.push(boardId);
    if (feed.feedType === "board" && byId.has(feed.feedFromBoardId)) visit(feed.feedFromBoardId);
    path.pop();
    state.set(boardId, "done");
  };
  for (const boardId of byId.keys()) visit(boardId);
});

export type ElectricalBoardFeed = z.infer<typeof boardFeedSchema>;

export const loadScheduleInputSchema = z.object({
  loads: z.array(loadSchema).min(1),
  declaredBoardTotals: z.array(declaredTotalSchema).default([]),
  phaseBalanceThresholds: z.array(phaseBalanceThresholdSchema).default([]),
  wayAssignments: z.array(wayAssignmentSchema).default([]),
  boardFeeds: electricalBoardFeedsSchema.default([]),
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
  for (const feed of parsed.boardFeeds) boards.set(feed.boardId, emptyBoardTotals());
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

  const feedByBoard = new Map(parsed.boardFeeds.map((feed) => [feed.boardId, feed]));
  const childrenByBoard = new Map<string, ElectricalBoardFeed[]>();
  for (const feed of parsed.boardFeeds) {
    if (feed.feedType !== "board") continue;
    const siblings = childrenByBoard.get(feed.feedFromBoardId) ?? [];
    siblings.push(feed);
    childrenByBoard.set(feed.feedFromBoardId, siblings);
  }

  type Rollup = {
    connectedKw: number;
    demandKw: number | null;
    circuitIds: string[];
    phaseConnectedKw: Record<ElectricalPhase, number>;
    phaseCircuitIds: Record<ElectricalPhase, string[]>;
    phaseComplete: boolean;
  };
  const rollups = new Map<string, Rollup>();
  const rollup = (boardId: string): Rollup => {
    const cached = rollups.get(boardId);
    if (cached) return cached;
    const direct = boards.get(boardId) ?? emptyBoardTotals();
    let connectedKw = direct.connectedKw;
    let demandKw = direct.demandKw;
    let phaseComplete = direct.phaseComplete;
    const phaseConnectedKw = { ...direct.phaseConnectedKw };
    const phaseCircuitIds = {
      L1: [...direct.phaseCircuitIds.L1],
      L2: [...direct.phaseCircuitIds.L2],
      L3: [...direct.phaseCircuitIds.L3],
    };
    const circuitIds = [...direct.circuitIds];

    for (const childFeed of childrenByBoard.get(boardId) ?? []) {
      const child = rollup(childFeed.boardId);
      connectedKw += child.connectedKw;
      circuitIds.push(...child.circuitIds);
      if (phaseComplete && child.phaseComplete) {
        for (const phase of ELECTRICAL_PHASES) {
          phaseConnectedKw[phase] += child.phaseConnectedKw[phase];
          phaseCircuitIds[phase].push(...child.phaseCircuitIds[phase]);
        }
      } else {
        phaseComplete = false;
      }
      // The factor entered on the child feeder is the typed diversity applied at this board boundary.
      demandKw = demandKw !== null && childFeed.diversityFactor !== undefined
        ? demandKw + child.connectedKw * childFeed.diversityFactor.value
        : null;
    }

    const result = { connectedKw, demandKw, circuitIds: [...new Set(circuitIds)], phaseConnectedKw, phaseCircuitIds, phaseComplete };
    rollups.set(boardId, result);
    return result;
  };

  const phaseAssignments = parsed.wayAssignments;
  const boardList = [...boards.entries()].map(([boardId, direct]) => {
    const total = rollup(boardId);
    const threshold = thresholds.get(boardId);
    let largestImbalancePercent: number | null = null;
    let heaviestPhase: ElectricalPhase | null = null;
    let lightestPhase: ElectricalPhase | null = null;
    const phaseConnectedKw: Record<ElectricalPhase, number | null> = total.phaseComplete
      ? { ...total.phaseConnectedKw }
      : { L1: null, L2: null, L3: null };

    if (total.phaseComplete) {
      const highest = Math.max(...ELECTRICAL_PHASES.map((phase) => total.phaseConnectedKw[phase]));
      const lowest = Math.min(...ELECTRICAL_PHASES.map((phase) => total.phaseConnectedKw[phase]));
      if (highest > 0) {
        const difference = highest - lowest;
        if (difference <= TOLERANCE_KW) {
          largestImbalancePercent = 0;
        } else {
          heaviestPhase = ELECTRICAL_PHASES.find((phase) => total.phaseConnectedKw[phase] === highest)!;
          lightestPhase = ELECTRICAL_PHASES.find((phase) => total.phaseConnectedKw[phase] === lowest)!;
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
      const circuitsOnHeaviestPhase = new Set(total.phaseCircuitIds[heaviestPhase]);
      const wayReferences = phaseAssignments
        .filter((assignment) => assignment.phase === heaviestPhase && circuitsOnHeaviestPhase.has(assignment.circuitId))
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

    const feed = feedByBoard.get(boardId);
    return {
      boardId,
      feedType: feed?.feedType ?? "not stated" as const,
      feedFromBoardId: feed?.feedType === "board" ? feed.feedFromBoardId : null,
      feedDiversityFactor: feed?.diversityFactor?.value ?? null,
      feedDiversitySourceReference: feed?.diversityFactor?.sourceReference ?? null,
      incomingSubmainDropV: feed?.submainDropV?.value ?? null,
      incomingSubmainDropSourceReference: feed?.submainDropV?.sourceReference ?? null,
      circuitIds: direct.circuitIds,
      rolledUpCircuitIds: total.circuitIds,
      directConnectedKw: direct.connectedKw,
      connectedKw: total.connectedKw,
      directDemandKw: direct.demandKw,
      demandKw: total.demandKw,
      directPhaseConnectedKw: direct.phaseComplete ? { ...direct.phaseConnectedKw } : { L1: null, L2: null, L3: null },
      phaseConnectedKw,
      phaseBalance,
    };
  });
  const rootBoards = boardList.filter((board) => board.feedType !== "board");
  const connectedKw = boardList.reduce((sum, board) => sum + board.directConnectedKw, 0);
  const demandKw = rootBoards.every((board) => board.demandKw !== null)
    ? rootBoards.reduce((sum, board) => sum + board.demandKw!, 0)
    : null;
  const totalPhaseConnectedKw = Object.fromEntries(ELECTRICAL_PHASES.map((phase) => {
    const phaseIsKnown = boardList.every((board) => board.directPhaseConnectedKw[phase] !== null);
    return [phase, phaseIsKnown ? boardList.reduce((sum, board) => sum + (board.directPhaseConnectedKw[phase] ?? 0), 0) : null];
  })) as Record<ElectricalPhase, number | null>;
  return {
    status: "draft-unverified" as const,
    estimateLabel: ELECTRICAL_ESTIMATE_LABEL,
    scopeRule: ELECTRICAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "electrical-load-schedule-v1" as const,
    boards: boardList,
    connectedKw,
    demandKw,
    phaseConnectedKw: totalPhaseConnectedKw,
    reconciled: issues.length === 0,
    issues,
  };
}

const electricalLoadCurrentInputSchema = z.object({
  connectedKw: operand(Number.MAX_SAFE_INTEGER),
  nominalVoltageV: operand(),
  phase: circuitPhaseSchema,
  powerFactor: operand(1),
}).strict().superRefine((input, context) => {
  if (input.phase === "not stated") {
    context.addIssue({ code: "custom", path: ["phase"], message: "State whether the scheduled load is single phase or 3-phase before calculating a current." });
  }
});

/** Calculates an editable current starting value from only sourced schedule inputs and a typed power factor. */
export function estimateElectricalLoadCurrent(input: unknown) {
  const parsed = electricalLoadCurrentInputSchema.parse(input);
  const phaseMultiplier = parsed.phase === "3-phase" ? Math.sqrt(3) : 1;
  const currentA = (parsed.connectedKw.value * 1000) / (phaseMultiplier * parsed.nominalVoltageV.value * parsed.powerFactor.value);
  if (!Number.isFinite(currentA) || !(currentA > 0)) throw Error("The calculated current is outside the supported numeric range.");
  return {
    currentA,
    phase: parsed.phase,
    formula: parsed.phase === "3-phase"
      ? "connected kW × 1000 ÷ (sqrt(3) × nominal voltage × typed power factor)"
      : "connected kW × 1000 ÷ (nominal voltage × typed power factor)",
    inputs: parsed,
    status: "calculated-not-verified" as const,
  };
}
