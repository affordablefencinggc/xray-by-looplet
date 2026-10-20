import { z } from "zod";

const text = z.string().max(1000);
const identifier = z.string().min(1).max(200);
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
const timestamp = z.string().datetime({ offset: true });

const siteEstablishmentScope = z.enum([
  "not-recorded",
  "site-access-and-protection",
  "clearing-and-isolation",
  "temporary-works",
  "full-site-establishment",
]);

/**
 * Keep review output bounded even when a project contains many independently
 * unresolved records. The final no-inference statement is always retained;
 * when the display limit is reached the preceding entry states exactly how
 * many findings could not be listed individually.
 */
const MAX_REVIEW_FINDINGS = 500;
const NO_INFERENCE_HOLD_FINDING = "This hold-only review does not infer set-out coordinates, offsets, levels, geometry, quantities, clearances, engineering, approval, inspection, site sequencing, or project completion.";

export const siteEstablishmentEvidenceProjectDocumentSourceSchema = z.object({
  kind: z.literal("project-document"),
  documentId: identifier,
  sha256,
  name: z.string().min(1).max(240),
}).strict();

export const siteEstablishmentEvidenceDeclaredReferenceSourceSchema = z.object({
  kind: z.literal("declared-reference"),
  /** A recorded pointer only. It is never treated as a verified project document. */
  reference: text,
}).strict();

/** Immutable source identity retained by a site establishment evidence record. */
export const siteEstablishmentEvidenceSourceSchema = z.discriminatedUnion("kind", [
  siteEstablishmentEvidenceProjectDocumentSourceSchema,
  siteEstablishmentEvidenceDeclaredReferenceSourceSchema,
]);

/** A current project document made available to record or review evidence. */
export const siteEstablishmentEvidenceAvailableSourceSchema = z.object({
  id: identifier,
  sha256,
  name: z.string().max(240).optional(),
  /** Optional so callers that already scope their document list remain compatible. */
  projectId: identifier.optional(),
}).strict();

const defaultDraft = {
  sourceDocumentId: "",
  declaredSourceReference: "",
  siteEstablishmentScope: "not-recorded" as const,
  siteAccessAndEgressReference: "",
  fencingAndSignageReference: "",
  erosionAndSedimentControlReference: "",
  clearingAndDemolitionReference: "",
  isolationAndHazardReference: "",
  temporaryWorksReference: "",
  siteOfficeWelfareAndFacilitiesReference: "",
  surveyControlDependencyReference: "",
  datumAndLevelDependencyReference: "",
  responsiblePartyReference: "",
  verificationOrCheckReference: "",
  approvalReference: "",
  inspectionReference: "",
  conditionsAndConflictsReference: "",
};

/**
 * Editable, operator-entered references. The fields intentionally hold no
 * set-out coordinates, offsets, derived levels, geometry, quantities,
 * clearances, engineering calculations, or release states.
 */
export const siteEstablishmentEvidenceDraftSchema = z.object({
  sourceDocumentId: z.string().max(200).optional(),
  declaredSourceReference: text.optional(),
  siteEstablishmentScope: siteEstablishmentScope.optional(),
  siteAccessAndEgressReference: text.optional(),
  fencingAndSignageReference: text.optional(),
  erosionAndSedimentControlReference: text.optional(),
  clearingAndDemolitionReference: text.optional(),
  isolationAndHazardReference: text.optional(),
  temporaryWorksReference: text.optional(),
  siteOfficeWelfareAndFacilitiesReference: text.optional(),
  surveyControlDependencyReference: text.optional(),
  datumAndLevelDependencyReference: text.optional(),
  responsiblePartyReference: text.optional(),
  verificationOrCheckReference: text.optional(),
  approvalReference: text.optional(),
  inspectionReference: text.optional(),
  conditionsAndConflictsReference: text.optional(),
}).strict().transform(draft => ({
  ...defaultDraft,
  ...draft,
  sourceDocumentId: draft.sourceDocumentId ?? "",
  declaredSourceReference: draft.declaredSourceReference ?? "",
  siteEstablishmentScope: draft.siteEstablishmentScope ?? "not-recorded" as const,
  siteAccessAndEgressReference: draft.siteAccessAndEgressReference ?? "",
  fencingAndSignageReference: draft.fencingAndSignageReference ?? "",
  erosionAndSedimentControlReference: draft.erosionAndSedimentControlReference ?? "",
  clearingAndDemolitionReference: draft.clearingAndDemolitionReference ?? "",
  isolationAndHazardReference: draft.isolationAndHazardReference ?? "",
  temporaryWorksReference: draft.temporaryWorksReference ?? "",
  siteOfficeWelfareAndFacilitiesReference: draft.siteOfficeWelfareAndFacilitiesReference ?? "",
  surveyControlDependencyReference: draft.surveyControlDependencyReference ?? "",
  datumAndLevelDependencyReference: draft.datumAndLevelDependencyReference ?? "",
  responsiblePartyReference: draft.responsiblePartyReference ?? "",
  verificationOrCheckReference: draft.verificationOrCheckReference ?? "",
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
): SiteEstablishmentEvidenceSource {
  if (source?.kind === "project-document") {
    return siteEstablishmentEvidenceSourceSchema.parse({
      kind: "project-document",
      documentId: source.documentId,
      sha256: source.sha256,
      name: source.name?.trim() || source.documentId,
    });
  }
  if (source?.kind === "declared-reference") {
    return siteEstablishmentEvidenceSourceSchema.parse({
      kind: "declared-reference",
      reference: source.reference ?? "",
    });
  }
  return siteEstablishmentEvidenceSourceSchema.parse({
    kind: "declared-reference",
    reference: legacyDeclaredSourceReference || legacySourceDocumentId || "",
  });
}

/**
 * Immutable project-scoped evidence. Legacy fields are accepted only so older
 * drafts/records reopen as explicitly unresolved information; no value is inferred.
 */
export const siteEstablishmentEvidenceRecordSchema = z.object({
  id: z.string().max(200).optional(),
  projectId: z.string().max(200).optional(),
  industryCode: z.literal("RBL").optional(),
  topicId: z.literal("RBL.TOP.003").optional(),
  stageId: z.literal("RBL.STG.007").optional(),
  source: recordSourceInputSchema.optional(),
  /** Compatibility-only input fields, intentionally converted into a declared reference. */
  sourceDocumentId: z.string().max(200).optional(),
  declaredSourceReference: text.optional(),
  siteEstablishmentScope: siteEstablishmentScope.optional(),
  siteAccessAndEgressReference: text.optional(),
  fencingAndSignageReference: text.optional(),
  erosionAndSedimentControlReference: text.optional(),
  clearingAndDemolitionReference: text.optional(),
  isolationAndHazardReference: text.optional(),
  temporaryWorksReference: text.optional(),
  siteOfficeWelfareAndFacilitiesReference: text.optional(),
  surveyControlDependencyReference: text.optional(),
  datumAndLevelDependencyReference: text.optional(),
  responsiblePartyReference: text.optional(),
  verificationOrCheckReference: text.optional(),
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
    stageId: "RBL.STG.007" as const,
    source: normalizeRecordSource(source, sourceDocumentId ?? "", declaredSourceReference ?? ""),
    siteEstablishmentScope: record.siteEstablishmentScope ?? "not-recorded" as const,
    siteAccessAndEgressReference: record.siteAccessAndEgressReference ?? "",
    fencingAndSignageReference: record.fencingAndSignageReference ?? "",
    erosionAndSedimentControlReference: record.erosionAndSedimentControlReference ?? "",
    clearingAndDemolitionReference: record.clearingAndDemolitionReference ?? "",
    isolationAndHazardReference: record.isolationAndHazardReference ?? "",
    temporaryWorksReference: record.temporaryWorksReference ?? "",
    siteOfficeWelfareAndFacilitiesReference: record.siteOfficeWelfareAndFacilitiesReference ?? "",
    surveyControlDependencyReference: record.surveyControlDependencyReference ?? "",
    datumAndLevelDependencyReference: record.datumAndLevelDependencyReference ?? "",
    responsiblePartyReference: record.responsiblePartyReference ?? "",
    verificationOrCheckReference: record.verificationOrCheckReference ?? "",
    approvalReference: record.approvalReference ?? "",
    inspectionReference: record.inspectionReference ?? "",
    conditionsAndConflictsReference: record.conditionsAndConflictsReference ?? "",
    reviewState: "unreviewed" as const,
    reviewResult: "hold-only" as const,
    recordedAt: record.recordedAt ?? null,
  };
});

export const siteEstablishmentEvidenceReviewSchema = z.object({
  status: z.literal("hold"),
  result: z.literal("hold-only"),
  findings: z.array(z.string().min(1).max(1200)).min(1).max(MAX_REVIEW_FINDINGS),
}).strict();

export const siteEstablishmentEvidenceStateSchema = z.object({
  draft: siteEstablishmentEvidenceDraftSchema.default(defaultDraft),
  records: z.array(siteEstablishmentEvidenceRecordSchema).max(500).default([]),
}).strict();

export type SiteEstablishmentEvidenceSource = z.infer<typeof siteEstablishmentEvidenceSourceSchema>;
export type SiteEstablishmentEvidenceAvailableSource = z.infer<typeof siteEstablishmentEvidenceAvailableSourceSchema>;
export type SiteEstablishmentEvidenceDraft = z.infer<typeof siteEstablishmentEvidenceDraftSchema>;
export type SiteEstablishmentEvidenceRecord = z.infer<typeof siteEstablishmentEvidenceRecordSchema>;
export type SiteEstablishmentEvidenceReview = z.infer<typeof siteEstablishmentEvidenceReviewSchema>;
export type SiteEstablishmentEvidenceState = z.infer<typeof siteEstablishmentEvidenceStateSchema>;

export function createSiteEstablishmentEvidenceDraft(input: unknown = {}): SiteEstablishmentEvidenceDraft {
  return siteEstablishmentEvidenceDraftSchema.parse(input);
}

export function createEmptySiteEstablishmentEvidenceDraft(): SiteEstablishmentEvidenceDraft {
  return createSiteEstablishmentEvidenceDraft();
}

export function createSiteEstablishmentEvidenceState(input: unknown = {}): SiteEstablishmentEvidenceState {
  return siteEstablishmentEvidenceStateSchema.parse(input);
}

export function createEmptySiteEstablishmentEvidenceState(): SiteEstablishmentEvidenceState {
  return createSiteEstablishmentEvidenceState();
}

export function createSiteEstablishmentEvidence(input: {
  projectId: string;
  draft: unknown;
  sources: readonly unknown[];
  id: string;
  recordedAt: string;
}): SiteEstablishmentEvidenceRecord {
  const projectId = identifier.parse(input.projectId);
  const id = identifier.parse(input.id);
  const recordedAt = timestamp.parse(input.recordedAt);
  const draft = siteEstablishmentEvidenceDraftSchema.parse(input.draft);
  const sources = input.sources.map(source => siteEstablishmentEvidenceAvailableSourceSchema.parse(source));
  const selectedDocumentId = draft.sourceDocumentId.trim();
  const selected = selectedDocumentId ? sources.find(source => source.id === selectedDocumentId) : undefined;

  if (selectedDocumentId && !selected)
    throw new Error("The selected source is no longer part of this project. Choose a current project source again.");

  if (selected && selected.projectId && selected.projectId !== projectId)
    throw new Error("The selected source belongs to a different project and cannot be recorded for this site establishment evidence.");

  if (!selected && !draft.declaredSourceReference.trim())
    throw new Error("Choose a current project source or record a declared source reference before saving site establishment evidence.");

  const source: SiteEstablishmentEvidenceSource = selected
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

  return siteEstablishmentEvidenceRecordSchema.parse({
    id,
    projectId,
    industryCode: "RBL",
    topicId: "RBL.TOP.003",
    stageId: "RBL.STG.007",
    source,
    siteEstablishmentScope: draft.siteEstablishmentScope,
    siteAccessAndEgressReference: draft.siteAccessAndEgressReference,
    fencingAndSignageReference: draft.fencingAndSignageReference,
    erosionAndSedimentControlReference: draft.erosionAndSedimentControlReference,
    clearingAndDemolitionReference: draft.clearingAndDemolitionReference,
    isolationAndHazardReference: draft.isolationAndHazardReference,
    temporaryWorksReference: draft.temporaryWorksReference,
    siteOfficeWelfareAndFacilitiesReference: draft.siteOfficeWelfareAndFacilitiesReference,
    surveyControlDependencyReference: draft.surveyControlDependencyReference,
    datumAndLevelDependencyReference: draft.datumAndLevelDependencyReference,
    responsiblePartyReference: draft.responsiblePartyReference,
    verificationOrCheckReference: draft.verificationOrCheckReference,
    approvalReference: draft.approvalReference,
    inspectionReference: draft.inspectionReference,
    conditionsAndConflictsReference: draft.conditionsAndConflictsReference,
    reviewState: "unreviewed",
    reviewResult: "hold-only",
    recordedAt,
  });
}

/** Alias makes the immutable record constructor explicit at integration call sites. */
export const createSiteEstablishmentEvidenceRecord = createSiteEstablishmentEvidence;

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
    `Review findings truncated: ${omittedCount} additional site establishment evidence hold finding${omittedCount === 1 ? "" : "s"} remain unresolved and must be inspected in the project records.`,
    NO_INFERENCE_HOLD_FINDING,
  ];
}

/**
 * Returns an explicit hold for every input state. It records missing or stale
 * evidence, but cannot certify site establishment, set-out, engineering,
 * clearance, approval, inspection, geometry, quantities, or completion.
 */
export function reviewSiteEstablishmentEvidence(
  entries: readonly unknown[],
  availableSources: readonly unknown[],
  activeProjectId: string,
): SiteEstablishmentEvidenceReview {
  const findings: string[] = [];
  const activeId = activeProjectId.trim();
  const sourceById = new Map<string, SiteEstablishmentEvidenceAvailableSource>();

  for (const candidate of availableSources) {
    const parsed = siteEstablishmentEvidenceAvailableSourceSchema.safeParse(candidate);
    if (parsed.success) sourceById.set(parsed.data.id, parsed.data);
    else findings.push("A current project-source entry is unreadable; keep site establishment evidence on hold until it is checked.");
  }

  if (!activeId) findings.push("No active project identity is recorded; site establishment evidence is withheld.");
  if (entries.length === 0) findings.push("No site establishment evidence has been recorded for this project.");

  for (const candidate of entries) {
    const parsed = siteEstablishmentEvidenceRecordSchema.safeParse(candidate);
    if (!parsed.success) {
      findings.push("A site establishment evidence record is unreadable and is withheld from review.");
      continue;
    }
    const entry = parsed.data;
    if (!entry.projectId) {
      findings.push("A site establishment evidence record has no project identity and is withheld from this project.");
      continue;
    }
    if (entry.projectId !== activeId) {
      findings.push("A site establishment evidence record belongs to a different project and is withheld from this project's view.");
      continue;
    }

    if (!entry.id) findings.push("The site establishment evidence record has no record identity; keep it on hold.");
    if (!entry.recordedAt) findings.push("The site establishment evidence record has no timestamp; keep it on hold.");

    if (entry.source.kind === "project-document") {
      const current = sourceById.get(entry.source.documentId);
      if (!current) {
        findings.push("The linked project source is missing; keep site establishment evidence on hold.");
      } else if (current.projectId && current.projectId !== activeId) {
        findings.push("The linked project source belongs to a different project and is withheld from this project's site establishment review.");
      } else if (current.sha256 !== entry.source.sha256) {
        findings.push("The linked project source has changed; keep site establishment evidence on hold until the current revision is reviewed.");
      }
    } else if (!hasText(entry.source.reference)) {
      findings.push("No project-document hash or declared source reference is recorded; keep site establishment evidence on hold.");
    } else {
      findings.push("The site establishment source is only a declared reference, not a current project-document hash; keep it on hold.");
    }

    const requiredReferences = [
      ["site access and egress reference", entry.siteAccessAndEgressReference],
      ["fencing and signage reference", entry.fencingAndSignageReference],
      ["erosion and sediment control reference", entry.erosionAndSedimentControlReference],
      ["clearing or demolition reference", entry.clearingAndDemolitionReference],
      ["isolation or hazard reference", entry.isolationAndHazardReference],
      ["temporary works reference", entry.temporaryWorksReference],
      ["site office, welfare and facilities reference", entry.siteOfficeWelfareAndFacilitiesReference],
      ["survey control dependency reference", entry.surveyControlDependencyReference],
      ["datum and level dependency reference", entry.datumAndLevelDependencyReference],
      ["responsible party reference", entry.responsiblePartyReference],
      ["verification or check reference", entry.verificationOrCheckReference],
      ["approval reference", entry.approvalReference],
      ["inspection reference", entry.inspectionReference],
      ["conditions and conflicts reference", entry.conditionsAndConflictsReference],
    ] as const;
    for (const [label, value] of requiredReferences)
      if (!hasText(value)) findings.push(`${label} is not recorded; keep site establishment evidence on hold.`);

    if (entry.siteEstablishmentScope === "not-recorded")
      findings.push("The site establishment scope is not recorded; keep site establishment evidence on hold.");

    findings.push("This record is unreviewed and its review result is hold-only; no site establishment or set-out release is created.");
    findings.push("Recorded survey control and datum dependencies are pointers only; this register does not bind a footprint or level and does not discharge RBL.STG.006 set-out evidence.");
  }

  return siteEstablishmentEvidenceReviewSchema.parse({
    status: "hold",
    result: "hold-only",
    findings: finalizeReviewFindings(findings),
  });
}

/** Conventional aliases for residential-building integration. */
export const residentialSiteEstablishmentDraftSchema = siteEstablishmentEvidenceDraftSchema;
export const residentialSiteEstablishmentEvidenceSchema = siteEstablishmentEvidenceRecordSchema;
export const residentialSiteEstablishmentEvidenceStateSchema = siteEstablishmentEvidenceStateSchema;
/** Residential-building host convention: a section contains its editable draft and immutable records. */
export const residentialSiteEstablishmentEvidenceSectionSchema = siteEstablishmentEvidenceStateSchema;
export const createEmptyResidentialSiteEstablishmentDraft = createEmptySiteEstablishmentEvidenceDraft;
export const createEmptyResidentialSiteEstablishmentEvidenceState = createEmptySiteEstablishmentEvidenceState;
export const createEmptyResidentialSiteEstablishmentEvidenceSection = createEmptySiteEstablishmentEvidenceState;
export const createResidentialSiteEstablishmentEvidence = createSiteEstablishmentEvidence;
export const reviewResidentialSiteEstablishmentEvidence = reviewSiteEstablishmentEvidence;