// Naming of new objects, deliberate breaks: break one thing at a time in the naming rules and in the places that use them, run the suite that carries the tests, record which tests go red, restore the file.
// Usage: node proof/growth/2026-10-29-new-element-names/tests/red-mutations.mjs [out.json]      (--check only verifies that every mutation matches exactly once)
// Every mutation must match its target text exactly once and turn at least one test red. The files are put back from their own bytes afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const suites = ["src/studio/architect/entityNames.test.ts"];
const N = "src/studio/architect/entityNames.ts", W = "src/studio/architect/ArchitectWorkspace.tsx";

const mutations = [
  // roofs and slabs
  { name: "a new roof or slab is named by counting only (no search for a free name)", file: N,
    from: "  while (taken.has(word + n)) n++;\n", to: "" },
  { name: "a name is checked against the same kind only, so a slab renamed like a roof is repeated by a roof", file: N,
    from: "new Set([...p.walls, ...p.slabs, ...p.roofs].map((item) => item.name))", to: "new Set((kind === \"roof\" ? p.roofs : p.slabs).map((item) => item.name))" },
  { name: "the numbering starts at 1 instead of counting up from the number of its kind", file: N,
    from: "let n = (kind === \"roof\" ? p.roofs : p.slabs).length + 1;", to: "let n = 1;" },
  // door and window marks
  { name: "a new door or window is marked by counting only (no search for a free mark)", file: N,
    from: "  while (taken.has(mark(n).toLowerCase())) n++;\n", to: "" },
  { name: "a taken mark is replaced by a random one", file: N,
    from: "while (taken.has(mark(n).toLowerCase())) n++;", to: "while (taken.has(mark(n).toLowerCase())) n = Math.floor(Math.random() * 999);" },
  { name: "marks are compared with their case, so d03 does not hold D03", file: N,
    from: "while (taken.has(mark(n).toLowerCase())) n++;", to: "while (taken.has(mark(n))) n++;" },
  { name: "doors and windows are counted together", file: N,
    from: "let n = p.openings.filter((o) => o.kind === kind).length + 1;", to: "let n = p.openings.length + 1;" },
  // grid lines
  { name: "a new grid line is labelled by counting only (no search for a free label)", file: N,
    from: "  while (taken.has(label(i))) i++;\n", to: "" },
  { name: "grid letters run on into punctuation after Z", file: N,
    from: "String.fromCharCode(65 + ((k - 1) % 26)) + letters;", to: "String.fromCharCode(64 + k) + letters;" },
  { name: "vertical and horizontal grid lines swap their kinds of label", file: N,
    from: "if (axis === \"y\") return String(i + 1);", to: "if (axis === \"x\") return String(i + 1);" },
  // the workspace
  { name: "the Roof and Slab tools name a new roof or slab by counting again", file: W,
    from: "name: unusedBoundaryName(q, tool === \"roof\" ? \"roof\" : \"slab\"),",
    to: "name: (tool === \"roof\" ? \"Roof \" : \"Slab \") + (tool === \"roof\" ? q.roofs.length + 1 : q.slabs.length + 1)," },
  { name: "the Door and Window tools choose the mark at random again when the counted one is taken", file: W,
    from: "const tag = unusedOpeningTag(p, kind);",
    to: "let tag = (kind === \"door\" ? \"D\" : \"W\") + String(p.openings.filter((o) => o.kind === kind).length + 1).padStart(2, \"0\"); while (p.openings.some((o) => o.tag === tag)) tag = (kind === \"door\" ? \"D\" : \"W\") + Math.floor(Math.random() * 999);" },
  { name: "the Grid tool labels a new line by counting again", file: W,
    from: "label: unusedGridLabel(q, gridAxis),",
    to: "label: gridAxis === \"x\" ? String.fromCharCode(65 + q.grids.filter((g) => g.axis === \"x\").length) : String(1 + q.grids.filter((g) => g.axis === \"y\").length)," },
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
