import { z } from "zod";
import { PLUMBING_ESTIMATE_LABEL, PLUMBING_SCOPE_RULE } from "./plumbingPolicy.ts";

const text = z.string().trim().min(1);
const MAX = Number.MAX_SAFE_INTEGER;

// Every operand is a positive, finite quantity capped at the safe-integer ceiling and
// carries the reference the designer took it from. Nothing is inferred from a default.
const operand = z.object({
  value: z.number().finite().positive().max(MAX),
  sourceReference: text,
}).strict();

const runSchema = z.object({
  runId: text,
  material: text,
  nominalDiameterMm: operand,
  lengthM: operand,
  // Fitting counts and insulation lengths are entered by the designer. An absent field
  // means "not supplied", which stays null and is never read as zero.
  fittings: operand.optional(),
  insulationLengthM: operand.optional(),
}).strict();

export const pipeScheduleInputSchema = z.object({
  runs: z.array(runSchema).min(1),
}).strict();

export type PipeScheduleIssue =
  | { kind: "duplicate-run-id"; runId: string };

/**
 * Totals supplied pipe runs into a material takeoff by material and nominal diameter.
 * Purchased length rounds UP to a whole metre per group and never down. A missing
 * optional quantity stays null: a group whose runs do not all carry an insulation
 * length reports no insulation length rather than a partial total.
 * Lengths are as entered and are not authenticated against a drawing here.
 */
export function calculatePipeScheduleDraft(input: unknown) {
  const parsed = pipeScheduleInputSchema.parse(input);
  const issues: PipeScheduleIssue[] = [];

  const seen = new Set<string>();
  const runs: Array<{
    runId: string;
    material: string;
    nominalDiameterMm: number;
    lengthM: number;
    fittings: number | null;
    insulationLengthM: number | null;
  }> = [];
  for (const run of parsed.runs) {
    if (seen.has(run.runId)) {
      issues.push({ kind: "duplicate-run-id", runId: run.runId });
      continue;
    }
    seen.add(run.runId);
    runs.push({
      runId: run.runId,
      material: run.material,
      nominalDiameterMm: run.nominalDiameterMm.value,
      lengthM: run.lengthM.value,
      fittings: run.fittings?.value ?? null,
      insulationLengthM: run.insulationLengthM?.value ?? null,
    });
  }

  const groups = new Map<string, {
    material: string;
    nominalDiameterMm: number;
    runIds: string[];
    totalLengthM: number;
    fittings: number;
    fittingsComplete: boolean;
    insulationLengthM: number;
    insulationComplete: boolean;
  }>();
  for (const run of runs) {
    const key = `${run.material}|${run.nominalDiameterMm}`;
    const group = groups.get(key) ?? {
      material: run.material,
      nominalDiameterMm: run.nominalDiameterMm,
      runIds: [],
      totalLengthM: 0,
      fittings: 0,
      fittingsComplete: true,
      insulationLengthM: 0,
      insulationComplete: true,
    };
    group.runIds.push(run.runId);
    group.totalLengthM += run.lengthM;
    // A single run without the quantity leaves the group total unknown, not short.
    if (run.fittings === null) group.fittingsComplete = false;
    else if (group.fittingsComplete) group.fittings += run.fittings;
    if (run.insulationLengthM === null) group.insulationComplete = false;
    else if (group.insulationComplete) group.insulationLengthM += run.insulationLengthM;
    groups.set(key, group);
  }

  const groupList = [...groups.values()].map((group) => ({
    material: group.material,
    nominalDiameterMm: group.nominalDiameterMm,
    runIds: group.runIds,
    totalLengthM: group.totalLengthM,
    orderLengthM: Math.ceil(group.totalLengthM),
    fittings: group.fittingsComplete ? group.fittings : null,
    insulationLengthM: group.insulationComplete ? group.insulationLengthM : null,
  }));

  const sumKnown = (values: Array<number | null>) =>
    values.every((value) => value !== null) ? values.reduce<number>((sum, value) => sum + value!, 0) : null;

  return {
    status: "draft-unverified" as const,
    estimateLabel: PLUMBING_ESTIMATE_LABEL,
    scopeRule: PLUMBING_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "plumbing-pipe-schedule-v1" as const,
    runs,
    groups: groupList,
    totals: {
      totalLengthM: runs.reduce((sum, run) => sum + run.lengthM, 0),
      // Each material and diameter group is purchased on its own length, so the total
      // order is the sum of the group orders.
      orderLengthM: groupList.reduce((sum, group) => sum + group.orderLengthM, 0),
      fittings: sumKnown(runs.map((run) => run.fittings)),
      insulationLengthM: sumKnown(runs.map((run) => run.insulationLengthM)),
    },
    issues,
    exclusions: [
      "pipe sizing and material selection",
      "pressure loss and velocity checking",
      "support spacing and hanger types",
      "insulation thickness and specification",
      "fitting and fitting counts derived from a routing model",
      "waste and cutting allowance beyond the supplied order rounding",
    ] as const,
  };
}
