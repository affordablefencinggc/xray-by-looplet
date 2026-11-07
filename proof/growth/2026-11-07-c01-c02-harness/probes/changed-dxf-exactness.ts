// Probe (unit level, no browser; run from the repository root: node --experimental-strip-types proof/growth/2026-11-07-c01-c02-harness/probes/changed-dxf-exactness.ts): how exactly do lines, circles and arcs with awkward coordinates come back from a CHANGED DXF (a line added, so the embedded design no longer matches and the drawing is read as geometry)?
import { demonstration, validateProject, revise } from "../../../../src/studio/architect/model.ts";
import { exportDxf, importDxf } from "../../../../src/studio/architect/exchange.ts";

const demo = validateProject(demonstration("exactness")), level = demo.levels[0]!.id;
const q = structuredClone(demo);
const LINE = { a: [12345.678901, -2345.6789] as [number, number], b: [15432.109876, -3456.789012] as [number, number] };
const CIRCLE = { center: [20000.123456, 1000.654321] as [number, number], radius: 321.987654 };
const ARC = { center: [23000.111111, 4000.222222] as [number, number], radius: 1234.567891, startAngle: 0.3141592653589793, endAngle: 2.2, clockwise: false };
q.lines.push({ id: "l1", revision: 1, levelId: level, a: LINE.a, b: LINE.b });
q.circles.push({ id: "c1", revision: 1, levelId: level, center: CIRCLE.center, radius: CIRCLE.radius });
q.arcs.push({ id: "a1", revision: 1, levelId: level, center: ARC.center, radius: ARC.radius, startAngle: ARC.startAngle, endAngle: ARC.endAngle, clockwise: ARC.clockwise });
const design = revise(demo, q);

const dxf = await exportDxf(design);
const edited = dxf.replace("2\nENTITIES\n", "2\nENTITIES\n0\nLINE\n8\nNEW\n10\n100\n20\n100\n11\n200\n21\n100\n");
const back = await importDxf(edited, "j");
const p = back.project;
const near = <T,>(list: T[], pick: (t: T) => number[], want: number[]) => list.map((t) => ({ t, d: Math.hypot(...pick(t).map((v, i) => v - want[i]!)) })).sort((x, y) => x.d - y.d)[0];
const out: string[] = [];
const line = near(p.lines, (l) => [...l.a, ...l.b], [...LINE.a, ...LINE.b])!;
out.push(`line   : nearest imported line differs by ${line.d.toExponential(2)} mm over its two ends (a ${JSON.stringify(line.t.a)} b ${JSON.stringify(line.t.b)})`);
const circle = near(p.circles, (c) => [...c.center, c.radius], [...CIRCLE.center, CIRCLE.radius])!;
out.push(`circle : centre and radius differ by ${circle.d.toExponential(2)} mm (${JSON.stringify(circle.t.center)} r ${circle.t.radius})`);
const arc = near(p.arcs, (a) => [...a.center, a.radius, a.startAngle, a.endAngle], [...ARC.center, ARC.radius, ARC.startAngle, ARC.endAngle])!;
out.push(`arc    : centre, radius and the two angles (rad) differ by ${arc.d.toExponential(2)} (${JSON.stringify(arc.t.center)} r ${arc.t.radius} from ${arc.t.startAngle} to ${arc.t.endAngle} clockwise ${arc.t.clockwise})`);
out.push(`counts : ${p.lines.length} lines, ${p.circles.length} circles, ${p.arcs.length} arcs; parametric ${back.parametric}; warnings: ${back.warnings.length}`);
console.log(out.join("\n"));
// The arc's angles compared modulo a full turn (a CAD file may write 0.314 as -5.969: the same arc).
const turn = 2 * Math.PI, wrap = (d: number) => { const r = ((d % turn) + turn) % turn; return r > Math.PI ? r - turn : r; };
const a = arc.t;
console.log(`arc modulo a turn: start differs by ${Math.abs(wrap(a.startAngle - ARC.startAngle)).toExponential(2)} rad, end by ${Math.abs(wrap(a.endAngle - ARC.endAngle)).toExponential(2)} rad, centre by ${Math.hypot(a.center[0] - ARC.center[0], a.center[1] - ARC.center[1]).toExponential(2)} mm, radius by ${Math.abs(a.radius - ARC.radius).toExponential(2)} mm; sweep ${((wrap(a.endAngle - a.startAngle) + turn) % turn).toFixed(12)} rad against ${(ARC.endAngle - ARC.startAngle).toFixed(12)}`);
