import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";

const text = z.string().trim().min(1);

export const circuitBoardJoinInputSchema = z.object({
  circuits: z.array(z.object({ id: text, boardId: text }).strict()).min(1),
  assignments: z.array(z.object({ boardId: text, circuitId: text, wayNumber: z.number().int().positive() }).strict()),
}).strict();

export type CircuitBoardJoinIssue =
  | { kind: "assigned-circuit-not-in-registry"; circuitId: string; boardId: string; wayNumber: number }
  | { kind: "assigned-to-other-board"; circuitId: string; registryBoardId: string; assignedBoardId: string; wayNumber: number }
  | { kind: "circuit-has-no-way"; circuitId: string; boardId: string };

/**
 * Joins the circuit registry (which board owns each circuit) to a board schedule's way
 * assignments. Way ranges and clashes are checked by `checkBoardSchedule`; this only checks
 * that the two records name the same circuits on the same boards. A circuit with several
 * assignments is checked per assignment, so multi-pole devices entered one way each pass.
 */
export function joinCircuitsToBoards(input: unknown) {
  const parsed = circuitBoardJoinInputSchema.parse(input);
  const issues: CircuitBoardJoinIssue[] = [];

  const registry = new Map<string, string>();
  for (const circuit of parsed.circuits) if (!registry.has(circuit.id)) registry.set(circuit.id, circuit.boardId);

  const assigned = new Set<string>();
  for (const assignment of parsed.assignments) {
    const registryBoardId = registry.get(assignment.circuitId);
    if (registryBoardId === undefined) {
      issues.push({ kind: "assigned-circuit-not-in-registry", circuitId: assignment.circuitId, boardId: assignment.boardId, wayNumber: assignment.wayNumber });
      continue;
    }
    assigned.add(assignment.circuitId);
    if (registryBoardId !== assignment.boardId) {
      issues.push({ kind: "assigned-to-other-board", circuitId: assignment.circuitId, registryBoardId, assignedBoardId: assignment.boardId, wayNumber: assignment.wayNumber });
    }
  }
  for (const [circuitId, boardId] of registry) {
    if (!assigned.has(circuitId)) issues.push({ kind: "circuit-has-no-way", circuitId, boardId });
  }

  return {
    status: "draft-unverified" as const,
    estimateLabel: ELECTRICAL_ESTIMATE_LABEL,
    scopeRule: ELECTRICAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "electrical-circuit-board-join-v1" as const,
    consistent: issues.length === 0,
    issues,
  };
}
