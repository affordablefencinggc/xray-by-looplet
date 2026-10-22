import { z } from "zod";
import { STRUCTURAL_ESTIMATE_LABEL, STRUCTURAL_SCOPE_RULE } from "./structuralPolicy.ts";

const text = z.string().trim().min(1);
const threeDecimals = (v: number) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6;
const positiveThree = z.number().finite().positive().max(100_000).refine(threeDecimals, "At most three decimals.");

const librarySchema = z.object({
  diameterMm: z.number().int().positive().max(200),
  // Mass per metre in kg/m for this bar size, from the supplier's table as supplied. Never derived from a density.
  massKgPerM: z.object({ value: positiveThree, sourceReference: text }).strict(),
}).strict();

const barSchema = z.object({
  // A bar mark is unique across the schedule.
  mark: text,
  diameterMm: z.number().int().positive().max(200),
  count: z.number().int().positive().max(1_000_000),
  // Cut length of one bar in metres, as drawn or bent. Bending allowances are the detailer's, already included.
  cutLength: z.object({ value: positiveThree, sourceReference: text }).strict(),
}).strict();

export const barScheduleInputSchema = z.object({
  library: z.array(librarySchema),
  bars: z.array(barSchema).min(1),
}).strict();

export type BarScheduleIssue =
  | { kind: "duplicate-library-diameter"; diameterMm: number }
  | { kind: "duplicate-bar-mark"; mark: string }
  | { kind: "diameter-not-in-library"; mark: string; diameterMm: number };

const milli = (v: number) => BigInt(Math.round(v * 1000));

/**
 * Totals reinforcement bars by diameter: bar count, total length in exact millimetres, an order length
 * rounded UP to a whole metre per diameter (never down), and mass only where the supplier's mass per metre
 * for that diameter was supplied. A diameter with no library entry has unknown mass (null), never zero,
 * and its length is still totalled. Marks are unique; a repeated mark is reported and counted once. No
 * lap, cover, hook or bending allowance is added, and no stock length, cutting pattern or density is held.
 */
export function calculateBarScheduleDraft(input: unknown) {
  const parsed = barScheduleInputSchema.parse(input);
  const issues: BarScheduleIssue[] = [];

  const library = new Map<number, bigint>();
  for (const entry of parsed.library) {
    if (library.has(entry.diameterMm)) issues.push({ kind: "duplicate-library-diameter", diameterMm: entry.diameterMm });
    else library.set(entry.diameterMm, milli(entry.massKgPerM.value));
  }

  const marks = new Set<string>();
  const totals = new Map<number, { barCount: number; lengthMm: bigint; massNumerator: bigint; marks: string[] }>();
  for (const bar of parsed.bars) {
    if (marks.has(bar.mark)) {
      issues.push({ kind: "duplicate-bar-mark", mark: bar.mark });
      continue;
    }
    marks.add(bar.mark);
    const entry = totals.get(bar.diameterMm) ?? { barCount: 0, lengthMm: 0n, massNumerator: 0n, marks: [] };
    const lengthMm = BigInt(bar.count) * milli(bar.cutLength.value);
    entry.barCount += bar.count;
    entry.lengthMm += lengthMm;
    entry.marks.push(bar.mark);
    const gramsPerMetre = library.get(bar.diameterMm);
    if (gramsPerMetre === undefined) issues.push({ kind: "diameter-not-in-library", mark: bar.mark, diameterMm: bar.diameterMm });
    // mass (kg) = length (mm) x mass per metre (g/m) / 1,000,000
    else entry.massNumerator += lengthMm * gramsPerMetre;
    totals.set(bar.diameterMm, entry);
  }

  const byDiameter = [...totals.entries()].sort((a, b) => a[0] - b[0]).map(([diameterMm, entry]) => ({
    diameterMm,
    marks: entry.marks,
    barCount: entry.barCount,
    totalLengthM: Number(entry.lengthMm) / 1000,
    orderLengthM: Number((entry.lengthMm + 999n) / 1000n),
    massKg: library.has(diameterMm) ? Number(entry.massNumerator) / 1_000_000 : null,
  }));

  return {
    status: "draft-unverified" as const,
    estimateLabel: STRUCTURAL_ESTIMATE_LABEL,
    scopeRule: STRUCTURAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "structural-bar-schedule-v1" as const,
    byDiameter,
    totalMassKg: byDiameter.length > 0 && byDiameter.every((row) => row.massKg !== null)
      ? byDiameter.reduce((sum, row) => sum + row.massKg!, 0)
      : null,
    consistent: issues.length === 0,
    issues,
    exclusions: ["laps, cover, hooks and bending allowances", "stock lengths and cutting patterns", "bar design and detailing checks", "density", "waste beyond the order rounding"] as const,
  };
}
