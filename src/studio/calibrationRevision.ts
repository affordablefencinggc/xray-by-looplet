import {
  getCalibrationForSheet,
  sourceBoundCalibrationIssue,
  type Calibration,
} from "./calibration.ts";
import type { DocumentRevision, FencingJob } from "./domain.ts";

type RevisionJob = Pick<FencingJob, "activeDocumentId" | "documents" | "sourceDrawingRegister">;
type CalibrationJob = RevisionJob & Pick<FencingJob, "calibrations">;

export type SourceDrawingRevisionStatus =
  | "missing-source"
  | "sample"
  | "unverified"
  | "unregistered"
  | "current"
  | "not-current"
  | "unconfirmed"
  | "hash-mismatch"
  | "ambiguous";

export type SourceDrawingRevisionContext = {
  status: SourceDrawingRevisionStatus;
  sourceName: string | null;
  documentId: string | null;
  sourceSha256: string | null;
  drawingTitle: string | null;
  drawingNumber: string | null;
  revisionLabel: string | null;
  issue: string | null;
};

export type CalibrationLineageState =
  | "sample"
  | "unavailable"
  | "uncalibrated"
  | "unlocked"
  | "conflict"
  | "stale"
  | "locked";

export type CalibrationLineage = SourceDrawingRevisionContext & {
  sheet: number;
  state: CalibrationLineageState;
  calibrationSource: Calibration["source"] | null;
  candidateMethod: string | null;
  candidateDocumentId: string | null;
  candidateSourceSha256: string | null;
  candidateMatchesActiveSource: boolean | null;
  measurementIssue: string | null;
};

/** Describes the exact active source issue without inferring lineage from filenames or dates. */
export function sourceDrawingRevisionContext(
  job: RevisionJob,
  documentId: string | null = job.activeDocumentId,
): SourceDrawingRevisionContext {
  const document = documentId
    ? job.documents.find((entry) => entry.id === documentId) ?? null
    : null;
  if (!document) return {
    status: "missing-source",
    sourceName: null,
    documentId: null,
    sourceSha256: null,
    drawingTitle: null,
    drawingNumber: null,
    revisionLabel: null,
    issue: "Select an active source drawing before measuring.",
  };
  if (document.source === "sample") return {
    status: "sample",
    sourceName: document.name,
    documentId: document.id,
    sourceSha256: document.sha256,
    drawingTitle: null,
    drawingNumber: null,
    revisionLabel: null,
    issue: null,
  };
  if (!document.sha256 || !/^[a-f0-9]{64}$/.test(document.sha256)) return {
    status: "unverified",
    sourceName: document.name,
    documentId: document.id,
    sourceSha256: document.sha256,
    drawingTitle: null,
    drawingNumber: null,
    revisionLabel: null,
    issue: "The active source drawing has no verified file identity.",
  };

  const matches = (job.sourceDrawingRegister?.drawings ?? []).flatMap((drawing) => {
    const revision = drawing.revisions.find((entry) => entry.documentId === document.id);
    return revision ? [{ drawing, revision }] : [];
  });
  if (matches.length === 0) return {
    status: "unregistered",
    sourceName: document.name,
    documentId: document.id,
    sourceSha256: document.sha256,
    drawingTitle: null,
    drawingNumber: null,
    revisionLabel: null,
    issue: null,
  };
  if (matches.length !== 1) return {
    status: "ambiguous",
    sourceName: document.name,
    documentId: document.id,
    sourceSha256: document.sha256,
    drawingTitle: null,
    drawingNumber: null,
    revisionLabel: null,
    issue: "This source is linked to more than one drawing record. Resolve the drawing register before measuring.",
  };

  const { drawing, revision } = matches[0];
  // The PDF importer seeds the family title with the first filename stem. On a
  // linked issue, let both lineage views fall back to the active filename if
  // that default still names the original PDF. Keep custom titles and every
  // registered number, label and supersession decision as recorded.
  const first = document.kind === "pdf" && revision.supersedesDocumentId
    ? drawing.revisions.find(entry => entry.supersedesDocumentId === null)
    : null;
  const original = first && job.documents.find(entry => entry.id === first.documentId && entry.sha256 === first.sourceSha256);
  const inheritedTitle = original?.kind === "pdf" && drawing.title === original.name.replace(/\.pdf$/i, "").trim();
  const base = {
    sourceName: document.name,
    documentId: document.id,
    sourceSha256: document.sha256,
    drawingTitle: inheritedTitle ? null : drawing.title,
    drawingNumber: drawing.drawingNumber,
    revisionLabel: revision.revisionLabel,
  };
  if (revision.sourceSha256 !== document.sha256) return {
    ...base,
    status: "hash-mismatch",
    issue: "The active source bytes do not match the registered drawing revision. Re-register the matching source before measuring.",
  };
  if (drawing.currentDocumentId !== document.id) return {
    ...base,
    status: "not-current",
    issue: "This drawing issue is not confirmed as current in the source drawing register. Select the current issue before measuring.",
  };
  if (!revision.metadataConfirmed) return {
    ...base,
    status: "unconfirmed",
    issue: "The current drawing revision details are not confirmed. Confirm the source drawing register before measuring.",
  };
  return { ...base, status: "current", issue: null };
}

/** Shared fail-closed gate for metric measurements and source-linked quantities. */
export function calibrationMeasurementIssue(
  job: CalibrationJob,
  sheet: number,
  calibration: Calibration | null = getCalibrationForSheet(job.calibrations, sheet),
): string | null {
  const source = sourceDrawingRevisionContext(job);
  if (source.issue) return source.issue;
  if (source.status === "sample") return null;
  if (calibration?.conflict) {
    return "Calibration candidates conflict. Select one source explicitly before measuring.";
  }
  if (!source.documentId || !source.sourceSha256) {
    return "The active source drawing has no verified file identity.";
  }
  return sourceBoundCalibrationIssue(calibration, {
    sheet,
    documentId: source.documentId,
    sourceSha256: source.sourceSha256,
  });
}

export function calibrationLineageForSheet(job: CalibrationJob, sheet: number): CalibrationLineage {
  const context = sourceDrawingRevisionContext(job);
  const calibration = getCalibrationForSheet(job.calibrations, sheet);
  const candidate = calibration?.candidates.find((entry) => entry.id === calibration.selectedCandidateId) ?? null;
  const measurementIssue = calibrationMeasurementIssue(job, sheet, calibration);
  const candidateMatchesActiveSource = candidate
    ? candidate.provenance.documentId === context.documentId &&
      candidate.provenance.sourceSha256 === context.sourceSha256 &&
      calibration?.sheet === sheet
    : null;
  const state: CalibrationLineageState = context.status === "sample"
    ? "sample"
    : context.status === "missing-source" || context.status === "unverified"
      ? "unavailable"
      : context.issue
        ? "stale"
        : calibration?.conflict
          ? "conflict"
          : !calibration?.locked
            ? calibration?.candidates.length
              ? "unlocked"
              : "uncalibrated"
            : measurementIssue
              ? "stale"
              : "locked";

  return {
    ...context,
    sheet,
    state,
    calibrationSource: calibration?.source ?? null,
    candidateMethod: candidate?.provenance.method ?? null,
    candidateDocumentId: candidate?.provenance.documentId ?? null,
    candidateSourceSha256: candidate?.provenance.sourceSha256 ?? null,
    candidateMatchesActiveSource,
    measurementIssue,
  };
}
