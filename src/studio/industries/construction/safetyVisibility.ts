// F-11 "Expired permits and unresolved hazards remain visible". The site safety check (permitsAndObservations.ts) reports a permit
// only when work needs it, and an open observation only when it is high severity or past its corrective action date. This names
// what it leaves out, so that nothing expired or unresolved is only a count: every permit past its last day, and every open
// observation the other sentences do not already name. It reads no clock; the as-of date is the one the worksheet was given.
export type SafetyVisibilityIssue =
  | { kind: "permit-expired"; permitId: string; permitType: string; validTo: string; daysExpired: number }
  | { kind: "observation-still-open"; observationId: string; severity: "low" | "medium" | "high"; raisedOn: string; dueOn: string | null };

type PermitInput = { permitId: string; permitType: string; validTo: string };
type ObservationInput = { observationId: string; raisedOn: string; severity: "low" | "medium" | "high"; correctiveActionDueOn?: string; closure?: unknown };

const dayNumber = (date: string) => Math.floor(new Date(`${date}T00:00:00Z`).getTime() / 86_400_000);

/**
 * Dates are calendar dates already checked by the worksheet. A permit is valid through its last day, so it has expired only once
 * the as-of date is after that day. Like the check itself, only the first entry for an id counts.
 */
export function safetyVisibilityIssues(input: { asOf: string; permits: readonly PermitInput[]; observations: readonly ObservationInput[] }): SafetyVisibilityIssue[] {
  const issues: SafetyVisibilityIssue[] = [];
  const permitIds = new Set<string>();
  for (const permit of input.permits) {
    if (permitIds.has(permit.permitId)) continue;
    permitIds.add(permit.permitId);
    const daysExpired = dayNumber(input.asOf) - dayNumber(permit.validTo);
    if (daysExpired > 0) issues.push({ kind: "permit-expired", permitId: permit.permitId, permitType: permit.permitType, validTo: permit.validTo, daysExpired });
  }
  const observationIds = new Set<string>();
  for (const observation of input.observations) {
    if (observationIds.has(observation.observationId)) continue;
    observationIds.add(observation.observationId);
    if (observation.closure) continue;
    // A high-severity observation and one past its corrective action date are already named by the check.
    const overdue = observation.correctiveActionDueOn !== undefined && dayNumber(input.asOf) > dayNumber(observation.correctiveActionDueOn);
    if (observation.severity === "high" || overdue) continue;
    issues.push({ kind: "observation-still-open", observationId: observation.observationId, severity: observation.severity, raisedOn: observation.raisedOn, dueOn: observation.correctiveActionDueOn ?? null });
  }
  return issues;
}

const num = (value: unknown) => String(value);

/** One plain sentence for each issue above; null for any other kind, so the caller's own sentences apply. */
export function safetyVisibilitySentence(issue: { kind: string } & Record<string, unknown>): string | null {
  switch (issue.kind) {
    case "permit-expired":
      return `Permit ${num(issue.permitId)} (${num(issue.permitType)}) was valid to ${num(issue.validTo)} and has expired, ${num(issue.daysExpired)} ${Number(issue.daysExpired) === 1 ? "day" : "days"} before the as-of date.`;
    case "observation-still-open":
      return `Observation ${num(issue.observationId)} (${num(issue.severity)} severity) was raised on ${num(issue.raisedOn)} and is still open, ${issue.dueOn ? `with its corrective action due on ${num(issue.dueOn)}` : "with no corrective action date"}.`;
    default:
      return null;
  }
}
