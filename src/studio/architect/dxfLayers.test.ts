import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { demonstration, emptyProject, revise, type ArchitectProject, type Point } from "./model.ts";
import { DEFAULT_LAYER_ID, addLayer, layerIdOf, layersOf, moveToLayer, setLayerLocked, setLayerVisible } from "./drawingLayers.ts";
import { primitives } from "./drawing.ts";
import { exportDxf, importDxf } from "./exchange.ts";
import { dxfLayerNames, dxfLayerTable, importedLayers, readDxfLayerTable } from "./dxfLayers.ts";
import { dxfReport, pdfReport } from "./conversionReport.ts";

/**
 * C-06: drawing layers in a DXF file. A design with a layer table is written one DXF layer per layer; a changed drawing brings each object back on the layer of its DXF layer's name.
 */
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
/** The file without the design embedded in it (its ids differ on every call; the drawing and the tables do not). */
const withoutEmbedded = (dxf: string) => dxf.split("\n").filter((row, i, rows) => !row.startsWith("XRAY_MODEL:") && !(row === "999" && rows[i + 1]?.startsWith("XRAY_MODEL:"))).join("\n");
/** Every entity of the file and the layer it is on. */
function entityLayers(dxf: string) {
  const rows = dxf.split("\n"), start = rows.findIndex((row, i) => row === "ENTITIES" && rows[i - 1] === "2"), out: { type: string; layer: string }[] = [];
  for (let i = start + 1; i + 1 < rows.length; i += 2) {
    if (rows[i] === "0" && rows[i + 1] === "ENDSEC") break;
    if (rows[i] === "0") out.push({ type: rows[i + 1], layer: "" });
    else if (rows[i] === "8") out.at(-1)!.layer = rows[i + 1];
  }
  return out;
}
const perLayer = (dxf: string) => {
  const counts: Record<string, number> = {};
  for (const e of entityLayers(dxf)) counts[e.layer] = (counts[e.layer] ?? 0) + 1;
  return counts;
};
/** The table as it is written: name, group 70 (flags) and group 62 (colour), straight from the text (allowing AC1027 handle 5 and owner 330). */
const tableRows = (dxf: string) => [...dxf.matchAll(/\n0\nLAYER\n(?:5\n[^\n]+\n)?(?:330\n[^\n]+\n)?100\nAcDbSymbolTableRecord\n100\nAcDbLayerTableRecord\n2\n([^\n]*)\n70\n(\d+)\n62\n(-?\d+)\n6\nCONTINUOUS/g)].map((m) => ({ name: m[1]!, flags: Number(m[2]), colour: Number(m[3]) }));
const wallNamed = (p: ArchitectProject, name: string) => p.walls.find((w) => w.name === name)!;
const level = (p: ArchitectProject) => p.levels[0]!.id;

/** The demonstration with Wall 1 and Wall 2 on "Existing" and Wall 3 on "Proposed". */
function layeredDemonstration() {
  const demo = demonstration("c06-dxf");
  const one = addLayer(demo, "Existing");
  let p = revise(demo, one.draft);
  const two = addLayer(p, "Proposed");
  p = revise(p, two.draft);
  p = revise(p, moveToLayer(p, [wallNamed(p, "Wall 1").id, wallNamed(p, "Wall 2").id], one.layerId));
  p = revise(p, moveToLayer(p, [wallNamed(p, "Wall 3").id], two.layerId));
  return { p, existing: one.layerId, proposed: two.layerId };
}
/** Lines, a circle and an arc drawn by hand on three layers: objects the DXF reader brings back as the same kind, so what is on which layer can be compared one for one. */
function drafted() {
  const base = emptyProject("c06-drafted"), lvl = level(base);
  const one = addLayer(base, "Existing"), two = addLayer(one.draft, "Proposed");
  const line = (a: Point, b: Point, layerId?: string) => ({ id: randomUUID(), revision: 1, levelId: lvl, a, b, ...(layerId ? { layerId } : {}) });
  const circle = (center: Point, radius: number, layerId?: string) => ({ id: randomUUID(), revision: 1, levelId: lvl, center, radius, ...(layerId ? { layerId } : {}) });
  const p = structuredClone(two.draft);
  p.lines.push(line([0, 0], [4000, 0], one.layerId), line([4000, 0], [4000, 3000], one.layerId), line([4000, 3000], [0, 3000], one.layerId), line([500, 500], [900, 900]));
  p.circles.push(circle([2000, 1500], 250, two.layerId), circle([3000, 1500], 150, two.layerId));
  p.arcs.push({ id: randomUUID(), revision: 1, levelId: lvl, center: [1000, 1000], radius: 300, startAngle: 0, endAngle: Math.PI / 2, clockwise: false });
  const drawn = revise(base, p), hidden = revise(drawn, setLayerVisible(drawn, one.layerId, false));
  return { p: revise(hidden, setLayerLocked(hidden, two.layerId, true)), existing: one.layerId, proposed: two.layerId };
}
const asDxf = (layers: { name: string; flags?: number; colour?: number }[], entities: string[], units = 4) =>
  ["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", String(units), "0", "ENDSEC", "0", "SECTION", "2", "TABLES", "0", "TABLE", "2", "LAYER", "70", String(layers.length),
    ...layers.flatMap((l) => ["0", "LAYER", "2", l.name, "70", String(l.flags ?? 0), "62", String(l.colour ?? 7), "6", "CONTINUOUS"]), "0", "ENDTAB", "0", "ENDSEC",
    "0", "SECTION", "2", "ENTITIES", ...entities, "0", "ENDSEC", "0", "EOF", ""].join("\n");
const lineOn = (layer: string, x: number) => ["0", "LINE", "8", layer, "10", String(x), "20", "0", "11", String(x + 100), "21", "0"].join("\n");

test("C-06 DXF: a design with no layer table emits deterministic AC1027 architectural CAD layers with AutoCAD handles, BLOCKS and OBJECTS", async () => {
  const demoDxf = await exportDxf(demonstration("job"));
  const demoDxfRepeat = await exportDxf(demonstration("job"));
  const emptyDxf = await exportDxf(emptyProject("job"));
  assert.equal(sha(withoutEmbedded(demoDxf)), sha(withoutEmbedded(demoDxfRepeat)), "drawn entities and AC1027 tables are deterministic across exports");
  assert.ok(demoDxf.includes("\n$HANDSEED\n5\n") && demoDxf.includes("\n0\nSECTION\n2\nBLOCKS\n") && demoDxf.includes("\n0\nSECTION\n2\nOBJECTS\n"));
  assert.ok(emptyDxf.includes("\n$HANDSEED\n5\n") && emptyDxf.includes("\n0\nSECTION\n2\nBLOCKS\n") && emptyDxf.includes("\n0\nSECTION\n2\nOBJECTS\n"));
  assert.deepEqual(Object.keys(perLayer(demoDxf)).sort(), ["A-ANNO-DIMS", "A-ANNO-TEXT", "A-AREA", "A-DOOR", "A-GLAZ", "A-WALL"], "distinct architectural CAD layers");
  assert.deepEqual(tableRows(demoDxf).map((r) => r.name), ["0", "A-WALL", "A-DOOR", "A-GLAZ", "A-ANNO-TEXT", "A-ANNO-DIMS", "A-AREA"]);
});

test("C-06 DXF: a design with layers is written one DXF layer per layer, each object on the layer it is on, a hidden layer frozen and a locked layer locked", async () => {
  const { p, existing, proposed } = layeredDemonstration();
  const dxf = await exportDxf(p);
  const byName = (rows: ReturnType<typeof tableRows>, name: string) => rows.find((r) => r.name === name)!;
  const custom = tableRows(dxf).filter((r) => ["General", "Existing", "Proposed"].includes(r.name));
  assert.deepEqual(custom, [{ name: "General", flags: 0, colour: 7 }, { name: "Existing", flags: 0, colour: 7 }, { name: "Proposed", flags: 0, colour: 7 }]);
  // Custom-layered objects sit on their custom layers (Existing, Proposed); unlayered defaults route to standard CAD layers (A-WALL, etc.).
  const expectedCustom: Record<string, number> = {};
  const nameOf = (id: string) => layersOf(p).find((l) => l.id === layerIdOf(p, id))!.name;
  for (const mark of primitives(p, level(p), "plan")) {
    const lname = nameOf(mark.id ?? "");
    if (lname !== "General") expectedCustom[lname] = (expectedCustom[lname] ?? 0) + (mark.kind === "path" ? mark.rings!.length : 1);
  }
  const actualLayers = perLayer(dxf);
  assert.equal(actualLayers.Existing, expectedCustom.Existing);
  assert.equal(actualLayers.Proposed, expectedCustom.Proposed);
  assert.ok(expectedCustom.Existing! > 0 && expectedCustom.Proposed! > 0, "both custom layers hold their walls");
  assert.equal(layerIdOf(p, wallNamed(p, "Wall 1").id), existing);
  assert.equal(layerIdOf(p, wallNamed(p, "Wall 3").id), proposed);

  const hidden = revise(p, setLayerVisible(p, existing, false)), locked = revise(hidden, setLayerLocked(hidden, proposed, true)), both = revise(locked, setLayerVisible(locked, proposed, false));
  const flagsOf = (txt: string) => [byName(tableRows(txt), "General").flags, byName(tableRows(txt), "Existing").flags, byName(tableRows(txt), "Proposed").flags];
  assert.deepEqual(flagsOf(await exportDxf(hidden)), [0, 1, 0], "hidden is frozen");
  assert.deepEqual(flagsOf(await exportDxf(locked)), [0, 1, 4], "locked is group 70 bit 4");
  assert.deepEqual(flagsOf(await exportDxf(both)), [0, 1, 5], "hidden and locked");
  const bothLayers = perLayer(await exportDxf(both));
  assert.deepEqual(bothLayers, actualLayers, "what is on a hidden layer is still in the file: the drawing is the same whatever is hidden");
});

test("C-06 DXF: an unchanged drawing restores the whole design, layers, their states and what is on each, and the hidden and locked states are the design's own", async () => {
  const { p, existing, proposed } = layeredDemonstration();
  const states = revise(p, setLayerLocked(revise(p, setLayerVisible(p, existing, false)), proposed, true));
  const back = await importDxf(await exportDxf(states), states.id);
  assert.equal(back.parametric, true);
  assert.deepEqual(back.project, states);
  assert.deepEqual(back.project.drawingLayers!.map((l) => [l.name, l.visible, l.locked]), [["General", true, false], ["Existing", false, false], ["Proposed", true, true]]);
});

test("C-06 DXF: a changed drawing brings each object back on the layer of its DXF layer's name, with the hidden and locked states, and the geometry as it was", async () => {
  const { p } = drafted();
  const dxf = await exportDxf(p);
  const edited = dxf.replace("2\nENTITIES\n", "2\nENTITIES\n0\nLINE\n8\nNEW\n10\n100\n20\n100\n11\n200\n21\n100\n");
  const back = await importDxf(edited, "j");
  assert.equal(back.parametric, false, "a changed drawing is read as geometry, not restored");
  const q = back.project, table = q.drawingLayers!;
  assert.deepEqual(table.map((l) => [l.name, l.visible, l.locked]), [["General", true, false], ["Existing", false, false], ["Proposed", true, true], ["A-WALL", true, false], ["A-ANNO-DIMS", true, false], ["NEW", true, false]], "the layers of the file, in the order the objects use them, with their states");
  const on = (name: string) => [...q.lines, ...q.circles, ...q.arcs].filter((o) => layersOf(q).find((l) => l.id === layerIdOf(q, o.id))!.name === name);
  assert.equal(on("Existing").length, 3, "the three lines drawn on Existing");
  assert.ok(on("Existing").every((o) => "a" in o), "and they are lines");
  assert.deepEqual(on("Proposed").map((o) => ("radius" in o ? o.radius : 0)).sort(), [150, 250], "the two circles drawn on Proposed");
  assert.equal(on("A-WALL").length, 2, "the unlayered line and arc route to A-WALL");
  assert.equal(on("A-ANNO-DIMS").length, 9, "the section line A-A (shaft + 6 arrow segments + 2 section end circles) routes to A-ANNO-DIMS");
  assert.equal(on("NEW").length, 1, "the line added in CAD brings its layer with it");
  const where = (lines: { a: Point; b: Point }[]) => lines.map((l) => [l.a[0] + 0, l.a[1] + 0, l.b[0] + 0, l.b[1] + 0].join(",")).sort(); // + 0 turns the -0 that a flipped y of 0 leaves into 0
  assert.deepEqual(where(q.lines.filter((l) => layerIdOf(q, l.id) === table[1]!.id)), where(p.lines.filter((l) => l.layerId)), "the lines are where they were");
  assert.ok(q.lines.concat(q.circles as never[]).filter((o) => layerIdOf(q, o.id) === DEFAULT_LAYER_ID).every((o) => o.layerId === undefined), "an object on the default layer carries no layer id");
  assert.ok(back.warnings.some((w) => /frozen or switched off in the file are hidden here: Existing/.test(w)));
  assert.ok(back.warnings.some((w) => /locked in the file are locked here: Proposed/.test(w)));
});

test("C-06 DXF: a file from another CAD application: layer 0 and General are the default layer, other names become layers, frozen and off are hidden, locked is locked", async () => {
  const text = asDxf(
    [{ name: "0" }, { name: "A-WALL" }, { name: "A-DOOR", flags: 1 }, { name: "A-ANNO", colour: -7 }, { name: "A-FURN", flags: 4 }, { name: "LEVEL_1" }, { name: "EMPTY" }],
    [lineOn("0", 0), lineOn("A-WALL", 200), lineOn("a-wall", 400), lineOn("A-DOOR", 600), lineOn("A-ANNO", 800), lineOn("A-FURN", 1000), lineOn("LEVEL_1", 1200), lineOn("NOT-IN-TABLE", 1400),
      ["0", "LWPOLYLINE", "8", "A-WALL", "90", "3", "70", "1", "10", "0", "20", "1000", "10", "100", "20", "1000", "10", "100", "20", "1100"].join("\n")],
  );
  const { project: q, warnings, parametric } = await importDxf(text, "j");
  assert.equal(parametric, false);
  const names = q.drawingLayers!.map((l) => l.name);
  assert.deepEqual(names, ["General", "A-WALL", "A-DOOR", "A-ANNO", "A-FURN", "LEVEL_1", "NOT-IN-TABLE"], "in the order the objects use them; EMPTY holds nothing, so it is not made; without an X-Ray design in the file, LEVEL_1 is a layer like any other");
  const state = (name: string) => q.drawingLayers!.find((l) => l.name === name)!;
  assert.deepEqual([state("A-DOOR").visible, state("A-ANNO").visible, state("A-WALL").visible, state("A-FURN").locked, state("A-WALL").locked], [false, false, true, true, false]);
  const count = (name: string) => q.lines.filter((l) => layerIdOf(q, l.id) === state(name).id).length;
  assert.equal(count("A-WALL"), 2 + 3, "A-WALL and a-wall are one layer, and the closed polyline of three vertices is three lines");
  assert.equal(q.lines.filter((l) => layerIdOf(q, l.id) === DEFAULT_LAYER_ID).length, 1, "layer 0 is the default layer");
  assert.ok(warnings.some((w) => /hidden here: A-DOOR, A-ANNO/.test(w)) && warnings.some((w) => /locked here: A-FURN/.test(w)));
});

test("C-06 DXF: a file with no layer other than 0 imports as it did before layers: no layer table", async () => {
  const q = (await importDxf(asDxf([{ name: "0" }], [lineOn("0", 0), lineOn("0", 500)]), "j")).project;
  assert.equal(q.drawingLayers, undefined);
  assert.ok(q.lines.every((l) => l.layerId === undefined));
  const bare = await importDxf(["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", "4", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES", lineOn("WALLS", 0), "0", "ENDSEC", "0", "EOF", ""].join("\n"), "j");
  assert.deepEqual(bare.project.drawingLayers!.map((l) => l.name), ["General", "WALLS"], "a file with no layer table still names its layers by its objects");
});

test("C-06 DXF: a changed drawing of a design without custom layers preserves the AC1027 architectural CAD layers while treating LEVEL_Ground as default", async () => {
  const dxf = await exportDxf(demonstration("job")), edited = dxf.replace("2\nENTITIES\n", "2\nENTITIES\n0\nLINE\n8\nLEVEL_Ground\n10\n100\n20\n100\n11\n200\n21\n100\n");
  const back = await importDxf(edited, "j");
  assert.equal(back.parametric, false);
  const layerNames = back.project.drawingLayers!.map((l) => l.name);
  assert.ok(!layerNames.includes("LEVEL_Ground"), "LEVEL_Ground is mapped to default General, not created as a custom layer");
  assert.deepEqual(layerNames, ["General", "A-WALL", "A-DOOR", "A-GLAZ", "A-ANNO-DIMS", "A-AREA"]);
});

test("C-06 DXF: at most 100 layers are made, a name is at most 60 characters and names that differ only in case are one layer, and the warnings say what happened", async () => {
  const many = Array.from({ length: 120 }, (_, i) => `L${String(i).padStart(3, "0")}`);
  const big = await importDxf(asDxf(many.map((name) => ({ name })), many.map((name, i) => lineOn(name, i * 200))), "j");
  assert.equal(big.project.drawingLayers!.length, 100, "General and 99 more");
  assert.equal(big.project.drawingLayers![99]!.name, "L098", "the first layers of the file's layer table");
  assert.equal(big.project.lines.length, 120);
  assert.equal(big.project.lines.filter((l) => l.layerId === undefined).length, 21, "the objects of the 21 layers that did not fit are on the default layer");
  assert.ok(big.warnings.some((w) => /more layers than a design can hold \(100\): 21 layers' objects were put on the General layer/.test(w)));

  const long = "A".repeat(75), q = await importDxf(asDxf([{ name: long }, { name: "Walls" }, { name: "WALLS" }], [lineOn(long, 0), lineOn("Walls", 200), lineOn("WALLS", 400)]), "j");
  assert.deepEqual(q.project.drawingLayers!.map((l) => l.name), ["General", "A".repeat(60), "Walls"]);
  assert.ok(q.warnings.some((w) => /at most 60 characters, so these were shortened: A{75}/.test(w)));
  assert.equal(q.project.lines.filter((l) => l.layerId === q.project.drawingLayers![2]!.id).length, 2, "Walls and WALLS are one layer");
});

test("C-06 DXF (review finding 15): two long names that agree in their first 60 characters stay two layers, each with its own objects and its own frozen or locked state", async () => {
  // The finding's file: A is 60 X then A, visible and unlocked; B is the same 60 X then B, frozen. One line on each.
  const x60 = "X".repeat(60), a = x60 + "A", b = x60 + "B", c = x60 + "C";
  const q = await importDxf(asDxf([{ name: a }, { name: b, flags: 1 }, { name: c, flags: 4 }, { name: "X".repeat(58) + "_2" }], [lineOn(a, 0), lineOn(b, 200), lineOn(c, 400), lineOn(x60.toLowerCase() + "a", 600), lineOn("X".repeat(58) + "_2", 800)]), "j");
  const layers = q.project.drawingLayers!;
  assert.equal(layers.length, 5, "General, the three long layers and the short one");
  assert.equal(new Set(layers.map((l) => l.name.toLowerCase())).size, 5, "every name is its own, without regard to case");
  assert.ok(layers.every((l) => l.name.length <= 60));
  const on = (x: number) => layers.find((l) => l.id === layerIdOf(q.project, q.project.lines.find((line) => line.a[0] === x)!.id))!;
  assert.equal(on(0).name, x60, "the first long name keeps its first 60 characters");
  assert.notEqual(on(200).id, on(0).id, "B is not A");
  assert.notEqual(on(400).id, on(0).id, "C is not A");
  assert.notEqual(on(400).id, on(200).id, "C is not B");
  assert.equal(on(600).id, on(0).id, "a name that differs from A only in case is A, as in CAD");
  assert.equal(on(800).name, "X".repeat(58) + "_2", "a short name that is already in the file keeps its name");
  assert.deepEqual([on(0).visible, on(0).locked, on(200).visible, on(200).locked, on(400).visible, on(400).locked], [true, false, false, false, true, true], "each keeps the state of its own table entry");
  assert.ok(q.warnings.some((w) => /at most 60 characters, so these were shortened/.test(w) && w.includes(b) && w.includes(on(200).name)), q.warnings.join(" | "));
});

test("C-06 DXF: layer names are made safe for a CAD reader and kept apart, and the table lists each once", () => {
  const p = demonstration("names");
  let q = p;
  const ids: string[] = [];
  for (const name of ["A/B", "A:B", "0", "level_x", "Café walls", "tab\there"]) {
    const added = addLayer(q, name);
    q = revise(q, added.draft);
    ids.push(added.layerId);
  }
  const names = dxfLayerNames(q)!;
  assert.deepEqual([...names.values()], ["General", "A_B", "A_B_2", "0_2", "_level_x", "Café walls", "tab_here"], "unsafe characters are _, a repeat gets a number, 0 is CAD's own layer, LEVEL_ is X-Ray's own prefix");
  assert.equal(new Set([...names.values()].map((n) => n.toLowerCase())).size, names.size);
  assert.deepEqual(dxfLayerTable(q, names).map((r) => r.name), [...names.values()]);
  assert.equal(dxfLayerNames(p), null, "no table, no names");
  assert.deepEqual(dxfLayerTable(p, null).map((r) => r.name), ["LEVEL_Ground"]);
  // A layer called level_x is written as _level_x, so it is never read back as X-Ray's own level layer.
  const read = importedLayers([], ["_level_x", "LEVEL_Ground"], true, () => "id-1");
  assert.deepEqual(read.drawingLayers!.map((l) => l.name), ["General", "_level_x"]);
  assert.equal(read.layerIdFor("LEVEL_Ground"), undefined);
});

test("C-06 DXF: the layer table is read from the text: names, frozen, off and locked, in any line ending, and not from anywhere else in the file", () => {
  const text = ["  0", "SECTION", "  2", "TABLES", "  0", "TABLE", "  2", "LTYPE", "  0", "LTYPE", "  2", "CONTINUOUS", "  0", "ENDTAB", "  0", "TABLE", "  2", "LAYER", " 70", "     4",
    "  0", "LAYER", "  2", "Plain", " 70", "     0", " 62", "     7", "  0", "LAYER", "  2", "Frozen", " 70", "     1", "  0", "LAYER", "  2", "Locked", " 70", "    4", " 62", "     3",
    "  0", "LAYER", "  2", "Off", " 70", "     0", " 62", "    -7", "  0", "LAYER", "  2", "Both", " 70", "     5", "  0", "ENDTAB", "  0", "ENDSEC", "  0", "SECTION", "  2", "ENTITIES",
    "  0", "LAYER", "  2", "NotATableRecord", "  0", "ENDSEC", "  0", "EOF", ""].join("\r\n");
  assert.deepEqual(readDxfLayerTable(text), [
    { name: "Plain", hidden: false, locked: false }, { name: "Frozen", hidden: true, locked: false }, { name: "Locked", hidden: false, locked: true },
    { name: "Off", hidden: true, locked: false }, { name: "Both", hidden: true, locked: true },
  ]);
  assert.deepEqual(readDxfLayerTable("not a dxf"), []);
});

test("C-06 DXF: the report words the layer rule for a design with layers and leaves a design without them as it was; the PDF report counts what a hidden layer leaves off the sheet", () => {
  const { p, existing } = layeredDemonstration(), plain = demonstration("plain");
  assert.match(dxfReport(plain).scope, /on one layer per level,/);
  assert.ok(!dxfReport(plain).kept.some((e) => e.id === "layers"));
  assert.match(dxfReport(plain).kept.find((e) => e.id === "plan")!.detail, /A-WALL, A-DOOR, A-GLAZ, A-ANNO-TEXT, A-ANNO-DIMS, A-AREA/);
  assert.match(dxfReport(p).scope, /on one layer per drawing layer,/);
  assert.equal(dxfReport(p).kept.find((e) => e.id === "layers")!.short, "3 drawing layers");
  assert.match(dxfReport(p).kept.find((e) => e.id === "plan")!.detail, /on the layer each object is on \(levels are told apart by their elevation\)/);
  assert.ok(!pdfReport(p).lost.some((e) => e.id === "hidden-layers"), "nothing is hidden");
  const hidden = revise(p, setLayerVisible(p, existing, false)), entry = pdfReport(hidden).lost.find((e) => e.id === "hidden-layers")!;
  assert.ok(entry.count! >= 3, "Wall 1, Wall 2 and what they host");
  assert.match(entry.short, /objects on hidden layers/);
});
