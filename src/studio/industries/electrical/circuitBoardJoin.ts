import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";
import { circuitPhaseSchema, wayPhaseSchema, type CircuitPhase, type WayPhase } from "./boardSchedule.ts";

const text = z.string().trim().min(1);

const circuitSchema = z.object({ id: text, boardId: text, phase: circuitPhaseSchema.default("not stated") }).strict();
const assignmentSchema = z.object({
  boardId: text,
  circuitId: text,
  wayNumber: z.number().int().positive(),
  phase: wayPhaseSchema.default("not stated"),
}).strict();

export const circuitBoardJoinInputSchema = z.object({
  circuits: z.array(circuitSchema).min(1),
  assignments: z.array(assignmentSchema),
}).strict();

export type CircuitBoardJoinIssue =
  | { kind: "assigned-circuit-not-in-registry"; circuitId: string; boardId: string; wayNumber: number }
  | { kind: "assigned-to-other-board"; circuitId: string; registryBoardId: string; assignedBoardId: string; wayNumber: number }
  | { kind: "circuit-has-no-way"; circuitId: string; boardId: string }
  | { kind: "way-phase-mismatch"; circuitId: string; boardId: string; wayNumber: number; circuitPhase: "L1" | "L2" | "L3"; wayPhase: "L1" | "L2" | "L3" }
  | { kind: "three-phase-way-missing"; circuitId: string; boardId: string; missingPhase: "L1" | "L2" | "L3" };

export type CircuitBoardJoinPhaseUnknown = {
  circuitId: string;
  boardId: string;
  wayNumber: number;
  circuitPhase: CircuitPhase;
  wayPhase: WayPhase;
};

export function phaseUnknownSentence(unknown: CircuitBoardJoinPhaseUnknown): string {
  const sentence = "Phase comparison for circuit " + unknown.circuitId + " at board " + unknown.boardId +
    " way " + unknown.wayNumber + " could not be checked: circuit phase " + unknown.circuitPhase +
    ", way phase " + unknown.wayPhase + ".";
  if (unknown.circuitPhase !== "3-phase" || unknown.wayPhase !== "not stated") return sentence;
  return sentence + " For a 3-phase circuit, record three ways, one each for L1, L2 and L3. The supplied records do not show which arrangement applies, so this tool cannot tell.";
}

/**
 * Joins circuit ownership and declared circuit phases to board way assignments. Way ranges and
 * clashes are checked by checkBoardSchedule. A missing phase remains unknown; it is never guessed.
 * A three-phase circuit is represented by one way assigned to each of L1, L2 and L3.
 */
export function joinCircuitsToBoards(input: unknown) {
  const parsed = circuitBoardJoinInputSchema.parse(input);
  const issues: CircuitBoardJoinIssue[] = [];

  const registry = new Map<string, { boardId: string; phase: CircuitPhase }>();
  for (const circuit of parsed.circuits) {
    if (!registry.has(circuit.id)) registry.set(circuit.id, { boardId: circuit.boardId, phase: circuit.phase });
  }

  const assigned = new Set<string>();
  const phasesByCircuit = new Map<string, WayPhase[]>();
  const phaseUnknowns: CircuitBoardJoinPhaseUnknown[] = [];
  let phaseReconciled: boolean | null = true;
  let phaseMismatchFound = false;
  const noteUnknown = () => { if (!phaseMismatchFound) phaseReconciled = null; };

  for (const assignment of parsed.assignments) {
    const circuit = registry.get(assignment.circuitId);
    if (!circuit) {
      issues.push({ kind: "assigned-circuit-not-in-registry", circuitId: assignment.circuitId, boardId: assignment.boardId, wayNumber: assignment.wayNumber });
      continue;
    }
    assigned.add(assignment.circuitId);
    if (circuit.boardId !== assignment.boardId) {
      issues.push({ kind: "assigned-to-other-board", circuitId: assignment.circuitId, registryBoardId: circuit.boardId, assignedBoardId: assignment.boardId, wayNumber: assignment.wayNumber });
    }
    phasesByCircuit.set(assignment.circuitId, [...(phasesByCircuit.get(assignment.circuitId) ?? []), assignment.phase]);
    if (circuit.phase === "not stated" || assignment.phase === "not stated") {
      phaseUnknowns.push({
        circuitId: assignment.circuitId,
        boardId: assignment.boardId,
        wayNumber: assignment.wayNumber,
        circuitPhase: circuit.phase,
        wayPhase: assignment.phase,
      });
      noteUnknown();
      continue;
    }
    if (circuit.phase === "3-phase") continue;
    if (circuit.phase !== assignment.phase) {
      issues.push({
        kind: "way-phase-mismatch",
        circuitId: assignment.circuitId,
        boardId: assignment.boardId,
        wayNumber: assignment.wayNumber,
        circuitPhase: circuit.phase,
        wayPhase: assignment.phase,
      });
      phaseMismatchFound = true;
      phaseReconciled = false;
    }
  }

  for (const [circuitId, circuit] of registry) {
    if (!assigned.has(circuitId)) {
      issues.push({ kind: "circuit-has-no-way", circuitId, boardId: circuit.boardId });
      noteUnknown();
      // One omission is one finding: with no way at all there is nothing to compare, so the per-phase check below is not run for this circuit.
      continue;
    }
    if (circuit.phase === "not stated") {
      noteUnknown();
      continue;
    }
    if (circuit.phase !== "3-phase") continue;
    const wayPhases = phasesByCircuit.get(circuitId) ?? [];
    if (wayPhases.includes("not stated")) {
      noteUnknown();
      continue;
    }
    const present = new Set(wayPhases);
    for (const phase of ["L1", "L2", "L3"] as const) {
      if (!present.has(phase)) {
        issues.push({ kind: "three-phase-way-missing", circuitId, boardId: circuit.boardId, missingPhase: phase });
        phaseMismatchFound = true;
        phaseReconciled = false;
      }
    }
  }

  return {
    status: "draft-unverified" as const,
    estimateLabel: ELECTRICAL_ESTIMATE_LABEL,
    scopeRule: ELECTRICAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "electrical-circuit-board-join-v1" as const,
    consistent: issues.length === 0,
    phaseReconciled,
    phaseUnknowns,
    issues,
  };
}
