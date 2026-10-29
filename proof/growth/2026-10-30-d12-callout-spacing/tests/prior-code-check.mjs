// D-12 callout spacing, red first: the new tests against the previous code.
// The two files that hold the integration points (sheetCallouts.ts: what calloutsForSheet returns, and sheetCalloutPlacements.ts: what placing a callout again does) are put back as the base commit has them;
// the new module and its geometry constants stay, because they have nothing to be compared with (the base has no spacing at all). The tests that exercise only the new module are green on both; the ones
// that ask a sheet, a PDF or the list of placed callouts for the result must go red. The files are put back from their own bytes afterwards.
// Usage: node proof/growth/2026-10-30-d12-callout-spacing/tests/prior-code-check.mjs <base commit> [out.json]
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const base = process.argv[2];
if (!base || !/^[0-9a-f]{7,40}$/.test(base)) throw new Error("give the base commit the branch started from");
const suite = "src/studio/architect/sheetCalloutSpacing.test.ts";
const swapped = ["src/studio/architect/sheetCallouts.ts", "src/studio/architect/sheetCalloutPlacements.ts"];

function run() {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", suite], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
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
console.log(`previous code: ${previous.pass} pass, ${previous.fail} fail`);
for (const f of previous.failed) console.log(`  RED   ${f.slice(0, 170)}`);
for (const f of previous.passed) console.log(`  green ${f.slice(0, 170)}`);
console.log(`restored: ${current.pass} pass, ${current.fail} fail`);
const summary = { base, suite, swapped, previous: { pass: previous.pass, fail: previous.fail, failed: previous.failed, passed: previous.passed }, restored: { pass: current.pass, fail: current.fail } };
if (process.argv[3]) {
  fs.writeFileSync(process.argv[3], JSON.stringify(summary, null, 2) + "\n");
  fs.writeFileSync(process.argv[3].replace(/\.json$/, ".tap"), previous.out.replace(/C:\\\\repos\\\\xray-engine-w-editor\\\\/g, "").replace(/\r/g, ""));
}
if (current.fail !== 0 || previous.fail === 0) process.exit(1);
