// The repo's own runner (scripts/run-src-tests.mjs) logic with the manifest plus this package's three new suites (not yet registered: the chief registers them).
// scripts/src-test-files.json is not edited. Run from the repository root: node proof/growth/2026-11-06-i13-i14/tests/run-src-tests-with-new.mjs
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
const files = JSON.parse(readFileSync("scripts/src-test-files.json", "utf8"));
const added = ["src/studio/persistence/projectArchivePhoto.test.ts", "src/studio/assistant/assistantImportCleanup.test.ts", "src/studio/architect/exchangeReports.test.ts"];
const all = [...files, ...added.filter((f) => !files.includes(f))];
console.log(`manifest ${files.length} files + ${all.length - files.length} new = ${all.length}`);
let failed = false, tests = 0, pass = 0, fail = 0, skipped = 0;
for (let offset = 0; offset < all.length; offset += 40) {
  const batch = all.slice(offset, offset + 40);
  console.log(`Source test batch ${Math.floor(offset / 40) + 1}: ${batch.length} files`);
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", ...batch], { encoding: "utf8", maxBuffer: 1 << 28 });
  const out = r.stdout + r.stderr, num = (name) => Number((out.match(new RegExp("^ℹ " + name + " ([0-9]+)", "m")) ?? [])[1] ?? 0);
  tests += num("tests"); pass += num("pass"); fail += num("fail"); skipped += num("skipped");
  if (r.status !== 0) { failed = true; console.log(out.split("\n").filter((l) => /^(✖|not ok)/.test(l)).slice(0, 20).join("\n")); }
}
console.log(`TOTAL tests ${tests}, pass ${pass}, fail ${fail}, skipped ${skipped}; ${failed ? "FAILED" : "all batches exit 0"}`);
process.exit(failed ? 1 : 0);
