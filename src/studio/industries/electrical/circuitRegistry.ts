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

const aliasSchema = z.object({
  documentId: text,
  aliasId: text,
  circuitId: text,
  sourceReference: text,
}).strict();

export const circuitRegistryInputSchema = z.object({
  circuits: z.array(circuitSchema).min(1),
  drawings: z.array(documentSchema),
  schedules: z.array(documentSchema),
  aliases: z.array(aliasSchema).max(2000).default([]),
}).strict();

export type CircuitRegistryInput = z.infer<typeof circuitRegistryInputSchema>;

export type CircuitIdentityIssue =
  | { kind: "duplicate-circuit-id"; circuitId: string }
  | { kind: "duplicate-reference"; documentId: string; circuitId: string }
  | { kind: "duplicate-alias"; documentId: string; aliasId: string }
  | { kind: "unknown-alias-document"; documentId: string; aliasId: string }
  | { kind: "unknown-alias-circuit"; documentId: string; aliasId: string; circuitId: string }
  | { kind: "alias-collides-with-circuit"; documentId: string; aliasId: string; circuitId: string; registeredCircuitId: string }
  | { kind: "unknown-circuit"; documentId: string; circuitId: string; sourceReference?: string }
  | { kind: "board-mismatch"; documentId: string; circuitId: string; registryBoardId: string; documentBoardId: string }
  | { kind: "not-on-any-drawing"; circuitId: string }
  | { kind: "not-on-any-schedule"; circuitId: string };

/**
 * Compares circuit identity across the registry, drawings and schedules. Ids are matched
 * exactly (after trimming); "C1" and "c1" are different circuits. A supplied alias maps
 * one alternate id in one listed document to one listed circuit, but never changes the source
 * mention. This only finds disagreement between supplied records; it cannot say a circuit is correct.
 */
export function checkCircuitIdentity(input: unknown) {
  const parsed = circuitRegistryInputSchema.parse(input);
  const issues: CircuitIdentityIssue[] = [];

  const registry = new Map<string, string>();
  for (const circuit of parsed.circuits) {
    if (registry.has(circuit.id)) issues.push({ kind: "duplicate-circuit-id", circuitId: circuit.id });
    else registry.set(circuit.id, circuit.boardId);
  }

  const listedDocumentIds = new Set([...parsed.drawings, ...parsed.schedules].map(document => document.documentId));
  const aliasKey = (documentId: string, aliasId: string) => JSON.stringify([documentId, aliasId]);
  const aliasCounts = new Map<string, number>();
  for (const alias of parsed.aliases) {
    const key = aliasKey(alias.documentId, alias.aliasId);
    aliasCounts.set(key, (aliasCounts.get(key) ?? 0) + 1);
  }
  const reportedDuplicateAliases = new Set<string>();
  const aliasToCircuit = new Map<string, string>();
  for (const alias of parsed.aliases) {
    const key = aliasKey(alias.documentId, alias.aliasId);
    if (!listedDocumentIds.has(alias.documentId)) {
      issues.push({ kind: "unknown-alias-document", documentId: alias.documentId, aliasId: alias.aliasId });
      continue;
    }
    if ((aliasCounts.get(key) ?? 0) > 1) {
      if (!reportedDuplicateAliases.has(key)) {
        issues.push({ kind: "duplicate-alias", documentId: alias.documentId, aliasId: alias.aliasId });
        reportedDuplicateAliases.add(key);
      }
      continue;
    }
    if (registry.has(alias.aliasId)) {
      issues.push({ kind: "alias-collides-with-circuit", documentId: alias.documentId, aliasId: alias.aliasId, circuitId: alias.circuitId, registeredCircuitId: alias.aliasId });
      continue;
    }
    if (!registry.has(alias.circuitId)) {
      issues.push({ kind: "unknown-alias-circuit", documentId: alias.documentId, aliasId: alias.aliasId, circuitId: alias.circuitId });
      continue;
    }
    aliasToCircuit.set(key, alias.circuitId);
  }

  const onDrawing = new Set<string>();
  const onSchedule = new Set<string>();
  const scan = (documents: CircuitRegistryInput["drawings"], seen: Set<string>) => {
    for (const document of documents) {
      const mentioned = new Set<string>();
      for (const reference of document.references) {
        const matchedCircuitId = aliasToCircuit.get(aliasKey(document.documentId, reference.circuitId)) ?? reference.circuitId;
        if (mentioned.has(matchedCircuitId)) {
          issues.push({ kind: "duplicate-reference", documentId: document.documentId, circuitId: reference.circuitId });
          continue;
        }
        mentioned.add(matchedCircuitId);
        const registryBoardId = registry.get(matchedCircuitId);
        if (registryBoardId === undefined) {
          issues.push({
            kind: "unknown-circuit",
            documentId: document.documentId,
            circuitId: reference.circuitId,
            ...(reference.sourceReference ? { sourceReference: reference.sourceReference } : {}),
          });
          continue;
        }
        seen.add(matchedCircuitId);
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
    ruleset: "electrical-circuit-identity-v2" as const,
    aliasMappings: parsed.aliases.map(alias => ({ ...alias })),
    circuitCount: registry.size,
    comparisonAvailable,
    consistent: comparisonAvailable && issues.length === 0,
    issues,
  };
}
