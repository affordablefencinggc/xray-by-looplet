import { z } from "zod";

export const contributionUnits = ["N", "kN", "lbf", "kip"] as const;
const text = z.string().max(1000);
const numberText = z.string().max(80);
const common = { caseId: text, itemId: text, source: text, revision: text };
const forceSchema = z.object({ ...common, kind: z.literal("Applied force"), value: numberText, unit: z.enum(["", ...contributionUnits]) }).strict();
const massSchema = z.object({
  ...common, kind: z.literal("Member mass"), memberId: text, lengthRevision: text, sectionRevision: text,
  gravity: numberText, gravitySource: text, gravityRevision: text, direction: z.enum(["", "Positive", "Negative"]),
}).strict();
const revisionSchema = z.object({ combinationId: text, caseId: text, caseRevision: text, factorRevision: text }).strict();
export const MAX_CONTRIBUTIONS = 200;
export const loadContributionFormSchema = z.object({
  combinationId: text, revisions: z.array(revisionSchema).max(2000),
  entries: z.array(z.discriminatedUnion("kind", [forceSchema, massSchema])).max(MAX_CONTRIBUTIONS),
  binding: z.object({ projectId: text, fingerprint: text }).strict().nullable(),
}).strict();
export type LoadContributionForm = z.infer<typeof loadContributionFormSchema>;
export type ContributionEntry = LoadContributionForm["entries"][number];
export type ContributionRevision = LoadContributionForm["revisions"][number];

export function createEmptyLoadContributionForm(): LoadContributionForm {
  return { combinationId: "", revisions: [], entries: [], binding: null };
}
export function createContributionEntry(kind: ContributionEntry["kind"]): ContributionEntry {
  const fields = { caseId: "", itemId: "", source: "", revision: "" };
  return kind === "Applied force" ? { ...fields, kind, value: "", unit: "" } : {
    ...fields, kind, memberId: "", lengthRevision: "", sectionRevision: "",
    gravity: "", gravitySource: "", gravityRevision: "", direction: "",
  };
}
