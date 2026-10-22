import { z } from "zod";
import { FIRE_ESTIMATE_LABEL, FIRE_SCOPE_RULE } from "./firePolicy.ts";

const text = z.string().trim().min(1);
const hundredths = (v: number) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
const thousandths = (v: number) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6;
const area = z.object({ value: z.number().finite().positive().max(1_000_000).refine(hundredths, "At most two decimals."), sourceReference: text }).strict();
const length = z.object({ value: z.number().finite().positive().max(1_000_000).refine(thousandths, "At most three decimals."), sourceReference: text }).strict();

const zoneSchema = z.object({
  zoneId: text,
  // The floor area the zone has to cover, as the designer states it.
  areaM2: area,
  // Pipe length serving the zone as measured or drawn. Absent means not recorded.
  pipeLengthM: length.optional(),
}).strict();

const headSchema = z.object({
  headId: text,
  zoneId: text,
  // The floor area this head covers, as the designer or manufacturer states it. Never derived from spacing.
  coverageM2: area,
}).strict();

const hydrantSchema = z.object({ hydrantId: text, zoneId: text }).strict();

export const fireInputSchema = z.object({
  zones: z.array(zoneSchema).min(1),
  heads: z.array(headSchema),
  hydrants: z.array(hydrantSchema),
}).strict();

export type FireIssue =
  | { kind: "duplicate-zone-id"; zoneId: string }
  | { kind: "duplicate-head-id"; headId: string }
  | { kind: "duplicate-hydrant-id"; hydrantId: string }
  | { kind: "head-in-unknown-zone"; headId: string; zoneId: string }
  | { kind: "hydrant-in-unknown-zone"; hydrantId: string; zoneId: string }
  | { kind: "zone-has-no-heads"; zoneId: string }
  | { kind: "zone-coverage-below-area"; zoneId: string; coveredM2: number; areaM2: number };

const h = (v: number) => BigInt(Math.round(v * 100));
const mm = (v: number) => BigInt(Math.round(v * 1000));

/**
 * Compares supplied sprinkler and hydrant records zone by zone. A zone is covered when the summed
 * coverage the designer states for its heads is at least its area (equal is covered); the sum is exact in
 * hundredths of a square metre. A zone with no heads is reported, never treated as covered. Pipe length per
 * zone is given with an order length rounded UP to a whole metre, and is unknown (null) when none was
 * recorded, never zero. It applies no spacing, hazard class, density or water supply rule: coverage
 * comes only from the figures supplied, so passing is not a design or a compliance statement.
 */
export function checkFireServicesDraft(input: unknown) {
  const parsed = fireInputSchema.parse(input);
  const issues: FireIssue[] = [];

  const zones = new Map<string, (typeof parsed.zones)[number]>();
  for (const zone of parsed.zones) {
    if (zones.has(zone.zoneId)) issues.push({ kind: "duplicate-zone-id", zoneId: zone.zoneId });
    else zones.set(zone.zoneId, zone);
  }

  const headIds = new Set<string>();
  const coverage = new Map<string, { count: number; hundredths: bigint }>();
  for (const head of parsed.heads) {
    if (headIds.has(head.headId)) {
      issues.push({ kind: "duplicate-head-id", headId: head.headId });
      continue;
    }
    headIds.add(head.headId);
    if (!zones.has(head.zoneId)) {
      issues.push({ kind: "head-in-unknown-zone", headId: head.headId, zoneId: head.zoneId });
      continue;
    }
    const entry = coverage.get(head.zoneId) ?? { count: 0, hundredths: 0n };
    entry.count += 1;
    entry.hundredths += h(head.coverageM2.value);
    coverage.set(head.zoneId, entry);
  }

  const hydrantIds = new Set<string>();
  const hydrants = new Map<string, number>();
  for (const hydrant of parsed.hydrants) {
    if (hydrantIds.has(hydrant.hydrantId)) {
      issues.push({ kind: "duplicate-hydrant-id", hydrantId: hydrant.hydrantId });
      continue;
    }
    hydrantIds.add(hydrant.hydrantId);
    if (!zones.has(hydrant.zoneId)) {
      issues.push({ kind: "hydrant-in-unknown-zone", hydrantId: hydrant.hydrantId, zoneId: hydrant.zoneId });
      continue;
    }
    hydrants.set(hydrant.zoneId, (hydrants.get(hydrant.zoneId) ?? 0) + 1);
  }

  const zoneSummary = [...zones.values()].map((zone) => {
    const entry = coverage.get(zone.zoneId);
    if (!entry) {
      issues.push({ kind: "zone-has-no-heads", zoneId: zone.zoneId });
    } else if (entry.hundredths < h(zone.areaM2.value)) {
      issues.push({ kind: "zone-coverage-below-area", zoneId: zone.zoneId, coveredM2: Number(entry.hundredths) / 100, areaM2: zone.areaM2.value });
    }
    const pipeMm = zone.pipeLengthM ? mm(zone.pipeLengthM.value) : null;
    return {
      zoneId: zone.zoneId,
      areaM2: zone.areaM2.value,
      headCount: entry?.count ?? 0,
      coveredM2: entry ? Number(entry.hundredths) / 100 : null,
      covered: entry ? entry.hundredths >= h(zone.areaM2.value) : false,
      hydrantCount: hydrants.get(zone.zoneId) ?? 0,
      pipeLengthM: pipeMm === null ? null : Number(pipeMm) / 1000,
      pipeOrderLengthM: pipeMm === null ? null : Number((pipeMm + 999n) / 1000n),
    };
  });

  return {
    status: "draft-unverified" as const,
    estimateLabel: FIRE_ESTIMATE_LABEL,
    scopeRule: FIRE_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "fire-sprinkler-hydrant-schedule-v1" as const,
    zones: zoneSummary,
    consistent: issues.length === 0,
    issues,
    exclusions: ["hazard classification", "head spacing and obstruction rules", "design density and discharge", "hydraulic calculation", "water supply", "hydrant spacing and flow"] as const,
  };
}
