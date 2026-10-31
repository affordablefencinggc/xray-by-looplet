// D-12 section target: deliberate breaks of how a cross-sheet reference is marked as the target of the design's section line (the schema, the one-per-design rule, making one, reading the browser-only record), run against the
// section target suite and the existing reference suites; each must go red. The form is proved by the browser journey's own breaks.
// Usage: node proof/growth/2026-10-31-d12-section-target/tests/red-mutations.mjs [out.json]   (--check only verifies that every mutation applies)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const SC = "src/studio/architect/sheetReferenceSchema.ts", RU = "src/studio/architect/sheetReferenceRules.ts";
const suites = ["sheetSectionTarget", "sheetDetailTargets", "sheetReferencesInDesign"].map((n) => "src/studio/architect/" + n + ".test.ts");
function applyBreak(m, text) {
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  return text.replace(m.from, () => m.to);
}
const NL = String.fromCharCode(10);
const mutations = [
  { name: "the marker is not in the schema", file: SC, from: "    section: z.literal(true).optional()," + NL, to: "" },
  { name: "the marker may be false", file: SC, from: "section: z.literal(true).optional()", to: "section: z.boolean().optional()" },
  { name: "two section targets are accepted when a design is read", file: SC, from: "if (refs.filter((r) => r.section).length > 1) throw Error(", to: "if (refs.filter((r) => r.section).length > 99) throw Error(" },
  { name: "the one-per-design rule is not checked when a design is read", file: SC, from: '  if (refs.filter((r) => r.section).length > 1) throw Error("The design has one section line, so only one reference can be its target.");' + NL, to: "" },
  { name: "making a reference ignores the section marker", file: RU, from: "...(input.section ? { section: true as const } : {}), createdAt: now() }];", to: "createdAt: now() }];" },
  { name: "an ordinary reference is written with a section: false", file: RU, from: "...(input.section ? { section: true as const } : {}), createdAt: now() }];", to: "section: (input.section ? true : false) as never, createdAt: now() }];" },
  { name: "a second section target can be made", file: RU, from: '  if (input.section && list.some(r => r.section)) throw Error("The design has one section line and its target is already set. Remove that reference first to make another.");' + NL, to: "" },
  { name: "any earlier reference blocks making the section target", file: RU, from: "if (input.section && list.some(r => r.section)) throw Error(", to: "if (input.section && list.length) throw Error(" },
  { name: "the browser-only record refuses a marker", file: RU, from: "(r.section === undefined || r.section === true) &&", to: "(r.section === undefined) &&" },
  { name: "the browser-only record accepts any marker", file: RU, from: "(r.section === undefined || r.section === true) &&", to: "true &&" },
];

if (process.argv.includes("--check")) {
  for (const m of mutations) { try { applyBreak(m, fs.readFileSync(path.join(root, m.file), "utf8")); console.log(`ok    ${m.name}`); } catch (error) { console.log(`FAIL  ${error.message}`); process.exitCode = 1; } }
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
  try {
    fs.writeFileSync(file, applyBreak(m, text));
    const run = runSuites();
    results.push({ mutation: m.name, file: m.file, ...run });
    console.log(`${run.failed.length > 0 ? "RED  " : "GREEN (not caught!) "}${m.name}: ${run.failed.length} tests failing`);
    for (const f of run.failed) console.log(`      - ${f.slice(0, 150)}`);
    if (!run.failed.length) allRed = false;
  } finally { fs.writeFileSync(file, bytes); }
}
const after = runSuites();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
if (after.fail !== 0) throw new Error("the suites are not green after the files were put back");
if (process.argv[2]) fs.writeFileSync(path.join(root, process.argv[2]), JSON.stringify({ baseline, mutations: results, restored: after, allRed }, null, 2) + "\n");
console.log(allRed ? `all ${mutations.length} mutations were caught` : "SOME MUTATIONS WERE NOT CAUGHT");
process.exitCode = allRed ? 0 : 1;
