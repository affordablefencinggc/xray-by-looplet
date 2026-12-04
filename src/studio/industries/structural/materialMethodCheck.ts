import { z } from "zod";
import { STRUCTURAL_ESTIMATE_LABEL } from "./structuralPolicy.ts";

export const memberMaterials = ["Timber", "Masonry", "Composite"] as const;
export const materialEquations = ["Direct supplied capacity", "Capacity times supplied factor"] as const;
export const materialQuantities = ["Force", "Moment", "Stress"] as const;
const force = ["N", "kN", "lbf", "kip"] as const;
const moment = ["N mm", "N m", "kN m", "lbf in", "lbf ft", "kip in", "kip ft"] as const;
const stress = ["Pa", "kPa", "MPa", "psi", "ksi"] as const;
export const materialUnits = [...force, ...moment, ...stress] as const;
const unitsFor = { Force: force, Moment: moment, Stress: stress };

const text = z.string().max(1000);
const numeric = z.string().max(80);
const recordSchema = z.object({
  memberId: text, loadCase: text, condition: text, method: text, methodIssuer: text,
  methodRevision: text, methodSource: text, limitations: text,
  equation: z.enum(["", ...materialEquations]), quantity: z.enum(["", ...materialQuantities]),
  demand: numeric, demandUnit: z.enum(["", ...materialUnits]), demandSource: text,
  capacity: numeric, capacityUnit: z.enum(["", ...materialUnits]), capacitySource: text,
  factor: numeric, factorSource: text, calculated: z.boolean(),
}).strict();

export const materialMethodCheckFormSchema = z.object({
  material: z.enum(["", ...memberMaterials]),
  records: z.object({
    Timber: recordSchema.optional(), Masonry: recordSchema.optional(), Composite: recordSchema.optional(),
  }).strict(),
}).strict();

export type MaterialMethodCheckForm = z.infer<typeof materialMethodCheckFormSchema>;
export type MaterialMethodRecord = z.infer<typeof recordSchema>;
export type MemberMaterial = typeof memberMaterials[number];

export function createEmptyMaterialMethodCheckForm(): MaterialMethodCheckForm {
  return { material: "", records: {} };
}

export function createEmptyMaterialMethodRecord(): MaterialMethodRecord {
  return {
    memberId: "", loadCase: "", condition: "", method: "", methodIssuer: "", methodRevision: "",
    methodSource: "", limitations: "", equation: "", quantity: "", demand: "", demandUnit: "",
    demandSource: "", capacity: "", capacityUnit: "", capacitySource: "", factor: "", factorSource: "", calculated: false,
  };
}

const required = (label: string) => text.trim().min(1, "Enter " + label + ".");
const decimal = /^(?:\d+(?:\.\d*)?|\.\d+)$/;
const magnitude = (label: string) => numeric.trim().regex(decimal, "Enter " + label + " as a non-negative decimal magnitude.");
const suppliedRecord = recordSchema.extend({
  memberId: required("the member ID"), loadCase: required("the load case"),
  condition: required("the material condition or assembly"), method: required("the declared method"),
  methodIssuer: required("the method issuer or author"), methodRevision: required("the method edition or revision"),
  methodSource: required("the method source"), limitations: required("the method limitations for this member"),
  equation: z.enum(materialEquations, { error: "Choose the equation stated by the supplied method." }),
  quantity: z.enum(materialQuantities, { error: "Choose the type of quantity." }),
  demand: magnitude("the demand"), demandUnit: z.enum(materialUnits, { error: "Choose a demand unit." }), demandSource: required("the demand source"),
  capacity: magnitude("the capacity").refine(v => Number(v) > 0, "Capacity must be greater than zero."),
  capacityUnit: z.enum(materialUnits, { error: "Choose a capacity unit." }), capacitySource: required("the capacity source"),
  factor: numeric.trim(), factorSource: text.trim(),
}).superRefine((record, ctx) => {
  const issue = (field: keyof MaterialMethodRecord, message: string) => ctx.addIssue({ code: "custom", path: [field], message });
  if (record.demandUnit !== record.capacityUnit) {
    issue("capacityUnit", "Demand uses " + record.demandUnit + " and capacity uses " + record.capacityUnit + ". Convert both records to the same unit.");
  }
  const compatible: readonly string[] = unitsFor[record.quantity];
  if (!compatible.includes(record.demandUnit)) {
    issue("demandUnit", record.demandUnit + " is incompatible with " + record.quantity.toLowerCase() + ".");
  }
  if (record.equation === "Capacity times supplied factor") {
    if (!decimal.test(record.factor) || Number(record.factor) <= 0) issue("factor", "Supply a positive decimal capacity factor.");
    if (!record.factorSource) issue("factorSource", "Enter the source of the capacity factor.");
  } else if (record.factor || record.factorSource) {
    issue("factor", "The direct equation takes only the supplied capacity. Remove the factor and its source.");
  }
});

// Decimal operands retain their exact scale through multiplication and comparison.
function parts(raw: string) {
  const [whole, decimals = ""] = raw.split(".");
  return { numerator: BigInt(whole + decimals), denominator: 10n ** BigInt(decimals.length) };
}

function needsInput(issues: string[]) {
  return { status: "needs-input" as const, issues };
}

export function evaluateMaterialMethodCheck(input: unknown) {
  const parsed = materialMethodCheckFormSchema.safeParse(input);
  if (!parsed.success) return needsInput(parsed.error.issues.map(issue => issue.message));
  const { material, records } = parsed.data;
  if (!material) return needsInput(["Choose a material."]);
  const checked = suppliedRecord.safeParse(records[material] ?? createEmptyMaterialMethodRecord());
  if (!checked.success) return needsInput(checked.error.issues.map(issue => issue.message));

  const row = checked.data;
  const demand = parts(row.demand);
  const capacity = parts(row.capacity);
  const scaled = row.equation === "Capacity times supplied factor";
  if (scaled) {
    const factor = parts(row.factor);
    capacity.numerator *= factor.numerator;
    capacity.denominator *= factor.denominator;
  }
  const numerator = demand.numerator * capacity.denominator;
  const denominator = demand.denominator * capacity.numerator;
  return {
    status: "draft-unverified" as const, estimateLabel: STRUCTURAL_ESTIMATE_LABEL,
    ruleset: "structural-supplied-material-method-v1" as const, verifiedQuoteEligible: false as const,
    material, memberId: row.memberId, loadCase: row.loadCase, condition: row.condition,
    method: row.method, methodIssuer: row.methodIssuer, methodRevision: row.methodRevision,
    methodSource: row.methodSource, limitations: row.limitations, equation: row.equation, quantity: row.quantity,
    demand: { value: row.demand, unit: row.demandUnit, source: row.demandSource },
    capacity: { value: row.capacity, unit: row.capacityUnit, source: row.capacitySource },
    factor: scaled ? { value: row.factor, source: row.factorSource } : null,
    effectiveCapacity: Number(capacity.numerator) / Number(capacity.denominator),
    utilization: Number(numerator) / Number(denominator),
    relation: numerator > denominator ? "above" : numerator < denominator ? "below" : "at",
  };
}
