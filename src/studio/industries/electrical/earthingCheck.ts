import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";

const text = z.string().trim().min(1);
const operand = z.object({
  value: z.number().finite().positive().max(Number.MAX_SAFE_INTEGER),
  sourceReference: text,
}).strict();
const nonnegativeOperand = z.object({
  value: z.number().finite().nonnegative().max(Number.MAX_SAFE_INTEGER),
  sourceReference: text,
}).strict();
const criteriaDocumentSchema = z.object({
  documentId: text.max(200),
  title: text.max(300),
  revision: text.max(100),
  sourceReference: text.max(500),
  reviewStatus: z.enum(["reviewed", "not-reviewed"]),
  reviewerReference: text.max(200).optional(),
  reviewedOn: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
}).strict();

const circuitSchema = z.object({
  circuitId: text,
  conductorId: text.optional(),
  criteriaDocumentId: text.optional(),
  // Cross-section of the circuit's protective conductor in mm2, as installed or designed. Absent means none recorded.
  protectiveConductorMm2: operand.optional(),
  // The minimum the designer requires for this circuit, from the designer's own cited basis.
  requiredMinimumMm2: operand,
}).strict();

const electrodeSchema = z.object({
  electrodeId: text,
  criteriaDocumentId: text.optional(),
  // Earth resistance in ohms: a design value or a measured one, with its source. The limit is the designer's.
  resistanceOhm: operand,
  limitOhm: operand,
}).strict();

const testPointSchema = z.object({
  testPointId: text,
  location: text,
  conductorId: text,
  criteriaDocumentId: text.optional(),
  expectedValue: nonnegativeOperand,
  unit: text,
}).strict();

export const earthingInputSchema = z.object({
  criteriaDocuments: z.array(criteriaDocumentSchema).default([]),
  circuits: z.array(circuitSchema),
  electrodes: z.array(electrodeSchema),
  testPoints: z.array(testPointSchema).default([]),
  // Items the designer says must be bonded, and the items recorded as bonded.
  requiredBonds: z.array(text),
  recordedBonds: z.array(text),
}).strict();

export type EarthingIssue =
  | { kind: "duplicate-circuit-id"; circuitId: string }
  | { kind: "duplicate-conductor-id"; conductorId: string }
  | { kind: "duplicate-electrode-id"; electrodeId: string }
  | { kind: "duplicate-criteria-document-id"; documentId: string }
  | { kind: "duplicate-test-point-id"; testPointId: string }
  | { kind: "test-point-conductor-not-found"; testPointId: string; conductorId: string }
  | { kind: "criteria-document-not-linked"; targetKind: "conductor" | "electrode" | "test point"; targetId: string }
  | { kind: "criteria-document-not-found"; targetKind: "conductor" | "electrode" | "test point"; targetId: string; documentId: string }
  | { kind: "criteria-document-not-user-reported-reviewed"; targetKind: "conductor" | "electrode" | "test point"; targetId: string; documentId: string }
  | { kind: "criteria-document-review-details-incomplete"; targetKind: "conductor" | "electrode" | "test point"; targetId: string; documentId: string }
  | { kind: "no-protective-conductor-recorded"; circuitId: string }
  | { kind: "protective-conductor-below-minimum"; circuitId: string; mm2: number; requiredMinimumMm2: number }
  | { kind: "electrode-resistance-above-limit"; electrodeId: string; resistanceOhm: number; limitOhm: number }
  | { kind: "required-bond-not-recorded"; item: string }
  | { kind: "recorded-bond-not-required"; item: string }
  | { kind: "duplicate-required-bond"; item: string }
  | { kind: "duplicate-recorded-bond"; item: string };

/**
 * Compares supplied earthing figures with the limits the designer supplies: protective conductor
 * cross-section against the stated minimum (equal is adequate; none recorded is reported, never taken as
 * zero or as adequate), electrode resistance against the stated limit (equal is within it), and the list of
 * bonded items against the list the designer says must be bonded. Conductor, electrode-limit and test-point
 * criteria must link to a supplied design-document record that the user reports as reviewed. This does not
 * read the document or verify the review. It records test-point criteria against named conductors without
 * recording or judging a measured result. Bond names match as exact text.
 * It selects no conductor, calculates no fault current or soil resistivity, and designs no lightning
 * protection; passing is not compliance with any standard.
 */
export function checkEarthingDraft(input: unknown) {
  const parsed = earthingInputSchema.parse(input);
  const issues: EarthingIssue[] = [];

  const criteriaDocuments = new Map<string, typeof parsed.criteriaDocuments[number]>();
  for (const document of parsed.criteriaDocuments) {
    if (criteriaDocuments.has(document.documentId)) {
      issues.push({ kind: "duplicate-criteria-document-id", documentId: document.documentId });
      continue;
    }
    criteriaDocuments.set(document.documentId, document);
  }
  const criteriaLinks: Array<{
    targetKind: "conductor" | "electrode" | "test point";
    targetId: string;
    relatedId: string | null;
    documentId: string | null;
    title: string | null;
    revision: string | null;
    sourceReference: string | null;
    reviewStatus: "reviewed" | "not-reviewed" | null;
  }> = [];
  function linkCriteria(
    targetKind: "conductor" | "electrode" | "test point",
    targetId: string,
    relatedId: string | null,
    documentId: string | undefined,
  ) {
    if (!documentId) {
      issues.push({ kind: "criteria-document-not-linked", targetKind, targetId });
      criteriaLinks.push({ targetKind, targetId, relatedId, documentId: null, title: null, revision: null, sourceReference: null, reviewStatus: null });
      return;
    }
    const document = criteriaDocuments.get(documentId);
    if (!document) {
      issues.push({ kind: "criteria-document-not-found", targetKind, targetId, documentId });
      criteriaLinks.push({ targetKind, targetId, relatedId, documentId, title: null, revision: null, sourceReference: null, reviewStatus: null });
      return;
    }
    if (document.reviewStatus !== "reviewed") {
      issues.push({ kind: "criteria-document-not-user-reported-reviewed", targetKind, targetId, documentId });
    } else if (!document.reviewerReference || !document.reviewedOn) {
      issues.push({ kind: "criteria-document-review-details-incomplete", targetKind, targetId, documentId });
    }
    criteriaLinks.push({
      targetKind,
      targetId,
      relatedId,
      documentId,
      title: document.title,
      revision: document.revision,
      sourceReference: document.sourceReference,
      reviewStatus: document.reviewStatus,
    });
  }

  const circuitIds = new Set<string>();
  const conductorIds = new Set<string>();
  for (const circuit of parsed.circuits) {
    if (circuitIds.has(circuit.circuitId)) {
      issues.push({ kind: "duplicate-circuit-id", circuitId: circuit.circuitId });
      continue;
    }
    circuitIds.add(circuit.circuitId);
    linkCriteria("conductor", circuit.circuitId, circuit.conductorId ?? null, circuit.criteriaDocumentId);
    if (circuit.conductorId) {
      if (conductorIds.has(circuit.conductorId)) issues.push({ kind: "duplicate-conductor-id", conductorId: circuit.conductorId });
      else conductorIds.add(circuit.conductorId);
    }
    if (!circuit.protectiveConductorMm2) {
      issues.push({ kind: "no-protective-conductor-recorded", circuitId: circuit.circuitId });
    } else if (circuit.protectiveConductorMm2.value < circuit.requiredMinimumMm2.value) {
      issues.push({ kind: "protective-conductor-below-minimum", circuitId: circuit.circuitId, mm2: circuit.protectiveConductorMm2.value, requiredMinimumMm2: circuit.requiredMinimumMm2.value });
    }
  }

  const electrodeIds = new Set<string>();
  for (const electrode of parsed.electrodes) {
    if (electrodeIds.has(electrode.electrodeId)) {
      issues.push({ kind: "duplicate-electrode-id", electrodeId: electrode.electrodeId });
      continue;
    }
    electrodeIds.add(electrode.electrodeId);
    linkCriteria("electrode", electrode.electrodeId, null, electrode.criteriaDocumentId);
    if (electrode.resistanceOhm.value > electrode.limitOhm.value) {
      issues.push({ kind: "electrode-resistance-above-limit", electrodeId: electrode.electrodeId, resistanceOhm: electrode.resistanceOhm.value, limitOhm: electrode.limitOhm.value });
    }
  }

  const testPointIds = new Set<string>();
  for (const point of parsed.testPoints) {
    if (testPointIds.has(point.testPointId)) issues.push({ kind: "duplicate-test-point-id", testPointId: point.testPointId });
    else testPointIds.add(point.testPointId);
    if (!conductorIds.has(point.conductorId)) {
      issues.push({ kind: "test-point-conductor-not-found", testPointId: point.testPointId, conductorId: point.conductorId });
    }
    linkCriteria("test point", point.testPointId, point.conductorId, point.criteriaDocumentId);
  }

  const required = new Set<string>();
  for (const item of parsed.requiredBonds) {
    if (required.has(item)) issues.push({ kind: "duplicate-required-bond", item });
    required.add(item);
  }
  const recorded = new Set<string>();
  for (const item of parsed.recordedBonds) {
    if (recorded.has(item)) issues.push({ kind: "duplicate-recorded-bond", item });
    recorded.add(item);
  }
  for (const item of required) if (!recorded.has(item)) issues.push({ kind: "required-bond-not-recorded", item });
  for (const item of recorded) if (!required.has(item)) issues.push({ kind: "recorded-bond-not-required", item });

  return {
    status: "draft-unverified" as const,
    estimateLabel: ELECTRICAL_ESTIMATE_LABEL,
    scopeRule: ELECTRICAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "electrical-earthing-comparison-v1" as const,
    consistent: issues.length === 0,
    issues,
    testPoints: parsed.testPoints,
    testPointCount: parsed.testPoints.length,
    exclusions: ["test-point measurements", "conductor selection", "fault current and touch voltage", "soil resistivity", "lightning protection design", "earth fault loop impedance"] as const,
    criteriaDocuments: parsed.criteriaDocuments,
    criteriaLinks,
  };
}
