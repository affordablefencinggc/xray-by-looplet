// Fixtures for the self-walk: (1) a design whose layer names are awkward (quotes, a colon, angle brackets, an ampersand, an accent, a slash, and one at the 120
// character limit), (2) a design with 150 walls of three layers. Plain numbers; accepted by the app's own validateProject before they are written. The files
// are kept ASCII: the accent is written as a JSON \u escape.
// Run: node --experimental-strip-types make-selfwalk-fixture.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { emptyProject, validateProject } from "../../../../src/studio/architect/model.ts";

const here = dirname(fileURLToPath(import.meta.url));
const BACKSLASH = String.fromCharCode(92), E_ACUTE = String.fromCharCode(233);
export const ODD_LAYERS = [`Brick "A" : <1> & caf${E_ACUTE}`, "W".repeat(120), `Timber/cladding${BACKSLASH}x`];
function project(id, name, walls) {
  const p = emptyProject(id);
  p.name = name; p.levels = [{ id: "level-ground", name: "Ground", elevation: 0, height: 2700 }];
  p.walls = walls.map((w, i) => ({ id: `wall-${i + 1}`, revision: 1, ...(w.status ? { lifecycle: { status: w.status, reference: "Synthetic self-walk fixture" } } : {}), levelId: "level-ground", name: `Wall ${i + 1}`, a: w.a, b: w.b, height: 2700,
    layers: [{ id: `layer-${i + 1}`, name: w.layer, thickness: 200, kind: "solid", hatch: "brick", densityKgM3: null, rateM2: null, supplierReference: "", rateRevision: "", wastePercent: 0 }] }));
  p.notes = "Synthetic R-04 self-walk fixture. No customer plan, address or imagery.";
  return validateProject(JSON.parse(JSON.stringify(p)));
}
const ascii = (text) => text.replace(/[^\x20-\x7e\n]/g, (ch) => `${BACKSLASH}u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`);
const statuses = ["existing", "new", "demolished", "repaired", null];
const odd = project("r04-selfwalk-odd", "R-04 self-walk odd layer names (synthetic)", [0, 1, 2, 3, 4, 5].map((i) => ({ a: [i * 3000, 0], b: [i * 3000 + 2400, 0], layer: ODD_LAYERS[i % 3], status: statuses[i % 5] })));
const huge = project("r04-selfwalk-huge", "R-04 self-walk 150 walls (synthetic)", Array.from({ length: 150 }, (_, i) => ({ a: [(i % 15) * 3000, Math.floor(i / 15) * 3000], b: [(i % 15) * 3000 + 2400, Math.floor(i / 15) * 3000], layer: ["Brickwork", "Timber cladding", "Face brick"][i % 3], status: statuses[i % 5] })));
mkdirSync(join(here, "..", "fixture"), { recursive: true });
writeFileSync(join(here, "..", "fixture", "r04-selfwalk-odd.json"), ascii(JSON.stringify(odd, null, 2)) + "\n");
writeFileSync(join(here, "..", "fixture", "r04-selfwalk-huge.json"), ascii(JSON.stringify(huge, null, 2)) + "\n");
console.log("written:", odd.walls.length, "odd walls,", huge.walls.length, "huge walls");
