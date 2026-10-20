import { z } from "zod";

const text = z.string().max(1000);
const identifier = z.string().min(1).max(200);
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
const timestamp = z.string().datetime({ offset: true });

const excavationScope = z.enum([
  "not-recorded",
  "cut-fill",
  "foundation-excavation",
  "cut-fill-and-foundation",
]);

/**
 * Keep review output bounded even when a project contains many independently
 * unresolved records. The final no-inference statement is always retained;
 * when the display limit is reached the preceding entry states exactly how
 * many findings could not be listed individually.
 */
const MAX_REVIEW_FINDINGS = 500;
const NO_INFERENCE_HOLD_FINDING = "This hold-only review does not infer geometry, quantities, clearances, engineering, approval, inspection, excavation sequencing, or project completion.";

export const excavationEvidenceProjectDocumentSourceSchema = z.object({
  kind: z.literal("project-document"),
  documentId: identifier,
  sha256,
  name: z.string().min(1).max(240),
}).strict();

export const excavationEvidenceDeclaredReferenceSourceSchema = z.object({
  kind: z.literal("declared-reference"),
  /** A recorded pointer only. It is never treated as a verified project document. */
  reference: text,
}).strict();

/** Immutable source identity retained by an excavation evidence record. */
export const excavationEvidenceSourceSchema = z.discriminatedUnion("kind", [
  excavationEvidenceProjectDocumentSourceSchema,
  excavationEvidenceDeclaredReferenceSourceSchema,
]);

/** A current project document made available to record or review evidence. */
export const excavationEvidenceAvailableSourceSchema = z.object({
  id: identifier,
  sha256,
  name: z.string().max(240).optional(),
  /** Optional so callers that already scope their document list remain compatible. */
  projectId: identifier.optional(),
}).strict();

const defaultDraft = {
  sourceDocumentId: "",
  declaredSourceReference: "",
  existingSurfaceReference: "",
  proposedSurfaceReference: "",
  datumReference: "",
  excavationAreaAndLimitsReference: "",
  excavationScope: "not-recorded" as const,
  cutFillOrFoundationExcavationDescription: "",
  affectedServiceDependency: "",
  geotechnicalReference: "",
  approvalReference: "",
  inspectionReference: "",
  conditionsAndConflictsReference: "",
};

/**
 * Editable, operator-entered references. The fields intentionally do not hold
 * geometry, quantities, clearances, engineering calculations, or release states.
 */
export const excavationEvidenceDraftSchema = z.object({
  sourceDocumentId: z.string().max(200).optional(),
  declaredSourceReference: text.optional(),
  existingSurfaceReference: text.optional(),
  proposedSurfaceReference: text.optional(),
  datumReference: text.optional(),
  excavationAreaAndLimitsReference: text.optional(),
  excavationScope: excavationScope.optional(),
  cutFillOrFoundationExcavationDescription: text.optional(),
  affectedServiceDependency: text.optional(),
  geotechnicalReference: text.optional(),
  approvalReference: text.optional(),
  inspectionReference: text.optional(),
  conditionsAndConflictsReference: text.optional(),
}).strict().transform(draft => ({
  ...defaultDraft,
  ...draft,
  sourceDocumentId: draft.sourceDocumentId ?? "",
  declaredSourceReference: draft.declaredSourceReference ?? "",
  existingSurfaceReference: draft.existingSurfaceReference ?? "",
  proposedSurfaceReference: draft.proposedSurfaceReference ?? "",
  datumReference: draft.datumReference ?? "",
  excavationAreaAndLimitsReference: draft.excavationAreaAndLimitsReference ?? "",
  excavationScope: draft.excavationScope ?? "not-recorded" as const,
  cutFillOrFoundationExcavationDescription: draft.cutFillOrFoundationExcavationDescription ?? "",
  affectedServiceDependency: draft.affectedServiceDependency ?? "",
  geotechnicalReference: draft.geotechnicalReference ?? "",
  approvalReference: draft.approvalReference ?? "",
  inspectionReference: draft.inspectionReference ?? "",
  conditionsAndConflictsReference: draft.conditionsAndConflictsReference ?? "",
}));

/** Allows old declared-reference values to be opened as an explicit unresolved reference. */
const recordSourceInputSchema = z.union([
  z.object({
    kind: z.literal("project-document"),
    documentId: identifier,
    sha256,
    name: z.string().max(240).optional(),
  }).strict(),
  z.object({
    kind: z.literal("declared-reference"),
    reference: text.optional(),
  }).strict(),
]);

function normalizeRecordSource(
  source: z.infer<typeof recordSourceInputSchema> | undefined,
  legacySourceDocumentId: string,
  legacyDeclaredSourceReference: string,
): ExcavationEvidenceSource {
  if (source?.kind === "project-document") {
    return excavationEvidenceSourceSchema.parse({
      kind: "project-document",
      documentId: source.documentId,
      sha256: source.sha256,
      name: source.name?.trim() || source.documentId,
    });
  }
  if (source?.kind === "declared-reference") {
    return excavationEvidenceSourceSchema.parse({
      kind: "declared-reference",
      reference: source.reference ?? "",
    });
  }
  return excavationEvidenceSourceSchema.parse({
    kind: "declared-reference",
    reference: legacyDeclaredSourceReference || legacySourceDocumentId || "",
  });
}

/**
 * Immutable project-scoped evidence. Legacy fields are accepted only so older
 * drafts/records reopen as explicitly unresolved information; no value is inferred.
 */
export const excavationEvidenceRecordSchema = z.object({
  id: z.string().max(200).optional(),
  projectId: z.string().max(200).optional(),
  industryCode: z.literal("RBL").optional(),
  topicId: z.literal("RBL.TOP.003").optional(),
  stageId: z.literal("RBL.STG.009").optional(),
  source: recordSourceInputSchema.optional(),
  /** Compatibility-only input fields, intentionally converted into a declared reference. */
  sourceDocumentId: z.string().max(200).optional(),
  declaredSourceReference: text.optional(),
  existingSurfaceReference: text.optional(),
  proposedSurfaceReference: text.optional(),
  datumReference: text.optional(),
  excavationAreaAndLimitsReference: text.optional(),
  excavationScope: excavationScope.optional(),
  cutFillOrFoundationExcavationDescription: text.optional(),
  affectedServiceDependency: text.optional(),
  geotechnicalReference: text.optional(),
  approvalReference: text.optional(),
  inspectionReference: text.optional(),
  conditionsAndConflictsReference: text.optional(),
  reviewState: z.literal("unreviewed").optional(),
  /** There is deliberately no completed, released, or approved record state. */
  reviewResult: z.literal("hold-only").optional(),
  recordedAt: timestamp.nullable().optional(),
}).strict().transform(entry => {
  const {
    source,
    sourceDocumentId,
    declaredSourceReference,
    ...record
  } = entry;
  return {
    id: record.id ?? "",
    projectId: record.projectId ?? "",
    industryCode: "RBL" as const,
    topicId: "RBL.TOP.003" as const,
    stageId: "RBL.STG.009" as const,
    source: normalizeRecordSource(source, sourceDocumentId ?? "", declaredSourceReference ?? ""),
    existingSurfaceReference: record.existingSurfaceReference ?? "",
    proposedSurfaceReference: record.proposedSurfaceReference ?? "",
    datumReference: record.datumReference ?? "",
    excavationAreaAndLimitsReference: record.excavationAreaAndLimitsReference ?? "",
    excavationScope: record.excavationScope ?? "not-recorded" as const,
    cutFillOrFoundationExcavationDescription: record.cutFillOrFoundationExcavationDescription ?? "",
    affectedServiceDependency: record.affectedServiceDependency ?? "",
    geotechnicalReference: record.geotechnicalReference ?? "",
    approvalReference: record.approvalReference ?? "",
    inspectionReference: record.inspectionReference ?? "",
    conditionsAndConflictsReference: record.conditionsAndConflictsReference ?? "",
    reviewState: "unreviewed" as const,
    reviewResult: "hold-only" as const,
    recordedAt: record.recordedAt ?? null,
  };
});

export const excavationEvidenceReviewSchema = z.object({
  status: z.literal("hold"),
  result: z.literal("hold-only"),
  findings: z.array(z.string().min(1).max(1200)).min(1).max(MAX_REVIEW_FINDINGS),
}).strict();

export const excavationEvidenceStateSchema = z.object({
  draft: excavationEvidenceDraftSchema.default(defaultDraft),
  records: z.array(excavationEvidenceRecordSchema).max(500).default([]),
}).strict();

export type ExcavationEvidenceSource = z.infer<typeof excavationEvidenceSourceSchema>;
export type ExcavationEvidenceAvailableSource = z.infer<typeof excavationEvidenceAvailableSourceSchema>;
export type ExcavationEvidenceDraft = z.infer<typeof excavationEvidenceDraftSchema>;
export type ExcavationEvidenceRecord = z.infer<typeof excavationEvidenceRecordSchema>;
export type ExcavationEvidenceReview = z.infer<typeof excavationEvidenceReviewSchema>;
export type ExcavationEvidenceState = z.infer<typeof excavationEvidenceStateSchema>;

export function createExcavationEvidenceDraft(input: unknown = {}): ExcavationEvidenceDraft {
  return excavationEvidenceDraftSchema.parse(input);
}

export function createEmptyExcavationEvidenceDraft(): ExcavationEvidenceDraft {
  return createExcavationEvidenceDraft();
}

export function createExcavationEvidenceState(input: unknown = {}): ExcavationEvidenceState {
  return excavationEvidenceStateSchema.parse(input);
}

export function createEmptyExcavationEvidenceState(): ExcavationEvidenceState {
  return createExcavationEvidenceState();
}

export function createExcavationEvidence(input: {
  projectId: string;
  draft: unknown;
  sources: readonly unknown[];
  id: string;
  recordedAt: string;
}): ExcavationEvidenceRecord {
  const projectId = identifier.parse(input.projectId);
  const id = identifier.parse(input.id);
  const recordedAt = timestamp.parse(input.recordedAt);
  const draft = excavationEvidenceDraftSchema.parse(input.draft);
  const sources = input.sources.map(source => excavationEvidenceAvailableSourceSchema.parse(source));
  const selectedDocumentId = draft.sourceDocumentId.trim();
  const selected = selectedDocumentId ? sources.find(source => source.id === selectedDocumentId) : undefined;

  if (selectedDocumentId && !selected)
    throw new Error("The selected source is no longer part of this project. Choose a current project source again.");

  if (selected && selected.projectId && selected.projectId !== projectId)
    throw new Error("The selected source belongs to a different project and cannot be recorded for this excavation evidence.");

  if (!selected && !draft.declaredSourceReference.trim())
    throw new Error("Choose a current project source or record a declared source reference before saving excavation evidence.");

  const source: ExcavationEvidenceSource = selected
    ? {
      kind: "project-document",
      documentId: selected.id,
      sha256: selected.sha256,
      name: selected.name?.trim() || selected.id,
    }
    : {
      kind: "declared-reference",
      reference: draft.declaredSourceReference,
    };

  return excavationEvidenceRecordSchema.parse({
    id,
    projectId,
    industryCode: "RBL",
    topicId: "RBL.TOP.003",
    stageId: "RBL.STG.009",
    source,
    existingSurfaceReference: draft.existingSurfaceReference,
    proposedSurfaceReference: draft.proposedSurfaceReference,
    datumReference: draft.datumReference,
    excavationAreaAndLimitsReference: draft.excavationAreaAndLimitsReference,
    excavationScope: draft.excavationScope,
    cutFillOrFoundationExcavationDescription: draft.cutFillOrFoundationExcavationDescription,
    affectedServiceDependency: draft.affectedServiceDependency,
    geotechnicalReference: draft.geotechnicalReference,
    approvalReference: draft.approvalReference,
    inspectionReference: draft.inspectionReference,
    conditionsAndConflictsReference: draft.conditionsAndConflictsReference,
    reviewState: "unreviewed",
    reviewResult: "hold-only",
    recordedAt,
  });
}

/** Alias makes the immutable record constructor explicit at integration call sites. */
export const createExcavationEvidenceRecord = createExcavationEvidence;

function hasText(value: string): boolean {
  return value.trim().length > 0;
}

function finalizeReviewFindings(findings: readonly string[]): string[] {
  // One slot is permanently reserved for the no-inference boundary. If a
  // cap is needed, a second slot names the number of omitted hold findings.
  const untruncatedLimit = MAX_REVIEW_FINDINGS - 1;
  if (findings.length <= untruncatedLimit)
    return [...findings, NO_INFERENCE_HOLD_FINDING];

  const visibleFindingLimit = MAX_REVIEW_FINDINGS - 2;
  const omittedCount = findings.length - visibleFindingLimit;
  return [
    ...findings.slice(0, visibleFindingLimit),
    `Review findings truncated: ${omittedCount} additional excavation evidence hold finding${omittedCount === 1 ? "" : "s"} remain unresolved and must be inspected in the project records.`,
    NO_INFERENCE_HOLD_FINDING,
  ];
}

/**
 * Returns an explicit hold for every input state. It records missing or stale
 * evidence, but cannot certify excavation, engineering, clearance, approval,
 * inspection, geometry, quantities, or completion.
 */
export function reviewExcavationEvidence(
  entries: readonly unknown[],
  availableSources: readonly unknown[],
  activeProjectId: string,
): ExcavationEvidenceReview {
  const findings: string[] = [];
  const activeId = activeProjectId.trim();
  const sourceById = new Map<string, ExcavationEvidenceAvailableSource>();

  for (const candidate of availableSources) {
    const parsed = excavationEvidenceAvailableSourceSchema.safeParse(candidate);
    if (parsed.success) sourceById.set(parsed.data.id, parsed.data);
    else findings.push("A current project-source entry is unreadable; keep excavation evidence on hold until it is checked.");
  }

  if (!activeId) findings.push("No active project identity is recorded; excavation evidence is withheld.");
  if (entries.length === 0) findings.push("No excavation evidence has been recorded for this project.");

  for (const candidate of entries) {
    const parsed = excavationEvidenceRecordSchema.safeParse(candidate);
    if (!parsed.success) {
      findings.push("An excavation evidence record is unreadable and is withheld from review.");
      continue;
    }
    const entry = parsed.data;
    if (!entry.projectId) {
      findings.push("An excavation evidence record has no project identity and is withheld from this project.");
      continue;
    }
    if (entry.projectId !== activeId) {
      findings.push("An excavation evidence record belongs to a different project and is withheld from this project's view.");
      continue;
    }

    if (!entry.id) findings.push("The excavation evidence record has no record identity; keep it on hold.");
    if (!entry.recordedAt) findings.push("The excavation evidence record has no timestamp; keep it on hold.");

    if (entry.source.kind === "project-document") {
      const current = sourceById.get(entry.source.documentId);
      if (!current) {
        findings.push("The linked project source is missing; keep excavation evidence on hold.");
      } else if (current.projectId && current.projectId !== activeId) {
        findings.push("The linked project source belongs to a different project and is withheld from this project's excavation review.");
      } else if (current.sha256 !== entry.source.sha256) {
        findings.push("The linked project source has changed; keep excavation evidence on hold until the current revision is reviewed.");
      }
    } else if (!hasText(entry.source.reference)) {
      findings.push("No project-document hash or declared source reference is recorded; keep excavation evidence on hold.");
    } else {
      findings.push("The excavation source is only a declared reference, not a current project-document hash; keep it on hold.");
    }

    const requiredReferences = [
      ["existing surface reference", entry.existingSurfaceReference],
      ["proposed surface reference", entry.proposedSurfaceReference],
      ["datum reference", entry.datumReference],
      ["excavation area and limits reference", entry.excavationAreaAndLimitsReference],
      ["cut/fill or foundation excavation description", entry.cutFillOrFoundationExcavationDescription],
      ["affected-service dependency", entry.affectedServiceDependency],
      ["geotechnical reference", entry.geotechnicalReference],
      ["approval reference", entry.approvalReference],
      ["inspection reference", entry.inspectionReference],
      ["conditions or conflicts reference", entry.conditionsAndConflictsReference],
    ] as const;
    for (const [label, value] of requiredReferences)
      if (!hasText(value)) findings.push(`${label} is not recorded; keep excavation evidence on hold.`);

    if (entry.excavationScope === "not-recorded")
      findings.push("The cut/fill or foundation excavation scope is not recorded; keep excavation evidence on hold.");

    findings.push("This record is unreviewed and its review result is hold-only; no excavation release is created.");
  }

  return excavationEvidenceReviewSchema.parse({
    status: "hold",
    result: "hold-only",
    findings: finalizeReviewFindings(findings),
  });
}

/** Conventional aliases for residential-building integration. */
export const residentialExcavationDraftSchema = excavationEvidenceDraftSchema;
export const residentialExcavationEvidenceSchema = excavationEvidenceRecordSchema;
export const residentialExcavationEvidenceStateSchema = excavationEvidenceStateSchema;
/** Residential-building host convention: a section contains its editable draft and immutable records. */
export const residentialExcavationEvidenceSectionSchema = excavationEvidenceStateSchema;
export const createEmptyResidentialExcavationDraft = createEmptyExcavationEvidenceDraft;
export const createEmptyResidentialExcavationEvidenceState = createEmptyExcavationEvidenceState;
export const createEmptyResidentialExcavationEvidenceSection = createEmptyExcavationEvidenceState;
export const createResidentialExcavationEvidence = createExcavationEvidence;
export const reviewResidentialExcavationEvidence = reviewExcavationEvidence;
