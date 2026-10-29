import { z } from "zod";

export const RFI_LABEL = "Draft RFI register — records supplied questions and answers, does not judge them";

const text = z.string().trim().min(1);
const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Not a real calendar date.");

const drawingRef = z.object({ drawingId: text, revision: text }).strict();

const rfiSchema = z.object({
  rfiId: text,
  subject: text,
  raisedBy: text,
  raisedOn: calendarDate,
  // The exact drawing and revision the question is about. A question with no revision is refused.
  drawing: drawingRef,
  dueOn: calendarDate.optional(),
  status: z.enum(["open", "answered", "closed"]),
  response: z.object({ answeredBy: text, answeredOn: calendarDate, text }).strict().optional(),
  closedOn: calendarDate.optional(),
}).strict().superRefine((rfi, context) => {
  if (rfi.status === "open" && (rfi.response || rfi.closedOn)) {
    context.addIssue({ code: "custom", path: ["status"], message: "An open RFI cannot carry a response or a closing date." });
  }
  if (rfi.status === "answered" && (!rfi.response || rfi.closedOn)) {
    context.addIssue({ code: "custom", path: ["response"], message: "An answered RFI needs a response and no closing date." });
  }
  if (rfi.status === "closed" && (!rfi.response || !rfi.closedOn)) {
    context.addIssue({ code: "custom", path: ["closedOn"], message: "A closed RFI needs a response and a closing date." });
  }
});

export const rfiRegisterInputSchema = z.object({
  // Supplied by the caller; this function never reads the clock.
  asOf: calendarDate,
  // The current revision of each drawing, so a question on a superseded revision can be flagged.
  currentRevisions: z.array(drawingRef),
  // Drawings the project's register holds but with no confirmed current issue: a question on one is reported as
  // unconfirmed, never as an unknown drawing and never compared with a guessed current revision.
  unconfirmedDrawingIds: z.array(text).default([]),
  rfis: z.array(rfiSchema).min(1),
}).strict();

export type RfiIssue =
  | { kind: "duplicate-rfi-id"; rfiId: string }
  | { kind: "unknown-drawing"; rfiId: string; drawingId: string }
  | { kind: "current-revision-unconfirmed"; rfiId: string; drawingId: string }
  | { kind: "superseded-revision"; rfiId: string; drawingId: string; askedRevision: string; currentRevision: string }
  | { kind: "answered-before-raised"; rfiId: string }
  | { kind: "closed-before-answered"; rfiId: string }
  | { kind: "overdue"; rfiId: string; dueOn: string; daysOverdue: number };

const dayNumber = (date: string) => Math.floor(new Date(`${date}T00:00:00Z`).getTime() / 86_400_000);

/**
 * Checks an RFI register: each question tied to an exact drawing revision, response and closure
 * dates in order, overdue open questions, and questions asked on a revision that has since been
 * superseded. Revisions are matched as exact text.
 */
export function checkRfiRegister(input: unknown) {
  const parsed = rfiRegisterInputSchema.parse(input);
  const issues: RfiIssue[] = [];
  const current = new Map<string, string>();
  for (const entry of parsed.currentRevisions) current.set(entry.drawingId, entry.revision);
  const unconfirmed = new Set(parsed.unconfirmedDrawingIds);

  const ids = new Set<string>();
  const counts = { open: 0, answered: 0, closed: 0 };
  for (const rfi of parsed.rfis) {
    if (ids.has(rfi.rfiId)) {
      issues.push({ kind: "duplicate-rfi-id", rfiId: rfi.rfiId });
      continue;
    }
    ids.add(rfi.rfiId);
    counts[rfi.status] += 1;

    const currentRevision = current.get(rfi.drawing.drawingId);
    if (currentRevision === undefined && unconfirmed.has(rfi.drawing.drawingId)) {
      issues.push({ kind: "current-revision-unconfirmed", rfiId: rfi.rfiId, drawingId: rfi.drawing.drawingId });
    } else if (currentRevision === undefined) {
      issues.push({ kind: "unknown-drawing", rfiId: rfi.rfiId, drawingId: rfi.drawing.drawingId });
    } else if (currentRevision !== rfi.drawing.revision) {
      issues.push({ kind: "superseded-revision", rfiId: rfi.rfiId, drawingId: rfi.drawing.drawingId, askedRevision: rfi.drawing.revision, currentRevision });
    }
    if (rfi.response && rfi.response.answeredOn < rfi.raisedOn) issues.push({ kind: "answered-before-raised", rfiId: rfi.rfiId });
    if (rfi.response && rfi.closedOn && rfi.closedOn < rfi.response.answeredOn) issues.push({ kind: "closed-before-answered", rfiId: rfi.rfiId });
    if (rfi.status === "open" && rfi.dueOn) {
      const daysOverdue = dayNumber(parsed.asOf) - dayNumber(rfi.dueOn);
      if (daysOverdue > 0) issues.push({ kind: "overdue", rfiId: rfi.rfiId, dueOn: rfi.dueOn, daysOverdue });
    }
  }

  return {
    status: "draft-unverified" as const,
    label: RFI_LABEL,
    ruleset: "construction-rfi-register-v1" as const,
    asOf: parsed.asOf,
    counts,
    issues,
  };
}
