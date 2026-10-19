import {
  createId,
  type FencingJob,
  type SourceDrawingRecord,
  type SourceDrawingRevisionEntry,
} from "./domain.ts";
import { appendJobRevision } from "./evidenceCommands.ts";
import { revisionTakeoffAssessment } from "./revisionTakeoffEvidence.ts";
export { sourceDrawingRevisionStatus } from "./sourceDrawingRevisionStatus.ts";
export type { SourceDrawingRevisionStatus } from "./sourceDrawingRevisionStatus.ts";
export { revisionTakeoffEvidenceFingerprint } from "./revisionTakeoffEvidence.ts";

export type SourceDrawingRegisterCommand =
  | {
      type: "register-document";
      documentId: string;
      title: string;
      drawingNumber: string;
      discipline: string;
      revisionLabel: string;
      issueDateText: string;
    }
  | {
      type: "add-revision";
      drawingId: string;
      documentId: string;
      supersedesDocumentId: string;
      revisionLabel: string;
      issueDateText: string;
    }
  | {
      type: "edit-drawing";
      drawingId: string;
      title: string;
      drawingNumber: string;
      discipline: string;
    }
  | {
      type: "confirm-revision";
      drawingId: string;
      documentId: string;
      revisionLabel: string;
      issueDateText: string;
      confirmed: boolean;
    }
  | {
      type: "set-current";
      drawingId: string;
      documentId: string;
    }
  | {
      type: "confirm-takeoff-completeness";
      drawingId: string;
      documentId: string;
      evidenceFingerprint: string;
      coveredItemIds: string[];
    };

export type SourceRevisionEvidenceInventory = {
  drawingId: string;
  documentId: string;
  sourceSha256: string;
  sourceState: "exact" | "missing" | "hash-mismatch";
  workspaceState: "active" | "saved" | "not-recorded" | "hash-mismatch" | "source-unverified";
  counts: {
    calibrationCandidates: number;
    measuredRuns: number;
    gates: number;
    sourceAnnotations: number;
    assignedMeasurements: number;
    modelPartLinks: number;
    overlapReviews: number;
    supportingDocumentReferences: number;
  };
};

const cleanNullable = (value: string): string | null => value.trim() || null;

function revisionFor(job: FencingJob, documentId: string): SourceDrawingRevisionEntry {
  const document = job.documents.find((item) => item.id === documentId);
  if (!document || document.source === "sample") {
    throw new Error("Choose an imported project drawing; sample sources cannot be registered.");
  }
  if (!document.sha256) {
    throw new Error("This source has no verified file hash, so it cannot be added to the drawing register yet.");
  }
  return {
    documentId: document.id,
    sourceSha256: document.sha256,
    revisionLabel: null,
    issueDateText: null,
    metadataConfirmed: false,
    supersedesDocumentId: null,
  };
}

function registerOf(job: FencingJob) {
  return job.sourceDrawingRegister ?? { schemaVersion: 1 as const, drawings: [] };
}

function appendRegisterRevision(job: FencingJob, drawings: SourceDrawingRecord[], summary: string, now?: string) {
  return appendJobRevision(
    { ...job, sourceDrawingRegister: { schemaVersion: 1, drawings } },
    { entityType: "job", entityId: job.id, action: "update", summary },
    now,
  );
}

export function applySourceDrawingRegisterCommand(
  job: FencingJob,
  command: SourceDrawingRegisterCommand,
  now?: string,
): FencingJob {
  const register = registerOf(job);
  switch (command.type) {
    case "register-document": {
      const source = revisionFor(job, command.documentId);
      if (register.drawings.some((drawing) => drawing.revisions.some((entry) => entry.documentId === source.documentId))) {
        throw new Error("This source is already assigned to a drawing. Choose an unassigned source.");
      }
      const title = command.title.trim();
      if (!title) throw new Error("Enter the drawing title before registering this source.");
      const drawing: SourceDrawingRecord = {
        id: createId("drawing"),
        title,
        drawingNumber: cleanNullable(command.drawingNumber),
        discipline: cleanNullable(command.discipline),
        revisions: [{
          ...source,
          revisionLabel: cleanNullable(command.revisionLabel),
          issueDateText: cleanNullable(command.issueDateText),
        }],
        // Registering a single source is an explicit operator action; it is a
        // selected issue, but remains review-needed until its metadata is checked.
        currentDocumentId: source.documentId,
      };
      return appendRegisterRevision(job, [...register.drawings, drawing], `Registered source drawing “${title}”.`, now);
    }
    case "add-revision": {
      const source = revisionFor(job, command.documentId);
      if (register.drawings.some((drawing) => drawing.revisions.some((entry) => entry.documentId === source.documentId))) {
        throw new Error("This source is already assigned to a drawing. Choose an unassigned source.");
      }
      const target = register.drawings.find((drawing) => drawing.id === command.drawingId);
      if (!target) throw new Error("That drawing is no longer in this project register.");
      if (!target.revisions.some((entry) => entry.documentId === command.supersedesDocumentId)) {
        throw new Error("Select an existing issue of this drawing that the new source explicitly supersedes.");
      }
      const nextRevision: SourceDrawingRevisionEntry = {
        ...source,
        revisionLabel: cleanNullable(command.revisionLabel),
        issueDateText: cleanNullable(command.issueDateText),
        supersedesDocumentId: command.supersedesDocumentId,
      };
      const title = target.title;
      const drawings = register.drawings.map((drawing) => drawing.id === target.id
        ? { ...drawing, revisions: [...drawing.revisions, nextRevision] }
        : drawing);
      return appendRegisterRevision(job, drawings, `Added an explicitly linked revision to “${title}”.`, now);
    }
    case "edit-drawing": {
      const title = command.title.trim();
      if (!title) throw new Error("Enter the drawing title before saving.");
      const target = register.drawings.find((drawing) => drawing.id === command.drawingId);
      if (!target) throw new Error("That drawing is no longer in this project register.");
      return appendRegisterRevision(job, register.drawings.map((drawing) => drawing.id === target.id
        ? {
            ...drawing,
            title,
            drawingNumber: cleanNullable(command.drawingNumber),
            discipline: cleanNullable(command.discipline),
            // An identity edit invalidates earlier confirmations; reconfirm each source.
            revisions: drawing.revisions.map((revision) => ({ ...revision, metadataConfirmed: false })),
          }
        : drawing), `Updated drawing register details for “${title}”.`, now);
    }
    case "confirm-revision": {
      const target = register.drawings.find((drawing) => drawing.id === command.drawingId);
      if (!target) throw new Error("That drawing is no longer in this project register.");
      if (!target.revisions.some((revision) => revision.documentId === command.documentId)) {
        throw new Error("That source is not a revision of this drawing.");
      }
      const drawings = register.drawings.map((drawing) => drawing.id === target.id
        ? {
            ...drawing,
            revisions: drawing.revisions.map((revision) => revision.documentId === command.documentId
              ? {
                  ...revision,
                  revisionLabel: cleanNullable(command.revisionLabel),
                  issueDateText: cleanNullable(command.issueDateText),
                  metadataConfirmed: command.confirmed,
                }
              : revision),
          }
        : drawing);
      return appendRegisterRevision(job, drawings, `${command.confirmed ? "Confirmed" : "Reopened"} drawing-source details in “${target.title}”.`, now);
    }
    case "set-current": {
      const target = register.drawings.find((drawing) => drawing.id === command.drawingId);
      if (!target?.revisions.some((revision) => revision.documentId === command.documentId)) {
        throw new Error("Choose a registered source revision of this drawing.");
      }
      return appendRegisterRevision(job, register.drawings.map((drawing) => drawing.id === target.id
        ? { ...drawing, currentDocumentId: command.documentId }
        : drawing), `Selected a current source issue for “${target.title}”.`, now);
    }
    case "confirm-takeoff-completeness": {
      const target = register.drawings.find((drawing) => drawing.id === command.drawingId);
      if (!target?.revisions.some((revision) => revision.documentId === command.documentId)) {
        throw new Error("Choose an issue from this project's registered drawing.");
      }
      const assessment = revisionTakeoffAssessment(job, command.drawingId, command.documentId);
      if (assessment.status !== "ready") throw new Error(assessment.reason);
      const requiredItemIds = assessment.items.map((item) => item.itemId).sort();
      const coveredItemIds = [...command.coveredItemIds].sort();
      if (
        new Set(coveredItemIds).size !== coveredItemIds.length ||
        coveredItemIds.length !== requiredItemIds.length ||
        coveredItemIds.some((id, index) => id !== requiredItemIds[index])
      ) {
        throw new Error("Review every takeoff item for this issue, including items with zero measured quantity.");
      }
      if (assessment.evidenceFingerprint !== command.evidenceFingerprint) {
        throw new Error("Takeoff evidence changed or is incomplete. Recheck the issue before confirming its quantities.");
      }
      const confirmedAt = now ?? new Date().toISOString();
      const drawings = register.drawings.map((drawing) => drawing.id === target.id
        ? {
            ...drawing,
            revisions: drawing.revisions.map((revision) => revision.documentId === command.documentId
              ? {
                  ...revision,
                  takeoffCompleteness: {
                    scope: "quantity-v1" as const,
                    evidenceFingerprint: command.evidenceFingerprint,
                    coveredItemIds: requiredItemIds,
                    confirmedAt,
                  },
                }
              : revision),
          }
        : drawing);
      return appendRegisterRevision(job, drawings, `Confirmed takeoff completeness for issue “${target.title}”.`, now);
    }
  }
}

/**
 * Count only records whose stored source identity explicitly matches one
 * registered issue. This is an inventory of saved links, not a geometry or
 * quantity comparison; legacy and mismatched records are never attributed by
 * filename, current selection, or workspace location alone.
 */
export function sourceRevisionEvidenceInventory(
  job: FencingJob,
  drawingId: string,
  documentId: string,
): SourceRevisionEvidenceInventory {
  const drawing = job.sourceDrawingRegister?.drawings.find((item) => item.id === drawingId);
  const revision = drawing?.revisions.find((item) => item.documentId === documentId);
  if (!drawing || !revision) throw new Error("Choose an issue from this project's registered drawing.");

  const source = job.documents.find((item) => item.id === documentId);
  const sourceState: SourceRevisionEvidenceInventory["sourceState"] = !source || source.source === "sample" || !source.sha256
    ? "missing"
    : source.sha256 === revision.sourceSha256 ? "exact" : "hash-mismatch";

  const counts: SourceRevisionEvidenceInventory["counts"] = {
    calibrationCandidates: 0,
    measuredRuns: 0,
    gates: 0,
    sourceAnnotations: 0,
    assignedMeasurements: 0,
    modelPartLinks: 0,
    overlapReviews: 0,
    supportingDocumentReferences: 0,
  };
  if (sourceState !== "exact") {
    return { drawingId, documentId, sourceSha256: revision.sourceSha256, sourceState, workspaceState: "source-unverified", counts };
  }

  const workspace = job.activeDocumentId === documentId
    ? {
        documentId,
        sourceSha256: source!.sha256 ?? null,
        calibrations: job.calibrations,
        runs: job.runs,
        gates: job.gates,
        annotations: job.annotations ?? [],
      }
    : job.documentWorkspaces?.[documentId];

  let workspaceState: SourceRevisionEvidenceInventory["workspaceState"];
  const workspaceMatches = Boolean(
    workspace && workspace.documentId === documentId && workspace.sourceSha256 === revision.sourceSha256,
  );
  if (job.activeDocumentId === documentId) workspaceState = "active";
  else if (!workspace) workspaceState = "not-recorded";
  else if (!workspaceMatches) workspaceState = "hash-mismatch";
  else workspaceState = "saved";

  const exact = (reference: { documentId?: string | null; sourceSha256?: string | null } | null | undefined) =>
    reference?.documentId === documentId && reference.sourceSha256 === revision.sourceSha256;

  if (workspaceMatches && workspace) {
    const exactRuns = workspace.runs.filter((run) => exact(run.sourceRef));
    const exactGates = workspace.gates.filter((gate) => exact(gate.sourceRef));
    const exactAnnotations = workspace.annotations.filter((annotation) => exact(annotation));
    counts.measuredRuns = exactRuns.length;
    counts.gates = exactGates.length;
    counts.sourceAnnotations = exactAnnotations.length;
    counts.calibrationCandidates = workspace.calibrations.reduce((count, calibration) =>
      count + calibration.candidates.filter((candidate) => exact(candidate.provenance)).length, 0);

    const linkedEntities = new Set<string>();
    for (const run of exactRuns) linkedEntities.add(`run:${run.id}`);
    for (const gate of exactGates) linkedEntities.add(`gate:${gate.id}`);
    for (const annotation of exactAnnotations) {
      const entityType = annotation.kind === "sketch" ? "sketch"
        : annotation.kind === "area" ? "area"
        : annotation.kind === "marker" ? "marker" : null;
      if (entityType) linkedEntities.add(`${entityType}:${annotation.id}`);
    }
    counts.assignedMeasurements = new Set((job.takeoffAssignments ?? []).filter((assignment) =>
      linkedEntities.has(`${assignment.entityType}:${assignment.entityId}`) &&
      (job.takeoffItems ?? []).some((item) => item.id === assignment.itemId),
    ).map((assignment) => `${assignment.entityType}:${assignment.entityId}`)).size;
  }

  counts.modelPartLinks = (job.takeoffModelPartAssociations ?? []).filter((association) =>
    association.projectId === job.id && exact(association),
  ).length;
  counts.overlapReviews = (job.takeoffOverlapReviews ?? []).filter((review) =>
    review.projectId === job.id && exact(review),
  ).length;
  counts.supportingDocumentReferences = (job.supportingDocumentRegister?.entries ?? []).reduce((count, entry) =>
    count + entry.drawingReferences.filter((reference) =>
      reference.drawingId === drawingId && reference.sourceDocumentId === documentId &&
      reference.sourceSha256 === revision.sourceSha256,
    ).length, 0);

  return { drawingId, documentId, sourceSha256: revision.sourceSha256, sourceState, workspaceState, counts };
}

export function unregisteredSourceDocumentIds(job: FencingJob): Set<string> {
  const registered = new Set(
    (job.sourceDrawingRegister?.drawings ?? []).flatMap((drawing) => drawing.revisions.map((revision) => revision.documentId)),
  );
  return new Set(job.documents
    .filter((document) => document.source !== "sample" && !registered.has(document.id))
    .map((document) => document.id));
}
