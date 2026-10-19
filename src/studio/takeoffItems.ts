import { getCalibrationForSheet, sourceBoundCalibrationIssue } from "./calibration.ts";
import { sourceDrawingRevisionContext } from "./calibrationRevision.ts";
import {
  createId,
  type FenceRun,
  type FencingJob,
  type TakeoffAssignment,
  type TakeoffItem,
  type QuantityOrigin,
} from "./domain.ts";
import { measureSourceArea, measureSourcePerimeter } from "./sourceAreaMeasurement.ts";
import { calculatePolylineDistanceM, calculateRunLengths } from "./tracing.ts";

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
  reason: string | null;
  itemId: string | null;
};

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

function sourceCalibrationIssue(
  job: FencingJob,
  sheet: number,
  sourceRef?: { documentId: string; sourceSha256: string } | null,
  sourceReady = false,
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
  const revision = sourceDrawingRevisionContext(job);
  if (revision.issue) return revision.issue;
  const calibration = getCalibrationForSheet(job.calibrations, sheet);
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
  return sourceCalibrationIssue(job, annotation.sheet, undefined, sourceReady);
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

  for (const run of job.runs) {
    const authorityIssue = sourceCalibrationIssue(job, run.sheet, run.sourceRef ?? null, options.sourceReady) ?? linkedGateIssue(job, run);
    let quantity: number | null = null;
    let reason = authorityIssue;
    if (!authorityIssue) {
      const calibration = getCalibrationForSheet(job.calibrations, run.sheet);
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
      quantity: quantity !== null && Number.isFinite(quantity) ? quantity : null,
      reason: reason ?? (quantity !== null && Number.isFinite(quantity) ? null : "This run has no measured length."),
      itemId: itemFor("run", run.id),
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
  if (annotation.kind === "marker") {
    // A marker is one placed point. It counts only when placed on verified source coordinates.
    const issue = annotationSourceIssue(job, annotation, sourceReady);
    const verified = !issue && annotation.coordinateSpace === "source-page-v1" && annotation.sourceSha256 !== null;
    return [{
      entityType: "marker", entityId: annotation.id, label: annotation.label || "Marker", sheet: annotation.sheet,
      kind: "count", unit: "ea", quantityOrigin: recordedOrigin(annotation),
      quantity: verified ? 1 : null,
      reason: verified ? null : issue ?? "This marker was placed before its drawing's coordinates were verified.",
      itemId: itemFor("marker", annotation.id),
    }];
  }
  if (annotation.kind === "area") {
    const result = measureSourceArea(job, annotation, sourceReady);
    const edge = measureSourcePerimeter(job, annotation, sourceReady);
    const name = annotation.label || "Area";
    return [
      {
        entityType: "area", entityId: annotation.id, label: name, sheet: annotation.sheet,
        kind: "area", unit: "m²", quantityOrigin: recordedOrigin(annotation),
        quantity: result.value, reason: result.value === null ? result.reason : null,
        itemId: itemFor("area", annotation.id),
      },
      {
        entityType: "perimeter", entityId: annotation.id, label: `${name} perimeter`, sheet: annotation.sheet,
        kind: "length", unit: "m", quantityOrigin: recordedOrigin(annotation),
        quantity: edge.value, reason: edge.value === null ? edge.reason : null,
        itemId: itemFor("perimeter", annotation.id),
      },
    ];
  }
  // A sketch trace: recompute from its points on the sheet's locked calibration.
  const base = {
    entityType: "sketch" as const, entityId: annotation.id, label: annotation.label || "Manual trace",
    sheet: annotation.sheet, kind: "length" as const, unit: "m" as const, itemId: itemFor("sketch", annotation.id),
    quantityOrigin: recordedOrigin(annotation),
  };
  const authorityIssue = annotationSourceIssue(job, annotation, sourceReady);
  if (authorityIssue) return [{ ...base, quantity: null, reason: authorityIssue }];
  const calibration = getCalibrationForSheet(job.calibrations, annotation.sheet);
  if (!calibration) return [{ ...base, quantity: null, reason: "Lock a calibration for this sheet to measure the trace." }];
  try {
    return [{ ...base, quantity: calculatePolylineDistanceM(annotation.points, calibration), reason: null }];
  } catch (error) {
    return [{ ...base, quantity: null, reason: reasonFrom(error, "This trace cannot be measured yet.") }];
  }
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
};

export type TakeoffTotals = {
  items: ItemTotal[];
  /** Counted measurements not yet given an item, so nothing is hidden. */
  unassigned: TakeoffMeasurement[];
  /** Assigned measurements that cannot be counted yet, each with its reason. */
  uncounted: TakeoffMeasurement[];
};

export function computeTakeoffTotals(job: FencingJob, measurements: readonly TakeoffMeasurement[]): TakeoffTotals {
  const items = job.takeoffItems ?? [];
  const known = new Set(items.map((item) => item.id));
  const byItem = new Map<string, TakeoffMeasurement[]>();
  const unassigned: TakeoffMeasurement[] = [];
  const uncounted: TakeoffMeasurement[] = [];

  for (const measurement of measurements) {
    if (!measurement.itemId || !known.has(measurement.itemId)) {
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
    for (const member of members) {
      if (member.quantity === null) {
        uncountedCount += 1;
        continue;
      }
      quantity += member.quantity;
      const row = sheets.get(member.sheet) ?? { sheet: member.sheet, quantity: 0, measurements: 0 };
      row.quantity += member.quantity;
      row.measurements += 1;
      sheets.set(member.sheet, row);
    }
    const withAllowance = quantity * (1 + item.wastePercent / 100);
    return {
      item,
      unit: unitOf(item.kind),
      quantity,
      orderQuantity: item.kind === "count" ? Math.ceil(withAllowance - 1e-9) : withAllowance,
      bySheet: [...sheets.values()].sort((a, b) => a.sheet - b.sheet),
      measurements: members.length,
      uncounted: uncountedCount,
    };
  });
  return { items: totals, unassigned, uncounted };
}

// ---- pure edits (each returns new arrays; the store applies them) ---------------

export type TakeoffItemDraft = { name: string; kind: MeasurementKind; wastePercent?: number; note?: string };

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
    note: (draft.note ?? "").slice(0, 500),
  };
  return { items: [...items, item], item };
}

export function updateTakeoffItem(
  items: readonly TakeoffItem[],
  assignments: readonly TakeoffAssignment[],
  id: string,
  patch: Partial<Pick<TakeoffItem, "name" | "kind" | "wastePercent" | "note">>,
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

function csvCell(value: unknown): string {
  let text = String(value ?? "");
  // A name is user text; a leading = + - @ would be a formula in a spreadsheet.
  if (/^[\s]*[=+@'-]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

/** One row per item per sheet, plus an item total and the unassigned remainder. */
export function takeoffItemsCsv(totals: TakeoffTotals, drawingName: string): string {
  const rows: unknown[][] = [
    ["Drawing", "Item", "Measures", "Unit", "Sheet", "Measurements", "Quantity", "WastePercent", "OrderQuantity", "Uncounted"],
  ];
  const round = (n: number) => Math.round(n * 1000) / 1000;
  for (const total of totals.items) {
    for (const row of total.bySheet) {
      rows.push([drawingName, total.item.name, total.item.kind, total.unit, row.sheet + 1, row.measurements, round(row.quantity), "", "", ""]);
    }
    rows.push([
      drawingName, total.item.name, total.item.kind, total.unit, "all", total.measurements - total.uncounted,
      round(total.quantity), total.item.wastePercent, round(total.orderQuantity), total.uncounted,
    ]);
  }
  for (const measurement of totals.unassigned) {
    rows.push([
      drawingName, "(unassigned)", measurement.kind, measurement.unit, measurement.sheet + 1, 1,
      measurement.quantity === null ? "" : round(measurement.quantity), "", "", measurement.quantity === null ? 1 : 0,
    ]);
  }
  return "﻿" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export type TakeoffCsvSourceReference = {
  entityType: MeasurementEntityType;
  entityId: string;
  sheet: number;
  region: { x: number; y: number; width: number; height: number };
};

export type TakeoffEvidenceCsvOptions = {
  measurements: readonly TakeoffMeasurement[];
  sourceLinks: ReadonlyMap<string, TakeoffCsvSourceReference>;
  relatedParts?: ReadonlyMap<string, { ids: readonly string[]; status: string }>;
};

export const TAKEOFF_EVIDENCE_CSV_FILENAME = "takeoff-evidence.csv";

/**
 * Reconciliation export with unchanged aggregate values and a separate row for
 * every measurement. A source region is included only when the live resolver
 * supplied a matching entity and sheet; no model-part identity is inferred.
 */
export function takeoffEvidenceCsv(
  totals: TakeoffTotals,
  evidence: TakeoffEvidenceCsvOptions,
): string {
  // Keep this exported artifact independent of customer filenames and project
  // names. A generic label retains the column's meaning without disclosing the
  // active source identity in a downloaded file.
  const drawingLabel = "Active drawing";
  const rows: unknown[][] = [[
    "Record type", "Drawing", "Item", "Measurement", "Entity type", "Entity ID", "Unit", "Sheet",
    "Measurement count", "Quantity", "Waste percent", "Order quantity", "Uncounted", "Evidence status",
    "Source page", "Source region", "Related part ID", "Related part status", "Review reason", "Rounding rule", "Quantity origin",
  ]];
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const aggregateRounding = "Totals round to 0.001 after aggregation; count order quantities round up after waste.";

  for (const total of totals.items) {
    for (const sheet of total.bySheet) {
      rows.push([
        "item-sheet", drawingLabel, total.item.name, "", "", "", total.unit, sheet.sheet + 1,
        sheet.measurements, round(sheet.quantity), "", "", "", "summary only", "", "", "", "not applicable", "", aggregateRounding, "",
      ]);
    }
    rows.push([
      "item-total", drawingLabel, total.item.name, "", "", "", total.unit, "all", total.measurements - total.uncounted,
      round(total.quantity), total.item.wastePercent, round(total.orderQuantity), total.uncounted,
      "summary only", "", "", "", "not applicable", "", aggregateRounding,
      "",
    ]);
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
      "",
    ]);
  }

  const itemNames = new Map(totals.items.map((total) => [total.item.id, total.item.name]));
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
    rows.push([
      "measurement", drawingLabel, item ?? "(unassigned)", measurement.label, measurement.entityType, measurement.entityId,
      measurement.unit, measurement.sheet + 1, 1, measurement.quantity ?? "", "", "", measurement.quantity === null ? 1 : 0,
      source ? "source region verified for current revision" : "source reference unavailable",
      source ? source.sheet + 1 : "", source ? JSON.stringify(source.region) : "", related?.ids.join("; ") ?? "",
      related?.status ?? "no verified model-part association", reviewReason,
      "Full calculated precision; summary rows round to 0.001 after aggregation.",
      measurement.quantityOrigin ?? "unrecorded",
    ]);
  }

  return "﻿" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
