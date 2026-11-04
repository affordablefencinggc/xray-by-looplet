import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const proof = resolve(root, "proof/growth/2026-10-30-electrical-n05-lighting/h0");
const base = "9253473d2b570ab3967c586dda5c71c037280211";
const paths = [
  "src/studio/industries/electrical/lightingCheck.ts",
  "src/studio/industries/electrical/electricalForm.ts",
];
const importPath = resolve(root, "src/studio/industries/electrical/lightingFixtureImport.ts");
const hiddenImport = importPath + ".expected-red-hidden";
assert.equal(existsSync(hiddenImport), false);
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const saved = new Map(paths.map(path => [path, readFileSync(resolve(root, path))]));
const baseline = new Map(paths.map(path => [path, execFileSync("git", ["show", base + ":" + path], { cwd: root, maxBuffer: 16 * 1024 * 1024 })]));
const runs = [
  {
    name: "lighting-import-and-reference",
    args: ["--experimental-strip-types", "--test", "--test-name-pattern", "sourced measured-average|zero tolerance matches", "src/studio/industries/electrical/lightingCheck.test.ts"],
  },
  {
    name: "electrical-form-reference",
    args: ["--experimental-strip-types", "--test", "--test-name-pattern", "lighting form carries a sourced measured|lighting form accepts a sourced zero tolerance", "src/studio/industries/electrical/electricalForm.test.ts"],
  },
];
mkdirSync(proof, { recursive: true });
const results = [];
try {
  for (const [path, bytes] of baseline) writeFileSync(resolve(root, path), bytes);
  renameSync(importPath, hiddenImport);
  for (const run of runs) {
    const proc = spawnSync(process.execPath, run.args, { cwd: root, encoding: "utf8", timeout: 120_000, maxBuffer: 8 * 1024 * 1024, windowsHide: true });
    const output = (proc.stdout || "") + (proc.stderr || "");
    writeFileSync(resolve(proof, run.name + "-red.log"), output, "utf8");
    writeFileSync(resolve(proof, run.name + "-red.exit"), String(proc.status ?? 1) + "\n", "utf8");
    assert.notEqual(proc.status, 0, run.name + " unexpectedly passed on the feature baseline");
    results.push({ name: run.name, exitCode: proc.status, signal: proc.signal, error: proc.error?.message ?? null, log: run.name + "-red.log" });
  }
} finally {
  if (existsSync(hiddenImport)) renameSync(hiddenImport, importPath);
  for (const [path, bytes] of saved) writeFileSync(resolve(root, path), bytes);
}
for (const [path, bytes] of saved) assert.equal(sha(readFileSync(resolve(root, path))), sha(bytes), "Source was not restored byte-for-byte: " + path);
assert.equal(existsSync(hiddenImport), false);
writeFileSync(resolve(proof, "source-restore.json"), JSON.stringify({
  schema: "xray.electrical.n05-red-first-source-restore/v1",
  baselineCommit: base,
  currentBranch: execFileSync("git", ["branch", "--show-current"], { cwd: root, encoding: "utf8" }).trim(),
  temporaryBaselineFiles: paths,
  hiddenFeatureModule: "src/studio/industries/electrical/lightingFixtureImport.ts",
  restoredByteForByte: true,
  results,
}, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ baseline: base, results, restoredByteForByte: true }, null, 2));
