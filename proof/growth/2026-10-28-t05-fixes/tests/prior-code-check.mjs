// T-05 review fixes: what the code before this branch did, measured.
//   A  the previous takeoffItems.ts and takeoffItems.test.ts                         -> green (the suite did not see the two problems)
//   B  the previous code with the short "not established" wording removed (finding 41) + the previous tests -> green: nothing noticed that a room could be exported as a roof
//   C  the previous takeoffItems.ts + this branch's tests                           -> the two new tests are red (finding 40: no basis on a sample drawing)
// Usage: node proof/growth/2026-10-28-t05-fixes/tests/prior-code-check.mjs <previous-commit> [out.json]
// The two files are put back from their own bytes afterwards; `git status --short -- src` must be empty.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const base = process.argv[2];
if (!base || !/^[0-9a-f]{7,40}$/.test(base)) throw new Error("give the previous commit (the integration tip this branch started from)");
const items = "src/studio/takeoffItems.ts", tests = "src/studio/takeoffItems.test.ts";
const SHORT_LABEL = 'return areaBasis.projectedAreaM2 === null ? "not established" : "roof surface not established (the plan area is not the quantity)";';
const LONG_ONLY = 'return "roof surface not established (the plan area is not the quantity)";';

const show = (file) => spawnSync("git", ["show", `${base}:${file}`], { cwd: root, encoding: "buffer", maxBuffer: 64 * 1024 * 1024 }).stdout;
const original = { [items]: fs.readFileSync(path.join(root, items)), [tests]: fs.readFileSync(path.join(root, tests)) };
const put = (file, bytes) => fs.writeFileSync(path.join(root, file), bytes);

function run() {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", tests], { cwd: root, encoding: "utf8" });
  const out = `${r.stdout}\n${r.stderr}`;
  const failed = [...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]).filter((name) => /^T-05:/.test(name));
  return { tests: Number((out.match(/^# tests (\d+)/m) ?? [])[1]), pass: Number((out.match(/^# pass (\d+)/m) ?? [])[1]), fail: Number((out.match(/^# fail (\d+)/m) ?? [])[1]), failedT05: [...new Set(failed)] };
}

const results = {};
try {
  const baseItems = show(items), baseTests = show(tests);
  put(items, baseItems);
  put(tests, baseTests);
  results.A_previous_code_previous_tests = run();

  const text = baseItems.toString("utf8");
  if (text.split(SHORT_LABEL).length !== 2) throw new Error("the short label line was not found exactly once in the previous takeoffItems.ts");
  put(items, text.replace(SHORT_LABEL, () => LONG_ONLY));
  results.B_previous_code_short_label_removed_previous_tests = run();

  put(items, baseItems);
  put(tests, original[tests]);
  results.C_previous_code_this_branchs_tests = run();
} finally {
  put(items, original[items]);
  put(tests, original[tests]);
}
const clean = spawnSync("git", ["status", "--short", "--", "src"], { cwd: root, encoding: "utf8" }).stdout.trim();
const out = { previousCommit: base, ...results, srcStatusAfter: clean === "" ? "clean" : clean };
console.log(JSON.stringify(out, null, 2));
if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(out, null, 2) + "\n");
const ok = results.A_previous_code_previous_tests.fail === 0 && results.B_previous_code_short_label_removed_previous_tests.fail === 0
  && results.C_previous_code_this_branchs_tests.failedT05.length === 2 && clean === "";
if (!ok) process.exit(1);
