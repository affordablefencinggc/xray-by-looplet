import type { SourceDrawingRegister, SupportingDocumentRegister } from "../domain.ts";
import { sourceDrawingRevisionStatus, type SourceDrawingRevisionStatus } from "../sourceDrawingRevisionStatus.ts";
import type { MeasurementUnit } from "../takeoffItems.ts";

/** The project's own records that an industry worksheet may link to, read from the project and never typed.
 * Built by the worksheet host; panels receive it as a prop and read no store themselves. */

export type ProjectDrawingRevision = {
  documentId: string;
  sha256: string;
  revisionLabel: string | null;
  issueDateText: string | null;
  /** From the operator-curated lineage: never inferred from labels, dates or file names. */
  status: SourceDrawingRevisionStatus;
  fileName: string | null;
};

export type ProjectDrawing = {
  /** The register's own drawing id. */
  drawingId: string;
  /** The drawing number when one is registered, otherwise its title. */
  label: string;
  title: string;
  /** Only an issue the register's lineage confirms as current; null when none is confirmed. */
  currentDocumentId: string | null;
  currentRevisionLabel: string | null;
  revisions: ProjectDrawingRevision[];
};

/** One takeoff item of the project as the Takeoff screen counts it now. */
export type ProjectTakeoffItem = {
  itemId: string;
  name: string;
  unit: MeasurementUnit;
  /** Sum of the counted measurements: calibrated, on the verified source, not held or excluded as an overlap. */
  measuredQty: number;
  countedMeasurements: number;
  /** Assigned measurements left out of measuredQty (no locked scale, wrong source, overlap held). */
  notCounted: number;
};

/** The project's measured takeoff on its active drawing. unavailableReason is set when nothing can be counted. */
export type ProjectTakeoff = {
  documentId: string | null;
  documentName: string | null;
  unavailableReason: string | null;
  items: ProjectTakeoffItem[];
};

/** One entry of the project's supporting document register (a report, an approval, a calculation package). */
export type ProjectSupportingDocument = {
  entryId: string;
  documentId: string;
  title: string;
  type: string;
  /** The operator's review state in the register: never inferred. */
  reviewState: "needs-review" | "confirmed-current" | "superseded";
  /** The fingerprint recorded when the file was registered. */
  sha256: string;
  fileName: string | null;
  /** True only while the imported file is still in the project with that same fingerprint. */
  fileMatches: boolean;
};

export type IndustryProjectRecords = { drawings: ProjectDrawing[]; takeoff: ProjectTakeoff | null; supportingDocuments: ProjectSupportingDocument[] };

export const EMPTY_PROJECT_RECORDS: IndustryProjectRecords = { drawings: [], takeoff: null, supportingDocuments: [] };

/** A revision with no label is still a distinct issue; it is named by its file so two never read alike. */
export const projectRevisionLabel = (revision: Pick<ProjectDrawingRevision, "revisionLabel" | "fileName" | "documentId">) =>
  revision.revisionLabel?.trim() || `unlabelled issue ${revision.fileName ?? revision.documentId}`;

export function industryProjectRecordsFrom(input: {
  sourceDrawingRegister?: SourceDrawingRegister | null;
  supportingDocumentRegister?: SupportingDocumentRegister | null;
  documents: readonly { id: string; name?: string; sha256?: string | null }[];
}): IndustryProjectRecords {
  const names = new Map(input.documents.map((document) => [document.id, document.name ?? null]));
  const fingerprints = new Map(input.documents.map((document) => [document.id, document.sha256 ?? null]));
  const supportingDocuments = (input.supportingDocumentRegister?.entries ?? []).map((entry): ProjectSupportingDocument => ({
    entryId: entry.id,
    documentId: entry.documentId,
    title: entry.title,
    type: entry.type,
    reviewState: entry.reviewState,
    sha256: entry.sourceSha256,
    fileName: names.get(entry.documentId) ?? null,
    fileMatches: fingerprints.get(entry.documentId) === entry.sourceSha256,
  }));
  const drawings = (input.sourceDrawingRegister?.drawings ?? []).map((drawing): ProjectDrawing => {
    const revisions = drawing.revisions.map((revision): ProjectDrawingRevision => ({
      documentId: revision.documentId,
      sha256: revision.sourceSha256,
      revisionLabel: revision.revisionLabel,
      issueDateText: revision.issueDateText,
      status: sourceDrawingRevisionStatus(drawing, revision.documentId),
      fileName: names.get(revision.documentId) ?? null,
    }));
    const current = revisions.find((revision) => revision.status === "current") ?? null;
    return {
      drawingId: drawing.id,
      label: drawing.drawingNumber?.trim() || drawing.title,
      title: drawing.title,
      currentDocumentId: current?.documentId ?? null,
      currentRevisionLabel: current ? projectRevisionLabel(current) : null,
      revisions,
    };
  });
  return { drawings, takeoff: null, supportingDocuments };
}

/** The registered drawing and issue for a document, or null when the register no longer holds it. */
export function findProjectRevision(records: IndustryProjectRecords, documentId: string) {
  for (const drawing of records.drawings) {
    const revision = drawing.revisions.find((entry) => entry.documentId === documentId);
    if (revision) return { drawing, revision };
  }
  return null;
}
