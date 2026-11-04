// Builds the synthetic design this proof cuts: a closed ring of four 200 mm brick walls (6000 x 4000 mm, mitred corners), a door in the south wall,
// a void aperture (no fixture) in the north wall, and one concave terrace slab with a planter notch. Every coordinate here is a plain number the
// journey reads again on its own (journey-geometry.mjs); nothing is derived from the app's own geometry code.
// Run: node --experimental-strip-types make-fixture.mjs   (writes ../fixture/r03-section-design.json after validateProject accepts it)
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { emptyProject, validateProject } from "../../../../src/studio/architect/model.ts";
import { DESIGN } from "./journey-geometry.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const p = emptyProject(DESIGN.projectId);
p.name = DESIGN.name;
p.levels = [{ id: DESIGN.levelId, name: "Ground", elevation: 0, height: DESIGN.levelHeightMm }];
const layer = { id: "layer-brick", name: "Brickwork", thickness: DESIGN.wallThicknessMm, kind: "solid", hatch: "brick", densityKgM3: null, rateM2: null, supplierReference: "", rateRevision: "", wastePercent: 0 };
const existing = { status: "existing", reference: "Synthetic fixture wall" };
p.walls = DESIGN.walls.map((wall) => ({ id: wall.id, revision: 1, lifecycle: existing, levelId: DESIGN.levelId, name: wall.name, a: wall.a, b: wall.b, height: DESIGN.levelHeightMm, layers: [{ ...layer, id: "layer-" + wall.id }] }));
p.openings = DESIGN.openings.map((o) => ({ id: o.id, revision: 1, lifecycle: o.kind === "void" ? undefined : { status: "repaired", reference: "Synthetic fixture door" }, wallId: o.wallId, tag: o.tag, kind: o.kind, offset: o.offsetMm, width: o.widthMm, height: o.heightMm, sill: o.sillMm, hinge: "left", swing: "in" }));
p.slabs = [{ id: DESIGN.slab.id, revision: 1, lifecycle: { status: "new", reference: "Synthetic fixture slab" }, levelId: DESIGN.levelId, name: "Terrace slab", points: DESIGN.slab.points, thickness: DESIGN.slab.thicknessMm, offset: 0, material: "Concrete" }];
p.notes = "Synthetic R-03 section fixture. No customer plan, address or imagery.";
const valid = validateProject(JSON.parse(JSON.stringify(p)));
mkdirSync(join(here, "..", "fixture"), { recursive: true });
writeFileSync(join(here, "..", "fixture", "r03-section-design.json"), JSON.stringify(valid, null, 2) + "\n");
console.log("fixture written:", valid.walls.length, "walls,", valid.openings.length, "openings,", valid.slabs.length, "slab");
