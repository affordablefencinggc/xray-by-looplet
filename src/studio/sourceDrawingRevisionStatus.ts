import type { SourceDrawingRecord } from "./domain.ts";

export type SourceDrawingRevisionStatus = "current" | "superseded" | "needs-review";

export function sourceDrawingRevisionStatus(
  drawing: SourceDrawingRecord,
  documentId: string,
): SourceDrawingRevisionStatus {
  const selected = drawing.revisions.find((revision) => revision.documentId === documentId);
  if (!selected || drawing.currentDocumentId === null) return "needs-review";

  const revisionById = new Map(drawing.revisions.map((revision) => [revision.documentId, revision]));
  const successorCounts = new Map<string, number>();
  for (const revision of drawing.revisions) {
    if (revision.supersedesDocumentId) {
      successorCounts.set(revision.supersedesDocumentId, (successorCounts.get(revision.supersedesDocumentId) ?? 0) + 1);
    }
  }
  if ([...successorCounts.values()].some((count) => count > 1)) return "needs-review";
  if (drawing.revisions.some((revision) => !revision.metadataConfirmed)) return "needs-review";

  const current = revisionById.get(drawing.currentDocumentId);
  if (!current) return "needs-review";
  // A selected current issue cannot also be visibly superseded by a linked
  // successor. Keep the lineage in review until the operator selects the
  // later issue explicitly; never infer current status from labels or dates.
  if ((successorCounts.get(current.documentId) ?? 0) > 0) return "needs-review";
  if (selected.documentId === current.documentId) return "current";

  const visited = new Set<string>();
  let predecessor = current.supersedesDocumentId;
  while (predecessor && !visited.has(predecessor)) {
    if (predecessor === selected.documentId) return "superseded";
    visited.add(predecessor);
    predecessor = revisionById.get(predecessor)?.supersedesDocumentId ?? null;
  }
  return "needs-review";
}
