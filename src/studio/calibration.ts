import { z } from "zod";
import { axisLockOffer, solveAxisScales } from "./calibrationAxes.ts";
import {
  measurementZoneBindingSchema,
  scaleZoneSchema,
  type MeasurementZoneBinding,
  type ScaleZone,
  type ScaleZoneBox,
} from "./scaleZones.ts";

export type { MeasurementZoneBinding, ScaleZone, ScaleZoneBox };

const finiteNumber = z.number().finite();

export const calibrationPointSchema = z.object({
  x: finiteNumber,
  y: finiteNumber,
});

/** Affine document-to-canvas transform: x'=ax+cy+e, y'=bx+dy+f. */
export const documentToCanvasTransformSchema = z.object({
  a: finiteNumber,
  b: finiteNumber,
  c: finiteNumber,
  d: finiteNumber,
  e: finiteNumber,
  f: finiteNumber,
}).superRefine((transform, context) => {
  if (Math.abs(transform.a * transform.d - transform.b * transform.c) <= Number.EPSILON) {
    context.addIssue({ code: "custom", message: "Document-to-canvas transform must be invertible." });
  }
});

export const IDENTITY_DOCUMENT_TO_CANVAS = Object.freeze({
  a: 1,
  b: 0,
  c: 0,
  d: 1,
  e: 0,
  f: 0,
});

export const calibrationInputUnitSchema = z.enum(["m", "cm", "mm", "ft", "in"]);
export const calibrationCandidateSourceSchema = z.enum(["declared", "inferred", "manual"]);

export const calibrationInputDistanceSchema = z.object({
  value: z.number().positive().finite(),
  unit: calibrationInputUnitSchema,
});

export const calibrationProvenanceSchema = z.object({
  method: z.string().min(1).max(120),
  evidence: z.string().min(1).max(1000),
  documentId: z.string().min(1).nullable(),
  /** Optional only for preserved legacy records; new imported-source candidates bind this hash. */
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/).nullable().optional(),
});

export const calibrationCandidateSchema = z.object({
  id: z.string().min(1),
  /** Quarter-turn frame in which the candidate's points and scale were recorded. */
  pageRotationDeg: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0),
  source: calibrationCandidateSourceSchema,
  metresPerUnit: z.number().positive().finite(),
  confidence: z.number().min(0).max(1),
  inputDistance: calibrationInputDistanceSchema.nullable(),
  knownDistanceM: z.number().positive().finite().nullable(),
  points: z.tuple([calibrationPointSchema, calibrationPointSchema]).nullable(),
  provenance: calibrationProvenanceSchema,
}).superRefine((candidate, context) => {
  if (candidate.source === "manual" && (!candidate.inputDistance || !candidate.points || !candidate.knownDistanceM)) {
    context.addIssue({ code: "custom", message: "Manual candidates require two points and a known input distance." });
  }
  if (candidate.inputDistance && candidate.knownDistanceM !== null) {
    const converted = convertDistanceToMetres(candidate.inputDistance.value, candidate.inputDistance.unit);
    if (!nearlyEqual(converted, candidate.knownDistanceM)) {
      context.addIssue({ code: "custom", message: "Known distance must equal the input distance converted to metres." });
    }
  }
  if (candidate.points && pointsCoincide(candidate.points)) {
    context.addIssue({ code: "custom", message: "Calibration points must be distinct." });
  }
});

export const calibrationConflictSchema = z.object({
  candidateIds: z.array(z.string().min(1)).min(2),
  maxRelativeDifference: z.number().positive().finite(),
}).nullable();

export const calibrationSchema = z.object({
  sheet: z.number().int().nonnegative(),
  /** User-selected quarter-turn view offset. Source bytes are immutable. */
  pageRotationDeg: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0),
  /** Absence identifies preserved pre-IW005 procedural coordinates. */
  coordinateSpace: z.enum(["legacy-procedural-v0", "source-page-v1"]).optional(),
  metresPerUnit: z.number().positive().finite(),
  source: z.enum(["unverified", "declared", "inferred", "manual"]),
  confidence: z.number().min(0).max(1),
  locked: z.boolean(),
  knownDistanceM: z.number().positive().finite().nullable(),
  points: z.tuple([calibrationPointSchema, calibrationPointSchema]).nullable(),
  transform: documentToCanvasTransformSchema.default(() => ({ ...IDENTITY_DOCUMENT_TO_CANVAS })),
  inputDistance: calibrationInputDistanceSchema.nullable().default(null),
  candidates: z.array(calibrationCandidateSchema).default([]),
  selectedCandidateId: z.string().min(1).nullable().default(null),
  conflict: calibrationConflictSchema.default(null),
  /**
   * T-02: a sheet stretched across or down (a scan) measured with one scale per page axis, metres per unit across (x) and
   * down (y), solved from two references that conflicted, first of them the selected candidate. Present only on a locked
   * calibration the person chose this for; absent means one scale, metresPerUnit, both ways.
   */
  axisScales: z.object({
    x: z.number().positive().finite(),
    y: z.number().positive().finite(),
    candidateIds: z.tuple([z.string().min(1), z.string().min(1)]),
  }).strict().optional(),
  /** Incremented whenever per-view scale zones or sheet scale evidence change (#249). */
  calibrationRevision: z.number().int().positive().optional(),
  /** Per-view scale zones and Not-To-Scale (NTS) regions on this sheet (#249). */
  scaleZones: z.array(scaleZoneSchema).max(200).optional(),
  /** Audit bindings linking sheet measurements to the calibrated scale zone and revision they used. */
  measurementZoneBindings: z.array(measurementZoneBindingSchema).max(20000).optional(),
}).superRefine((calibration, context) => {
  const ids = calibration.candidates.map((candidate) => candidate.id);
  if (new Set(ids).size !== ids.length) {
    context.addIssue({ code: "custom", path: ["candidates"], message: "Calibration candidate IDs must be unique." });
  }
  if (calibration.selectedCandidateId && !ids.includes(calibration.selectedCandidateId)) {
    context.addIssue({ code: "custom", path: ["selectedCandidateId"], message: "Selected calibration candidate does not exist." });
  }
  const selectedCandidate = calibration.candidates.find((candidate) => candidate.id === calibration.selectedCandidateId);
  if (selectedCandidate && selectedCandidate.pageRotationDeg !== calibration.pageRotationDeg) {
    context.addIssue({ code: "custom", path: ["selectedCandidateId"], message: "The selected calibration candidate belongs to a different page orientation." });
  }
  if (calibration.conflict && calibration.conflict.candidateIds.some((id) => !ids.includes(id))) {
    context.addIssue({ code: "custom", path: ["conflict"], message: "Conflict references an unknown candidate." });
  }
  if (calibration.points && pointsCoincide(calibration.points)) {
    context.addIssue({ code: "custom", path: ["points"], message: "Calibration points must be distinct." });
  }
  if (calibration.axisScales) {
    const [firstId, secondId] = calibration.axisScales.candidateIds;
    const pair = [firstId, secondId].map((id) => calibration.candidates.find((candidate) => candidate.id === id));
    if (!calibration.locked) {
      context.addIssue({ code: "custom", path: ["axisScales"], message: "Separate scales across and down belong only to a locked calibration." });
    }
    if (firstId === secondId || pair.some((candidate) => !candidate?.points || candidate.knownDistanceM === null)) {
      context.addIssue({ code: "custom", path: ["axisScales"], message: "Separate scales need two different references, each measured between two points." });
    }
    if (calibration.selectedCandidateId !== firstId) {
      context.addIssue({ code: "custom", path: ["axisScales"], message: "The first reference of separate scales must be the selected candidate." });
    }
    if (pair.some((candidate) => candidate && candidate.pageRotationDeg !== calibration.pageRotationDeg)) {
      context.addIssue({ code: "custom", path: ["axisScales"], message: "Both references of separate scales must belong to this page orientation." });
    }
  }
  if (calibration.locked) {
    if (calibration.source === "unverified" || calibration.confidence <= 0) {
      context.addIssue({ code: "custom", message: "A locked calibration must be verified and have positive confidence." });
    }
    if (calibration.conflict) {
      context.addIssue({ code: "custom", message: "A calibration with an unresolved conflict cannot be locked." });
    }
    if (!calibration.selectedCandidateId) {
      context.addIssue({ code: "custom", message: "A locked calibration must identify its selected candidate." });
    }
  }
  if (calibration.scaleZones?.length) {
    const zoneIds = new Set<string>();
    for (let index = 0; index < calibration.scaleZones.length; index += 1) {
      const zone = calibration.scaleZones[index]!;
      if (zoneIds.has(zone.id)) {
        context.addIssue({ code: "custom", path: ["scaleZones", index, "id"], message: `Duplicate scale zone ID: ${zone.id}.` });
      }
      zoneIds.add(zone.id);
      if (zone.sheet !== calibration.sheet) {
        context.addIssue({ code: "custom", path: ["scaleZones", index, "sheet"], message: `Scale zone ${zone.label} must belong to sheet ${calibration.sheet}.` });
      }
      if (zone.pageRotationDeg !== calibration.pageRotationDeg) {
        context.addIssue({ code: "custom", path: ["scaleZones", index, "pageRotationDeg"], message: `Scale zone ${zone.label} must match the active page orientation (${calibration.pageRotationDeg}°).` });
      }
    }
  }
});

export type CalibrationPoint = z.infer<typeof calibrationPointSchema>;
export type DocumentToCanvasTransform = z.infer<typeof documentToCanvasTransformSchema>;
export type CalibrationInputUnit = z.infer<typeof calibrationInputUnitSchema>;
export type CalibrationInputDistance = z.infer<typeof calibrationInputDistanceSchema>;
export type CalibrationCandidate = z.infer<typeof calibrationCandidateSchema>;
export type Calibration = z.infer<typeof calibrationSchema>;

export function isSourcePageCalibration(calibration: Pick<Calibration,"coordinateSpace"> | null | undefined): boolean {
  return calibration?.coordinateSpace === "source-page-v1";
}

const METRES_PER_UNIT: Record<CalibrationInputUnit, number> = {
  m: 1,
  cm: 0.01,
  mm: 0.001,
  ft: 0.3048,
  in: 0.0254,
};

export function convertDistanceToMetres(value: number, unit: CalibrationInputUnit): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error("Calibration distance must be a positive finite number.");
  return value * METRES_PER_UNIT[unit];
}

export function documentPointToCanvas(point: CalibrationPoint, transform: DocumentToCanvasTransform): CalibrationPoint {
  return {
    x: transform.a * point.x + transform.c * point.y + transform.e,
    y: transform.b * point.x + transform.d * point.y + transform.f,
  };
}

export function canvasPointToDocument(point: CalibrationPoint, transform: DocumentToCanvasTransform): CalibrationPoint {
  const determinant = transform.a * transform.d - transform.b * transform.c;
  if (!Number.isFinite(determinant) || Math.abs(determinant) <= Number.EPSILON) {
    throw new Error("Document-to-canvas transform must be invertible.");
  }
  const translatedX = point.x - transform.e;
  const translatedY = point.y - transform.f;
  return {
    x: (transform.d * translatedX - transform.c * translatedY) / determinant,
    y: (-transform.b * translatedX + transform.a * translatedY) / determinant,
  };
}

type ScaleSource = Pick<Calibration, "metresPerUnit"> & Partial<Pick<Calibration, "axisScales">>;

/** T-02: metres per unit across (x) and down (y) the page: both the one scale, or the two of a stretched sheet. */
export function axisScalesOf(calibration: ScaleSource): { x: number; y: number } {
  return calibration.axisScales ? { x: calibration.axisScales.x, y: calibration.axisScales.y } : { x: calibration.metresPerUnit, y: calibration.metresPerUnit };
}

/** The real length between two points in page units, with one scale or with the scale of each axis. */
export function documentLengthM(first: CalibrationPoint, second: CalibrationPoint, calibration: ScaleSource): number {
  const dx = second.x - first.x, dy = second.y - first.y;
  if (!calibration.axisScales) return Math.hypot(dx, dy) * calibration.metresPerUnit;
  return Math.hypot(dx * calibration.axisScales.x, dy * calibration.axisScales.y);
}

/** The real area of a page area in square page units: times the scale squared, or times the scale across and down. */
export function areaM2(pageArea: number, calibration: ScaleSource): number {
  if (!calibration.axisScales) return pageArea * calibration.metresPerUnit * calibration.metresPerUnit;
  return pageArea * calibration.axisScales.x * calibration.axisScales.y;
}

export function measureCanvasDistanceM(
  first: CalibrationPoint,
  second: CalibrationPoint,
  calibration: Pick<Calibration, "sheet" | "metresPerUnit" | "transform"> & Partial<Pick<Calibration, "axisScales">>,
  sheet = calibration.sheet,
): number {
  if (calibration.sheet !== sheet) {
    throw new Error(`Calibration for sheet ${calibration.sheet} cannot measure sheet ${sheet}.`);
  }
  const documentFirst = canvasPointToDocument(first, calibration.transform);
  const documentSecond = canvasPointToDocument(second, calibration.transform);
  if (calibration.axisScales) return documentLengthM(documentFirst, documentSecond, calibration);
  return pointDistance(documentFirst, documentSecond) * calibration.metresPerUnit;
}

/**
 * Fail-closed check for a locked calibration used to produce verified quantities.
 * The selected evidence must belong to the active source revision and its stored
 * scale fields and transformed reference distance must still agree.
 */
export function sourceBoundCalibrationIssue(
  calibration: Calibration | null | undefined,
  expected: { sheet: number; documentId: string; sourceSha256: string },
): string | null {
  if (calibration?.conflict) {
    // T-02: when the two conflicting references could be one scale across and one down, say that this is a choice too.
    const offer = axisLockOffer(calibration);
    return offer && "x" in offer
      ? "Calibration candidates conflict; select one explicitly, or lock separate scales across and down for a stretched scan, before measuring."
      : "Calibration candidates conflict; select one explicitly before measuring.";
  }
  const candidate = calibration?.candidates.find((entry) => entry.id === calibration.selectedCandidateId);
  if (!calibration?.locked || calibration.coordinateSpace !== "source-page-v1" || !candidate) {
    return "Lock a calibration tied to the active source drawing and sheet.";
  }
  if (
    candidate.pageRotationDeg !== calibration.pageRotationDeg
  ) {
    return "The selected calibration evidence belongs to a different page orientation.";
  }
  if (
    calibration.sheet !== expected.sheet ||
    candidate.provenance.documentId !== expected.documentId ||
    candidate.provenance.sourceSha256 !== expected.sourceSha256
  ) {
    return "Lock a source-bound calibration tied to the active source drawing before using this measurement.";
  }
  if (candidate.source === "inferred" || candidate.confidence <= 0 || calibration.source !== candidate.source) {
    return "Lock a reviewed, non-inferred source-bound calibration for this sheet.";
  }
  if (
    candidate.metresPerUnit !== calibration.metresPerUnit ||
    candidate.knownDistanceM !== calibration.knownDistanceM ||
    JSON.stringify(candidate.points) !== JSON.stringify(calibration.points) ||
    JSON.stringify(candidate.inputDistance) !== JSON.stringify(calibration.inputDistance)
  ) {
    return "The scale no longer matches its reviewed candidate.";
  }
  if (calibration.axisScales) {
    const axisIssue = axisScalesIssue(calibration, candidate, expected);
    if (axisIssue) return axisIssue;
  }
  if (candidate.points && candidate.knownDistanceM !== null) {
    try {
      const distance = measureCanvasDistanceM(candidate.points[0], candidate.points[1], calibration, expected.sheet);
      // Two scales are solved from two references, so the reference checks to solving precision rather than to the last bit.
      const tolerance = calibration.axisScales ? 1e-9 : Number.EPSILON * 32;
      if (!Number.isFinite(distance) || Math.abs(distance - candidate.knownDistanceM) > tolerance * Math.max(distance, candidate.knownDistanceM)) {
        return "The calibration transform no longer matches its reviewed distance.";
      }
    } catch {
      return "The calibration transform no longer matches its reviewed distance.";
    }
  } else if (
    calibration.transform.a !== IDENTITY_DOCUMENT_TO_CANVAS.a ||
    calibration.transform.b !== IDENTITY_DOCUMENT_TO_CANVAS.b ||
    calibration.transform.c !== IDENTITY_DOCUMENT_TO_CANVAS.c ||
    calibration.transform.d !== IDENTITY_DOCUMENT_TO_CANVAS.d ||
    calibration.transform.e !== IDENTITY_DOCUMENT_TO_CANVAS.e ||
    calibration.transform.f !== IDENTITY_DOCUMENT_TO_CANVAS.f
  ) {
    // source-page-v1 coordinates are the source page's own intrinsic units.
    // Scale-only evidence has no point pair with which to check any affine map,
    // so only its canonical identity page mapping can safely produce quantities.
    return "The calibration transform has no reviewed two-point evidence and must remain the source-page identity.";
  }
  return null;
}

/** T-02: the second reference of separate scales is checked like the first, and both scales are solved again from the two. */
function axisScalesIssue(calibration: Calibration, first: CalibrationCandidate, expected: { sheet: number; documentId: string; sourceSha256: string }): string | null {
  const axes = calibration.axisScales!;
  const second = calibration.candidates.find((entry) => entry.id === axes.candidateIds[1]);
  if (axes.candidateIds[0] !== first.id || !second || !second.points || second.knownDistanceM === null) {
    return "The separate scales no longer match their two references.";
  }
  if (second.pageRotationDeg !== calibration.pageRotationDeg || second.provenance.documentId !== expected.documentId
    || second.provenance.sourceSha256 !== expected.sourceSha256 || second.source === "inferred" || second.confidence <= 0) {
    return "Lock separate scales only when both references come from the active source drawing and sheet.";
  }
  try {
    const solved = solveAxisScales(first, second, calibration.transform);
    const same = (left: number, right: number) => Math.abs(left - right) <= 1e-9 * Math.max(left, right);
    if (!same(solved.x, axes.x) || !same(solved.y, axes.y)) return "The separate scales no longer match their two references.";
    const distance = measureCanvasDistanceM(second.points[0], second.points[1], calibration, expected.sheet);
    if (!same(distance, second.knownDistanceM)) return "The separate scales no longer match their two references.";
  } catch {
    return "The separate scales no longer match their two references.";
  }
  return null;
}

export function getCalibrationForSheet(calibrations: readonly Calibration[], sheet: number): Calibration | null {
  if (!Number.isInteger(sheet) || sheet < 0) throw new Error("Sheet must be a non-negative integer.");
  const matches = calibrations.filter((calibration) => calibration.sheet === sheet);
  if (matches.length > 1) throw new Error(`Duplicate calibrations found for sheet ${sheet}.`);
  return matches[0] ?? null;
}

export type TwoPointCandidateInput = {
  id: string;
  pageRotationDeg?: Calibration["pageRotationDeg"];
  source: CalibrationCandidate["source"];
  points: [CalibrationPoint, CalibrationPoint];
  distance: CalibrationInputDistance;
  transform: DocumentToCanvasTransform;
  confidence: number;
  provenance: CalibrationCandidate["provenance"];
};

export type ScaleCandidateInput = {
  id: string;
  pageRotationDeg?: Calibration["pageRotationDeg"];
  source: "declared" | "inferred";
  metresPerUnit: number;
  confidence: number;
  provenance: CalibrationCandidate["provenance"];
};

/** Creates a scale candidate read from document metadata or inferred by an engine. */
export function createScaleCalibrationCandidate(input: ScaleCandidateInput): CalibrationCandidate {
  return calibrationCandidateSchema.parse({
    ...input,
    inputDistance: null,
    knownDistanceM: null,
    points: null,
  });
}

/** Points are canvas-space; the inverse page transform makes the scale independent of zoom/pan. */
export function createTwoPointCalibrationCandidate(input: TwoPointCandidateInput): CalibrationCandidate {
  const documentFirst = canvasPointToDocument(input.points[0], input.transform);
  const documentSecond = canvasPointToDocument(input.points[1], input.transform);
  const documentDistance = pointDistance(documentFirst, documentSecond);
  if (documentDistance <= Number.EPSILON) throw new Error("Calibration points must be distinct in document space.");
  const knownDistanceM = convertDistanceToMetres(input.distance.value, input.distance.unit);
  return calibrationCandidateSchema.parse({
    id: input.id,
    pageRotationDeg: input.pageRotationDeg ?? 0,
    source: input.source,
    metresPerUnit: knownDistanceM / documentDistance,
    confidence: input.confidence,
    inputDistance: input.distance,
    knownDistanceM,
    points: input.points,
    provenance: input.provenance,
  });
}

const SOURCE_PRIORITY: Record<CalibrationCandidate["source"], number> = { manual: 3, declared: 2, inferred: 1 };

function rankCandidates(candidates: readonly CalibrationCandidate[]): CalibrationCandidate[] {
  return [...candidates].sort((left, right) =>
    SOURCE_PRIORITY[right.source] - SOURCE_PRIORITY[left.source]
    || right.confidence - left.confidence
    || left.id.localeCompare(right.id),
  );
}

export type CalibrationReconciliation = {
  selectedCandidateId: string | null;
  conflict: z.infer<typeof calibrationConflictSchema>;
};

/** A conflict is any pair whose relative scale difference exceeds the declared tolerance. */
export function reconcileCalibrationCandidates(
  candidates: readonly CalibrationCandidate[],
  explicitCandidateId: string | null = null,
  relativeTolerance = 0.005,
): CalibrationReconciliation {
  if (!Number.isFinite(relativeTolerance) || relativeTolerance < 0) throw new Error("Conflict tolerance must be non-negative.");
  const valid = z.array(calibrationCandidateSchema).parse(candidates);
  const chosen = explicitCandidateId ? valid.find((candidate) => candidate.id === explicitCandidateId) : undefined;
  if (explicitCandidateId && !chosen) throw new Error(`Unknown calibration candidate: ${explicitCandidateId}`);
  if (valid.length === 0) return { selectedCandidateId: null, conflict: null };

  let maximumDifference = 0;
  const conflictingIds = new Set<string>();
  for (let leftIndex = 0; leftIndex < valid.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < valid.length; rightIndex += 1) {
      const left = valid[leftIndex];
      const right = valid[rightIndex];
      const difference = Math.abs(left.metresPerUnit - right.metresPerUnit) / Math.max(left.metresPerUnit, right.metresPerUnit);
      if (difference > relativeTolerance) {
        maximumDifference = Math.max(maximumDifference, difference);
        conflictingIds.add(left.id);
        conflictingIds.add(right.id);
      }
    }
  }

  if (conflictingIds.size > 0 && !chosen) {
    return {
      selectedCandidateId: null,
      conflict: {
        candidateIds: [...conflictingIds].sort(),
        maxRelativeDifference: maximumDifference,
      },
    };
  }
  return { selectedCandidateId: chosen?.id ?? rankCandidates(valid)[0].id, conflict: null };
}

/** A calibration with the separate scales of an earlier lock removed: they belong only to the lock that chose them. */
export function withoutAxisScales<T extends { axisScales?: unknown }>(calibration: T): Omit<T, "axisScales"> {
  const { axisScales: _ignored, ...rest } = calibration;
  return rest;
}

export function lockCalibration(calibration: Calibration, explicitCandidateId: string | null = null): Calibration {
  const parsed = calibrationSchema.parse({ ...withoutAxisScales(calibration), locked: false });
  const reconciliation = reconcileCalibrationCandidates(parsed.candidates, explicitCandidateId ?? parsed.selectedCandidateId);
  if (reconciliation.conflict || !reconciliation.selectedCandidateId) {
    throw new Error(reconciliation.conflict
      ? "Calibration candidates conflict; select one explicitly before locking."
      : "At least one calibration candidate is required before locking.");
  }
  const selected = parsed.candidates.find((candidate) => candidate.id === reconciliation.selectedCandidateId)!;
  return calibrationSchema.parse({
    ...parsed,
    metresPerUnit: selected.metresPerUnit,
    source: selected.source,
    confidence: selected.confidence,
    knownDistanceM: selected.knownDistanceM,
    points: selected.points,
    inputDistance: selected.inputDistance,
    selectedCandidateId: selected.id,
    conflict: null,
    locked: true,
  });
}

export function unlockCalibration(calibration: Calibration): Calibration {
  return calibrationSchema.parse({ ...withoutAxisScales(calibration), locked: false });
}

/**
 * T-02: lock a stretched sheet with one scale across and one down, solved from the two references that conflict. This is
 * only ever the person's explicit choice, and only for the two references that conflict; otherwise it is refused.
 */
export function lockCalibrationAxes(calibration: Calibration, candidateIds: readonly [string, string]): Calibration {
  const parsed = calibrationSchema.parse({ ...withoutAxisScales(calibration), locked: false });
  const reconciliation = reconcileCalibrationCandidates(parsed.candidates);
  const conflicting = [...(reconciliation.conflict?.candidateIds ?? [])].sort();
  if (conflicting.length !== 2 || JSON.stringify(conflicting) !== JSON.stringify([...candidateIds].sort())) {
    throw new Error("Separate scales across and down are only for two references that conflict with each other.");
  }
  const [first, second] = candidateIds.map((id) => parsed.candidates.find((candidate) => candidate.id === id)!);
  if (first.pageRotationDeg !== parsed.pageRotationDeg || second.pageRotationDeg !== parsed.pageRotationDeg) {
    throw new Error("Both references must be picked with the page turned the same way as now.");
  }
  const solved = solveAxisScales(first, second, parsed.transform);
  return calibrationSchema.parse({
    ...parsed,
    metresPerUnit: first.metresPerUnit,
    source: first.source,
    confidence: Math.min(first.confidence, second.confidence),
    knownDistanceM: first.knownDistanceM,
    points: first.points,
    inputDistance: first.inputDistance,
    selectedCandidateId: first.id,
    conflict: null,
    locked: true,
    axisScales: { x: solved.x, y: solved.y, candidateIds: [first.id, second.id] },
  });
}

export function createUnverifiedCalibration(sheet: number, transform: DocumentToCanvasTransform = IDENTITY_DOCUMENT_TO_CANVAS): Calibration {
  return calibrationSchema.parse({
    sheet,
    pageRotationDeg: 0,
    metresPerUnit: 1,
    source: "unverified",
    confidence: 0,
    locked: false,
    knownDistanceM: null,
    points: null,
    transform,
    inputDistance: null,
    candidates: [],
    selectedCandidateId: null,
    conflict: null,
  });
}

export function rotatePageRotationDeg(
  current: Calibration["pageRotationDeg"],
  direction: "clockwise" | "counterclockwise",
): Calibration["pageRotationDeg"] {
  const delta = direction === "clockwise" ? 90 : -90;
  return (((current + delta) % 360 + 360) % 360) as Calibration["pageRotationDeg"];
}

function pointDistance(first: CalibrationPoint, second: CalibrationPoint): number {
  return Math.hypot(second.x - first.x, second.y - first.y);
}

function pointsCoincide(points: [CalibrationPoint, CalibrationPoint]): boolean {
  return pointDistance(points[0], points[1]) <= Number.EPSILON;
}

function nearlyEqual(left: number, right: number): boolean {
  return Math.abs(left - right) <= Math.max(1, Math.abs(left), Math.abs(right)) * 1e-12;
}
