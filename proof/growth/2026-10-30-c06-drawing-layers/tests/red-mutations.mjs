// C-06 drawing layers, deliberate breaks: break one thing at a time in the layer rules, the places that use them and the DXF layer names, run the suites that carry the tests, record which tests go red, restore the file.
// Usage: node proof/growth/2026-10-30-c06-drawing-layers/tests/red-mutations.mjs [out.json]      (--check only verifies that every mutation matches exactly once)
// Every mutation must match its target text exactly once and turn at least one test red. The files are put back from their own bytes afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const suites = ["src/studio/architect/drawingLayers.test.ts", "src/studio/architect/dxfLayers.test.ts", "src/studio/architect/editorWorkspace.scope.test.ts"];
const A = "src/studio/architect/";
const P = A + "LayerPanel.tsx", W = A + "ArchitectWorkspace.tsx", L = A + "drawingLayers.ts", M = A + "model.ts", D = A + "drawing.ts", S = A + "selection.ts", F = A + "editingFeedback.ts", X = A + "dxfLayers.ts", E = A + "exchange.ts", R = A + "conversionReport.ts", B = A + "batchEdit.ts";

const mutations = [
  // which object is on which layer
  { name: "a hosted opening or dimension does not follow its wall's layer", file: L, from: "?? (r.wallId ? out.get(r.wallId) : undefined)", to: "" },
  { name: "moving to the default layer stores its id instead of none", file: L, from: "{ if (layerId === DEFAULT_LAYER_ID) delete r.layerId; else r.layerId = layerId; }", to: "{ r.layerId = layerId; }" },
  { name: "a door moved to its wall's layer keeps a layer id of its own", file: L, from: "if (layerId === (index.get(r.wallId ?? \"\") ?? DEFAULT_LAYER_ID)) delete r.layerId;", to: "if (false) delete r.layerId;" },
  { name: "the table is kept when only the untouched default layer is left", file: L, from: "&& only.name === DEFAULT_LAYER_NAME) delete p.drawingLayers;", to: "&& only.name === DEFAULT_LAYER_NAME) void 0;" },
  // hidden
  { name: "no object is ever on a hidden layer", file: L, from: "export const hiddenIds = (p: ArchitectProject): ReadonlySet<string> => idsOnLayersWhere(p, \"visible\", false);", to: "export const hiddenIds = (p: ArchitectProject): ReadonlySet<string> => EMPTY;" },
  { name: "the plan draws what is on a hidden layer", file: D, from: "return hidden.size ? out.filter((mark) => !mark.id || !hidden.has(mark.id)) : out;", to: "return out;" },
  { name: "Select all of a kind takes what is on a hidden layer", file: S, from: "&& !hidden.has(id));", to: ");" },
  { name: "the snaps still see a hidden wall", file: L, from: "const keep = <T extends { id: string }>(list: T[]) => list.filter((e) => !hidden.has(e.id));", to: "const keep = <T extends { id: string }>(list: T[]) => list;" },
  { name: "isolating a layer leaves the other layers shown", file: L, from: "({ ...l, visible: l.id === id })", to: "({ ...l, visible: true })" },
  { name: "show all leaves the hidden layers hidden", file: L, from: "table.map((l) => ({ ...l, visible: true })));", to: "table.map((l) => ({ ...l })));" },
  // locked
  { name: "no object is ever on a locked layer", file: L, from: "export const lockedIds = (p: ArchitectProject): ReadonlySet<string> => idsOnLayersWhere(p, \"locked\", true);", to: "export const lockedIds = (p: ArchitectProject): ReadonlySet<string> => EMPTY;" },
  { name: "a change is never checked against the locked layers", file: L, from: "if (!lockedBefore.size && !lockedAfter.size) return [];", to: "return [];" },
  { name: "deleting an object on a locked layer is allowed", file: L, from: "if (!after) found.push({ id: r.id, label: labelOf(key, r), layerName, what: \"removed\" });", to: "if (!after) continue;" },
  { name: "adding an object to a locked layer is allowed", file: L, from: "if (before.has(r.id) || !lockedAfter.has(r.id)) continue;", to: "continue;" },
  { name: "revise does not refuse a change to a locked object", file: M, from: "if (refused.length) throw Error(describeLockedViolations(refused));", to: "" },
  { name: "undo and redo are refused by a lock", file: M, from: "if (!options.ignoreLocks) {", to: "if (true) {" },
  // the table
  { name: "a layer that holds objects can be deleted", file: L, from: "if (held) throw Error(", to: "if (false) throw Error(" },
  { name: "the default layer can be deleted", file: L, from: "if (id === DEFAULT_LAYER_ID) throw Error(\"The default layer cannot be deleted.\");", to: "" },
  { name: "the default layer can be renamed", file: L, from: "if (id === DEFAULT_LAYER_ID) throw Error(`The default layer is always called", to: "if (false) throw Error(`The default layer is always called" },
  { name: "two layers may have the same name", file: L, from: "if (new Set(table.map((l) => l.name.trim().toLowerCase())).size !== table.length)", to: "if (false)" },
  { name: "an object may refer to a layer that is not in the table", file: L, from: "r.layerId !== undefined && !known.has(r.layerId)", to: "false" },
  { name: "new objects are not put on the current layer", file: L, from: "if (layerId === DEFAULT_LAYER_ID || !layersOf(draft).some((l) => l.id === layerId)) return draft;", to: "return draft;" },
  { name: "every object without a layer id is moved to the current layer, not only the new ones", file: L, from: "if (!before.has(r.id) && r.layerId === undefined)", to: "if (r.layerId === undefined)" },
  { name: "the panel does not isolate: no row is marked isolated", file: L, from: "isolated: table.length > 1 && shown.length === 1 && shown[0]!.id === layer.id", to: "isolated: false" },
  { name: "a hidden current layer is not warned about", file: L, from: "if (!layer.visible) return", to: "if (false) return" },
  // the workspace and the panel
  { name: "the layers panel keeps its last message after the design has changed", file: P, from: "{message && message.revision === project.revision && <p role", to: "{message && <p role" },
  { name: "a layers panel message is not tied to the revision it was made against", file: P, from: "setMessage({ kind: \"ok\", text: done, revision: project.revision + 1 });", to: "setMessage({ kind: \"ok\", text: done, revision: 0 });" },
  { name: "what is on a hidden layer stays selected", file: W, from: "setSelection((current) => (current.some((id) => hiddenNow.has(id)) ? current.filter((id) => !hiddenNow.has(id)) : current));", to: "void 0;" },
  { name: "a lock refuses an import or the demonstration", file: W, from: "commit(result.project, true, false, true)", to: "commit(result.project)" },
  { name: "deleting an object on a locked layer is not caught and rejects unseen", file: W, from: "    try {\n      next = removeEntity(p, id);\n    } catch (failure) {\n      setError(describeDesignError(failure, p));\n      return;\n    }", to: "    next = removeEntity(p, id);" },
  // worded
  { name: "a step that changes only the layers is named as a settings change", file: F, from: "return \"change layers\";", to: "return \"change design settings\";" },
  { name: "the preview words a move without the layers' names", file: B, from: "`layer ${layerShown(before, old[key])} → ${layerShown(after, next[key])}`", to: "`layer`" },
  // the DXF
  { name: "the DXF writes every object on its level's layer whatever layers the design has", file: E, from: "(names ? names.get(onLayer.get(id ?? \"\") ?? DEFAULT_LAYER_ID)! : \"LEVEL_\" + level.name.replace(/[^a-z0-9_-]/gi, \"_\"))", to: "(\"LEVEL_\" + level.name.replace(/[^a-z0-9_-]/gi, \"_\"))" },
  { name: "the DXF leaves out what is on a hidden layer", file: X, from: "p.drawingLayers?.some((l) => !l.visible) ? { ...p, drawingLayers: p.drawingLayers.map((l) => ({ ...l, visible: true })) } : p;", to: "p;" },
  { name: "a locked layer is written unlocked", file: X, from: " | (l.locked ? LOCKED : 0)", to: "" },
  { name: "a hidden layer is written shown", file: X, from: "(l.visible ? 0 : FROZEN) |", to: "0 |" },
  { name: "the layer table flags are all written 0", file: E, from: "String(flags),", to: "\"0\"," },
  { name: "two layers whose DXF names differ only in case are written under one name", file: X, from: "while (used.has(name.toLowerCase())) name = `${base}_${++n}`;", to: "" },
  { name: "a layer called 0 may take CAD's own layer name", file: X, from: "{ reserved: [\"0\"], escapeLevel: true }", to: "{ reserved: [], escapeLevel: true }" },
  { name: "a layer called LEVEL_ may take X-Ray's own prefix", file: X, from: "options.escapeLevel && /^LEVEL_/i.test(safe)", to: "false" },
  { name: "the table is read without the locked state", file: X, from: "locked: (current.flags & LOCKED) !== 0", to: "locked: false" },
  { name: "the table is read without the switched off state", file: X, from: "hidden: (current.flags & 3) !== 0 || current.colour < 0", to: "hidden: (current.flags & 3) !== 0" },
  { name: "layer 0 is not the default layer", file: X, from: "keyOf(name) === \"0\" ||", to: "" },
  { name: "X-Ray's own LEVEL_ layers are layers like any other", file: X, from: "(ours && /^LEVEL_/i.test(name.trim()))", to: "false" },
  { name: "100 layers beyond General are made", file: X, from: "const room = MAX_DRAWING_LAYERS - 1,", to: "const room = MAX_DRAWING_LAYERS," },
  { name: "a long layer name is kept whole", file: X, from: ".slice(0, MAX_LAYER_NAME).trim()", to: "" },
  { name: "the layers are put in the order the objects use them, not the file's layer table", file: X, from: ".sort(([a], [b]) => (at.get(a) ?? Number.MAX_SAFE_INTEGER) - (at.get(b) ?? Number.MAX_SAFE_INTEGER))", to: ".sort(() => 0)" },
  { name: "an imported object is not put on its layer", file: E, from: "if (layerId) item.layerId = layerId;", to: "if (false) item.layerId = layerId;" },
  { name: "the imported layer table is not stored", file: E, from: "if (layers.drawingLayers) p.drawingLayers = layers.drawingLayers;", to: "" },
  { name: "the import does not say what it did with the layers", file: E, from: "for (const warning of layers.warnings) warnings.add(warning);", to: "" },
  // the reports
  { name: "the DXF report says one layer per level for a design with layers", file: R, from: "${layers ? \"one layer per drawing layer\" : \"one layer per level\"}", to: "one layer per level" },
  { name: "the PDF report does not count the objects a hidden layer leaves off the sheet", file: R, from: "entry(\"hidden-layers\", hiddenIds(p).size,", to: "entry(\"hidden-layers\", 0," },
];

if (process.argv.includes("--check")) {
  for (const m of mutations) {
    const count = fs.readFileSync(path.join(root, m.file), "utf8").split(m.from).length - 1;
    console.log(`${count === 1 ? "ok   " : "FAIL "}${count} match(es): ${m.name}`);
    if (count !== 1) process.exitCode = 1;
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
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  try {
    fs.writeFileSync(file, text.replace(m.from, () => m.to));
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
