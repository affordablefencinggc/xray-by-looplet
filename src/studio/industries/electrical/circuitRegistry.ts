import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";

const text = z.string().trim().min(1);

const circuitSchema = z.object({
  id: text,
  boardId: text,
  description: text,
  sourceReference: text,
}).strict();

// A drawing or schedule mentions a circuit by id and says which board it believes owns it.
const referenceSchema = z.object({
  circuitId: text,
  boardId: text,
  sourceReference: z.string().trim().max(500).optional(),
}).strict();

const documentSchema = z.object({
  documentId: text,
  revision: text,
  references: z.array(referenceSchema),
}).strict();

export const circuitRegistryInputSchema = z.object({
  circuits: z.array(circuitSchema).min(1),
  drawings: z.array(documentSchema),
  schedules: z.array(documentSchema),
}).strict();

export type CircuitRegistryInput = z.infer<typeof circuitRegistryInputSchema>;

export type CircuitIdentityIssue =
  | { kind: "duplicate-circuit-id"; circuitId: string }
  | { kind: "duplicate-reference"; documentId: string; circuitId: string }
  | { kind: "unknown-circuit"; documentId: string; circuitId: string; sourceReference?: string }
  | { kind: "board-mismatch"; documentId: string; circuitId: string; registryBoardId: string; documentBoardId: string }
  | { kind: "not-on-any-drawing"; circuitId: string }
  | { kind: "not-on-any-schedule"; circuitId: string };

/**
 * Compares circuit identity across the registry, drawings and schedules. Ids are matched
 * exactly (after trimming); "C1" and "c1" are different circuits and are reported, not merged.
 * This only finds disagreement between supplied records; it cannot say a circuit is correct.
 */
export function checkCircuitIdentity(input: unknown) {
  const parsed = circuitRegistryInputSchema.parse(input);
  const issues: CircuitIdentityIssue[] = [];

  const registry = new Map<string, string>();
  for (const circuit of parsed.circuits) {
    if (registry.has(circuit.id)) issues.push({ kind: "duplicate-circuit-id", circuitId: circuit.id });
    else registry.set(circuit.id, circuit.boardId);
  }

  const onDrawing = new Set<string>();
  const onSchedule = new Set<string>();
  const scan = (documents: CircuitRegistryInput["drawings"], seen: Set<string>) => {
    for (const document of documents) {
      const mentioned = new Set<string>();
      for (const reference of document.references) {
        if (mentioned.has(reference.circuitId)) {
          issues.push({ kind: "duplicate-reference", documentId: document.documentId, circuitId: reference.circuitId });
          continue;
        }
        mentioned.add(reference.circuitId);
        const registryBoardId = registry.get(reference.circuitId);
        if (registryBoardId === undefined) {
          issues.push({
            kind: "unknown-circuit",
            documentId: document.documentId,
            circuitId: reference.circuitId,
            ...(reference.sourceReference ? { sourceReference: reference.sourceReference } : {}),
          });
          continue;
        }
        seen.add(reference.circuitId);
        if (registryBoardId !== reference.boardId) {
          issues.push({
            kind: "board-mismatch",
            documentId: document.documentId,
            circuitId: reference.circuitId,
            registryBoardId,
            documentBoardId: reference.boardId,
          });
        }
      }
    }
  };
  scan(parsed.drawings, onDrawing);
  scan(parsed.schedules, onSchedule);

  const comparisonAvailable = parsed.drawings.length > 0 || parsed.schedules.length > 0;
  if (comparisonAvailable) {
    for (const circuitId of registry.keys()) {
      if (!onDrawing.has(circuitId)) issues.push({ kind: "not-on-any-drawing", circuitId });
      if (!onSchedule.has(circuitId)) issues.push({ kind: "not-on-any-schedule", circuitId });
    }
  }

  return {
    status: "draft-unverified" as const,
    estimateLabel: ELECTRICAL_ESTIMATE_LABEL,
    scopeRule: ELECTRICAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "electrical-circuit-identity-v1" as const,
    circuitCount: registry.size,
    comparisonAvailable,
    consistent: comparisonAvailable && issues.length === 0,
    issues,
  };
}
