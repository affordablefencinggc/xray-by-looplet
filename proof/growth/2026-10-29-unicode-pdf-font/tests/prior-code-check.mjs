// Unicode PDF font: what the code before this branch did, measured.
//   A  the previous writers (sheets.ts, issuedDrawingPdf.ts), pdfText.ts and sheetCallouts.ts with the previous test files   -> green (the suites did not see the problem);
//      on the PDFs this code writes, the pdf.js reader the tests now use finds the same words as the old way of decoding (tests/reader-parity.mjs); sizes and times (tests/sizes.mjs)
//   B  the previous writers with this branch's test files and the new modules                                                  -> the new tests are red, each for the reason in the log
// Usage: node proof/growth/2026-10-29-unicode-pdf-font/tests/prior-code-check.mjs <previous-commit> [out.json]
// The files are put back from their own bytes afterwards; the tree is the same as before the script ran (nothing is committed or staged by it).
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const here = "proof/growth/2026-10-29-unicode-pdf-font/tests";
const base = process.argv[2];
if (!base || !/^[0-9a-f]{7,40}$/.test(base)) throw new Error("give the previous commit (the integration tip this branch started from)");
const dir = "src/studio/architect/";
const writers = [dir + "sheets.ts", dir + "issuedDrawingPdf.ts"];
const otherCode = [dir + "pdfText.ts", dir + "sheetCallouts.ts"];
const tests = ["sheetExport", "issueSet", "issueSignOff", "issuedDrawingPdf", "pdfStyleParity"].map((name) => `${dir}${name}.test.ts`);

const show = (file) => spawnSync("git", ["show", `${base}:${file}`], { cwd: root, encoding: "buffer", maxBuffer: 64 * 1024 * 1024 }).stdout;
const original = Object.fromEntries([...writers, ...otherCode, ...tests].map((file) => [file, fs.readFileSync(path.join(root, file))]));
const put = (file, bytes) => fs.writeFileSync(path.join(root, file), bytes);
const node = (args) => spawnSync(process.execPath, ["--experimental-strip-types", ...args], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

function runTests() {
  const r = node(["--test", "--test-reporter=tap", ...tests]);
  const out = `${r.stdout}\n${r.stderr}`;
  const failed = [...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]);
  return { tests: Number((out.match(/^# tests (\d+)/m) ?? [])[1]), pass: Number((out.match(/^# pass (\d+)/m) ?? [])[1]), fail: Number((out.match(/^# fail (\d+)/m) ?? [])[1]), failed: [...new Set(failed)] };
}
const json = (r) => { try { return JSON.parse(r.stdout.slice(r.stdout.indexOf("{"))); } catch { return { error: (r.stdout + r.stderr).slice(-600) }; } };

const results = {};
try {
  // A: everything the previous commit had.
  for (const file of [...writers, ...otherCode, ...tests]) put(file, show(file));
  results.A_previous_code_previous_tests = runTests();
  results.A_reader_parity_on_previous_pdfs = json(node([`${here}/reader-parity.mjs`]));
  results.A_sizes_and_times_of_previous_pdfs = json(node([`${here}/sizes.mjs`]));
  // B: the previous writers, still drawing in Helvetica through the old rule (which is kept as printableWinAnsi), with this branch's tests and modules.
  for (const file of otherCode) put(file, original[file]);
  for (const file of tests) put(file, original[file]);
  for (const file of writers) {
    const text = show(file).toString("utf8"), from = 'import { printable } from "./pdfText.ts";';
    if (text.split(from).length !== 2) throw new Error(`${file}: expected the printable import exactly once at ${base}`);
    put(file, Buffer.from(text.replace(from, () => 'import { printableWinAnsi as printable } from "./pdfText.ts";'), "utf8"));
  }
  results.B_previous_writers_this_branchs_tests = runTests();
} finally {
  for (const [file, bytes] of Object.entries(original)) put(file, bytes);
}
const diff = spawnSync("git", ["diff", "--stat", "--", "src"], { cwd: root, encoding: "utf8" }).stdout.trim();
const out = { previousCommit: base, ...results, srcDiffAfterRestoreIsEmpty: diff === "" };
// Plain ASCII: a character outside it (the tick in an error message) is written as its JSON escape.
const nonAscii = new RegExp("[" + String.fromCharCode(0x80) + "-" + String.fromCharCode(0xffff) + "]", "g");
const text = JSON.stringify(out, null, 2).replace(nonAscii, (c) => String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
console.log(text);
if (process.argv[3]) fs.writeFileSync(process.argv[3], text + "\n");
const parity = results.A_reader_parity_on_previous_pdfs;
const ok = results.A_previous_code_previous_tests.fail === 0 && results.B_previous_writers_this_branchs_tests.fail > 0 && Object.values(parity).every((entry) => entry.same === true);
if (!ok) process.exit(1);
