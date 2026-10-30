// C-10 blocks: deliberate breaks. Break one thing at a time in the block geometry, the rules between records, the operations (define, redefine, insert, attribute, explode, delete), the places a block instance has to be known
// (layers, selection, move/turn/scale/copy, delete, Undo wording, the plan's extent), what an issue freezes and the revision delta compares, and the DXF writer and reader; run the four suites after each; each must go red.
// Usage: node proof/growth/2026-10-30-c10-blocks/tests/red-mutations.mjs [out.json]   (--check only verifies that every mutation applies)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const A = "src/studio/architect/";
const G = A + "blockGeometry.ts", S = A + "blockSchema.ts", B = A + "blocks.ts", T = A + "transforms.ts", BE = A + "batchEdit.ts", SEL = A + "selection.ts", DL = A + "drawingLayers.ts", DR = A + "drawing.ts", EF = A + "editingFeedback.ts";
const IH = A + "issueHistory.ts", RD = A + "revisionDelta.ts", AD = A + "annotationDelta.ts", CS = "src/studio/consistency.ts", DB = A + "dxfBlocks.ts", EX = A + "exchange.ts", CR = A + "conversionReport.ts", MO = A + "model.ts", IP = A + "importPreview.ts";
const suites = ["blocks", "blocksIntegration", "blocksIssues", "dxfBlocks"].map((n) => A + n + ".test.ts");
/** Apply one break to a file's text: a text replaced exactly once, or an edit function that must change the text. */
function applyBreak(m, text) {
  if (m.edit) { const out = m.edit(text); if (out === text) throw new Error(`${m.name}: the edit changed nothing`); return out; }
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  return text.replace(m.from, () => m.to);
}

const mutations = [
  // where an instance's shapes lie
  { name: "a turn is applied in the opposite sense", file: G, from: "return [i.at[0] + x * c - y * s, i.at[1] + x * s + y * c];", to: "return [i.at[0] + x * c + y * s, i.at[1] - x * s + y * c];" },
  { name: "the scale does not apply to a point", file: G, from: "const x = m[0] * i.scale, y = m[1] * i.scale;", to: "const x = m[0], y = m[1];" },
  { name: "a circle's radius is not scaled", file: G, from: 'case "circle": return { kind: "circle", center: at(m.center), radius: m.radius * i.scale };', to: 'case "circle": return { kind: "circle", center: at(m.center), radius: m.radius };' },
  { name: "an arc is not turned with its instance", file: G, from: "startAngle: m.startAngle + turned, endAngle: m.endAngle + turned", to: "startAngle: m.startAngle, endAngle: m.endAngle" },
  { name: "an attribute shows no default", file: G, from: '?? def.attributes.find((a) => a.tag === tag)?.defaultValue ?? ""', to: '?? ""' },
  { name: "the plan's extent leaves out an instance's shapes", file: G, from: '    for (const m of instanceMembers(def, i)) {\n      if (m.kind === "line") out.push(m.a, m.b);', to: '    for (const m of []) {\n      if (m.kind === "line") out.push(m.a, m.b);' },
  // the rules between records
  { name: "two blocks may share a name", file: S, from: 'if (new Set(defs.map((d) => d.name.trim().toLowerCase())).size !== defs.length) throw Error("Block names must be unique.");', to: "" },
  { name: "an instance may hold a value for a tag the block does not define", file: S, from: "if (!tags.has(tag)) throw Error(`A block instance has a value for", to: "if (false) throw Error(`A block instance has a value for" },
  { name: "a block's tags may repeat", file: S, from: "for (const d of defs) if (new Set(d.attributes.map((a) => a.tag.toLowerCase())).size !== d.attributes.length) throw Error(", to: "for (const d of []) if (new Set(d.attributes.map((a) => a.tag.toLowerCase())).size !== d.attributes.length) throw Error(" },
  // the operations
  { name: "a tag may be used twice when a block is made", file: B, from: '  if (new Set(list.map((a) => a.tag.toLowerCase())).size !== list.length) throw Error("A block cannot use an attribute tag twice.");\n', to: "" },
  { name: "shapes on two levels make one block", file: B, from: "if (levels.size > 1) throw Error(", to: "if (false) throw Error(" },
  { name: "a wall may be part of a block", file: B, from: "  if (refused.size) {", to: "  if (false) {" },
  { name: "a block may take a name already used", file: B, from: "if ((p.blockDefinitions ?? []).some((d) => sameName(d.name, name))) throw Error(", to: "if (false) throw Error(" },
  { name: "shapes are not measured from the base point", file: B, from: "const at = (pt: Point): Point => [pt[0] - base[0], pt[1] - base[1]];", to: "const at = (pt: Point): Point => [pt[0], pt[1]];" },
  { name: "making a block leaves the shapes in the drawing", file: B, from: "  if (!input.keepOriginals) {\n    const first", to: "  if (false) {\n    const first" },
  { name: "a redefinition drops the values of the instances", file: B, from: "i.values = Object.fromEntries(Object.entries(i.values).filter(([tag]) => tags.has(tag)));", to: "i.values = {};" },
  { name: "a redefinition keeps values of tags the block no longer has", file: B, from: "i.values = Object.fromEntries(Object.entries(i.values).filter(([tag]) => tags.has(tag)));", to: "i.values = i.values;" },
  { name: "a redefinition leaves the shapes it used in the drawing", file: B, from: "  if (!input.keepOriginals) withoutObjects(q, taken.ids);\n  return revise(p, q);", to: "  return revise(p, q);" },
  { name: "a scale out of range is accepted when inserting", file: B, from: "scale < BLOCK_SCALE_MIN || scale > BLOCK_SCALE_MAX", to: "false" },
  { name: "a block can be put on a level the design does not have", file: B, from: "if (!p.levels.some((l) => l.id === input.levelId)) throw Error(", to: "if (false) throw Error(" },
  { name: "an attribute the block does not define can be set", file: B, from: "if (!def.attributes.some((a) => a.tag === tag)) throw Error(`The block", to: "if (false) throw Error(`The block" },
  { name: "an exploded instance loses its layer", file: B, from: "...(inst.layerId ? { layerId: inst.layerId } : {})", to: "" },
  { name: "an exploded instance stays", file: B, from: "  q.blockInstances = q.blockInstances!.filter((i) => i.id !== instanceId);\n", to: "" },
  { name: "a block that instances use can be deleted", file: B, from: "if (uses) throw Error(", to: "if (false) throw Error(" },
  // the places an instance has to be known
  { name: "a turn does not turn an instance", file: T, from: 'if (t.kind === "rotate") i.rotation = r6(i.rotation + t.degrees);', to: "" },
  { name: "a scale does not scale an instance", file: T, from: 'if (t.kind === "scale") i.scale = r6(i.scale * t.factor);', to: "" },
  { name: "a copy of an instance has no values", file: T, from: "copy.values = { ...i.values };", to: "copy.values = {};" },
  { name: "deleting a selection leaves the instances", file: BE, from: "q.blockInstances = q.blockInstances.filter((e) => !gone.has(e.id));", to: "q.blockInstances = q.blockInstances;" },
  { name: "an instance is labelled without its block's name", file: SEL, from: '"Block " + ((p.blockDefinitions ?? []).find((d) => d.id === block.definitionId)?.name ?? "")', to: '"Block "' },
  { name: "an instance is not on a drawing layer", file: DL, from: "...(p.blockInstances ? { blockInstances: keep(p.blockInstances) } : {}),", to: "" },
  { name: "the plan's bounds leave out the blocks", file: DR, from: "    ...blockExtent(p),\n", to: "" },
  { name: "Undo does not name a redefinition", file: EF, from: 'JSON.stringify(after.blockDefinitions)) return "change block definitions";', to: 'JSON.stringify(after.blockDefinitions)) return "change design settings";' },
  { name: "removing an entity leaves its block instances", file: MO, from: "  if (q.blockInstances) q.blockInstances = q.blockInstances.filter((e) => e.id !== id);\n", to: "" },
  // issues
  { name: "an issue does not freeze the block definitions", file: IH, from: "    ...(project.blockDefinitions?.length ? { blockDefinitions: structuredClone(project.blockDefinitions) } : {}),\n", to: "" },
  { name: "an issue does not freeze the block instances", file: IH, from: "    ...(project.blockInstances?.length ? { blockInstances: structuredClone(project.blockInstances) } : {}),\n", to: "" },
  { name: "the frozen blocks are shared with the design, not copied", file: IH, from: "{ blockInstances: structuredClone(project.blockInstances) }", to: "{ blockInstances: project.blockInstances }" },
  { name: "a re-created issue leaves its blocks out", file: RD, from: "      ...(issue.snapshot.blockInstances ? { blockInstances: structuredClone(issue.snapshot.blockInstances) } : {}),\n", to: "" },
  { name: "the delta does not compare block instances", file: AD, from: "blockInstances: 'Block', blockDefinitions: 'Block definition',", to: "" },
  { name: "an issue with no blocks is read as not recorded", file: AD, from: "'splines', 'blockInstances', 'blockDefinitions']);", to: "'splines']);" },
  { name: "the issued-versus-model check ignores block instances", file: CS, from: '"freeDimensions", "blockInstances", "blockDefinitions"] as const;', to: '"freeDimensions"] as const;' },
  { name: "the issued-versus-model check ignores block definitions", file: CS, from: '"blockInstances", "blockDefinitions"] as const;', to: '"blockInstances"] as const;' },
  // DXF
  { name: "an INSERT's turn is written in the wrong sense", file: DB, from: "50, mod360(-i.rotation)", to: "50, mod360(i.rotation)" },
  { name: "an INSERT is written at the wrong height", file: DB, from: "10, shift.dx + i.at[0], 20, shift.dy - i.at[1], 30, z, 41", to: "10, shift.dx + i.at[0], 20, shift.dy + i.at[1], 30, z, 41" },
  { name: "a turn read from a file is in the wrong sense", file: DB, from: "const rotation = mod360(-(Number(e.rotation ?? 0)));", to: "const rotation = mod360(Number(e.rotation ?? 0));" },
  { name: "unevenly scaled INSERTs are read as blocks", file: DB, from: "if (Math.abs(sx - sy) > 1e-9 * Math.max(1, sx)", to: "if (false && Math.abs(sx - sy) > 1e-9 * Math.max(1, sx)" },
  { name: "mirrored INSERTs are read as blocks", file: DB, from: "if (!(sx > 0 && sy > 0))", to: "if (false)" },
  { name: "the values of an INSERT are not read back", file: DB, from: "if (mine[a.tag] !== undefined) values", to: "if (false) values" },
  { name: "no ATTDEF is written", file: DB, from: 'def.attributes.forEach((a, k) => out.push(...rowsOf(0, "ATTDEF"', to: 'def.attributes.slice(0, 0).forEach((a, k) => out.push(...rowsOf(0, "ATTDEF"' },
  { name: "no ATTRIB is written", file: DB, from: "      def.attributes.forEach((a, k) => {\n        const value", to: "      def.attributes.slice(0, 0).forEach((a, k) => {\n        const value" },
  { name: "a block edited in the file is taken for the design's own", file: EX, from: "hash(body + blocksText)", to: "hash(body)" },
  { name: "the instance's shapes are written loose as well", file: EX, from: "...(p.splines ?? []), ...(p.blockInstances ?? [])].map((e) => e.id));", to: "...(p.splines ?? [])].map((e) => e.id));" },
  { name: "an INSERT is named as a skipped entity", file: EX, from: '} else if (e.type !== "INSERT") warnings.add(', to: "} else warnings.add(" },
  { name: "the IFC report does not say blocks are lost", file: CR, from: 'entry("blocks", blockCount(p), plural(blockCount(p), "block instance"), "a block is not', to: 'false && entry("blocks", blockCount(p), plural(blockCount(p), "block instance"), "a block is not' },
  { name: "the import preview does not count blocks", file: IP, from: '{ label: "block instances", count: project.blockInstances?.length ?? 0, one: "block instance" },\n', to: "" },
];

if (process.argv.includes("--check")) {
  for (const m of mutations) {
    try { applyBreak(m, fs.readFileSync(path.join(root, m.file), "utf8")); console.log(`ok    ${m.name}`); } catch (error) { console.log(`FAIL  ${error.message}`); process.exitCode = 1; }
  }
  process.exit();
}

function runSuites() {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...suites], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const out = `${r.stdout}\n${r.stderr}`;
  const failed = [...new Set([...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]))];
  return { pass: Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN), fail: Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN), failed };
}

const baseline = runSuites();
console.log(`baseline: pass ${baseline.pass}, fail ${baseline.fail}`);
if (baseline.fail !== 0) throw new Error("the suites must be green before the red runs");
const results = [];
let allRed = true;
for (const m of mutations) {
  const file = path.join(root, m.file), bytes = fs.readFileSync(file), text = bytes.toString("utf8");
  const broken = applyBreak(m, text);
  try {
    fs.writeFileSync(file, broken);
    const run = runSuites();
    results.push({ mutation: m.name, file: m.file, ...run });
    console.log(`${run.failed.length > 0 ? "RED  " : "GREEN (not caught!) "}${m.name}: ${run.failed.length} tests failing`);
    for (const f of run.failed) console.log(`      - ${f.slice(0, 150)}`);
    if (!run.failed.length) allRed = false;
  } finally {
    fs.writeFileSync(file, bytes);
  }
}
const after = runSuites();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
if (after.fail !== 0) throw new Error("the suites are not green after the files were put back");
const outFile = process.argv[2];
if (outFile) fs.writeFileSync(path.join(root, outFile), JSON.stringify({ baseline, mutations: results, restored: after, allRed }, null, 2) + "\n");
console.log(allRed ? `all ${mutations.length} mutations were caught` : "SOME MUTATIONS WERE NOT CAUGHT");
process.exitCode = allRed ? 0 : 1;
