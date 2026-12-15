import { axisScalesOf, calibrationSchema, canvasPointToDocument, sourceBoundCalibrationIssue } from "./calibration.ts";
import { sourceDrawingRevisionContext } from "./calibrationRevision.ts";
import { sourceAnnotationSchema, type FencingJob, type SourceAreaMeasurement } from "./domain.ts";
import { calibratedZoneForEntity, zoneBoundCalibrationIssue, zoneEffectiveCalibration } from "./tracing.ts";

type Point = { x: number; y: number };
type SourceAnnotation = NonNullable<FencingJob["annotations"]>[number];
/**
 * What an area's quantity is. plan: the net plan (projected) area, which is the floor area of a room. sloped-surface: a roof plane's true surface, its plan area
 * over the cosine of its pitch. not-established: nothing could be measured, or a roof plane has no current pitch evidence, so its plan area is shown but is not
 * the quantity.
 */
export type SourceAreaBasis = "plan" | "sloped-surface" | "not-established";
export type SourceAreaQuantity = {
  value: number | null;
  projectedAreaM2: number | null;
  unit: "m²";
  formula: string;
  reason: string | null;
  basis: SourceAreaBasis;
  /** The pitch a sloped surface rests on; null otherwise. */
  pitchDegrees: number | null;
};

const equalPoint = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

function side(a: Point, b: Point, c: Point): number {
  const left = (b.x - a.x) * (c.y - a.y), right = (b.y - a.y) * (c.x - a.x);
  const tolerance = Number.EPSILON * 16 * Math.max(Math.abs(left), Math.abs(right));
  return Math.abs(left - right) <= tolerance ? 0 : Math.sign(left - right);
}

function onSegment(a: Point, b: Point, p: Point): boolean {
  return side(a, b, p) === 0 && p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x)
    && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y);
}

function intersects(a: Point, b: Point, c: Point, d: Point): boolean {
  const ac = side(a, b, c), ad = side(a, b, d), ca = side(c, d, a), cb = side(c, d, b);
  return (ac * ad < 0 && ca * cb < 0) || onSegment(a, b, c) || onSegment(a, b, d)
    || onSegment(c, d, a) || onSegment(c, d, b);
}

/** A scale written into a formula: 12 significant digits, so 0.103 does not read 0.10300000000000001. The quantity keeps full precision. */
const shown = (scale: number) => Number(scale.toPrecision(12));

/** Origin-relative triangulation avoids cancellation from large page offsets. T-02: a stretched sheet scales across and down apart. */
function area(ring: readonly Point[], scale = 1, scaleDown = scale): number {
  let twice = 0;
  for (let i = 1; i < ring.length - 1; i++) {
    // Convert each relative length before multiplying. This is dimensional
    // conversion, not rounding a finished area or a displayed quantity.
    const ax = (ring[i].x - ring[0].x) * scale, ay = (ring[i].y - ring[0].y) * scaleDown;
    const bx = (ring[i + 1].x - ring[0].x) * scale, by = (ring[i + 1].y - ring[0].y) * scaleDown;
    twice += ax * by - ay * bx;
  }
  return Math.abs(twice) / 2;
}

function simpleRing(ring: readonly Point[]): boolean {
  if (ring.length < 3 || !ring.every(p => Number.isFinite(p.x) && Number.isFinite(p.y))) return false;
  const magnitude = area(ring);
  if (!Number.isFinite(magnitude) || magnitude <= 0) return false;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], next = ring[(i + 2) % ring.length];
    if (equalPoint(a, b)) return false;
    if (side(a, b, next) === 0 && (b.x - a.x) * (next.x - b.x) + (b.y - a.y) * (next.y - b.y) < 0) return false;
    for (let j = i + 1; j < ring.length; j++) {
      if (j === i + 1 || (i === 0 && j === ring.length - 1)) continue;
      if (intersects(a, b, ring[j], ring[(j + 1) % ring.length])) return false;
    }
  }
  return true;
}

function ringsIntersect(a: readonly Point[], b: readonly Point[]): boolean {
  return a.some((p, i) => b.some((q, j) => intersects(p, a[(i + 1) % a.length], q, b[(j + 1) % b.length])));
}

function strictlyInside(point: Point, ring: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    if (onSegment(a, b, point)) return false;
    if ((a.y > point.y) !== (b.y > point.y)
      && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Calibrated source geometry only. Annotation.value is a display cache, never
 * a measurement operand. A roof without current explicit slope evidence may
 * expose its projected area, but cannot establish a true-area QS binding. */
type PreparedArea =
  | { ok: false; reason: string }
  | { ok: true; current: SourceAnnotation; measurement: SourceAnnotation["measurement"]; document: FencingJob["documents"][number]; calibration: ReturnType<typeof calibrationSchema.parse>; outer: Point[]; holes: Point[][] };

/** The source, scale and boundary checks shared by area and perimeter measurement. */
function prepareArea(job: FencingJob, annotation: SourceAnnotation, sourceReady: boolean, needClassification: boolean): PreparedArea {
  const fail = (reason: string): PreparedArea => ({ ok: false, reason });
  const parsed = sourceAnnotationSchema.safeParse(annotation);
  if (!parsed.success) return fail("The source area metadata or coordinates are invalid.");
  const current = parsed.data, measurement = current.measurement;
  if (needClassification && (current.kind !== "area" || !measurement)) return fail("Explicitly classify this source area as a room area or roof plane.");
  if (current.kind !== "area") return fail("Only an area has a boundary to measure.");
  const documents = job.documents.filter(entry => entry.id === job.activeDocumentId);
  const document = documents.length === 1 ? documents[0] : null;
  if (!sourceReady || !document?.sha256 || !/^[a-f0-9]{64}$/.test(document.sha256) || document.source === "sample") {
    return fail("Verify the original source drawing before calculating.");
  }
  if (current.coordinateSpace !== "source-page-v1" || current.documentId !== document.id || current.sourceSha256 !== document.sha256) {
    return fail("The area must reference the current source document revision in source-page coordinates.");
  }
  if (document.pageCount !== null && current.sheet >= document.pageCount) return fail("The area sheet is outside the source drawing.");
  const revision = sourceDrawingRevisionContext(job);
  if (revision.issue) return fail(revision.issue);
  if (job.runs.some(run => run.id === current.id) || (job.annotations ?? []).filter(entry => entry.id === current.id).length > 1) {
    return fail("The area identity is ambiguous in this workspace.");
  }
  const calibrations = job.calibrations.filter(entry => entry.sheet === current.sheet);
  const parsedCalibration = calibrationSchema.safeParse(calibrations.length === 1 ? calibrations[0] : null);
  if (!parsedCalibration.success) return fail("Lock one valid source-bound calibration for this area's sheet.");
  const sheetCalibration = parsedCalibration.data;
  const zone = needClassification
    ? (calibratedZoneForEntity(sheetCalibration, "area", current.id)
        ?? calibratedZoneForEntity(sheetCalibration, "perimeter", current.id))
    : (calibratedZoneForEntity(sheetCalibration, "perimeter", current.id)
        ?? calibratedZoneForEntity(sheetCalibration, "area", current.id));
  const calibrationIssue = zone
    ? zoneBoundCalibrationIssue(sheetCalibration, zone, {
        sheet: current.sheet,
        documentId: document.id,
        sourceSha256: document.sha256,
      })
    : sourceBoundCalibrationIssue(sheetCalibration, {
        sheet: current.sheet,
        documentId: document.id,
        sourceSha256: document.sha256,
      });
  if (calibrationIssue) return fail(calibrationIssue);
  const calibration = zone ? zoneEffectiveCalibration(sheetCalibration, zone) : sheetCalibration;
  // Quadratic topology validation is deliberately bounded; no truncated ring
  // or simplified approximation can become a verified quantity.
  const rings = [current.points, ...(measurement?.holes ?? [])];
  if (rings.reduce((total, ring) => total + ring.length, 0) > 4096) return fail("This area exceeds the 4096-vertex topology review limit.");
  const transformed = rings.map(ring => {
    const open = ring.length > 1 && equalPoint(ring[0], ring[ring.length - 1]) ? ring.slice(0, -1) : ring;
    return open.map(point => canvasPointToDocument(point, calibration.transform));
  });
  if (!transformed.every(simpleRing)) return fail("Every boundary must be a positive, simple ring without crossings or repeated edges.");
  const [outer, ...holes] = transformed;
  for (let i = 0; i < holes.length; i++) {
    const hole = holes[i];
    if (!hole.every(point => strictlyInside(point, outer)) || ringsIntersect(hole, outer)) {
      return fail("Every hole must be strictly inside the outer boundary without touching or crossing it.");
    }
    for (let j = 0; j < i; j++) {
      if (ringsIntersect(hole, holes[j]) || strictlyInside(hole[0], holes[j]) || strictlyInside(holes[j][0], hole)) {
        return fail("Holes must not overlap, touch, or contain one another; deduct each opening once.");
      }
    }
  }
  return { ok: true, current, measurement, document, calibration, outer, holes };
}

export function measureSourceArea(job: FencingJob, annotation: SourceAnnotation, sourceReady: boolean): SourceAreaQuantity {
  const unavailable = (reason: string, projectedAreaM2: number | null = null): SourceAreaQuantity =>
    ({ value: null, projectedAreaM2, unit: "m²", formula: "", reason, basis: "not-established", pitchDegrees: null });
  const prepared = prepareArea(job, annotation, sourceReady, true);
  if (!prepared.ok) return unavailable(prepared.reason);
  const { current, measurement, document, calibration, outer, holes } = prepared;
  if (!measurement) return unavailable("Explicitly classify this source area as a room area or roof plane.");
  const { x: across, y: down } = axisScalesOf(calibration);
  const projectedAreaM2 = area(outer, across, down)
    - holes.reduce((sum, hole) => sum + area(hole, across, down), 0);
  if (!Number.isFinite(projectedAreaM2) || projectedAreaM2 <= 0) return unavailable("The net projected area must be positive and finite.");
  const pageArea = `(outer ${area(outer)} − holes ${holes.reduce((sum, hole) => sum + area(hole), 0)})`;
  const projectedFormula = calibration.axisScales ? `${pageArea} x ${shown(across)} across x ${shown(down)} down` : `${pageArea} × ${calibration.metresPerUnit}²`;
  if (measurement.entityType === "room-area") return { value: projectedAreaM2, projectedAreaM2, unit: "m²", formula: projectedFormula, reason: null, basis: "plan", pitchDegrees: null };
  const slope = measurement.roofSlope;
  if (!slope) return unavailable("Record an explicit source-linked roof pitch and azimuth before using true surface area.", projectedAreaM2);
  if (slope.source.documentId !== document.id || slope.source.sourceSha256 !== document.sha256 || slope.source.sheet !== current.sheet) {
    return unavailable("The roof slope evidence must reference this source document revision and sheet.", projectedAreaM2);
  }
  const value = projectedAreaM2 / Math.cos(slope.pitchDegrees * Math.PI / 180);
  if (!Number.isFinite(value) || value <= 0) return unavailable("The true roof surface area must be positive and finite.", projectedAreaM2);
  return { value, projectedAreaM2, unit: "m²", formula: `${projectedFormula} / cos(${slope.pitchDegrees}°)`, reason: null, basis: "sloped-surface", pitchDegrees: slope.pitchDegrees };
}

/** What the area editor says under a roof plane's slope fields while the plane has no pitch evidence. */
export const UNKNOWN_SLOPE_NOTICE = "Unknown slope permits a projected footprint only. The true roof surface remains unverified.";
/**
 * The notice the editor shows for a roof plane, or null. It is true only while the plane has no pitch evidence on it: with a pitch, a rise direction and a reviewed reference the editor
 * shows the true roof surface beside it, and saying that surface is unverified would contradict the figure next to it.
 */
export const roofSlopeNotice = (measurement: SourceAreaMeasurement | undefined): string | null => (measurement?.roofSlope ? null : UNKNOWN_SLOPE_NOTICE);

export type SourcePerimeterQuantity = {
  /** Length of the outer boundary. */
  value: number | null;
  /** Outer boundary plus the boundary of every opening cut out of it. */
  withHolesM: number | null;
  unit: "m";
  formula: string;
  reason: string | null;
};

/**
 * The boundary length of a source area, from the same verified source, scale and topology as its
 * area. It does not need the room/roof classification: a fence around a lot has a perimeter whether
 * or not anyone decided it is a room. It is a PLAN length: a roof plane has none (see below).
 */
export function measureSourcePerimeter(job: FencingJob, annotation: SourceAnnotation, sourceReady: boolean): SourcePerimeterQuantity {
  const prepared = prepareArea(job, annotation, sourceReady, false);
  if (!prepared.ok) return { value: null, withHolesM: null, unit: "m", formula: "", reason: prepared.reason };
  // A roof plane's edges slope, and how much depends on each edge's direction against the fall
  // line. Its plan outline is not an edge length, so it is never offered as one.
  if (prepared.measurement?.entityType === "roof-plane") {
    return { value: null, withHolesM: null, unit: "m", formula: "", reason: "A roof plane's edges slope, so its plan outline is not an edge length. Trace the eaves, ridge and rakes as runs." };
  }
  const { calibration, outer, holes } = prepared;
  const { x: across, y: down } = axisScalesOf(calibration);
  const length = (ring: readonly Point[]) => {
    let total = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      total += Math.hypot((b.x - a.x) * across, (b.y - a.y) * down);
    }
    return total;
  };
  const value = length(outer);
  if (!Number.isFinite(value) || value <= 0) return { value: null, withHolesM: null, unit: "m", formula: "", reason: "The boundary length must be positive and finite." };
  const withHolesM = value + holes.reduce((sum, hole) => sum + length(hole), 0);
  return { value, withHolesM, unit: "m", formula: calibration.axisScales ? `outer boundary, each edge at ${shown(across)} across, ${shown(down)} down` : `outer boundary × ${calibration.metresPerUnit}`, reason: null };
}
