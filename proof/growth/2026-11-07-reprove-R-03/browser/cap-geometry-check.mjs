// R-03, the half of "caps and holes" the browser cannot reach: the cap builder (sectionCapSurfaces) on closed solids whose cut faces have a HOLE or a NOTCH,
// measured against areas worked out here with the shoelace formula. An authored design never produces a cut face with a hole inside one mesh (each wall
// piece is a separate prism), so this is where the hole logic is exercised: a square tube (a room's walls as one solid), a concave U slab, and two wall pieces
// either side of a door gap.
// Run: node --experimental-strip-types cap-geometry-check.mjs [--expect-red=hole-filled|cap-over-notch]
import { writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { applyBreak, BREAKS } from "./breaks.mjs";

const here = dirname(fileURLToPath(import.meta.url)), repoRoot = resolve(here, "..", "..", "..", "..");
const redArg = process.argv.find((a) => a.startsWith("--expect-red")), redName = redArg ? redArg.split("=")[1] ?? "hole-filled" : null;

// ---- a tiny closed-mesh builder: polygon rings give the side faces, rectangles/quads give the top and bottom
function mesh(rings, topQuads, y0, y1) {
  const positions = [], indices = [], seen = new Map();
  const vertex = (x, y, z) => { const key = `${x},${y},${z}`; if (!seen.has(key)) { seen.set(key, positions.length / 3); positions.push(x, y, z); } return seen.get(key); };
  for (const ring of rings) for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const a0 = vertex(a[0], y0, a[1]), b0 = vertex(b[0], y0, b[1]), b1 = vertex(b[0], y1, b[1]), a1 = vertex(a[0], y1, a[1]);
    indices.push(a0, b0, b1, a0, b1, a1);
  }
  for (const q of topQuads) {
    const top = q.map((p) => vertex(p[0], y1, p[1])), bottom = q.map((p) => vertex(p[0], y0, p[1]));
    indices.push(top[0], top[1], top[2], top[0], top[2], top[3], bottom[0], bottom[2], bottom[1], bottom[0], bottom[3], bottom[2]);
  }
  return { positions, indices };
}
const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const shoelace = (poly) => Math.abs(poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
let sectionCapSurfaces = null; // the cap builder, imported fresh (after a break is applied in a red run)
function capStats(surfaces, y) {
  let area = 0, offPlane = 0; const centroids = [];
  for (const s of surfaces) {
    for (let i = 0; i < s.positions.length; i += 3) offPlane = Math.max(offPlane, Math.abs(s.positions[i + 1] - y));
    for (let t = 0; t < s.indices.length; t += 3) {
      const a = s.indices[t] * 3, b = s.indices[t + 1] * 3, c = s.indices[t + 2] * 3, p = s.positions;
      area += Math.abs((p[b] - p[a]) * (p[c + 2] - p[a + 2]) - (p[b + 2] - p[a + 2]) * (p[c] - p[a])) / 2;
      centroids.push([(p[a] + p[b] + p[c]) / 3, (p[a + 2] + p[b + 2] + p[c + 2]) / 3]);
    }
  }
  return { count: surfaces.length, area, offPlane, centroids, surfaces };
}
/** How many of a grid of sample points inside the rectangle [x0,z0,x1,z1] lie inside some cap triangle (barycentric test on x and z). */
function covered(stats, r, n = 12) {
  let hit = 0, total = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const px = r[0] + ((i + 0.5) / n) * (r[2] - r[0]), pz = r[1] + ((j + 0.5) / n) * (r[3] - r[1]); total++;
    let any = false;
    for (const s of stats.surfaces) { const p = s.positions; for (let t = 0; t < s.indices.length && !any; t += 3) {
      const a = s.indices[t] * 3, b = s.indices[t + 1] * 3, c = s.indices[t + 2] * 3;
      const d = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2]); if (Math.abs(d) < 1e-12) continue;
      const u = ((p[b + 2] - p[c + 2]) * (px - p[c]) + (p[c] - p[b]) * (pz - p[c + 2])) / d, v = ((p[c + 2] - p[a + 2]) * (px - p[c]) + (p[a] - p[c]) * (pz - p[c + 2])) / d;
      if (u >= 0 && v >= 0 && u + v <= 1) any = true; } if (any) break; }
    if (any) hit++;
  }
  return { hit, total };
}
const plane = (y) => [{ normal: [0, 1, 0], constant: -y }];

const checks = [];
const record = (id, pass, detail) => { checks.push({ id, pass: !!pass, detail }); console.log(`  ${pass ? "ok  " : "FAIL"} ${id}: ${detail}`); };
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

function run() {
  // 1. a square tube: 4 x 4 outside, 2 x 2 hole, 3 high, cut at y = 1.5
  {
    const O = [[-2, -2], [2, -2], [2, 2], [-2, 2]], I = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const m = mesh([O, [...I].reverse()], [[O[0], O[1], I[1], I[0]], [O[1], O[2], I[2], I[1]], [O[2], O[3], I[3], I[2]], [O[3], O[0], I[0], I[3]]], 0, 3);
    const s = capStats(sectionCapSurfaces(m.positions, m.indices, plane(1.5)), 1.5);
    record("tube-cap-area", s.count >= 1 && near(s.area, 12), `a 4x4 square tube with a 2x2 hole is cut at mid height: the cap's triangles add up to ${s.area.toFixed(6)} (shoelace: 16 - 4 = 12), in ${s.count} cap surface(s)`);
    const hole = covered(s, [-0.95, -0.95, 0.95, 0.95]);
    record("tube-hole-not-capped", s.count >= 1 && hole.hit === 0, `${hole.hit} of ${hole.total} sample points inside the 2x2 hole lie under a cap triangle`);
    record("tube-cap-on-plane", s.offPlane < 1e-9, `every cap vertex is on the cutting plane (largest distance ${s.offPlane.toExponential(2)})`);
  }
  // 2. the concave U slab of the fixture (terrace with a planter notch open to the south edge), 0.15 thick, cut mid-slab
  {
    const poly = [[-0.3, -1.5], [2.0, -1.5], [2.0, -0.8], [3.0, -0.8], [3.0, -1.5], [6.3, -1.5], [6.3, 4.3], [-0.3, 4.3]];
    const m = mesh([poly], [rect(-0.3, -1.5, 2.0, -0.8), rect(-0.3, -0.8, 2.0, 4.3), rect(2.0, -0.8, 3.0, 4.3), rect(3.0, -1.5, 6.3, -0.8), rect(3.0, -0.8, 6.3, 4.3)], -0.15, 0);
    const s = capStats(sectionCapSurfaces(m.positions, m.indices, plane(-0.075)), -0.075);
    const want = shoelace(poly);
    record("slab-cap-area", s.count === 1 && near(s.area, want, 1e-6), `the concave slab is cut mid-thickness: the cap adds up to ${s.area.toFixed(6)} m2, the polygon's shoelace area is ${want.toFixed(6)} m2, in ${s.count} cap surface(s)`);
    const notch = covered(s, [2.05, -1.45, 2.95, -0.85]);
    record("slab-notch-not-capped", s.count === 1 && notch.hit === 0, `${notch.hit} of ${notch.total} sample points inside the 1.0 x 0.7 m notch lie under a cap triangle`);
  }
  // 3. a wall in two pieces either side of a 0.9 m door gap, each a closed box, cut at 1.0 m
  {
    const left = rect(-3, -0.1, 0.0, 0.1), right = rect(0.9, -0.1, 3.9, 0.1);
    const mL = mesh([left], [left], 0, 2.7), mR = mesh([right], [right], 0, 2.7);
    const sL = capStats(sectionCapSurfaces(mL.positions, mL.indices, plane(1.0)), 1.0), sR = capStats(sectionCapSurfaces(mR.positions, mR.indices, plane(1.0)), 1.0);
    record("gap-wall-caps", sL.count === 1 && sR.count === 1 && near(sL.area, 3 * 0.2) && near(sR.area, 3 * 0.2), `two wall pieces cut at 1.0 m: caps ${sL.area.toFixed(4)} and ${sR.area.toFixed(4)} m2 (3.0 x 0.2 = 0.6 each)`);
    const gap = { surfaces: [...sL.surfaces, ...sR.surfaces] }, g = covered(gap, [0.05, -0.09, 0.85, 0.09]);
    record("gap-not-capped", g.hit === 0, `${g.hit} of ${g.total} sample points inside the 0.9 m door gap lie under a cap triangle`);
  }
  // 4. an open surface is left uncapped rather than guessed
  {
    const s = sectionCapSurfaces([0, 0, 0, 1, 0, 0, 0, 1, 0], [0, 1, 2], [{ normal: [1, 0, 0], constant: -0.5 }]);
    record("open-cut-left-uncapped", s.length === 0, `a single open triangle cut by a plane yields ${s.length} cap surfaces`);
  }
}

let broke = null, failure = null;
if (redName) { broke = applyBreak(repoRoot, redName); console.log("break applied:", redName, "-", BREAKS[redName].says); }
const done = { value: false };
process.on("exit", () => { if (broke && !done.value) { try { broke.restore(); } catch { /* the caller checks git diff */ } } });
try {
  const url = new URL("../../../../src/studio/modelSection.ts", import.meta.url).href + "?v=" + Date.now();
  sectionCapSurfaces = (await import(url)).sectionCapSurfaces;
  run();
} catch (e) { failure = e; console.error(e); }
let restored = null;
if (broke) { restored = broke.restore(); done.value = true; }
const PLAN = { "hole-filled": ["tube-cap-area", "tube-hole-not-capped"], "cap-over-notch": ["slab-cap-area", "slab-notch-not-capped"] };
const failedIds = checks.filter((c) => !c.pass).map((c) => c.id).sort();
let result;
if (!redName) result = failure || failedIds.length ? "FAIL" : "PASS";
else {
  const want = [...PLAN[redName]].sort();
  result = !failure && JSON.stringify(want) === JSON.stringify(failedIds) ? "PASS (expected red reproduced exactly)" : "FAIL (expected-red mismatch)";
  console.log("predicted to fail:", want.join(", "), "| failed:", failedIds.join(", "));
}
const out = { schema: "xray.r03-cap-geometry/v1", mode: redName ? `expect-red:${redName}` : "green", result, checks, restored, break: redName ? { name: redName, file: BREAKS[redName].file, says: BREAKS[redName].says } : null };
writeFileSync(join(here, "..", redName ? `geometry-expect-red-${redName}.json` : "geometry-green.json"), JSON.stringify(out, null, 2) + "\n");
console.log(`R03 cap geometry ${redName ? "expect-red " + redName : "green"}: ${result}; ${checks.filter((c) => c.pass).length}/${checks.length} checks pass`);
process.exit(result.startsWith("PASS") ? 0 : 1);
