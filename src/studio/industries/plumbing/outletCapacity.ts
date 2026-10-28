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
}).strict();

const outletSchema = z.object({
  outletId: text,
  // The capacity the user states for this outlet. There is no table of outlet sizes
  // here and no capacity is ever defaulted or looked up.
  capacityM3PerSecond: operand,
  // The catchments that discharge to this outlet, each with the area the user gives.
  catchments: z.array(catchmentSchema).min(1),
}).strict();

export const outletCapacityInputSchema = z.object({
  // The design event the user is working to. There is no built-in design storm,
  // return period or ARI value in this module and none is ever assumed.
  designRainfallIntensityMmPerHour: operand,
  outlets: z.array(outletSchema).min(1),
}).strict();

export type OutletCapacityIssue =
  | {
      kind: "outlet-over-capacity";
      outletId: string;
      flowM3PerSecond: number;
      capacityM3PerSecond: number;
      utilisationPercent: number;
    }
  | { kind: "duplicate-outlet-id"; outletId: string }
  | { kind: "duplicate-catchment-id"; catchmentId: string };

// The relationships this module computes, with every unit stated.
// One square metre under 1 mm/h of rain collects 1 litre per hour, and one cubic
// metre per second is 3,600,000 litres per hour.
const LITRES_PER_HOUR_PER_M3_PER_SECOND = 3_600_000;
const OUTLET_FLOW_FORMULA =
  "flow (m3/s) = catchment area (m2) x design rainfall intensity (mm/h) / 3,600,000 (m2 x mm/h is litres per hour; 1 m3/s is 3,600,000 L/h)";
const OUTLET_UTILISATION_FORMULA =
  "utilisation (percent) = outlet flow (m3/s) / outlet capacity (m3/s) x 100";

/**
 * Checks every outlet against the capacity the user states for it, at the design
 * rainfall intensity the user states for the job. The flow into an outlet is the sum
 * over its catchments of the catchment area times that intensity. Square metres
 * times millimetres per hour is litres per hour, so the product is divided by
 * 3,600,000 to give cubic metres per second.
 * Nothing here selects a design storm, a return period or an ARI, and no outlet
 * capacity is defaulted: both numbers are the user's, cited and unverified.
 * A flow equal to the stated capacity is within it.
 * A repeated outlet id is reported and the outlet counted once, and a catchment id
 * repeated anywhere in the input is reported and its area counted once, so a
 * duplicated entry never doubles the flow into an outlet.
 * The result is draft arithmetic over supplied operands, not a stormwater design.
 */
export function checkOutletCapacityDraft(input: unknown) {
  const parsed = outletCapacityInputSchema.parse(input);
  const issues: OutletCapacityIssue[] = [];
  const intensityMmPerHour = parsed.designRainfallIntensityMmPerHour.value;

  const seenOutlets = new Set<string>();
  const seenCatchments = new Set<string>();
  const outlets: Array<{
    outletId: string;
    capacityM3PerSecond: number;
    catchmentIds: string[];
    flowM3PerSecond: number;
    withinCapacity: boolean;
    utilisationPercent: number;
  }> = [];
  let totalCatchmentAreaM2 = 0;

  for (const outlet of parsed.outlets) {
    // A repeated outlet id is reported and the outlet counted once, so its capacity
    // and its catchments are never added a second time.
    if (seenOutlets.has(outlet.outletId)) {
      issues.push({ kind: "duplicate-outlet-id", outletId: outlet.outletId });
      continue;
    }
    seenOutlets.add(outlet.outletId);

    const catchmentIds: string[] = [];
    let outletAreaM2 = 0;
    for (const catchment of outlet.catchments) {
      // A catchment id repeated anywhere in the input is counted once and reported, so
      // the same area is never carried by two outlets.
      if (seenCatchments.has(catchment.catchmentId)) {
        issues.push({ kind: "duplicate-catchment-id", catchmentId: catchment.catchmentId });
        continue;
      }
      seenCatchments.add(catchment.catchmentId);
      catchmentIds.push(catchment.catchmentId);
      totalCatchmentAreaM2 += catchment.areaM2.value;
      outletAreaM2 += catchment.areaM2.value;
    }
    // m2 x mm/h is litres per hour; / 3,600,000 is cubic metres per second.
    const flowM3PerSecond = (outletAreaM2 * intensityMmPerHour) / LITRES_PER_HOUR_PER_M3_PER_SECOND;

    const capacityM3PerSecond = outlet.capacityM3PerSecond.value;
    // A flow equal to the stated capacity is within it.
    const withinCapacity = flowM3PerSecond <= capacityM3PerSecond;
    const utilisationPercent = (flowM3PerSecond / capacityM3PerSecond) * 100;
    if (!withinCapacity) {
      issues.push({
        kind: "outlet-over-capacity",
        outletId: outlet.outletId,
        flowM3PerSecond,
        capacityM3PerSecond,
        utilisationPercent,
      });
    }

    outlets.push({
      outletId: outlet.outletId,
      capacityM3PerSecond,
      catchmentIds,
      flowM3PerSecond,
      withinCapacity,
      utilisationPercent,
    });
  }

  return {
    status: "draft-unverified" as const,
    estimateLabel: PLUMBING_ESTIMATE_LABEL,
    scopeRule: PLUMBING_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "plumbing-outlet-capacity-v1" as const,
    // The design event is carried whole: the intensity the user chose and the
    // reference they gave for it.
    designEvent: {
      designRainfallIntensityMmPerHour: intensityMmPerHour,
      sourceReference: parsed.designRainfallIntensityMmPerHour.sourceReference,
    },
    // The same intensity as a plain number, in the shape the other plumbing modules
    // use for it.
    designRainfallIntensityMmPerHour: intensityMmPerHour,
    outlets,
    totals: {
      outletCount: outlets.length,
      catchmentCount: seenCatchments.size,
      totalCatchmentAreaM2,
      // Taken from the total area counted, so the total is not rounded once per outlet.
      totalFlowM3PerSecond: (totalCatchmentAreaM2 * intensityMmPerHour) / LITRES_PER_HOUR_PER_M3_PER_SECOND,
      totalCapacityM3PerSecond: outlets.reduce((sum, outlet) => sum + outlet.capacityM3PerSecond, 0),
      outletsOverCapacity: outlets.filter((outlet) => !outlet.withinCapacity).length,
    },
    formula: {
      flow: OUTLET_FLOW_FORMULA,
      utilisation: OUTLET_UTILISATION_FORMULA,
    },
    issues,
    exclusions: [
      "design rainfall intensity, return period and ARI selection",
      "rainfall depth, duration and temporal distribution",
      "catchment area derivation from roof geometry",
      "surface coefficients, depression storage and infiltration",
      "outlet, grate, pit, downpipe and pipe sizing",
      "overflow, ponding and stormwater system performance",
      "certification of compliance with any plumbing, drainage or stormwater standard",
    ] as const,
  };
}
