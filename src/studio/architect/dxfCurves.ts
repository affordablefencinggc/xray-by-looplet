import { SPLINE_DEGREE, clampedKnots, flattenBSpline } from "./draftingCurves.ts";
import type { Shift } from "./dxfOrigins.ts";
import type { ArchitectProject, Point } from "./model.ts";

/**
 * C-01 and C-02 in a DXF file.
 *
 * Out: a polyline is one LWPOLYLINE with its vertices exact (open or closed); a spline is one SPLINE of degree 3 with its control points, its clamped uniform knots and its tolerance (as the
 * entity's fit tolerance, group 44), so a CAD reader draws the true curve and X-Ray gets the control points back from a drawing it wrote and that has not changed.
 * In: a polyline is read as separate lines, as it always was. A SPLINE is read as straight segments within one millimetre of the curve, since X-Ray keeps spline control points only in its own
 * unchanged drawing; one that cannot be evaluated (weights, fit points only, knots that do not fit) is named and left out.
 */

/** The entities of every polyline and spline of the design, as group code and value rows for the file's ENTITIES section. */
export function curveEntities(p: ArchitectProject, layerFor: (id: string, level: { name: string }) => string, shift: Shift): string[] {
  const out: string[] = [], put = (...values: (string | number)[]) => out.push(...values.map(String));
  const level = (id: string) => p.levels.find((l) => l.id === id)!;
  for (const e of p.polylines ?? []) {
    const l = level(e.levelId);
    put(0, "LWPOLYLINE", 100, "AcDbEntity", 8, layerFor(e.id, l), 100, "AcDbPolyline", 90, e.points.length, 70, e.closed ? 1 : 0, 38, shift.dz + l.elevation);
    for (const pt of e.points) put(10, shift.dx + pt[0], 20, shift.dy - pt[1]);
  }
  for (const e of p.splines ?? []) {
    const l = level(e.levelId), knots = clampedKnots(e.controlPoints.length);
    // 70 = 8: planar. 42 and 43 are the knot and control point tolerances of the DXF; 44, the fit tolerance, carries this spline's tolerance in millimetres.
    put(0, "SPLINE", 100, "AcDbEntity", 8, layerFor(e.id, l), 100, "AcDbSpline", 210, 0, 220, 0, 230, 1, 70, 8, 71, SPLINE_DEGREE, 72, knots.length, 73, e.controlPoints.length, 74, 0, 42, "0.0000001", 43, "0.0000001", 44, e.tolerance);
    for (const k of knots) put(40, k);
    for (const c of e.controlPoints) put(10, shift.dx + c[0], 20, shift.dy - c[1], 30, shift.dz + l.elevation);
  }
  return out;
}

type ParsedSpline = {
  controlPoints?: { x: number; y: number }[];
  fitPoints?: unknown[];
  knotValues?: number[];
  degreeOfSplineCurve?: number;
  rational?: boolean;
};
/** How close to the curve an imported spline's straight segments stay, in millimetres. */
export const IMPORT_SPLINE_TOLERANCE = 1;

/** The points of a SPLINE read from a file (design millimetres, y running south), or the sentence that says why it was left out. */
export function readSpline(e: ParsedSpline, factor: number): Point[] | string {
  if (e.rational) return "Rational splines (with weights) are not read; convert them to polylines in CAD before importing. They were left out.";
  const control = (e.controlPoints ?? []).map((c): Point => [c.x * factor, -c.y * factor]);
  if (!control.length) return "Splines given by fit points only are not read; convert them to polylines in CAD before importing. They were left out.";
  const degree = e.degreeOfSplineCurve ?? SPLINE_DEGREE, knots = e.knotValues ?? [];
  if (!Number.isInteger(degree) || degree < 1 || degree > 10 || control.length < degree + 1 || knots.length !== control.length + degree + 1 || knots.some((k, i) => !Number.isFinite(k) || (i > 0 && k < knots[i - 1]!)) || knots[control.length]! <= knots[degree]!)
    return "A spline whose degree, control points and knots do not fit together was left out.";
  if (control.some((c) => !Number.isFinite(c[0]) || !Number.isFinite(c[1]))) return "A spline with a point that is not a number was left out.";
  return flattenBSpline(control, knots, degree, IMPORT_SPLINE_TOLERANCE);
}
