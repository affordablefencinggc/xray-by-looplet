// Quote PDF, the rule over the totals, red runs: break one thing at a time, run the quote suites, record which tests go red, restore the file.
// Usage: node proof/growth/2026-10-29-quote-total-rule/tests/red-mutations.mjs [out.json]      (--check only verifies that every mutation matches exactly once)
// Also measures the previous writer: with the previous quotePdf.ts put back (git show <previous>:path) the new test must go red and the previous tests stay green (set PREVIOUS=<commit> to do it).
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const suites = ["src/studio/pricing/quotePdf.test.ts", "src/studio/pricing/quoteSeal.test.ts"];
const Q = "src/studio/pricing/quotePdf.ts";
const mutations = [
  { name: "the rule over the sealed Total line is back at 8 pt over the baseline", file: Q,
    from: "y: y + ruleOver(11) }, end: { x: PAGE.margin + width, y: y + ruleOver(11) }", to: "y: y + 8 }, end: { x: PAGE.margin + width, y: y + 8 }" },
  { name: "the sealed Total line is not lowered, so the rule over it runs through the descenders of the Tax row", file: Q,
    from: "      y -= 4; ensure(24); page.drawLine", to: "      ensure(24); page.drawLine" },
  { name: "the rule over the draft and issued totals is back at 8 pt over the Subtotal line", file: Q,
    from: "const totalsRule = draft.seal ? 8 : ruleOver(10);", to: "const totalsRule = 8;" },
  { name: "ruleOver counts a capital as half an em, so it lifts a rule too little", file: Q,
    from: "const ruleOver = (size: number) => Math.ceil((size * 0.72 + 3.5) * 2) / 2;", to: "const ruleOver = (size: number) => Math.ceil((size * 0.5 + 3.5) * 2) / 2;" },
  { name: "ruleOver leaves no clear paper above the capitals", file: Q,
    from: "const ruleOver = (size: number) => Math.ceil((size * 0.72 + 3.5) * 2) / 2;", to: "const ruleOver = (size: number) => Math.ceil((size * 0.72 + 0.5) * 2) / 2;" },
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
  return { tests: Number((out.match(/^# tests (\d+)/m) ?? [])[1] ?? NaN), pass: Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN), fail: Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN), failed };
}

const summary = { suites };
const original = fs.readFileSync(path.join(root, Q));
if (process.env.PREVIOUS) {
  // The previous writer with this branch's tests: the new test must be the one that goes red.
  const previous = spawnSync("git", ["show", `${process.env.PREVIOUS}:${Q}`], { cwd: root, maxBuffer: 64 * 1024 * 1024 }).stdout;
  try { fs.writeFileSync(path.join(root, Q), previous); summary.previousWriterWithThisBranchsTests = { previous: process.env.PREVIOUS, ...runSuites() }; } finally { fs.writeFileSync(path.join(root, Q), original); }
  console.log(`previous writer (${process.env.PREVIOUS}) with this branch's tests: ${summary.previousWriterWithThisBranchsTests.fail} red: ${summary.previousWriterWithThisBranchsTests.failed.map((f) => f.slice(0, 80)).join(" | ")}`);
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
Object.assign(summary, { baseline, mutations: results, restored: after, everyMutationCaught: allRed && after.fail === 0 });
if (process.argv[2] && !process.argv[2].startsWith("--")) fs.writeFileSync(process.argv[2], JSON.stringify(summary, null, 2) + "\n");
if (!summary.everyMutationCaught) process.exit(1);
