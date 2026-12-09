import { test } from "node:test";
import assert from "node:assert/strict";
import { demonstration, emptyProject, removeEntity, revise, validateProject, type ArchitectProject, type Point } from "./model.ts";
import {
  DEFAULT_SPLINE_TOLERANCE, addPolyline, addSpline, clampedKnots, evaluateBSpline, flattenBSpline, flattenSpline, insertPolylinePoint, insertSplinePoint, movePolylinePoint, moveSplinePoint,
  polylineLength, polylineSegments, removePolylinePoint, removeSplinePoint, setPolylineClosed, setSplineTolerance, snapSource, splineLength,
} from "./draftingCurves.ts";
import { addLayer, hiddenIds, layerIdOf, moveToLayer, setLayerLocked, setLayerVisible } from "./drawingLayers.ts";
import { primitives, projectBounds } from "./drawing.ts";
import { exportDxf, importDxf } from "./exchange.ts";
import { snapPoint } from "./precision.ts";
import { idsOfKind, kindOf, rectOf, selectInRect, entityLabel } from "./selection.ts";
import { copySelection, selectionCentre, transformSelection } from "./transforms.ts";
import { describeArchitectChange } from "./editingFeedback.ts";
import { dxfReport, dwgReport, ifcReport } from "./conversionReport.ts";
import { readSpline } from "./dxfCurves.ts";
import { designBackupPreview } from "./importPreview.ts";
import { deleteSelection, diffDesigns } from "./batchEdit.ts";
import { addLocalOrigin, setProjectOrigin } from "./coordinateSystems.ts";

/**
 * C-01 and C-02: the polyline is one object whose vertices are exact, and the spline is a cubic B-spline of control points and a tolerance, drawn within that tolerance and written to a DXF
 * with its control points, knots and tolerance exact. Every number is in millimetres.
 */
const level = (p: ArchitectProject) => p.levels[0]!.id;
const SQUARE: Point[] = [[1000, 1000], [4000, 1000], [4000, 3000], [1000, 3000]];
const WAVE: Point[] = [[0, 0], [1000, 2000], [2500, -1500], [4000, 2500], [5500, 0], [7000, 1800]];
/** The distance from a point to a polyline, and the farthest a dense sampling of the curve strays from the polyline. */
function toSegment(p: Point, a: Point, b: Point) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy, t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
function deviation(points: Point[], knots: number[], line: Point[]): number {
  let worst = 0;
  for (let i = 0; i <= 8000; i++) {
    const u = knots[3]! + ((knots[points.length]! - knots[3]!) * i) / 8000, q = evaluateBSpline(points, knots, 3, u);
    worst = Math.max(worst, Math.min(...line.slice(1).map((b, k) => toSegment(q, line[k]!, b))));
  }
  return worst;
}
const entitiesOf = (dxf: string) => {
  const rows = dxf.split("\n"), start = rows.findIndex((row, i) => row === "ENTITIES" && rows[i - 1] === "2"), out: { type: string; groups: Map<string, string[]> }[] = [];
  for (let i = start + 1; i + 1 < rows.length; i += 2) {
    if (rows[i] === "0" && rows[i + 1] === "ENDSEC") break;
    if (rows[i] === "0") out.push({ type: rows[i + 1]!, groups: new Map() });
    else {
      const groups = out.at(-1)!.groups;
      groups.set(rows[i]!, [...(groups.get(rows[i]!) ?? []), rows[i + 1]!]);
    }
  }
  return out;
};

test("C-01: a polyline is one object of exact points, a repeated point is taken out, and what cannot be a polyline is refused in words", () => {
  const demo = demonstration("c01"), closed = addPolyline(demo, level(demo), [...SQUARE, SQUARE[3]!], true, () => "poly-1");
  assert.deepEqual(closed.draft.polylines, [{ id: "poly-1", revision: 1, levelId: level(demo), points: SQUARE, closed: true }], "the double click that put the last point twice made one point");
  assert.equal(demo.polylines, undefined, "an earlier design has none");
  assert.throws(() => addPolyline(demo, level(demo), [[0, 0]], false), /at least two different points/);
  assert.throws(() => addPolyline(demo, level(demo), [[0, 0], [0, 0], [0.0001, 0]], false), /at least two different points/);
  assert.throws(() => addPolyline(demo, level(demo), [[0, 0], [1000, 0]], true), /closed polyline needs at least three different points/);
  assert.throws(() => addPolyline(demo, level(demo), [[0, 0], [2e6, 0]], false), /within a kilometre/);
  assert.throws(() => addPolyline(demo, level(demo), Array.from({ length: 2001 }, (_, i) => [i, i % 2] as Point), false), /at most 2000 points/);
  const open = addPolyline(demo, level(demo), SQUARE, false, () => "poly-2").draft;
  assert.equal(polylineSegments(open.polylines![0]!).length, 3, "an open polyline of four points has three segments");
  assert.equal(polylineSegments(closed.draft.polylines![0]!).length, 4, "a closed one has the closing segment too");
  assert.equal(polylineLength(open.polylines![0]!), 3000 + 2000 + 3000);
  assert.equal(polylineLength(closed.draft.polylines![0]!), 3000 + 2000 + 3000 + 2000);
  assert.throws(() => validateProject({ ...open, polylines: [{ ...open.polylines![0]!, points: [[0, 0], [1, 1]], closed: true }] }), /closed polyline needs at least three points/);
  const text = JSON.stringify(revise(demo, closed.draft));
  assert.equal(JSON.stringify(validateProject(JSON.parse(text))), text, "the points survive save and reload byte for byte");
});

test("C-01: a polyline's points are moved, added and taken out one at a time, with the least a polyline can have kept", () => {
  const demo = demonstration("c01-edit"), made = addPolyline(demo, level(demo), SQUARE, false, () => "pl");
  const moved = movePolylinePoint(made.draft, "pl", 2, [4100.5, 3000.25]);
  assert.deepEqual(moved.polylines![0]!.points[2], [4100.5, 3000.25], "exact to the digit typed");
  assert.deepEqual(made.draft.polylines![0]!.points[2], [4000, 3000], "the draft it came from is untouched");
  const inserted = insertPolylinePoint(made.draft, "pl", 0);
  assert.deepEqual(inserted.polylines![0]!.points.slice(0, 3), [[1000, 1000], [2500, 1000], [4000, 1000]], "halfway to the next point");
  assert.deepEqual(insertPolylinePoint(made.draft, "pl", 3).polylines![0]!.points.at(-1), [1500, 3000], "past the end of an open polyline, one step on");
  assert.deepEqual(insertPolylinePoint(setPolylineClosed(made.draft, "pl", true), "pl", 3).polylines![0]!.points.at(-1), [1000, 2000], "on a closed one, halfway back to the first");
  assert.equal(removePolylinePoint(made.draft, "pl", 1).polylines![0]!.points.length, 3);
  const two = removePolylinePoint(removePolylinePoint(made.draft, "pl", 3), "pl", 2);
  assert.throws(() => removePolylinePoint(two, "pl", 0), /needs at least 2 points\. Delete the polyline instead/);
  const triangle = setPolylineClosed(removePolylinePoint(made.draft, "pl", 3), "pl", true);
  assert.throws(() => removePolylinePoint(triangle, "pl", 0), /closed polyline needs at least 3 points/);
  assert.throws(() => setPolylineClosed(two, "pl", true), /closed polyline needs at least three points/);
  assert.throws(() => movePolylinePoint(made.draft, "pl", 9, [0, 0]), /no such point/);
  assert.throws(() => movePolylinePoint(made.draft, "gone", 0, [0, 0]), /not in the design/);
  assert.throws(() => movePolylinePoint(made.draft, "pl", 0, [Number.NaN, 0]), /within a kilometre/);
});

test("C-02: the knots are clamped and uniform, the curve starts and ends at the first and last control point, and a straight row of control points is a straight line", () => {
  assert.deepEqual(clampedKnots(4), [0, 0, 0, 0, 1, 1, 1, 1], "four control points make one cubic piece");
  assert.deepEqual(clampedKnots(6), [0, 0, 0, 0, 1, 2, 3, 3, 3, 3]);
  assert.equal(clampedKnots(9).length, 9 + 3 + 1, "n + degree + 1 knots");
  const knots = clampedKnots(WAVE.length);
  assert.deepEqual(evaluateBSpline(WAVE, knots, 3, 0), WAVE[0]);
  assert.deepEqual(evaluateBSpline(WAVE, knots, 3, knots[WAVE.length]!), WAVE.at(-1));
  const [mid] = [evaluateBSpline(SQUARE, clampedKnots(4), 3, 0.5)];
  assert.deepEqual(mid, [(1000 + 3 * 4000 + 3 * 4000 + 1000) / 8, (1000 + 3 * 1000 + 3 * 3000 + 3000) / 8], "a single cubic piece at its middle is (P0 + 3 P1 + 3 P2 + P3) / 8");
  const straight: Point[] = [[0, 0], [1000, 0], [2000, 0], [3000, 0], [4000, 0]];
  const line = flattenBSpline(straight, clampedKnots(5), 3, 0.01);
  assert.ok(line.every(([, y]) => Math.abs(y) < 1e-9), "stays on the row");
  assert.ok(Math.abs(splineLength({ controlPoints: straight, tolerance: 0.01 }) - 4000) < 1e-6, "and measures its length");
});

/** The farthest a dense sampling of a B-spline of any degree and knots strays from a polyline. */
function curveDeviation(points: Point[], knots: number[], degree: number, line: Point[], samples = 4000): number {
  let worst = 0;
  const from = knots[degree]!, to = knots[points.length]!;
  for (let i = 0; i <= samples; i++) {
    const q = evaluateBSpline(points, knots, degree, from + ((to - from) * i) / samples);
    worst = Math.max(worst, Math.min(...line.slice(1).map((b, k) => toSegment(q, line[k]!, b))));
  }
  return worst;
}

test("C-02 (review finding 16): the drawn curve stays within its tolerance between the points a piece is checked at, for a cubic and for imported degrees and knots", () => {
  // The finding's curve: x = 1,000,000 t, y = 2112 t (1 - t) (t - 1/2). It is farthest from its chord, 101.6 mm, at t = (3 - sqrt 3) / 6; at a quarter and three quarters it is 99 mm away and at the middle on the chord.
  const s: Point[] = [[0, 0], [1000000 / 3, -352], [2000000 / 3, 352], [1000000, 0]];
  const worst = curveDeviation(s, clampedKnots(4), 3, flattenBSpline(s, clampedKnots(4), 3, 100), 20000);
  assert.ok(worst <= 100, `with a tolerance of 100 mm the curve strays ${worst} mm from its drawing`);
  // Splines as a DXF brings them: degree 1 to 5, knots spaced unevenly; the same fixed series of numbers every run.
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const degree of [1, 2, 3, 5])
    for (const tolerance of [0.5, 5, 50]) {
      const count = degree + 4, points = Array.from({ length: count }, (_, i): Point => [i * 1500 + next() * 900, (next() - 0.5) * 8000]);
      const inner = Array.from({ length: count - degree - 1 }, () => next() * 10).sort((a, b) => a - b);
      const knots = [...Array<number>(degree + 1).fill(0), ...inner, ...Array<number>(degree + 1).fill(10)];
      const line = flattenBSpline(points, knots, degree, tolerance);
      const strays = curveDeviation(points, knots, degree, line);
      assert.ok(strays <= tolerance, `degree ${degree}, tolerance ${tolerance} mm: the curve strays ${strays} mm`);
      assert.deepEqual([line[0], line.at(-1)], [evaluateBSpline(points, knots, degree, 0), evaluateBSpline(points, knots, degree, 10)], "the ends are the curve's ends");
    }
});

test("C-02: the curve is drawn within the spline's tolerance of the true curve, a smaller tolerance draws more pieces, and the ends are exact", () => {
  const knots = clampedKnots(WAVE.length);
  let previous = 0;
  for (const tolerance of [100, 5, 1, 0.1, 0.01]) {
    const line = flattenSpline({ controlPoints: WAVE, tolerance });
    const worst = deviation(WAVE, knots, line);
    assert.ok(worst <= tolerance, `tolerance ${tolerance} mm: the curve strays at most ${worst} mm from the drawing`);
    assert.deepEqual(line[0], WAVE[0], "starts at the first control point");
    assert.deepEqual(line.at(-1), WAVE.at(-1), "ends at the last");
    assert.ok(line.length >= previous, `${tolerance} mm draws no fewer pieces than the one before`);
    previous = line.length;
  }
  assert.ok(previous > 100, "0.01 mm on a seven metre curve takes many pieces");
  const huge = Array.from({ length: 200 }, (_, i): Point => [i * 5000, ((i * 7919) % 13) * 4000 - 20000]);
  assert.ok(flattenSpline({ controlPoints: huge.map(([x, y]) => [x / 1100, y / 11] as Point), tolerance: 0.01 }).length <= 20000 + 5000, "a tiny tolerance on a long curve is bounded");
});

test("C-02: a spline needs four control points and a tolerance between 0.01 and 100 mm, its points move, are added and taken out, and the least is kept", () => {
  const demo = demonstration("c02"), made = addSpline(demo, level(demo), WAVE, 0.5, () => "sp");
  assert.deepEqual(made.draft.splines, [{ id: "sp", revision: 1, levelId: level(demo), controlPoints: WAVE, tolerance: 0.5 }]);
  assert.equal(addSpline(demo, level(demo), WAVE).draft.splines![0]!.tolerance, DEFAULT_SPLINE_TOLERANCE);
  assert.throws(() => addSpline(demo, level(demo), WAVE.slice(0, 3)), /at least 4 different control points/);
  assert.throws(() => addSpline(demo, level(demo), WAVE, 0.001), /tolerance must be between 0.01 and 100 mm/);
  assert.throws(() => addSpline(demo, level(demo), WAVE, 101), /tolerance must be between/);
  assert.throws(() => addSpline(demo, level(demo), [...WAVE, [2e6, 0]]), /within a kilometre/);
  assert.deepEqual(moveSplinePoint(made.draft, "sp", 1, [1010.5, 2000]).splines![0]!.controlPoints[1], [1010.5, 2000]);
  assert.equal(insertSplinePoint(made.draft, "sp", 2).splines![0]!.controlPoints.length, 7);
  assert.deepEqual(insertSplinePoint(made.draft, "sp", 5).splines![0]!.controlPoints.at(-1), [7500, 1800], "past the last point, one step on");
  assert.equal(removeSplinePoint(made.draft, "sp", 0).splines![0]!.controlPoints.length, 5);
  const four = addSpline(demo, level(demo), SQUARE, 1, () => "four").draft;
  assert.throws(() => removeSplinePoint(four, "four", 0), /needs at least 4 control points\. Delete the spline instead/);
  assert.equal(setSplineTolerance(made.draft, "sp", 2).splines![0]!.tolerance, 2);
  assert.throws(() => setSplineTolerance(made.draft, "sp", 0), /between 0.01 and 100/);
  assert.throws(() => validateProject({ ...made.draft, splines: [{ ...made.draft.splines![0]!, controlPoints: WAVE.slice(0, 3) }] }), /Too small|at least 4|>=4/i);
  const text = JSON.stringify(revise(demo, made.draft));
  assert.equal(JSON.stringify(validateProject(JSON.parse(text))), text, "control points and tolerance survive save and reload byte for byte");
});

test("C-01 and C-02: both are drawn on the plan as marks that carry their own id, picked and boxed as one object, labelled, deleted and worded for undo", () => {
  const demo = demonstration("c-draw"), a = addPolyline(demo, level(demo), SQUARE, true, () => "pl"), b = addSpline(a.draft, level(demo), WAVE.map(([x, y]) => [x + 20000, y] as Point), 1, () => "sp");
  const p = revise(demo, b.draft);
  const marks = (id: string) => primitives(p, level(p), "plan").filter((m) => m.id === id);
  assert.equal(marks("pl").length, 4, "four segments for a closed square");
  assert.ok(marks("pl").every((m) => m.kind === "line" && m.role === "drawn"));
  assert.ok(marks("sp").length > 10 && marks("sp").every((m) => m.kind === "line"), "the curve is cut into straight pieces");
  assert.deepEqual(marks("sp")[0]!.points![0], [20000, 0], "from the first control point");
  assert.equal(kindOf(p, "pl"), "polyline");
  assert.equal(kindOf(p, "sp"), "spline");
  assert.equal(entityLabel(p, "pl"), "Polyline");
  assert.equal(entityLabel(p, "sp"), "Spline");
  assert.deepEqual(idsOfKind(p, "polyline", level(p)), ["pl"]);
  assert.deepEqual(idsOfKind(p, "spline", level(p)), ["sp"]);
  assert.ok(selectInRect(p, level(p), rectOf([500, 500], [4500, 3500]), "window").includes("pl"), "a window round the square takes it whole");
  assert.ok(!selectInRect(p, level(p), rectOf([2000, 800], [3000, 1200]), "window").includes("pl"), "a window round one side does not");
  assert.ok(selectInRect(p, level(p), rectOf([2000, 800], [3000, 1200]), "crossing").includes("pl"), "a crossing box takes it by touching it");
  assert.equal(removeEntity(p, "pl").polylines!.length, 0);
  const both = deleteSelection(p, ["pl", "sp"]);
  assert.deepEqual([both.polylines!.length, both.splines!.length], [0, 0], "a selection of several deletes both");
  assert.deepEqual(diffDesigns(p, both).map((x) => [x.kind, x.effect]), [["polyline", "removed"], ["spline", "removed"]], "and the preview of that delete names both");
  assert.equal(removeEntity(p, "sp").splines!.length, 0);
  const far = revise(demo, addPolyline(demo, level(demo), [[40000, 0], [41000, 500]], false, () => "far").draft);
  assert.equal(projectBounds(far).max[0], 41000, "the view fits a polyline beyond the walls");
  assert.equal(projectBounds(p).max[0], 27000, "and the far control point of a spline");
  const edited = revise(p, movePolylinePoint(p, "pl", 0, [0, 0]));
  assert.deepEqual([edited.polylines![0]!.revision, edited.splines![0]!.revision, p.polylines![0]!.revision], [2, 1, 1], "a changed polyline is a new revision of it and nothing else is");
  assert.equal(describeArchitectChange(demo, a.draft), "add polyline");
  assert.equal(describeArchitectChange(a.draft, b.draft), "add spline");
  assert.equal(describeArchitectChange(p, revise(p, movePolylinePoint(p, "pl", 0, [0, 0]))), "edit polyline");
  assert.equal(describeArchitectChange(revise(p, setSplineTolerance(p, "sp", 3)), p), "edit spline");
});

test("C-01 and C-02: they are on layers like any object (hidden marks are gone, a locked layer refuses a change), and a copy, a move, a turn and a scale reach them exactly", () => {
  const demo = demonstration("c-layer"), made = addSpline(addPolyline(demo, level(demo), SQUARE, false, () => "pl").draft, level(demo), WAVE, 1, () => "sp");
  const named = addLayer(made.draft, "Drafting"), p = revise(demo, moveToLayer(named.draft, ["pl", "sp"], named.layerId));
  assert.equal(layerIdOf(p, "pl"), named.layerId);
  assert.equal(layerIdOf(p, "sp"), named.layerId);
  assert.ok(hiddenIds(revise(p, setLayerVisible(p, named.layerId, false))).has("pl"));
  const hidden = revise(p, setLayerVisible(p, named.layerId, false));
  assert.equal(primitives(hidden, level(hidden), "plan").filter((m) => m.id === "pl" || m.id === "sp").length, 0, "nothing of them is drawn");
  assert.equal(snapSource(hidden).lines.length, hidden.lines.length, "and nothing of them snaps");
  const locked = revise(p, setLayerLocked(p, named.layerId, true));
  assert.throws(() => revise(locked, movePolylinePoint(locked, "pl", 0, [1, 1])), /Polyline is on the locked layer "Drafting", so it cannot be changed/);
  assert.throws(() => removeEntity(locked, "sp"), /Spline is on the locked layer "Drafting", so it cannot be deleted/);

  const moved = transformSelection(p, ["pl", "sp"], { kind: "move", dx: 500, dy: -250 });
  assert.equal(moved.refusal, null);
  assert.deepEqual(moved.draft.polylines![0]!.points, SQUARE.map(([x, y]) => [x + 500, y - 250]), "exact");
  assert.deepEqual(moved.draft.splines![0]!.controlPoints, WAVE.map(([x, y]) => [x + 500, y - 250]));
  const turned = transformSelection(p, ["pl"], { kind: "rotate", degrees: 90, about: [0, 0] });
  assert.deepEqual(turned.draft.polylines![0]!.points.map(([x, y]) => [x + 0, y + 0]), [[-1000, 1000], [-1000, 4000], [-3000, 4000], [-3000, 1000]], "a quarter turn about the origin is exact");
  const scaled = transformSelection(p, ["sp"], { kind: "scale", factor: 2, about: [0, 0] });
  assert.deepEqual(scaled.draft.splines![0]!.controlPoints, WAVE.map(([x, y]) => [x * 2, y * 2]));
  assert.equal(scaled.draft.splines![0]!.tolerance, 1, "the tolerance is a drawing tolerance and does not scale");
  const copied = copySelection(p, ["pl", "sp"], { kind: "line", dx: 6000, dy: 0, copies: 1 });
  assert.equal(copied.created.length, 2);
  assert.equal(copied.draft.polylines!.length, 2);
  assert.notEqual(copied.draft.polylines![1]!.id, "pl", "a copy has its own identity");
  assert.equal(layerIdOf(copied.draft, copied.draft.polylines![1]!.id), named.layerId, "and the layer of what it was copied from");
  assert.deepEqual(copied.draft.polylines![1]!.points, SQUARE.map(([x, y]) => [x + 6000, y]));
  const centre = selectionCentre(p, ["pl"]);
  assert.deepEqual(centre, [2500, 2000]);
});

test("C-01 and C-02: the snaps see a polyline's points, middles and crossings, and a spline's two ends, and never a number that is not one", () => {
  const demo = demonstration("c-snap"), l = level(demo);
  const withPoly = revise(demo, addPolyline(demo, l, [[20000, 0], [24000, 0], [24000, 3000]], false, () => "pl").draft);
  const withBoth = revise(withPoly, addSpline(withPoly, l, [[20000, 6000], [21000, 8000], [23000, 5000], [25000, 7000]], 1, () => "sp").draft);
  const source = snapSource(withBoth);
  assert.equal(snapSource(demo), demo, "a design without them, or with nothing hidden, is the design itself");
  const at = (raw: Point, kinds: Parameters<typeof snapPoint>[4]) => snapPoint(raw, source, l, 60, kinds);
  assert.deepEqual([at([24010, 20], ["endpoint"]).kind, at([24010, 20], ["endpoint"]).point], ["endpoint", [24000, 0]], "a vertex of the polyline");
  assert.deepEqual([at([22020, 15], ["midpoint"]).kind, at([22020, 15], ["midpoint"]).point], ["midpoint", [22000, 0]], "the middle of a segment");
  assert.deepEqual([at([20030, 6040], ["endpoint"]).kind, at([20030, 6040], ["endpoint"]).point], ["endpoint", [20000, 6000]], "the first control point of the spline, which the curve starts at");
  assert.deepEqual([at([25030, 7040], ["endpoint"]).kind, at([25030, 7040], ["endpoint"]).point], ["endpoint", [25000, 7000]], "and the last");
  assert.equal(at([21000, 8000], ["endpoint", "midpoint", "intersection", "perpendicular", "extension"]).kind, null, "the spline's inner control points are not on the curve and do not snap");
  const everything = snapPoint([20000, 6000], source, l, 60, ["endpoint", "midpoint", "intersection", "perpendicular", "extension", "center", "tangent"], [22000, 6000]);
  assert.ok(everything.point.every(Number.isFinite), "a line of no length gives no NaN");
  assert.equal(snapPoint([24000, 0], withBoth, l, 60, ["endpoint"]).kind, null, "the stored design has no lines there: only the snap source has them");
});

test("C-01 and C-02: the DXF holds a polyline as one LWPOLYLINE with its vertices exact and a spline as one SPLINE with its control points, degree, knots and tolerance, and an unchanged drawing restores both", async () => {
  const base = emptyProject("c-dxf"), l = level(base);
  const withPoly = revise(base, addPolyline(base, l, [[1000.5, 2000.25], [4000, 2000.25], [4000, 5000], [1000.5, 5000]], true, () => "closed").draft);
  const withOpen = revise(withPoly, addPolyline(withPoly, l, [[6000, 0], [7000, 1000], [8000, 0]], false, () => "open").draft);
  const p = revise(withOpen, addSpline(withOpen, l, WAVE, 0.25, () => "wave").draft);
  const dxf = await exportDxf(p), entities = entitiesOf(dxf);
  const kinds = entities.map((e) => e.type);
  assert.equal(kinds.filter((k) => k === "LWPOLYLINE").length, 2, "two polylines are two entities");
  assert.equal(kinds.filter((k) => k === "SPLINE").length, 1);
  // Section line A-A emits 1 main shaft + 6 directional arrow segments (M4 #108) = 7 lines; neither polyline nor spline pieces are written as lines.
  assert.equal(kinds.filter((k) => k === "LINE").length, 7, "only the section line A-A (shaft + 6 arrow segments) is written as lines");
  const closed = entities.find((e) => e.type === "LWPOLYLINE" && e.groups.get("90")![0] === "4")!, open = entities.find((e) => e.type === "LWPOLYLINE" && e.groups.get("90")![0] === "3")!;
  assert.deepEqual([closed.groups.get("70"), open.groups.get("70")], [["1"], ["0"]], "closed and open");
  assert.deepEqual(closed.groups.get("10"), ["1000.5", "4000", "4000", "1000.5"], "x exact");
  assert.deepEqual(closed.groups.get("20"), ["-2000.25", "-2000.25", "-5000", "-5000"], "y exact, north up");
  const spline = entities.find((e) => e.type === "SPLINE")!;
  assert.deepEqual([spline.groups.get("71"), spline.groups.get("72"), spline.groups.get("73"), spline.groups.get("44")], [["3"], ["10"], ["6"], ["0.25"]], "degree, knot count, control point count, tolerance");
  assert.deepEqual(spline.groups.get("40"), clampedKnots(6).map(String));
  assert.deepEqual(spline.groups.get("10"), WAVE.map(([x]) => String(x)));
  assert.deepEqual(spline.groups.get("20"), WAVE.map(([, y]) => String(-y + 0)).map((s) => (s === "-0" ? "0" : s)), "control points exact");
  const back = await importDxf(dxf, p.id);
  assert.equal(back.parametric, true);
  assert.deepEqual(back.project, p, "an unchanged drawing restores both, bit for bit");
});

test("C-01 and C-02: a changed drawing reads a polyline as its separate lines, exact, and a spline as a spline with its control points and tolerance; what cannot be evaluated is named", async () => {
  const base = emptyProject("c-edit"), l = level(base);
  const withPoly = revise(base, addPolyline(base, l, [[1000, 1000], [4000, 1000], [4000, 3000]], false, () => "pl").draft);
  const p = revise(withPoly, addSpline(withPoly, l, WAVE, 0.25, () => "sp").draft);
  const dxf = await exportDxf(p), edited = dxf.replace("2\nENTITIES\n", "2\nENTITIES\n0\nLINE\n8\nNEW\n10\n100\n20\n100\n11\n200\n21\n100\n");
  const back = await importDxf(edited, "j");
  assert.equal(back.parametric, false);
  const q = back.project;
  // C-01: the polyline is one X-Ray wrote (it carries the mark), so it comes back as a polyline with its exact vertices; one without the mark is read as lines (dxfPolylineMark.test.ts).
  assert.equal(q.polylines?.length, 1);
  assert.deepEqual(q.polylines![0]!.points, [[1000, 1000], [4000, 1000], [4000, 3000]]);
  assert.equal(q.polylines![0]!.closed, false);
  const key = (a: Point, b: Point) => `${a[0] + 0},${a[1] + 0}>${b[0] + 0},${b[1] + 0}`;
  const lines = new Set(q.lines.map((x) => key(x.a, x.b)));
  assert.ok(!lines.has(key([1000, 1000], [4000, 1000])) && !lines.has(key([4000, 1000], [4000, 3000])), "and none of its segments is a line");
  // C-02: the spline is X-Ray's own form, so it comes back as a spline: its control points and tolerance, and no pieces of it among the lines (only the section line A-A and the line added in CAD).
  assert.equal(q.splines?.length, 1);
  q.splines![0]!.controlPoints.forEach((c, i) => assert.ok(Math.abs(c[0] - WAVE[i]![0]) < 1e-6 && Math.abs(c[1] - WAVE[i]![1]) < 1e-6, `control point ${i}`));
  assert.equal(q.splines![0]!.tolerance, 0.25);
  const known = new Set([key(p.section.a, p.section.b), key([100, -100], [200, -100])]);
  const isSectionArrow = (l: { a: Point; b: Point }) =>
    (Math.abs(l.a[0] - p.section.a[0]) <= 100 && Math.abs(l.b[0] - p.section.a[0]) <= 100 && l.a[1] >= 1400 && l.a[1] <= 1900 && l.b[1] >= 1400 && l.b[1] <= 1900)
    || (Math.abs(l.a[0] - p.section.b[0]) <= 100 && Math.abs(l.b[0] - p.section.b[0]) <= 100 && l.a[1] >= 1400 && l.a[1] <= 1900 && l.b[1] >= 1400 && l.b[1] <= 1900);
  assert.deepEqual(q.lines.filter((x) => !known.has(key(x.a, x.b)) && !isSectionArrow(x)), [], "nothing of the curve is left as pieces");
  assert.ok(back.warnings.some((w) => /Splines in X-Ray's own form.*read as splines with their control points/.test(w)));
  // What cannot be evaluated is named and left out.
  assert.match(readSpline({ rational: true, controlPoints: [{ x: 0, y: 0 }] }, 1) as string, /Rational splines.*left out/);
  assert.match(readSpline({ fitPoints: [{}] }, 1) as string, /fit points only/);
  assert.match(readSpline({ controlPoints: WAVE.map(([x, y]) => ({ x, y })), degreeOfSplineCurve: 3, knotValues: [0, 1, 2] }, 1) as string, /do not fit together/);
  assert.match(readSpline({ controlPoints: WAVE.map(([x, y]) => ({ x, y })), degreeOfSplineCurve: 3, knotValues: [0, 0, 0, 0, 2, 1, 3, 3, 3, 3] }, 1) as string, /do not fit together/, "knots must not run backwards");
  const ok = readSpline({ controlPoints: WAVE.map(([x, y]) => ({ x, y })), degreeOfSplineCurve: 3, knotValues: clampedKnots(6) }, 1) as Point[];
  assert.deepEqual(ok[0], [0, -0], "y runs south: the file's y of 0 is 0");
});

test("C-01 and C-02: the reports say what each exchange carries: a DXF keeps both, IFC carries neither, and the DWG translator's handling of a SPLINE is not checked", () => {
  const base = emptyProject("c-report"), l = level(base);
  const p = revise(base, addSpline(revise(base, addPolyline(base, l, SQUARE, true).draft), l, WAVE).draft);
  const dxf = dxfReport(p);
  assert.equal(dxf.kept.find((e) => e.id === "polylines")!.short, "1 polyline");
  assert.equal(dxf.kept.find((e) => e.id === "splines")!.short, "1 spline");
  assert.match(dxf.kept.find((e) => e.id === "splines")!.detail, /SPLINE of degree 3 with its control points, knots and tolerance/);
  assert.equal(dxfReport(base).kept.some((e) => e.id === "polylines" || e.id === "splines"), false);
  assert.equal(ifcReport(p).lost.find((e) => e.id === "drafting")!.short, "2 drafted lines, circles, arcs, polylines and splines", "IFC does not carry drafting, and the count includes them");
  assert.match(dwgReport(p).lost.find((e) => e.id === "splines-dwg")!.detail, /has not been checked/);
  assert.equal(dwgReport(base).lost.some((e) => e.id === "splines-dwg"), false);
});

test("C-01, C-02, C-05, C-06: the restore preview counts polylines, splines, drawing layers and local origins among what the design being replaced and the backup hold", () => {
  const base = emptyProject("c-preview"), l = level(base);
  let p = revise(base, addSpline(revise(base, addPolyline(base, l, SQUARE, true).draft), l, WAVE).draft);
  const layered = addLayer(p, "Existing");
  p = revise(p, layered.draft);
  p = revise(p, setProjectOrigin(p, { easting: 500000, northing: 6900000, height: 0 }));
  p = revise(p, addLocalOrigin(p, "Grid A", 0, 0, 0).draft);
  const preview = designBackupPreview(emptyProject("c-preview"), p), held = (side: "incoming" | "current", label: string) => preview[side].holds.find((h) => h.label === label);
  assert.deepEqual([held("incoming", "polylines")?.text, held("incoming", "splines")?.text, held("incoming", "drawing layers")?.text, held("incoming", "local origins")?.text], ["1 polyline", "1 spline", "2 drawing layers", "1 local origin"]);
  assert.deepEqual([held("current", "polylines")?.count, held("current", "splines")?.count, held("current", "drawing layers")?.count, held("current", "local origins")?.count], [0, 0, 1, 0], "an empty design holds none, and one default layer");
});
