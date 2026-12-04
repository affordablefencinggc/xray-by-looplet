import { z } from "zod";
import { STRUCTURAL_ESTIMATE_LABEL } from "./structuralPolicy.ts";

const text = z.string().max(240);
const numberText = z.string().max(32);
const referenceSchema = z.object({ reference: text, revision: text }).strict();

// A saved draft may contain blanks or partially typed numbers. Validation for a result is separate.
export const concreteMemberDraftSchema = z.object({
  family: z.enum(["reinforced", "prestressed"]),
  memberId: text, loadCase: text, stage: text, method: text,
  reinforcementSource: referenceSchema, serviceSource: referenceSchema,
  detailSource: referenceSchema, criteriaSource: referenceSchema,
  includePassiveBars: z.boolean(),
  barMark: text, barCount: numberText, barAreaMm2: numberText, requiredAreaMm2: numberText,
  serviceMeasure: z.enum(["deflection", "crack width"]), serviceValueMm: numberText, serviceLimitMm: numberText,
  detailMark: text, detailMeasure: z.enum(["cover", "spacing", "lap"]),
  detailDirection: z.enum(["minimum", "maximum"]), detailValueMm: numberText, detailLimitMm: numberText,
  tendonMark: text, tendonCount: numberText, initialPerTendonKn: numberText, lossPerTendonKn: numberText,
  calculated: z.boolean(),
}).strict();

export type ConcreteMemberDraft = z.infer<typeof concreteMemberDraftSchema>;
type Source = z.infer<typeof referenceSchema>;
type Direction = ConcreteMemberDraft["detailDirection"];

export function createEmptyConcreteMemberDraft(): ConcreteMemberDraft {
  const reference = () => ({ reference: "", revision: "" });
  return {
    family: "reinforced", memberId: "", loadCase: "", stage: "", method: "",
    reinforcementSource: reference(), serviceSource: reference(), detailSource: reference(), criteriaSource: reference(),
    includePassiveBars: true, barMark: "", barCount: "", barAreaMm2: "", requiredAreaMm2: "",
    serviceMeasure: "deflection", serviceValueMm: "", serviceLimitMm: "",
    detailMark: "", detailMeasure: "cover", detailDirection: "minimum", detailValueMm: "", detailLimitMm: "",
    tendonMark: "", tendonCount: "", initialPerTendonKn: "", lossPerTendonKn: "", calculated: false,
  };
}

function required(raw: string, label: string): string {
  const value = raw.trim();
  if (!value) throw Error("Enter " + label + ".");
  return value;
}

function source(input: Source, label: string): Source {
  return { reference: required(input.reference, label + " reference"), revision: required(input.revision, label + " revision") };
}

function count(raw: string, label: string): bigint {
  const value = raw.trim();
  if (!/^\d{1,9}$/.test(value) || BigInt(value) < 1n) throw Error(label + " must be a positive whole number with up to nine digits.");
  return BigInt(value);
}

// Fixed-point thousandths retain equality near a supplied boundary and avoid unsafe count x area products.
function magnitude(raw: string, label: string, positive = false): bigint {
  const value = raw.trim();
  if (!/^(?:\d{1,9}(?:\.\d{0,3})?|\.\d{1,3})$/.test(value)) {
    throw Error("Enter " + label + " as a nonnegative decimal with up to nine whole digits and three fractional digits.");
  }
  const [whole, fraction = ""] = value.split(".");
  const result = BigInt(whole || "0") * 1000n + BigInt(fraction.padEnd(3, "0"));
  if (positive && result === 0n) throw Error(label + " must be greater than zero.");
  return result;
}

function decimal(value: bigint): string {
  const absolute = value < 0n ? -value : value;
  const fraction = String(absolute % 1000n).padStart(3, "0").replace(/0+$/, "");
  return (value < 0n ? "-" : "") + String(absolute / 1000n) + (fraction ? "." + fraction : "");
}

function comparison(label: string, mark: string, unit: string, actual: bigint, bound: bigint, direction: Direction,
  calculation: string, actualSource: Source, boundSource: Source) {
  const margin = direction === "minimum" ? actual - bound : bound - actual;
  return { label, mark, unit, actual: decimal(actual), bound: decimal(bound), direction, margin: decimal(margin),
    relation: actual < bound ? "below" : actual > bound ? "above" : "equal to", calculation, actualSource, boundSource };
}

function evaluate(draft: ConcreteMemberDraft) {
  const memberId = required(draft.memberId, "the member identifier");
  const loadCase = required(draft.loadCase, "the load case");
  const stage = required(draft.stage, "the member stage");
  const method = required(draft.method, "the supplied method or calculation reference");
  const reinforcement = source(draft.reinforcementSource, "the reinforcement schedule");
  const service = source(draft.serviceSource, "the service calculation");
  const detail = source(draft.detailSource, "the detail drawing");
  const criteria = source(draft.criteriaSource, "the supplied criteria");
  const comparisons = [];

  if (draft.family === "reinforced" || draft.includePassiveBars) {
    const mark = required(draft.barMark, "the bar mark");
    const bars = count(draft.barCount, "Bar count");
    const area = magnitude(draft.barAreaMm2, "area per bar", true);
    const minimum = magnitude(draft.requiredAreaMm2, "the required bar area");
    comparisons.push(comparison("Passive reinforcement area", mark, "mm²", bars * area, minimum, "minimum",
      String(bars) + " bars × " + decimal(area) + " mm² per bar", reinforcement, criteria));
  }

  const measured = magnitude(draft.serviceValueMm, "the service " + draft.serviceMeasure + " magnitude");
  const maximum = magnitude(draft.serviceLimitMm, "the service " + draft.serviceMeasure + " limit");
  comparisons.push(comparison("Service " + draft.serviceMeasure, stage, "mm", measured, maximum, "maximum",
    "Supplied " + draft.serviceMeasure + " magnitude", service, criteria));

  const mark = required(draft.detailMark, "the detail mark or location");
  const dimension = magnitude(draft.detailValueMm, "the recorded " + draft.detailMeasure);
  const boundary = magnitude(draft.detailLimitMm, "the detail " + draft.detailDirection);
  comparisons.push(comparison("Detail " + draft.detailMeasure, mark, "mm", dimension, boundary, draft.detailDirection,
    "Recorded " + draft.detailMeasure, detail, criteria));

  let prestress = null;
  if (draft.family === "prestressed") {
    const tendonMark = required(draft.tendonMark, "the tendon mark");
    const tendons = count(draft.tendonCount, "Tendon count");
    const initial = magnitude(draft.initialPerTendonKn, "initial force per tendon", true);
    const loss = magnitude(draft.lossPerTendonKn, "loss per tendon");
    if (loss > initial) throw Error("The supplied loss exceeds the initial force per tendon.");
    const effective = initial - loss;
    prestress = { mark: tendonMark, count: String(tendons), initialPerTendonKn: decimal(initial), lossPerTendonKn: decimal(loss),
      effectivePerTendonKn: decimal(effective), effectiveTotalKn: decimal(tendons * effective),
      scheduleSource: reinforcement, lossSource: service };
  }
  return { label: STRUCTURAL_ESTIMATE_LABEL, family: draft.family, memberId, loadCase, stage, method, comparisons, prestress };
}

/** Reconcile one declared case. A result is withheld in full if a required value or revision is absent. */
export function checkConcreteMember(input: unknown) {
  const parsed = concreteMemberDraftSchema.safeParse(input);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path.join(".") || "record";
    return { ok: false as const, error: "Invalid concrete draft field: " + field + "." };
  }
  try { return { ok: true as const, record: evaluate(parsed.data) }; }
  catch (error) { return { ok: false as const, error: error instanceof Error ? error.message : "The concrete record could not be checked." }; }
}
