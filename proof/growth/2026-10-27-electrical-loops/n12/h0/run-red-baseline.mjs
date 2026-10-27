import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../../../../");
const baseline = "6ae725d7";
const outputDir = resolve(import.meta.dirname);
const sourcePaths = [
  "src/studio/industries/electrical/energySystemCheck.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
];
const testPaths = [
  "src/studio/industries/electrical/energySystemCheck.test.ts",
  "src/studio/industries/electrical/electricalIssueText.test.ts",
];
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (args) => execFileSync("git", args, { cwd: root, maxBuffer: 32 * 1024 * 1024 });
assert.equal(git(["rev-parse", "HEAD"]).toString("utf8").trim(), git(["rev-parse", `${baseline}^{commit}`]).toString("utf8").trim(), "red run must start at the N-12 review baseline");

const original = new Map(sourcePaths.map((path) => [path, readFileSync(resolve(root, path))]));
const before = sourcePaths.map((path) => ({ path, workingSha256: sha256(original.get(path)) }));
let result;
let transcript;
try {
  for (const path of sourcePaths) writeFileSync(resolve(root, path), git(["show", `${baseline}:${path}`]));
  result = spawnSync(process.execPath, ["--experimental-strip-types", "--test", ...testPaths], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
    shell: false,
  });
  transcript = [
    `Command: node --experimental-strip-types --test ${testPaths.join(" ")}`,
    `Temporary source baseline: ${baseline}`,
    "",
    result.stdout ?? "",
    result.stderr ?? "",
    `EXIT ${result.status}`,
  ].join("\n");
} finally {
  for (const [path, bytes] of original) writeFileSync(resolve(root, path), bytes);
}

const after = sourcePaths.map((path) => ({ path, workingSha256: sha256(readFileSync(resolve(root, path))) }));
assert.deepEqual(after, before, "temporary baseline source files were not restored byte-for-byte");
assert.equal(result.error, undefined, result.error?.message);
assert.notEqual(result.status, 0, "new N-12 tests unexpectedly passed against the pre-fix implementation");
mkdirSync(outputDir, { recursive: true });
writeFileSync(resolve(outputDir, "red-baseline.log"), transcript, "utf8");
writeFileSync(resolve(outputDir, "red-baseline.json"), JSON.stringify({
  schema: "xray.n12-red-baseline/v1",
  reviewBaseline: git(["rev-parse", `${baseline}^{commit}`]).toString("utf8").trim(),
  sourcePaths,
  testPaths,
  exitCode: result.status,
  expectedRed: result.status !== 0,
  sourceFilesRestored: true,
  before,
  after,
  log: "proof/growth/2026-10-27-electrical-loops/n12/h0/red-baseline.log",
}, null, 2) + "\n", "utf8");
console.log(`EXPECTED RED - N-12 regressions fail on ${baseline}; source files restored byte-for-byte.`);
