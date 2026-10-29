import { z } from "zod";
import { getJobBlockers, missingRunSpecificationFields, type FencingJob } from "../domain.ts";
import { readSheetLifecycle, saveSheetLifecycle, sheetArchiveImpact, sheetLifecycleStorageKey, sheetSourceIdentity, type SheetLifecycle, type SheetStorage } from "../sheetLifecycle.ts";
import type { PriceBookLibrary } from "../pricing/priceBooks.ts";
import { listTakeoffMeasurements } from "../takeoffItems.ts";

const id = z.string().min(1).max(100);
export const sheetReadSchema = z.object({ expectedJobId: id }).strict();
export const sheetActionSchema = z.object({
  expectedJobId: id, documentId: id,
  expectedSourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
  expectedSourceImportedAt: z.string().datetime({ offset: true }),
  expectedSourcePageCount: z.number().int().positive().max(10000),
  expectedLifecycleRevision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1),
  action: z.enum(["rename", "archive", "recover"]), pageIndex: z.number().int().nonnegative().max(9999),
  name: z.string().trim().min(1).max(120).optional(), discipline: z.string().trim().min(1).max(80).optional(),
}).strict();
export type SheetActionInput = z.infer<typeof sheetActionSchema>;
export const takeoffReadSchema = z.object({ expectedJobId: id, sheet: z.number().int().nonnegative().max(9999).optional() }).strict();
export const backupSchema = z.object({ expectedJobId: id, expectedRevision: z.number().int().positive(), name: z.string().trim().min(1).max(120) }).strict();

type SheetJob = Parameters<typeof sheetArchiveImpact>[0] & { annotations?: { sheet: number; documentId: string }[] };

function pageSummary(job: SheetJob, lifecycle: SheetLifecycle) {
  return lifecycle.pages.map(page => ({
    pageIndex: page.pageIndex, originalPage: page.pageIndex + 1, name: page.name, discipline: page.discipline ?? null, archived: page.archived,
    savedViews: page.bookmarks?.length ?? 0,
    evidence: (() => { const impact = sheetArchiveImpact(job, lifecycle.identity, page.pageIndex, lifecycle); return { calibrations: impact.calibrations, traces: impact.traces, items: impact.items, annotations: impact.annotations, linkedPhotos: impact.linkedPhotos }; })(),
  }));
}

/** Sheet register of the active source drawing, read from the same saved sidecar the Sheets pane uses. */
export function describeSourceSheets(job: SheetJob, storage: Pick<Storage, "getItem">) {
  const document = job.documents.find(doc => doc.id === job.activeDocumentId);
  if (!document) return { available: false as const, reason: "No source drawing is open." };
  const identity = sheetSourceIdentity(job.id, document);
  if (!identity) return { available: false as const, reason: document.source === "sample" ? "The active source is the bundled sample; sample sheets are not organised or renamed." : "The active source has no verified identity yet." };
  const lifecycle = readSheetLifecycle(identity, storage);
  return { available: true as const, documentId: document.id, sourceName: document.name, sourceSha256: identity.sha256, sourceImportedAt: identity.importedAt, pageCount: identity.pageCount, lifecycleRevision: lifecycle.revision,
    pages: pageSummary(job, lifecycle), scope: "Names, disciplines and archive state only; original page numbers, drawing bytes, calibrations, traces and annotations are never changed by sheet organisation." };
}

/** Rename, archive or recover one sheet through the same saved sidecar as the Sheets pane; the whole change validates before it is written. */
export function applySheetAction(job: SheetJob, input: SheetActionInput, storage: SheetStorage) {
  const document = job.documents.find(doc => doc.id === job.activeDocumentId);
  if (!document || document.id !== input.documentId) throw Error("The active source drawing changed. Read the sheets again before editing.");
  const identity = sheetSourceIdentity(job.id, document);
  if (!identity) throw Error("Sample or unverified sources cannot be organised.");
  if (identity.sha256 !== input.expectedSourceSha256 || identity.importedAt !== input.expectedSourceImportedAt || identity.pageCount !== input.expectedSourcePageCount) {
    throw Error("The source drawing revision changed. Read the sheets again before editing.");
  }
  if (input.pageIndex >= identity.pageCount) throw Error("That page is not part of this source.");
  const current = readSheetLifecycle(identity, storage);
  if (current.revision !== input.expectedLifecycleRevision) throw Error("Sheet organisation changed since it was read. Read the sheets again before editing.");
  const page = current.pages.find(item => item.pageIndex === input.pageIndex)!;
  const impact = sheetArchiveImpact(job, identity, input.pageIndex, current);
  let next: SheetLifecycle;
  if (input.action === "rename") {
    if (!input.name) throw Error("Give the sheet a name.");
    next = saveSheetLifecycle(current, { type: "rename", pageIndex: input.pageIndex, name: input.name, ...(input.discipline ? { discipline: input.discipline } : {}) }, storage);
  } else {
    if (input.action === "archive" && page.archived) throw Error("That sheet is already archived.");
    if (input.action === "recover" && !page.archived) throw Error("That sheet is not archived.");
    next = saveSheetLifecycle(current, { type: input.action, pageIndex: input.pageIndex }, storage);
  }
  const after = next.pages.find(item => item.pageIndex === input.pageIndex)!;
  return { documentId: document.id, storageKey: sheetLifecycleStorageKey(identity), action: input.action, pageIndex: input.pageIndex, originalPage: input.pageIndex + 1,
    before: { name: page.name, discipline: page.discipline ?? null, archived: page.archived }, after: { name: after.name, discipline: after.discipline ?? null, archived: after.archived },
    retained: impact, lifecycleRevision: next.revision, saved: true, readbackVerified: true };
}

/** Calibration, traces, located items and readiness blockers per sheet, read from the live project record. */
export function describeTakeoffEvidence(job: FencingJob, sheet?: number, sourceReady = false) {
  const document = job.documents.find(doc => doc.id === job.activeDocumentId);
  const illustrativeSample = document?.source === "sample";
  const sheets = sheet === undefined ? [...new Set([...job.calibrations.map(c => c.sheet), ...job.runs.map(r => r.sheet), ...job.gates.map(g => g.sheet)])].sort((a, b) => a - b) : [sheet];
  const measurements = listTakeoffMeasurements(job, { sourceReady });
  const measuredQuantity = (measurement: (typeof measurements)[number] | undefined) => illustrativeSample ? null : measurement?.quantity ?? null;
  const quantityReason = (measurement: (typeof measurements)[number] | undefined, fallback: string) => illustrativeSample
    ? "Bundled sample geometry is illustrative only; it is not a verified source takeoff."
    : measurement?.reason ?? fallback;
  return {
    projectId: job.id, projectRevision: job.revision, activeDocument: document ? { id: document.id, name: document.name, source: document.source, sha256: document.sha256 ?? null, pageCount: document.pageCount ?? null } : null,
    sheets: sheets.map(index => {
      const calibration = job.calibrations.find(c => c.sheet === index);
      return {
        sheet: index, originalPage: index + 1,
        calibration: calibration ? { locked: calibration.locked, source: calibration.source, confidence: calibration.confidence, coordinateSpace: calibration.coordinateSpace ?? "legacy-procedural-v0", metresPerUnit: calibration.metresPerUnit, ...(calibration.axisScales ? { axisScales: { acrossMetresPerUnit: calibration.axisScales.x, downMetresPerUnit: calibration.axisScales.y } } : {}), knownDistanceM: calibration.knownDistanceM, candidates: calibration.candidates.length, conflict: calibration.conflict !== null } : null,
        traces: job.runs.filter(r => r.sheet === index).map(run => {
          const measured = measurements.find(item => item.entityType === "run" && item.entityId === run.id);
          const verified = measuredQuantity(measured);
          return { id: run.id, revision: run.revision, label: run.label, vertices: run.points.length, lengthM: verified, grossLengthM: verified === null ? null : run.grossLengthM ?? run.lengthM, netLengthM: verified, quantityReason: quantityReason(measured, "This run is not available as a verified quantity."), review: run.review.status, missingSpecification: missingRunSpecificationFields(run.specification), photos: run.photoIds.length };
        }),
        items: job.gates.filter(g => g.sheet === index).map(gate => {
          const measured = measurements.find(item => item.entityType === "gate" && item.entityId === gate.id);
          return { id: gate.id, revision: gate.revision, label: gate.label, onTraceId: gate.runId, quantity: measuredQuantity(measured), quantityReason: quantityReason(measured, "This item is not available as a verified quantity."), review: gate.review.status, photos: gate.photoIds.length };
        }),
      };
    }),
    blockers: getJobBlockers(job),
    scope: illustrativeSample
      ? "This bundled sample is illustrative, not a verified source takeoff; quantities are withheld. Imported-drawing quantities are exposed only when their source revision, loaded bytes and calibration match. Nothing here is a quote."
      : "Stored lengths and counts are exposed only when their source revision, loaded bytes and calibration match the active drawing; otherwise quantities are withheld with a reason. Nothing here is a quote.",
  };
}

/** Price-book library summary: books, revisions and worksheet lines, without every rate row. */
export function describePriceBooks(library: PriceBookLibrary, blocked: boolean, error: string | null) {
  return {
    jobId: library.jobId, libraryRevision: library.revision, blocked, error,
    books: library.books.map(book => ({ id: book.id, name: book.name, archived: book.archived, revisions: book.revisions.map(revision => ({ revision: revision.revision, importedAt: revision.importedAt, rows: revision.rows.length, metadata: revision.metadata })) })),
    worksheetLines: library.worksheet.length,
    scope: "Imported supplier rates and their revisions; quantities are entered by the user and quotes need separate approval. Rate rows are not listed here.",
  };
}
