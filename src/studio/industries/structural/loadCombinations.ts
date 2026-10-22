import { z } from "zod";
import { STRUCTURAL_ESTIMATE_LABEL, STRUCTURAL_SCOPE_RULE } from "./structuralPolicy.ts";

const text = z.string().trim().min(1);
const threeDecimals = (v: number) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6;
const signed = z.number().finite().min(-1_000_000).max(1_000_000).refine((v) => v !== 0, "Must not be zero.").refine(threeDecimals, "At most three decimals.");
const positive = z.number().finite().positive().max(1_000_000).refine(threeDecimals, "At most three decimals.");

const loadCaseSchema = z.object({
  caseId: text,
  description: text,
  unit: text,
  // Either a magnitude in `unit` (signed: a negative value is an opposing action such as uplift) ...
  magnitude: signed.optional(),
  // ... or a mass converted to a weight with a gravity the designer supplies. Never a built-in constant.
  massKg: positive.optional(),
  gravityMPerS2: positive.optional(),
  sourceReference: text,
}).strict().superRefine((load, context) => {
  const hasMagnitude = load.magnitude !== undefined;
  const hasMass = load.massKg !== undefined || load.gravityMPerS2 !== undefined;
  if (hasMagnitude === hasMass) context.addIssue({ code: "custom", path: ["magnitude"], message: "Give either a magnitude or a mass with a gravity, not both and not neither." });
  if (hasMass && (load.massKg === undefined || load.gravityMPerS2 === undefined)) context.addIssue({ code: "custom", path: ["gravityMPerS2"], message: "A mass needs a supplied gravity." });
  if (hasMass && load.unit !== "kN") context.addIssue({ code: "custom", path: ["unit"], message: "A mass converted with a gravity gives kN." });
});

const combinationSchema = z.object({
  combinationId: text,
  description: text,
  // The factor on each case. Supplied by the designer from their cited basis; this module holds none.
  factors: z.array(z.object({ caseId: text, factor: positive, sourceReference: text }).strict()).min(1),
}).strict();

export const loadCombinationsInputSchema = z.object({
  cases: z.array(loadCaseSchema).min(1),
  combinations: z.array(combinationSchema).min(1),
}).strict();

export type LoadCombinationIssue =
  | { kind: "duplicate-case-id"; caseId: string }
  | { kind: "duplicate-combination-id"; combinationId: string }
  | { kind: "combination-names-unknown-case"; combinationId: string; caseId: string }
  | { kind: "case-listed-twice-in-combination"; combinationId: string; caseId: string }
  | { kind: "combination-mixes-units"; combinationId: string; units: string[] }
  | { kind: "case-used-by-no-combination"; caseId: string };

// Every case value is held in units of 1e-9 and every factor in thousandths, so a product is in 1e-12.
const SCALE = 1_000_000_000_000;
const milli = (v: number) => BigInt(Math.round(v * 1000));

/**
 * Sums factor x load for each combination in exact integers. A mass case becomes a weight in kN as
 * mass x the supplied gravity / 1000. Combinations that name an unknown case, repeat a case, or mix units
 * are reported and not totalled (null), never summed across units. A case no combination uses is reported.
 * This applies only the factors the designer supplies: it holds no load factor, combination rule, gravity
 * or standard, and it is not a design check.
 */
export function combineLoadsDraft(input: unknown) {
  const parsed = loadCombinationsInputSchema.parse(input);
  const issues: LoadCombinationIssue[] = [];

  const cases = new Map<string, { unit: string; scaled: bigint }>();
  for (const load of parsed.cases) {
    if (cases.has(load.caseId)) {
      issues.push({ kind: "duplicate-case-id", caseId: load.caseId });
      continue;
    }
    // magnitude (3 dp) -> x1e9/1e3 = x1e6 ; mass x gravity /1000 (kN): m_milli x g_milli / 1e6 / 1e3 => x 1e-9 -> numerator / 1e9
    const scaled = load.magnitude !== undefined
      ? milli(load.magnitude) * 1_000_000n
      : milli(load.massKg!) * milli(load.gravityMPerS2!);
    cases.set(load.caseId, { unit: load.unit, scaled });
  }

  const used = new Set<string>();
  const combinationIds = new Set<string>();
  const combinations = parsed.combinations.flatMap((combination) => {
    if (combinationIds.has(combination.combinationId)) {
      issues.push({ kind: "duplicate-combination-id", combinationId: combination.combinationId });
      return [];
    }
    combinationIds.add(combination.combinationId);
    let blocked = false;
    const seen = new Set<string>();
    const units = new Set<string>();
    let sum = 0n;
    for (const entry of combination.factors) {
      if (seen.has(entry.caseId)) {
        issues.push({ kind: "case-listed-twice-in-combination", combinationId: combination.combinationId, caseId: entry.caseId });
        blocked = true;
        continue;
      }
      seen.add(entry.caseId);
      const load = cases.get(entry.caseId);
      if (!load) {
        issues.push({ kind: "combination-names-unknown-case", combinationId: combination.combinationId, caseId: entry.caseId });
        blocked = true;
        continue;
      }
      used.add(entry.caseId);
      units.add(load.unit);
      sum += milli(entry.factor) * load.scaled;
    }
    if (units.size > 1) {
      issues.push({ kind: "combination-mixes-units", combinationId: combination.combinationId, units: [...units].sort() });
      blocked = true;
    }
    return [{
      combinationId: combination.combinationId,
      unit: blocked || units.size === 0 ? null : [...units][0],
      value: blocked ? null : Number(sum) / SCALE,
    }];
  });

  for (const id of cases.keys()) if (!used.has(id)) issues.push({ kind: "case-used-by-no-combination", caseId: id });

  return {
    status: "draft-unverified" as const,
    estimateLabel: STRUCTURAL_ESTIMATE_LABEL,
    scopeRule: STRUCTURAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "structural-load-combinations-v1" as const,
    combinations,
    consistent: issues.length === 0,
    issues,
    exclusions: ["load factors and combination rules", "load determination", "gravity value", "member checks", "analysis"] as const,
  };
}
