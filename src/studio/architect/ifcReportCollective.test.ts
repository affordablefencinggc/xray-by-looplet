import test from "node:test";
import assert from "node:assert/strict";
import { demonstration, revise, validateProject, type ArchitectProject } from "./model.ts";
import { richDesign } from "./richDesign.fixture.ts";
import { addRectangleRoom } from "./parameters.ts";
import { addLocalOrigin, setProjectOrigin } from "./coordinateSystems.ts";
import { exportIfc } from "./ifc.ts";
import { ifcReport, lossSummary, type ConversionReport } from "./conversionReport.ts";

// I-14, the IFC report's collective line. An IFC holds the model: walls with their build-ups, openings, slabs and roofs. The I-14 analysis (proof/growth/2026-11-08-i14-analysis) found seven kinds of design information that
// never reach the file and that the report named nowhere: drawing layers (names and states), parameters and constraints, the project and local origins, the issued drawing set and its history, a saved alteration draft, the
// design's free-text notes, and the project address and design revision. The DXF, PDF and GeoJSON reports each end with one line that covers what they do not write; this is the IFC's. The tests hold the line to the file:
// each of the seven is changed in a copy of a design that holds them all, the IFC file must NOT change (so the report is not claiming a loss the file does not show), and the report must name it.
const normalise = (ifc: string) => ifc.replace(/(FILE_NAME\('[^']*',')[^']*(')/, "$1<time>$2"); // the one line that holds the export time
const words = (r: ConversionReport) => [r.scope, ...r.kept.flatMap((e) => [e.short, e.detail]), ...r.lost.flatMap((e) => [e.short, e.detail])].join(" | ");

/** The C-08 rich design (layers, curves, a block, notes, free dimensions, an issued set, a saved alteration draft) with a parameter-driven room, a project origin, a local origin and the design's notes. */
function everything(): ArchitectProject {
  let p = richDesign("ifc-collective");
  p = addRectangleRoom(p, { levelId: p.levels[0]!.id, origin: [40000, 0], widthName: "Width", width: 4000, depthName: "Depth", depth: 3000 }).project;
  p = revise(p, setProjectOrigin(p, { easting: 500000, northing: 6900000, height: 12 }));
  p = revise(p, addLocalOrigin(p, "Site A", 1000, 2000, 15).draft);
  const q = structuredClone(p);
  q.notes = "Design notes for the test.";
  return validateProject(revise(p, q));
}
const KINDS: { label: string; change: (q: any) => void; words: RegExp }[] = [
  { label: "drawing layers (their names)", change: (q) => { for (const l of q.drawingLayers) l.name += "Z"; }, words: /drawing layers/ },
  { label: "parameters and constraints", change: (q) => { delete q.parameters; delete q.constraints; }, words: /parameters and constraints/ },
  { label: "the project and local origins", change: (q) => { delete q.coordinateSystems; }, words: /project and local origins/ },
  { label: "the issued drawing set and its history", change: (q) => { q.issues = []; delete q.alterationDrafts; }, words: /issued drawing set/ },
  { label: "a saved alteration draft", change: (q) => { delete q.alterationDrafts; }, words: /alteration drafts/ },
  { label: "the design's free-text notes", change: (q) => { q.notes = ""; }, words: /free-text design notes/ },
  { label: "the project address and design revision", change: (q) => { q.address = "Elsewhere"; q.designRevision = "Z"; }, words: /project address and design revision/ },
];

test("the IFC report ends its losses with one collective line, in the words the DXF and PDF reports use, and says what it covers", () => {
  const report = ifcReport(validateProject(demonstration("ifc-collective-demo")));
  const line = report.lost.find((e) => e.id === "editable-design");
  assert.ok(line, "an editable-design entry among the losses");
  assert.equal(line.count, null, "a line about the whole, not a count");
  assert.equal(line.short, "the editable X-Ray design");
  assert.equal(report.lost[0]!.id, "editable-design", "first, as in the DWG and PDF reports");
  for (const kind of KINDS) assert.match(line.detail, kind.words, `the line names ${kind.label}`);
  assert.match(line.detail, /cannot be opened as a design/, "and says an IFC cannot be reopened in X-Ray");
});

test("control: a design that holds all seven kinds, exported twice, gives the same IFC file (the export time apart)", () => {
  const p = everything();
  assert.equal(normalise(exportIfc(structuredClone(p))), normalise(exportIfc(p)));
});

for (const kind of KINDS) {
  test(`${kind.label}: changing it leaves the IFC file as it was (the file does not hold it), and the IFC report names it`, () => {
    const p = everything(), q = structuredClone(p);
    kind.change(q);
    assert.notDeepEqual(q, p, "the change did change the design");
    assert.equal(normalise(exportIfc(q)), normalise(exportIfc(p)), `${kind.label} is not in the IFC file`);
    assert.match(words(ifcReport(p)), kind.words, `${kind.label} is named in the IFC report`);
  });
}

test("the notice after an IFC export names the line", () => {
  const p = validateProject(demonstration("ifc-collective-notice"));
  assert.equal(lossSummary(ifcReport(p)), "IFC export does not carry: the editable X-Ray design, 2 room tags, 4 dimensions, 4 grid lines, hinge side and swing of 2 doors, 1 drawing sheet.");
});

test("what the IFC report listed before is listed still, with the same counts", () => {
  const report = ifcReport(validateProject(demonstration("ifc-collective-counts")));
  assert.deepEqual(Object.fromEntries(report.lost.map((e) => [e.id, e.count])), { "editable-design": null, rooms: 2, dimensions: 4, grids: 4, "door-operation": 2, drawings: 1 });
});
