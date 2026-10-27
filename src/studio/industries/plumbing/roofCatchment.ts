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

const catchmentSchema = z.object({
  catchmentId: text,
  areaM2: operand,
  // The outlet the catchment discharges to. An absent field means the catchment is
  // not connected to an outlet yet: that is reported, never assumed away.
  outletId: text.optional(),
}).strict();

export const roofCatchmentInputSchema = z.object({
  // The design rainfall intensity for this run, supplied and cited by the user.
  // There is no built-in design storm, return period or ARI value in this module.
  designRainfallIntensityMmPerHour: operand,
  catchments: z.array(catchmentSchema).min(1),
}).strict();

export type RoofCatchmentIssue =
  | { kind: "unassigned-catchment"; catchmentId: string }
  | { kind: "duplicate-catchment-id"; catchmentId: string };

// The one relationship this module computes, with every unit stated.
export const ROOF_CATCHMENT_FORMULA =
  "flow (m3/s) = catchment area (m2) x design rainfall intensity (mm/h) / 3,600,000 (m2 x mm/h is litres per hour; 1 m3/s is 3,600,000 L/h)";

// One square metre under 1 mm/h of rain collects 1 litre per hour, and one cubic
// metre per second is 3,600,000 litres per hour.
const LITRES_PER_HOUR_PER_M3_PER_SECOND = 3_600_000;
const flowFromArea = (areaM2: number, intensityMmPerHour: number) =>
  (areaM2 * intensityMmPerHour) / LITRES_PER_HOUR_PER_M3_PER_SECOND;

/**
 * Turns supplied roof catchment areas and one supplied design rainfall intensity into
 * design flow in cubic metres per second, then sums that flow per outlet.
 * The intensity is always the user's: nothing here selects a design storm, a return
 * period or an ARI, and the areas are taken as entered rather than read off a roof
 * plan. Square metres times millimetres per hour is litres per hour, so the product
 * is divided by 3,600,000 to give cubic metres per second.
 * A catchment with no outlet keeps its flow in the total and is reported instead of
 * being dropped, so a missing connection never quietly removes flow.
 * The result is draft arithmetic, not a stormwater design.
 */
export function calculateRoofCatchmentDraft(input: unknown) {
  const parsed = roofCatchmentInputSchema.parse(input);
  const issues: RoofCatchmentIssue[] = [];
  const intensityMmPerHour = parsed.designRainfallIntensityMmPerHour.value;

  const seen = new Set<string>();
  const catchments: Array<{
    catchmentId: string;
    outletId: string | null;
    areaM2: number;
    flowM3PerS: number;
  }> = [];
  for (const catchment of parsed.catchments) {
    // A repeated id is reported and its area counted once, so the total is not doubled.
    if (seen.has(catchment.catchmentId)) {
      issues.push({ kind: "duplicate-catchment-id", catchmentId: catchment.catchmentId });
      continue;
    }
    seen.add(catchment.catchmentId);
    if (catchment.outletId === undefined) {
      issues.push({ kind: "unassigned-catchment", catchmentId: catchment.catchmentId });
    }
    catchments.push({
      catchmentId: catchment.catchmentId,
      outletId: catchment.outletId ?? null,
      areaM2: catchment.areaM2.value,
      flowM3PerS: flowFromArea(catchment.areaM2.value, intensityMmPerHour),
    });
  }

  // An outlet's flow is taken from the summed area it drains, so the sum is not
  // rounded once per catchment.
  const outletMap = new Map<string, { outletId: string; catchmentIds: string[]; areaM2: number }>();
  for (const catchment of catchments) {
    // An unassigned catchment keeps its flow in the total but joins no outlet.
    if (catchment.outletId === null) continue;
    const outlet = outletMap.get(catchment.outletId) ?? { outletId: catchment.outletId, catchmentIds: [], areaM2: 0 };
    outlet.catchmentIds.push(catchment.catchmentId);
    outlet.areaM2 += catchment.areaM2;
    outletMap.set(catchment.outletId, outlet);
  }
  const outlets = [...outletMap.values()].map((outlet) => ({
    outletId: outlet.outletId,
    catchmentIds: outlet.catchmentIds,
    flowM3PerS: flowFromArea(outlet.areaM2, intensityMmPerHour),
  }));

  return {
    status: "draft-unverified" as const,
    estimateLabel: PLUMBING_ESTIMATE_LABEL,
    scopeRule: PLUMBING_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "plumbing-roof-catchment-v1" as const,
    designRainfallIntensityMmPerHour: intensityMmPerHour,
    catchments,
    outlets,
    // The total counts every catchment, including the ones with no outlet.
    totalFlowM3PerS: flowFromArea(catchments.reduce((sum, catchment) => sum + catchment.areaM2, 0), intensityMmPerHour),
    formula: ROOF_CATCHMENT_FORMULA,
    issues,
    exclusions: [
      "design rainfall intensity, return period and ARI selection",
      "rainfall depth, duration and temporal distribution",
      "catchment area derivation from roof geometry",
      "surface coefficients, depression storage and infiltration",
      "gutter, downpipe, pit and pipe sizing",
      "overflow, ponding and stormwater system performance",
    ] as const,
  };
}
