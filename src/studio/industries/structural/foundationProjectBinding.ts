import { checkFoundationInteraction, foundationInteractionDraftSchema, type FoundationInteractionDraft } from "./foundationInteraction.ts";
import { evaluateStructuralForm, structuralFormSchema, type StructuralForm } from "./structuralForm.ts";
import { structuralFingerprint } from "./structuralReport.ts";

export type FoundationProjectContext = { projectId?: string; structuralForm: unknown };
type Load = StructuralForm["loadCases"][number];

function unique<T>(matches: T[], label: string): T {
  if (matches.length !== 1) throw Error("The reviewed schedule must contain exactly one matching " + label + ".");
  return matches[0];
}

function milli(raw: string, name: string) {
  const value = raw.trim();
  if (!/^(?:\d+(?:\.\d{0,3})?|\.\d{1,3})$/.test(value)) {
    throw Error("The " + name + " must be an explicit nonnegative decimal with up to three decimal places.");
  }
  const [whole, decimals = ""] = value.split(".");
  return BigInt(whole || "0") * 1000n + BigInt(decimals.padEnd(3, "0"));
}

// Compare exact billionths of a kN. A tabulated mass times the recorded gravity is in newtons.
function scheduledForce(load: Load): bigint {
  const unit = load.unit.trim();
  if (load.magnitude.trim()) {
    const factors = new Map([["N", 1000n], ["kN", 1_000_000n], ["MN", 1_000_000_000n]]);
    const factor = factors.get(unit);
    if (!factor) throw Error("Use a reviewed compression case stated in N, kN or MN.");
    return milli(load.magnitude, "scheduled compressive force") * factor;
  }
  if (unit !== "kN") throw Error("A reviewed mass and gravity case must give kN.");
  return milli(load.massKg, "scheduled mass") * milli(load.gravityMPerS2, "scheduled gravity");
}

function inspect(input: unknown, context: FoundationProjectContext) {
  const draft = foundationInteractionDraftSchema.safeParse(input);
  if (!draft.success) throw Error("The saved foundation record could not be read.");
  const arithmetic = checkFoundationInteraction(draft.data);
  if (!arithmetic.ok) throw Error(arithmetic.error);
  const projectId = context.projectId;
  if (typeof projectId !== "string" || !projectId.trim() || projectId.length > 1000) throw Error("Open an active project before linking foundation loads.");
  const parsed = structuralFormSchema.safeParse(context.structuralForm);
  if (!parsed.success) throw Error("The active structural worksheet could not be read.");
  const sheet = parsed.data;
  const review = sheet.review;
  if (!review?.reviewer.trim() || !review.reviewedAt.trim()) throw Error("Record a named and dated review of the member and load schedule before checking the foundation.");
  if (review.fingerprint !== structuralFingerprint(sheet)) throw Error("The schedule review is out of date. Review the changed structural inputs before checking the foundation.");
  const record = arithmetic.record;
  const member = unique(sheet.members.filter(row => row.memberId.trim() === record.memberId), "member");
  unique(sheet.sections.filter(row => row.sectionId.trim() === member.sectionId.trim()), "member section");
  const load = unique(sheet.loadCases.filter(row => row.caseId.trim() === record.loadCase), "load case");
  const result = evaluateStructuralForm(sheet);
  if (!result.result?.memberSchedule?.consistent || !result.result.loadCombinations?.consistent) {
    throw Error("Complete a consistent member and load schedule before checking the foundation. " + result.error);
  }
  const entry = record.loadSource, cited = entry.reference + " (rev " + entry.revision + ")";
  const scheduledSource = load.sourceReference.trim();
  if (scheduledSource !== entry.reference && scheduledSource !== cited) throw Error("The foundation's load source must match the source reference on the reviewed case.");
  const declaredRevision = /\s+\(rev ([^()]+)\)$/i.exec(scheduledSource);
  if (declaredRevision && declaredRevision[1].trim() !== entry.revision) throw Error("The load source revision conflicts with the revision on the reviewed case.");
  if (scheduledForce(load) !== milli(record.serviceLoadKn, "foundation service load") * 1_000_000n) {
    throw Error("The total foundation service load must equal the reviewed case value in compatible force units.");
  }
  const { binding, calculated: _calculated, ...inputs } = draft.data;
  const link = { projectId, ...review, section: member.sectionId.trim(), scheduledUnit: load.unit.trim(), scheduledSource };
  return { record, link, projectId, inputs, binding, review, draft: draft.data };
}

const failure = (exception: unknown) => ({ ok: false as const,
  error: exception instanceof Error ? exception.message : "The foundation load could not be linked to its project." });

export function bindFoundationInteraction(input: unknown, context: FoundationProjectContext) {
  try {
    const { draft, projectId, inputs, review } = inspect(input, context);
    const value: FoundationInteractionDraft = { ...draft, calculated: true, binding: { projectId, ...review, inputs: structuredClone(inputs) } };
    return { ok: true as const, value };
  } catch (error) { return failure(error); }
}

/** Recheck the live project and the complete pinned case every time a checked result is displayed. */
export function checkProjectFoundationInteraction(input: unknown, context: FoundationProjectContext) {
  try {
    const { record, link, projectId, inputs, binding, review } = inspect(input, context);
    if (!binding) throw Error("Check the foundation record to link it to this project's reviewed schedule.");
    if (binding.projectId !== projectId) throw Error("This foundation is linked to another project. Check it in the active project before using its result.");
    if (binding.fingerprint !== review.fingerprint || binding.reviewer !== review.reviewer || binding.reviewedAt !== review.reviewedAt) {
      throw Error("The schedule review has changed since this foundation was linked. Check the foundation record again.");
    }
    if (JSON.stringify(binding.inputs) !== JSON.stringify(inputs)) throw Error("The foundation inputs have changed since their schedule link. Check the foundation record again.");
    return { ok: true as const, record, link };
  } catch (error) { return failure(error); }
}
