import { connectionDemandFormSchema, connectionDetailOptions, connectionForceUnits, type ConnectionDemandForm } from "./connectionDemandForm.ts";
import { evaluateStructuralForm, structuralFormSchema, type StructuralForm } from "./structuralForm.ts";
import { structuralFingerprint } from "./structuralReport.ts";

export type ConnectionDemandContext = { projectId?: string; structuralForm: unknown };
const status = { status: "draft-unverified", verifiedQuoteEligible: false } as const;
type Refusal = typeof status & { ok: false; error: string };
type Review = { fingerprint: string; reviewer: string; reviewedAt: string };
type Linked = typeof status & {
  ok: true; projectId: string; review: Review; detailKind: string; detailId: string; directionBasis: string;
  member: StructuralForm["members"][number]; loadCase: StructuralForm["loadCases"][number]; forces: ConnectionDemandForm["forces"];
};
const refusal = (value: unknown): Refusal => ({
  ...status, ok: false, error: value instanceof Error ? value.message : "The connection force could not be linked.",
});
function required(value: string, label: string) {
  if (!value.trim()) throw Error(`Enter the ${label}.`);
  return value.trim();
}
function parse(input: unknown) {
  const result = connectionDemandFormSchema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw Error(`Connection demand ${issue.path.join(".")}: ${issue.message}`);
  }
  return result.data;
}
function single<T>(matches: T[], label: string) {
  if (!matches.length) throw Error(`The selected ${label} is missing from the reviewed worksheet.`);
  if (matches.length > 1) throw Error(`The reviewed worksheet has duplicate matches for this ${label}.`);
  return matches[0];
}

function inspect(form: ConnectionDemandForm, context: ConnectionDemandContext) {
  const projectId = context.projectId;
  if (typeof projectId !== "string" || !projectId.trim() || projectId.length > 1000) throw Error("Open an active project before binding a connection demand.");
  if (form.binding && form.binding.projectId !== projectId) throw Error("This demand is bound to a different project. Start a new record for the active project.");
  const parsed = structuralFormSchema.safeParse(context.structuralForm);
  if (!parsed.success) throw Error("The active structural worksheet could not be read.");
  const sheet = parsed.data, review = sheet.review;
  if (!review) throw Error("Record a review of the member schedule and load cases before linking forces.");
  if (!review.reviewer.trim() || !review.reviewedAt.trim()) throw Error("The worksheet review needs its reviewer and date.");
  if (structuralFingerprint(sheet) !== review.fingerprint) throw Error("The worksheet review is out of date. Check its changed inputs before linking forces.");

  if (!connectionDetailOptions.some(item => item.value === form.detailKind)) throw Error("Select a connection, base plate or anchor.");
  required(form.detailId, "connection detail identifier");
  required(form.directionBasis, "direction and sign convention");
  const memberId = required(form.memberId, "member identifier"), caseId = required(form.caseId, "load case identifier");
  const member = single(sheet.members.filter(row => row.memberId.trim() === memberId), "member");
  single(sheet.sections.filter(row => row.sectionId.trim() === member.sectionId.trim()), "member section");
  const loadCase = single(sheet.loadCases.filter(row => row.caseId.trim() === caseId), "load case");
  const unit = loadCase.unit.trim();
  if (!connectionForceUnits.some(forceUnit => forceUnit === unit)) throw Error(`The selected case needs a supported force unit. Its unit is "${unit}".`);
  // Reuse the worksheet's operand, member-length and mass/gravity checks. The combination total
  // is deliberately never used as a reaction or as an end force.
  const evaluation = evaluateStructuralForm(sheet);
  if (evaluation.error || !evaluation.result?.memberSchedule || !evaluation.result.loadCombinations) {
    throw Error(`The member and load case must belong to a calculable worksheet. ${evaluation.error ?? "Complete both schedules."}`);
  }
  const components = new Set<string>();
  for (const [index, force] of form.forces.entries()) {
    const label = `force ${index + 1}`, component = required(force.component, `${label} component`).toLowerCase();
    if (components.has(component)) throw Error(`Duplicate force component "${force.component.trim()}". Use one record per signed component.`);
    components.add(component);
    const magnitude = force.value.trim();
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(magnitude) || Math.abs(Number(magnitude)) > Number.MAX_SAFE_INTEGER) {
      throw Error(`Enter a signed decimal value within the supported range for ${label}. Zero is accepted when supplied.`);
    }
    if (force.unit !== unit) throw Error(`The ${label} unit must match the reviewed load case unit (${unit}).`);
    required(force.sourceReference, `${label} source reference`);
    required(force.sourceRevision, `${label} source revision or date`);
  }
  const { calculated: _calculated, binding: _binding, ...demand } = form;
  return { projectId, review, member, loadCase, demand };
}

/** Attach the exact demand to an existing, current worksheet review in the host's active project. */
export function bindConnectionDemand(input: unknown, context: ConnectionDemandContext): { ok: true; value: ConnectionDemandForm } | Refusal {
  try {
    const form = parse(input), { projectId, review, demand } = inspect(form, context);
    // Own a separate copy so editing a live draft cannot also edit its saved evidence.
    return { ok: true, value: { ...form, binding: { projectId, ...review, demand: structuredClone(demand) }, calculated: true } };
  } catch (error) { return refusal(error); }
}

/** Revalidate on read, including project copies, restored drafts and edits to a checked worksheet. */
export function evaluateConnectionDemand(input: unknown, context: ConnectionDemandContext): Linked | Refusal {
  try {
    const form = parse(input), { projectId, review, member, loadCase, demand } = inspect(form, context);
    const pin = form.binding;
    if (!pin) throw Error("Bind these forces to the reviewed member and load case.");
    if (pin.fingerprint !== review.fingerprint || pin.reviewer !== review.reviewer || pin.reviewedAt !== review.reviewedAt) {
      throw Error("The member and load case now have a different worksheet review. Bind again to use that review.");
    }
    // Both objects have just passed the same ordered field schema, including the force rows.
    if (JSON.stringify(pin.demand) !== JSON.stringify(demand)) throw Error("The supplied demand has changed since binding. Review the values and bind again.");
    return { ...status, ok: true, projectId, review, member, loadCase, detailKind: form.detailKind, detailId: form.detailId,
      directionBasis: form.directionBasis, forces: form.forces };
  } catch (error) { return refusal(error); }
}
