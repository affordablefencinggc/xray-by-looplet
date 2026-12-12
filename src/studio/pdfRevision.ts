import type { DocumentRevision, FencingJob } from "./domain.ts";
import { captureDocumentWorkspace, restoreDocumentWorkspace } from "./documentWorkspaces.ts";
import { appendJobRevision } from "./evidenceCommands.ts";
import { sourceDrawingRevisionStatus } from "./sourceDrawingRevisionStatus.ts";

/** The exact predecessor the person saw when opening the revision form. */
export type PdfRevisionRequest = {
  projectId: string;
  jobRevision: number;
  drawingId: string;
  supersedesDocumentId: string;
  sourceSha256: string;
  revisionLabel: string;
};

// Display suggestions only. Never look up a drawing or decide supersession by filename.
export function pdfLabels(filename: string) {
  const stem = filename.replace(/\.pdf$/i, "").trim();
  const number = /^([a-z]{1,4}[-_]\d{1,5})(?=$|[-_ .])/i.exec(stem)?.[1];
  const label = /(?:^|[-_ .])rev(?:ision)?[-_ .]*([a-z]|[a-z]?\d{1,3}[a-z]?)(?=$|[-_ .])/i.exec(stem)?.[1];
  return { number, label: label?.toUpperCase() };
}

export const shortRevisionLabel = (value: string) => value.trim().replace(/^rev(?:ision)?[-_ .]+/i, "").trim();

/** Build the complete next snapshot before any new bytes are written. The older drawing's
 * workspace stays intact. No measurements or calibration carry over to the new document. */
export function preparePdfRevision(job: FencingJob, sheet: number, incoming: DocumentRevision, request: PdfRevisionRequest) {
  const register = job.sourceDrawingRegister;
  const drawing = register?.drawings.find(d => d.id === request.drawingId);
  const prior = job.documents.find(d => d.id === request.supersedesDocumentId);
  const issue = drawing?.revisions.find(r => r.documentId === request.supersedesDocumentId);
  if (!register || !drawing || !prior || !issue || request.projectId !== job.id || request.jobRevision !== job.revision ||
      prior.id !== job.activeDocumentId || prior.kind !== "pdf" || prior.source === "sample" ||
      request.sourceSha256 !== prior.sha256 || issue.sourceSha256 !== prior.sha256 ||
      sourceDrawingRevisionStatus(drawing, prior.id) !== "current")
    throw Error("The project or current drawing changed. Reopen the correct PDF and add its revision again.");
  if (incoming.kind !== "pdf" || incoming.source === "sample" || !incoming.sha256)
    throw Error("Choose one PDF for the new revision.");
  if (drawing.revisions.some(r => r.sourceSha256 === incoming.sha256))
    throw Error("This PDF is already in the drawing history. Choose a different revision.");
  const label = shortRevisionLabel(request.revisionLabel);
  if (!label || label.length > 80 || drawing.revisions.some(r => shortRevisionLabel(r.revisionLabel ?? "").toLowerCase() === label.toLowerCase()))
    throw Error("Use a new revision label of up to 80 characters for this drawing.");
  if (drawing.revisions.length >= 1000) throw Error("This drawing has reached its revision limit.");
  const captured = captureDocumentWorkspace(job, sheet);
  const next = restoreDocumentWorkspace({ ...captured, documents: [...job.documents, incoming] }, incoming);
  const updated = {
    ...drawing,
    currentDocumentId: incoming.id,
    revisions: [...drawing.revisions, {
      documentId: incoming.id, sourceSha256: incoming.sha256, supersedesDocumentId: prior.id,
      revisionLabel: label, issueDateText: null, metadataConfirmed: true,
    }],
  };
  return appendJobRevision({
    ...next,
    sourceDrawingRegister: { ...register, drawings: register.drawings.map(d => d.id === drawing.id ? updated : d) },
  }, {
    entityType: "job", entityId: job.id, action: "update",
    summary: `Made revision ${label} of ${drawing.drawingNumber || drawing.title} current in place of ${prior.name}.`,
  });
}
