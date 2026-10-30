// Q-07 (not measured) and the inspector heading: deliberate breaks. Break one thing at a time in the issued-versus-model check, the heading helper and its use; run the suites that carry the tests.
// Usage: node proof/growth/2026-10-30-q07-heading/tests/red-mutations.mjs [out.json]   (--check only verifies that every mutation applies)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const A = "src/studio/architect/", CO = "src/studio/consistency.ts", HE = A + "inspectorHeading.ts", AI = A + "ArchitectInspector.tsx";
const suites = [A + "issueSnapshots.test.ts", A + "inspectorHeading.test.ts", A + "inspectorCurves.test.ts", "src/studio/exportLog.test.ts", A + "editorWorkspace.scope.test.ts"];
/** Apply one break to a file's text: a text replaced exactly once, or an edit function that must change the text. */
function applyBreak(m, text) {
  if (m.edit) { const out = m.edit(text); if (out === text) throw new Error(`${m.name}: the edit changed nothing`); return out; }
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  return text.replace(m.from, () => m.to);
}

const mutations = [
  { name: "an issue without the free-dimension list is read as empty", file: CO, from: 'if (key === "freeDimensions" && !Array.isArray(then.freeDimensions)) { unmeasured = true; continue; }', to: "" },
  { name: "an issue with the list is also called not measured", file: CO, from: '!Array.isArray(then.freeDimensions)) { unmeasured = true;', to: 'true) { unmeasured = true;' },
  { name: "the note is not said when the check agrees", file: CO, from: '[...notMeasured, { code: "issue-revision-only",', to: '[{ code: "issue-revision-only",' },
  { name: "the note is not said when the check differs", file: CO, from: '...notMeasured], numbers);', to: '], numbers);' },
  { name: "the note's sentence does not say the issue did not record its list", file: CO, from: "Free dimensions were not measured: this issue did not record its free-dimension list.", to: "Free dimensions were not measured." },
  { name: "the note carries the wrong code", file: CO, from: 'code: "issue-free-dimensions-not-measured", state: "note"', to: 'code: "issue-unmeasured", state: "note"' },
  { name: "the note is a difference, not a note", file: CO, from: 'code: "issue-free-dimensions-not-measured", state: "note"', to: 'code: "issue-free-dimensions-not-measured", state: "differ"' },
  { name: "a wall dimension is not named", file: HE, from: "  if (p.dimensions.some((d) => d.id === id)) return \"Dimension\";\n", to: "" },
  { name: "a free dimension is not named", file: HE, from: "  if ((p.freeDimensions ?? []).some((d) => d.id === id)) return \"Free dimension\";\n", to: "" },
  { name: "an arc is not named", file: HE, from: "  if (p.arcs.some((a) => a.id === id)) return \"Arc\";\n", to: "" },
  { name: "a free dimension is named Dimension", file: HE, from: "return \"Free dimension\";", to: "return \"Dimension\";" },
  { name: "every selection is named Arc", file: HE, from: "  return null;\n}", to: "  return \"Arc\";\n}" },
  { name: "nothing selected is named", file: HE, from: "  if (!id) return null;\n", to: "  if (!id) return \"Dimension\";\n" },
  { name: "the inspector does not use the helper", file: AI, from: "annotationHeading(p, selected) ?? ", to: "" },
  { name: "the helper comes after the room name", file: AI, from: "curve?.heading ?? annotationHeading(p, selected) ?? room?.name", to: "curve?.heading ?? room?.name ?? annotationHeading(p, selected)" },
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
