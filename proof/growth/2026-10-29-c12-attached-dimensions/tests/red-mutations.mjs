// C-12 part 1 red runs: break one thing at a time in the reference logic and the places that use it, run the suite that carries the tests, record which tests go red, restore the file.
// Usage: node proof/growth/2026-10-29-c12-attached-dimensions/tests/red-mutations.mjs [out.json]      (--check only verifies that every mutation matches exactly once)
// Every mutation must match its target text exactly once and turn at least one test red. The files are put back from their own bytes afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const suites = ["src/studio/architect/freeDimensions.test.ts", "src/studio/architect/transforms.test.ts"];
const A = "src/studio/architect/dimensionAnchors.ts", M = "src/studio/architect/model.ts", B = "src/studio/architect/batchEdit.ts", E = "src/studio/architect/editingFeedback.ts", T = "src/studio/architect/transforms.ts";

const mutations = [
  // resolving
  { name: "a curve's end is taken at its start angle", file: A,
    from: 'ref.end === "start" ? curve.startAngle : curve.endAngle', to: "curve.startAngle" },
  { name: "a point half a millimetre away still matches an element end", file: A,
    from: "tolerance = 0.01): AnchorRef | null {", to: "tolerance = 0.6): AnchorRef | null {" },
  { name: "a point matches an element end on any level", file: A,
    from: 'if (segment.levelId === levelId) for (const end of ["a", "b"] as const)', to: 'for (const end of ["a", "b"] as const)' },
  { name: "a dimension may follow an element on another level", file: A,
    from: 'if (found.levelId !== d.levelId) throw Error("A dimension follows an element on another level.");', to: "" },
  { name: "a reference to an element that is not in the design is ignored", file: A,
    from: 'if (!found) throw Error("A dimension follows an element that is not in the design.");', to: "if (!found) continue;" },
  { name: "only the first end of a dimension follows", file: A,
    from: 'for (const [end, ref] of [["a", d.aRef], ["b", d.bRef]] as const) {', to: 'for (const [end, ref] of [["a", d.aRef]] as const) {' },
  { name: "stopping a dimension following leaves its second reference", file: A,
    from: "{ delete d.aRef; delete d.bRef; }", to: "{ delete d.aRef; }" },
  { name: "the dimensions that follow an element are found by their first end only", file: A,
    from: ".filter((d) => (d.aRef && elementIds.has(d.aRef.id)) || (d.bRef && elementIds.has(d.bRef.id)))", to: ".filter((d) => d.aRef && elementIds.has(d.aRef.id))" },
  // the design
  { name: "validating the design does not follow the elements", file: M,
    from: "  followAnchors(p);\n", to: "  // followAnchors(p);\n" },
  { name: "deleting an element leaves the dimensions that follow it", file: M,
    from: "q.freeDimensions.filter((d) => d.id !== id && d.aRef?.id !== id && d.bRef?.id !== id);", to: "q.freeDimensions.filter((d) => d.id !== id);" },
  { name: "the stored dimension has no second reference", file: M,
    from: ", aRef: anchorRefSchema.optional(), bRef: anchorRefSchema.optional() })", to: ", aRef: anchorRefSchema.optional() })" },
  { name: "the batch delete leaves the dimensions that follow what it removes", file: B,
    from: "q.freeDimensions.filter((d) => !gone.has(d.id) && !(d.aRef && gone.has(d.aRef.id)) && !(d.bRef && gone.has(d.bRef.id)));", to: "q.freeDimensions.filter((d) => !gone.has(d.id));" },
  // with the transforms of C-08
  { name: "a dimension that follows an element that is not selected is moved on its own anyway", file: T,
    from: "      if (stuck) {", to: "      if (false as boolean) {" },
  { name: "a copied dimension keeps following the original's wall", file: T,
    from: "if (mapped) ref.id = mapped;", to: "if (mapped) ref.id = ref.id;" },
  { name: "the wall delete confirmation does not count the dimensions that follow the wall", file: E,
    from: "project.dimensions.filter(item => item.wallId === wallId).length + dimensionsFollowing(project, new Set([wallId])).length,", to: "project.dimensions.filter(item => item.wallId === wallId).length," },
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
const summary = { suites, baseline, mutations: results, restored: after, everyMutationCaught: allRed && after.fail === 0 };
if (process.argv[2] && !process.argv[2].startsWith("--")) fs.writeFileSync(process.argv[2], JSON.stringify(summary, null, 2) + "\n");
if (!summary.everyMutationCaught) process.exit(1);
