import {
  createBrowserPlanStore,
  inspectPlanBytes,
  persistImportedPlanContent,
  validateImportedPlan,
} from "../documents.ts";
import { MAX_PLAN_BYTES, type PlanContentStore } from "../documentContract.ts";
import type { DocumentRevision } from "../domain.ts";
import type { ArchitectProject, ArchitectExternalReference } from "./model.ts";
import { uuid } from "./model.ts";

export type ExternalReferenceStatus = "present" | "missing" | "stale" | "unreadable";
export type ExternalReferenceCheck = {
  id: string;
  name: string;
  documentId: string;
  sha256: string;
  status: ExternalReferenceStatus;
};
export type ExternalReferenceReport = {
  projectId: string;
  entries: ExternalReferenceCheck[];
  unavailable: ExternalReferenceCheck[];
  summary: string;
};
export type ExternalReferenceVerifier = (
  projectId: string,
  reference: ArchitectExternalReference,
) => Promise<ExternalReferenceStatus>;
export type BrowserReferenceFile = Pick<File, "name" | "size" | "arrayBuffer">;

async function selectedBytes(file: BrowserReferenceFile): Promise<Uint8Array> {
  if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > MAX_PLAN_BYTES)
    throw Error(`Choose a non-empty external source no larger than ${Math.round(MAX_PLAN_BYTES / (1024 * 1024))} MB.`);
  const buffer = await file.arrayBuffer();
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength !== file.size)
    throw Error("The selected external source could not be read at its reported size.");
  return new Uint8Array(buffer);
}

function checkedExternalRevision(revision: DocumentRevision): ArchitectExternalReference["revision"] {
  if (
    !(revision.kind === "pdf" || revision.kind === "dxf" || revision.kind === "svg" || revision.kind === "dwg") ||
    revision.pageCount === null ||
    revision.sha256 === null ||
    revision.source === "sample"
  ) throw Error("The selected file does not have a supported external source revision.");
  return {
    id: revision.id,
    name: revision.name,
    kind: revision.kind,
    importedAt: revision.importedAt,
    pageCount: revision.pageCount,
    sha256: revision.sha256,
    source: revision.source,
  };
}

/** A browser keeps source bytes, not a machine-specific folder path. The reference itself is stored with the design. */
export async function linkArchitectExternalReference(
  projectId: string,
  file: BrowserReferenceFile,
  store: PlanContentStore = createBrowserPlanStore(),
  beforeWrite?: () => void,
  now = new Date().toISOString(),
): Promise<ArchitectExternalReference> {
  const bytes = await selectedBytes(file);
  const imported = await inspectPlanBytes({ name: file.name, bytes, source: "web" }, now);
  beforeWrite?.();
  await persistImportedPlanContent(imported, projectId, store, beforeWrite);
  return {
    id: uuid(),
    revision: checkedExternalRevision(imported.revision),
    sizeBytes: imported.binary.sizeBytes,
    linkedAt: now,
  };
}

export type RelinkExternalReferenceResult = {
  reference: ArchitectExternalReference;
  outcome: "verified" | "repaired" | "reloaded" | "cancelled";
};
export type ConfirmExternalReferenceReload = (
  previous: ArchitectExternalReference,
  next: ArchitectExternalReference["revision"],
) => Promise<boolean>;

/** Verify the selected original, restore a missing exact source, or store a changed file as a new source revision. */
export async function relinkArchitectExternalReference(
  projectId: string,
  existing: ArchitectExternalReference,
  file: BrowserReferenceFile,
  store: PlanContentStore = createBrowserPlanStore(),
  beforeWrite?: () => void,
  confirmReload?: ConfirmExternalReferenceReload,
  now = new Date().toISOString(),
): Promise<RelinkExternalReferenceResult> {
  const bytes = await selectedBytes(file);
  const inspected = await inspectPlanBytes({ name: file.name, bytes, source: "web" }, now);
  beforeWrite?.();
  const sameRecordedSource =
    inspected.revision.name === existing.revision.name &&
    inspected.revision.kind === existing.revision.kind &&
    inspected.revision.sha256 === existing.revision.sha256 &&
    inspected.binary.sizeBytes === existing.sizeBytes;
  if (sameRecordedSource) {
    const exact = {
      ...inspected,
      revision: existing.revision,
      binary: {
        ...inspected.binary,
        documentId: existing.revision.id,
        name: existing.revision.name,
        kind: existing.revision.kind,
        sha256: existing.revision.sha256!,
      },
    };
    try {
      await persistImportedPlanContent(exact, projectId, store, beforeWrite);
      return { reference: existing, outcome: "verified" };
    } catch (error) {
      if (!(error instanceof Error) || !/different plan source already uses this document ID/i.test(error.message)) throw error;
      // Preserve a conflicting row: this document ID may also be used by a different source in the same project.
      // The exact selected bytes get a fresh identity and replace only this reference's link.
      const replacementId = uuid();
      const repaired = {
        ...exact,
        revision: { ...exact.revision, id: replacementId },
        binary: { ...exact.binary, documentId: replacementId },
      };
      await persistImportedPlanContent(repaired, projectId, store, beforeWrite);
      return {
        reference: {
          ...existing,
          revision: checkedExternalRevision(repaired.revision),
          linkedAt: now,
        },
        outcome: "repaired",
      };
    }
  }
  const nextReference: ArchitectExternalReference = {
    ...existing,
    revision: checkedExternalRevision(inspected.revision),
    sizeBytes: inspected.binary.sizeBytes,
    linkedAt: now,
  };
  if (!confirmReload || !(await confirmReload(existing, nextReference.revision)))
    return { reference: existing, outcome: "cancelled" };
  await persistImportedPlanContent(inspected, projectId, store, beforeWrite);
  return {
    reference: nextReference,
    outcome: "reloaded",
  };
}

async function verifyStoredReference(
  projectId: string,
  reference: ArchitectExternalReference,
  store: PlanContentStore,
): Promise<ExternalReferenceStatus> {
  if (!store.getReadOnly) return "unreadable";
  let content;
  try {
    content = await store.getReadOnly(projectId, reference.revision);
  } catch {
    return "unreadable";
  }
  if (!content) return "missing";
  if (
    content.projectId !== projectId ||
    content.documentId !== reference.revision.id ||
    content.name !== reference.revision.name ||
    content.kind !== reference.revision.kind ||
    content.sha256 !== reference.revision.sha256 ||
    content.sizeBytes !== reference.sizeBytes ||
    !(content.bytes instanceof ArrayBuffer) ||
    content.bytes.byteLength !== reference.sizeBytes
  ) return "stale";
  try {
    await validateImportedPlan({
      revision: reference.revision,
      binary: {
        documentId: content.documentId,
        name: content.name,
        kind: content.kind,
        mimeType: content.mimeType,
        sizeBytes: content.sizeBytes,
        sha256: content.sha256,
        bytes: new Uint8Array(content.bytes.slice(0)),
      },
      takeoff: null,
      note: "Verified external source.",
    });
  } catch {
    return "stale";
  }
  return "present";
}

export function createArchitectExternalReferenceVerifier(store: PlanContentStore): ExternalReferenceVerifier {
  return (projectId, reference) => verifyStoredReference(projectId, reference, store);
}

/** Hash-check every linked source from this project's exact IndexedDB namespace without promoting or writing records. */
export async function checkArchitectExternalReferences(
  project: ArchitectProject,
  verify?: ExternalReferenceVerifier,
): Promise<ExternalReferenceReport> {
  const store = verify ? null : createBrowserPlanStore();
  const verifier = verify ?? createArchitectExternalReferenceVerifier(store!);
  const references = project.externalReferences ?? [];
  const entries = await Promise.all(references.map(async (reference) => ({
    id: reference.id,
    name: reference.revision.name,
    documentId: reference.revision.id,
    sha256: reference.revision.sha256!,
    status: await verifier(project.id, reference),
  })));
  const unavailable = entries.filter((entry) => entry.status !== "present");
  const summary = !entries.length
    ? "This design has no linked external source files."
    : unavailable.length
      ? `${unavailable.length} of ${entries.length} linked external source file${entries.length === 1 ? "" : "s"} cannot be verified: ${unavailable.map((entry) => `${entry.name} (${entry.status})`).join("; ")}.`
      : entries.length === 1
        ? "The linked external source is stored in this browser and matches its saved revision."
        : `All ${entries.length} linked external source files are stored in this browser and match their saved revisions.`;
  return { projectId: project.id, entries, unavailable, summary };
}

/** Used by drawing exports and issue creation immediately before a file is produced. */
export async function assertArchitectExternalReferencesReady(
  project: ArchitectProject,
  verify?: ExternalReferenceVerifier,
): Promise<ExternalReferenceReport> {
  const report = await checkArchitectExternalReferences(project, verify);
  if (report.unavailable.length) {
    const details = report.unavailable.map((entry) => `${entry.name} is ${entry.status === "missing" ? "missing" : entry.status === "stale" ? "stale" : "unreadable"}`).join("; ");
    throw new Error(`Cannot export or issue this design until its linked source files are available and current: ${details}. Re-link the exact source or reload the intended revision.`);
  }
  return report;
}
