import { test } from "node:test";
import assert from "node:assert/strict";
import { demonstration, validateProject, type ArchitectProject, type Point } from "./model.ts";
import { addSpline, clampedKnots, flattenSpline } from "./draftingCurves.ts";
import { exportDxf, importDxf } from "./exchange.ts";
import { layersOf } from "./drawingLayers.ts";

/**
 * C-02: a SPLINE in a changed or foreign DXF. X-Ray's own form (a cubic with clamped uniform knots, 4 to 200 control points) is read back as a spline object with its control points and tolerance, so a
 * drawing edited elsewhere does not turn the curve into pieces; every other SPLINE is read as straight pieces within a millimetre, with the warning it always had.
 */
const CONTROL: Point[] = [[1000, 1000], [2500, -500], [4000, 2500], [5500, 0], [7000, 1800]];
const near = (a: readonly number[], b: readonly number[], tol = 1e-6) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]!) <= tol);
type Spline = { controlPoints: (readonly [number, number, number?])[]; knots?: number[]; degree?: number; flags?: number; tolerance?: number | null; layer?: string; fitPoints?: (readonly [number, number])[] };
/** A DXF with the given layers' SPLINEs (group codes written the way a CAD application writes them) and the units code. */
function asDxf(splines: Spline[], units = 4, extra: string[] = []): string {
  const rows = ["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", String(units), "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES", ...extra];
  for (const s of splines) {
    const degree = s.degree ?? 3, knots = s.knots ?? clampedKnots(s.controlPoints.length, degree);
    rows.push("0", "SPLINE", "8", s.layer ?? "0", "100", "AcDbSpline", "70", String(s.flags ?? 8), "71", String(degree), "72", String(knots.length), "73", String(s.controlPoints.length), "74", String(s.fitPoints?.length ?? 0));
    if (s.tolerance !== null && s.tolerance !== undefined) rows.push("44", String(s.tolerance));
    for (const k of knots) rows.push("40", String(k));
    for (const c of s.controlPoints) rows.push("10", String(c[0]), "20", String(c[1]), "30", "0");
    for (const f of s.fitPoints ?? []) rows.push("11", String(f[0]), "21", String(f[1]), "31", "0");
  }
  rows.push("0", "ENDSEC", "0", "EOF", "");
  return rows.join("\n");
}
/** The file's coordinates for a design point: the design's y runs south, the file's north. */
const fileXY = (p: Point): [number, number] => [p[0], -p[1]];
const wave = (): Spline => ({ controlPoints: CONTROL.map(fileXY), tolerance: 0.5 });

test("a cubic SPLINE with clamped uniform knots in a foreign file is read as a spline object: its control points (y turned), its tolerance, on layer 0 as the default layer", async () => {
  const { project, warnings, parametric } = await importDxf(asDxf([wave()]), "j");
  assert.equal(parametric, false);
  assert.equal(project.splines?.length, 1, "one spline object");
  const s = project.splines![0]!;
  assert.equal(s.controlPoints.length, 5);
  s.controlPoints.forEach((c, i) => assert.ok(near(c, CONTROL[i]!), `control point ${i}: ${c}`));
  assert.equal(s.tolerance, 0.5);
  assert.equal(project.lines.length, 0, "no pieces are made as well");
  assert.equal(s.layerId, undefined, "layer 0 is the default layer");
  assert.ok(!warnings.some((w) => /Splines were read as straight segments/.test(w)), "nothing is said about pieces when none were made");
  assert.ok(warnings.some((w) => /Splines read with their control points|spline.*control points/i.test(w)), warnings.join(" | "));
});

test("knots scaled to another parameter range are the same curve, so they are read as a spline too", async () => {
  const knots = clampedKnots(5).map((k) => k * 10 + 100);
  const { project } = await importDxf(asDxf([{ ...wave(), knots }]), "j");
  assert.equal(project.splines?.length, 1);
  const drawn = flattenSpline(project.splines![0]!);
  assert.ok(near(drawn[0]!, CONTROL[0]!) && near(drawn.at(-1)!, CONTROL.at(-1)!), "it starts and ends at its end control points");
});

test("the tolerance is the file's fit tolerance in the file's units, clamped to 0.01 to 100 mm, and 1 mm when the file gives none; the units set the control points too", async () => {
  const mm = async (tolerance: number | null) => (await importDxf(asDxf([{ ...wave(), tolerance }]), "j")).project.splines![0]!.tolerance;
  assert.equal(await mm(null), 1, "none given: the 1 mm an imported spline has always been drawn to");
  assert.equal(await mm(0.001), 0.01, "too fine: the least a spline may have");
  assert.equal(await mm(500), 100, "too coarse: the most");
  assert.equal(await mm(0), 1, "a zero or negative tolerance is not one");
  assert.equal(await mm(-3), 1);
  const inches = (await importDxf(asDxf([{ controlPoints: CONTROL.map(([x, y]) => [x / 25.4, -y / 25.4] as [number, number]), tolerance: 0.1 }], 1), "j")).project.splines![0]!;
  assert.ok(near(inches.controlPoints[2]!, CONTROL[2]!, 1e-6), "inches become millimetres");
  assert.ok(Math.abs(inches.tolerance - 2.54) < 1e-9, "and so does the tolerance: 0.1 inch is 2.54 mm");
});

test("each spline of a file has its own tolerance, in the order of the file, and one that gives none has 1 mm without moving the others'", async () => {
  const { project } = await importDxf(asDxf([{ ...wave(), tolerance: 0.5 }, { ...wave(), tolerance: null }, { ...wave(), tolerance: 2 }]), "j");
  assert.deepEqual(project.splines!.map((s) => s.tolerance), [0.5, 1, 2]);
  // A spline left out beside them (weights) still takes its place in the order.
  const mixed = await importDxf(asDxf([{ ...wave(), tolerance: 0.5 }, { ...wave(), flags: 8 | 4, tolerance: 7 }, { ...wave(), tolerance: 2 }]), "j");
  assert.deepEqual(mixed.project.splines!.map((s) => s.tolerance), [0.5, 2], "the rational one's 7 is not given to the next");
});

test("a tolerance is taken only from the SPLINE it is written in: a group 44 of another entity after it is not the spline's", async () => {
  const text = asDxf([{ ...wave(), tolerance: 0.5 }]);
  const after = ["0", "CIRCLE", "8", "0", "10", "100", "20", "100", "40", "50", "44", "9"].join("\n") + "\n";
  const { project } = await importDxf(text.replace("0\nENDSEC\n0\nEOF", after + "0\nENDSEC\n0\nEOF"), "j");
  assert.equal(project.circles.length, 1, "the other entity is read");
  assert.equal(project.splines![0]!.tolerance, 0.5);
  const noTolerance = await importDxf(asDxf([{ ...wave(), tolerance: null }]).replace("0\nENDSEC\n0\nEOF", after + "0\nENDSEC\n0\nEOF"), "j");
  assert.equal(noTolerance.project.splines![0]!.tolerance, 1, "and one that gives none keeps 1 mm whatever follows it");
});

test("a spline alone, far from the origin, is brought back too: it is what shows how far the drawing lies", async () => {
  const far: Spline = { controlPoints: [[500000, 6900000], [500150, 6900100], [500300, 6900050], [500450, 6900200], [500600, 6900000]], tolerance: 0.5 };
  const { project } = await importDxf(asDxf([far], 6), "j");
  assert.equal(project.lines.length, 0);
  assert.ok(project.coordinateSystems?.project, "the project origin records where it was");
  assert.ok(Math.max(...project.splines![0]!.controlPoints.flat().map(Math.abs)) < 5_000_000, "near the origin");
});

test("a spline on a layer of the file is on that layer here, with the layer's hidden state", async () => {
  const dxf = asDxf([{ ...wave(), layer: "A-CURVE" }, { ...wave(), layer: "0" }]).replace("0\nSECTION\n2\nENTITIES\n", "0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n1\n0\nLAYER\n2\nA-CURVE\n70\n1\n62\n7\n6\nCONTINUOUS\n0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n");
  const { project } = await importDxf(dxf, "j");
  assert.equal(project.splines?.length, 2);
  const layer = layersOf(project).find((l) => l.name === "A-CURVE")!;
  assert.ok(layer, "the layer is made");
  assert.equal(layer.visible, false, "frozen in the file, hidden here");
  assert.equal(project.splines!.filter((s) => s.layerId === layer.id).length, 1, "one spline on it, the other on the default layer");
});

test("every other SPLINE is read as straight pieces within a millimetre, with the warning, as before: other degrees, other knots, closed or periodic, too few or too many control points; weights and fit points only are named and left out", async () => {
  const unevenKnots = [0, 0, 0, 0, 1, 5, 6, 6, 6]; // five control points, a cubic: nine knots, not uniform
  const cases: [string, Spline][] = [
    ["a quadratic", { ...wave(), degree: 2, knots: clampedKnots(5, 2) }],
    ["uneven knots", { ...wave(), knots: unevenKnots }],
    ["closed", { ...wave(), flags: 8 | 1 }],
    ["periodic", { ...wave(), flags: 8 | 2 }],
    ["three control points", { controlPoints: CONTROL.slice(0, 3).map(fileXY), degree: 2, knots: clampedKnots(3, 2) }],
    ["201 control points", { controlPoints: Array.from({ length: 201 }, (_, i): [number, number] => [i * 100, (i % 7) * 50]) }],
  ];
  for (const [name, spline] of cases) {
    const { project, warnings } = await importDxf(asDxf([spline]), "j");
    assert.equal(project.splines, undefined, `${name}: not a spline object`);
    assert.ok(project.lines.length > 1, `${name}: pieces`);
    assert.ok(warnings.some((w) => /Splines were read as straight segments within 1 mm of the curve/.test(w)), `${name}: the warning`);
  }
  // A line beside them, so the file has geometry when the spline is left out.
  const line = ["0", "LINE", "8", "0", "10", "0", "20", "0", "11", "1000", "21", "0"];
  const rational = await importDxf(asDxf([{ ...wave(), flags: 8 | 4 }], 4, line), "j");
  assert.equal(rational.project.splines, undefined);
  assert.ok(rational.warnings.some((w) => /Rational splines/.test(w)), "weights: named and left out as before");
  // A cubic of three control points, a cubic with one knot too few, and a control point that is not a number: each is named and left out, not read as a spline object.
  const three = await importDxf(asDxf([{ controlPoints: CONTROL.slice(0, 3).map(fileXY), knots: [0, 0, 0, 0, 1, 1, 1] }], 4, line), "j");
  assert.equal(three.project.splines, undefined, "a cubic needs four control points");
  assert.ok(three.warnings.some((w) => /do not fit together/.test(w)));
  const short = await importDxf(asDxf([{ ...wave(), knots: [0, 0, 0, 0, 1, 2, 2, 2] }], 4, line), "j");
  assert.equal(short.project.splines, undefined, "five control points and a cubic need nine knots, not eight");
  assert.ok(short.warnings.some((w) => /do not fit together/.test(w)));
  const nan = await importDxf(asDxf([{ ...wave(), controlPoints: [[Number.NaN, 0], ...CONTROL.slice(1).map(fileXY)] }], 4, line), "j");
  assert.equal(nan.project.splines, undefined, "a control point that is not a number");
  assert.ok(nan.warnings.some((w) => /not a number/.test(w)));
  const unfit = await importDxf(asDxf([{ ...wave(), degree: 4, knots: clampedKnots(5) }], 4, line), "j");
  assert.equal(unfit.project.splines, undefined, "a degree of 4 with a cubic's knots is not a cubic");
  assert.ok(unfit.warnings.some((w) => /do not fit together/.test(w)), "named and left out as before");
  const fitOnly = await importDxf(asDxf([{ controlPoints: [], knots: [], fitPoints: [[0, 0], [100, 50], [200, 0]] }], 4, line), "j");
  assert.equal(fitOnly.project.splines, undefined);
  assert.ok(fitOnly.warnings.some((w) => /fit points only/.test(w)), "fit points only: named and left out as before");
});

test("a design's own SPLINE in a drawing changed elsewhere (a line added) comes back as a spline with the same control points and tolerance, and writing it again gives the same SPLINE", async () => {
  const demo = validateProject(demonstration("spline-import"));
  const level = demo.levels[0]!.id;
  const made = addSpline(demo, level, CONTROL, 0.25, () => "sp-1").draft;
  const own: ArchitectProject = validateProject(made);
  const dxf = await exportDxf(own);
  const edited = dxf.replace("2\nENTITIES\n", "2\nENTITIES\n0\nLINE\n8\nLEVEL_Ground\n10\n9000\n20\n9000\n11\n9500\n21\n9000\n");
  assert.notEqual(edited, dxf);
  const back = await importDxf(edited, "j");
  assert.equal(back.parametric, false, "the file changed, so the embedded design is not used");
  assert.equal(back.project.splines?.length, 1);
  const s = back.project.splines![0]!;
  s.controlPoints.forEach((c, i) => assert.ok(near(c, CONTROL[i]!, 1e-6), `control point ${i}`));
  assert.equal(s.tolerance, 0.25);
  const again = await exportDxf(back.project);
  const splineRows = (text: string) => { const i = text.indexOf("0\nSPLINE\n"); return text.slice(i, text.indexOf("0\n", text.indexOf("\n30\n", i + 9 * 10) + 4)).split("\n").filter((r) => !/^[A-Za-z]/.test(r) || r === "SPLINE"); };
  assert.ok(again.includes("0\nSPLINE\n"), "written as a SPLINE again");
  assert.equal(splineRows(again).filter((r) => r === "SPLINE").length, 1);
});

test("a spline far from the origin (a survey drawing) is brought back with the lines, so the two keep their places", async () => {
  const far: Spline = { controlPoints: [[500000, 6900000], [500150, 6900100], [500300, 6900050], [500450, 6900200], [500600, 6900000]], tolerance: 0.5 };
  const withLine = asDxf([far], 6, ["0", "LINE", "8", "0", "10", "500000", "20", "6900000", "11", "500600", "21", "6900000"]); // units code 6: metres; 600 m across, within what a design holds (1000 m)
  const { project, warnings } = await importDxf(withLine, "j");
  assert.equal(project.splines?.length, 1);
  assert.equal(project.lines.length, 1);
  assert.ok(project.coordinateSystems?.project, "the project origin records where it was");
  assert.ok(warnings.some((w) => /farther from the origin than a design reaches/.test(w)));
  const s = project.splines![0]!, l = project.lines[0]!;
  assert.ok(Math.max(...s.controlPoints.map((c) => Math.abs(c[0])), ...s.controlPoints.map((c) => Math.abs(c[1]))) < 5_000_000, "the spline is near the origin, not left in the survey's numbers");
  assert.ok(near(s.controlPoints[0]!, [l.a[0], l.a[1]], 1e-6), "the spline's first control point is where the line's first end is: they kept their relative places");
});
