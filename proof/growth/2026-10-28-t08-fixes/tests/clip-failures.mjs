// T-08 review fixes: the inputs behind finding 25. Two thin triangles are two valid areas (simple, positive net area, finite corners), yet clipping them against each other makes
// polygon-clipping 0.15.7 throw "Unable to complete output ring ...". Whether it throws depends on the bit patterns of the coordinates, so a translation can make it stop (it does for a shift
// down the page on the pairs below, and not for a shift across it): that is why the pairs are listed here with the shifts they were checked at.
// The pairs came from a deterministic search: triangles with corners on a 10-unit grid, each moved by 0 or by 1e-9 to 1e-5 of a source unit (what a traced corner that was meant to coincide
// with another looks like), 200,000 tries from seed 11, 47 ms.
// Usage: node proof/growth/2026-10-28-t08-fixes/tests/clip-failures.mjs [out.json]
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const { prepareArea, coverShare } = await import(pathToFileURL(resolve(root, "src/studio/takeoffAreaOverlap.ts")).href);

/** [a, b, the shift in x at which the unit tests and the journey use the pair] */
const PAIRS = {
  one: { a: [[30.000000000442377, 39.999990300417586], [39.99999692418075, 40], [9.999999999645256, 40]], b: [[30, 50], [29.999999999184393, 9.99999999962761], [30.00000504430741, 10]], usedAtShiftX: 0 },
  three: { a: [[10, 39.999999999027494], [49.99999999909435, 40.0000000002514], [30, 10]], b: [[10.000000000408107, -4.3483194150030617e-10], [10, 50.000006192925504], [50, 40.000000887783656]], usedAtShiftX: 100 },
};
const SHIFTS = [[0, 0], [100, 0], [0, 100], [64, 0], [128, 0], [256, 0], [200, 200]];
const ring = (points, dx, dy) => points.map(([x, y]) => ({ x: x + dx, y: y + dy }));
const outcome = (pair, dx, dy) => {
  try { return { throws: false, share: Math.round(coverShare(prepareArea({ ring: ring(pair.a, dx, dy) }), prepareArea({ ring: ring(pair.b, dx, dy) })) * 1e4) / 1e4 }; }
  catch (error) { return { throws: true, message: String(error.message).slice(0, 60) }; }
};
const result = { library: "polygon-clipping 0.15.7", pairs: {} };
for (const [name, pair] of Object.entries(PAIRS)) {
  result.pairs[name] = { shifts: SHIFTS.map(([dx, dy]) => ({ dx, dy, ...outcome(pair, dx, dy) })) };
  const used = outcome(pair, pair.usedAtShiftX, 0);
  result.pairs[name].usedAt = { dx: pair.usedAtShiftX, dy: 0, ...used };
  console.log(`${name}: at the shift the tests use (${pair.usedAtShiftX}, 0): ${used.throws ? "THROWS " + used.message : "no throw, share " + used.share}; ${result.pairs[name].shifts.filter((s) => s.throws).length} of ${SHIFTS.length} shifts throw`);
  if (!used.throws) throw new Error(`the pair ${name} no longer makes the clip throw at the shift the tests use`);
}
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(result, null, 2) + "\n");
