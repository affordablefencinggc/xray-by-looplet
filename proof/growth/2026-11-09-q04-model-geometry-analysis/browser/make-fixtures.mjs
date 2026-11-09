// Q-04: the synthetic designs the journey restores through the real Restore control. Built from plain numbers and written only after the app's own loader (validateProject) accepts them,
// so every fault in them is one the loader ACCEPTS (a bad import or a slip) and only the Design model check can find. No customer plan, address or imagery.
//   node --experimental-strip-types make-fixtures.mjs   (writes ../fixture/*.json and ../fixture/expected.json: the numbers worked out here by arithmetic, not read from the app)
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { emptyProject, validateProject } from "../../../../src/studio/architect/model.ts";

const here = dirname(fileURLToPath(import.meta.url));
const T = 200, H = 2700, LEVEL = "level-ground";
const wall = (id, name, a, b, over = {}) => ({ id, revision: 1, levelId: LEVEL, name, a, b, height: H, layers: [{ id: `layer-${id}`, name: "Brickwork", thickness: T, kind: "solid", hatch: "brick", densityKgM3: null, rateM2: null, supplierReference: "", rateRevision: "", wastePercent: 0 }], ...over });
const slab = (id, name, points) => ({ id, revision: 1, levelId: LEVEL, name, points, thickness: 150, offset: 0, material: "concrete" });
function build(name, edit) {
  const p = emptyProject("q04-" + name);
  p.name = `Q-04 ${name} (synthetic)`;
  p.levels = [{ id: LEVEL, name: "Ground", elevation: 0, height: H }];
  p.walls = [wall("south", "South wall", [0, 0], [6000, 0]), wall("east", "East wall", [6000, 0], [6000, 4000]), wall("north", "North wall", [6000, 4000], [0, 4000]), wall("west", "West wall", [0, 4000], [0, 0])];
  p.openings = [{ id: "door-1", revision: 1, wallId: "south", tag: "D1", kind: "door", offset: 1500, width: 900, height: 2100, sill: 0, hinge: "left", swing: "in" }, { id: "window-1", revision: 1, wallId: "north", tag: "W1", kind: "window", offset: 3000, width: 1200, height: 1200, sill: 900, hinge: "left", swing: "in" }];
  p.slabs = [slab("slab-ground", "Ground slab", [[0, 0], [6000, 0], [6000, 4000], [0, 4000]])];
  p.roomTags = [{ id: "room-main", revision: 1, point: [3000, 2000], levelId: LEVEL, name: "STUDIO" }];
  p.notes = "Synthetic Q-04 fixture. No customer plan, address or imagery.";
  edit?.(p);
  return validateProject(JSON.parse(JSON.stringify(p)));
}
const sound = build("sound");
// The damage, one fault of each class the check names, all accepted by the loader:
const damaged = build("damaged", (p) => {
  p.walls.push(wall("east-copy", "East wall copy", [6000, 0], [6000, 4000]));                // duplicate-wall: drawn between the same two points
  p.walls.push(wall("north-extra", "North extra", [1000, 4000], [3500, 4000]));              // overlapping-walls: along the north wall for 2500 mm
  p.walls[3] = wall("west", "West wall", [0, 4000], [0, 250]);                               // room-not-enclosed: stops 250 mm short of the south wall
  p.slabs.push(slab("slab-patio", "Patio slab", [[4000, 0], [8000, 0], [8000, 4000], [4000, 4000]])); // overlapping-slabs: 2000 x 4000 mm shared
});
// Overlaps the check is not built to see (solids share volume but the walls are not on one line): recorded as observations, not as passes.
const offset = build("offset-overlap", (p) => {
  p.walls.push(wall("south-parallel", "South parallel", [0, 100], [6000, 100]));              // 100 mm off the south wall's centre line, both 200 mm thick
  p.walls.push(wall("east-near", "East near", [6002, 500], [6002, 3500]));                    // 2 mm off the east wall's line, both 200 mm thick
});
// Independent arithmetic (plain numbers), for the numbers the check must quote:
const facem2 = (len) => len * H / 1e6;
const expected = {
  duplicate: { overlapMm: 4000, listedM2: facem2(4000) * 2, drawnM2: facem2(4000) },
  overlappingWalls: { overlapMm: 2500, listedM2: facem2(6000) + facem2(2500), drawnM2: facem2(6000) + facem2(2500) - 2500 * H / 1e6 },
  openCorner: { wallEnd: [0, 250], gapMm: 250, clearMm: 250 - T / 2 },
  overlappingSlabs: { overlapM2: 2 * 4, listedM2: 6 * 4 + 4 * 4, coveredM2: 6 * 4 + 4 * 4 - 8 },
  offsetOverlap: { southParallelSharedStripMm: 100, sharedM2InPlan: (T - 100) * 6000 / 1e6, eastNearSharedWidthMm: T - 2, eastNearOverlapMm: 3000 },
};
mkdirSync(join(here, "..", "fixture"), { recursive: true });
for (const [file, project] of [["q04-sound.json", sound], ["q04-damaged.json", damaged], ["q04-offset-overlap.json", offset]]) writeFileSync(join(here, "..", "fixture", file), JSON.stringify(project, null, 2) + "\n");
writeFileSync(join(here, "..", "fixture", "expected.json"), JSON.stringify(expected, null, 2) + "\n");
console.log("fixtures written:", { sound: sound.walls.length, damaged: damaged.walls.length, offset: offset.walls.length, expected });
