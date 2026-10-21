import { z } from "zod";

export const PUNCH_LIST_LABEL = "Draft site record — closure is a recorded claim, not a verified inspection";

const text = z.string().trim().min(1);
const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Not a real calendar date.");

const evidenceSchema = z.object({
  attachmentId: text,
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  authorName: text,
  capturedAt: z.string().datetime({ offset: true }),
}).strict();

const closureSchema = z.object({
  closedBy: text,
  closedAt: z.string().datetime({ offset: true }),
  evidence: z.array(evidenceSchema).min(1),
}).strict();

const taskSchema = z.object({
  taskId: text,
  title: text,
  // A defect is tied to a place: a level or zone name, and optionally a plan point in the source's own units.
  location: z.object({ area: text, planPoint: z.object({ x: z.number().finite(), y: z.number().finite() }).strict().optional() }).strict(),
  assignee: text.optional(),
  dueDate: calendarDate.optional(),
  status: z.enum(["open", "in-progress", "closed"]),
  closure: closureSchema.optional(),
}).strict().superRefine((task, context) => {
  if (task.status === "closed" && !task.closure) {
    context.addIssue({ code: "custom", path: ["closure"], message: "A closed task needs a closure with at least one piece of evidence." });
  }
  if (task.status !== "closed" && task.closure) {
    context.addIssue({ code: "custom", path: ["closure"], message: "Only a closed task may carry a closure." });
  }
});

export const punchListInputSchema = z.object({
  // The date the list is read on, supplied by the caller. This function never reads the clock.
  asOf: calendarDate,
  tasks: z.array(taskSchema).min(1),
}).strict();

export type PunchListIssue =
  | { kind: "duplicate-task-id"; taskId: string }
  | { kind: "overdue"; taskId: string; dueDate: string; daysOverdue: number }
  | { kind: "unassigned-open-task"; taskId: string };

function dayNumber(date: string): number {
  return Math.floor(new Date(`${date}T00:00:00Z`).getTime() / 86_400_000);
}

/**
 * Summarises a punch list and flags what a supervisor would chase. Closing is enforced by the
 * schema: no evidence, no closed task. Evidence is retained as supplied (author, hash, capture
 * time); this does not check that the evidence shows the defect is fixed.
 */
export function checkPunchList(input: unknown) {
  const parsed = punchListInputSchema.parse(input);
  const issues: PunchListIssue[] = [];
  const ids = new Set<string>();
  const counts = { open: 0, "in-progress": 0, closed: 0 };

  for (const task of parsed.tasks) {
    if (ids.has(task.taskId)) {
      issues.push({ kind: "duplicate-task-id", taskId: task.taskId });
      continue;
    }
    ids.add(task.taskId);
    counts[task.status] += 1;
    if (task.status === "closed") continue;
    if (!task.assignee) issues.push({ kind: "unassigned-open-task", taskId: task.taskId });
    if (task.dueDate) {
      const daysOverdue = dayNumber(parsed.asOf) - dayNumber(task.dueDate);
      // A task due today is not overdue.
      if (daysOverdue > 0) issues.push({ kind: "overdue", taskId: task.taskId, dueDate: task.dueDate, daysOverdue });
    }
  }

  return {
    status: "draft-unverified" as const,
    label: PUNCH_LIST_LABEL,
    ruleset: "construction-punch-list-v1" as const,
    asOf: parsed.asOf,
    counts,
    issues,
  };
}
