import { sourceAnnotationSchema, sourceAreaMeasurementSchema, type FencingJob, type SourceAreaMeasurement } from "./domain.ts";
import { appendJobRevision } from "./evidenceCommands.ts";
import { measureSourceArea } from "./sourceAreaMeasurement.ts";
import { calibratedZoneForEntity, zoneBoundCalibrationIssue } from "./tracing.ts";

export type SourceAreaChange =
  | { kind: "basis"; label: string; measurement: SourceAreaMeasurement }
  | { kind: "vertex"; ringIndex: number; vertexIndex: number; point: { x: number; y: number } }
  /** A user-drawn opening: a ring wholly inside the outline that is subtracted once. Refused, not retained, when it is not valid. */
  | { kind: "hole"; points: { x: number; y: number }[] }
  | { kind: "remove-hole"; holeIndex: number };

/** One revision-safe mutation path for source areas. A changed polygon can be
 * invalid: retain it visibly, but measurement then fails closed. Never rebind QS. */
export function changeSourceArea(job: FencingJob, id: string, expectedRevision: number, change: SourceAreaChange): FencingJob {
  const annotation = job.annotations?.find(item => item.id === id);
  const document = job.documents.find(item => item.id === job.activeDocumentId);
  if (!annotation || annotation.kind !== "area") throw Error("The source area no longer exists.");
  if (job.annotations!.filter(item => item.id === id).length !== 1 || job.runs.some(run => run.id === id))
    throw Error("The source area identity is ambiguous; preserve it for review before editing.");
  if ((annotation.measurement?.revision ?? 0) !== expectedRevision) throw Error("This source area changed. Reopen it before editing.");
  if (!document?.sha256 || document.source === "sample" || annotation.documentId !== document.id ||
    annotation.sourceSha256 !== document.sha256 || annotation.coordinateSpace !== "source-page-v1")
    throw Error("The area must match the original source drawing and its revision before editing.");
  const sheetCalibration = job.calibrations.find(item => item.sheet === annotation.sheet);
  const zone = sheetCalibration
    ? (calibratedZoneForEntity(sheetCalibration, "area", id) ?? calibratedZoneForEntity(sheetCalibration, "perimeter", id))
    : null;
  if (sheetCalibration && zone) {
    if (sheetCalibration.coordinateSpace !== "source-page-v1") {
      throw Error("Lock the source-page calibration before editing this area.");
    }
    const zoneIssue = zoneBoundCalibrationIssue(sheetCalibration, zone, {
      sheet: annotation.sheet,
      documentId: document.id,
      sourceSha256: document.sha256,
    });
    if (zoneIssue) throw Error(zoneIssue);
  } else if (!sheetCalibration?.locked || sheetCalibration.coordinateSpace !== "source-page-v1") {
    throw Error("Lock the source-page calibration before editing this area.");
  }
  let next = structuredClone(annotation);
  if (change.kind === "basis") {
    next.label = change.label.trim();
    if (!next.label) throw Error("Name the source area before applying its measurement basis.");
    next.measurement = sourceAreaMeasurementSchema.parse({ ...change.measurement, revision: expectedRevision + 1 });
  } else if (change.kind === "hole") {
    if (!next.measurement) throw Error("Classify the source area before adding a deduction.");
    if (!Array.isArray(change.points) || change.points.length < 3 || change.points.some(point => !Number.isFinite(point.x) || !Number.isFinite(point.y)))
      throw Error("A deduction needs at least three valid corners.");
    next.measurement.holes.push(change.points.map(point => ({ x: point.x, y: point.y })));
    next.measurement.revision = expectedRevision + 1;
  } else if (change.kind === "remove-hole") {
    if (!next.measurement?.holes[change.holeIndex]) throw Error("That deduction no longer exists.");
    next.measurement.holes.splice(change.holeIndex, 1);
    next.measurement.revision = expectedRevision + 1;
  } else {
    if (!next.measurement) throw Error("Classify the source area before editing its vertices.");
    if (!Number.isInteger(change.ringIndex) || !Number.isInteger(change.vertexIndex) || change.ringIndex < 0 || change.vertexIndex < 0 ||
      !Number.isFinite(change.point.x) || !Number.isFinite(change.point.y)) throw Error("Choose a valid source-area vertex.");
    const ring = change.ringIndex === 0 ? next.points : next.measurement.holes[change.ringIndex - 1];
    if (!ring?.[change.vertexIndex]) throw Error("That source-area vertex no longer exists.");
    ring[change.vertexIndex] = { ...change.point };
    next.measurement.revision = expectedRevision + 1;
  }
  next = sourceAnnotationSchema.parse(next);
  const measured = measureSourceArea(job, next, true);
  // A drawn deduction that is not strictly inside the outline, or that overlaps another, is refused here rather than kept as an unverified area.
  if (change.kind === "hole" && measured.value === null) throw Error(measured.reason ?? "The deduction could not be measured.");
  // This cache is only a legacy display value. All QS quantities use live geometry.
  next.value = measured.value ?? measured.projectedAreaM2 ?? 0;
  return appendJobRevision({ ...job, annotations: job.annotations!.map(item => item.id === id ? next : item) }, {
    entityType: "job", entityId: job.id, action: "update",
    summary: `${change.kind === "basis" ? "Updated measurement basis for" : change.kind === "hole" ? "Added a deduction to" : change.kind === "remove-hole" ? "Removed a deduction from" : "Moved source vertex of"} ${next.label}; quantity bindings require explicit review.`,
  });
}
