import { z } from "zod";

export const SAFETY_LABEL = "Draft site safety record — compares supplied permits, work and observations, does not assess safety";

const text = z.string().trim().min(1);
const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Not a real calendar date.");

const permitSchema = z.object({
  permitId: text,
  // The kind of work it covers, as the project names it (for example "hot work"). Matched as exact text.
  permitType: text,
  holder: text,
  validFrom: calendarDate,
  validTo: calendarDate,
  // Conditions the permit sets, each of which must be acknowledged by name before work relies on it.
  conditions: z.array(text),
  acknowledgedConditions: z.array(text),
  issuedBy: text,
}).strict().superRefine((permit, context) => {
  if (permit.validTo < permit.validFrom) context.addIssue({ code: "custom", path: ["validTo"], message: "A permit cannot end before it starts." });
});

const workSchema = z.object({
  workId: text,
  description: text,
  workDate: calendarDate,
  // Permit types the project requires for this work. A permit of each type must cover workDate.
  requiredPermitTypes: z.array(text),
}).strict();

const observationSchema = z.object({
  observationId: text,
  raisedOn: calendarDate,
  raisedBy: text,
  severity: z.enum(["low", "medium", "high"]),
  description: text,
  correctiveActionDueOn: calendarDate.optional(),
  closure: z.object({
    closedOn: calendarDate,
    closedBy: text,
    evidenceSha256: z.string().regex(/^[a-f0-9]{64}$/),
  }).strict().optional(),
}).strict();

export const safetyInputSchema = z.object({
  // Supplied by the caller; this function never reads the clock.
  asOf: calendarDate,
  permits: z.array(permitSchema),
  work: z.array(workSchema),
  observations: z.array(observationSchema),
}).strict();

export type SafetyIssue =
  | { kind: "duplicate-permit-id"; permitId: string }
  | { kind: "duplicate-work-id"; workId: string }
  | { kind: "duplicate-observation-id"; observationId: string }
  | { kind: "work-without-a-covering-permit"; workId: string; permitType: string }
  | { kind: "work-relies-on-permit-with-unacknowledged-conditions"; workId: string; permitType: string; permitIds: string[] }
  | { kind: "permit-condition-not-acknowledged"; permitId: string; condition: string }
  | { kind: "acknowledgement-for-unknown-condition"; permitId: string; condition: string }
  | { kind: "observation-closed-before-raised"; observationId: string }
  | { kind: "open-observation-overdue"; observationId: string; severity: string; dueOn: string; daysOverdue: number }
  | { kind: "open-high-severity-observation"; observationId: string };

const dayNumber = (date: string) => Math.floor(new Date(`${date}T00:00:00Z`).getTime() / 86_400_000);

/**
 * Checks that each piece of work needing a permit has a permit of that type whose dates cover the work
 * date and whose conditions have all been acknowledged, and summarises safety observations. A permit's
 * end date is included. An observation closes only with evidence that carries a hash; an open
 * high-severity observation is always reported, overdue or not. This does not judge any condition.
 */
export function checkSiteSafety(input: unknown) {
  const parsed = safetyInputSchema.parse(input);
  const issues: SafetyIssue[] = [];

  const permits = new Map<string, (typeof parsed.permits)[number]>();
  for (const permit of parsed.permits) {
    if (permits.has(permit.permitId)) {
      issues.push({ kind: "duplicate-permit-id", permitId: permit.permitId });
      continue;
    }
    permits.set(permit.permitId, permit);
    const conditions = new Set(permit.conditions);
    for (const condition of permit.conditions) {
      if (!permit.acknowledgedConditions.includes(condition)) issues.push({ kind: "permit-condition-not-acknowledged", permitId: permit.permitId, condition });
    }
    for (const condition of permit.acknowledgedConditions) {
      if (!conditions.has(condition)) issues.push({ kind: "acknowledgement-for-unknown-condition", permitId: permit.permitId, condition });
    }
  }

  const workIds = new Set<string>();
  for (const work of parsed.work) {
    if (workIds.has(work.workId)) {
      issues.push({ kind: "duplicate-work-id", workId: work.workId });
      continue;
    }
    workIds.add(work.workId);
    for (const permitType of work.requiredPermitTypes) {
      const covering = [...permits.values()].filter((permit) => permit.permitType === permitType && permit.validFrom <= work.workDate && work.workDate <= permit.validTo);
      if (covering.length === 0) {
        issues.push({ kind: "work-without-a-covering-permit", workId: work.workId, permitType });
      } else if (!covering.some((permit) => permit.conditions.every((condition) => permit.acknowledgedConditions.includes(condition)))) {
        // A permit whose conditions are not all acknowledged cannot be relied on yet, even though its dates cover the work.
        issues.push({ kind: "work-relies-on-permit-with-unacknowledged-conditions", workId: work.workId, permitType, permitIds: covering.map((permit) => permit.permitId) });
      }
    }
  }

  const observationIds = new Set<string>();
  const counts = { open: 0, closed: 0 };
  for (const observation of parsed.observations) {
    if (observationIds.has(observation.observationId)) {
      issues.push({ kind: "duplicate-observation-id", observationId: observation.observationId });
      continue;
    }
    observationIds.add(observation.observationId);
    if (observation.closure) {
      counts.closed += 1;
      if (observation.closure.closedOn < observation.raisedOn) issues.push({ kind: "observation-closed-before-raised", observationId: observation.observationId });
      continue;
    }
    counts.open += 1;
    if (observation.severity === "high") issues.push({ kind: "open-high-severity-observation", observationId: observation.observationId });
    if (observation.correctiveActionDueOn) {
      const daysOverdue = dayNumber(parsed.asOf) - dayNumber(observation.correctiveActionDueOn);
      if (daysOverdue > 0) issues.push({ kind: "open-observation-overdue", observationId: observation.observationId, severity: observation.severity, dueOn: observation.correctiveActionDueOn, daysOverdue });
    }
  }

  return {
    status: "draft-unverified" as const,
    label: SAFETY_LABEL,
    ruleset: "construction-site-safety-v1" as const,
    asOf: parsed.asOf,
    permitCount: permits.size,
    observationCounts: counts,
    issues,
  };
}
