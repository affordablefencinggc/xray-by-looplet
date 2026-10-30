import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const proofDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const root = resolve(proofDir, "..", "..", "..");
const sourceRel = "src/studio/industries/electrical/circuitBoardJoin.ts";
const source = join(root, sourceRel);
const testRel = "src/studio/industries/electrical/circuitBoardJoin.test.ts";
const harnessRel = "proof/growth/2026-10-30-electrical-n07-panel-schedule-reproof/h3/three-phase-wording.mjs";
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8117/";
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const phrase = 'return sentence + " For a 3-phase circuit, record three ways, one each for L1, L2 and L3, or identify the 3-pole device in the way equipment fields. The supplied records do not show which arrangement applies, so this tool cannot tell.";';
const replacement = "return sentence;";
const original = readFileSync(source);
const sourceText = original.toString("utf8");
assert.equal(execFileSync("git", ["diff", "--quiet", "--", sourceRel], { cwd: root }).length, 0, "source path must start clean");
assert.equal((sourceText.match(new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) ?? []).length, 1, "expected guidance sentence must occur once");
const redText = sourceText.replace(phrase, replacement);
const redBytes = Buffer.from(redText, "utf8");
const evidenceDir = dirname(fileURLToPath(import.meta.url));
let unit;
let browser;
let restoreSha;
try {
  writeFileSync(source, redBytes);
  unit = spawnSync(process.execPath, ["--experimental-strip-types", "--test", testRel], { cwd: root, encoding: "utf8", timeout: 120000 });
  writeFileSync(join(evidenceDir, "phase-guidance-red-unit.log"), (unit.stdout ?? "") + (unit.stderr ?? ""), "utf8");
  writeFileSync(join(evidenceDir, "phase-guidance-red-unit.exit.txt"), String(unit.status ?? 1) + "\n", "ascii");
  browser = spawnSync(process.execPath, [harnessRel, "--expect-red", baseUrl], { cwd: root, encoding: "utf8", timeout: 180000 });
  writeFileSync(join(evidenceDir, "phase-guidance-red-browser.stdout.log"), browser.stdout ?? "", "utf8");
  writeFileSync(join(evidenceDir, "phase-guidance-red-browser.stderr.log"), browser.stderr ?? "", "utf8");
  writeFileSync(join(evidenceDir, "phase-guidance-red-browser.exit.txt"), String(browser.status ?? 1) + "\n", "ascii");
} finally {
  writeFileSync(source, original);
  restoreSha = hash(readFileSync(source));
}
assert.notEqual(unit?.status, 0, "red-first unit test must fail after guidance is suppressed");
assert.equal(browser?.status, 0, "expected-red browser assertions must pass against the scoped mutation");
assert.equal(restoreSha, hash(original), "current integration source must be restored byte-for-byte");
const result = {
  schema: "xray.electrical.n07-wave28-guidance-red-first/v1",
  checkoutCommit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(),
  testedCodeCommit: "7ffa125d3ef542b6fa724e1fe6419f0ed91a7561",
  sourcePath: sourceRel,
  mutation: "replace only the 3-phase unknown-way guidance return with the preceding base sentence",
  originalSha256: hash(original),
  mutatedSha256: hash(redBytes),
  restoredSha256: restoreSha,
  unitCommand: "node --experimental-strip-types --test src/studio/industries/electrical/circuitBoardJoin.test.ts",
  unitExitCode: unit.status,
  unitFailureExpected: true,
  browserCommand: `node ${harnessRel} --expect-red ${baseUrl}`,
  browserExitCode: browser.status,
  browserExpectedRedAssertionsPassed: true,
  sourceRestored: true,
};
writeFileSync(join(evidenceDir, "red-first-results.json"), JSON.stringify(result, null, 2) + "\n", "ascii");
console.log(JSON.stringify(result, null, 2));