// Builds the four synthetic designs the R-09 journey measures. Every number is a plain millimetre value written in r09-geometry.mjs (and, for the
// house, journey-geometry.mjs, a byte-for-byte copy of the R-03 package's file); nothing is derived from the app's own geometry code.
// Run: node --experimental-strip-types make-fixtures.mjs   (writes ../fixture/*.json after validateProject accepts each)
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { emptyProject, validateProject } from "../../../../src/studio/architect/model.ts";
import { DESIGN } from "./journey-geometry.mjs";
import { RINGS } from "./r09-geometry.mjs";

const here = dirname(fileURLToPath(import.meta.url));
mkdirSync(join(here, "..", "fixture"), { recursive: true });
const existing = { status: "existing", reference: "Synthetic R-09 fixture wall" };
const layer = (thickness, id) => ({ id, name: "Brickwork", thickness, kind: "solid", hatch: "brick", densityKgM3: null, rateM2: null, supplierReference: "", rateRevision: "", wastePercent: 0 });

function write(name, project) {
  const valid = validateProject(JSON.parse(JSON.stringify(project)));
  writeFileSync(join(here, "..", "fixture", name), JSON.stringify(valid, null, 2) + "\n");
  console.log(name, ":", valid.walls.length, "walls,", valid.openings.length, "openings,", valid.slabs.length, "slabs");
}

// 1. The house: the R-03 design (6000 x 4000 mm ring of 200 mm walls, a door, a void aperture, a concave terrace slab), renamed for this proof.
{
  const p = emptyProject("r09-house");
  p.name = "R-09 measure house (synthetic)";
  p.levels = [{ id: DESIGN.levelId, name: "Ground", elevation: 0, height: DESIGN.levelHeightMm }];
  p.walls = DESIGN.walls.map((wall) => ({ id: wall.id, revision: 1, lifecycle: existing, levelId: DESIGN.levelId, name: wall.name, a: wall.a, b: wall.b, height: DESIGN.levelHeightMm, layers: [layer(DESIGN.wallThicknessMm, "layer-" + wall.id)] }));
  p.openings = DESIGN.openings.map((o) => ({ id: o.id, revision: 1, lifecycle: o.kind === "void" ? undefined : { status: "repaired", reference: "Synthetic R-09 door" }, wallId: o.wallId, tag: o.tag, kind: o.kind, offset: o.offsetMm, width: o.widthMm, height: o.heightMm, sill: o.sillMm, hinge: "left", swing: "in" }));
  p.slabs = [{ id: DESIGN.slab.id, revision: 1, lifecycle: { status: "new", reference: "Synthetic R-09 slab" }, levelId: DESIGN.levelId, name: "Terrace slab", points: DESIGN.slab.points, thickness: DESIGN.slab.thicknessMm, offset: 0, material: "Concrete" }];
  p.notes = "Synthetic R-09 measure fixture. No customer plan, address or imagery.";
  write("r09-house.json", p);
}

// 2 to 4. A closed ring of four walls (mitred corners): irregular fractional millimetres, tiny, huge.
for (const [key, ring] of Object.entries(RINGS)) {
  const p = emptyProject("r09-" + key);
  p.name = ring.name;
  p.levels = [{ id: "level-ground", name: "Ground", elevation: 0, height: ring.heightMm }];
  const a = [[0, 0], [ring.widthMm, 0], [ring.widthMm, ring.depthMm], [0, ring.depthMm]];
  p.walls = a.map((from, i) => ({ id: "wall-" + (i + 1), revision: 1, lifecycle: existing, levelId: "level-ground", name: "Wall " + (i + 1), a: from, b: a[(i + 1) % 4], height: ring.heightMm, layers: [layer(ring.thicknessMm, "layer-" + (i + 1))] }));
  p.notes = "Synthetic R-09 measure fixture (" + key + "). No customer plan, address or imagery.";
  write("r09-" + key + ".json", p);
}
