import { sha256 } from "@noble/hashes/sha2.js";
import { getCalibrationForSheet, sourceBoundCalibrationIssue } from "./calibration.ts";
import { sourceDrawingRevisionContext } from "./calibrationRevision.ts";
import type { CalibratedScaleZone, MeasurementZoneBinding } from "./scaleZones.ts";
import { sourceDrawingRevisionStatus } from "./sourceDrawingRevisionStatus.ts";
import { AREA_DUPLICATE_SHARE, MARKER_DUPLICATE_DISTANCE, takeoffOverlapDisposition } from "./takeoffOverlapReview.ts";
import { coverShare, needsClip, prepareArea, type PreparedArea } from "./takeoffAreaOverlap.ts";

export { MARKER_DUPLICATE_DISTANCE };
import {
  createId,
  type FenceRun,
  type FencingJob,
  type TakeoffAssignment,
  type TakeoffItem,
  type TakeoffOverlapDecision,
  type TakeoffOverlapReview,
  type QuantityOrigin,
} from "./domain.ts";
import { measureSourceArea, measureSourcePerimeter, type SourceAreaBasis } from "./sourceAreaMeasurement.ts";
import { tableCsv, type Table } from "./tabular.ts";
import { calculatePolylineDistanceM, calculateRunLengths, calibratedZoneForEntity, zoneBoundCalibrationIssue, zoneEffectiveCalibration, type RunLengthSummary } from "./tracing.ts";

/**
 * Named takeoff items and the totals they give.
 *
 * The rules here are the studio's own: a quantity is counted only from the same
 * authority the rest of the app uses (a run's recomputed net length, a sketch
 * trace measured on a locked calibration, an area the source-area measurement
 * verifies, one per gate). Anything that cannot be counted yet is listed with
 * its reason and never contributes to a total, so a total is never a guess.
 */

type SourceAnnotationRecord = NonNullable<FencingJob["annotations"]>[number];

export type MeasurementKind = TakeoffItem["kind"];
export type MeasurementEntityType = TakeoffAssignment["entityType"];
export type MeasurementUnit = "m" | "m²" | "ea";

/** What an area measurement's quantity is, copied from the source area so that an export can say it (T-05). */
export type TakeoffAreaBasis = {
  basis: SourceAreaBasis;
  /** The net plan (projected) area in m2 at full precision; null when the outline could not be measured. */
  projectedAreaM2: number | null;
  /** The roof pitch a sloped surface rests on; null for a plan area and when none is established. */
  pitchDegrees: number | null;
  formula: string;
};

/** The words an export gives for an area's basis. */
export function areaBasisLabel(areaBasis: TakeoffAreaBasis): string {
  if (areaBasis.basis === "plan") return "plan area (this is the quantity)";
  if (areaBasis.basis === "sloped-surface") return "sloped roof surface (this is the quantity)";
  return areaBasis.projectedAreaM2 === null ? "not established" : "roof surface not established (the plan area is not the quantity)";
}

export type TakeoffMeasurement = {
  entityType: MeasurementEntityType;
  entityId: string;
  label: string;
  sheet: number;
  kind: MeasurementKind;
  unit: MeasurementUnit;
  /** Creation origin; older saved entities with no tag remain explicitly unrecorded. */
  quantityOrigin?: QuantityOrigin;
  /** Null when this measurement cannot be counted yet; `reason` says why. */
  quantity: number | null;
  /** Display only. A verified predecessor never supplies a live quantity. */
  historicalRun?: RunLengthSummary;
  reason: string | null;
  itemId: string | null;
  /** Set on an area: what its quantity is (plan area, sloped roof surface, or not established). */
  areaBasis?: TakeoffAreaBasis;
  /** Set when this measurement was calibrated inside a per-view ScaleZone (#249). */
  zoneId?: string;
  zoneLabel?: string;
  calibrationRevision?: number;
};

export type TakeoffOverlapEntityType = "run" | "sketch" | "marker" | "area";

export type TakeoffOverlapEntity = {
  entityType: TakeoffOverlapEntityType;
  entityId: string;
  label: string;
  quantity: number;
  geometryFingerprint: string;
};

export type TakeoffOverlapPair = {
  id: string;
  projectId: string;
  documentId: string;
  sourceSha256: string;
  sheet: number;
  itemId: string;
  left: TakeoffOverlapEntity;
  right: TakeoffOverlapEntity;
  decision: TakeoffOverlapDecision | null;
  /** Set only on a pair of areas that is listed because an earlier decision still applies although the exact measure no longer holds them: the share of the smaller area that the other covers now, under one half. */
  share?: number;
};

export type TakeoffOverlapAnalysisIssue = {
  /** Whether the held set is measured lines or count markers; absent means lines. */
  entityKind?: "line" | "marker" | "area";
  itemId: string;
  sheet: number;
  measurementCount: number;
  reason: string;
  entityKeys: readonly string[];
};

const MAX_OVERLAP_ENTITIES_PER_GROUP = 300;
const MAX_OVERLAP_SEGMENTS_PER_ENTITY = 2_000;
const MAX_OVERLAP_SEGMENT_PAIR_VISITS_PER_GROUP = 1_000_000;

const SAMPLE_QUANTITY_UNAVAILABLE = "This source is marked as a sample. Its illustrative measurements are not counted in this takeoff.";

export class TakeoffItemError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TakeoffItemError";
  }
}

const KIND_OF: Record<MeasurementEntityType, MeasurementKind> = {
  run: "length",
  sketch: "length",
  area: "area",
  gate: "count",
  marker: "count",
  perimeter: "length",
};
const UNIT_OF: Record<MeasurementKind, MeasurementUnit> = { length: "m", area: "m²", count: "ea" };

export function entityKind(entityType: MeasurementEntityType): MeasurementKind {
  return KIND_OF[entityType];
}

export function unitOf(kind: MeasurementKind): MeasurementUnit {
  return UNIT_OF[kind];
}

const recordedOrigin = (entity: { quantityOrigin?: QuantityOrigin }): QuantityOrigin => entity.quantityOrigin ?? "unrecorded";

export function assignmentKey(entityType: MeasurementEntityType, entityId: string): string {
  return `${entityType}:${entityId}`;
}

function reasonFrom(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function zoneFieldsFor(zone: CalibratedScaleZone | null): Pick<TakeoffMeasurement, "zoneId" | "zoneLabel" | "calibrationRevision"> {
  return zone
    ? { zoneId: zone.id, zoneLabel: zone.label, calibrationRevision: zone.calibrationRevision }
    : {};
}

/** Source and scale evidence, independent of whether this issue is current. */
function sourceEvidenceIssue(
  job: FencingJob,
  sheet: number,
  sourceRef?: { documentId: string; sourceSha256: string } | null,
  sourceReady = false,
  zoneEntity?: { entityType: MeasurementZoneBinding["entityType"]; entityId: string },
): string | null {
  const document = job.documents.find((entry) => entry.id === job.activeDocumentId);
  if (!document) return "Select an active source drawing before using this measurement.";
  if (document.source === "sample") return null;
  if (!document.sha256 || !/^[a-f0-9]{64}$/.test(document.sha256)) {
    return "The active source drawing has no verified file identity.";
  }
  if (!sourceReady) return "Open and verify the matching original source drawing before using this measurement.";
  if (sourceRef && (sourceRef.documentId !== document.id || sourceRef.sourceSha256 !== document.sha256)) {
    return "This run is not bound to the active source drawing revision.";
  }
  if (sourceRef === null) return "This run is not bound to the active source drawing revision.";
  if (document.pageCount !== null && sheet >= document.pageCount) {
    return "This measurement is on a page outside the active source drawing.";
  }
  const calibration = getCalibrationForSheet(job.calibrations, sheet);
  if (zoneEntity && calibration) {
    const zone = calibratedZoneForEntity(calibration, zoneEntity.entityType, zoneEntity.entityId);
    if (zone) {
      return zoneBoundCalibrationIssue(calibration, zone, { sheet, documentId: document.id, sourceSha256: document.sha256 });
    }
  }
  return sourceBoundCalibrationIssue(calibration, { sheet, documentId: document.id, sourceSha256: document.sha256 });
}

function annotationSourceIssue(job: FencingJob, annotation: SourceAnnotationRecord, sourceReady: boolean): string | null {
  const document = job.documents.find((entry) => entry.id === job.activeDocumentId);
  if (!document) return "Select an active source drawing before using this measurement.";
  if (document.source === "sample") return null;
  if (!sourceReady) return "Open and verify the matching original source drawing before using this measurement.";
  if (annotation.coordinateSpace !== "source-page-v1" && annotation.kind === "marker") {
    return "This marker was placed before its drawing's coordinates were verified.";
  }
  if (
    annotation.coordinateSpace !== "source-page-v1" ||
    annotation.documentId !== document.id ||
    !document.sha256 ||
    annotation.sourceSha256 !== document.sha256
  ) {
    return "This measurement is not bound to the active source drawing revision.";
  }
  if (document.pageCount !== null && annotation.sheet >= document.pageCount) {
    return "This measurement is on a page outside the active source drawing.";
  }
  const entityType: MeasurementZoneBinding["entityType"] =
    annotation.kind === "area" ? "area" : annotation.kind === "marker" ? "marker" : "sketch";
  return sourceDrawingRevisionContext(job).issue ??
    sourceEvidenceIssue(job, annotation.sheet, undefined, sourceReady, { entityType, entityId: annotation.id });
}

/** A non-current source may also be unlinked or under review. Only show history for
 * an explicit predecessor whose register still matches the project documents. */
function isVerifiedPredecessor(job: FencingJob, documentId: string): boolean {
  const drawing = job.sourceDrawingRegister?.drawings.find(d => d.revisions.some(r => r.documentId === documentId));
  if (!drawing || sourceDrawingRevisionStatus(drawing, documentId) !== "superseded") return false;
  const documents = new Map(job.documents.map(d => [d.id, d]));
  if (documents.size !== job.documents.length ||
      new Set(drawing.revisions.map(r => r.documentId)).size !== drawing.revisions.length) return false;
  return drawing.revisions.every(r => {
    const source = documents.get(r.documentId);
    return source && source.source !== "sample" && source.sha256 === r.sourceSha256;
  });
}

function linkedGateIssue(job: FencingJob, run: FenceRun): string | null {
  for (const gate of job.gates) {
    if (gate.runId !== run.id) continue;
    if (gate.sheet !== run.sheet) return "A linked gate is on a different source sheet than its run.";
    if (
      gate.sourceRef?.documentId !== run.sourceRef?.documentId ||
      gate.sourceRef?.sourceSha256 !== run.sourceRef?.sourceSha256
    ) {
      return "A linked gate is not tied to the same drawing revision as its run.";
    }
  }
  return null;
}

/** Everything on the active drawing that can be assigned, with what it is worth today. */
export function listTakeoffMeasurements(job: FencingJob, options: { sourceReady: boolean }): TakeoffMeasurement[] {
  const assigned = new Map<string, string>();
  for (const assignment of job.takeoffAssignments ?? []) {
    assigned.set(assignmentKey(assignment.entityType, assignment.entityId), assignment.itemId);
  }
  const itemFor = (type: MeasurementEntityType, id: string) => assigned.get(assignmentKey(type, id)) ?? null;
  const out: TakeoffMeasurement[] = [];

  // Central fail-closed boundary: sample runs, gates, and annotations may carry
  // illustrative stored values. Do not surface them as takeoff measurements.
  const activeDocuments = job.documents.filter((entry) => entry.id === job.activeDocumentId);
  if (activeDocuments.length !== 1 || activeDocuments[0].source === "sample") {
    const reason = activeDocuments.length === 1
      ? SAMPLE_QUANTITY_UNAVAILABLE
      : "Select one unambiguous active source drawing before using these measurements.";
    const unavailable = (
      entityType: MeasurementEntityType,
      entityId: string,
      label: string,
      sheet: number,
    ): TakeoffMeasurement => ({
      entityType,
      entityId,
      label,
      sheet,
      kind: KIND_OF[entityType],
      unit: UNIT_OF[KIND_OF[entityType]],
      quantityOrigin: originForEntity(job, entityType, entityId),
      quantity: null,
      reason,
      itemId: itemFor(entityType, entityId),
      // An area on a sample drawing, or with no single drawing active, is not measured either: it says so, like an area that could not be measured on an imported drawing, so its CSV row does not
      // read like a run's with four blank basis cells.
      ...(entityType === "area" ? { areaBasis: { basis: "not-established" as const, projectedAreaM2: null, pitchDegrees: null, formula: "" } } : {}),
    });
    for (const run of job.runs) out.push(unavailable("run", run.id, run.label, run.sheet));
    for (const gate of job.gates) out.push(unavailable("gate", gate.id, gate.label, gate.sheet));
    for (const annotation of job.annotations ?? []) {
      if (annotation.kind === "angle") continue;
      if (annotation.kind === "area") {
        const label = annotation.label || "Area";
        out.push(unavailable("area", annotation.id, label, annotation.sheet));
        out.push(unavailable("perimeter", annotation.id, `${label} perimeter`, annotation.sheet));
      } else {
        out.push(unavailable(
          annotation.kind === "marker" ? "marker" : "sketch",
          annotation.id,
          annotation.label || (annotation.kind === "marker" ? "Marker" : "Manual trace"),
          annotation.sheet,
        ));
      }
    }
    return out;
  }

  const revision = sourceDrawingRevisionContext(job);
  const showHistory = options.sourceReady && revision.status === "not-current" &&
    isVerifiedPredecessor(job, activeDocuments[0].id);
  for (const run of job.runs) {
    const sheetCalibration = getCalibrationForSheet(job.calibrations, run.sheet);
    const zone = sheetCalibration ? calibratedZoneForEntity(sheetCalibration, "run", run.id) : null;
    const evidenceIssue =
      sourceEvidenceIssue(job, run.sheet, run.sourceRef ?? null, options.sourceReady, { entityType: "run", entityId: run.id }) ??
      linkedGateIssue(job, run);
    let quantity: number | null = null;
    let historicalRun: RunLengthSummary | undefined;
    let reason = evidenceIssue ?? revision.issue;
    if (!evidenceIssue && (!revision.issue || showHistory)) {
      const calibration = sheetCalibration ? (zone ? zoneEffectiveCalibration(sheetCalibration, zone) : sheetCalibration) : null;
      if (!calibration) {
        reason = "Lock a calibration for this sheet to measure the run.";
      } else {
        try {
          const measured = calculateRunLengths(
            run,
            job.gates.filter((gate) => gate.runId === run.id),
            calibration,
          );
          const persisted = [
            { value: run.lengthM, expected: measured.netLengthM },
            { value: run.grossLengthM, expected: measured.grossLengthM },
            { value: run.gateDeductionM, expected: measured.gateDeductionM },
            { value: run.netLengthM, expected: measured.netLengthM },
          ];
          const storedLengthsMatchGeometry = persisted.every(({ value, expected }) =>
            value === undefined || (Number.isFinite(value) && Math.abs(value - expected) <= 1e-6));
          if (!storedLengthsMatchGeometry) {
            reason = "The stored run lengths do not match its current drawing geometry and linked gates. Recalculate the run before using this measurement.";
          } else if (showHistory) {
            historicalRun = measured;
          } else {
            quantity = measured.netLengthM;
            reason = null;
          }
        } catch (error) {
          reason = reasonFrom(error, "This run cannot be measured from its current geometry.");
        }
      }
    }
    out.push({
      entityType: "run", entityId: run.id, label: run.label, sheet: run.sheet, kind: "length", unit: "m",
      quantityOrigin: recordedOrigin(run),
      ...(historicalRun && { historicalRun }),
      quantity: quantity !== null && Number.isFinite(quantity) ? quantity : null,
      reason: reason ?? (quantity !== null && Number.isFinite(quantity) ? null : "This run has no measured length."),
      itemId: itemFor("run", run.id),
      ...zoneFieldsFor(zone),
    });
  }

  for (const gate of job.gates) {
    const document = job.documents.find((entry) => entry.id === job.activeDocumentId);
    const linkedRun = gate.runId ? job.runs.find((run) => run.id === gate.runId) : null;
    const pairIssue = gate.runId && !linkedRun
      ? "This gate is linked to a run that is no longer available."
      : linkedRun && gate.sheet !== linkedRun.sheet
        ? "This gate and its run are on different source sheets."
        : linkedRun && (
          gate.sourceRef?.documentId !== linkedRun.sourceRef?.documentId ||
          gate.sourceRef?.sourceSha256 !== linkedRun.sourceRef?.sourceSha256
        )
          ? "This gate is not tied to the same drawing revision as its run."
          : null;
    const issue = pairIssue ?? (!document
      ? "Select an active source drawing before using this measurement."
      : document.source === "sample"
        ? null
        : !options.sourceReady
          ? "Open and verify the matching original source drawing before using this measurement."
          : !document.sha256 || gate.sourceRef?.documentId !== document.id || gate.sourceRef.sourceSha256 !== document.sha256
          ? "This gate is not bound to the active source drawing revision."
          : document.pageCount !== null && gate.sheet >= document.pageCount
            ? "This measurement is on a page outside the active source drawing."
            : sourceDrawingRevisionContext(job).issue);
    out.push({
      entityType: "gate", entityId: gate.id, label: gate.label, sheet: gate.sheet, kind: "count", unit: "ea",
      quantityOrigin: recordedOrigin(gate),
      quantity: issue ? null : 1, reason: issue, itemId: itemFor("gate", gate.id),
    });
  }

  for (const annotation of job.annotations ?? []) {
    out.push(...measureAnnotation(job, annotation, options.sourceReady, itemFor));
  }
  return out;
}

function originForEntity(job: FencingJob, entityType: MeasurementEntityType, entityId: string): QuantityOrigin {
  if (entityType === "run") return recordedOrigin(job.runs.find((entry) => entry.id === entityId) ?? {});
  if (entityType === "gate") return recordedOrigin(job.gates.find((entry) => entry.id === entityId) ?? {});
  return recordedOrigin((job.annotations ?? []).find((entry) => entry.id === entityId) ?? {});
}

function measureAnnotation(
  job: FencingJob,
  annotation: SourceAnnotationRecord,
  sourceReady: boolean,
  itemFor: (type: MeasurementEntityType, id: string) => string | null,
): TakeoffMeasurement[] {
  // An angle is a reading, not a quantity: nothing is taken off from it.
  if (annotation.kind === "angle") return [];
  const sheetCalibration = getCalibrationForSheet(job.calibrations, annotation.sheet);
  if (annotation.kind === "marker") {
    // A marker is one placed point. It counts only when placed on verified source coordinates.
    const zone = sheetCalibration ? calibratedZoneForEntity(sheetCalibration, "marker", annotation.id) : null;
    const issue = annotationSourceIssue(job, annotation, sourceReady);
    const verified = !issue && annotation.coordinateSpace === "source-page-v1" && annotation.sourceSha256 !== null;
    return [{
      entityType: "marker", entityId: annotation.id, label: annotation.label || "Marker", sheet: annotation.sheet,
      kind: "count", unit: "ea", quantityOrigin: recordedOrigin(annotation),
      quantity: verified ? 1 : null,
      reason: verified ? null : issue ?? "This marker was placed before its drawing's coordinates were verified.",
      itemId: itemFor("marker", annotation.id),
      ...zoneFieldsFor(zone),
    }];
  }
  if (annotation.kind === "area") {
    const areaZone = sheetCalibration
      ? (calibratedZoneForEntity(sheetCalibration, "area", annotation.id)
          ?? calibratedZoneForEntity(sheetCalibration, "perimeter", annotation.id))
      : null;
    const perimeterZone = sheetCalibration
      ? (calibratedZoneForEntity(sheetCalibration, "perimeter", annotation.id)
          ?? calibratedZoneForEntity(sheetCalibration, "area", annotation.id))
      : null;
    const result = measureSourceArea(job, annotation, sourceReady);
    const edge = measureSourcePerimeter(job, annotation, sourceReady);
    const name = annotation.label || "Area";
    return [
      {
        entityType: "area", entityId: annotation.id, label: name, sheet: annotation.sheet,
        kind: "area", unit: "m²", quantityOrigin: recordedOrigin(annotation),
        quantity: result.value, reason: result.value === null ? result.reason : null,
        areaBasis: { basis: result.basis, projectedAreaM2: result.projectedAreaM2, pitchDegrees: result.pitchDegrees, formula: result.formula },
        itemId: itemFor("area", annotation.id),
        ...zoneFieldsFor(areaZone),
      },
      {
        entityType: "perimeter", entityId: annotation.id, label: `${name} perimeter`, sheet: annotation.sheet,
        kind: "length", unit: "m", quantityOrigin: recordedOrigin(annotation),
        quantity: edge.value, reason: edge.value === null ? edge.reason : null,
        itemId: itemFor("perimeter", annotation.id),
        ...zoneFieldsFor(perimeterZone),
      },
    ];
  }
  // A sketch trace: recompute from its points on the sheet's or bound zone's locked calibration.
  const zone = sheetCalibration ? calibratedZoneForEntity(sheetCalibration, "sketch", annotation.id) : null;
  const base = {
    entityType: "sketch" as const, entityId: annotation.id, label: annotation.label || "Manual trace",
    sheet: annotation.sheet, kind: "length" as const, unit: "m" as const, itemId: itemFor("sketch", annotation.id),
    quantityOrigin: recordedOrigin(annotation),
    ...zoneFieldsFor(zone),
  };
  const authorityIssue = annotationSourceIssue(job, annotation, sourceReady);
  if (authorityIssue) return [{ ...base, quantity: null, reason: authorityIssue }];
  const calibration = sheetCalibration ? (zone ? zoneEffectiveCalibration(sheetCalibration, zone) : sheetCalibration) : null;
  if (!calibration) return [{ ...base, quantity: null, reason: "Lock a calibration for this sheet to measure the trace." }];
  try {
    return [{ ...base, quantity: calculatePolylineDistanceM(annotation.points, calibration), reason: null }];
  } catch (error) {
    return [{ ...base, quantity: null, reason: reasonFrom(error, "This trace cannot be measured yet.") }];
  }
}

type OverlapCandidate = {
  measurement: TakeoffMeasurement;
  points: { x: number; y: number }[];
  geometryFingerprint: string | null;
  bounds: { minX: number; minY: number; maxX: number; maxY: number } | null;
};

function sha256Hex(value: unknown): string {
  const bytes = sha256(new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function overlapEntityKey(entityType: TakeoffOverlapEntityType, entityId: string): string {
  return `${entityType}:${entityId}`;
}

function polylineBounds(points: readonly { x: number; y: number }[]): OverlapCandidate["bounds"] {
  if (points.length < 2 || points.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.y))) return null;
  return {
    minX: Math.min(...points.map((point) => point.x)),
    minY: Math.min(...points.map((point) => point.y)),
    maxX: Math.max(...points.map((point) => point.x)),
    maxY: Math.max(...points.map((point) => point.y)),
  };
}

function candidatePoints(
  job: FencingJob,
  measurement: TakeoffMeasurement,
  documentId: string,
  sourceSha256: string,
): { x: number; y: number }[] | null {
  if (measurement.entityType === "run") {
    const run = job.runs.find((entry) => entry.id === measurement.entityId);
    if (
      !run || run.sheet !== measurement.sheet ||
      run.sourceRef?.documentId !== documentId || run.sourceRef.sourceSha256 !== sourceSha256
    ) return null;
    return run.points;
  }
  if (measurement.entityType === "sketch") {
    const annotation = (job.annotations ?? []).find((entry) => entry.id === measurement.entityId && entry.kind === "sketch");
    if (
      !annotation || annotation.sheet !== measurement.sheet || annotation.coordinateSpace !== "source-page-v1" ||
      annotation.documentId !== documentId || annotation.sourceSha256 !== sourceSha256
    ) return null;
    return annotation.points;
  }
  return null;
}

function segmentBoundsOverlap(
  a: { x: number; y: number }, b: { x: number; y: number },
  c: { x: number; y: number }, d: { x: number; y: number },
): boolean {
  return Math.max(Math.min(a.x, b.x), Math.min(c.x, d.x)) <= Math.min(Math.max(a.x, b.x), Math.max(c.x, d.x)) + 1e-7 &&
    Math.max(Math.min(a.y, b.y), Math.min(c.y, d.y)) <= Math.min(Math.max(a.y, b.y), Math.max(c.y, d.y)) + 1e-7;
}

function segmentsSharePositiveCollinearLength(
  a: { x: number; y: number }, b: { x: number; y: number },
  c: { x: number; y: number }, d: { x: number; y: number },
): boolean {
  const ux = b.x - a.x, uy = b.y - a.y;
  const vx = d.x - c.x, vy = d.y - c.y;
  const lengthU = Math.hypot(ux, uy), lengthV = Math.hypot(vx, vy);
  if (lengthU <= 1e-9 || lengthV <= 1e-9) return false;
  const parallel = ux * vy - uy * vx;
  if (Math.abs(parallel) > 1e-8 * lengthU * lengthV) return false;

  const offsetC = (c.x - a.x) * uy - (c.y - a.y) * ux;
  const offsetD = (d.x - a.x) * uy - (d.y - a.y) * ux;
  const tolerance = 1e-7 * Math.max(1, lengthU, lengthV);
  if (Math.abs(offsetC) / lengthU > tolerance || Math.abs(offsetD) / lengthU > tolerance) return false;

  const projectionC = ((c.x - a.x) * ux + (c.y - a.y) * uy) / lengthU;
  const projectionD = ((d.x - a.x) * ux + (d.y - a.y) * uy) / lengthU;
  const overlap = Math.min(lengthU, Math.max(projectionC, projectionD)) - Math.max(0, Math.min(projectionC, projectionD));
  return overlap > tolerance;
}

function polylinesSharePositiveCollinearLength(
  left: readonly { x: number; y: number }[],
  right: readonly { x: number; y: number }[],
  visitBudget: number,
): { overlap: boolean; visits: number; exceeded: boolean } {
  const visitsNeeded = Math.max(0, left.length - 1) * Math.max(0, right.length - 1);
  if (visitsNeeded > visitBudget) return { overlap: false, visits: 0, exceeded: true };
  let visits = 0;
  for (let leftIndex = 0; leftIndex < left.length - 1; leftIndex += 1) {
    const a = left[leftIndex], b = left[leftIndex + 1];
    for (let rightIndex = 0; rightIndex < right.length - 1; rightIndex += 1) {
      const c = right[rightIndex], d = right[rightIndex + 1];
      visits += 1;
      if (segmentBoundsOverlap(a, b, c, d) && segmentsSharePositiveCollinearLength(a, b, c, d)) {
        return { overlap: true, visits, exceeded: false };
      }
    }
  }
  return { overlap: false, visits, exceeded: false };
}

function sameReviewScope(review: TakeoffOverlapReview, pair: TakeoffOverlapPair): boolean {
  return review.pairId === pair.id && review.projectId === pair.projectId &&
    review.documentId === pair.documentId && review.sourceSha256 === pair.sourceSha256 &&
    review.sheet === pair.sheet && review.itemId === pair.itemId &&
    review.left.entityType === pair.left.entityType && review.left.entityId === pair.left.entityId &&
    review.left.geometryFingerprint === pair.left.geometryFingerprint &&
    review.right.entityType === pair.right.entityType && review.right.entityId === pair.right.entityId &&
    review.right.geometryFingerprint === pair.right.geometryFingerprint;
}

/**
 * The key that groups markers by sheet and takeoff item: the sheet number, a NUL character, the item id. A sheet number cannot contain a NUL, so two different pairs never
 * give one key. The separator was a raw NUL byte in this file, so grep, ripgrep and other search tools read the whole file as binary and showed no lines from it, and a tool that
 * rewrites the file could drop the byte; it is written as an escape now and the value is the same.
 */
export function markerGroupKey(sheet: number, itemId: string): string {
  return `${sheet}\u0000${itemId}`;
}

/**
 * Finds count markers that sit on top of each other on the same sheet and takeoff item. Like line
 * overlap it never decides which one is the duplicate: a close pair is held until an operator keeps
 * both or excludes one, and a decision binds to the source hash and to both marker positions.
 */
function detectMarkerDuplicatePairs(
  job: FencingJob,
  measurements: readonly TakeoffMeasurement[],
  document: { id: string; sha256: string },
): { pairs: TakeoffOverlapPair[]; issues: TakeoffOverlapAnalysisIssue[] } {
  const items = new Map((job.takeoffItems ?? []).map((item) => [item.id, item]));
  const groups = new Map<string, { measurement: TakeoffMeasurement; point: { x: number; y: number }; fingerprint: string }[]>();
  for (const measurement of measurements) {
    if (
      measurement.entityType !== "marker" || measurement.kind !== "count" || measurement.quantity === null ||
      !(measurement.quantity > 0) || !measurement.itemId || items.get(measurement.itemId)?.kind !== "count"
    ) continue;
    const annotation = (job.annotations ?? []).find((entry) => entry.id === measurement.entityId && entry.kind === "marker");
    if (
      !annotation || annotation.sheet !== measurement.sheet || annotation.coordinateSpace !== "source-page-v1" ||
      annotation.documentId !== document.id || annotation.sourceSha256 !== document.sha256 ||
      annotation.points.length !== 1 || !Number.isFinite(annotation.points[0].x) || !Number.isFinite(annotation.points[0].y)
    ) continue;
    const point = annotation.points[0];
    const key = markerGroupKey(measurement.sheet, measurement.itemId);
    const group = groups.get(key) ?? [];
    group.push({ measurement, point, fingerprint: sha256Hex([point.x, point.y]) });
    groups.set(key, group);
  }
  const pairs: TakeoffOverlapPair[] = [];
  const issues: TakeoffOverlapAnalysisIssue[] = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const itemId = group[0].measurement.itemId!, sheet = group[0].measurement.sheet;
    if (group.length > MAX_OVERLAP_ENTITIES_PER_GROUP) {
      issues.push({
        entityKind: "marker", itemId, sheet, measurementCount: group.length,
        reason: "The duplicate-marker scan limit was reached. Markers in this item and sheet are held until the set is reduced.",
        entityKeys: group.map(({ measurement }) => overlapEntityKey("marker", measurement.entityId)),
      });
      continue;
    }
    const ordered = [...group].sort((a, b) => {
      const left = overlapEntityKey("marker", a.measurement.entityId), right = overlapEntityKey("marker", b.measurement.entityId);
      return left < right ? -1 : left > right ? 1 : 0;
    });
    for (let leftIndex = 0; leftIndex < ordered.length - 1; leftIndex += 1) {
      for (let rightIndex = leftIndex + 1; rightIndex < ordered.length; rightIndex += 1) {
        const a = ordered[leftIndex], b = ordered[rightIndex];
        if (Math.hypot(a.point.x - b.point.x, a.point.y - b.point.y) > MARKER_DUPLICATE_DISTANCE) continue;
        const leftRef = { entityType: "marker" as const, entityId: a.measurement.entityId, geometryFingerprint: a.fingerprint };
        const rightRef = { entityType: "marker" as const, entityId: b.measurement.entityId, geometryFingerprint: b.fingerprint };
        const scope = { projectId: job.id, documentId: document.id, sourceSha256: document.sha256, sheet, itemId, left: leftRef, right: rightRef };
        const pair: TakeoffOverlapPair = {
          ...scope,
          id: sha256Hex(scope),
          left: { ...leftRef, label: a.measurement.label, quantity: a.measurement.quantity! },
          right: { ...rightRef, label: b.measurement.label, quantity: b.measurement.quantity! },
          decision: null,
        };
        const review = (job.takeoffOverlapReviews ?? []).find((candidate) => sameReviewScope(candidate, pair));
        pairs.push({ ...pair, decision: review?.decision ?? null });
      }
    }
  }
  return { pairs, issues };
}

/**
 * Share of the smaller area that the other covers, measured exactly (see takeoffAreaOverlap.ts): each area is its outline with its
 * deductions cut out, and the two regions are clipped against each other. A hole is not space another area can duplicate. An outline that
 * cannot be measured throws; it never reads as no overlap.
 */
const MAX_AREA_ENTITIES_PER_GROUP = 60;
/** Corners in an area's outline and all of its deductions together. */
const MAX_AREA_VERTICES = 500;
/**
 * Work allowed to the exact measure in one item and sheet, in edge pairs: the product of the corner counts of two areas, added up over every pair whose bounding boxes overlap. Clipping costs
 * about 4 to 8 microseconds an edge pair when every edge crosses every edge of the other (two sawtooth outlines, one turned a quarter), so this is about a second at worst, where the
 * corner limit alone allowed 250,000 edge pairs for one pair and 1,770 pairs in a group. Past it the group is held, like the line scan's calculation budget.
 */
const MAX_AREA_EDGE_PAIR_VISITS_PER_GROUP = 150_000;
/** A pair at exactly half is held (the rule is "at least half"), so a share that floating point lands a hair under it is held too. */
const AREA_SHARE_TOLERANCE = 1e-9;
type AreaRing = readonly { x: number; y: number }[];
export function areaCoverShare(left: AreaRing, right: AreaRing, leftHoles: readonly AreaRing[] = [], rightHoles: readonly AreaRing[] = []): number {
  return coverShare(prepareArea({ ring: left, holes: leftHoles }), prepareArea({ ring: right, holes: rightHoles }));
}

/**
 * T-08: finds area measurements whose areas (outline minus deductions) cover each other on the same sheet and takeoff item. Like lines and
 * markers it never decides which one is the duplicate: a pair is held until an operator keeps both or excludes one,
 * and the decision binds to the source hash and to both outlines (holes included in the fingerprint).
 */
function detectAreaDuplicatePairs(
  job: FencingJob,
  measurements: readonly TakeoffMeasurement[],
  document: { id: string; sha256: string },
): { pairs: TakeoffOverlapPair[]; issues: TakeoffOverlapAnalysisIssue[] } {
  const items = new Map((job.takeoffItems ?? []).map((item) => [item.id, item]));
  type AreaCandidate = { measurement: TakeoffMeasurement; ring: { x: number; y: number }[]; holes: { x: number; y: number }[][]; prepared: PreparedArea | null; fingerprint: string };
  const groups = new Map<string, AreaCandidate[]>();
  for (const measurement of measurements) {
    if (
      measurement.entityType !== "area" || measurement.kind !== "area" || measurement.quantity === null ||
      !(measurement.quantity > 0) || !measurement.itemId || items.get(measurement.itemId)?.kind !== "area"
    ) continue;
    const annotation = (job.annotations ?? []).find((entry) => entry.id === measurement.entityId && entry.kind === "area");
    if (
      !annotation || annotation.sheet !== measurement.sheet || annotation.coordinateSpace !== "source-page-v1" ||
      annotation.documentId !== document.id || annotation.sourceSha256 !== document.sha256 || annotation.points.length < 3 ||
      annotation.points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))
    ) continue;
    const key = `${measurement.sheet} ${measurement.itemId}`;
    const group = groups.get(key) ?? [];
    group.push({
      measurement,
      ring: annotation.points.map((p) => ({ x: p.x, y: p.y })),
      holes: (annotation.measurement?.holes ?? []).map((hole) => hole.map((p) => ({ x: p.x, y: p.y }))),
      prepared: null,
      fingerprint: sha256Hex([annotation.points.map((p) => [p.x, p.y]), (annotation.measurement?.holes ?? []).map((hole) => hole.map((p) => [p.x, p.y]))]),
    });
    groups.set(key, group);
  }
  const pairs: TakeoffOverlapPair[] = [];
  const issues: TakeoffOverlapAnalysisIssue[] = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const itemId = group[0].measurement.itemId!, sheet = group[0].measurement.sheet;
    if (group.length > MAX_AREA_ENTITIES_PER_GROUP || group.some((c) => c.ring.length + c.holes.reduce((count, hole) => count + hole.length, 0) > MAX_AREA_VERTICES)) {
      issues.push({
        entityKind: "area", itemId, sheet, measurementCount: group.length,
        reason: "The duplicate-area scan limit was reached. Areas in this item and sheet are held until the set or the outlines are reduced.",
        entityKeys: group.map(({ measurement }) => overlapEntityKey("area", measurement.entityId)),
      });
      continue;
    }
    // Each area is turned into its net region once. One that cannot be measured is held on its own, like a scan that hit its limit.
    const measurable: AreaCandidate[] = [];
    for (const candidate of group) {
      try {
        candidate.prepared = prepareArea({ ring: candidate.ring, holes: candidate.holes });
        measurable.push(candidate);
      } catch {
        issues.push({
          entityKind: "area", itemId, sheet, measurementCount: 1,
          reason: "The overlap of this area could not be measured, so it is held until its outline is corrected.",
          entityKeys: [overlapEntityKey("area", candidate.measurement.entityId)],
        });
      }
    }
    const ordered = [...measurable].sort((a, b) => {
      const left = overlapEntityKey("area", a.measurement.entityId), right = overlapEntityKey("area", b.measurement.entityId);
      return left < right ? -1 : left > right ? 1 : 0;
    });
    const pairOf = (a: AreaCandidate, b: AreaCandidate): TakeoffOverlapPair => {
      const leftRef = { entityType: "area" as const, entityId: a.measurement.entityId, geometryFingerprint: a.fingerprint };
      const rightRef = { entityType: "area" as const, entityId: b.measurement.entityId, geometryFingerprint: b.fingerprint };
      const scope = { projectId: job.id, documentId: document.id, sourceSha256: document.sha256, sheet, itemId, left: leftRef, right: rightRef };
      return {
        ...scope,
        id: sha256Hex(scope),
        left: { ...leftRef, label: a.measurement.label, quantity: a.measurement.quantity! },
        right: { ...rightRef, label: b.measurement.label, quantity: b.measurement.quantity! },
        decision: null,
      };
    };
    // The exact measure is the expensive step: it is bounded by a calculation budget, and a clip that throws holds the two areas it was measuring instead of failing the whole scan.
    let remainingVisits = MAX_AREA_EDGE_PAIR_VISITS_PER_GROUP;
    let scanExceeded = false;
    const found: TakeoffOverlapPair[] = [];
    const shares = new Map<string, number | null>();
    const shareKey = (a: AreaCandidate, b: AreaCandidate) => `${overlapEntityKey("area", a.measurement.entityId)}|${overlapEntityKey("area", b.measurement.entityId)}`;
    for (let leftIndex = 0; leftIndex < ordered.length - 1 && !scanExceeded; leftIndex += 1) {
      for (let rightIndex = leftIndex + 1; rightIndex < ordered.length; rightIndex += 1) {
        const a = ordered[leftIndex], b = ordered[rightIndex];
        let share = 0;
        if (needsClip(a.prepared!, b.prepared!)) {
          const visits = a.prepared!.edges * b.prepared!.edges;
          if (visits > remainingVisits) { scanExceeded = true; break; }
          remainingVisits -= visits;
          try {
            share = coverShare(a.prepared!, b.prepared!);
          } catch {
            shares.set(shareKey(a, b), null);
            issues.push({
              entityKind: "area", itemId, sheet, measurementCount: 2,
              reason: "The overlap of these two areas could not be measured, so they are held until an outline is corrected.",
              entityKeys: [overlapEntityKey("area", a.measurement.entityId), overlapEntityKey("area", b.measurement.entityId)],
            });
            continue;
          }
        }
        shares.set(shareKey(a, b), share);
        if (share < AREA_DUPLICATE_SHARE - AREA_SHARE_TOLERANCE) continue;
        found.push(pairOf(a, b));
      }
    }
    if (scanExceeded) {
      issues.push({
        entityKind: "area", itemId, sheet, measurementCount: ordered.length,
        reason: "The complete overlap scan exceeded its calculation budget. Areas in this item and sheet are held until the set or the outlines are reduced.",
        entityKeys: ordered.map(({ measurement }) => overlapEntityKey("area", measurement.entityId)),
      });
      continue;
    }
    for (const pair of found) {
      const review = (job.takeoffOverlapReviews ?? []).find((candidate) => sameReviewScope(candidate, pair));
      pairs.push({ ...pair, decision: review?.decision ?? null });
    }
    // A decision to exclude one of two areas binds to the exact source and to both outlines, and stays in force while both are unchanged. The exact measure detects fewer pairs than the
    // estimate it replaced (a pair at 49.98 percent is not held any more), so a saved exclusion can name a pair that is not detected now. It still applies, and the pair is listed with the share
    // now measured, so the total does not change without notice and the person can see the decision and reopen it. "Both are distinct" changes no total and is not carried.
    for (const review of job.takeoffOverlapReviews ?? []) {
      if (review.decision === "include-both" || review.left.entityType !== "area" || review.right.entityType !== "area" || review.sheet !== sheet || review.itemId !== itemId) continue;
      const a = ordered.find((candidate) => candidate.measurement.entityId === review.left.entityId);
      const b = ordered.find((candidate) => candidate.measurement.entityId === review.right.entityId);
      if (!a || !b) continue;
      const pair = pairOf(a, b);
      if (!sameReviewScope(review, pair) || pairs.some((existing) => existing.id === pair.id)) continue;
      const share = shares.get(shareKey(a, b));
      if (share === null) continue; // the clip failed: both areas are held by that issue
      pairs.push({ ...pair, decision: review.decision, share: share ?? coverShare(a.prepared!, b.prepared!) });
    }
  }
  return { pairs, issues };
}

/**
 * Finds possible duplicate line takeoffs only inside one current project/source/sheet/item scope.
 * It never infers intent: a detected pair is held until an operator resolves it.
 */
export function detectTakeoffOverlapPairs(
  job: FencingJob,
  measurements: readonly TakeoffMeasurement[],
): { pairs: TakeoffOverlapPair[]; issues: TakeoffOverlapAnalysisIssue[] } {
  const activeDocuments = job.documents.filter((document) => document.id === job.activeDocumentId);
  const document = activeDocuments.length === 1 ? activeDocuments[0] : null;
  if (
    !document || document.source === "sample" || !document.sha256 ||
    !/^[a-f0-9]{64}$/.test(document.sha256) || sourceDrawingRevisionContext(job).issue
  ) return { pairs: [], issues: [] };

  const items = new Map((job.takeoffItems ?? []).map((item) => [item.id, item]));
  const groups = new Map<string, OverlapCandidate[]>();
  const seenCandidates = new Set<string>();
  for (const measurement of measurements) {
    if (
      (measurement.entityType !== "run" && measurement.entityType !== "sketch") ||
      measurement.kind !== "length" || measurement.quantity === null || !Number.isFinite(measurement.quantity) ||
      measurement.quantity <= 0 || !measurement.itemId || items.get(measurement.itemId)?.kind !== "length"
    ) continue;
    const points = candidatePoints(job, measurement, document.id, document.sha256);
    if (!points || points.length < 2) continue;
    const candidateKey = `${measurement.sheet}\u0000${measurement.itemId}\u0000${measurement.entityType}\u0000${measurement.entityId}`;
    if (seenCandidates.has(candidateKey)) continue;
    seenCandidates.add(candidateKey);
    const bounds = points.length <= MAX_OVERLAP_SEGMENTS_PER_ENTITY + 1 ? polylineBounds(points) : null;
    const candidate: OverlapCandidate = {
      measurement,
      points,
      geometryFingerprint: bounds ? sha256Hex(points.map(({ x, y }) => [x, y])) : null,
      bounds,
    };
    const groupKey = `${measurement.sheet}\u0000${measurement.itemId}`;
    const group = groups.get(groupKey) ?? [];
    group.push(candidate);
    groups.set(groupKey, group);
  }

  const pairs: TakeoffOverlapPair[] = [];
  const issues: TakeoffOverlapAnalysisIssue[] = [];
  for (const candidates of groups.values()) {
    if (candidates.length < 2) continue;
    const itemId = candidates[0].measurement.itemId!;
    const sheet = candidates[0].measurement.sheet;
    const entityKeys = candidates.map(({ measurement }) => overlapEntityKey(measurement.entityType as "run" | "sketch", measurement.entityId));
    const issue = (reason: string) => issues.push({ itemId, sheet, measurementCount: candidates.length, reason, entityKeys });
    if (candidates.length > MAX_OVERLAP_ENTITIES_PER_GROUP) {
      issue("The overlap scan limit was reached. Measurements in this item and sheet are held until the line set is reduced.");
      continue;
    }
    if (candidates.some((candidate) => !candidate.bounds || !candidate.geometryFingerprint)) {
      issue("One or more measured lines exceed the complete overlap-scan limit. Measurements in this item and sheet are held for review.");
      continue;
    }

    let remainingVisits = MAX_OVERLAP_SEGMENT_PAIR_VISITS_PER_GROUP;
    const found: TakeoffOverlapPair[] = [];
    let scanExceeded = false;
    const orderedCandidates = [...candidates].sort((a, b) => {
      const leftKey = overlapEntityKey(a.measurement.entityType as "run" | "sketch", a.measurement.entityId);
      const rightKey = overlapEntityKey(b.measurement.entityType as "run" | "sketch", b.measurement.entityId);
      return leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0;
    });
    for (let leftIndex = 0; leftIndex < orderedCandidates.length - 1 && !scanExceeded; leftIndex += 1) {
      const leftCandidate = orderedCandidates[leftIndex];
      for (let rightIndex = leftIndex + 1; rightIndex < orderedCandidates.length; rightIndex += 1) {
        const rightCandidate = orderedCandidates[rightIndex];
        const leftBounds = leftCandidate.bounds!, rightBounds = rightCandidate.bounds!;
        if (
          leftBounds.maxX < rightBounds.minX - 1e-7 || rightBounds.maxX < leftBounds.minX - 1e-7 ||
          leftBounds.maxY < rightBounds.minY - 1e-7 || rightBounds.maxY < leftBounds.minY - 1e-7
        ) continue;
        const result = polylinesSharePositiveCollinearLength(leftCandidate.points, rightCandidate.points, remainingVisits);
        if (result.exceeded) {
          scanExceeded = true;
          break;
        }
        remainingVisits -= result.visits;
        if (!result.overlap) continue;

        const leftRef = {
          entityType: leftCandidate.measurement.entityType as "run" | "sketch",
          entityId: leftCandidate.measurement.entityId,
          geometryFingerprint: leftCandidate.geometryFingerprint!,
        };
        const rightRef = {
          entityType: rightCandidate.measurement.entityType as "run" | "sketch",
          entityId: rightCandidate.measurement.entityId,
          geometryFingerprint: rightCandidate.geometryFingerprint!,
        };
        const scope = {
          projectId: job.id,
          documentId: document.id,
          sourceSha256: document.sha256,
          sheet,
          itemId,
          left: leftRef,
          right: rightRef,
        };
        found.push({
          ...scope,
          id: sha256Hex(scope),
          left: { ...leftRef, label: leftCandidate.measurement.label, quantity: leftCandidate.measurement.quantity! },
          right: { ...rightRef, label: rightCandidate.measurement.label, quantity: rightCandidate.measurement.quantity! },
          decision: null,
        });
      }
    }
    if (scanExceeded) {
      issue("The complete overlap scan exceeded its calculation budget. Measurements in this item and sheet are held until the line set is reduced.");
      continue;
    }
    for (const pair of found) {
      const review = (job.takeoffOverlapReviews ?? []).find((candidate) => sameReviewScope(candidate, pair));
      pairs.push({ ...pair, decision: review?.decision ?? null });
    }
  }
  const markers = detectMarkerDuplicatePairs(job, measurements, { id: document.id, sha256: document.sha256 });
  const areas = detectAreaDuplicatePairs(job, measurements, { id: document.id, sha256: document.sha256 });
  return { pairs: [...pairs, ...markers.pairs, ...areas.pairs], issues: [...issues, ...markers.issues, ...areas.issues] };
}

export type SheetQuantity = { sheet: number; quantity: number; measurements: number };

export type ItemTotal = {
  item: TakeoffItem;
  unit: MeasurementUnit;
  /** Sum of what could be counted. */
  quantity: number;
  /** Quantity with the item's allowance applied; whole units for counts. */
  orderQuantity: number;
  bySheet: SheetQuantity[];
  measurements: number;
  /** Assigned measurements that cannot be counted yet (see TakeoffTotals.uncounted). */
  uncounted: number;
  /** Measurable quantities withheld because an overlap still needs operator review or a full scan. */
  overlapHeld: number;
  /** Sum of measured quantities held pending a decision, in the item's unit. */
  overlapHeldQuantity: number;
  /** Measurements the operator explicitly excluded as duplicates. */
  overlapExcluded: number;
  /** Sum of measured quantities explicitly excluded, in the item's unit. */
  overlapExcludedQuantity: number;
  /** Countable measurements included in the displayed total. */
  countedMeasurements: number;
  /** What is bought when the item has a stock length or pack size; absent or null otherwise. */
  purchase?: PurchaseQuantity | null;
};

/** Purchased quantity is whole packs (rounded up), so it stays distinct from the net and the order quantity. */
export type PurchaseQuantity = {
  packSize: number;
  packs: number;
  purchasedQuantity: number;
  surplusQuantity: number;
};

export function purchaseQuantity(orderQuantity: number, packSize: number | undefined): PurchaseQuantity | null {
  if (packSize === undefined || !(packSize > 0) || !Number.isFinite(orderQuantity)) return null;
  const packs = Math.max(0, Math.ceil(orderQuantity / packSize - 1e-9));
  const purchasedQuantity = packs * packSize;
  return { packSize, packs, purchasedQuantity, surplusQuantity: Math.max(0, purchasedQuantity - orderQuantity) };
}

export type TakeoffTotals = {
  items: ItemTotal[];
  /** Counted measurements not yet given an item, so nothing is hidden. */
  unassigned: TakeoffMeasurement[];
  /** Assigned measurements that cannot be counted yet, each with its reason. */
  uncounted: TakeoffMeasurement[];
  overlapPairs: TakeoffOverlapPair[];
  overlapIssues: TakeoffOverlapAnalysisIssue[];
};

export function computeTakeoffTotals(job: FencingJob, measurements: readonly TakeoffMeasurement[]): TakeoffTotals {
  const items = job.takeoffItems ?? [];
  const overlap = detectTakeoffOverlapPairs(job, measurements);
  const overlapHeld = new Set<string>();
  const overlapExcluded = new Set<string>();
  for (const pair of overlap.pairs) {
    const leftKey = overlapEntityKey(pair.left.entityType, pair.left.entityId);
    const rightKey = overlapEntityKey(pair.right.entityType, pair.right.entityId);
    if (pair.decision === null) {
      overlapHeld.add(leftKey);
      overlapHeld.add(rightKey);
    } else if (pair.decision === "exclude-left") overlapExcluded.add(leftKey);
    else if (pair.decision === "exclude-right") overlapExcluded.add(rightKey);
  }
  for (const issue of overlap.issues) for (const key of issue.entityKeys) overlapHeld.add(key);
  const known = new Set(items.map((item) => item.id));
  // #207: When an area shape (e.g. a rectangle) is assigned to a takeoff item, its auto-derived perimeter
  // stays selectable in the measurements table for optional edging/skirting, but must not appear as a
  // misleading "(unassigned)" length row in summary totals or CSV exports.
  const assignedAreaIds = new Set<string>();
  for (const measurement of measurements) {
    if (measurement.entityType === "area" && measurement.itemId && known.has(measurement.itemId)) {
      assignedAreaIds.add(measurement.entityId);
    }
  }
  const byItem = new Map<string, TakeoffMeasurement[]>();
  const unassigned: TakeoffMeasurement[] = [];
  const uncounted: TakeoffMeasurement[] = [];

  for (const measurement of measurements) {
    if (!measurement.itemId || !known.has(measurement.itemId)) {
      if (measurement.entityType === "perimeter" && assignedAreaIds.has(measurement.entityId)) {
        continue;
      }
      unassigned.push(measurement);
      continue;
    }
    const list = byItem.get(measurement.itemId) ?? [];
    list.push(measurement);
    byItem.set(measurement.itemId, list);
    if (measurement.quantity === null) uncounted.push(measurement);
  }

  const totals: ItemTotal[] = items.map((item) => {
    const members = byItem.get(item.id) ?? [];
    const sheets = new Map<number, SheetQuantity>();
    let quantity = 0;
    let uncountedCount = 0;
    let heldCount = 0;
    let heldQuantity = 0;
    let excludedCount = 0;
    let excludedQuantity = 0;
    let countedMeasurements = 0;
    for (const member of members) {
      if (member.quantity === null) {
        uncountedCount += 1;
        continue;
      }
      const entityKey = member.entityType === "run" || member.entityType === "sketch" || member.entityType === "marker" || member.entityType === "area"
        ? overlapEntityKey(member.entityType, member.entityId)
        : null;
      if (entityKey && overlapHeld.has(entityKey)) {
        heldCount += 1;
        heldQuantity += member.quantity;
        continue;
      }
      if (entityKey && overlapExcluded.has(entityKey)) {
        excludedCount += 1;
        excludedQuantity += member.quantity;
        continue;
      }
      quantity += member.quantity;
      countedMeasurements += 1;
      const row = sheets.get(member.sheet) ?? { sheet: member.sheet, quantity: 0, measurements: 0 };
      row.quantity += member.quantity;
      row.measurements += 1;
      sheets.set(member.sheet, row);
    }
    const withAllowance = quantity * (1 + item.wastePercent / 100);
    const orderQuantity = item.kind === "count" ? Math.ceil(withAllowance - 1e-9) : withAllowance;
    return {
      item,
      unit: unitOf(item.kind),
      quantity,
      orderQuantity,
      purchase: purchaseQuantity(orderQuantity, item.packSize),
      bySheet: [...sheets.values()].sort((a, b) => a.sheet - b.sheet),
      measurements: members.length,
      uncounted: uncountedCount,
      overlapHeld: heldCount,
      overlapHeldQuantity: heldQuantity,
      overlapExcluded: excludedCount,
      overlapExcludedQuantity: excludedQuantity,
      countedMeasurements,
    };
  });
  return { items: totals, unassigned, uncounted, overlapPairs: overlap.pairs, overlapIssues: overlap.issues };
}

export type { TakeoffOverlapDisposition } from "./takeoffOverlapReview.ts";

// ---- pure edits (each returns new arrays; the store applies them) ---------------

export type TakeoffItemDraft = { name: string; kind: MeasurementKind; wastePercent?: number; packSize?: number; note?: string };

function checkPackSize(value: number | null | undefined, kind: MeasurementKind): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Number.isFinite(value) || value <= 0 || value > 1_000_000) {
    throw new TakeoffItemError("A stock length or pack size must be greater than 0.");
  }
  if (kind === "count" && !Number.isInteger(value)) {
    throw new TakeoffItemError("A pack of counted items holds a whole number of units.");
  }
  return Math.round(value * 1000) / 1000;
}

function checkName(items: readonly TakeoffItem[], name: string, ignoreId: string | null): string {
  const trimmed = name.trim();
  if (!trimmed) throw new TakeoffItemError("Give the item a name.");
  if (trimmed.length > 120) throw new TakeoffItemError("Item names are limited to 120 characters.");
  const clash = items.find((item) => item.id !== ignoreId && item.name.toLowerCase() === trimmed.toLowerCase());
  if (clash) throw new TakeoffItemError(`There is already an item called "${clash.name}".`);
  return trimmed;
}

function checkWaste(value: number | undefined): number {
  const waste = value ?? 0;
  if (!Number.isFinite(waste) || waste < 0 || waste > 100) {
    throw new TakeoffItemError("Waste must be a percentage between 0 and 100.");
  }
  return Math.round(waste * 100) / 100;
}

export function addTakeoffItem(items: readonly TakeoffItem[], draft: TakeoffItemDraft): { items: TakeoffItem[]; item: TakeoffItem } {
  if (!(draft.kind in UNIT_OF)) throw new TakeoffItemError("Choose whether the item is a length, an area or a count.");
  if (items.length >= 500) throw new TakeoffItemError("A job can hold up to 500 takeoff items.");
  const item: TakeoffItem = {
    id: createId("item"),
    name: checkName(items, draft.name, null),
    kind: draft.kind,
    wastePercent: checkWaste(draft.wastePercent),
    ...(draft.packSize === undefined ? {} : { packSize: checkPackSize(draft.packSize, draft.kind) }),
    note: (draft.note ?? "").slice(0, 500),
  };
  return { items: [...items, item], item };
}

export function updateTakeoffItem(
  items: readonly TakeoffItem[],
  assignments: readonly TakeoffAssignment[],
  id: string,
  patch: Partial<Pick<TakeoffItem, "name" | "kind" | "wastePercent" | "note">> & { packSize?: number | null; classification?: TakeoffItem["classification"] | null },
): TakeoffItem[] {
  const current = items.find((item) => item.id === id);
  if (!current) throw new TakeoffItemError("That takeoff item no longer exists.");
  if (patch.kind !== undefined && patch.kind !== current.kind) {
    if (assignments.some((assignment) => assignment.itemId === id)) {
      throw new TakeoffItemError("Measurements are assigned to this item. Unassign them before changing what it measures.");
    }
  }
  const next: TakeoffItem = {
    ...current,
    name: patch.name === undefined ? current.name : checkName(items, patch.name, id),
    kind: patch.kind ?? current.kind,
    wastePercent: patch.wastePercent === undefined ? current.wastePercent : checkWaste(patch.wastePercent),
    note: patch.note === undefined ? current.note : patch.note.slice(0, 500),
  };
  const packSize = patch.packSize === undefined ? current.packSize : checkPackSize(patch.packSize, next.kind);
  if (packSize === undefined) delete next.packSize;
  else next.packSize = packSize;
  // T-15: null clears the classification; undefined leaves it as it is. The caller checks the node against the worksheet.
  if (patch.classification === null) delete next.classification;
  else if (patch.classification !== undefined) next.classification = { ...patch.classification };
  return items.map((item) => (item.id === id ? next : item));
}

export function removeTakeoffItem(
  items: readonly TakeoffItem[],
  assignments: readonly TakeoffAssignment[],
  id: string,
): { items: TakeoffItem[]; assignments: TakeoffAssignment[] } {
  if (!items.some((item) => item.id === id)) throw new TakeoffItemError("That takeoff item no longer exists.");
  return {
    items: items.filter((item) => item.id !== id),
    assignments: assignments.filter((assignment) => assignment.itemId !== id),
  };
}

export function assignMeasurement(
  items: readonly TakeoffItem[],
  assignments: readonly TakeoffAssignment[],
  entityType: MeasurementEntityType,
  entityId: string,
  itemId: string | null,
): TakeoffAssignment[] {
  const others = assignments.filter((a) => !(a.entityType === entityType && a.entityId === entityId));
  if (itemId === null) return others;
  const item = items.find((candidate) => candidate.id === itemId);
  if (!item) throw new TakeoffItemError("That takeoff item no longer exists.");
  if (item.kind !== KIND_OF[entityType]) {
    const noun = entityType === "area" ? "an area" : entityType === "gate" ? "a gate" : entityType === "marker" ? "a count marker" : entityType === "perimeter" ? "a perimeter" : "a length";
    throw new TakeoffItemError(`"${item.name}" measures ${item.kind}, so it cannot take ${noun}.`);
  }
  return [...others, { entityType, entityId, itemId }];
}

/**
 * Drop assignments whose measurement was deleted (anywhere in the job, including
 * other drawings' saved workspaces) or whose item is gone. Keeps the record tidy;
 * totals already ignore such entries.
 */
export function pruneAssignments(job: FencingJob): TakeoffAssignment[] {
  const itemIds = new Set((job.takeoffItems ?? []).map((item) => item.id));
  const live = new Set<string>();
  const collect = (runs: FencingJob["runs"], gates: FencingJob["gates"], annotations: readonly SourceAnnotationRecord[]) => {
    for (const run of runs) live.add(assignmentKey("run", run.id));
    for (const gate of gates) live.add(assignmentKey("gate", gate.id));
    for (const annotation of annotations) {
      if (annotation.kind === "angle") continue;
      live.add(assignmentKey(annotation.kind === "area" ? "area" : annotation.kind === "marker" ? "marker" : "sketch", annotation.id));
      if (annotation.kind === "area") live.add(assignmentKey("perimeter", annotation.id));
    }
  };
  collect(job.runs, job.gates, job.annotations ?? []);
  for (const workspace of Object.values(job.documentWorkspaces ?? {})) {
    collect(workspace.runs, workspace.gates, workspace.annotations);
  }
  return (job.takeoffAssignments ?? []).filter(
    (assignment) => itemIds.has(assignment.itemId) && live.has(assignmentKey(assignment.entityType, assignment.entityId)),
  );
}

// ---- export ------------------------------------------------------------------

/** Pack size, packs to buy, purchased and surplus quantity; blank when the item has no stock length or pack size. */
function purchaseCells(total: ItemTotal, round: (n: number) => number): unknown[] {
  const purchase = total.purchase;
  return purchase ? [purchase.packSize, purchase.packs, round(purchase.purchasedQuantity), round(purchase.surplusQuantity)] : ["", "", "", ""];
}

/** T-15: the classification code and path for an item, or null for a row that belongs to no item. Given only when the
 * project has a classification hierarchy; the exports then gain two columns, and earlier exports keep their exact columns. */
export type TakeoffCsvClassification = (itemId: string | null) => [string, string];

export type TakeoffSummaryRowMode = "all" | "totals-only" | "by-sheet";

export type TakeoffSummaryCsvOptions = {
  /**
   * Controls which row kinds appear in the summary table (#148):
   * - `"totals-only"`: one `"item-total"` row per item + `"unassigned"` rows (summing Quantity never double-counts).
   * - `"by-sheet"`: per-sheet `"item-sheet"` rows + `"unassigned"` rows (summing Quantity never double-counts).
   * - `"all"` (legacy default): both `"item-sheet"` and `"item-total"` rows, distinguished by the `RowType` column.
   */
  rowMode?: TakeoffSummaryRowMode;
};

/** One row per item per sheet, plus an item total and the unassigned remainder (or filtered by rowMode). */
export function takeoffItemsTable(
  totals: TakeoffTotals,
  drawingName: string,
  classification?: TakeoffCsvClassification,
  options?: TakeoffSummaryCsvOptions,
): Table {
  const rowMode: TakeoffSummaryRowMode = options?.rowMode ?? "all";
  const rows: unknown[][] = [
    // U-11: values are always metric; each quantity column names its unit (the Unit column says which, row by row).
    ["Drawing", "Item", "Measures", "Unit", "Sheet", "Measurements", "Quantity (m or m2 or ea per Unit)", "WastePercent", "OrderQuantity (m or m2 or ea per Unit)", "Uncounted", "OverlapHeldMeasurements", "OverlapHeldQuantity (m or m2 or ea per Unit)", "OverlapExcludedMeasurements", "OverlapExcludedQuantity (m or m2 or ea per Unit)", "PackSize (m or m2 or ea per Unit)", "PacksToBuy", "PurchasedQuantity (m or m2 or ea per Unit)", "SurplusQuantity (m or m2 or ea per Unit)", "RowType"],
  ];
  const rowItems: (string | null)[] = [null];
  const round = (n: number) => Math.round(n * 1000) / 1000;
  for (const total of totals.items) {
    if (rowMode === "all" || rowMode === "by-sheet") {
      for (const row of total.bySheet) {
        rows.push([drawingName, total.item.name, total.item.kind, total.unit, row.sheet + 1, row.measurements, round(row.quantity), "", "", "", "", "", "", "", "", "", "", "", "item-sheet"]);
        rowItems.push(total.item.id);
      }
    }
    if (rowMode === "all" || rowMode === "totals-only") {
      rows.push([
        drawingName, total.item.name, total.item.kind, total.unit, "all", total.countedMeasurements,
        round(total.quantity), total.item.wastePercent, round(total.orderQuantity), total.uncounted,
        total.overlapHeld, round(total.overlapHeldQuantity), total.overlapExcluded, round(total.overlapExcludedQuantity),
        ...purchaseCells(total, round),
        "item-total",
      ]);
      rowItems.push(total.item.id);
    }
  }
  for (const measurement of totals.unassigned) {
    rows.push([
      drawingName, "(unassigned)", measurement.kind, measurement.unit, measurement.sheet + 1, 1,
      measurement.quantity === null ? "" : round(measurement.quantity), "", "", measurement.quantity === null ? 1 : 0, "", "", "", "", "", "", "", "", "unassigned",
    ]);
    rowItems.push(null);
  }
  const baseWidth = rows[0].length;
  for (const row of rows) while (row.length < baseWidth) row.push("");
  const columns: Table["columns"] = rows[0].map((header, index) => ({
    header: String(header),
    type: index === 5 || index === 9 || index === 10 || index === 12 || index === 15 ? "integer"
      : index === 6 || index === 7 || index === 8 || index === 11 || index === 13 || index === 14 || index === 16 || index === 17 ? "number" : "text",
  }));
  rows.shift();
  rowItems.shift();
  if (classification) {
    columns.push({ header: "ClassificationCode", type: "text" }, { header: "ClassificationPath", type: "text" });
    rows.forEach((_row, index) => rows[index].push(...classification(rowItems[index] ?? null)));
  }
  const trades = tradeCells(totals);
  if (trades) {
    columns.push({ header: "Trade", type: "text" }, { header: "WorkPackage", type: "text" });
    rows.forEach((_row, index) => {
      const itemId = rowItems[index];
      rows[index].push(...(itemId ? trades.get(itemId) ?? ["", ""] : ["", ""]));
    });
  }
  const numberColumns = new Set(columns.flatMap((column, index) => column.type === "number" || column.type === "integer" ? [index] : []));
  const typedRows = rows.map(row => row.map((value, index) => {
    if (numberColumns.has(index) && (value === "" || value === undefined)) return null;
    if (index === 4 && typeof value === "number") return String(value);
    return value as string | number | null;
  }));
  return { columns, rows: typedRows };
}

export function takeoffItemsCsv(
  totals: TakeoffTotals,
  drawingName: string,
  classification?: TakeoffCsvClassification,
  options?: TakeoffSummaryCsvOptions,
): string {
  return tableCsv(takeoffItemsTable(totals, drawingName, classification, options));
}

/** T-06: each item's trade and work package, or null when no item has either, so earlier exports keep their exact columns. */
function tradeCells(totals: TakeoffTotals): ReadonlyMap<string, [string, string]> | null {
  if (!totals.items.some((total) => total.item.trade !== undefined || total.item.workPackage !== undefined)) return null;
  return new Map(totals.items.map((total) => [total.item.id, [total.item.trade ?? "", total.item.workPackage ?? ""]]));
}

function rowsWithClassification(rows: unknown[][], rowItems: (string | null | undefined)[], classification?: TakeoffCsvClassification, trades?: ReadonlyMap<string, [string, string]> | null): unknown[][] {
  const width = rows[0].length;
  for (const row of rows) while (row.length < width) row.push("");
  if (classification) rows.forEach((row, index) => {
    if (index === 0) row.push("ClassificationCode", "ClassificationPath");
    else row.push(...(rowItems[index] === undefined ? ["", ""] : classification(rowItems[index] ?? null)));
  });
  if (trades) rows.forEach((row, index) => {
    const itemId = rowItems[index];
    if (index === 0) row.push("Trade", "WorkPackage");
    else row.push(...(itemId ? trades.get(itemId) ?? ["", ""] : ["", ""]));
  });
  return rows;
}

export type TakeoffCsvSourceReference = {
  entityType: MeasurementEntityType;
  entityId: string;
  sheet: number;
  region: { x: number; y: number; width: number; height: number };
};

export type TakeoffDrawingIdentity = {
  name?: string | null;
  drawingNumber?: string | null;
  sha256?: string | null;
};

export function formatDrawingIdentityLabel(identity?: TakeoffDrawingIdentity | null): string {
  if (!identity) return "Active drawing";
  const parts: string[] = [];
  const name = identity.name?.trim();
  const drawingNumber = identity.drawingNumber?.trim();
  const sha = identity.sha256?.trim();
  if (name) parts.push(name);
  if (drawingNumber) parts.push(drawingNumber);
  if (sha) parts.push(`sha256:${sha.slice(0, 12)}`);
  return parts.length ? parts.join(" · ") : "Active drawing";
}

export type TakeoffEvidenceCsvOptions = {
  measurements: readonly TakeoffMeasurement[];
  sourceLinks: ReadonlyMap<string, TakeoffCsvSourceReference>;
  relatedParts?: ReadonlyMap<string, { ids: readonly string[]; status: string }>;
  /** T-15: present when the project has a classification hierarchy; adds a code and a path column to every row. */
  classification?: TakeoffCsvClassification;
  /** Verified active source drawing metadata for the Evidence CSV Drawing column. */
  drawingIdentity?: TakeoffDrawingIdentity | null;
};

export const TAKEOFF_EVIDENCE_CSV_FILENAME = "takeoff-evidence.csv";
export const TAKEOFF_EVIDENCE_XLSX_FILENAME = "takeoff-evidence.xlsx";

/** Area basis, plan area, pitch and formula for an area measurement; blank for every other row. The plan area is exported at full precision, like the quantity. */
function areaBasisCells(measurement: TakeoffMeasurement): unknown[] {
  const basis = measurement.areaBasis;
  return basis ? [areaBasisLabel(basis), basis.projectedAreaM2 ?? "", basis.pitchDegrees ?? "", basis.formula] : ["", "", "", ""];
}

/**
 * Reconciliation export with unchanged aggregate values and a separate row for
 * every measurement. A source region is included only when the live resolver
 * supplied a matching entity and sheet; no model-part identity is inferred.
 */
export function takeoffEvidenceTable(
  totals: TakeoffTotals,
  evidence: TakeoffEvidenceCsvOptions,
): Table {
  const drawingLabel = formatDrawingIdentityLabel(evidence.drawingIdentity);
  const rows: unknown[][] = [[
    "Record type", "Drawing", "Item", "Measurement", "Entity type", "Entity ID", "Unit", "Sheet",
    "Measurement count", "Quantity (m or m2 or ea per Unit)", "Waste percent", "Order quantity (m or m2 or ea per Unit)", "Uncounted", "Evidence status",
    "Source page", "Source region", "Related part ID", "Related part status", "Review reason", "Rounding rule", "Quantity origin",
    "Overlap review", "Overlap partners", "Included in total", "Overlap held measurement count", "Overlap held quantity (m or m2 or ea per Unit)",
    "Overlap excluded measurement count", "Overlap excluded quantity (m or m2 or ea per Unit)",
    "Pack size (m or m2 or ea per Unit)", "Packs to buy", "Purchased quantity (m or m2 or ea per Unit)", "Surplus quantity (m or m2 or ea per Unit)",
    "Area basis", "Plan (projected) area m2", "Roof pitch degrees", "Area formula",
  ]];
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const aggregateRounding = "Totals round to 0.001 after aggregation; count order quantities round up after waste.";
  /** The item each row belongs to: an id, null for a row that belongs to no item, undefined for a row that is not about an item. */
  const rowItems: (string | null | undefined)[] = [undefined];

  for (const total of totals.items) {
    for (const sheet of total.bySheet) {
      rows.push([
        "item-sheet", drawingLabel, total.item.name, "", "", "", total.unit, sheet.sheet + 1,
        sheet.measurements, round(sheet.quantity), "", "", "", "summary only", "", "", "", "not applicable", "", aggregateRounding, "",
        "summary only", "", "", "", "", "", "",
      ]);
      rowItems.push(total.item.id);
    }
    rows.push([
      "item-total", drawingLabel, total.item.name, "", "", "", total.unit, "all", total.countedMeasurements,
      round(total.quantity), total.item.wastePercent, round(total.orderQuantity), total.uncounted,
      "summary only", "", "", "", "not applicable", "", aggregateRounding,
      "", "summary only", "", "", total.overlapHeld, round(total.overlapHeldQuantity), total.overlapExcluded, round(total.overlapExcludedQuantity),
      ...purchaseCells(total, round),
    ]);
    rowItems.push(total.item.id);
  }

  const unassignedByUnit = new Map<MeasurementUnit, TakeoffMeasurement[]>();
  for (const measurement of totals.unassigned) {
    const group = unassignedByUnit.get(measurement.unit) ?? [];
    group.push(measurement);
    unassignedByUnit.set(measurement.unit, group);
  }
  for (const [unit, group] of unassignedByUnit) {
    const quantity = group.reduce((sum, measurement) => sum + (measurement.quantity ?? 0), 0);
    rows.push([
      "unassigned-total", drawingLabel, "(unassigned)", "", "", "", unit, "all",
      group.filter((measurement) => measurement.quantity !== null).length,
      round(quantity), "", "", group.filter((measurement) => measurement.quantity === null).length,
      "summary only", "", "", "", "not applicable", "", aggregateRounding,
      "", "summary only", "", "", "", "", "", "",
    ]);
    rowItems.push(null);
  }

  const itemNames = new Map(totals.items.map((total) => [total.item.id, total.item.name]));
  for (const issue of totals.overlapIssues) {
    rows.push([
      "overlap-scan-issue", drawingLabel, itemNames.get(issue.itemId) ?? "(unknown item)", issue.entityKind === "marker" ? "Duplicate marker scan incomplete" : issue.entityKind === "area" ? "Duplicate area scan incomplete" : "Line overlap scan incomplete",
      issue.entityKind === "marker" ? "marker" : issue.entityKind === "area" ? "area" : "run/sketch", issue.entityKeys.join("; "), issue.entityKind === "marker" ? "ea" : issue.entityKind === "area" ? UNIT_OF.area : "m", issue.sheet + 1, issue.measurementCount, "", "", "", "",
      issue.entityKind === "area" ? "source-linked areas held" : "source-linked lines held", "", "", "", "not applicable", issue.reason,
      "No total is relied upon while the overlap scan is incomplete.", "", "Review required", "", "no · scan incomplete",
      issue.measurementCount, "", "", "",
    ]);
    rowItems.push(undefined);
  }
  for (const measurement of evidence.measurements) {
    const candidate = evidence.sourceLinks.get(`${measurement.entityType}:${measurement.entityId}`);
    const related = evidence.relatedParts?.get(`${measurement.entityType}:${measurement.entityId}`);
    const region = candidate?.region;
    const validSource = Boolean(
      candidate && candidate.entityType === measurement.entityType && candidate.entityId === measurement.entityId &&
      candidate.sheet === measurement.sheet && region &&
      [region.x, region.y, region.width, region.height].every(Number.isFinite) && region.width >= 0 && region.height >= 0,
    );
    const source = validSource ? candidate! : null;
    const item = measurement.itemId ? itemNames.get(measurement.itemId) : null;
    const reviewReason = measurement.reason ?? (source ? "" : "The current source revision could not be verified for this measurement.");
    const overlapReview = takeoffOverlapDisposition(totals, measurement);
    const overlapLabel = overlapReview.status === "clear" ? "No detected overlap"
      : overlapReview.status === "needs-review" ? "Held pending operator review"
        : overlapReview.status === "scan-incomplete" ? "Held · overlap scan incomplete"
          : overlapReview.status === "excluded-duplicate" ? "Excluded by operator as duplicate"
            : "Reviewed · included as distinct";
    const includedInTotal = !item ? "not assigned" : measurement.quantity === null ? "no · quantity unavailable"
      : overlapReview.status === "needs-review" ? "no · overlap review pending"
        : overlapReview.status === "scan-incomplete" ? "no · overlap scan incomplete"
        : overlapReview.status === "excluded-duplicate" ? "no · duplicate excluded" : "yes";
    rows.push([
      "measurement", drawingLabel, item ?? "(unassigned)", measurement.label, measurement.entityType, measurement.entityId,
      measurement.unit, measurement.sheet + 1, 1, measurement.quantity ?? "", "", "", measurement.quantity === null ? 1 : 0,
      source ? "source region verified for current revision" : "source reference unavailable",
      source ? source.sheet + 1 : "", source ? JSON.stringify(source.region) : "", related?.ids.join("; ") ?? "",
      related?.status ?? "no verified model-part association", reviewReason,
      "Full calculated precision; summary rows round to 0.001 after aggregation.",
      measurement.quantityOrigin ?? "unrecorded",
      overlapLabel, overlapReview.partners.join("; "), includedInTotal,
      (overlapReview.status === "needs-review" || overlapReview.status === "scan-incomplete") && measurement.quantity !== null ? 1 : 0,
      overlapReview.status === "needs-review" || overlapReview.status === "scan-incomplete" ? measurement.quantity ?? "" : "",
      overlapReview.status === "excluded-duplicate" && measurement.quantity !== null ? 1 : 0,
      overlapReview.status === "excluded-duplicate" ? measurement.quantity ?? "" : "",
      "", "", "", "", // the four pack columns do not apply to one measurement
      ...areaBasisCells(measurement),
    ]);
    rowItems.push(item ? measurement.itemId : null);
  }

  const completed = rowsWithClassification(rows, rowItems, evidence.classification, tradeCells(totals));
  const integerColumns = new Set([8, 12, 14, 24, 26, 29]);
  const numberColumns = new Set([9, 10, 11, 25, 27, 28, 30, 31, 33, 34]);
  const columns: Table["columns"] = completed[0].map((header, index) => ({ header: String(header), type: integerColumns.has(index) ? "integer" : numberColumns.has(index) ? "number" : "text" }));
  const typedRows = completed.slice(1).map(row => row.map((value, index) => {
    if ((integerColumns.has(index) || numberColumns.has(index)) && (value === "" || value === undefined)) return null;
    if (index === 7 && typeof value === "number") return String(value);
    return value as string | number | null;
  }));
  return { columns, rows: typedRows };
}

export function takeoffEvidenceCsv(totals: TakeoffTotals, evidence: TakeoffEvidenceCsvOptions): string {
  return tableCsv(takeoffEvidenceTable(totals, evidence));
}
