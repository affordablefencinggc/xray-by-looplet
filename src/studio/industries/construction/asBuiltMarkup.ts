import { z } from "zod";

export const AS_BUILT_LABEL = "Draft as-built record — a redline is a proposed change, not an approved drawing change";

const text = z.string().trim().min(1);
const finite = z.number().finite();

const pointSchema = z.object({ x: finite, y: finite }).strict();

const redlineSchema = z.object({
  redlineId: text,
  // Links the redline to the source it marks up: exact drawing id and revision.
  source: z.object({ drawingId: text, revision: text }).strict(),
  // The object the redline proposes to change, by its id in that source. Absent for a new object.
  targetObjectId: text.optional(),
  // What the redline proposes. "add" needs a position; "remove" needs a target; "move" needs both.
  change: z.enum(["add", "remove", "move"]),
  from: pointSchema.optional(),
  to: pointSchema.optional(),
  capturedBy: text,
  capturedAt: z.string().datetime({ offset: true }),
  note: text.optional(),
}).strict().superRefine((redline, context) => {
  if (redline.change !== "add" && !redline.targetObjectId) {
    context.addIssue({ code: "custom", path: ["targetObjectId"], message: "A move or remove redline must name the object it changes." });
  }
  if (redline.change === "add" && redline.targetObjectId) {
    context.addIssue({ code: "custom", path: ["targetObjectId"], message: "An add redline creates a new object and cannot name an existing one." });
  }
  if (redline.change === "add" && !redline.to) {
    context.addIssue({ code: "custom", path: ["to"], message: "An add redline needs a position." });
  }
  if (redline.change === "move" && (!redline.from || !redline.to)) {
    context.addIssue({ code: "custom", path: ["to"], message: "A move redline needs from and to positions." });
  }
  if (redline.change === "remove" && (redline.from || redline.to)) {
    context.addIssue({ code: "custom", path: ["from"], message: "A remove redline carries no positions." });
  }
});

export const asBuiltInputSchema = z.object({
  // Current revision of each drawing, and the object ids present in it.
  sources: z.array(z.object({ drawingId: text, revision: text, objectIds: z.array(text) }).strict()),
  // Drawings the project's register holds with no confirmed current issue: a redline on one is reported, never guessed.
  unconfirmedDrawingIds: z.array(text).default([]),
  redlines: z.array(redlineSchema),
}).strict().refine((input) => input.sources.length > 0 || input.unconfirmedDrawingIds.length > 0, { message: "Give at least one drawing.", path: ["sources"] });

export type AsBuiltIssue =
  | { kind: "duplicate-redline-id"; redlineId: string }
  | { kind: "unknown-drawing"; redlineId: string; drawingId: string }
  | { kind: "superseded-revision"; redlineId: string; drawingId: string; markedRevision: string; currentRevision: string }
  | { kind: "target-not-in-drawing"; redlineId: string; targetObjectId: string }
  | { kind: "conflicting-redlines"; targetObjectId: string; redlineIds: string[] }
  | { kind: "current-revision-unconfirmed"; redlineId: string; drawingId: string };

/**
 * Checks as-built redlines against the sources they mark up. A redline links to an exact drawing
 * revision and, unless it adds a new object, to an existing object in it. Two redlines that change
 * the same object are reported as conflicting rather than merged. Redlines never edit a source.
 */
export function checkAsBuiltMarkup(input: unknown) {
  const parsed = asBuiltInputSchema.parse(input);
  const issues: AsBuiltIssue[] = [];

  const sources = new Map<string, { revision: string; objects: Set<string> }>();
  for (const source of parsed.sources) sources.set(source.drawingId, { revision: source.revision, objects: new Set(source.objectIds) });

  const unconfirmed = new Set(parsed.unconfirmedDrawingIds);
  const ids = new Set<string>();
  const byTarget = new Map<string, string[]>();
  let accepted = 0;
  for (const redline of parsed.redlines) {
    if (ids.has(redline.redlineId)) {
      issues.push({ kind: "duplicate-redline-id", redlineId: redline.redlineId });
      continue;
    }
    ids.add(redline.redlineId);

    const source = sources.get(redline.source.drawingId);
    if (!source && unconfirmed.has(redline.source.drawingId)) {
      issues.push({ kind: "current-revision-unconfirmed", redlineId: redline.redlineId, drawingId: redline.source.drawingId });
      continue;
    }
    if (!source) {
      issues.push({ kind: "unknown-drawing", redlineId: redline.redlineId, drawingId: redline.source.drawingId });
      continue;
    }
    if (source.revision !== redline.source.revision) {
      issues.push({ kind: "superseded-revision", redlineId: redline.redlineId, drawingId: redline.source.drawingId, markedRevision: redline.source.revision, currentRevision: source.revision });
      continue;
    }
    if (redline.targetObjectId !== undefined) {
      if (!source.objects.has(redline.targetObjectId)) {
        issues.push({ kind: "target-not-in-drawing", redlineId: redline.redlineId, targetObjectId: redline.targetObjectId });
        continue;
      }
      const key = `${redline.source.drawingId}\u0000${redline.targetObjectId}`;
      byTarget.set(key, [...(byTarget.get(key) ?? []), redline.redlineId]);
    }
    accepted += 1;
  }

  for (const [key, redlineIds] of byTarget) {
    if (redlineIds.length > 1) issues.push({ kind: "conflicting-redlines", targetObjectId: key.split("\u0000")[1], redlineIds });
  }

  return {
    status: "draft-unverified" as const,
    label: AS_BUILT_LABEL,
    ruleset: "construction-as-built-markup-v1" as const,
    redlineCount: ids.size,
    linkedRedlineCount: accepted,
    issues,
  };
}
