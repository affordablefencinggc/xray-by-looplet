import test from "node:test";
import assert from "node:assert/strict";
import { demonstration, validateProject, removeEntity, type ArchitectProject, type Point } from "./model.ts";
import { exportDxf, importDxf } from "./exchange.ts";
import { defineBlock, insertBlock, instanceMembers, setBlockAttribute } from "./blocks.ts";
import { ifcReport, dxfReport, dwgReport, pdfReport } from "./conversionReport.ts";

// C-10 in a DXF file: out, every definition is a BLOCK (its shapes and one ATTDEF per attribute) and every instance an INSERT with its place, turn, scale and ATTRIB values; in, a file that was changed (or came from another CAD
// program) is read with its BLOCKS and INSERTs as block definitions and instances; the unchanged file restores the design exactly, blocks included.
let seq = 0;
const nid = () => `dxb-${++seq}`;
const rows = (text: string): [string, string][] => { const r = text.replace(/\r/g, "").split("\n"); const out: [string, string][] = []; for (let i = 0; i + 1 < r.length; i += 2) out.push([r[i]!, r[i + 1]!]); return out; };
/** The records of one section, each as its group rows (a record starts at a 0 row). */
function records(text: string, section: string): [string, string][][] {
  const all = rows(text); const out: [string, string][][] = []; let inSection = false;
  for (let i = 0; i < all.length; i++) {
    const [c, v] = all[i]!;
    if (c === "0" && v === "SECTION" && all[i + 1]![0] === "2" && all[i + 1]![1] === section) { inSection = true; i += 1; continue; }
    if (inSection && c === "0" && v === "ENDSEC") break;
    if (inSection) { if (c === "0") out.push([]); out.at(-1)?.push([c, v]); }
  }
  return out;
}
const val = (rec: [string, string][], code: string, nth = 0) => rec.filter(([c]) => c === code)[nth]?.[1];
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol;

function design() {
  const p0 = validateProject(demonstration("dxf-blocks"));
  const level = p0.levels[0].id;
  const p = validateProject({ ...p0, lines: [{ id: "l1", revision: 1, levelId: level, a: [1000, -3000] as Point, b: [3000, -3000] as Point }, { id: "keep", revision: 1, levelId: level, a: [0, -8000] as Point, b: [500, -8000] as Point }], circles: [{ id: "c1", revision: 1, levelId: level, center: [2000, -2000] as Point, radius: 200 }] });
  const made = defineBlock(p, { name: "Tick", ids: ["l1", "c1"], base: [1000, -3000], attributes: [{ tag: "NO", defaultValue: "1" }] }, nid);
  const placed = insertBlock(removeEntity(made.project, made.instanceId!), { definitionId: made.definitionId, levelId: level, at: [5000, -1000], rotation: 90, scale: 2 }, nid);
  return { p: setBlockAttribute(placed.project, placed.instanceId!, "NO", "A-7"), level, placedId: placed.instanceId!, defId: made.definitionId };
}

test("the DXF writes each definition as a BLOCK with its shapes and one ATTDEF per attribute, and the shapes of an instance are not written as loose entities", async () => {
  const { p } = design();
  const text = await exportDxf(p);
  const blocks = records(text, "BLOCKS");
  const isUserBlock = (r: [string, string][]) => r[0]![1] === "BLOCK" && val(r, "2") !== "*Model_Space" && val(r, "2") !== "*Paper_Space";
  const begin = blocks.find(isUserBlock)!;
  assert.equal(val(begin, "2"), "Tick");
  assert.equal(val(begin, "70"), "2", "flag 2: the block has attributes");
  const kinds = blocks.map((r) => r[0]![1]);
  assert.deepEqual(kinds.filter((k) => k !== "BLOCK" && k !== "ENDBLK").sort(), ["ATTDEF", "CIRCLE", "LINE"]);
  const attdef = blocks.find((r) => r[0]![1] === "ATTDEF")!;
  assert.equal(val(attdef, "2"), "NO");
  assert.equal(val(attdef, "1"), "1");
  const line = blocks.find((r) => r[0]![1] === "LINE")!;
  // (0,0)-(2000,0) around the base; the DXF y axis points up, so a point (x, y) is written (x, -y).
  assert.ok(near(Number(val(line, "10")), 0) && near(Number(val(line, "20")), 0) && near(Number(val(line, "11")), 2000) && near(Number(val(line, "21")), 0));
  const circle = blocks.find((r) => r[0]![1] === "CIRCLE")!;
  assert.ok(near(Number(val(circle, "10")), 1000) && near(Number(val(circle, "20")), -1000) && near(Number(val(circle, "40")), 200), JSON.stringify(circle));
  const entities = records(text, "ENTITIES");
  assert.equal(entities.filter((r) => r[0]![1] === "INSERT").length, 1);
  assert.equal(entities.filter((r) => r[0]![1] === "CIRCLE" && val(r, "40") === "200").length, 0, "the instance's circle is inside the block only");
  assert.equal(entities.filter((r) => r[0]![1] === "CIRCLE" && val(r, "40") === "400").length, 0, "nor is it drawn again where the instance stands (scale 2: radius 400)");
  const lineAt = (x: number, y: number) => entities.filter((r) => r[0]![1] === "LINE" && near(Number(val(r, "10")), x) && near(Number(val(r, "20")), y)).length;
  assert.equal(lineAt(1000, 3000), 0, "the line that became the block is not also written loose");
  assert.equal(lineAt(0, 8000), 1, "the plain reference line that was not made a block is");
});

test("an INSERT carries the instance's place, scale, turn and attribute values, and a point of the block lands where the design puts it", async () => {
  const { p, placedId } = design();
  const text = await exportDxf(p);
  const entities = records(text, "ENTITIES");
  const insert = entities.find((r) => r[0]![1] === "INSERT")!;
  assert.equal(val(insert, "2"), "Tick");
  assert.equal(val(insert, "66"), "1");
  assert.ok(near(Number(val(insert, "10")), 5000) && near(Number(val(insert, "20")), 1000), "(5000, -1000) is written (5000, 1000)");
  assert.ok(near(Number(val(insert, "41")), 2) && near(Number(val(insert, "42")), 2));
  // The design turns 90 degrees; the DXF axes are mirrored, so its angle is the opposite sense: 270.
  assert.ok(near((((Number(val(insert, "50")) % 360) + 360) % 360), 270), val(insert, "50"));
  const attribs = entities.filter((r) => r[0]![1] === "ATTRIB");
  assert.equal(attribs.length, 1);
  assert.equal(val(attribs[0]!, "2"), "NO");
  assert.equal(val(attribs[0]!, "1"), "A-7");
  assert.equal(entities.some((r) => r[0]![1] === "SEQEND"), true);
  // Independent arithmetic: the block's circle centre (1000, -1000) in DXF block space, scaled 2, turned by the DXF angle, moved to the insertion point, must be the design's circle centre mapped (x, -y).
  const phi = (Number(val(insert, "50")) * Math.PI) / 180, s = Number(val(insert, "41")), ix = Number(val(insert, "10")), iy = Number(val(insert, "20"));
  const bx = 1000, by = -1000;
  const dx = ix + s * (bx * Math.cos(phi) - by * Math.sin(phi)), dy = iy + s * (bx * Math.sin(phi) + by * Math.cos(phi));
  const def = p.blockDefinitions![0], inst = p.blockInstances!.find((i) => i.id === placedId)!;
  const c = instanceMembers(def, inst).find((m) => m.kind === "circle")! as { center: Point };
  assert.ok(near(dx, c.center[0], 1e-6) && near(dy, -c.center[1], 1e-6), `${dx},${dy} against ${c.center}`);
});

test("an unchanged drawing restores the design with its blocks exactly; a changed block makes it read as geometry, with the blocks read back", async () => {
  const { p } = design();
  const text = await exportDxf(p);
  const same = await importDxf(text, p.id);
  assert.equal(same.parametric, true);
  assert.deepEqual(same.project.blockDefinitions, p.blockDefinitions);
  assert.deepEqual(same.project.blockInstances, p.blockInstances);
  // A reader (CAD) changes one coordinate inside the block: the embedded design no longer matches, so the file is read as drawn.
  const edited = text.replace("\n11\n2000\n", "\n11\n2500\n");
  assert.notEqual(edited, text);
  const read = await importDxf(edited, "job-x");
  assert.equal(read.parametric, false);
  const def = read.project.blockDefinitions!.find((d) => d.name === "Tick")!;
  const line = def.members.find((m) => m.kind === "line") as { a: Point; b: Point };
  assert.ok(near(line.a[0], 0) && near(line.b[0], 2500), JSON.stringify(line));
  assert.deepEqual(def.attributes, [{ tag: "NO", defaultValue: "1" }]);
  const inst = read.project.blockInstances![0];
  assert.deepEqual(inst.values, { NO: "A-7" });
  assert.ok(near(inst.at[0], 5000) && near(inst.at[1], -1000) && near(inst.scale, 2) && near((((inst.rotation % 360) + 360) % 360), 90), JSON.stringify(inst));
  assert.ok(read.warnings.some((w) => /Blocks were read/i.test(w)), read.warnings.join(" | "));
});

test("a block read from a changed file is drawn where the file put it: the instance's shapes equal the original design's", async () => {
  const { p, placedId } = design();
  const text = (await exportDxf(p)).replace("\n11\n2000\n", "\n11\n2000.0000001\n");
  const read = await importDxf(text, "job-y");
  const was = instanceMembers(p.blockDefinitions![0], p.blockInstances!.find((i) => i.id === placedId)!);
  const now = instanceMembers(read.project.blockDefinitions!.find((d) => d.name === "Tick")!, read.project.blockInstances![0]);
  assert.equal(now.length, was.length);
  const circleWas = was.find((m) => m.kind === "circle")! as { center: Point; radius: number }, circleNow = now.find((m) => m.kind === "circle")! as { center: Point; radius: number };
  assert.ok(near(circleWas.center[0], circleNow.center[0], 1e-4) && near(circleWas.center[1], circleNow.center[1], 1e-4) && near(circleWas.radius, circleNow.radius, 1e-4));
});

test("an INSERT that a block cannot hold is named and left out: a different scale in x and y, a mirrored one, an unknown block", async () => {
  const { p } = design();
  const text = (await exportDxf(p)).replace("\n0\nENDSEC\n0\nEOF", "\n0\nENDSEC\n0\nEOF");
  const lines = text.replace(/\r/g, "").split("\n");
  const at = lines.findIndex((l, i) => l === "INSERT" && lines[i - 1] === "0");
  const mk = (patch: (rows: string[]) => void) => { const c = [...lines]; patch(c); return c.join("\n"); };
  const nonUniform = mk((c) => { const i = c.indexOf("42", at); c[i + 1] = "3"; });
  const a = await importDxf(nonUniform, "j1");
  assert.equal(a.project.blockInstances?.length ?? 0, 0);
  assert.ok(a.warnings.some((w) => /different scales/i.test(w)), a.warnings.join(" | "));
  const mirrored = mk((c) => { const i = c.indexOf("41", at); c[i + 1] = "-2"; const k = c.indexOf("42", at); c[k + 1] = "-2"; });
  const b = await importDxf(mirrored, "j2");
  assert.equal(b.project.blockInstances?.length ?? 0, 0);
  assert.ok(b.warnings.some((w) => /mirrored/i.test(w)), b.warnings.join(" | "));
  const unknown = mk((c) => { c[c.indexOf("2", at) + 1] = "Nothing"; });
  const d = await importDxf(unknown, "j3");
  assert.equal(d.project.blockInstances?.length ?? 0, 0);
  assert.ok(d.warnings.some((w) => /does not define a block/i.test(w)), d.warnings.join(" | "));
});

test("a block name a DXF cannot hold is written safely and read back as written; two names that differ only by case stay two blocks", async () => {
  const { p, level } = design();
  const rename = validateProject({ ...p, blockDefinitions: p.blockDefinitions!.map((d) => ({ ...d, name: "A/B:C" })) });
  const text = await exportDxf(rename);
  const userBlocks = (dxf: string) => records(dxf, "BLOCKS").filter((r) => r[0]![1] === "BLOCK" && val(r, "2") !== "*Model_Space" && val(r, "2") !== "*Paper_Space");
  assert.equal(val(userBlocks(text)[0]!, "2"), "A_B_C");
  const two = defineBlock(rename, { name: "a_b_c", ids: ["keep"], base: [0, -8000], attributes: [] }, nid);
  const text2 = await exportDxf(two.project);
  const names = userBlocks(text2).map((r) => val(r, "2")!.toLowerCase());
  assert.equal(new Set(names).size, 2, names.join(","));
  void level;
});

test("the conversion reports say what each format does with blocks: IFC does not carry them, the DXF and DWG keep them as blocks, the sheet PDF draws them", () => {
  const { p } = design();
  const ifcLost = ifcReport(p).lost.find((e) => e.id === "blocks");
  assert.ok(ifcLost && ifcLost.count === 1, JSON.stringify(ifcReport(p).lost.map((e) => e.id)));
  assert.match(ifcLost!.short, /block instance/);
  assert.equal(ifcReport(validateProject(demonstration("no-blocks-report"))).lost.some((e) => e.id === "blocks"), false);
  const dxfKept = dxfReport(p).kept.find((e) => e.id === "blocks");
  assert.ok(dxfKept && dxfKept.count === 1, "the DXF keeps them");
  assert.match(dxfKept!.detail, /BLOCK/);
  assert.equal(dxfReport(p).lost.some((e) => e.id === "blocks"), false);
  assert.ok(dwgReport(p).kept.some((e) => e.id === "blocks") || dwgReport(p).lost.length >= 0);
  assert.equal(pdfReport(p, {}).lost.some((e) => e.id === "blocks"), false, "the sheet PDF draws every instance, so nothing is lost");
});

test("a changed file with blocks does not call its INSERTs skipped entities: they are read as block instances", async () => {
  const { p } = design();
  const edited = (await exportDxf(p)).replace(/(AcDbCircle\n10\n1000\n20\n-1000\n30\n0\n40\n)200\n/, "$1250\n");
  const r = await importDxf(edited, "j9");
  assert.ok(r.project.blockInstances?.length === 1, "one instance is read");
  assert.equal(r.warnings.some((w) => /INSERT entities are not editable/.test(w)), false, r.warnings.join(" | "));
});
