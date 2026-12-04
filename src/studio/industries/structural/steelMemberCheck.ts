import { z } from "zod";
import { STRUCTURAL_ESTIMATE_LABEL } from "./structuralPolicy.ts";

export const steelMemberFamilies = ["Hot-rolled steel", "Cold-formed steel"] as const;
export const steelActions = ["Axial tension", "Axial compression", "Shear", "Bending", "Torsion"] as const;
const forceUnits = ["N", "kN", "lbf", "kip"] as const;
const momentUnits = ["N mm", "N m", "kN m", "lbf in", "lbf ft", "kip in", "kip ft"] as const;
export const steelUnits = [...forceUnits, ...momentUnits] as const;
export const MAX_STEEL_CHECKS = 100;

const draftText = z.string().max(1000);
const numericText = z.string().max(80);
const rowSchema = z.object({
  name: draftText,
  action: z.enum(["", ...steelActions]),
  demand: numericText, demandUnit: z.enum(["", ...steelUnits]), demandSource: draftText,
  capacity: numericText, capacityUnit: z.enum(["", ...steelUnits]), capacitySource: draftText,
}).strict();

export const steelMemberCheckFormSchema = z.object({
  memberId: draftText, section: draftText, family: z.enum(["", ...steelMemberFamilies]),
  loadCase: draftText, method: draftText, methodRevision: draftText,
  checks: z.array(rowSchema).max(MAX_STEEL_CHECKS), calculated: z.boolean(),
}).strict();
export type SteelMemberCheckForm = z.infer<typeof steelMemberCheckFormSchema>;
export type SteelCheckRow = SteelMemberCheckForm["checks"][number];

export function createEmptySteelCheckRow(): SteelCheckRow {
  return { name: "", action: "", demand: "", demandUnit: "", demandSource: "", capacity: "", capacityUnit: "", capacitySource: "" };
}

export function createEmptySteelMemberCheckForm(): SteelMemberCheckForm {
  return { memberId: "", section: "", family: "", loadCase: "", method: "", methodRevision: "", checks: [createEmptySteelCheckRow()], calculated: false };
}

const required = (label: string) => draftText.trim().min(1, "Enter " + label + ".");
const magnitude = (label: string) => numericText.trim().regex(/^(?:\d+(?:\.\d*)?|\.\d+)$/, "Enter the " + label + " as a non-negative decimal magnitude.");
const suppliedRow = rowSchema.extend({
  name: required("a check name"), action: z.enum(steelActions, { error: "Choose an action." }),
  demand: magnitude("demand"), demandUnit: z.enum(steelUnits, { error: "Choose a demand unit." }), demandSource: required("the demand source"),
  capacity: magnitude("capacity").refine(value => Number(value) > 0, "Capacity must be greater than zero."),
  capacityUnit: z.enum(steelUnits, { error: "Choose a capacity unit." }), capacitySource: required("the capacity source"),
}).superRefine((row, ctx) => {
  if (row.demandUnit !== row.capacityUnit) {
    ctx.addIssue({ code: "custom", path: ["capacityUnit"], message: "Demand uses " + row.demandUnit + " and capacity uses " + row.capacityUnit + ". Convert the supplied values to the same unit before checking." });
  }
  const usesMoment = row.action === "Bending" || row.action === "Torsion";
  const compatible: readonly string[] = usesMoment ? momentUnits : forceUnits;
  if (!compatible.includes(row.demandUnit)) {
    ctx.addIssue({ code: "custom", path: ["demandUnit"], message: row.action + " requires a " + (usesMoment ? "moment" : "force") + " unit." });
  }
});

const suppliedMember = steelMemberCheckFormSchema.extend({
  memberId: required("the member ID"), section: required("the section designation"),
  family: z.enum(steelMemberFamilies, { error: "Choose a steel family." }),
  loadCase: required("the load case"), method: required("the supplied method reference"),
  methodRevision: required("the method revision"),
  checks: z.array(suppliedRow).min(1, "Add at least one check.").max(MAX_STEEL_CHECKS),
}).superRefine(({ checks }, ctx) => {
  const names = new Set<string>();
  checks.forEach((row, index) => {
    const key = row.name.toLowerCase();
    if (names.has(key)) ctx.addIssue({ code: "custom", path: ["checks", index, "name"], message: "Give each check a distinct name." });
    names.add(key);
  });
});

// The input is a validated, unsigned ordinary decimal. Its integer digits and scale
// let us rank ratios and detect ties without rounding either side of a comparison.
function decimalParts(value: string) {
  const [whole, fraction = ""] = value.split(".");
  return { digits: BigInt(whole + fraction), scale: 10n ** BigInt(fraction.length) };
}

function utilization(row: z.infer<typeof suppliedRow>) {
  const demand = decimalParts(row.demand);
  const capacity = decimalParts(row.capacity);
  return { numerator: demand.digits * capacity.scale, denominator: capacity.digits * demand.scale };
}

export function evaluateSteelMemberCheck(input: unknown) {
  const parsed = suppliedMember.safeParse(input);
  if (!parsed.success) {
    const issues = parsed.error.issues.map(issue => typeof issue.path[1] === "number"
      ? "Check " + (issue.path[1] + 1) + ". " + issue.message
      : issue.message);
    return { status: "needs-input" as const, issues };
  }

  const member = parsed.data;
  const ratios = member.checks.map(utilization);
  const highest = ratios.reduce((best, ratio) =>
    ratio.numerator * best.denominator > best.numerator * ratio.denominator ? ratio : best);
  const checks = member.checks.map((row, index) => {
    const { numerator, denominator } = ratios[index];
    return {
      ...row, utilization: Number(numerator) / Number(denominator),
      relation: numerator > denominator ? "above" : numerator < denominator ? "below" : "at",
      governing: numerator * highest.denominator === highest.numerator * denominator,
    };
  });
  return {
    status: "draft-unverified" as const, estimateLabel: STRUCTURAL_ESTIMATE_LABEL, verifiedQuoteEligible: false as const,
    ruleset: "structural-steel-supplied-capacity-v1" as const,
    memberId: member.memberId, section: member.section, family: member.family, loadCase: member.loadCase,
    method: member.method, methodRevision: member.methodRevision, checks,
    governingChecks: checks.filter(row => row.governing).map(row => row.name),
  };
}
