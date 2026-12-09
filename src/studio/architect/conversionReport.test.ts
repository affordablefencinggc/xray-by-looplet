// I-14: every design conversion (DXF, DWG, IFC, vector PDF) states what it supports and what it detects it will lose for THIS design.
// The reports are computed from the design; the tests below also hold each report against the file the exporter actually writes, so a report
// cannot claim to keep something the file does not hold, or claim a loss the file does not show.
import test from "node:test";
import assert from "node:assert/strict";
import { demonstration, uuid, validateProject, type ArchitectProject } from "./model.ts";
import { exportIfc } from "./ifc.ts";
import { exportDxf } from "./exchange.ts";
import { printable } from "./pdfText.ts";
import { conversionReport, dwgReport, dxfReport, ifcReport, lossSummary, pdfReport, type ConversionReport } from "./conversionReport.ts";

const counts = (entries: ConversionReport["kept"]) => Object.fromEntries(entries.map(e => [e.id, e.count]));
const ids = (entries: ConversionReport["kept"]) => entries.map(e => e.id).sort();
const demo = () => demonstration("i14-demo");
/** STEP instance lines of one IFC entity type, e.g. IFCWALL( but not IFCWALLTYPE(. */
const ifcCount = (ifc: string, entity: string) => ifc.split("\n").filter(line => new RegExp("^#\\d+=" + entity + "\\(").test(line)).length;

test("the IFC report of the demonstration keeps its model elements and names each loss with its count", () => {
  const report = ifcReport(demo());
  assert.equal(report.format, "ifc");
  assert.deepEqual(counts(report.kept), { storeys: 1, walls: 5, doors: 2, windows: 1, slabs: 1, roofs: 1 });
  assert.deepEqual(counts(report.lost), { "editable-design": null, rooms: 2, dimensions: 4, grids: 4, "door-operation": 2, drawings: 1 }); // the collective line (ifcReportCollective.test.ts) comes with the counted ones
  assert.equal(report.lost.find(e => e.id === "rooms")!.short, "2 room tags");
  assert.equal(report.lost.find(e => e.id === "door-operation")!.short, "hinge side and swing of 2 doors");
  assert.match(report.lost.find(e => e.id === "rooms")!.detail, /IfcSpace/);
  assert.match(report.scope, /IFC4/);
});

test("the IFC report detects losses the demonstration does not have: drafting, voids, free dimensions, status, rates and demolition intent", () => {
  const p = structuredClone(demo()) as ArchitectProject, level = p.levels[0].id;
  p.lines.push({ id: uuid(), revision: 1, levelId: level, a: [0, -2000], b: [9000, -2000] });
  p.circles.push({ id: uuid(), revision: 1, levelId: level, center: [4500, -3000], radius: 400 });
  p.arcs.push({ id: uuid(), revision: 1, levelId: level, center: [4500, -3000], radius: 800, startAngle: 0, endAngle: 1.5, clockwise: false });
  p.freeDimensions = [{ id: uuid(), revision: 1, levelId: level, a: [0, 0], b: [3000, 0], offset: 500 }];
  p.openings.push({ id: uuid(), revision: 1, wallId: p.walls[1].id, tag: "V01", kind: "void", offset: 2000, width: 900, height: 2100, sill: 0, hinge: "left", swing: "in" });
  p.walls[0].lifecycle = { status: "existing", reference: "Survey 1" };
  p.openings[0].lifecycle = { status: "demolished", reference: "Survey 1" };
  p.openings[0].demolitionDisposition = { kind: "infill", reference: "Brick up" };
  Object.assign(p.walls[1].layers[0], { rateM2: 120, supplierReference: "Synthetic supplier sheet", rateRevision: "R1" });
  p.walls[2].layers[0].supplierReference = "Synthetic supplier sheet";
  const report = ifcReport(validateProject(p));
  assert.equal(counts(report.kept).voids, 1, "an unfilled opening is kept as a void in its wall");
  const lost = counts(report.lost);
  assert.equal(lost.drafting, 3, "one line, one circle and one arc");
  assert.equal(lost.dimensions, 5, "four wall dimensions and one free dimension");
  assert.equal(lost.lifecycle, 2, "the existing wall and the demolished door");
  assert.equal(lost.demolition, 1);
  assert.equal(lost.rates, 2, "two wall layers carry a rate or a supplier reference");
});

test("the IFC report agrees with the IFC file: what it keeps is in the file, what it calls lost is not", () => {
  const p = demo(), report = ifcReport(p), ifc = exportIfc(p), kept = counts(report.kept);
  assert.equal(ifcCount(ifc, "IFCBUILDINGSTOREY"), kept.storeys);
  assert.equal(ifcCount(ifc, "IFCWALL"), kept.walls);
  assert.equal(ifcCount(ifc, "IFCDOOR"), kept.doors);
  assert.equal(ifcCount(ifc, "IFCWINDOW"), kept.windows);
  assert.equal(ifcCount(ifc, "IFCSLAB"), kept.slabs);
  assert.equal(ifcCount(ifc, "IFCROOF"), kept.roofs);
  assert.equal(ifcCount(ifc, "IFCMATERIALLAYERSET"), kept.walls, "one material layer set per wall");
  for (const entity of ["IFCGRID", "IFCANNOTATION", "IFCDIMENSIONCURVE"]) assert.equal(ifcCount(ifc, entity), 0, entity + " is not written, as the report says");
  assert.equal(ifcCount(ifc, "IFCSPACE"), p.roomTags.length, "Finding #76 writes one IfcSpace per authored room tag");
  const doors = ifc.split("\n").filter(line => /^#\d+=IFCDOOR\(/.test(line));
  assert.ok(doors.every(line => /\.DOOR\.,\.[A-Z0-9_]+\./.test(line)), "each door includes its IFC operation type");
});

test("the DXF report keeps the plan and the embedded design, and names what another CAD application will not see", async () => {
  const p = demo(), report = dxfReport(p), dxf = await exportDxf(p);
  assert.deepEqual(ids(report.kept), ["embedded-design", "plan"].sort());
  assert.equal(counts(report.kept).plan, 1, "one level, one plan");
  assert.deepEqual(counts(report.lost), { heights: 5, roofs: 1, linetypes: 5, dimensions: 4, fills: 6, drawings: 1 });
  // Against the file: no DIMENSION entities, AC1027 standard LTYPEs (ByBlock, ByLayer, CONTINUOUS), and standard CAD layers (A-WALL, A-DOOR, A-GLAZ, A-ANNO-DIMS, A-AREA).
  assert.doesNotMatch(dxf, /\n0\nDIMENSION\n/);
  assert.deepEqual([...dxf.matchAll(/\n0\nLTYPE\n[\s\S]*?\n2\n([^\n]+)\n/g)].map(m => m[1]), ["ByBlock", "ByLayer", "CONTINUOUS"]);
  assert.deepEqual([...new Set([...dxf.matchAll(/\nAcDbEntity\n8\n([^\n]+)\n/g)].map(m => m[1]))].sort(), ["0", "A-ANNO-DIMS", "A-ANNO-TEXT", "A-AREA", "A-DOOR", "A-GLAZ", "A-WALL"]);
  // Check group 62 colour on LAYER records and ENTITIES (avoiding false match against hex handle "62" after group 5).
  assert.doesNotMatch(dxf, /\n70\n\d+\n62\n(?!7\n)-?\d+\n/, "no layer colour other than 7: fill colours are not written");
  assert.doesNotMatch(dxf.slice(dxf.indexOf("\n2\nENTITIES\n")), /\n(?:8|100)\n[^\n]+\n62\n/, "no entity colour overrides");
});

test("the DWG report is the DXF drawing without the embedded design, and says the conversion runs only in the desktop app", () => {
  const p = demo(), dxf = dxfReport(p), dwg = dwgReport(p);
  assert.ok(!dwg.kept.some(e => e.id === "embedded-design"), "the translator keeps drawing entities only");
  assert.ok(dwg.lost.some(e => e.id === "editable-design"), "the editable design is named as lost");
  for (const entry of dxf.lost) assert.ok(dwg.lost.some(e => e.id === entry.id && e.count === entry.count), "every DXF loss is a DWG loss too: " + entry.id);
  assert.match(dwg.scope, /desktop app/);
});

test("the PDF report of the demonstration keeps the sheet and loses only the editable design", () => {
  const report = pdfReport(demo());
  assert.deepEqual(ids(report.lost), ["editable-design"]);
  assert.equal(counts(report.kept).viewports, 1);
  assert.match(report.kept.find(e => e.id === "viewports")!.detail, /plan of Ground at 1:50/);
});

test("the PDF report detects text the PDF font cannot draw, levels with no plan on the sheet, and drawing cut off by a viewport frame", () => {
  const p = structuredClone(demo()) as ArchitectProject;
  // Since the Unicode PDF font (2026-10-29) a macron prints as itself; only characters neither embedded font has (Liberation Sans, ZapfDingbats) still print as "?", so the test uses CJK names.
  p.roomTags[0].name = "Room 会议";
  p.address = "1 東京 Street";
  const upper = { id: uuid(), name: "Level 1", elevation: 3000, height: 2700 };
  p.levels.push(upper);
  p.walls.push({ ...structuredClone(p.walls[0]), id: uuid(), levelId: upper.id, name: "Upper wall" });
  const report = pdfReport(validateProject(p)), lost = counts(report.lost);
  assert.equal(lost.characters, 2, "two texts hold a character the font has not got");
  const characters = report.lost.find(e => e.id === "characters")!.detail;
  assert.ok(characters.includes("\"Room 会议\" prints as \"" + printable("Room 会议") + "\"") && characters.includes("Room ??"), "the report shows how the text will print: " + characters);
  assert.equal(printable("Kōwhai room"), "Kōwhai room", "a macron is drawn by the embedded font, so it is not a loss");
  assert.equal(lost.levels, 1, "Level 1 has a wall and no plan on this sheet");
  assert.match(report.lost.find(e => e.id === "levels")!.detail, /Level 1/);
  assert.equal(lost.clipped ?? 0, 0, "nothing is cut off yet");
  const wide = structuredClone(demo()) as ArchitectProject;
  wide.walls[0].b = [40000, 0];
  wide.walls[1].a = [40000, 0];
  const clipped = counts(pdfReport(validateProject(wide)).lost).clipped;
  assert.ok((clipped ?? 0) > 0, "a 40 m wall at 1:50 on A3 runs past the viewport frame and is reported");
});

test("every format is reachable through one function, and the loss summary names each loss with its count", () => {
  const p = demo();
  for (const format of ["dxf", "dwg", "ifc", "pdf"] as const) assert.equal(conversionReport(p, format).format, format);
  assert.equal(lossSummary(ifcReport(p)), "IFC export does not carry: the editable X-Ray design, 2 room tags, 4 dimensions, 4 grid lines, hinge side and swing of 2 doors, 1 drawing sheet.");
  const empty = validateProject({ ...demo(), walls: [], openings: [], slabs: [], roofs: [], roomTags: [], dimensions: [], grids: [] });
  assert.equal(lossSummary(ifcReport(empty)), "IFC export does not carry: the editable X-Ray design, 1 drawing sheet.");
});

test("the CAD exchange footer and the drawing sheets show the report before an export and name the losses after it", async () => {
  const { readFileSync } = await import("node:fs");
  const exchange = readFileSync(new URL("./ArchitectCadExchange.tsx", import.meta.url), "utf8");
  const sheets = readFileSync(new URL("./ArchitectSheets.tsx", import.meta.url), "utf8");
  assert.match(exchange, /<ConversionReportDetails title="What each export keeps and does not carry" reports=\{reports\} \/>/);
  assert.match(exchange, /const reports = useMemo\(\(\) => \[dxfReport\(project\), dwgReport\(project\), ifcReport\(project\)\], \[project\]\)/);
  for (const format of ["dxf", "dwg", "ifc"]) assert.match(exchange, new RegExp("lossSummary\\(" + format + "Report\\(project\\)\\)"), format + " export names its losses in the notice");
  assert.match(sheets, /<ConversionReportDetails title="What the PDF keeps and does not carry" reports=\{\[pdfReport\(p, \{ callouts: previewCallouts \}\)\]\} \/>/);
  assert.match(sheets, /lossSummary\(pdfReport\(projectSnapshot, \{ callouts \}\)\)/);
});
