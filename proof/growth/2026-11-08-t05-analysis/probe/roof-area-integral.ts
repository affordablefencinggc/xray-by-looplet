// T-05 analysis (2026-11-08): is the roof's "sloped surface" quantity the TRUE surface? An independent reading of the number the app prints.
//
// What the app does (src/studio/architect/geometry.ts): roofFaces() clips the eaves-offset outline against every pair of edge planes (Sutherland-Hodgman half-plane clips), and roofSurface() sums, per face, its shoelace
// area for the "projected" figure and a fan of triangle cross products over the face's 3D points for the "sloped" figure (magnitudes, per triangle, from the face's first vertex).
// What this probe does instead: it never builds a face. The roof surface is the lower envelope of the edge planes over the outline offset by the eaves, z(p) = min over the non-gable edges of
// (distance of p inside edge i) x tan(pitch i); a plane of pitch a has a gradient of tan(a), so a patch of plan area A on it has a surface of A / cos(a). The probe lays a grid over the offset outline, finds
// for each cell the plane that is lowest there, and adds cell area / cos(its pitch). The offset outline is rebuilt here from the same rule the app states (each edge pushed out by the eaves, neighbours intersected)
// and its own shoelace area is the independent "projected" figure. So the two numbers compared are: the app's faces against a grid over the planes, on the same outline.
//
//   node --experimental-strip-types --no-warnings roof-area-integral.ts       writes roof-area-integral.out.txt next to this file
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { roofFaces, roofSurface } from "../../../../src/studio/architect/geometry.ts";

type P = [number, number];
type Edge = { pitch: number; gable: boolean };
type RoofIn = { points: P[]; eaves: number; edges: Edge[] };
const here = dirname(fileURLToPath(import.meta.url));
const lines: string[] = [];
const say = (t = "") => { lines.push(t); console.log(t); };

const shoelace = (poly: P[]) => Math.abs(poly.reduce((s, a, i) => { const b = poly[(i + 1) % poly.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const signedTwice = (poly: P[]) => poly.reduce((s, a, i) => { const b = poly[(i + 1) % poly.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
function lineMeet(p1: P, d1: P, p2: P, d2: P): P | null {
  const den = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(den) < 1e-12) return null;
  const t = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / den;
  return [p1[0] + d1[0] * t, p1[1] + d1[1] * t];
}
const inside = (pt: P, poly: P[]) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < ((b[0] - a[0]) * (pt[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

function independent(roof: RoofIn, step = 10) {
  const n = roof.points.length, orient = Math.sign(signedTwice(roof.points));
  const unitDir = (i: number): P => { const a = roof.points[i], b = roof.points[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const inward = (i: number): P => { const d = unitDir(i); return [-d[1] * orient, d[0] * orient]; };
  // the outline pushed out by the eaves: edge i moved against its inward normal, neighbours intersected
  const shifted = (i: number) => ({ p: [roof.points[i][0] - inward(i)[0] * roof.eaves, roof.points[i][1] - inward(i)[1] * roof.eaves] as P, d: unitDir(i) });
  const foot: P[] = roof.points.map((_, i) => { const prev = (i + n - 1) % n, a = shifted(prev), b = shifted(i); return lineMeet(a.p, a.d, b.p, b.d) ?? roof.points[i]; });
  const planes = roof.edges.map((e, i) => ({ i, k: Math.tan((e.pitch * Math.PI) / 180), cos: Math.cos((e.pitch * Math.PI) / 180), gable: e.gable })).filter((p) => !p.gable);
  const height = (pt: P, pl: { i: number; k: number }) => ((pt[0] - roof.points[pl.i][0]) * inward(pl.i)[0] + (pt[1] - roof.points[pl.i][1]) * inward(pl.i)[1]) * pl.k;
  const xs = foot.map((p) => p[0]), ys = foot.map((p) => p[1]);
  let projected = 0, sloped = 0;
  for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step)
    for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) {
      const c: P = [x, y];
      if (!inside(c, foot)) continue;
      let best = planes[0], bz = height(c, best);
      for (const pl of planes.slice(1)) { const z = height(c, pl); if (z < bz) { bz = z; best = pl; } }
      projected += step * step; sloped += (step * step) / (best as { cos: number }).cos;
    }
  return { footShoelaceM2: shoelace(foot) / 1e6, projectedGridM2: projected / 1e6, slopedGridM2: sloped / 1e6, foot };
}

const eavesMm = 450;
const rect = (w: number, h: number): P[] => [[0, 0], [w, 0], [w, h], [0, h]];
const same = (pts: P[], pitch: number, gable = false): Edge[] => pts.map(() => ({ pitch, gable }));
const cases: { name: string; roof: RoofIn }[] = [
  { name: "demonstration roof: 9 x 6 m, 22.5 deg on every edge", roof: { points: rect(9000, 6000), eaves: eavesMm, edges: same(rect(9000, 6000), 22.5) } },
  { name: "rectangle 9 x 6 m, pitches 20 / 35 / 35 / 35", roof: { points: rect(9000, 6000), eaves: eavesMm, edges: [20, 35, 35, 35].map((pitch) => ({ pitch, gable: false })) } },
  { name: "rectangle 9 x 6 m, two gable ends (edges 1 and 3), 30 deg", roof: { points: rect(9000, 6000), eaves: eavesMm, edges: [0, 1, 2, 3].map((i) => ({ pitch: 30, gable: i % 2 === 1 })) } },
  { name: "rectangle 9 x 6 m, flat (0 deg)", roof: { points: rect(9000, 6000), eaves: eavesMm, edges: same(rect(9000, 6000), 0) } },
  { name: "rectangle 9 x 6 m, 60 deg on every edge", roof: { points: rect(9000, 6000), eaves: eavesMm, edges: same(rect(9000, 6000), 60) } },
  { name: "trapezoid 10 m base, 6 m top, 6 m high, 22.5 deg", roof: { points: [[0, 0], [10000, 0], [8000, 6000], [2000, 6000]] as P[], eaves: eavesMm, edges: same([[0, 0], [10000, 0], [8000, 6000], [2000, 6000]], 22.5) } },
  { name: "L-shape 10 x 8 m with a 5 x 4 m notch, 22.5 deg on every edge", roof: { points: [[0, 0], [10000, 0], [10000, 4000], [5000, 4000], [5000, 8000], [0, 8000]] as P[], eaves: eavesMm, edges: same([[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [5, 5]] as P[], 22.5) } },
  { name: "L-shape, same outline, pitches 20 / 25 / 30 / 35 / 40 / 45", roof: { points: [[0, 0], [10000, 0], [10000, 4000], [5000, 4000], [5000, 8000], [0, 8000]] as P[], eaves: eavesMm, edges: [20, 25, 30, 35, 40, 45].map((pitch) => ({ pitch, gable: false })) } },
  { name: "L-shape drawn clockwise, 22.5 deg", roof: { points: ([[0, 0], [10000, 0], [10000, 4000], [5000, 4000], [5000, 8000], [0, 8000]] as P[]).reverse(), eaves: eavesMm, edges: same([[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [5, 5]] as P[], 22.5) } },
  { name: "T-shape (two reflex corners), 22.5 deg", roof: { points: [[0, 0], [12000, 0], [12000, 3000], [8000, 3000], [8000, 8000], [4000, 8000], [4000, 3000], [0, 3000]] as P[], eaves: eavesMm, edges: same(Array.from({ length: 8 }, (_, i) => [i, i] as P), 22.5) } },
];

say("Is the roof's sloped surface the true surface? The app's faces against a grid over the edge planes, on the same eaves-offset outline (10 mm cells; the grid error is well under 0.2 %).");
say(`eaves ${eavesMm} mm on every roof. Areas in m2.`);
say();
say("case".padEnd(66) + "app sloped".padStart(12) + "grid sloped".padStart(12) + "diff %".padStart(8) + "  app plan".padStart(11) + "foot plan".padStart(11) + "grid plan".padStart(11) + "  faces");
const verdicts: string[] = [];
for (const c of cases) {
  const app = roofSurface({ ...c.roof, id: "x" } as never), ind = independent(c.roof, 10), faces = roofFaces({ ...c.roof, id: "x" } as never);
  const diff = ((app.slopedAreaM2 - ind.slopedGridM2) / ind.slopedGridM2) * 100, planDiff = ((app.projectedAreaM2 - ind.footShoelaceM2) / ind.footShoelaceM2) * 100;
  say(c.name.slice(0, 65).padEnd(66) + app.slopedAreaM2.toFixed(3).padStart(12) + ind.slopedGridM2.toFixed(3).padStart(12) + diff.toFixed(2).padStart(8) + app.projectedAreaM2.toFixed(3).padStart(11) + ind.footShoelaceM2.toFixed(3).padStart(11) + ind.projectedGridM2.toFixed(3).padStart(11) + "  " + faces.length);
  verdicts.push(`${Math.abs(diff) < 0.3 && Math.abs(planDiff) < 0.01 ? "agrees " : "DIFFERS"} (sloped ${diff >= 0 ? "+" : ""}${diff.toFixed(2)} %, plan ${planDiff >= 0 ? "+" : ""}${planDiff.toFixed(3)} %)  ${c.name}`);
}
say();
say("Verdict per case (agrees = the app's sloped figure within 0.3 % of the grid and its projected figure within 0.01 % of the outline's own area):");
for (const v of verdicts) say("  " + v);
writeFileSync(join(here, "roof-area-integral.out.txt"), lines.join("\n") + "\n", "ascii");
