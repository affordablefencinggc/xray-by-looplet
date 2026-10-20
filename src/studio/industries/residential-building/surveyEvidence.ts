import { z } from "zod";

const note = z.string().max(1000);

/** Operator-entered survey metadata. Values are never interpreted as coordinates or geometry. */
export const residentialSurveyDraftSchema = z.object({
  sourceDocumentId: z.string().max(200),
  surveyKind: z.enum(["boundary", "topographic", "boundary-and-topographic", "other"]),
  lotReference: note,
  surveyorOrCompany: note,
  surveyDate: z.string().max(10),
  surveyRevision: note,
  sourceReference: note,
  horizontalCrs: note,
  horizontalUnits: z.enum(["metres", "millimetres", "feet", "other", "not-stated"]),
  verticalDatum: note,
  benchmarkReference: note,
  horizontalAccuracy: note,
  verticalAccuracy: note,
  coverage: note,
  limitations: note,
}).strict();

const projectSource = z.object({
  kind: z.literal("project-document"),
  documentId: z.string().min(1).max(200),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  name: z.string().min(1).max(240),
}).strict();

export const residentialSurveyEvidenceSchema = z.object({
  id: z.string().min(1).max(200),
  projectId: z.string().min(1).max(200),
  industryCode: z.literal("RBL"),
  topicId: z.literal("RBL.TOP.002"),
  stageId: z.literal("RBL.STG.003"),
  source: projectSource,
  surveyKind: z.enum(["boundary", "topographic", "boundary-and-topographic", "other"]),
  lotReference: note,
  surveyorOrCompany: note,
  surveyDate: note,
  surveyRevision: note,
  sourceReference: note,
  horizontalCrs: note,
  horizontalUnits: z.enum(["metres", "millimetres", "feet", "other", "not-stated"]),
  verticalDatum: note,
  benchmarkReference: note,
  horizontalAccuracy: note,
  verticalAccuracy: note,
  coverage: note,
  limitations: note,
  reviewState: z.literal("unreviewed"),
  recordedAt: z.string().datetime({ offset: true }),
}).strict();

export const residentialSurveyEvidenceSectionSchema = z.object({
  draft: residentialSurveyDraftSchema,
  records: z.array(residentialSurveyEvidenceSchema).max(500),
}).strict();

export type ResidentialSurveyDraft = z.infer<typeof residentialSurveyDraftSchema>;
export type ResidentialSurveyEvidence = z.infer<typeof residentialSurveyEvidenceSchema>;
export type ResidentialSurveyEvidenceSection = z.infer<typeof residentialSurveyEvidenceSectionSchema>;

export function createEmptyResidentialSurveyDraft(): ResidentialSurveyDraft {
  return {
    sourceDocumentId: "",
    surveyKind: "boundary-and-topographic",
    lotReference: "",
    surveyorOrCompany: "",
    surveyDate: "",
    surveyRevision: "",
    sourceReference: "",
    horizontalCrs: "",
    horizontalUnits: "not-stated",
    verticalDatum: "",
    benchmarkReference: "",
    horizontalAccuracy: "",
    verticalAccuracy: "",
    coverage: "",
    limitations: "",
  };
}

export function createEmptyResidentialSurveyEvidenceSection(): ResidentialSurveyEvidenceSection {
  return { draft: createEmptyResidentialSurveyDraft(), records: [] };
}

export function createResidentialSurveyEvidence(input: {
  projectId: string;
  draft: ResidentialSurveyDraft;
  sources: readonly { id: string; sha256: string; name?: string }[];
  id: string;
  recordedAt: string;
}): ResidentialSurveyEvidence {
  const draft = residentialSurveyDraftSchema.parse(input.draft);
  const { sourceDocumentId, ...recordFields } = draft;
  const selected = input.sources.find(item => item.id === sourceDocumentId);
  if (!sourceDocumentId || !selected)
    throw new Error("Choose a current source document from this project before recording survey evidence.");

  return residentialSurveyEvidenceSchema.parse({
    ...recordFields,
    id: input.id,
    projectId: input.projectId,
    industryCode: "RBL",
    topicId: "RBL.TOP.002",
    stageId: "RBL.STG.003",
    source: {
      kind: "project-document",
      documentId: selected.id,
      sha256: selected.sha256,
      name: selected.name?.trim() || selected.id,
    },
    reviewState: "unreviewed",
    recordedAt: input.recordedAt,
  });
}

/** Records stay on hold until a qualified person checks the actual source and project applicability. */
export function reviewResidentialSurveyEvidence(
  entries: readonly ResidentialSurveyEvidence[],
  sources: readonly { id: string; sha256: string; name?: string }[],
  activeProjectId: string,
) {
  const sourceById = new Map(sources.map(item => [item.id, item]));
  const findings: string[] = [];
  if (entries.length === 0) findings.push("No survey or boundary evidence has been recorded for this project.");

  for (const entry of entries) {
    if (entry.projectId !== activeProjectId) {
      findings.push("A survey record belongs to a different project and is withheld from this project's view.");
      continue;
    }

    const current = sourceById.get(entry.source.documentId);
    if (!current || current.sha256 !== entry.source.sha256)
      findings.push("The linked project source is missing or has changed; this record must be checked against the current revision.");

    const required = [
      ["lot / parcel reference", entry.lotReference],
      ["surveyor / issuing company", entry.surveyorOrCompany],
      ["survey date", entry.surveyDate],
      ["survey revision / issue", entry.surveyRevision],
      ["exact source page or region", entry.sourceReference],
      ["horizontal CRS", entry.horizontalCrs],
      ["horizontal coordinate units", entry.horizontalUnits === "not-stated" ? "" : entry.horizontalUnits],
      ["vertical datum", entry.verticalDatum],
      ["benchmark / height reference", entry.benchmarkReference],
      ["stated horizontal accuracy", entry.horizontalAccuracy],
      ["stated vertical accuracy", entry.verticalAccuracy],
      ["survey coverage", entry.coverage],
      ["survey limitations", entry.limitations],
    ] as const;
    for (const [label, value] of required)
      if (!value.trim()) findings.push(`${entry.surveyKind}: ${label} is not recorded; keep dependent site work on hold.`);

    findings.push(`${entry.surveyKind}: metadata is recorded as unreviewed. The source contents, boundary, datum, coordinates and accuracy have not been validated.`);
  }

  findings.push("This intake does not transform coordinates, generate terrain or boundary geometry, calculate cut/fill or quantities, position a building, or clear setout/foundation work.");
  return { status: "hold" as const, findings };
}
