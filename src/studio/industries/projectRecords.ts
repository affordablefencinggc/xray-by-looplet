import type { SourceDrawingRegister, SupportingDocumentRegister } from "../domain.ts";
import { sourceDrawingRevisionStatus, type SourceDrawingRevisionStatus } from "../sourceDrawingRevisionStatus.ts";
import type { MeasurementUnit } from "../takeoffItems.ts";

/** The project's own records that an industry worksheet may link to, read from the project and never typed.
 * Built by the worksheet host; panels receive it as a prop and read no store themselves. */

/** Something recorded on a drawing issue's plan in Measure: a run, a gate or a mark (marker, trace, area). */
export type ProjectDrawingObject = {
  /** "run:<id>", "gate:<id>", "marker:<id>", "sketch:<id>" or "area:<id>". */
  key: string;
  kind: "run" | "gate" | "marker" | "sketch" | "area";
  label: string;
  sheet: number;
  /** The first point, in the drawing's own page coordinates. */
  first: { x: number; y: number } | null;
};

export type ProjectDrawingRevision = {
  documentId: string;
  sha256: string;
  revisionLabel: string | null;
  issueDateText: string | null;
  /** From the operator-curated lineage: never inferred from labels, dates or file names. */
  status: SourceDrawingRevisionStatus;
  fileName: string | null;
  /** What is recorded on this exact issue (document and fingerprint), from its saved workspace or the open one. */
  objects: ProjectDrawingObject[];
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
  /** True only while the file in this device's storage, read back and hashed, still has that same fingerprint. */
  fileMatches: boolean;
  /**
   * Review finding 6: what this device's storage holds of the file, read back and hashed. "unchecked" until that check has
   * run. Records built by industryProjectRecordsFrom always say; a record without it is read as fileMatches says.
   */
  fileState?: ProjectFileState;
};

export type ProjectFileState = "matches" | "changed" | "missing" | "unchecked";
/** What reading one project file back from this device's storage found: its bytes' SHA-256, or nothing. */
export type ProjectFileReadback = { state: "missing" } | { state: "present"; sha256: string };

/** A photo stored in the project (Checks > Evidence & exports), with the fingerprint of its original bytes. */
export type ProjectPhoto = {
  photoId: string;
  name: string;
  sha256: string | null;
  /** As recorded with the photo, when it was; null when the file carried none. */
  capturedAt: string | null;
  addedAt: string;
  caption: string;
  /**
   * Review finding 6: whether this device holds the photo's bytes, checked against its fingerprint when the project opened.
   * Records built by industryProjectRecordsFrom always say; a photo without it is read as before.
   */
  bytes?: "verified" | "missing" | "corrupt" | "unreadable" | "unchecked";
};

export type IndustryProjectRecords = { drawings: ProjectDrawing[]; takeoff: ProjectTakeoff | null; supportingDocuments: ProjectSupportingDocument[]; photos: ProjectPhoto[] };

export const EMPTY_PROJECT_RECORDS: IndustryProjectRecords = { drawings: [], takeoff: null, supportingDocuments: [], photos: [] };

/** A revision with no label is still a distinct issue; it is named by its file so two never read alike. */
export const projectRevisionLabel = (revision: Pick<ProjectDrawingRevision, "revisionLabel" | "fileName" | "documentId">) =>
  revision.revisionLabel?.trim() || `unlabelled issue ${revision.fileName ?? revision.documentId}`;

/** The parts of a project that hold what was drawn on each drawing issue. */
export type ProjectWorkspaces = {
  activeDocumentId: string | null;
  runs: readonly { id: string; label: string; sheet: number; points: readonly { x: number; y: number }[]; sourceRef?: { documentId: string; sourceSha256: string } | null }[];
  gates: readonly { id: string; label: string; sheet: number; points?: readonly { x: number; y: number }[]; sourceRef?: { documentId: string; sourceSha256: string } | null }[];
  annotations?: readonly { id: string; kind: string; label: string; sheet: number; points: readonly { x: number; y: number }[]; documentId: string; sourceSha256: string | null }[];
  documentWorkspaces?: Record<string, {
    documentId: string; sourceSha256: string | null;
    runs: ProjectWorkspaces["runs"]; gates: ProjectWorkspaces["gates"]; annotations?: ProjectWorkspaces["annotations"];
  } | undefined>;
};

/** The runs, gates and marks recorded on one exact drawing issue; nothing from another issue or an unmatched file. */
export function projectDrawingObjects(workspaces: ProjectWorkspaces | undefined, documentId: string, sha256: string): ProjectDrawingObject[] {
  if (!workspaces) return [];
  const saved = workspaces.documentWorkspaces?.[documentId];
  const space = workspaces.activeDocumentId === documentId
    ? { runs: workspaces.runs, gates: workspaces.gates, annotations: workspaces.annotations ?? [] }
    : saved && saved.documentId === documentId && saved.sourceSha256 === sha256 ? { runs: saved.runs, gates: saved.gates, annotations: saved.annotations ?? [] } : null;
  if (!space) return [];
  const exact = (ref: { documentId: string; sourceSha256: string | null } | null | undefined) => ref?.documentId === documentId && ref.sourceSha256 === sha256;
  const point = (points: readonly { x: number; y: number }[] | undefined) => points && points.length > 0 ? { x: points[0].x, y: points[0].y } : null;
  const objects: ProjectDrawingObject[] = [];
  for (const run of space.runs) if (exact(run.sourceRef)) objects.push({ key: `run:${run.id}`, kind: "run", label: run.label, sheet: run.sheet, first: point(run.points) });
  for (const gate of space.gates) if (exact(gate.sourceRef)) objects.push({ key: `gate:${gate.id}`, kind: "gate", label: gate.label, sheet: gate.sheet, first: point(gate.points) });
  for (const annotation of space.annotations) {
    if (!exact(annotation)) continue;
    const kind = annotation.kind === "marker" ? "marker" : annotation.kind === "area" ? "area" : annotation.kind === "sketch" ? "sketch" : null;
    if (!kind) continue;
    objects.push({ key: `${kind}:${annotation.id}`, kind, label: annotation.label || (kind === "marker" ? "Marker" : kind === "area" ? "Area" : "Manual trace"), sheet: annotation.sheet, first: point(annotation.points) });
  }
  return objects;
}

export function industryProjectRecordsFrom(input: {
  sourceDrawingRegister?: SourceDrawingRegister | null;
  workspaces?: ProjectWorkspaces;
  supportingDocumentRegister?: SupportingDocumentRegister | null;
  documents: readonly { id: string; name?: string; sha256?: string | null }[];
  photos?: readonly { id: string; name: string; sha256: string | null; capturedAt: string | null; addedAt: string; caption: string }[];
  /** Review finding 6: each supporting document's file as read back from this device's storage (checkProjectDocumentFiles). Absent: not checked. */
  documentFiles?: ReadonlyMap<string, ProjectFileReadback>;
  /** Review finding 6: each photo's verification when the project opened (the studio's asset readiness: ready, missing, corrupt, ...). */
  photoStates?: Readonly<Record<string, string>>;
}): IndustryProjectRecords {
  const photoBytes = (id: string): NonNullable<ProjectPhoto["bytes"]> => {
    const state = input.photoStates?.[id];
    // "unverified" is a check that failed to read the stored record at all; idle or loading has not run yet.
    return state === "ready" ? "verified" : state === "missing" ? "missing" : state === "corrupt" ? "corrupt" : state === "unverified" ? "unreadable" : "unchecked";
  };
  const photos = (input.photos ?? []).map((photo): ProjectPhoto => ({
    photoId: photo.id, name: photo.name, sha256: photo.sha256, capturedAt: photo.capturedAt, addedAt: photo.addedAt, caption: photo.caption, bytes: photoBytes(photo.id),
  }));
  // A file confirms nothing on its record's word alone: the register, the project's metadata and the bytes this device holds must all agree.
  const fileState = (documentId: string, recorded: string): ProjectFileState => {
    if (!fingerprints.has(documentId)) return "missing";
    if (fingerprints.get(documentId) !== recorded) return "changed";
    const read = input.documentFiles?.get(documentId);
    if (!read) return "unchecked";
    if (read.state === "missing") return "missing";
    return read.sha256 === recorded ? "matches" : "changed";
  };
  const names = new Map(input.documents.map((document) => [document.id, document.name ?? null]));
  const fingerprints = new Map(input.documents.map((document) => [document.id, document.sha256 ?? null]));
  const supportingDocuments = (input.supportingDocumentRegister?.entries ?? []).map((entry): ProjectSupportingDocument => {
    const state = fileState(entry.documentId, entry.sourceSha256);
    return {
      entryId: entry.id,
      documentId: entry.documentId,
      title: entry.title,
      type: entry.type,
      reviewState: entry.reviewState,
      sha256: entry.sourceSha256,
      fileName: names.get(entry.documentId) ?? null,
      fileMatches: state === "matches",
      fileState: state,
    };
  });
  const drawings = (input.sourceDrawingRegister?.drawings ?? []).map((drawing): ProjectDrawing => {
    const revisions = drawing.revisions.map((revision): ProjectDrawingRevision => ({
      documentId: revision.documentId,
      sha256: revision.sourceSha256,
      revisionLabel: revision.revisionLabel,
      issueDateText: revision.issueDateText,
      status: sourceDrawingRevisionStatus(drawing, revision.documentId),
      fileName: names.get(revision.documentId) ?? null,
      objects: projectDrawingObjects(input.workspaces, revision.documentId, revision.sourceSha256),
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
  return { drawings, takeoff: null, supportingDocuments, photos };
}

/**
 * Review finding 6: reads each project file back from this device's storage and hashes its bytes, so a record is judged by the
 * file itself and not by the fingerprint written beside it. A file that cannot be read is missing.
 */
export async function checkProjectDocumentFiles(documentIds: readonly string[], read: (documentId: string) => Promise<Uint8Array | null>): Promise<Map<string, ProjectFileReadback>> {
  const found = new Map<string, ProjectFileReadback>();
  for (const documentId of new Set(documentIds)) {
    let bytes: Uint8Array | null = null;
    try { bytes = await read(documentId); } catch { bytes = null; }
    if (!bytes) { found.set(documentId, { state: "missing" }); continue; }
    const digest = await globalThis.crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
    found.set(documentId, { state: "present", sha256: [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("") });
  }
  return found;
}

/** The registered drawing and issue for a document, or null when the register no longer holds it. */
export function findProjectRevision(records: IndustryProjectRecords, documentId: string) {
  for (const drawing of records.drawings) {
    const revision = drawing.revisions.find((entry) => entry.documentId === documentId);
    if (revision) return { drawing, revision };
  }
  return null;
}
