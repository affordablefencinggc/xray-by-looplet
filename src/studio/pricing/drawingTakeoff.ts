import { sha256Hex } from "../architect/designedScene.ts";
import { getCalibrationForSheet } from "../calibration.ts";
import { calibrationLineageForSheet, sourceDrawingRevisionContext } from "../calibrationRevision.ts";
import type { FencingJob } from "../domain.ts";
import { sourceDrawingRevisionStatus } from "../sourceDrawingRevisionStatus.ts";
import { computeTakeoffTotals, listTakeoffMeasurements, type TakeoffMeasurement } from "../takeoffItems.ts";
import { takeoffOverlapDisposition } from "../takeoffOverlapReview.ts";
import { drawingEvidenceSchema } from "./quoteRecord.ts";
import { formatQuantity, MEASUREMENT_PREFIX, takeoffQuantityOffers, type TakeoffQuantityOffer } from "./takeoffQuantities.ts";

function indexed<T extends { id: string }>(entries: readonly T[]) {
  const result = new Map<string, T | null>();
  for (const entry of entries) result.set(entry.id, result.has(entry.id) ? null : entry);
  return result;
}

// Source geometry stays in the saved project. A price approval stores only hashes and sheet subtotals.
function geometryFor(job: FencingJob) {
  const runs = indexed(job.runs), gates = indexed(job.gates), annotations = indexed(job.annotations ?? []);
  const deductions = new Map<string, string[]>();
  for (const gate of job.gates) if (gate.runId) {
    const group = deductions.get(gate.runId) ?? [];
    group.push(JSON.stringify([gate.id, gate.point.x, gate.point.y, gate.widthM]));
    deductions.set(gate.runId, group);
  }
  return (m: TakeoffMeasurement) => {
    if (m.entityType === "run") {
      const run = runs.get(m.entityId);
      return run && [run.points, deductions.get(run.id)?.sort() ?? []];
    }
    if (m.entityType === "gate") {
      const gate = gates.get(m.entityId);
      return gate && [gate.point, gate.widthM];
    }
    const entry = annotations.get(m.entityId);
    return entry && [entry.points, entry.kind === "area" ? entry.measurement?.holes : null];
  };
}

const sourceProblem = "Check the current drawing, sheet and calibration before using this measured quantity.";

/** Called only after Studio has matched the loaded plan bytes to this project and document.
 * Keep the existing takeoff calculation and its non-enumerable overlap holds intact. */
export function drawingTakeoffOffers(job: FencingJob): TakeoffQuantityOffer[] {
  const measurements = listTakeoffMeasurements(job, { sourceReady: true });
  const totals = computeTakeoffTotals(job, measurements);
  const offers = takeoffQuantityOffers(totals);
  if (!offers.length) return offers;
  const context = sourceDrawingRevisionContext(job);
  const { documentId, sourceSha256, drawingNumber, revisionLabel } = context;
  const doc = job.documents.find(d => d.id === documentId);
  const drawing = job.sourceDrawingRegister?.drawings.find(d => d.currentDocumentId === documentId);
  const registered = context.status === "current";
  if (!doc || !documentId || !sourceSha256 ||
      !(context.status === "unregistered" || (registered && drawing && sourceDrawingRevisionStatus(drawing, documentId) === "current"))) {
    for (const offer of offers) offer.drawingIssue = sourceProblem;
    return offers;
  }

  // A matching drawing number is not evidence that one document supersedes another.
  const versions = registered ? drawing!.revisions : [];
  const priorId = versions.find(r => r.documentId === documentId)?.supersedesDocumentId;
  const prior = priorId && versions.find(r => r.documentId === priorId);
  const previous = prior ? { documentId: prior.documentId, sourceSha256: prior.sourceSha256 } : null;
  const itemTotals = new Map(totals.items.map(t => [t.item.id, t]));
  const groups = new Map<string, TakeoffMeasurement[]>();
  for (const m of measurements) {
    const key = m.itemId && itemTotals.has(m.itemId) ? m.itemId : MEASUREMENT_PREFIX + m.entityType + ":" + m.entityId;
    const rows = groups.get(key) ?? [];
    rows.push(m);
    groups.set(key, rows);
  }
  const geometry = geometryFor(job);
  const scales = new Map<number, string>();
  function scale(sheet: number) {
    if (!scales.has(sheet)) {
      const check = calibrationLineageForSheet(job, sheet);
      const c = getCalibrationForSheet(job.calibrations, sheet);
      if (!c || check.state !== "locked" || check.candidateMatchesActiveSource !== true) return null;
      const selected = c.candidates.find(entry => entry.id === c.selectedCandidateId);
      scales.set(sheet, JSON.stringify([c.selectedCandidateId, c.metresPerUnit, c.axisScales?.x, c.axisScales?.y, selected?.pageRotationDeg]));
    }
    return scales.get(sheet);
  }
  for (const offer of offers) {
    const item = itemTotals.get(offer.itemId);
    const rows = groups.get(offer.itemId) ?? [];
    const hashes: string[] = [];
    let invalid = !rows.length || !!item?.uncounted;
    for (const row of rows) {
      const disposition = takeoffOverlapDisposition(totals, row).status;
      if (disposition === "excluded-duplicate") continue;
      const shape = geometry(row);
      const calibration = row.unit === "ea" ? "count" : scale(row.sheet);
      if (row.quantity === null || !shape || !calibration || row.sheet < 0 ||
          (doc.pageCount !== null && row.sheet >= doc.pageCount) ||
          (disposition !== "clear" && disposition !== "reviewed-included")) {
        invalid = true;
        break;
      }
      hashes.push(sha256Hex(JSON.stringify([row.entityType, row.entityId, row.sheet, row.quantity, row.unit,
        row.quantityOrigin, row.areaBasis, disposition, calibration, shape])));
    }
    if (invalid || hashes.length !== (item?.countedMeasurements ?? 1)) {
      offer.drawingIssue = sourceProblem;
      continue;
    }
    const sheets = item?.bySheet ?? [{ sheet: rows[0].sheet, quantity: rows[0].quantity!, measurements: 1 }];
    const check = drawingEvidenceSchema.safeParse({
      projectId: job.id, itemId: offer.itemId, quantity: offer.quantity, unit: offer.unit,
      documentId, sourceSha256, registered, drawingId: registered ? drawing!.id : null, previous, drawingNumber, revisionLabel,
      measurementSha256: sha256Hex(JSON.stringify(hashes.sort())), sheetCount: sheets.length,
      sheets: sheets.slice(0, 12).map(s => ({ page: s.sheet + 1, measured: formatQuantity(s.quantity, offer.unit), count: s.measurements })),
    });
    if (check.success) offer.drawing = check.data;
    else offer.drawingIssue = sourceProblem;
  }
  return offers;
}
