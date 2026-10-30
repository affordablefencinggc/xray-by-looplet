// The polyline and spline editor in the right-hand inspector and the free-dimension rule for issues and the delta, red first: the new and changed tests against the previous code.
// Every existing source file that this branch changed (draftingCurves.ts, DraftingInspector.tsx, ArchitectInspector.tsx, issueHistory.ts, annotationDelta.ts) is put back as the base commit has it; the new
// files (DraftingEditor.tsx, draftingEditor.css) and the tests stay. The tests that only guard what was true before (the unchanged parts of the comparison, a record from before the rule) are green on both;
// the ones that ask for the curve finder, the editor in the inspector, the stored free-dimension list or the delta's free-dimension lines must go red. The files are put back from their own bytes afterwards.
// Usage: node proof/growth/2026-10-30-inspector-curves/tests/prior-code-check.mjs <base commit> [out.json]
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const base = process.argv[2];
if (!base || !/^[0-9a-f]{7,40}$/.test(base)) throw new Error("give the base commit the branch started from");
const suites = ["inspectorCurves", "issueSnapshots", "issuedDrawing", "editorWorkspace.scope"].map((n) => `src/studio/architect/${n}.test.ts`);
const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 }).split(/\r?\n/).filter(Boolean);
// Files that exist at the base and that the branch changed (not tests: the new suite stays).
const swapped = git(["diff", "--name-only", "--diff-filter=M", base, "HEAD", "--", "src/studio/architect"]).filter((f) => !/\.test\.ts$/.test(f) && /\.tsx?$/.test(f));

function run() {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...suites], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const out = `${r.stdout}\n${r.stderr}`;
  const names = (re) => [...new Set([...out.matchAll(re)].map((m) => m[1]))];
  return { out, pass: Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN), fail: Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN), failed: names(/^\s*not ok \d+ - (.+)$/gm), passed: names(/^\s*ok \d+ - (.+)$/gm) };
}

const saved = swapped.map((f) => [f, fs.readFileSync(path.join(root, f))]);
let previous;
try {
  for (const f of swapped) fs.writeFileSync(path.join(root, f), execFileSync("git", ["show", `${base}:${f}`], { cwd: root, maxBuffer: 1 << 26 }));
  previous = run();
} finally {
  for (const [f, bytes] of saved) fs.writeFileSync(path.join(root, f), bytes);
}
const current = run();
console.log(`previous code (${swapped.length} files put back as ${base}): ${previous.pass} pass, ${previous.fail} fail`);
for (const f of previous.failed) console.log(`  RED   ${f.slice(0, 170)}`);
for (const f of previous.passed) console.log(`  green ${f.slice(0, 170)}`);
console.log(`restored: ${current.pass} pass, ${current.fail} fail`);
const summary = { base, suites, swapped, previous: { pass: previous.pass, fail: previous.fail, failed: previous.failed, passed: previous.passed }, restored: { pass: current.pass, fail: current.fail } };
if (process.argv[3]) {
  fs.writeFileSync(process.argv[3], JSON.stringify(summary, null, 2) + "\n");
  fs.writeFileSync(process.argv[3].replace(/\.json$/, ".tap"), previous.out.replace(/C:\\\\repos\\\\xray-engine-w-editor\\\\/g, "").replace(/\r/g, ""));
}
if (current.fail !== 0 || previous.fail === 0) process.exit(1);
