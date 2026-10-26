import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";

const text = z.string().trim().min(1);
const operand = z.object({
  value: z.number().finite().positive().max(Number.MAX_SAFE_INTEGER),
  sourceReference: text,
}).strict();
const clearanceOperand = z.object({
  value: z.number().finite().min(0).max(Number.MAX_SAFE_INTEGER),
  sourceReference: text,
}).strict();
const percentOperand = z.object({ value: z.number().finite().min(0).max(100), sourceReference: text }).strict();
const pointSchema = z.object({ x: z.number().finite(), y: z.number().finite() }).strict();
const segmentSchema = z.object({ segmentId: text, lengthM: operand }).strict();

export const containmentPlanRouteBindingSchema = z.object({
  entityId: text,
  revision: z.number().int().positive(),
  sheet: z.number().int().nonnegative(),
  documentId: text,
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
  calibrationId: text,
  calibrationFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  points: z.array(pointSchema).min(2).max(500),
}).strict();
export type ContainmentPlanRouteBinding = z.infer<typeof containmentPlanRouteBindingSchema>;

export type ContainmentPlanRouteSource = ContainmentPlanRouteBinding & {
  label: string;
  sourceName: string;
  available: boolean;
  unavailableReason: string | null;
  segmentLengthsM: readonly number[] | null;
};
export type ContainmentPlanRouteState = {
  sheet: number;
  unavailableReason: string | null;
  routes: readonly ContainmentPlanRouteSource[];
};

export function containmentPlanRouteBindingFromSource(source: ContainmentPlanRouteSource): ContainmentPlanRouteBinding {
  if (!source.available || source.unavailableReason || source.segmentLengthsM === null) {
    throw new Error(source.unavailableReason ?? "This plan route is not ready to measure.");
  }
  return containmentPlanRouteBindingSchema.parse({
    entityId: source.entityId,
    revision: source.revision,
    sheet: source.sheet,
    documentId: source.documentId,
    sourceSha256: source.sourceSha256,
    calibrationId: source.calibrationId,
    calibrationFingerprint: source.calibrationFingerprint,
    points: source.points,
  });
}

export function sameContainmentPlanRouteBinding(
  binding: ContainmentPlanRouteBinding,
  source: ContainmentPlanRouteSource,
): boolean {
  return binding.entityId === source.entityId
    && binding.revision === source.revision
    && binding.sheet === source.sheet
    && binding.documentId === source.documentId
    && binding.sourceSha256 === source.sourceSha256
    && binding.calibrationId === source.calibrationId
    && binding.calibrationFingerprint === source.calibrationFingerprint
    && JSON.stringify(binding.points) === JSON.stringify(source.points);
}

/** Returns an actionable stale/unavailable reason, or null when the exact saved route is live. */
export function containmentPlanRouteIssue(
  binding: ContainmentPlanRouteBinding,
  state: ContainmentPlanRouteState | undefined,
): string | null {
  if (!state) return "This plan route is unavailable. Reopen the active source drawing before calculating.";
  if (state.sheet !== binding.sheet) return "This plan route is on a different sheet. Select its source sheet before calculating.";
  const source = state.routes.find((route) => route.entityId === binding.entityId);
  if (!source) return "This plan route is no longer available. Select the current measured route again.";
  if (!source.available || source.unavailableReason) return source.unavailableReason ?? "This plan route cannot be measured yet.";
  if (!source.segmentLengthsM || source.segmentLengthsM.length !== binding.points.length - 1) {
    return "This plan route has no current segment measurements. Redraw or reselect it before calculating.";
  }
  if (!sameContainmentPlanRouteBinding(binding, source)) {
    return "This plan route no longer matches current plan geometry or calibration. Refresh the route before calculating.";
  }
  return null;
}

const clearanceSchema = z.object({
  clearanceId: text,
  label: text,
  measuredMm: clearanceOperand,
  requiredMm: clearanceOperand,
}).strict();

const routeSchema = z.object({
  routeId: text,
  // Circuits carried by this containment run. A circuit listed on several routes
  // travels them in series, so its cable length is the sum of those routes.
  circuitIds: z.array(text).min(1),
  // Legacy/manual rows remain available for routes that have not been linked to a plan trace.
  segments: z.array(segmentSchema).default([]),
  // Terminations, drops and slack are the designer's allowance, never defaulted here.
  allowanceM: operand.optional(),
  planBinding: containmentPlanRouteBindingSchema.nullable().optional(),
  usableAreaMm2: operand.optional(),
  maximumFillPercent: percentOperand.optional(),
  clearances: z.array(clearanceSchema).default([]),
}).strict().superRefine((route, context) => {
  if (!route.planBinding && route.segments.length === 0) {
    context.addIssue({ code: "custom", path: ["segments"], message: "A manual route needs at least one measured segment." });
  }
  const segmentIds = new Set<string>();
  route.segments.forEach((segment, segmentIndex) => {
    if (segmentIds.has(segment.segmentId)) context.addIssue({ code: "custom", path: ["segments", segmentIndex, "segmentId"], message: "Segment IDs must be unique within a route." });
    segmentIds.add(segment.segmentId);
  });
  if (new Set(route.circuitIds).size !== route.circuitIds.length) {
    context.addIssue({ code: "custom", path: ["circuitIds"], message: "A circuit may be listed once per route." });
  }
  const clearanceIds = new Set<string>();
  route.clearances.forEach((clearance, index) => {
    if (clearanceIds.has(clearance.clearanceId)) context.addIssue({ code: "custom", path: ["clearances", index, "clearanceId"], message: "Clearance IDs must be unique within a route." });
    clearanceIds.add(clearance.clearanceId);
  });
});

const cableSchema = z.object({
  cableId: text,
  circuitId: text,
  count: z.number().int().positive().max(100_000),
  diameterMm: operand,
}).strict();
const cableTableSchema = z.object({
  tableId: text,
  revision: text,
  sourceReference: text,
  cables: z.array(cableSchema).min(1),
}).strict().superRefine((table, context) => {
  const ids = new Set<string>();
  table.cables.forEach((cable, index) => {
    if (ids.has(cable.cableId)) context.addIssue({ code: "custom", path: ["cables", index, "cableId"], message: "Cable IDs must be unique within the supplied table." });
    ids.add(cable.cableId);
  });
});

export const containmentInputSchema = z.object({
  routes: z.array(routeSchema).min(1),
  cableTable: cableTableSchema.optional(),
}).strict().superRefine((input, context) => {
  const routeIds = new Set<string>();
  input.routes.forEach((route, routeIndex) => {
    if (routeIds.has(route.routeId)) context.addIssue({ code: "custom", path: ["routes", routeIndex, "routeId"], message: "Route IDs must be unique." });
    routeIds.add(route.routeId);
  });
});

type ContainmentCalculationOptions = {
  planRoutes?: ContainmentPlanRouteState;
  circuitIds?: readonly string[];
};

/**
 * Totals containment route lengths and cable lengths. Plan-bound route segments
 * are accepted only when their exact source run, revision, points and calibration
 * still match the live plan. Fill and clearance comparisons use only the values
 * and limits the person supplied; no standard values are embedded here.
 */
export function calculateContainmentDraft(input: unknown, options: ContainmentCalculationOptions = {}) {
  const parsed = containmentInputSchema.parse(input);
  const knownCircuits = new Set(options.circuitIds ?? []);
  const routes = parsed.routes.map((route, routeIndex) => {
    let segmentLengthsM: number[];
    let planSource: { entityId: string; label: string; sourceName: string; sheet: number; documentId: string; sourceSha256: string; calibrationId: string } | null = null;
    if (route.planBinding) {
      const issue = containmentPlanRouteIssue(route.planBinding, options.planRoutes);
      if (issue) throw new Error(`Route ${routeIndex + 1} (${route.routeId}): ${issue}`);
      const source = options.planRoutes!.routes.find((entry) => entry.entityId === route.planBinding!.entityId)!;
      segmentLengthsM = [...source.segmentLengthsM!];
      planSource = {
        entityId: source.entityId, label: source.label, sourceName: source.sourceName, sheet: source.sheet,
        documentId: source.documentId, sourceSha256: source.sourceSha256, calibrationId: source.calibrationId,
      };
    } else {
      segmentLengthsM = route.segments.map((segment) => segment.lengthM.value);
    }
    if (segmentLengthsM.some((length) => !Number.isFinite(length) || length <= 0)) {
      throw new Error(`Route ${routeIndex + 1} (${route.routeId}): every plan segment must have a positive measured length.`);
    }
    const segmentsM = segmentLengthsM.reduce((sum, length) => sum + length, 0);
    const allowanceM = route.allowanceM?.value ?? 0;
    if (!Number.isFinite(segmentsM) || !Number.isFinite(segmentsM + allowanceM)) {
      throw new Error(`Route ${routeIndex + 1} (${route.routeId}): route length is outside the supported numeric range.`);
    }
    const requiresFill = Boolean(route.planBinding || parsed.cableTable);
    let fill: {
      cableAreaMm2: number;
      usableAreaMm2: number;
      fillPercent: number;
      maximumFillPercent: number;
      withinMaximum: boolean;
      tableId: string;
      tableRevision: string;
      tableSourceReference: string;
    } | null = null;
    if (requiresFill) {
      if (!parsed.cableTable) throw new Error(`Route ${routeIndex + 1} (${route.routeId}): add a supplied cable diameter table before calculating fill.`);
      if (!route.usableAreaMm2) throw new Error(`Route ${routeIndex + 1} (${route.routeId}): enter the usable internal area and its source reference.`);
      if (!route.maximumFillPercent) throw new Error(`Route ${routeIndex + 1} (${route.routeId}): enter the maximum fill percentage and its source reference.`);
      const cableIds = new Set(parsed.cableTable.cables.map((cable) => cable.circuitId));
      for (const circuitId of route.circuitIds) {
        if (!knownCircuits.has(circuitId)) throw new Error(`Route ${routeIndex + 1}: ${circuitId} is not listed in the electrical circuit records.`);
        if (!cableIds.has(circuitId)) throw new Error(`Route ${routeIndex + 1}: the supplied cable table has no diameter row for ${circuitId}.`);
      }
      const routeCables = parsed.cableTable.cables.filter((cable) => route.circuitIds.includes(cable.circuitId));
      const cableAreaMm2 = routeCables.reduce((sum, cable) => sum + cable.count * Math.PI * ((cable.diameterMm.value / 2) ** 2), 0);
      const fillPercent = cableAreaMm2 / route.usableAreaMm2.value * 100;
      if (!Number.isFinite(cableAreaMm2) || !Number.isFinite(fillPercent)) {
        throw new Error(`Route ${routeIndex + 1} (${route.routeId}): supplied diameter and area figures exceed the supported numeric range.`);
      }
      fill = {
        cableAreaMm2,
        usableAreaMm2: route.usableAreaMm2.value,
        fillPercent,
        maximumFillPercent: route.maximumFillPercent.value,
        withinMaximum: fillPercent <= route.maximumFillPercent.value,
        tableId: parsed.cableTable.tableId,
        tableRevision: parsed.cableTable.revision,
        tableSourceReference: parsed.cableTable.sourceReference,
      };
    }
    const clearanceFindings = route.clearances.map((clearance) => ({
      clearanceId: clearance.clearanceId,
      label: clearance.label,
      measuredMm: clearance.measuredMm.value,
      measuredSourceReference: clearance.measuredMm.sourceReference,
      requiredMm: clearance.requiredMm.value,
      requiredSourceReference: clearance.requiredMm.sourceReference,
      status: clearance.measuredMm.value < clearance.requiredMm.value ? "below-required" as const : "meets-required" as const,
    }));
    return {
      routeId: route.routeId,
      circuitIds: route.circuitIds,
      segmentLengthsM,
      segmentsM,
      allowanceM,
      lengthM: segmentsM + allowanceM,
      planSource,
      fill,
      clearanceFindings,
    };
  });

  const byCircuit = new Map<string, { routeIds: string[]; routeLengthM: number }>();
  for (const route of routes) {
    for (const circuitId of route.circuitIds) {
      const entry = byCircuit.get(circuitId) ?? { routeIds: [], routeLengthM: 0 };
      entry.routeIds.push(route.routeId);
      entry.routeLengthM += route.lengthM;
      byCircuit.set(circuitId, entry);
    }
  }

  return {
    status: "draft-unverified" as const,
    estimateLabel: ELECTRICAL_ESTIMATE_LABEL,
    scopeRule: ELECTRICAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "electrical-containment-route-v2" as const,
    routes,
    circuits: [...byCircuit.entries()].map(([circuitId, entry]) => ({
      circuitId,
      routeIds: entry.routeIds,
      routeLengthM: entry.routeLengthM,
      orderLengthM: Math.ceil(entry.routeLengthM),
    })),
    exclusions: ["cable selection", "standards-based fill and clearance limits", "support spacing", "bend radius", "waste beyond the supplied allowance"] as const,
  };
}
