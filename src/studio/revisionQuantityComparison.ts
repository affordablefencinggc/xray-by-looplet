import type { FencingJob, SourceDrawingRecord, SourceDrawingRevisionEntry } from "./domain.ts";
import { createBrowserPlanStore, readVerifiedProjectPlan } from "./documents.ts";
import type { PlanContentStore } from "./documentContract.ts";
import { revisionTakeoffAssessment, type RevisionTakeoffAssessment } from "./revisionTakeoffEvidence.ts";
import { sourceDrawingRevisionStatus } from "./sourceDrawingRevisionStatus.ts";

export type RevisionQuantityDelta = {
  itemId: string;
  itemName: string;
  unit: "m" | "m²" | "ea";
  before: number;
  after: number;
  delta: number;
  change: "added" | "removed" | "changed" | "unchanged";
};

export type RevisionQuantityComparison =
  | { status: "unavailable"; reason: string }
  | {
      status: "ready";
      drawingTitle: string;
      base: { documentId: string; name: string; revisionLabel: string | null; sha256: string };
      revised: { documentId: string; name: string; revisionLabel: string | null; sha256: string };
      rows: RevisionQuantityDelta[];
    };

const unavailable = (reason: string): RevisionQuantityComparison => ({ status: "unavailable", reason });

function lineageIncludes(drawing: SourceDrawingRecord, olderDocumentId: string, newerDocumentId: string): boolean {
  const byId = new Map(drawing.revisions.map((revision) => [revision.documentId, revision]));
  const visited = new Set<string>();
  let cursor = byId.get(newerDocumentId)?.supersedesDocumentId ?? null;
  while (cursor && !visited.has(cursor)) {
    if (cursor === olderDocumentId) return true;
    visited.add(cursor);
    cursor = byId.get(cursor)?.supersedesDocumentId ?? null;
  }
  return false;
}

function revisionFor(drawing: SourceDrawingRecord, documentId: string): SourceDrawingRevisionEntry | null {
  return drawing.revisions.find((revision) => revision.documentId === documentId) ?? null;
}

function coveredAllItems(assessment: RevisionTakeoffAssessment, revision: SourceDrawingRevisionEntry): boolean {
  if (assessment.status !== "ready") return false;
  const attestation = revision.takeoffCompleteness;
  if (!attestation || attestation.scope !== "quantity-v1" || attestation.evidenceFingerprint !== assessment.evidenceFingerprint) return false;
  const required = assessment.items.map((item) => item.itemId).sort();
  const covered = [...new Set(attestation.coveredItemIds)].sort();
  return required.length > 0 && covered.length === required.length && covered.every((id, index) => id === required[index]);
}

/**
 * Read-only comparison. It verifies both exact project-scoped source byte sets
 * itself before using the already-saved per-issue takeoff workspaces.
 */
export async function compareRevisionQuantities(
  job: FencingJob,
  drawingId: string,
  baseDocumentId: string,
  revisedDocumentId: string,
  planStore?: PlanContentStore,
): Promise<RevisionQuantityComparison> {
  const drawing = job.sourceDrawingRegister?.drawings.find((entry) => entry.id === drawingId);
  if (!drawing) return unavailable("This drawing family is no longer in the project register.");
  if (drawing.currentDocumentId !== revisedDocumentId || !lineageIncludes(drawing, baseDocumentId, revisedDocumentId)) {
    return unavailable("Choose a confirmed prior issue and the explicitly selected current issue in the same revision chain.");
  }
  if (sourceDrawingRevisionStatus(drawing, baseDocumentId) !== "superseded" || sourceDrawingRevisionStatus(drawing, revisedDocumentId) !== "current") {
    return unavailable("Confirm every issue's drawing metadata and lineage before comparing quantities.");
  }
  const baseRevision = revisionFor(drawing, baseDocumentId);
  const revisedRevision = revisionFor(drawing, revisedDocumentId);
  const baseDocument = job.documents.find((entry) => entry.id === baseDocumentId);
  const revisedDocument = job.documents.find((entry) => entry.id === revisedDocumentId);
  if (!baseRevision || !revisedRevision || !baseDocument || !revisedDocument) {
    return unavailable("One of the exact source documents is no longer available.");
  }

  try {
    const exactPlanStore = planStore ?? createBrowserPlanStore();
    await Promise.all([
      readVerifiedProjectPlan(job.id, baseDocument, exactPlanStore),
      readVerifiedProjectPlan(job.id, revisedDocument, exactPlanStore),
    ]);
  } catch (error) {
    return unavailable(error instanceof Error ? error.message : "Could not verify the exact stored source bytes for both issues.");
  }

  const baseAssessment = revisionTakeoffAssessment(job, drawingId, baseDocumentId);
  const revisedAssessment = revisionTakeoffAssessment(job, drawingId, revisedDocumentId);
  if (baseAssessment.status === "unavailable") return unavailable(`${baseRevision.revisionLabel || baseDocument.name}: ${baseAssessment.reason}`);
  if (revisedAssessment.status === "unavailable") return unavailable(`${revisedRevision.revisionLabel || revisedDocument.name}: ${revisedAssessment.reason}`);
  if (!coveredAllItems(baseAssessment, baseRevision) || !coveredAllItems(revisedAssessment, revisedRevision)) {
    return unavailable("Confirm review of every named takeoff item for both issues, including explicit zero-quantity items.");
  }

  const before = new Map(baseAssessment.items.map((item) => [item.itemId, item]));
  const after = new Map(revisedAssessment.items.map((item) => [item.itemId, item]));
  const ids = [...new Set([...before.keys(), ...after.keys()])].sort();
  if (ids.length === 0) return unavailable("Add named takeoff items before comparing revision quantities.");

  const rows: RevisionQuantityDelta[] = [];
  for (const id of ids) {
    const prior = before.get(id);
    const current = after.get(id);
    if (!prior || !current) return unavailable("The two issues do not share stable takeoff item coverage; review the item list again.");
    if (prior.kind !== current.kind || prior.unit !== current.unit) {
      return unavailable(`The measured type or unit changed for “${prior.itemName}”. Review the item definition before comparing.`);
    }
    const delta = current.quantity - prior.quantity;
    const change = Math.abs(delta) <= 1e-6 ? "unchanged" : prior.quantity <= 1e-9 ? "added" : current.quantity <= 1e-9 ? "removed" : "changed";
    rows.push({ itemId: id, itemName: prior.itemName, unit: prior.unit, before: prior.quantity, after: current.quantity, delta, change });
  }

  return {
    status: "ready",
    drawingTitle: drawing.title,
    base: { documentId: baseDocument.id, name: baseDocument.name, revisionLabel: baseRevision.revisionLabel, sha256: baseRevision.sourceSha256 },
    revised: { documentId: revisedDocument.id, name: revisedDocument.name, revisionLabel: revisedRevision.revisionLabel, sha256: revisedRevision.sourceSha256 },
    rows,
  };
}
