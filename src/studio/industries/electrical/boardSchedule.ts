import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";

const text = z.string().trim().min(1);
const shortText = z.string().trim().max(200);

export const ELECTRICAL_PHASES = ["L1", "L2", "L3"] as const;
export const CIRCUIT_PHASES = [...ELECTRICAL_PHASES, "3-phase", "not stated"] as const;
export const WAY_PHASES = [...ELECTRICAL_PHASES, "not stated"] as const;
export const circuitPhaseSchema = z.enum(CIRCUIT_PHASES);
export const wayPhaseSchema = z.enum(WAY_PHASES);
export type CircuitPhase = typeof CIRCUIT_PHASES[number];
export type WayPhase = typeof WAY_PHASES[number];

const operand = z.object({
  value: z.number().finite().positive().max(Number.MAX_SAFE_INTEGER),
  sourceReference: text,
}).strict();

const boardSchema = z.object({
  boardId: text,
  totalWays: z.number().int().positive().max(1000),
  sourceReference: text,
}).strict();

const assignmentSchema = z.object({
  boardId: text,
  circuitId: text,
  wayNumber: z.number().int().positive(),
  phase: wayPhaseSchema.default("not stated"),
  deviceId: shortText.default(""),
  equipmentRatingA: operand.optional(),
  equipmentRevision: shortText.default(""),
  sourceReference: shortText.default(""),
}).strict();

export const boardScheduleInputSchema = z.object({
  boards: z.array(boardSchema).min(1),
  assignments: z.array(assignmentSchema),
}).strict();

export type BoardScheduleIssue =
  | { kind: "duplicate-board"; boardId: string }
  | { kind: "unknown-board"; boardId: string; circuitId: string }
  | { kind: "way-out-of-range"; boardId: string; circuitId: string; wayNumber: number; totalWays: number }
  | { kind: "way-used-twice"; boardId: string; wayNumber: number; circuitIds: string[] }
  | { kind: "circuit-on-several-ways"; circuitId: string; locations: Array<{ boardId: string; wayNumber: number }> }
  | { kind: "equipment-details-incomplete"; boardId: string; circuitId: string; wayNumber: number };

/**
 * Maps circuits to way numbers on each board and reports spare ways. It sets no minimum
 * spare capacity: that is a project or standard requirement the designer states elsewhere.
 * Ways are counted exactly as supplied; multi-pole devices that occupy several ways must
 * be entered as one assignment per way, which then shows as the same circuit on several ways.
 * Old records default to phase "not stated"; equipment is shown only when all three details
 * (device, cited rating and revision) are supplied together.
 */
export function checkBoardSchedule(input: unknown) {
  const parsed = boardScheduleInputSchema.parse(input);
  const issues: BoardScheduleIssue[] = [];

  const boards = new Map<string, number>();
  for (const board of parsed.boards) {
    if (boards.has(board.boardId)) issues.push({ kind: "duplicate-board", boardId: board.boardId });
    else boards.set(board.boardId, board.totalWays);
  }

  for (const assignment of parsed.assignments) {
    const anyEquipment = assignment.deviceId !== "" || assignment.equipmentRatingA !== undefined || assignment.equipmentRevision !== "";
    const completeEquipment = assignment.deviceId !== "" && assignment.equipmentRatingA !== undefined && assignment.equipmentRevision !== "";
    if (anyEquipment && !completeEquipment) {
      issues.push({ kind: "equipment-details-incomplete", boardId: assignment.boardId, circuitId: assignment.circuitId, wayNumber: assignment.wayNumber });
    }
  }

  const byWay = new Map<string, string[]>();
  const byCircuit = new Map<string, Array<{ boardId: string; wayNumber: number }>>();
  for (const assignment of parsed.assignments) {
    const totalWays = boards.get(assignment.boardId);
    if (totalWays === undefined) {
      issues.push({ kind: "unknown-board", boardId: assignment.boardId, circuitId: assignment.circuitId });
      continue;
    }
    if (assignment.wayNumber > totalWays) {
      issues.push({ kind: "way-out-of-range", boardId: assignment.boardId, circuitId: assignment.circuitId, wayNumber: assignment.wayNumber, totalWays });
      continue;
    }
    const wayKey = assignment.boardId + "\u0000" + assignment.wayNumber;
    byWay.set(wayKey, [...(byWay.get(wayKey) ?? []), assignment.circuitId]);
    byCircuit.set(assignment.circuitId, [...(byCircuit.get(assignment.circuitId) ?? []), { boardId: assignment.boardId, wayNumber: assignment.wayNumber }]);
  }

  for (const [wayKey, circuitIds] of byWay) {
    if (circuitIds.length > 1) {
      const [boardId, way] = wayKey.split("\u0000");
      issues.push({ kind: "way-used-twice", boardId, wayNumber: Number(way), circuitIds });
    }
  }
  for (const [circuitId, locations] of byCircuit) {
    if (locations.length > 1) issues.push({ kind: "circuit-on-several-ways", circuitId, locations });
  }

  const summary = [...boards.entries()].map(([boardId, totalWays]) => {
    const used = new Set<number>();
    for (const [wayKey] of byWay) {
      const [id, way] = wayKey.split("\u0000");
      if (id === boardId) used.add(Number(way));
    }
    const spareWayNumbers: number[] = [];
    for (let way = 1; way <= totalWays; way += 1) if (!used.has(way)) spareWayNumbers.push(way);
    return { boardId, totalWays, usedWays: used.size, spareWays: spareWayNumbers.length, spareWayNumbers };
  });

  return {
    status: "draft-unverified" as const,
    estimateLabel: ELECTRICAL_ESTIMATE_LABEL,
    scopeRule: ELECTRICAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "electrical-board-schedule-v1" as const,
    boards: summary,
    assignments: parsed.assignments,
    consistent: issues.length === 0,
    issues,
  };
}
