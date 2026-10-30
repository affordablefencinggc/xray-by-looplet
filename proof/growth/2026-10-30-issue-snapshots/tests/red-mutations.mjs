// Issue snapshots and the revision delta, deliberate breaks: break one thing at a time in what an issue freezes, how a re-created issue and a delta read it back and the issued-versus-model check; run the
// suites that carry the tests, record which tests go red.
// Usage: node proof/growth/2026-10-30-issue-snapshots/tests/red-mutations.mjs [out.json]      (--check only verifies that every mutation matches exactly once)
// Every mutation must match its target text exactly once and turn at least one test red. The files are put back from their own bytes afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const A = "src/studio/architect/";
const suites = [A + "issueSnapshots.test.ts", A + "issuedDrawing.test.ts", A + "annotationDelta.test.ts", A + "revisionDelta.test.ts", A + "revisionDeltaIssues.test.ts", "src/studio/exportLog.test.ts"];
const IH = A + "issueHistory.ts", RD = A + "revisionDelta.ts", AD = A + "annotationDelta.ts", CO = "src/studio/consistency.ts";

const mutations = [
  // what an issue freezes
  { name: "the issue does not keep the polylines", file: IH, from: "    ...(project.polylines?.length ? { polylines: structuredClone(project.polylines) } : {}),\n", to: "" },
  { name: "the issue does not keep the splines", file: IH, from: "    ...(project.splines?.length ? { splines: structuredClone(project.splines) } : {}),\n", to: "" },
  { name: "the issue does not keep the layer table", file: IH, from: "    ...(project.drawingLayers ? { drawingLayers: structuredClone(project.drawingLayers) } : {}),\n", to: "" },
  { name: "the issue keeps the polylines by reference, not as a copy", file: IH, from: "{ polylines: structuredClone(project.polylines) }", to: "{ polylines: project.polylines }" },
  { name: "the issue keeps the layer table by reference, not as a copy", file: IH, from: "{ drawingLayers: structuredClone(project.drawingLayers) }", to: "{ drawingLayers: project.drawingLayers }" },
  { name: "the issue stores an empty list of polylines for a design with none", file: IH, from: "...(project.polylines?.length ? {", to: "...(project.polylines ? {" },
  // what a re-created issue and a delta read back
  { name: "a re-created issue is built without the polylines", file: RD, from: "      ...(issue.snapshot.polylines ? { polylines: structuredClone(issue.snapshot.polylines) } : {}),\n", to: "" },
  { name: "a re-created issue is built without the splines", file: RD, from: "      ...(issue.snapshot.splines ? { splines: structuredClone(issue.snapshot.splines) } : {}),\n", to: "" },
  { name: "a re-created issue is built without the layer table", file: RD, from: "      ...(issue.snapshot.drawingLayers ? { drawingLayers: structuredClone(issue.snapshot.drawingLayers) } : {}),\n", to: "" },
  { name: "a re-created issue shows every layer, whatever was hidden when it was issued", file: RD, from: "{ drawingLayers: structuredClone(issue.snapshot.drawingLayers) }", to: "{ drawingLayers: issue.snapshot.drawingLayers.map((layer) => ({ ...layer, visible: true })) }" },
  { name: "an issue whose objects are on layers but which kept no table is not refused", file: RD, from: "if (!issue.snapshot.drawingLayers && LAYERED_KINDS.some(", to: "if (false && LAYERED_KINDS.some(" },
  { name: "the refusal looks at the walls only", file: RD, from: "LAYERED_KINDS.some((kind) => frozen[kind]?.some((object) => object.layerId))", to: "frozen.walls?.some((object) => object.layerId)" },
  { name: "the refusal also fires for an issue whose objects are all on the default layer", file: RD, from: "frozen[kind]?.some((object) => object.layerId))", to: "frozen[kind]?.length)" },
  { name: "a wall moved to another layer is not named", file: RD, from: "    layerChange(baselineProj, targetProj, bw, tw, changes);\n", to: "" },
  { name: "the two layers' names are the wrong way round", file: RD, from: "`Layer changed ${nameIn(baselineProj, from)} → ${nameIn(targetProj, to)}`", to: "`Layer changed ${nameIn(targetProj, to)} → ${nameIn(baselineProj, from)}`" },
  { name: "a layer renamed since is read as a move of its objects", file: RD, from: "  if (from === to) return;\n", to: "  if (from === to && layersOf(baselineProj).find((l) => l.id === from)?.name === layersOf(targetProj).find((l) => l.id === to)?.name) return;\n" },
  // the delta's drafting comparison
  { name: "polylines are not compared", file: AD, from: "  polylines: 'Polyline', splines: 'Spline',\n", to: "  splines: 'Spline',\n" },
  { name: "splines are not compared", file: AD, from: "  polylines: 'Polyline', splines: 'Spline',\n", to: "  polylines: 'Polyline',\n" },
  { name: "a revision with no list of polylines is read as unavailable, not as none", file: AD, from: "new Set(['polylines', 'splines'])", to: "new Set([])" },
  { name: "a polyline's points are listed in full, however many", file: AD, from: "if ((field === 'points' || field === 'controlPoints') && Array.isArray(x) && Array.isArray(y)) {", to: "if (false) {" },
  { name: "every point is counted as moved", file: AD, from: "${x.filter((point, index) => canonical(point) !== canonical(y[index])).length} of ${x.length}", to: "${x.length} of ${x.length}" },
  { name: "a point added or taken out is not said as a change of count", file: AD, from: "return x.length !== y.length\n", to: "return false\n" },
  { name: "an added polyline is listed field by field", file: AD, from: "if (key === 'polylines') return [", to: "if (false) return [" },
  { name: "an added or removed curve is told without its layer", file: AD, from: "const layer = item.layerId && item.layerId !== DEFAULT_LAYER_ID ?", to: "const layer = false ?" },
  { name: "a layer id is shown instead of the layer's name", file: AD, from: "`layer: ${was ? nameIn(before, was) : 'absent'}", to: "`layer: ${was ? was : 'absent'}" },
  { name: "a layer shown or hidden between two revisions is not reported", file: AD, from: "        if (a.visible !== b.visible) changes.push(", to: "        if (false) changes.push(" },
  { name: "a layer added between two revisions is not reported", file: AD, from: "      } else if (b) changes.push(", to: "      } else if (false) changes.push(" },
  // the issued-versus-model check
  { name: "polylines are not compared with the model", file: CO, from: "\"arcs\", \"polylines\", \"splines\", \"grids\"", to: "\"arcs\", \"splines\", \"grids\"" },
  { name: "splines are not compared with the model", file: CO, from: "\"polylines\", \"splines\", \"grids\"", to: "\"polylines\", \"grids\"" },
  { name: "free dimensions are not compared with the model", file: CO, from: "\"dimensions\", \"freeDimensions\"]", to: "\"dimensions\"]" },
  { name: "a layer shown or hidden since the issue is not noticed", file: CO, from: "shown.get(layer.id) !== layer.visible) layers += 1;", to: "shown.get(layer.id) !== layer.visible) layers += 0;" },
  { name: "a layer that is only in the model counts as shown or hidden differently", file: CO, from: "if (shown.has(layer.id) && shown.get(layer.id) !== layer.visible)", to: "if (shown.get(layer.id) !== layer.visible)" },
  { name: "the layer sentence says shown, not shown or hidden differently", file: CO, from: "\"layers are\"} shown or hidden differently.", to: "\"layers are\"} shown.\n" },
  { name: "the layer count is not in the numbers", file: CO, from: "...(layers ? { layersShownOrHidden: layers } : {})", to: "" },
  { name: "layers alone are not enough to say the sheets differ", file: CO, from: "if (!changed && !added && !removed && !layers) return", to: "if (!changed && !added && !removed) return" },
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
