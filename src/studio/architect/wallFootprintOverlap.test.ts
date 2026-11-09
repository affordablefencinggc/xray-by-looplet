import test from "node:test";
import assert from "node:assert/strict";
import type { Wall } from "./model.ts";
import { MIN_SHARED_M2, PARALLEL_LIMIT_DEG, describeWallSolidOverlap, wallSolidOverlap } from "./wallFootprintOverlap.ts";

// Q-04 (wall solids): two walls whose solids overlap although they do not lie on one line. The footprint of a wall is its centre line widened by its
// thickness with square ends, the same definition the room finder uses. Every expected number below is plain arithmetic on that definition.
const wall = (id: string, a: [number, number], b: [number, number], thickness = 200): Wall => ({
  id, revision: 1, levelId: "lvl-1", name: id, a, b, height: 2700,
  layers: [{ id: "l-" + id, name: "Brickwork", thickness, kind: "solid", hatch: "brick", densityKgM3: null, rateM2: null, supplierReference: "", rateRevision: "", wastePercent: 0 }],
} as unknown as Wall);
const m2 = (mm2: number) => mm2 / 1e6;
const close = (found: number, want: number, what: string, tol = 1e-6) => assert.ok(Math.abs(found - want) <= tol, `${what}: found ${found}, expected ${want}`);

test("two 200 mm walls whose centre lines are 100 mm apart share a 100 mm strip over their whole length", () => {
  // Footprints: a covers y in [-100, 100], b covers y in [0, 200]; the shared strip is y in [0, 100] = 100 mm deep, over x in [0, 6000] = 6000 mm.
  // Area = 100 * 6000 = 600000 mm2 = 0.6 m2.
  const found = wallSolidOverlap(wall("south", [0, 0], [6000, 0]), wall("parallel", [0, 100], [6000, 100]));
  assert.ok(found, "the overlap is found");
  close(found.sharedM2, m2(100 * 6000), "shared m2");
  close(found.sharedLengthMm, 6000, "shared length");
  close(found.centreLinesApartMm, 100, "centre lines apart");
  close(found.angleDeg, 0, "angle");
});

test("a wall only 2 mm off the line of another is not 'on the same line' to the old test, but the solids share 198 mm of depth", () => {
  // a covers y in [-100, 100]; b (centre line y = 2) covers y in [-98, 102]; shared y in [-98, 100] = 198 mm, over x in [0, 3000]: 198 * 3000 = 594000 mm2 = 0.594 m2.
  const found = wallSolidOverlap(wall("east", [0, 0], [3000, 0]), wall("near", [0, 2], [3000, 2]));
  assert.ok(found);
  close(found.sharedM2, m2(198 * 3000), "shared m2");
  close(found.sharedLengthMm, 3000, "shared length");
  close(found.centreLinesApartMm, 2, "centre lines apart");
});

test("a shorter wall beside a longer one shares only the length they have in common", () => {
  // a: x 0..5000 at y 0; b: x 3000..8000 at y 100, both 200 mm. Common length x in [3000, 5000] = 2000 mm; depth 100 mm; area 200000 mm2 = 0.2 m2.
  const found = wallSolidOverlap(wall("a", [0, 0], [5000, 0]), wall("b", [3000, 100], [8000, 100]));
  assert.ok(found);
  close(found.sharedM2, m2(100 * 2000), "shared m2");
  close(found.sharedLengthMm, 2000, "shared length");
});

test("walls of different thickness: the depth is half of each thickness minus the distance between the centre lines", () => {
  // a is 110 mm (half 55), b is 200 mm (half 100), centre lines 120 mm apart: depth = 55 + 100 - 120 = 35 mm over 4000 mm = 140000 mm2 = 0.14 m2.
  const found = wallSolidOverlap(wall("thin", [0, 0], [4000, 0], 110), wall("thick", [0, 120], [4000, 120], 200));
  assert.ok(found);
  close(found.sharedM2, m2(35 * 4000), "shared m2");
});

test("the result does not depend on the direction the walls are drawn in, or on which one is first", () => {
  const a = wall("a", [0, 0], [6000, 0]), b = wall("b", [6000, 100], [0, 100]);
  const ab = wallSolidOverlap(a, b), ba = wallSolidOverlap(b, a);
  assert.ok(ab && ba);
  close(ab.sharedM2, 0.6, "a then b");
  close(ba.sharedM2, 0.6, "b then a");
  close(ab.sharedLengthMm, 6000, "a then b length");
  close(ba.sharedLengthMm, 6000, "b then a length");
});

test("it is not tied to the axes: a 3-4-5 diagonal pair 100 mm apart shares 100 mm over 5000 mm", () => {
  // a runs (0,0) to (3000,4000): length 5000, direction (0.6, 0.8), left normal (-0.8, 0.6). b is a shifted by 100 * (-0.8, 0.6) = (-80, 60).
  // Two 200 mm strips whose centre lines are 100 mm apart share 100 mm of depth over the 5000 mm they cover together: 500000 mm2 = 0.5 m2.
  const found = wallSolidOverlap(wall("a", [0, 0], [3000, 4000]), wall("b", [-80, 60], [2920, 4060]));
  assert.ok(found);
  assert.ok(Math.abs(found.sharedM2 - 0.5) < 1e-6, `shared ${found.sharedM2}`);
  assert.ok(Math.abs(found.sharedLengthMm - 5000) < 1e-3, `length ${found.sharedLengthMm}`);
  assert.ok(Math.abs(found.centreLinesApartMm - 100) < 1e-6);
});

test("walls a few degrees off parallel that still share a long stretch are found; the angle is reported", () => {
  // b leaves a's centre line at the west end and rises 1 degree: over 6000 mm it ends 6000 * tan(1 deg) = 104.7 mm above the line. The depth shared at distance x is about
  // 200 - x * tan(1 deg) mm, so the area is about 200 * 6000 - tan(1 deg) * 6000^2 / 2 = 1200000 - 314190 = 885810 mm2 = 0.886 m2.
  const rise = 6000 * Math.tan(Math.PI / 180);
  const found = wallSolidOverlap(wall("a", [0, 0], [6000, 0]), wall("b", [0, 0], [6000, rise]));
  assert.ok(found, "a 1 degree wedge of two long walls is an overlap");
  close(found.sharedM2, 0.886, "shared m2", 0.01);
  close(found.angleDeg, 1, "angle", 0.01);
});

// ---- controls: these must NOT be reported ----------------------------------------------------------------------------------------------

test("walls that only touch face to face are not an overlap (centre lines exactly one thickness apart)", () => {
  // Footprints y in [-100, 100] and y in [100, 300]: they share the line y = 100, no area.
  assert.equal(wallSolidOverlap(wall("a", [0, 0], [5000, 0]), wall("b", [0, 200], [5000, 200])), null);
  // Unequal thicknesses touching: 110 mm and 200 mm, centre lines 55 + 100 = 155 mm apart.
  assert.equal(wallSolidOverlap(wall("a", [0, 0], [5000, 0], 110), wall("b", [0, 155], [5000, 155], 200)), null);
});

test("walls that sit apart are not an overlap", () => {
  assert.equal(wallSolidOverlap(wall("a", [0, 0], [5000, 0]), wall("b", [0, 300], [5000, 300])), null);
  assert.equal(wallSolidOverlap(wall("a", [0, 0], [5000, 0]), wall("b", [0, 4000], [5000, 4000])), null);
  // Same line but apart along it, and end to end on one line.
  assert.equal(wallSolidOverlap(wall("a", [0, 0], [2000, 0]), wall("b", [2500, 0], [5000, 0])), null);
  assert.equal(wallSolidOverlap(wall("a", [0, 0], [2500, 0]), wall("b", [2500, 0], [5000, 0])), null);
});

test("a corner, a T and a cross are junctions, not overlaps, even though the footprints share a small square", () => {
  // L corner of two 200 mm walls meeting at their ends: the footprints share (100 x 100) mm = 0.01 m2, exactly MIN_SHARED_M2: a junction, and 90 degrees apart anyway.
  assert.equal(wallSolidOverlap(wall("a", [0, 0], [5000, 0]), wall("b", [5000, 0], [5000, 4000])), null);
  // T: b ends on a's centre line in the middle of a (shares 200 x 100 mm = 0.02 m2).
  assert.equal(wallSolidOverlap(wall("a", [0, 0], [5000, 0]), wall("b", [2500, 0], [2500, 4000])), null);
  // Cross: two walls crossing in the middle (shares 200 x 200 mm = 0.04 m2).
  assert.equal(wallSolidOverlap(wall("a", [0, 0], [5000, 0]), wall("b", [2500, -2000], [2500, 2000])), null);
  // 45 degrees and 10 degrees are still junctions: beyond the parallel limit.
  assert.equal(wallSolidOverlap(wall("a", [0, 0], [5000, 0]), wall("b", [2500, 0], [2500 + 3000, 3000])), null);
  assert.equal(wallSolidOverlap(wall("a", [0, 0], [5000, 0]), wall("b", [2500, 0], [2500 + 4000 * Math.cos(10 * Math.PI / 180), 4000 * Math.sin(10 * Math.PI / 180)])), null);
});

test("a slight kink where two walls meet end to end is a sliver, not an overlap", () => {
  // Two 200 mm walls meeting at (5000, 0), the second turning 4 degrees: the footprints share a wedge of about h^2 * tan(4 deg) / 2 with h = 100 mm, = 5000 * 0.0699 = 350 mm2 = 0.00035 m2.
  const a = Math.PI * 4 / 180;
  const sliver = wallSolidOverlap(wall("a", [0, 0], [5000, 0]), wall("b", [5000, 0], [5000 + 5000 * Math.cos(a), 5000 * Math.sin(a)]));
  assert.equal(sliver, null);
});

test("the limits are the documented ones", () => {
  assert.equal(PARALLEL_LIMIT_DEG, 5);
  assert.equal(MIN_SHARED_M2, 0.01);
});

test("a wall shorter than 1 mm is not judged", () => {
  assert.equal(wallSolidOverlap(wall("a", [0, 0], [5000, 0]), wall("dot", [100, 100], [100, 100])), null);
});

// ---- the words of the finding ---------------------------------------------------------------------------------------------------------

test("the finding names both walls, the shared area, the stretch, the distance between the centre lines and what to do", () => {
  const a = wall("South wall", [0, 0], [6000, 0]), b = wall("Extra wall", [0, 100], [6000, 100]);
  const found = wallSolidOverlap(a, b);
  assert.ok(found);
  const d = describeWallSolidOverlap(a, b, found, "Ground");
  assert.deepEqual(d.elements, ["South wall", "Extra wall"]);
  assert.equal(d.message, 'Walls "South wall" and "Extra wall" on level Ground do not lie on one line, but their solids overlap: they share 0.60 m2 of plan along 6000 mm, '
    + "where their centre lines are 100 mm apart and the walls are 200 mm and 200 mm thick, so two solids fill the same place. "
    + "Move one so their centre lines are at least 200 mm apart (they then only touch), or delete one.");
  assert.deepEqual(d.numbers, { sharedM2: 0.6, sharedLengthMm: 6000, centreLinesApartMm: 100, angleDeg: 0, touchingAtMm: 200 });
});

test("for walls of different thickness the distance that makes them only touch is half of each thickness added", () => {
  const a = wall("thin", [0, 0], [4000, 0], 110), b = wall("thick", [0, 120], [4000, 120], 200);
  const found = wallSolidOverlap(a, b);
  assert.ok(found);
  assert.match(describeWallSolidOverlap(a, b, found, "Ground").message, /at least 155 mm apart/, "55 + 100 = 155 mm");
  assert.equal(describeWallSolidOverlap(a, b, found, "Ground").numbers.touchingAtMm, 155);
});
