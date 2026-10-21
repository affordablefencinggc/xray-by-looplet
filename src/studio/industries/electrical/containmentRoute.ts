import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";

const text = z.string().trim().min(1);
const operand = z.object({
  value: z.number().finite().positive().max(Number.MAX_SAFE_INTEGER),
  sourceReference: text,
}).strict();

const segmentSchema = z.object({ segmentId: text, lengthM: operand }).strict();

const routeSchema = z.object({
  routeId: text,
  // Circuits carried by this containment run. A circuit listed on several routes
  // travels them in series, so its cable length is the sum of those routes.
  circuitIds: z.array(text).min(1),
  segments: z.array(segmentSchema).min(1),
  // Terminations, drops and slack are the designer's allowance, never defaulted here.
  allowanceM: operand.optional(),
}).strict();

export const containmentInputSchema = z.object({
  routes: z.array(routeSchema).min(1),
}).strict().superRefine((input, context) => {
  const routeIds = new Set<string>();
  input.routes.forEach((route, routeIndex) => {
    if (routeIds.has(route.routeId)) context.addIssue({ code: "custom", path: ["routes", routeIndex, "routeId"], message: "Route IDs must be unique." });
    routeIds.add(route.routeId);
    const segmentIds = new Set<string>();
    route.segments.forEach((segment, segmentIndex) => {
      if (segmentIds.has(segment.segmentId)) context.addIssue({ code: "custom", path: ["routes", routeIndex, "segments", segmentIndex, "segmentId"], message: "Segment IDs must be unique within a route." });
      segmentIds.add(segment.segmentId);
    });
    if (new Set(route.circuitIds).size !== route.circuitIds.length) {
      context.addIssue({ code: "custom", path: ["routes", routeIndex, "circuitIds"], message: "A circuit may be listed once per route." });
    }
  });
});

/**
 * Totals containment route lengths from supplied segment lengths and turns them into a
 * per-circuit cable length. `routeLengthM` is the figure to hand to the voltage-drop
 * check; `orderLengthM` rounds that up to a whole metre for purchasing, never down.
 * Lengths are as entered and are not authenticated against a drawing here.
 */
export function calculateContainmentDraft(input: unknown) {
  const parsed = containmentInputSchema.parse(input);
  const routes = parsed.routes.map((route) => {
    const segmentsM = route.segments.reduce((sum, segment) => sum + segment.lengthM.value, 0);
    const allowanceM = route.allowanceM?.value ?? 0;
    return {
      routeId: route.routeId,
      circuitIds: route.circuitIds,
      segmentsM,
      allowanceM,
      lengthM: segmentsM + allowanceM,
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
    ruleset: "electrical-containment-route-v1" as const,
    routes,
    circuits: [...byCircuit.entries()].map(([circuitId, entry]) => ({
      circuitId,
      routeIds: entry.routeIds,
      routeLengthM: entry.routeLengthM,
      orderLengthM: Math.ceil(entry.routeLengthM),
    })),
    exclusions: ["cable selection", "tray or conduit fill", "support spacing", "bend radius", "waste beyond the supplied allowance"] as const,
  };
}
