import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../");
const initialH0 = "41e8729ee15e9d2d146d0d154faad5e8cf25785f";
const h0 = "2b30fa6acd9508316274839f228ce84ea260fbbe";
const h1 = "ed2d22046cf841ddba53a3c9310b9fa608ae7c6b";
const baseline = "0d0c15afec66e5611d6c33658c6802325477475b";
const packagePath = "proof/growth/2026-10-27-electrical-containment";
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (args, binary = false) => execFileSync("git", args, { cwd: root, encoding: binary ? undefined : "utf8", maxBuffer: 32 * 1024 * 1024 }).toString().trim();
const blob = (commit, path) => execFileSync("git", ["show", commit + ":" + path], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const parent = (commit) => git(["show", "-s", "--format=%P", commit]);
const isAncestor = (older, newer) => {
  try {
    execFileSync("git", ["merge-base", "--is-ancestor", older, newer], { cwd: root, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

assert.equal(parent(h0), initialH0, "follow-up source correction must follow implementation H0");
assert.equal(parent(h1), h0, "H1 proof must be based on corrected H0");
assert.ok(isAncestor(h1, git(["rev-parse", "HEAD"])), "H1 must be an ancestor of the verification commit");

const readJson = (path) => JSON.parse(blob(h1, path).toString("utf8"));
const redPath = packagePath + "/h1/browser/N-08-red-r8.json";
const greenPath = packagePath + "/h1/browser/N-08-green-r8.json";
const red = readJson(redPath);
const green = readJson(greenPath);
assert.equal(red.mode, "expect-red");
assert.equal(red.source.sourceBlobCommit, baseline);
assert.match(red.result, /^EXPECTED RED:/);
assert.equal(green.mode, "green");
assert.equal(green.result, "PASS");
assert.equal(green.source.headCommit, h0);
assert.equal(green.source.sourceBlobCommit, h0);

for (const result of [red, green]) {
  assert.equal(result.source.sourceFilesMatchPinnedBlobs, true);
  for (const file of result.source.files) {
    assert.equal(hash(blob(result.source.sourceBlobCommit, file.path)), file.gitBlobSha256, file.path + " source hash");
  }
  assert.deepEqual(result.browserErrors, []);
  for (const run of result.runs) {
    assert.equal(run.runner.verdict, "PASS", run.name);
    assert.equal(run.runner.launcherVerdict, "PASS", run.name);
    assert.deepEqual(run.runner.browserErrors, [], run.name + " browser errors");
    assert.ok(run.runner.completedOperations > 0, run.name + " operation count");
  }
  for (const screenshot of result.screenshots) {
    const runRoot = result.mode === "expect-red" ? "runs-red-r8" : "runs-r8";
    const capture = packagePath + "/h1/" + runRoot + "/" + screenshot.run + "/" + screenshot.file;
    assert.equal(hash(blob(h1, capture)), screenshot.sha256, capture + " screenshot hash");
  }
}
assert.equal(red.screenshots.length, 4);
assert.equal(green.screenshots.length, 6);
assert.deepEqual(red.runs.map((run) => run.viewport), [{ width: 1280, height: 800 }, { width: 834, height: 1112 }]);
assert.deepEqual(green.runs.map((run) => run.viewport), [{ width: 1280, height: 800 }, { width: 834, height: 1112 }]);

const stepPath = packagePath + "/steps/N-08.md";
const step = blob(h1, stepPath).toString("utf8");
assert.ok(step.includes(h0));
assert.ok(step.includes(baseline));
assert.ok(step.includes("partial and unchecked"));
const checklist = blob(h1, "PROFESSIONAL-A-Z-CHECKLIST.md").toString("utf8");
const row = checklist.split(/\r?\n/).find((line) => line.startsWith("- [ ] **N-08 "));
assert.ok(row, "N-08 must remain unchecked");
assert.ok(row.includes("State: partial"), "N-08 must remain partial");
assert.ok(row.includes(stepPath), "register must link the new step proof");

const coverage = blob(h1, "public/industry-coverage/requirements.csv").toString("utf8");
assert.ok(coverage.includes("N-08"));
assert.ok(coverage.includes(stepPath));

const log = [
  "N-08 H2 proof verification: PASS",
  "H0 implementation: " + initialH0,
  "H0 UI text correction: " + h0,
  "H1 proof commit: " + h1,
  "Red baseline source: " + baseline,
  "Red runs: PASS on 1280x800 and 834x1112; 4 screenshots hash-verified; 0 browser errors.",
  "Green runs: PASS on 1280x800 and 834x1112; 6 screenshots hash-verified; 0 browser errors.",
  "N-08 register: unchecked; state partial; step link present.",
  "Coverage output: N-08 row and step link present.",
].join("\n");
console.log(log);
