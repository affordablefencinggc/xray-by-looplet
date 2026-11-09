// Q-04 analysis probe: what the Design model check (checkModel) says about a sound room and about faults of the kinds the sentence names ("invalid solids, overlaps and missing faces"),
// including faults it is NOT built to see. Plain node over the app's own loader and check; the arithmetic that says whether a fault is really there is written here, not taken from the app.
//   node --experimental-strip-types probe-what-the-check-sees.mjs   (prints a table and writes probe-what-the-check-sees.json next to it)
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { emptyProject, validateProject } from "../../../../src/studio/architect/model.ts";
import { checkModel, explainRefusedDesign } from "../../../../src/studio/architect/modelCheck.ts";

const T = 200, H = 2700, LEVEL = "level-ground";
const wall = (id, a, b, over = {}) => ({ id, revision: 1, levelId: LEVEL, name: `Wall ${id}`, a, b, height: H, layers: [{ id: `layer-${id}`, name: "Brickwork", thickness: T, kind: "solid", hatch: "brick", densityKgM3: null, rateM2: null, supplierReference: "", rateRevision: "", wastePercent: 0 }], ...over });
const base = () => {
  const p = emptyProject("q04-probe");
  p.name = "Q-04 probe (synthetic)";
  p.levels = [{ id: LEVEL, name: "Ground", elevation: 0, height: H }];
  p.walls = [wall("s", [0, 0], [6000, 0]), wall("e", [6000, 0], [6000, 4000]), wall("n", [6000, 4000], [0, 4000]), wall("w", [0, 4000], [0, 0])];
  p.slabs = [{ id: "slab-1", revision: 1, levelId: LEVEL, name: "Floor", points: [[0, 0], [6000, 0], [6000, 4000], [0, 4000]], thickness: 150, offset: 0, material: "concrete" }];
  p.roomTags = [{ id: "room-1", revision: 1, point: [3000, 2000], levelId: LEVEL, name: "ROOM" }];
  return p;
};
const door = (id, wallId, offset, width) => ({ id, revision: 1, wallId, tag: id.toUpperCase(), kind: "door", offset, width, height: 2100, sill: 0, hinge: "left", swing: "in" });
const variants = [
  { id: "sound", what: "four walls, one slab, one room tag", edit: () => {}, really: "no fault" },
  { id: "duplicate-wall", what: "a wall drawn twice between the same two points", edit: (p) => p.walls.push(wall("s2", [0, 0], [6000, 0])), really: "two surfaces in the same place (overlap 6000 mm)" },
  { id: "collinear-overlap", what: "a second wall along the south wall for 3000 mm", edit: (p) => p.walls.push(wall("s3", [1000, 0], [4000, 0])), really: "overlap 3000 mm" },
  { id: "parallel-offset-100", what: "a second wall parallel to the south wall, 100 mm off its centre line (both 200 mm thick)", edit: (p) => p.walls.push(wall("s4", [0, 100], [6000, 100])), really: "the two 200 mm thick solids share a 100 mm wide strip over 6000 mm (0.6 m2 in plan)" },
  { id: "collinear-2mm-off", what: "a second wall along the south wall, 2 mm off its line", edit: (p) => p.walls.push(wall("s5", [1000, 2], [4000, 2])), really: "the two solids overlap almost fully (198 mm of 200 mm) over 3000 mm" },
  { id: "overlapping-openings", what: "two doors in the south wall whose openings overlap", edit: (p) => { p.openings.push(door("d1", "s", 1000, 900), door("d2", "s", 1500, 900)); }, really: "the openings overlap by 400 mm" },
  { id: "duplicate-opening", what: "the same door entered twice", edit: (p) => { p.openings.push(door("d1", "s", 1000, 900), door("d3", "s", 1000, 900)); }, really: "two identical voids" },
  { id: "open-corner", what: "the west wall stops 250 mm short of the south wall", edit: (p) => { p.walls[3] = wall("w", [0, 4000], [0, 250]); }, really: "the room is not closed (a 250 mm gap at the corner)" },
  { id: "tag-in-wall", what: "the room tag placed inside the north wall", edit: (p) => { p.roomTags[0].point = [3000, 4000]; }, really: "the tag sits in a wall" },
  { id: "overlapping-slabs", what: "a second slab overlapping the first by 2 m x 4 m", edit: (p) => p.slabs.push({ id: "slab-2", revision: 1, levelId: LEVEL, name: "Patio", points: [[4000, 0], [8000, 0], [8000, 4000], [4000, 4000]], thickness: 150, offset: 0, material: "concrete" }), really: "8 m2 of slab counted twice" },
  { id: "zero-length-wall", what: "a wall whose two ends are the same point", edit: (p) => p.walls.push(wall("z", [3000, 2000], [3000, 2000])), really: "a wall with no length" },
  { id: "partition", what: "an interior wall across the room (a normal partition), the room tag moved off it", edit: (p) => { p.walls.push(wall("p", [3000, 0], [3000, 4000])); p.roomTags[0].point = [1500, 2000]; }, really: "no fault" },
  { id: "opening-beyond-wall", what: "a door whose opening runs past the end of its wall", edit: (p) => p.openings.push(door("d4", "s", 5800, 900)), really: "the opening (centred 5800 mm, 900 wide) runs 250 mm past the end of its 6000 mm wall" },
];
const rows = [];
const firstLine = (t) => String(t ?? "").replace(/\s+/g, " ").slice(0, 110);
for (const v of variants) {
  const p = base(); v.edit(p);
  let loaded = null, loadError = null, issues = null, checkError = null, refusal = null;
  try { loaded = validateProject(JSON.parse(JSON.stringify(p))); } catch (e) { loadError = String(e.message ?? e).replace(/\s+/g, " ").slice(0, 160); refusal = explainRefusedDesign(JSON.stringify(p)).map((f) => f.code); }
  if (loaded) { try { issues = checkModel(loaded).map((i) => i.code); } catch (e) { checkError = String(e.message ?? e).slice(0, 160); } }
  rows.push({ id: v.id, what: v.what, really: v.really, loaderAccepts: !!loaded, loadError, refusalFindings: refusal, issues, checkError });
  console.log(`${v.id.padEnd(24)} loader ${loaded ? "accepts" : "REFUSES: " + firstLine(loadError)} | check: ${checkError ? "THROWS " + checkError : issues ? (issues.length ? issues.join(", ") : "(nothing reported)") : "-"}${refusal ? " | explained: " + (refusal.join(", ") || "(nothing)") : ""}`);
}
writeFileSync(join(import.meta.dirname, "probe-what-the-check-sees.json"), JSON.stringify({ schema: "xray.q04-probe/v1", rows }, null, 2) + "\n");
