import { sha256 } from "@noble/hashes/sha2.js";
import type { DocumentRevision, FencingJob, SourceDrawingRecord, SourceDrawingRevisionEntry } from "./domain.ts";
import { computeTakeoffTotals, listTakeoffMeasurements, type ItemTotal } from "./takeoffItems.ts";
import { sourceDrawingRevisionStatus } from "./sourceDrawingRevisionStatus.ts";

type IssueWorkspace = {
  document: DocumentRevision;
  revision: SourceDrawingRevisionEntry;
  workspace: NonNullable<FencingJob["documentWorkspaces"]>[string] | {
    documentId: string;
    sourceSha256: string | null;
    sheet: number;
    calibrations: FencingJob["calibrations"];
    runs: FencingJob["runs"];
    gates: FencingJob["gates"];
    annotations: NonNullable<FencingJob["annotations"]>;
  };
};

type WorkspaceEntities = Pick<NonNullable<FencingJob["documentWorkspaces"]>[string], "runs" | "gates" | "annotations">;

export type RevisionTakeoffCoverageItem = {
  itemId: string;
  itemName: string;
  kind: ItemTotal["item"]["kind"];
  unit: ItemTotal["unit"];
  quantity: number;
  measurementCount: number;
};

export type RevisionTakeoffAssessment =
  | { status: "unavailable"; reason: string }
  | { status: "ready"; evidenceFingerprint: string; items: RevisionTakeoffCoverageItem[] };

const entityKey = (type: string, id: string) => `${type}:${id}`;
const unavailable = (reason: string): RevisionTakeoffAssessment => ({ status: "unavailable", reason });

function workspaceForIssue(job: FencingJob, drawing: SourceDrawingRecord, documentId: string): IssueWorkspace | null {
  const revision = drawing.revisions.find((entry) => entry.documentId === documentId);
  const document = job.documents.find((entry) => entry.id === documentId);
  if (!revision || !document || document.source === "sample" || !document.sha256 || document.sha256 !== revision.sourceSha256) return null;
  const workspace = job.activeDocumentId === documentId
    ? {
        documentId,
        sourceSha256: document.sha256,
        sheet: job.activeSheet ?? 0,
        calibrations: job.calibrations,
        runs: job.runs,
        gates: job.gates,
        annotations: job.annotations ?? [],
      }
    : job.documentWorkspaces?.[documentId];
  if (!workspace || workspace.documentId !== documentId || workspace.sourceSha256 !== revision.sourceSha256) return null;
  return { document, revision, workspace };
}

function issueEntityKeys(workspace: WorkspaceEntities): Set<string> {
  const keys = new Set<string>();
  for (const run of workspace.runs) keys.add(entityKey("run", run.id));
  for (const gate of workspace.gates) keys.add(entityKey("gate", gate.id));
  for (const annotation of workspace.annotations) {
    if (annotation.kind === "angle") continue;
    const type = annotation.kind === "area" ? "area" : annotation.kind === "marker" ? "marker" : "sketch";
    keys.add(entityKey(type, annotation.id));
    if (annotation.kind === "area") keys.add(entityKey("perimeter", annotation.id));
  }
  return keys;
}

function workspaceIdentityCollisions(job: FencingJob): string[] {
  const ownerByEntity = new Map<string, Set<string>>();
  for (const document of job.documents) {
    if (document.source === "sample") continue;
    const workspace = job.activeDocumentId === document.id
      ? {
          documentId: document.id,
          sourceSha256: document.sha256 ?? null,
          runs: job.runs,
          gates: job.gates,
          annotations: job.annotations ?? [],
        }
      : job.documentWorkspaces?.[document.id];
    if (!workspace || workspace.documentId !== document.id || workspace.sourceSha256 !== (document.sha256 ?? null)) continue;
    for (const key of issueEntityKeys(workspace)) {
      const owners = ownerByEntity.get(key) ?? new Set<string>();
      owners.add(document.id);
      ownerByEntity.set(key, owners);
    }
  }
  return [...ownerByEntity].filter(([, owners]) => owners.size > 1).map(([key]) => key);
}

function isolatedIssueJob(job: FencingJob, drawing: SourceDrawingRecord, issue: IssueWorkspace): FencingJob {
  const keys = issueEntityKeys(issue.workspace);
  const filteredDrawing = {
    ...drawing,
    revisions: [issue.revision],
    currentDocumentId: issue.document.id,
  };
  const assignments = (job.takeoffAssignments ?? []).filter((assignment) =>
    keys.has(entityKey(assignment.entityType, assignment.entityId)));
  const overlapReviews = (job.takeoffOverlapReviews ?? []).filter((review) =>
    review.projectId === job.id && review.documentId === issue.document.id && review.sourceSha256 === issue.revision.sourceSha256);
  return {
    ...job,
    activeDocumentId: issue.document.id,
    activeSheet: issue.workspace.sheet,
    calibrations: issue.workspace.calibrations,
    runs: issue.workspace.runs,
    gates: issue.workspace.gates,
    annotations: issue.workspace.annotations,
    takeoffAssignments: assignments,
    takeoffOverlapReviews: overlapReviews,
    sourceDrawingRegister: { schemaVersion: 1, drawings: [filteredDrawing] },
  };
}

function evidenceFingerprint(job: FencingJob, drawing: SourceDrawingRecord, issue: IssueWorkspace): string {
  const entityKeys = issueEntityKeys(issue.workspace);
  const assignments = (job.takeoffAssignments ?? [])
    .filter((entry) => entityKeys.has(entityKey(entry.entityType, entry.entityId)))
    .slice()
    .sort((a, b) => entityKey(a.entityType, a.entityId).localeCompare(entityKey(b.entityType, b.entityId)) || a.itemId.localeCompare(b.itemId));
  const overlapReviews = (job.takeoffOverlapReviews ?? [])
    .filter((entry) => entry.projectId === job.id && entry.documentId === issue.document.id && entry.sourceSha256 === issue.revision.sourceSha256)
    .slice()
    .sort((a, b) => a.pairId.localeCompare(b.pairId));
  const snapshot = {
    projectId: job.id,
    drawing: {
      id: drawing.id,
      title: drawing.title,
      drawingNumber: drawing.drawingNumber,
      discipline: drawing.discipline,
      revision: {
        documentId: issue.revision.documentId,
        sourceSha256: issue.revision.sourceSha256,
        revisionLabel: issue.revision.revisionLabel,
        issueDateText: issue.revision.issueDateText,
        metadataConfirmed: issue.revision.metadataConfirmed,
        supersedesDocumentId: issue.revision.supersedesDocumentId,
      },
    },
    source: {
      id: issue.document.id,
      name: issue.document.name,
      kind: issue.document.kind,
      pageCount: issue.document.pageCount,
      sha256: issue.document.sha256,
    },
    workspace: {
      documentId: issue.workspace.documentId,
      sourceSha256: issue.workspace.sourceSha256,
      sheet: issue.workspace.sheet,
      calibrations: issue.workspace.calibrations,
      runs: issue.workspace.runs,
      gates: issue.workspace.gates,
      annotations: issue.workspace.annotations,
    },
    takeoffItems: (job.takeoffItems ?? []).slice().sort((a, b) => a.id.localeCompare(b.id)),
    assignments,
    overlapReviews,
  };
  const digest = sha256(new TextEncoder().encode(JSON.stringify(snapshot)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function quantitiesForIssue(job: FencingJob, drawing: SourceDrawingRecord, issue: IssueWorkspace): Map<string, ItemTotal> | string {
  const sourceReferenceMatches = (reference: { documentId?: string | null; sourceSha256?: string | null } | null | undefined) =>
    reference?.documentId === issue.document.id && reference.sourceSha256 === issue.revision.sourceSha256;
  if (
    issue.workspace.runs.some((entry) => !sourceReferenceMatches(entry.sourceRef)) ||
    issue.workspace.gates.some((entry) => !sourceReferenceMatches(entry.sourceRef)) ||
    issue.workspace.annotations.some((entry) => !sourceReferenceMatches(entry))
  ) return "The issue has measurements not bound to its exact source file.";

  const entityKeys = issueEntityKeys(issue.workspace);
  const assignmentCounts = new Map<string, number>();
  for (const assignment of job.takeoffAssignments ?? []) {
    const key = entityKey(assignment.entityType, assignment.entityId);
    if (entityKeys.has(key)) assignmentCounts.set(key, (assignmentCounts.get(key) ?? 0) + 1);
  }
  if ([...assignmentCounts.values()].some((count) => count > 1)) return "A measurement has conflicting or duplicate takeoff-item assignments.";

  const isolated = isolatedIssueJob(job, drawing, issue);
  const measurements = listTakeoffMeasurements(isolated, { sourceReady: true });
  if (measurements.some((measurement) => measurement.quantity === null)) {
    return "At least one measurement is uncounted. Resolve its source, calibration, or geometry before comparing.";
  }
  const definitions = new Map((job.takeoffItems ?? []).map((item) => [item.id, item]));
  for (const measurement of measurements) {
    if (!measurement.itemId) continue;
    const definition = definitions.get(measurement.itemId);
    if (!definition) continue;
    const expectedUnit = definition.kind === "length" ? "m" : definition.kind === "area" ? "m²" : "ea";
    if (definition.kind !== measurement.kind || expectedUnit !== measurement.unit) {
      return `The measured ${measurement.unit} quantity “${measurement.label}” is assigned to an incompatible takeoff item.`;
    }
  }
  const totals = computeTakeoffTotals(isolated, measurements);
  if (totals.unassigned.length > 0) return "Assign every measured quantity to a takeoff item before comparing.";
  if (totals.uncounted.length > 0) return "At least one assigned quantity is uncounted. Resolve it before comparing.";
  if (totals.overlapIssues.length > 0) return "The overlap scan is incomplete for this issue.";
  if (totals.overlapPairs.some((pair) => pair.decision === null)) {
    // Takeoff is paused for an issue that is not the drawing's current issue, so its overlap review is hidden there. Say so and
    // name the route that works: make the issue current, review, then restore the right current issue.
    return drawing.currentDocumentId === issue.document.id
      ? "Resolve every overlapping measurement before comparing."
      : "This earlier issue has overlapping measurements that still need review, and Takeoff is paused while it is not the current issue. Set it as the current issue in the register, review the overlaps in Takeoff, then set the right issue current again.";
  }
  if (totals.items.some((item) => item.uncounted > 0 || item.overlapHeld > 0)) return "Some item quantities are withheld from the takeoff total.";
  return new Map(totals.items.map((item) => [item.item.id, item]));
}

/** Fingerprint only the issue-specific evidence that can contribute to its quantity result. */
export function revisionTakeoffEvidenceFingerprint(job: FencingJob, drawingId: string, documentId: string): string | null {
  const drawing = job.sourceDrawingRegister?.drawings.find((entry) => entry.id === drawingId);
  const issue = drawing && workspaceForIssue(job, drawing, documentId);
  if (!drawing || !issue || issue.revision.sourceSha256 !== issue.document.sha256) return null;
  if (!issue.revision.metadataConfirmed || sourceDrawingRevisionStatus(drawing, documentId) === "needs-review") return null;
  const exactSourceReference = (reference: { documentId?: string | null; sourceSha256?: string | null } | null | undefined) =>
    reference?.documentId === documentId && reference.sourceSha256 === issue.revision.sourceSha256;
  if (
    issue.workspace.runs.some((entry) => !exactSourceReference(entry.sourceRef)) ||
    issue.workspace.gates.some((entry) => !exactSourceReference(entry.sourceRef)) ||
    issue.workspace.annotations.some((entry) => !exactSourceReference(entry))
  ) return null;
  return evidenceFingerprint(job, drawing, issue);
}

/** Summarize the current base quantities for explicit per-item source review. */
export function revisionTakeoffAssessment(job: FencingJob, drawingId: string, documentId: string): RevisionTakeoffAssessment {
  const drawing = job.sourceDrawingRegister?.drawings.find((entry) => entry.id === drawingId);
  if (!drawing) return unavailable("This drawing family is no longer in the project register.");
  if (sourceDrawingRevisionStatus(drawing, documentId) === "needs-review") return unavailable("Confirm the drawing issue metadata and lineage before reviewing its takeoff.");
  const issue = workspaceForIssue(job, drawing, documentId);
  if (!issue) return unavailable("A saved workspace or exact project source identity is missing.");
  if (!job.takeoffItems?.length) return unavailable("Add named takeoff items before reviewing quantities for this drawing issue.");
  if (workspaceIdentityCollisions(job).length > 0) return unavailable("Measurement IDs repeat across drawing workspaces, so project-level takeoff assignments cannot be attributed safely.");
  const totals = quantitiesForIssue(job, drawing, issue);
  if (typeof totals === "string") return unavailable(totals);
  const fingerprint = revisionTakeoffEvidenceFingerprint(job, drawingId, documentId);
  if (!fingerprint) return unavailable("This issue's source-bound measurements or saved workspace are incomplete.");
  const items = (job.takeoffItems ?? []).slice().sort((a, b) => a.id.localeCompare(b.id)).map((definition) => {
    const total = totals.get(definition.id);
    if (!total) throw new Error("A takeoff item is missing from its issue totals.");
    return {
      itemId: definition.id,
      itemName: definition.name,
      kind: definition.kind,
      unit: total.unit,
      quantity: total.quantity,
      measurementCount: total.measurements,
    };
  });
  return { status: "ready", evidenceFingerprint: fingerprint, items };
}

/** Identify open gates before an operator records that an issue's takeoff is complete. */
export function revisionTakeoffReadinessIssue(job: FencingJob, drawingId: string, documentId: string): string | null {
  const assessment = revisionTakeoffAssessment(job, drawingId, documentId);
  return assessment.status === "unavailable" ? assessment.reason : null;
}
