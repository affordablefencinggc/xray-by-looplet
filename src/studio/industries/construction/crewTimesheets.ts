import { z } from "zod";

export const TIMESHEET_LABEL = "Draft timesheet summary — totals supplied entries, does not verify attendance or work done";

const text = z.string().trim().min(1);
const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Not a real calendar date.");

// Hours carry at most two decimals so totals are exact in hundredths.
const hours = z.number().finite().positive().max(24).refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, "At most two decimals.");
const centi = (value: number) => Math.round(value * 100);
// Quantities carry at most three decimals, summed in thousandths.
const quantity = z.number().finite().positive().max(1_000_000_000).refine((value) => Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-6, "At most three decimals.");
const milli = (value: number) => Math.round(value * 1000);

const entrySchema = z.object({
  entryId: text,
  worker: text,
  workDate: calendarDate,
  costCode: text,
  hours,
  // Who approved the hours and when. Both or neither; an approval counts only when it is by someone other than the
  // worker and dated on or after the day worked. Without one the hours are shown but not counted as approved.
  approvedBy: text.optional(),
  approvedOn: calendarDate.optional(),
}).strict();

const outputSchema = z.object({
  costCode: text,
  unit: text,
  // Installed quantity for the code, from the progress record. Absent means not recorded, never zero.
  installedQty: quantity.optional(),
}).strict();

export const timesheetInputSchema = z.object({
  entries: z.array(entrySchema).min(1),
  outputs: z.array(outputSchema),
}).strict();

export type TimesheetIssue =
  | { kind: "duplicate-entry-id"; entryId: string }
  | { kind: "worker-over-24-hours-in-a-day"; worker: string; workDate: string; totalHours: number }
  | { kind: "same-worker-day-and-code-twice"; worker: string; workDate: string; costCode: string }
  | { kind: "output-for-unknown-cost-code"; costCode: string }
  | { kind: "duplicate-output-cost-code"; costCode: string }
  | { kind: "approved-before-worked"; entryId: string; workDate: string; approvedOn: string }
  | { kind: "self-approved"; entryId: string; worker: string }
  | { kind: "approval-incomplete"; entryId: string };

/**
 * Totals crew hours per worker-day and per cost code in exact hundredths, and derives productivity
 * (installed quantity per approved hour) only where an installed quantity was recorded and some hours
 * are approved; otherwise productivity is null, never zero. Unapproved hours are still totalled and shown. A worker's hours over 24 in one day are
 * reported but still counted, so the figure is visible rather than dropped. Names match as exact text.
 */
export function summariseTimesheets(input: unknown) {
  const parsed = timesheetInputSchema.parse(input);
  const issues: TimesheetIssue[] = [];

  const ids = new Set<string>();
  const perWorkerDay = new Map<string, number>();
  const perCode = new Map<string, number>();
  const approvedPerCode = new Map<string, number>();
  const seenWorkerDayCode = new Set<string>();
  const reportedWorkerDayCode = new Set<string>();
  for (const entry of parsed.entries) {
    if (ids.has(entry.entryId)) {
      issues.push({ kind: "duplicate-entry-id", entryId: entry.entryId });
      continue;
    }
    ids.add(entry.entryId);
    const centiHours = centi(entry.hours);
    const dayKey = `${entry.worker}\u0000${entry.workDate}`;
    perWorkerDay.set(dayKey, (perWorkerDay.get(dayKey) ?? 0) + centiHours);
    perCode.set(entry.costCode, (perCode.get(entry.costCode) ?? 0) + centiHours);
    let isApproved = false;
    if ((entry.approvedBy === undefined) !== (entry.approvedOn === undefined)) issues.push({ kind: "approval-incomplete", entryId: entry.entryId });
    else if (entry.approvedBy !== undefined && entry.approvedOn !== undefined) {
      if (entry.approvedOn < entry.workDate) issues.push({ kind: "approved-before-worked", entryId: entry.entryId, workDate: entry.workDate, approvedOn: entry.approvedOn });
      else if (entry.approvedBy === entry.worker) issues.push({ kind: "self-approved", entryId: entry.entryId, worker: entry.worker });
      else isApproved = true;
    }
    if (isApproved) approvedPerCode.set(entry.costCode, (approvedPerCode.get(entry.costCode) ?? 0) + centiHours);
    const triple = `${dayKey}\u0000${entry.costCode}`;
    if (seenWorkerDayCode.has(triple) && !reportedWorkerDayCode.has(triple)) {
      issues.push({ kind: "same-worker-day-and-code-twice", worker: entry.worker, workDate: entry.workDate, costCode: entry.costCode });
      reportedWorkerDayCode.add(triple);
    }
    seenWorkerDayCode.add(triple);
  }
  for (const [key, total] of perWorkerDay) {
    if (total > 2400) {
      const [worker, workDate] = key.split("\u0000");
      issues.push({ kind: "worker-over-24-hours-in-a-day", worker, workDate, totalHours: total / 100 });
    }
  }

  const outputs = new Map<string, { unit: string; installedMilli: number | null }>();
  for (const output of parsed.outputs) {
    if (outputs.has(output.costCode)) {
      issues.push({ kind: "duplicate-output-cost-code", costCode: output.costCode });
      continue;
    }
    if (!perCode.has(output.costCode)) issues.push({ kind: "output-for-unknown-cost-code", costCode: output.costCode });
    outputs.set(output.costCode, { unit: output.unit, installedMilli: output.installedQty === undefined ? null : milli(output.installedQty) });
  }

  const byCostCode = [...perCode.entries()].map(([costCode, totalCenti]) => {
    const output = outputs.get(costCode);
    const installedQty = output?.installedMilli == null ? null : output.installedMilli / 1000;
    const approvedCenti = approvedPerCode.get(costCode) ?? 0;
    return {
      costCode,
      totalHours: totalCenti / 100,
      approvedHours: approvedCenti / 100,
      unapprovedHours: (totalCenti - approvedCenti) / 100,
      unit: output?.unit ?? null,
      installedQty,
      // Quantity per approved hour, only when a quantity was recorded and some hours are approved; otherwise null.
      productivityPerHour: installedQty === null || approvedCenti === 0 ? null : installedQty / (approvedCenti / 100),
    };
  });

  return {
    status: "draft-unverified" as const,
    label: TIMESHEET_LABEL,
    ruleset: "construction-crew-timesheets-v1" as const,
    totalHours: [...perCode.values()].reduce((sum, value) => sum + value, 0) / 100,
    approvedHours: [...approvedPerCode.values()].reduce((sum, value) => sum + value, 0) / 100,
    byCostCode,
    issues,
  };
}
