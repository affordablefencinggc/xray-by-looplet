// Builds the synthetic design this proof saves views of, from the plain numbers in design-model.mjs, and writes it only after the app's own validateProject
// accepts it. Two files: the design (eleven objects: six walls, a door, a window, two slabs, a mono-pitch roof) and the same design edited the way a person
// would edit it (the demolished wall D deleted, a new timber wall G added), used to see what an edit does to a saved view.
// Run: node --experimental-strip-types make-fixture.mjs   (writes ../fixture/*.json)
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { emptyProject, validateProject } from "../../../../src/studio/architect/model.ts";
import { DESIGN, EDITED } from "./design-model.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const life = (status, what) => (status ? { status, reference: `Synthetic R-04 fixture ${what}` } : undefined);

export function buildProject(design) {
  const p = emptyProject(design.projectId);
  p.name = design.name;
  p.levels = [{ id: design.levelId, name: "Ground", elevation: 0, height: design.levelHeightMm }];
  p.walls = design.walls.map((w) => ({
    id: w.id, revision: 1, ...(w.status ? { lifecycle: life(w.status, "wall") } : {}), levelId: design.levelId, name: w.name, a: w.a, b: w.b, height: design.levelHeightMm,
    layers: [{ id: "layer-" + w.id, name: w.layer.name, thickness: design.wallThicknessMm, kind: "solid", hatch: w.layer.hatch, densityKgM3: null, rateM2: null, supplierReference: "", rateRevision: "", wastePercent: 0 }],
  }));
  p.openings = design.openings.map((o) => ({
    id: o.id, revision: 1, ...(o.status ? { lifecycle: life(o.status, o.kind) } : {}), wallId: o.wallId, tag: o.tag, kind: o.kind, offset: o.offsetMm, width: o.widthMm, height: o.heightMm, sill: o.sillMm, hinge: "left", swing: "in",
  }));
  p.slabs = design.slabs.map((s) => ({ id: s.id, revision: 1, ...(s.status ? { lifecycle: life(s.status, "slab") } : {}), levelId: design.levelId, name: s.name, points: s.points, thickness: s.thicknessMm, offset: 0, material: s.material }));
  p.roofs = design.roofs.map((r) => ({
    id: r.id, revision: 1, ...(r.status ? { lifecycle: life(r.status, "roof") } : {}), levelId: design.levelId, name: r.name, points: r.points, offset: r.offsetMm, eaves: 0, fasciaHeight: 0, fasciaThickness: 20,
    gutterEnabled: false, gutterWidth: 125, gutterDepth: 90, gutterThickness: 1.2,
    edges: r.points.map((_, i) => (i === 0 ? { pitch: r.pitchDeg, gable: false } : { pitch: 0, gable: true })),
  }));
  p.notes = "Synthetic R-04 saved-view fixture. No customer plan, address or imagery.";
  return validateProject(JSON.parse(JSON.stringify(p)));
}

if (process.argv[1]?.endsWith("make-fixture.mjs")) {
  mkdirSync(join(here, "..", "fixture"), { recursive: true });
  const base = buildProject(DESIGN), edited = buildProject(EDITED);
  writeFileSync(join(here, "..", "fixture", "r04-design.json"), JSON.stringify(base, null, 2) + "\n");
  writeFileSync(join(here, "..", "fixture", "r04-design-edited.json"), JSON.stringify(edited, null, 2) + "\n");
  console.log("fixture written:", base.walls.length, "walls,", base.openings.length, "openings,", base.slabs.length, "slabs,", base.roofs.length, "roof;", "edited:", edited.walls.length, "walls");
}
