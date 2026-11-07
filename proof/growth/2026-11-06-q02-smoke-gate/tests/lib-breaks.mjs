// Q-02: break each helper of scripts/smoke-screens-lib.mjs on purpose, one line at a time, and watch its unit tests go red. The work is done on a COPY of the lib and its
// test in a temporary folder, so the real files are never touched (their blob hashes are printed before and after to show it).
//   node lib-breaks.mjs   (from the repository root or anywhere)
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" }).trim();
const libPath = join(root, "scripts/smoke-screens-lib.mjs"), testPath = join(root, "scripts/smoke-screens-lib.test.mjs");
const before = { lib: git("hash-object", libPath), test: git("hash-object", testPath) };
const BREAKS = [
  ["isSafeToOpen forgets delete", "(delete|remove|", "(remove|", /the crawler opens screens/],
  ["isBenignConsole treats every line as harmless", "/\\[vite\\]/i,", "/./i,", /only known harmless console lines/],
  ["screenProblem no longer flags a blank screen", "minimumText = 120", "minimumText = 0", /blank screen and an error screen/],
  ["screenProblem no longer recognises the error boundary text", "something went wrong|", "", /blank screen and an error screen/],
  ["newGroups returns the groups that were already known", "!known.has(group.key)", "known.has(group.key)", /groups that appeared after a click/],
  ["summarise passes a run with no screens", " && screens.length > 0", "", /no screens, or any problem/],
  ["slug stops lower-casing", "parts.join(\" > \").toLowerCase()", "parts.join(\" > \")", /stable file names/],
  ["parseStates accepts an unknown state", "if (!STATE_NAMES.includes(name)) throw", "if (false) throw", /states are named, validated/],
  ["DIALOG_OPENERS forgets Diagnostics", ', "Live assistant", "Diagnostics"]', ', "Live assistant"]', /every dialog the crawler opens/],
  ["setupFailure changes its sentence", "could not be set up:", "failed:", /state that cannot be set up/],
  ["summariseByState stops counting problems", "out[key].problems += screen.problems.length", "out[key].problems += 0", /summary counts screens and problems/],
  ["looseText requires a space where the DOM has none", '.join("\\\\s*")', '.join("\\\\s+")', /count badge/],
  ["gateArgs drops --dialogs", 'if (dialogs) args.push("--dialogs");', "", /pipeline wrapper runs the gate/],
  ["WRAPPER_STATES forgets the traced state", "export const WRAPPER_STATES = [...STATE_NAMES];", 'export const WRAPPER_STATES = STATE_NAMES.filter((s) => s !== "traced");', /pipeline wrapper runs the gate/],
];
const runTests = (dir) => { const r = spawnSync(process.execPath, ["--test", join(dir, "smoke-screens-lib.test.mjs")], { encoding: "utf8" }); const out = r.stdout + r.stderr; return { exit: r.status, failed: [...out.matchAll(/^✖ (.+?) \(/gm)].map((m) => m[1]).filter((v, i, a) => a.indexOf(v) === i), passed: +(/ℹ pass (\d+)/.exec(out)?.[1] ?? -1), fail: +(/ℹ fail (\d+)/.exec(out)?.[1] ?? -1) }; };
const original = readFileSync(libPath, "utf8");
const dir = mkdtempSync(join(tmpdir(), "xray-q02-libbreak-"));
copyFileSync(testPath, join(dir, "smoke-screens-lib.test.mjs"));
writeFileSync(join(dir, "smoke-screens-lib.mjs"), original);
const green = runTests(dir);
console.log(`unbroken copy: exit ${green.exit}, ${green.passed} passed, ${green.fail} failed`);
let allRed = green.exit === 0, surprises = 0;
for (const [name, from, to, expected] of BREAKS) {
  if (!original.includes(from)) { console.log(`NOT APPLIED  ${name}: the line to break was not found`); allRed = false; continue; }
  writeFileSync(join(dir, "smoke-screens-lib.mjs"), original.replace(from, to));
  const r = runTests(dir), hit = r.failed.some((t) => expected.test(t)), exact = r.failed.length === 1 && hit;
  if (!r.fail || !hit) allRed = false;
  if (!exact) surprises++;
  console.log(`${r.fail ? "RED " : "GREEN"} ${hit ? "as predicted" : "NOT as predicted"}  ${name}  -> failing: ${r.failed.join(" | ") || "none"}`);
}
const after = { lib: git("hash-object", libPath), test: git("hash-object", testPath) };
console.log(`real files untouched: ${before.lib === after.lib && before.test === after.test ? "yes" : "NO"} (lib ${after.lib.slice(0, 12)}, test ${after.test.slice(0, 12)})`);
console.log(allRed ? "every break turned its predicted test red" : "SOME BREAK WAS NOT CAUGHT");
console.log(`breaks that failed more or fewer tests than the one predicted: ${surprises}`);
process.exit(allRed ? 0 : 1);
