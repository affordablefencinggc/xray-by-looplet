import { demonstration, revise, validateProject, type ArchitectProject, type Point } from "./model.ts";

/**
 * U-10, every batch field: the demonstration building and, east of it, one more of each kind a batch edit has a field for, so that every field can be set for more than one object and shows "mixed" where the objects differ.
 *   the building (the demonstration)  5 walls at 2700; 3 openings (widths 1800, 2400, 870; heights 2400, 1400, 2100; sills 0, 1000, 0); a slab (150, step 0, Concrete); a roof (bearing 2700, eaves 450); 4 dimensions at -650
 *   added, with fixed ids          a second slab (200, step 100, Timber) at x 12000 to 16000; a second roof (bearing 3000, eaves 600) over it; two more dimensions of the building's walls (offsets -900 and 500); two reference circles (radius 300 and 450)
 *                                  and two curves (radius 1000 and 1500) at x 20000 and beyond; two free dimensions (offsets 650 and 400, the first attached to the ends of the first wall)
 * Everything the fixture adds lies at x 12000 or more, clear of the building (x 0 to 9000).
 */
const id = (n: number) => `00000000-0000-4000-8000-0000000010${String(n).padStart(2, "0")}`;
export const BATCH = {
  slab2: id(1), roof2: id(2), dimensionA: id(3), dimensionB: id(4), circleA: id(5), circleB: id(6), arcA: id(7), arcB: id(8), freeA: id(9), freeB: id(10),
};

export function batchFieldsDesign(jobId = "batch-fields"): ArchitectProject {
  const base = validateProject(demonstration(jobId)), level = base.levels[0]!.id;
  const q = structuredClone(base);
  const footprint: Point[] = [[12000, 0], [16000, 0], [16000, 3000], [12000, 3000]];
  q.slabs.push({ ...structuredClone(base.slabs[0]!), id: BATCH.slab2, name: "Timber slab", points: footprint, thickness: 200, offset: 100, material: "Timber" });
  q.roofs.push({ ...structuredClone(base.roofs[0]!), id: BATCH.roof2, name: "Annexe roof", points: footprint, offset: 3000, eaves: 600, edges: footprint.map(() => ({ pitch: 22.5, gable: false })) });
  // Two more dimensions of the building's walls, so the dimension offsets differ.
  q.dimensions.push({ id: BATCH.dimensionA, revision: 1, wallId: base.walls[4]!.id, offset: -900 }, { id: BATCH.dimensionB, revision: 1, wallId: base.walls[4]!.id, offset: 500 });
  q.circles.push({ id: BATCH.circleA, revision: 1, levelId: level, center: [20000, 1000], radius: 300 }, { id: BATCH.circleB, revision: 1, levelId: level, center: [21500, 1000], radius: 450 });
  q.arcs.push(
    { id: BATCH.arcA, revision: 1, levelId: level, center: [20000, 4000], radius: 1000, startAngle: 0, endAngle: Math.PI / 2, clockwise: false },
    { id: BATCH.arcB, revision: 1, levelId: level, center: [23000, 4000], radius: 1500, startAngle: 0, endAngle: Math.PI, clockwise: false },
  );
  const first = base.walls[0]!;
  q.freeDimensions = [
    ...(q.freeDimensions ?? []),
    { id: BATCH.freeA, revision: 1, levelId: level, a: first.a, b: first.b, offset: 650 },
    { id: BATCH.freeB, revision: 1, levelId: level, a: [12000, -1500], b: [16000, -1500], offset: 400 },
  ];
  return revise(base, q);
}
