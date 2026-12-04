import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const directory = "./proof/growth/2026-12-04-p04-accepted-match-pricing";
const domain = "src/studio/procurement/acceptedMatchPricing.test.ts";
const contract = directory + "/worksheet-contract.test.mjs";
const existing = ["procurement", "priceBooks", "priceBookApply", "projectDuplicatePriceBooks"].map(name => "src/studio/pricing/" + name + ".test.ts");
const proposed = ["--import", directory + "/register-worksheet.mjs"];
const breakSource = ["--import", directory + "/register-break.mjs"];
const tap = ["--test", "--test-reporter=tap"];

function check(label, args, passing, failing, mutation) {
  const result = spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", ...args], {
    cwd: root, encoding: "utf8", env: { ...process.env, ...(mutation ? { P04_BREAK: mutation } : {}) },
  });
  const count = name => Number(result.stdout.match(new RegExp("^# " + name + " (\\d+)$", "m"))?.[1]);
  const counts = { tests: count("tests"), pass: count("pass"), fail: count("fail"), skipped: count("skipped") };
  const expected = { tests: passing + failing, pass: passing, fail: failing, skipped: 0 };
  assert.deepEqual(counts, expected, label + "\n" + result.stdout + result.stderr);
  assert.equal(result.status, failing ? 1 : 0);
  return { label, args, ...(mutation ? { mutation } : {}), exit: result.status, ...counts,
    failedChecks: [...result.stdout.matchAll(/^not ok \d+ - (.+)$/gm)].map(match => match[1].trim()),
    tapSha256: createHash("sha256").update(result.stdout).digest("hex") };
}
const checks = [
  check("Host on disk and adjacent suites", [...tap, ...existing, domain], 71, 0),
  check("Host on disk and desired storage behaviour", [...tap, contract], 1, 6),
  check("Proposed host and ordinary storage contracts plus adjacent suites", [...proposed, ...tap, ...existing, domain, contract], 78, 0),
];
for (const [name, failures] of [["first-match", 7], ["omit-identity", 5], ["skip-relation", 3], ["allow-reassignment", 1], ["reprice-match", 1]]) {
  checks.push(check("Deliberate break", [...proposed, ...breakSource, ...tap, domain, contract], 13 - failures, failures, name));
}
const productCommit = spawnSync("git", ["log", "-1", "--format=%H", "--", "src/studio/procurement/acceptedMatchPriceLink.ts", "src/studio/procurement/acceptedMatchPricing.ts"],
  { cwd: root, encoding: "utf8" }).stdout.trim();
console.log(JSON.stringify({ node: process.version, productCommit, checks }, null, 2));
