import { z } from "zod";

export const TEMP_WORKS_LABEL = "Draft temporary works and lift record — compares supplied figures, is not a lift plan or an engineering check";

const text = z.string().trim().min(1);
const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Not a real calendar date.");
const positive = z.number().finite().positive().max(Number.MAX_SAFE_INTEGER);
// Masses carry at most three decimals of a kilogram so a hook load is added in exact grams, never with floating-point drift.
const grams = (value: number) => Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-6;
const massKg = z.number().finite().positive().max(1_000_000_000).refine(grams, "At most three decimals.");
const massKgOrZero = z.number().finite().nonnegative().max(1_000_000_000).refine(grams, "At most three decimals.");
const milli = (value: number) => BigInt(Math.round(value * 1000));

const temporaryWorkSchema = z.object({
  itemId: text,
  description: text,
  designedBy: text,
  checkedBy: text.optional(),
  approvedBy: text.optional(),
  approvedOn: calendarDate.optional(),
  // The first date the item is relied on.
  inUseFrom: calendarDate,
}).strict();

const liftSchema = z.object({
  liftId: text,
  craneId: text,
  radiusM: positive,
  loadKg: massKg,
  riggingKg: massKgOrZero,
  hookBlockKg: massKgOrZero,
}).strict();

const craneSchema = z.object({
  craneId: text,
  // Capacity at each tabulated radius, from the manufacturer's chart as supplied. Never interpolated.
  chart: z.array(z.object({ radiusM: positive, capacityKg: massKg }).strict()).min(1),
}).strict();

export const temporaryWorksInputSchema = z.object({
  temporaryWorks: z.array(temporaryWorkSchema),
  cranes: z.array(craneSchema),
  lifts: z.array(liftSchema),
}).strict();

export type LiftSummary = { liftId: string; hookLoadKg: number; capacityKg: number | null; utilisationPercent: number | null; withinCapacity: boolean | null };

export type TemporaryWorksIssue =
  | { kind: "duplicate-item-id"; itemId: string }
  | { kind: "not-approved-before-use"; itemId: string }
  | { kind: "approved-after-first-use"; itemId: string; approvedOn: string; inUseFrom: string }
  | { kind: "approval-missing-approver-or-date"; itemId: string }
  | { kind: "not-independently-checked"; itemId: string }
  | { kind: "duplicate-crane-id"; craneId: string }
  | { kind: "duplicate-chart-radius"; craneId: string; radiusM: number }
  | { kind: "duplicate-lift-id"; liftId: string }
  | { kind: "lift-for-unknown-crane"; liftId: string; craneId: string }
  | { kind: "radius-beyond-chart"; liftId: string; radiusM: number }
  | { kind: "lift-over-capacity"; liftId: string; hookLoadKg: number; capacityKg: number };

/**
 * Checks temporary works approvals and crane lifts against supplied figures. A temporary work item is
 * relied on safely only when it has a checker different from its designer and an approver and approval
 * date on or before its first use. A lift's hook load is load plus rigging plus hook block; capacity is
 * read from the supplied chart at the first tabulated radius at or beyond the planned radius, never
 * interpolated, so the check errs towards the lower capacity. A planned radius beyond the last tabulated
 * radius has no capacity and is reported. A hook load equal to the capacity is within it.
 */
export function checkTemporaryWorksAndLifts(input: unknown) {
  const parsed = temporaryWorksInputSchema.parse(input);
  const issues: TemporaryWorksIssue[] = [];

  const itemIds = new Set<string>();
  for (const item of parsed.temporaryWorks) {
    if (itemIds.has(item.itemId)) {
      issues.push({ kind: "duplicate-item-id", itemId: item.itemId });
      continue;
    }
    itemIds.add(item.itemId);
    if (!item.checkedBy || item.checkedBy === item.designedBy) issues.push({ kind: "not-independently-checked", itemId: item.itemId });
    if (!item.approvedBy && !item.approvedOn) {
      issues.push({ kind: "not-approved-before-use", itemId: item.itemId });
    } else if (!item.approvedBy || !item.approvedOn) {
      issues.push({ kind: "approval-missing-approver-or-date", itemId: item.itemId });
    } else if (item.approvedOn > item.inUseFrom) {
      issues.push({ kind: "approved-after-first-use", itemId: item.itemId, approvedOn: item.approvedOn, inUseFrom: item.inUseFrom });
    }
  }

  const cranes = new Map<string, Array<{ radiusM: number; capacityKg: number }>>();
  for (const crane of parsed.cranes) {
    if (cranes.has(crane.craneId)) {
      issues.push({ kind: "duplicate-crane-id", craneId: crane.craneId });
      continue;
    }
    const radii = new Set<number>();
    for (const point of crane.chart) {
      if (radii.has(point.radiusM)) issues.push({ kind: "duplicate-chart-radius", craneId: crane.craneId, radiusM: point.radiusM });
      radii.add(point.radiusM);
    }
    cranes.set(crane.craneId, [...crane.chart].sort((a, b) => a.radiusM - b.radiusM));
  }

  const liftIds = new Set<string>();
  const lifts = parsed.lifts.flatMap((lift): LiftSummary[] => {
    if (liftIds.has(lift.liftId)) {
      issues.push({ kind: "duplicate-lift-id", liftId: lift.liftId });
      return [];
    }
    liftIds.add(lift.liftId);
    const chart = cranes.get(lift.craneId);
    const hookMilli = milli(lift.loadKg) + milli(lift.riggingKg) + milli(lift.hookBlockKg);
    const hookLoadKg = Number(hookMilli) / 1000;
    if (!chart) {
      issues.push({ kind: "lift-for-unknown-crane", liftId: lift.liftId, craneId: lift.craneId });
      return [{ liftId: lift.liftId, hookLoadKg, capacityKg: null, utilisationPercent: null, withinCapacity: null }];
    }
    const point = chart.find((entry) => entry.radiusM >= lift.radiusM);
    if (!point) {
      issues.push({ kind: "radius-beyond-chart", liftId: lift.liftId, radiusM: lift.radiusM });
      return [{ liftId: lift.liftId, hookLoadKg, capacityKg: null, utilisationPercent: null, withinCapacity: null }];
    }
    const capacityMilli = milli(point.capacityKg);
    if (hookMilli > capacityMilli) issues.push({ kind: "lift-over-capacity", liftId: lift.liftId, hookLoadKg, capacityKg: point.capacityKg });
    return [{ liftId: lift.liftId, hookLoadKg, capacityKg: point.capacityKg, utilisationPercent: (Number(hookMilli) / Number(capacityMilli)) * 100, withinCapacity: hookMilli <= capacityMilli }];
  });

  return {
    status: "draft-unverified" as const,
    label: TEMP_WORKS_LABEL,
    ruleset: "construction-temporary-works-lifts-v1" as const,
    lifts,
    issues,
  };
}
