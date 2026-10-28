// PDF text fix: what the code before this branch did, measured.
//   A  the previous sheets.ts, sheetCallouts.ts and issuedDrawingPdf.ts with the previous test files   -> green (the suites did not see the problem)
//   B  the same previous code with this branch's test files                                            -> the new tests are red, each for the reason in the log (WinAnsi cannot encode, or no composing)
// Usage: node proof/growth/2026-10-29-pdf-text-printable/tests/prior-code-check.mjs <previous-commit> [out.json]
// The files are put back from their own bytes afterwards; `git status --short -- src` must be empty (nothing is committed or staged by this script).
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const base = process.argv[2];
if (!base || !/^[0-9a-f]{7,40}$/.test(base)) throw new Error("give the previous commit (the integration tip this branch started from)");
const code = ["src/studio/architect/sheets.ts", "src/studio/architect/sheetCallouts.ts", "src/studio/architect/issuedDrawingPdf.ts"];
const tests = ["src/studio/architect/sheetExport.test.ts", "src/studio/architect/issuedDrawingPdf.test.ts"];

const show = (file) => spawnSync("git", ["show", `${base}:${file}`], { cwd: root, encoding: "buffer", maxBuffer: 64 * 1024 * 1024 }).stdout;
const original = Object.fromEntries([...code, ...tests].map((file) => [file, fs.readFileSync(path.join(root, file))]));
const put = (file, bytes) => fs.writeFileSync(path.join(root, file), bytes);

function run() {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...tests], { cwd: root, encoding: "utf8" });
  const out = `${r.stdout}\n${r.stderr}`;
  const failed = [...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]);
  const reasons = [...new Set([...out.matchAll(/^\s*error: '?(WinAnsi cannot encode [^'\n]*)'?\s*$/gm)].map((m) => m[1]))];
  return { tests: Number((out.match(/^# tests (\d+)/m) ?? [])[1]), pass: Number((out.match(/^# pass (\d+)/m) ?? [])[1]), fail: Number((out.match(/^# fail (\d+)/m) ?? [])[1]), failed: [...new Set(failed)], winAnsiErrors: reasons };
}

const results = {};
try {
  for (const file of [...code, ...tests]) put(file, show(file));
  results.A_previous_code_previous_tests = run();
  for (const file of tests) put(file, original[file]);
  results.B_previous_code_this_branchs_tests = run();
} finally {
  for (const [file, bytes] of Object.entries(original)) put(file, bytes);
}
const clean = spawnSync("git", ["status", "--short", "--", "src"], { cwd: root, encoding: "utf8" }).stdout.trim();
const out = { previousCommit: base, ...results, srcStatusAfter: clean === "" ? "clean" : clean };
// Plain ASCII: a character outside it (the tick in an error message) is written as its JSON escape.
const nonAscii = new RegExp("[" + String.fromCharCode(0x80) + "-" + String.fromCharCode(0xffff) + "]", "g");
const json = JSON.stringify(out, null, 2).replace(nonAscii, (c) => String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
console.log(json);
if (process.argv[3]) fs.writeFileSync(process.argv[3], json + "\n");
const ok = results.A_previous_code_previous_tests.fail === 0 && results.B_previous_code_this_branchs_tests.fail > 0 && clean === "";
if (!ok) process.exit(1);
