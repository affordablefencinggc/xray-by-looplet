import { z } from "zod";
import { createEmptyResidentialExcavationEvidenceSection, residentialExcavationEvidenceSectionSchema } from "./excavationEvidence.ts";
import { createEmptyResidentialSiteEstablishmentEvidenceSection, residentialSiteEstablishmentEvidenceSectionSchema } from "./siteEstablishmentEvidence.ts";
import { createEmptyResidentialSurveyEvidenceSection, residentialSurveyEvidenceSectionSchema } from "./surveyEvidence.ts";

const boundedText = z.string().max(1000);
const serviceKind = z.enum(["water", "wastewater", "stormwater", "electrical", "gas", "telecommunications", "other"]);
const evidenceKind = z.enum(["byda-search", "asset-owner-plan", "private-service-record", "field-location-record", "other"]);
const fieldStatus = z.enum(["not-checked", "location-recorded", "discrepancy", "not-applicable"]);
const fieldMethod = z.enum(["not-recorded", "qualified-locator", "non-mechanical-exposure", "owner-supervised", "other", "not-applicable"]);
const swmsStatus = z.enum(["not-assessed", "required-not-recorded", "document-linked", "not-applicable"]);
const source = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("project-document"), documentId: z.string().min(1).max(200), sha256: z.string().regex(/^[a-f0-9]{64}$/), name: z.string().min(1).max(240) }).strict(),
  z.object({ kind: z.literal("declared-reference") }).strict(),
]);

export const undergroundServiceDraftSchema = z.object({
  serviceKind,
  evidenceKind,
  sourceDocumentId: z.string().max(200),
  assetOwner: boundedText,
  sourceReference: boundedText,
  receivedDate: z.string().max(10),
  sourceValidUntil: z.string().max(10).optional(),
  workAreaDescription: boundedText.optional(),
  locationDepthNote: boundedText.optional(),
  sharedWith: boundedText.optional(),
  sharedDate: z.string().max(10).optional(),
  managementControlConsideration: boundedText.optional(),
  receivingPcbusConsideration: boundedText.optional(),
  considerationNote: boundedText.optional(),
  fieldStatus,
  fieldMethod: fieldMethod.optional(),
  fieldReference: boundedText,
  workConditions: boundedText.optional(),
  constraints: boundedText,
  swmsStatus: swmsStatus.default("not-assessed"),
  swmsSourceDocumentId: z.string().max(200).default(""),
  swmsReference: boundedText.default(""),
  swmsApplicabilityBasis: boundedText.default(""),
}).strict().transform(draft => ({
  ...draft,
  sourceValidUntil: draft.sourceValidUntil ?? "",
  workAreaDescription: draft.workAreaDescription ?? "",
  locationDepthNote: draft.locationDepthNote ?? "",
  sharedWith: draft.sharedWith ?? "",
  sharedDate: draft.sharedDate ?? "",
  managementControlConsideration: draft.managementControlConsideration ?? "",
  receivingPcbusConsideration: draft.receivingPcbusConsideration ?? "",
  considerationNote: draft.considerationNote ?? "",
  fieldMethod: draft.fieldMethod ?? "not-recorded",
  workConditions: draft.workConditions ?? "",
  swmsSourceDocumentId: draft.swmsSourceDocumentId ?? "",
  swmsReference: draft.swmsReference ?? "",
  swmsApplicabilityBasis: draft.swmsApplicabilityBasis ?? "",
}));

function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const recordableUndergroundServiceDraftSchema = undergroundServiceDraftSchema.superRefine((draft, context) => {
  for (const field of ["receivedDate", "sourceValidUntil", "sharedDate"] as const) {
    const date = draft[field] ?? "";
    if (date && !isCalendarDate(date))
      context.addIssue({ code: "custom", path: [field], message: "Enter a real calendar date in YYYY-MM-DD format." });
  }
  if (draft.receivedDate && draft.sourceValidUntil && draft.sourceValidUntil < draft.receivedDate)
    context.addIssue({ code: "custom", path: ["sourceValidUntil"], message: "The validity date cannot be earlier than the information received date." });
  if (draft.swmsStatus !== "not-assessed" && !draft.swmsApplicabilityBasis.trim())
    context.addIssue({ code: "custom", path: ["swmsApplicabilityBasis"], message: "Record the duty-holder's applicability basis or project-specific reason before assessing the SWMS status." });
  if (draft.swmsStatus === "document-linked" && (!draft.swmsSourceDocumentId || !draft.swmsReference.trim()))
    context.addIssue({ code: "custom", path: ["swmsSourceDocumentId"], message: "Link a project source reported as the SWMS by the duty holder and record its page, section or document reference." });
  if (draft.swmsStatus !== "document-linked" && draft.swmsSourceDocumentId)
    context.addIssue({ code: "custom", path: ["swmsSourceDocumentId"], message: "A SWMS source document can only be linked when the status is document-linked." });
});

export const undergroundServiceEvidenceSchema = z.object({
  id: z.string().min(1).max(200),
  projectId: z.string().min(1).max(200),
  industryCode: z.literal("RBL"),
  topicId: z.literal("RBL.TOP.004"),
  stageId: z.literal("RBL.STG.008"),
  serviceKind,
  evidenceKind,
  source,
  assetOwner: z.string().trim().min(1).max(1000),
  sourceReference: z.string().trim().min(1).max(1000),
  receivedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  sourceValidUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  workAreaDescription: boundedText.optional(),
  locationDepthNote: boundedText.optional(),
  sharedWith: boundedText.optional(),
  sharedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  managementControlConsideration: boundedText.optional(),
  receivingPcbusConsideration: boundedText.optional(),
  considerationNote: boundedText.optional(),
  fieldStatus,
  fieldMethod: fieldMethod.optional(),
  fieldReference: boundedText,
  workConditions: boundedText.optional(),
  constraints: boundedText,
  swmsStatus: swmsStatus.default("not-assessed"),
  swmsSource: source.default({ kind: "declared-reference" }),
  swmsReference: boundedText.default(""),
  swmsApplicabilityBasis: boundedText.default(""),
  reviewState: z.literal("unreviewed"),
  recordedAt: z.string().datetime({ offset: true }),
}).strict().superRefine((entry, context) => {
  if (entry.fieldStatus !== "not-checked" && entry.fieldReference.trim() === "")
    context.addIssue({ code: "custom", path: ["fieldReference"], message: "Describe the field observation or why this service does not apply." });
}).transform(entry => ({
  ...entry,
  sourceValidUntil: entry.sourceValidUntil ?? null,
  workAreaDescription: entry.workAreaDescription ?? "",
  locationDepthNote: entry.locationDepthNote ?? "",
  sharedWith: entry.sharedWith ?? "",
  sharedDate: entry.sharedDate ?? null,
  managementControlConsideration: entry.managementControlConsideration ?? "",
  receivingPcbusConsideration: entry.receivingPcbusConsideration ?? "",
  considerationNote: entry.considerationNote ?? "",
  fieldMethod: entry.fieldMethod ?? "not-recorded" as const,
  workConditions: entry.workConditions ?? "",
  swmsReference: entry.swmsReference ?? "",
  swmsApplicabilityBasis: entry.swmsApplicabilityBasis ?? "",
}));

export const residentialBuildingFormSchema = z.object({
  // Defaulting this section lets previously saved project drafts open without migration loss.
  surveyEvidence: residentialSurveyEvidenceSectionSchema.default(createEmptyResidentialSurveyEvidenceSection()),
  // This hold-point register is defaulted so a project saved before excavation evidence existed
  // reopens with explicit unresolved values rather than an invented site decision.
  excavationEvidence: residentialExcavationEvidenceSectionSchema.default(createEmptyResidentialExcavationEvidenceSection()),
  // Site establishment precedes excavation in this topic. It is likewise defaulted so older
  // drafts reopen with explicit unresolved references instead of an invented access or temporary works decision.
  siteEstablishmentEvidence: residentialSiteEstablishmentEvidenceSectionSchema.default(createEmptyResidentialSiteEstablishmentEvidenceSection()),
  undergroundServices: z.object({
    draft: undergroundServiceDraftSchema,
    records: z.array(undergroundServiceEvidenceSchema).max(500),
  }).strict(),
}).strict();

export type UndergroundServiceDraft = z.infer<typeof undergroundServiceDraftSchema>;
export type UndergroundServiceEvidence = z.infer<typeof undergroundServiceEvidenceSchema>;
export type ResidentialBuildingForm = z.infer<typeof residentialBuildingFormSchema>;

export function createEmptyUndergroundServiceDraft(): UndergroundServiceDraft {
  return {
    serviceKind: "water", evidenceKind: "byda-search", sourceDocumentId: "", assetOwner: "",
    sourceReference: "", receivedDate: "", sourceValidUntil: "", workAreaDescription: "", locationDepthNote: "",
    sharedWith: "", sharedDate: "", considerationNote: "",
    managementControlConsideration: "", receivingPcbusConsideration: "",
    fieldStatus: "not-checked", fieldMethod: "not-recorded", fieldReference: "", workConditions: "", constraints: "",
    swmsStatus: "not-assessed", swmsSourceDocumentId: "", swmsReference: "", swmsApplicabilityBasis: "",
  };
}

export function createEmptyResidentialBuildingForm(): ResidentialBuildingForm {
  return {
    surveyEvidence: createEmptyResidentialSurveyEvidenceSection(),
    excavationEvidence: createEmptyResidentialExcavationEvidenceSection(),
    siteEstablishmentEvidence: createEmptyResidentialSiteEstablishmentEvidenceSection(),
    undergroundServices: { draft: createEmptyUndergroundServiceDraft(), records: [] },
  };
}

export function createUndergroundServiceEvidence(input: {
  projectId: string;
  draft: UndergroundServiceDraft;
  sources: readonly { id: string; sha256: string; name?: string }[];
  id: string;
  recordedAt: string;
}): UndergroundServiceEvidence {
  const draft = recordableUndergroundServiceDraftSchema.parse(input.draft);
  const selected = draft.sourceDocumentId ? input.sources.find(source => source.id === draft.sourceDocumentId) : undefined;
  if (draft.sourceDocumentId && !selected) throw new Error("The selected source is no longer part of this project. Choose a current project source again.");
  const swmsSelected = draft.swmsSourceDocumentId ? input.sources.find(source => source.id === draft.swmsSourceDocumentId) : undefined;
  if (draft.swmsSourceDocumentId && !swmsSelected) throw new Error("The selected project source reported as the SWMS is no longer part of this project. Choose a current project source again.");
  if (draft.fieldStatus !== "not-checked" && !draft.fieldReference.trim()) throw new Error("Add a field observation or applicability reason before recording this status.");
  return undergroundServiceEvidenceSchema.parse({
    id: input.id,
    projectId: input.projectId,
    industryCode: "RBL",
    topicId: "RBL.TOP.004",
    stageId: "RBL.STG.008",
    serviceKind: draft.serviceKind,
    evidenceKind: draft.evidenceKind,
    source: selected
      ? { kind: "project-document", documentId: selected.id, sha256: selected.sha256, name: selected.name?.trim() || selected.id }
      : { kind: "declared-reference" },
    assetOwner: draft.assetOwner,
    sourceReference: draft.sourceReference,
    receivedDate: draft.receivedDate || null,
    sourceValidUntil: draft.sourceValidUntil || null,
    workAreaDescription: draft.workAreaDescription,
    locationDepthNote: draft.locationDepthNote,
    sharedWith: draft.sharedWith,
    sharedDate: draft.sharedDate || null,
    managementControlConsideration: draft.managementControlConsideration,
    receivingPcbusConsideration: draft.receivingPcbusConsideration,
    considerationNote: draft.considerationNote,
    fieldStatus: draft.fieldStatus,
    fieldMethod: draft.fieldMethod,
    fieldReference: draft.fieldReference,
    workConditions: draft.workConditions,
    constraints: draft.constraints,
    swmsStatus: draft.swmsStatus,
    swmsSource: swmsSelected
      ? { kind: "project-document", documentId: swmsSelected.id, sha256: swmsSelected.sha256, name: swmsSelected.name?.trim() || swmsSelected.id }
      : { kind: "declared-reference" },
    swmsReference: draft.swmsReference,
    swmsApplicabilityBasis: draft.swmsApplicabilityBasis,
    reviewState: "unreviewed",
    recordedAt: input.recordedAt,
  });
}

export function reviewUndergroundServiceEvidence(
  entries: readonly UndergroundServiceEvidence[],
  sources: readonly { id: string; sha256: string; name?: string }[],
  currentDate = new Date().toISOString().slice(0, 10),
  activeProjectId?: string,
) {
  const sourceById = new Map(sources.map(source => [source.id, source]));
  const findings: string[] = [];
  if (entries.length === 0) findings.push("No service evidence has been recorded for this project yet.");
  for (const entry of entries) {
    if (activeProjectId && entry.projectId !== activeProjectId) {
      findings.push("A saved service record has a different project identity and was withheld from this project's record view. Investigate the project-scope mismatch.");
      continue;
    }
    if (entry.source.kind === "declared-reference") findings.push(`${entry.serviceKind}: declared reference only; no project source document is linked.`);
    else {
      const current = sourceById.get(entry.source.documentId);
      if (!current || current.sha256 !== entry.source.sha256) findings.push(`${entry.serviceKind}: linked project source is missing or has changed; review this record against the current revision.`);
    }
    if (!entry.receivedDate) findings.push(`${entry.serviceKind}: information received date is not recorded.`);
    else if (entry.receivedDate > currentDate) findings.push(`${entry.serviceKind}: information received date is in the future; verify the source record date.`);
    if (!entry.sourceValidUntil) findings.push(`${entry.serviceKind}: owner validity or expiry is not recorded; confirm the information is current with the asset owner.`);
    else if (entry.sourceValidUntil < currentDate) findings.push(`${entry.serviceKind}: recorded owner validity date has expired; request current information.`);
    if (!entry.locationDepthNote.trim()) findings.push(`${entry.serviceKind}: source-reported location and depth are not recorded.`);
    if (!entry.workConditions.trim()) findings.push(`${entry.serviceKind}: excavation conditions or asset-owner restrictions are not recorded.`);
    if (!entry.sharedWith.trim()) findings.push(`${entry.serviceKind}: the excavation contractor or receiving work team is not recorded as having received this information.`);
    if (!entry.sharedDate) findings.push(`${entry.serviceKind}: the date this information was shared with the excavation team is not recorded.`);
    else if (entry.sharedDate > currentDate) findings.push(`${entry.serviceKind}: date shared is in the future; verify the distribution record date.`);
    if (!entry.workAreaDescription?.trim()) findings.push(`${entry.serviceKind}: the proposed excavation area and adjacent areas covered by this information are not recorded.`);
    if (!entry.managementControlConsideration?.trim()) findings.push(`${entry.serviceKind}: how the person with management or control had regard to this information is not recorded.`);
    if (!entry.receivingPcbusConsideration?.trim()) findings.push(`${entry.serviceKind}: how the receiving PCBU had regard to this information is not recorded.`);
    if (!entry.considerationNote.trim()) findings.push(`${entry.serviceKind}: how the information was considered in planning the excavation is not recorded.`);
    if (entry.fieldStatus === "not-checked") findings.push(`${entry.serviceKind}: field location is not recorded.`);
    if (entry.fieldStatus === "location-recorded" && entry.fieldMethod === "not-recorded") findings.push(`${entry.serviceKind}: field-location method is not recorded.`);
    if (entry.fieldStatus === "discrepancy") findings.push(`${entry.serviceKind}: a field discrepancy is recorded and needs resolution.`);
    if (entry.swmsStatus === "not-assessed") findings.push(`${entry.serviceKind}: SWMS applicability and project-document reference have not been assessed by the responsible duty holder.`);
    if (entry.swmsStatus === "required-not-recorded") findings.push(`${entry.serviceKind}: the user-recorded SWMS status is required but no linked SWMS document is recorded; keep the excavation hold.`);
    if (entry.swmsStatus === "document-linked") {
      if (entry.swmsSource.kind !== "project-document") findings.push(`${entry.serviceKind}: the duty-holder-reported SWMS status says document-linked but no project source is linked; investigate the record.`);
      else {
        const currentSwms = sourceById.get(entry.swmsSource.documentId);
        if (!currentSwms || currentSwms.sha256 !== entry.swmsSource.sha256) findings.push(`${entry.serviceKind}: the linked SWMS document is missing or changed; review against the current project revision.`);
      }
      if (!entry.swmsReference.trim()) findings.push(`${entry.serviceKind}: the SWMS page, section or document reference is not recorded.`);
    }
    if (entry.swmsStatus === "not-applicable") findings.push(`${entry.serviceKind}: SWMS recorded as not applicable by the user; the duty holder's work-specific basis remains subject to qualified review.`);
    if (entry.reviewState !== "unreviewed") findings.push(`${entry.serviceKind}: unexpected review state requires investigation.`);
  }
  findings.push("This review is an evidence check only. It cannot clear excavation, certify service locations, or authorize installation.");
  return { status: "hold" as const, findings };
}
