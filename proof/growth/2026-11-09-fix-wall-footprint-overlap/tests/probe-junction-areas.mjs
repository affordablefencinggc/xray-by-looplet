// Executed probe: the areas the footprints of junctions share, measured with the app's own geometry (geometry.ts), against the arithmetic written in wallFootprintOverlap.test.ts.
// Every footprint is the centre line widened by the wall thickness with square ends. Prints a table and writes probe-junction-areas.json.
//   node --experimental-strip-types probe-junction-areas.mjs   (Node 22+ strips the types itself)
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { polygonArea, polygonIntersection, rectangle } from "../../../../src/studio/architect/geometry.ts";
import { MIN_SHARED_M2, wallSolidOverlap } from "../../../../src/studio/architect/wallFootprintOverlap.ts";

const t = 200, h = t / 2;
const shared = (a0, a1, b0, b1, ta = t, tb = t) => polygonArea(polygonIntersection(rectangle(a0, a1, -ta / 2, ta / 2), rectangle(b0, b1, -tb / 2, tb / 2)));
const wall = (id, a, b, thickness = t) => ({ id, revision: 1, levelId: "l", name: id, a, b, height: 2700, layers: [{ id: "x", name: "x", thickness, kind: "solid" }] });
const rad = (deg) => deg * Math.PI / 180;
const rows = [];
const add = (what, mm2, arithmetic, expected, reported) => rows.push({ what, sharedMm2: Math.round(mm2 * 1000) / 1000, sharedM2: Math.round(mm2) / 1e6, arithmetic, expectedMm2: expected, reportedAsOverlap: reported });
const w = (a, b, c, d) => [wall("a", a, b), wall("b", c, d)];
{ const [a, b] = w([0, 0], [5000, 0], [5000, 0], [5000, 4000]); add("L corner, 200 mm walls meeting at their ends", shared(a.a, a.b, b.a, b.b), "(h) x (h) = 100 x 100", h * h, wallSolidOverlap(a, b) !== null); }
{ const [a, b] = w([0, 0], [5000, 0], [2500, 0], [2500, 4000]); add("T, b ends on the centre line of a", shared(a.a, a.b, b.a, b.b), "t x h = 200 x 100", t * h, wallSolidOverlap(a, b) !== null); }
{ const [a, b] = w([0, 0], [5000, 0], [2500, -2000], [2500, 2000]); add("cross, two walls through each other", shared(a.a, a.b, b.a, b.b), "t x t = 200 x 200", t * t, wallSolidOverlap(a, b) !== null); }
for (const deg of [1, 4, 5, 10]) {
  const r = rad(deg); const [a, b] = w([0, 0], [5000, 0], [5000, 0], [5000 + 5000 * Math.cos(r), 5000 * Math.sin(r)]);
  add(`kink of ${deg} degrees where two walls meet end to end`, shared(a.a, a.b, b.a, b.b), "h^2 x tan(angle) / 2", h * h * Math.tan(r) / 2, wallSolidOverlap(a, b) !== null);
}
{ const [a, b] = w([0, 0], [6000, 0], [0, 100], [6000, 100]); add("parallel, centre lines 100 mm apart, 6000 mm long", shared(a.a, a.b, b.a, b.b), "(t - 100) x 6000 = 100 x 6000", 100 * 6000, wallSolidOverlap(a, b) !== null); }
{ const [a, b] = w([0, 0], [3000, 0], [0, 2], [3000, 2]); add("parallel, centre lines 2 mm apart, 3000 mm long", shared(a.a, a.b, b.a, b.b), "(t - 2) x 3000 = 198 x 3000", 198 * 3000, wallSolidOverlap(a, b) !== null); }
{ const [a, b] = w([0, 0], [5000, 0], [0, 200], [5000, 200]); add("parallel, faces touching (centre lines one thickness apart)", shared(a.a, a.b, b.a, b.b), "0", 0, wallSolidOverlap(a, b) !== null); }
console.log(`minimum shared area that counts as an overlap: ${MIN_SHARED_M2} m2 = ${MIN_SHARED_M2 * 1e6} mm2`);
for (const r of rows) console.log(`${r.reportedAsOverlap ? "REPORTED " : "silent   "} ${String(r.sharedMm2).padStart(10)} mm2 (${String(r.sharedM2).padStart(8)} m2)  arithmetic ${r.arithmetic} = ${Math.round(r.expectedMm2 * 1000) / 1000}  ${r.what}`);
writeFileSync(join(import.meta.dirname, "probe-junction-areas.json"), JSON.stringify({ schema: "xray.q04-junction-areas/v1", thicknessMm: t, minSharedM2: MIN_SHARED_M2, rows }, null, 2) + "\n");
