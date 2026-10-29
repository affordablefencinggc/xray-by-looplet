// PDF font in the other writers: what the code before this branch did, measured.
//   A  the previous writers (quotePdf.ts, qsPackageExport.ts, hvacSchedules.ts, issuedDrawingPdf.ts) and the quote golden with the previous test files   -> green (the suites did not see the problem)
//   B  the previous writers with this branch's test files and golden                                                                                   -> the new tests are red, each for the reason in the log
// Usage: node proof/growth/2026-10-29-pdf-font-writers/tests/prior-code-check.mjs <previous-commit> [out.json]
// The files are put back from their own bytes afterwards; the tree is the same as before the script ran (nothing is committed or staged by it).
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const base = process.argv[2];
if (!base || !/^[0-9a-f]{7,40}$/.test(base)) throw new Error("give the previous commit (the font branch tip this branch started from)");
const writers = ["src/studio/pricing/quotePdf.ts", "src/studio/industries/quantity-surveying/qsPackageExport.ts", "src/studio/industries/hvac/hvacSchedules.ts", "src/studio/architect/issuedDrawingPdf.ts"];
const data = ["src/studio/pricing/fixtures/unsealed-quote-pdf-text.golden.json"];
const tests = [
  "src/studio/pricing/quotePdf.test.ts", "src/studio/pricing/quoteSeal.test.ts", "src/studio/industries/quantity-surveying/qsPackageExport.test.ts", "src/studio/industries/quantity-surveying/qsBuildUpExport.test.ts",
  "src/studio/industries/quantity-surveying/QSCostPlanPackagePanel.test.ts", "src/studio/industries/quantity-surveying/QuantityReportView.test.ts", "src/studio/industries/hvac/hvacSchedules.test.ts",
  "src/studio/industries/hvac/hvacPressureLoss.test.ts", "src/studio/architect/issuedDrawingPdf.test.ts", "src/studio/architect/issueSignOff.test.ts",
];

const show = (file) => spawnSync("git", ["show", `${base}:${file}`], { cwd: root, encoding: "buffer", maxBuffer: 64 * 1024 * 1024 }).stdout;
const original = Object.fromEntries([...writers, ...data, ...tests].map((file) => [file, fs.readFileSync(path.join(root, file))]));
const put = (file, bytes) => fs.writeFileSync(path.join(root, file), bytes);

function runTests() {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...tests], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const out = `${r.stdout}\n${r.stderr}`;
  const failed = [...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]);
  return { tests: Number((out.match(/^# tests (\d+)/m) ?? [])[1]), pass: Number((out.match(/^# pass (\d+)/m) ?? [])[1]), fail: Number((out.match(/^# fail (\d+)/m) ?? [])[1]), failed: [...new Set(failed)] };
}

const results = {};
try {
  // A: everything the previous commit had.
  for (const file of [...writers, ...data, ...tests]) put(file, show(file));
  results.A_previous_code_previous_tests = runTests();
  // B: the previous writers, with this branch's tests and golden.
  for (const file of [...data, ...tests]) put(file, original[file]);
  results.B_previous_writers_this_branchs_tests = runTests();
} finally {
  for (const [file, bytes] of Object.entries(original)) put(file, bytes);
}
const diff = spawnSync("git", ["diff", "--stat", "--", "src"], { cwd: root, encoding: "utf8" }).stdout.trim();
const out = { previousCommit: base, ...results, srcDiffAfterRestoreIsEmpty: diff === "" };
// Plain ASCII: a character outside it is written as its JSON escape.
const nonAscii = new RegExp("[" + String.fromCharCode(0x80) + "-" + String.fromCharCode(0xffff) + "]", "g");
const text = JSON.stringify(out, null, 2).replace(nonAscii, (c) => String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
console.log(text);
if (process.argv[3]) fs.writeFileSync(process.argv[3], text + "\n");
const ok = results.A_previous_code_previous_tests.fail === 0 && results.B_previous_writers_this_branchs_tests.fail > 0;
if (!ok) process.exit(1);
