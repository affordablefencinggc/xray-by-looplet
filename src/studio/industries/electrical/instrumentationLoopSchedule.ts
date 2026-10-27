import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";

export const MAX_INSTRUMENTATION_TAGS = 500;
export const MAX_INSTRUMENTATION_LOOPS = 500;
export const MAX_INSTRUMENTATION_DOCUMENT_REFERENCES = 2_000;

const idText = z.string().trim().max(100).refine(
  (value) => value === "" || /^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(value),
  "Use letters, numbers, dot, underscore, colon or hyphen in an id.",
);
const text = z.string().trim().max(500);

const tagSchema = z.object({
  tagId: idText,
  device: text,
  area: text,
  sourceReference: text,
}).strict();

const loopSchema = z.object({
  loopId: idText,
  fromTag: idText,
  toTag: idText,
  description: text,
  sourceReference: text,
}).strict();

const documentReferenceSchema = z.object({
  tagId: idText,
  documentId: text,
  revision: text,
  lineNumber: text,
  lineText: z.string().trim().max(1_000),
  sourceReference: text,
}).strict();

export const instrumentationLoopScheduleInputSchema = z.object({
  tags: z.array(tagSchema).max(MAX_INSTRUMENTATION_TAGS),
  loops: z.array(loopSchema).max(MAX_INSTRUMENTATION_LOOPS),
  documentReferences: z.array(documentReferenceSchema).max(MAX_INSTRUMENTATION_DOCUMENT_REFERENCES),
}).strict();

export type InstrumentationTag = z.infer<typeof tagSchema>;
export type InstrumentationLoop = z.infer<typeof loopSchema>;
export type InstrumentationDocumentReference = z.infer<typeof documentReferenceSchema>;

export type InstrumentationLoopIssue =
  | { kind: "incomplete-instrumentation-tag"; tagId: string; missingFields: string[]; sourceReference: string }
  | { kind: "missing-instrumentation-tag-source"; tagId: string }
  | { kind: "duplicate-instrumentation-tag"; tagId: string; sourceReferences: string[] }
  | { kind: "incomplete-instrumentation-loop"; loopId: string; missingFields: string[]; sourceReference: string }
  | { kind: "missing-instrumentation-loop-source"; loopId: string }
  | { kind: "duplicate-instrumentation-loop"; loopId: string; sourceReferences: string[] }
  | { kind: "unresolved-instrumentation-loop-tag"; loopId: string; tagId: string; endpoint: "from" | "to"; sourceReference: string }
  | { kind: "incomplete-instrumentation-document-reference"; tagId: string; documentId: string; missingFields: string[]; sourceReference: string }
  | { kind: "missing-instrumentation-document-source"; tagId: string; documentId: string }
  | { kind: "duplicate-instrumentation-document-line"; tagId: string; documentId: string; revision: string; lineNumber: string; sourceReferences: string[] }
  | { kind: "unresolved-instrumentation-document-tag"; tagId: string; documentId: string; revision: string; lineNumber: string; sourceReference: string }
  | { kind: "instrumentation-document-line-missing-tag"; tagId: string; documentId: string; revision: string; lineNumber: string; sourceReference: string };

const blank = (values: readonly string[]) => values.every((value) => value.trim() === "");
const isTagIdCharacter = (character: string | undefined) => character !== undefined && /[A-Za-z0-9._:-]/.test(character);
function hasTagToken(lineText: string, tagId: string): boolean {
  let searchFrom = 0;
  while (searchFrom <= lineText.length - tagId.length) {
    const at = lineText.indexOf(tagId, searchFrom);
    if (at < 0) return false;
    const before = at > 0 ? lineText[at - 1] : undefined;
    const after = lineText[at + tagId.length];
    const afterDot = after === "." ? lineText[at + tagId.length + 1] : undefined;
    const leftBoundary = !isTagIdCharacter(before);
    // A final full stop is sentence punctuation; a dot followed by another id character continues the id.
    const rightBoundary = !isTagIdCharacter(after) || (after === "." && !isTagIdCharacter(afterDot));
    if (leftBoundary && rightBoundary) return true;
    searchFrom = at + 1;
  }
  return false;
}
function replaceTagToken(lineText: string, tagId: string, nextTagId: string): string {
  const parts: string[] = [];
  let cursor = 0;
  let searchFrom = 0;
  while (searchFrom <= lineText.length - tagId.length) {
    const at = lineText.indexOf(tagId, searchFrom);
    if (at < 0) break;
    const before = at > 0 ? lineText[at - 1] : undefined;
    const after = lineText[at + tagId.length];
    const afterDot = after === "." ? lineText[at + tagId.length + 1] : undefined;
    const leftBoundary = !isTagIdCharacter(before);
    const rightBoundary = !isTagIdCharacter(after) || (after === "." && !isTagIdCharacter(afterDot));
    if (leftBoundary && rightBoundary) {
      parts.push(lineText.slice(cursor, at), nextTagId);
      cursor = at + tagId.length;
      searchFrom = cursor;
    } else searchFrom = at + 1;
  }
  if (cursor === 0) return lineText;
  parts.push(lineText.slice(cursor));
  return parts.join("");
}

function missing(fields: readonly [string, string][]): string[] {
  return fields.filter(([, value]) => value.trim() === "").map(([name]) => name);
}

function tagGroups(tags: readonly InstrumentationTag[]) {
  const groups = new Map<string, InstrumentationTag[]>();
  for (const tag of tags) {
    if (!tag.tagId) continue;
    groups.set(tag.tagId, [...(groups.get(tag.tagId) ?? []), tag]);
  }
  return groups;
}

export function checkInstrumentationLoopSchedule(input: unknown) {
  const parsed = instrumentationLoopScheduleInputSchema.parse(input);
  const tags = parsed.tags.filter((tag) => !blank([tag.tagId, tag.device, tag.area, tag.sourceReference]));
  const loops = parsed.loops.filter((loop) => !blank([loop.loopId, loop.fromTag, loop.toTag, loop.description, loop.sourceReference]));
  const documentReferences = parsed.documentReferences.filter((reference) =>
    !blank([reference.tagId, reference.documentId, reference.revision, reference.lineNumber, reference.lineText, reference.sourceReference]));
  const issues: InstrumentationLoopIssue[] = [];
  const groups = tagGroups(tags);
  const validTagIds = new Set<string>();

  for (const tag of tags) {
    const missingFields = missing([["tag id", tag.tagId], ["device", tag.device], ["area", tag.area]]);
    if (missingFields.length > 0) issues.push({ kind: "incomplete-instrumentation-tag", tagId: tag.tagId, missingFields, sourceReference: tag.sourceReference });
    if (!tag.sourceReference) issues.push({ kind: "missing-instrumentation-tag-source", tagId: tag.tagId });
  }
  for (const [tagId, rows] of groups) {
    if (rows.length > 1) issues.push({ kind: "duplicate-instrumentation-tag", tagId, sourceReferences: rows.map((row) => row.sourceReference).filter(Boolean) });
    else if (missing([["device", rows[0].device], ["area", rows[0].area], ["source", rows[0].sourceReference]]).length === 0) validTagIds.add(tagId);
  }

  const loopGroups = new Map<string, InstrumentationLoop[]>();
  for (const loop of loops) {
    if (loop.loopId) loopGroups.set(loop.loopId, [...(loopGroups.get(loop.loopId) ?? []), loop]);
  }
  for (const [loopId, rows] of loopGroups) {
    if (rows.length > 1) issues.push({ kind: "duplicate-instrumentation-loop", loopId, sourceReferences: rows.map((row) => row.sourceReference).filter(Boolean) });
  }
  for (const loop of loops) {
    const missingFields = missing([["loop id", loop.loopId], ["from tag", loop.fromTag], ["to tag", loop.toTag], ["description", loop.description]]);
    if (missingFields.length > 0) issues.push({ kind: "incomplete-instrumentation-loop", loopId: loop.loopId, missingFields, sourceReference: loop.sourceReference });
    if (!loop.sourceReference) issues.push({ kind: "missing-instrumentation-loop-source", loopId: loop.loopId });
    for (const [endpoint, tagId] of [["from", loop.fromTag], ["to", loop.toTag]] as const) {
      if (tagId && !validTagIds.has(tagId)) issues.push({ kind: "unresolved-instrumentation-loop-tag", loopId: loop.loopId, tagId, endpoint, sourceReference: loop.sourceReference });
    }
  }

  const referenceGroups = new Map<string, InstrumentationDocumentReference[]>();
  for (const reference of documentReferences) {
    const lineKey = [reference.tagId, reference.documentId, reference.revision, reference.lineNumber].join("\u0000");
    referenceGroups.set(lineKey, [...(referenceGroups.get(lineKey) ?? []), reference]);
  }
  for (const rows of referenceGroups.values()) {
    if (rows.length > 1) {
      const first = rows[0];
      issues.push({
        kind: "duplicate-instrumentation-document-line",
        tagId: first.tagId,
        documentId: first.documentId,
        revision: first.revision,
        lineNumber: first.lineNumber,
        sourceReferences: rows.map((row) => row.sourceReference).filter(Boolean),
      });
    }
  }
  for (const reference of documentReferences) {
    const missingFields = missing([
      ["tag id", reference.tagId],
      ["document", reference.documentId],
      ["revision", reference.revision],
      ["line number", reference.lineNumber],
      ["document line", reference.lineText],
    ]);
    if (missingFields.length > 0) {
      issues.push({
        kind: "incomplete-instrumentation-document-reference",
        tagId: reference.tagId,
        documentId: reference.documentId,
        missingFields,
        sourceReference: reference.sourceReference,
      });
    }
    if (!reference.sourceReference) issues.push({ kind: "missing-instrumentation-document-source", tagId: reference.tagId, documentId: reference.documentId });
    if (reference.tagId && !validTagIds.has(reference.tagId)) {
      issues.push({
        kind: "unresolved-instrumentation-document-tag",
        tagId: reference.tagId,
        documentId: reference.documentId,
        revision: reference.revision,
        lineNumber: reference.lineNumber,
        sourceReference: reference.sourceReference,
      });
    }
    if (reference.tagId && reference.lineText && !hasTagToken(reference.lineText, reference.tagId)) {
      issues.push({
        kind: "instrumentation-document-line-missing-tag",
        tagId: reference.tagId,
        documentId: reference.documentId,
        revision: reference.revision,
        lineNumber: reference.lineNumber,
        sourceReference: reference.sourceReference,
      });
    }
  }

  const comparisonAvailable = tags.length > 0 && (loops.length > 0 || documentReferences.length > 0);
  return {
    status: "draft-unverified" as const,
    estimateLabel: ELECTRICAL_ESTIMATE_LABEL,
    scopeRule: ELECTRICAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "electrical-instrumentation-loops-v1" as const,
    tags,
    loops,
    documentReferences,
    comparisonAvailable,
    consistent: comparisonAvailable && issues.length === 0,
    issues,
  };
}

export type InstrumentationTagRenameImpact = {
  documentId: string;
  revision: string;
  lineNumber: string;
  before: string;
  after: string;
  sourceReference: string;
};
export type InstrumentationTagRenamePreview =
  | { ok: true; previousTag: string; nextTag: string; affectedLines: InstrumentationTagRenameImpact[]; sentence: string }
  | { ok: false; error: string };

const sortLines = (lines: InstrumentationTagRenameImpact[]) => lines.sort((a, b) =>
  a.documentId.localeCompare(b.documentId) || a.revision.localeCompare(b.revision) || a.lineNumber.localeCompare(b.lineNumber));

export function previewInstrumentationTagRename(input: unknown, previousTag: string, nextTag: string): InstrumentationTagRenamePreview {
  const parsed = instrumentationLoopScheduleInputSchema.parse(input);
  const previous = previousTag.trim();
  const next = nextTag.trim();
  if (!previous) return { ok: false, error: "Select a listed instrument tag before renaming it." };
  if (!next || !/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(next)) {
    return { ok: false, error: "Enter a tag id using letters, numbers, dot, underscore, colon or hyphen. No records were changed." };
  }
  const matches = parsed.tags.filter((tag) => tag.tagId === previous);
  if (matches.length === 0) return { ok: false, error: "Tag " + previous + " is not listed. No records were changed." };
  if (matches.length > 1) return { ok: false, error: "Tag " + previous + " appears more than once, so its references are ambiguous. No records were changed." };
  if (next !== previous && parsed.tags.some((tag) => tag.tagId === next)) {
    return { ok: false, error: "Tag " + next + " already exists in the instrument tag list. No records were changed." };
  }

  const unlinkedText = parsed.documentReferences.find((reference) => reference.tagId === previous && !hasTagToken(reference.lineText, previous));
  if (unlinkedText && previous !== next) {
    return {
      ok: false,
      error: "Document " + unlinkedText.documentId + " revision " + unlinkedText.revision + " line " + unlinkedText.lineNumber
        + " does not contain tag " + previous + ". No records were changed.",
    };
  }
  const byPhysicalLine = new Map<string, InstrumentationTagRenameImpact>();
  for (const reference of parsed.documentReferences.filter((row) => hasTagToken(row.lineText, previous))) {
    const impact = {
      documentId: reference.documentId,
      revision: reference.revision,
      lineNumber: reference.lineNumber,
      before: reference.lineText,
      after: replaceTagToken(reference.lineText, previous, next),
      sourceReference: reference.sourceReference,
    };
    const key = [impact.documentId, impact.revision, impact.lineNumber].join("\u0000");
    if (!byPhysicalLine.has(key)) byPhysicalLine.set(key, impact);
  }
  const affectedLines = sortLines([...byPhysicalLine.values()]);
  return {
    ok: true,
    previousTag: previous,
    nextTag: next,
    affectedLines,
    sentence: "Rename preview: " + affectedLines.length + " document line" + (affectedLines.length === 1 ? "" : "s")
      + " across " + new Set(affectedLines.map((line) => line.documentId)).size + " document"
      + (new Set(affectedLines.map((line) => line.documentId)).size === 1 ? "" : "s") + " will be updated.",
  };
}

export function renameInstrumentationTag(input: unknown, previousTag: string, nextTag: string) {
  const preview = previewInstrumentationTagRename(input, previousTag, nextTag);
  if (!preview.ok) return preview;
  const parsed = instrumentationLoopScheduleInputSchema.parse(input);
  const previous = preview.previousTag;
  const next = preview.nextTag;
  return {
    ...preview,
    value: {
      tags: parsed.tags.map((tag) => tag.tagId === previous ? { ...tag, tagId: next } : tag),
      loops: parsed.loops.map((loop) => ({
        ...loop,
        fromTag: loop.fromTag === previous ? next : loop.fromTag,
        toTag: loop.toTag === previous ? next : loop.toTag,
      })),
      documentReferences: parsed.documentReferences.map((reference) => reference.tagId === previous || hasTagToken(reference.lineText, previous)
        ? { ...reference, tagId: reference.tagId === previous ? next : reference.tagId, lineText: replaceTagToken(reference.lineText, previous, next) }
        : reference),
    },
  };
}
