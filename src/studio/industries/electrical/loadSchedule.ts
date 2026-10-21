import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";

const text = z.string().trim().min(1);
const operand = (max: number) => z.object({
  value: z.number().finite().positive().max(max),
  sourceReference: text,
}).strict();

const loadSchema = z.object({
  circuitId: text,
  boardId: text,
  connectedKw: operand(Number.MAX_SAFE_INTEGER),
  // Supplied by the designer from a cited basis; never defaulted here. 1 means no diversity.
  diversityFactor: operand(1).optional(),
}).strict();

const declaredTotalSchema = z.object({
  boardId: text,
  connectedKw: operand(Number.MAX_SAFE_INTEGER),
}).strict();

export const loadScheduleInputSchema = z.object({
  loads: z.array(loadSchema).min(1),
  declaredBoardTotals: z.array(declaredTotalSchema).default([]),
}).strict();

export type LoadScheduleIssue =
  | { kind: "duplicate-circuit"; circuitId: string }
  | { kind: "declared-total-mismatch"; boardId: string; declaredKw: number; computedKw: number }
  | { kind: "declared-total-unknown-board"; boardId: string }
  | { kind: "duplicate-declared-total"; boardId: string };

const TOLERANCE_KW = 1e-9;

/**
 * Sums connected load per board and compares it with totals declared on a schedule.
 * Demand is connected × diversity only where every load on the board has a supplied
 * factor; otherwise it stays null, so a missing factor never reads as zero demand.
 * Nothing is rounded here: a caller that rounds demand must round up, never down.
 */
export function calculateLoadScheduleDraft(input: unknown) {
  const parsed = loadScheduleInputSchema.parse(input);
  const issues: LoadScheduleIssue[] = [];

  const seen = new Set<string>();
  const boards = new Map<string, { circuitIds: string[]; connectedKw: number; demandKw: number | null }>();
  for (const load of parsed.loads) {
    if (seen.has(load.circuitId)) {
      issues.push({ kind: "duplicate-circuit", circuitId: load.circuitId });
      continue;
    }
    seen.add(load.circuitId);
    const board = boards.get(load.boardId) ?? { circuitIds: [], connectedKw: 0, demandKw: 0 };
    board.circuitIds.push(load.circuitId);
    board.connectedKw += load.connectedKw.value;
    board.demandKw = board.demandKw !== null && load.diversityFactor
      ? board.demandKw + load.connectedKw.value * load.diversityFactor.value
      : null;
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

  const boardList = [...boards.entries()].map(([boardId, board]) => ({ boardId, ...board }));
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
