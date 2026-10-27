import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../");
const pkg = resolve(root, "proof/growth/2026-10-27-electrical-controls-io");
const expectedH0 = "7e0ec8343dea366acd8e1dd2e065bbb317d40db2";
const expectedH1 = "1256ce92";
const h0 = execFileSync("git", ["rev-parse", expectedH0], { cwd: root, encoding: "utf8" }).trim();
const h1 = execFileSync("git", ["rev-parse", expectedH1], { cwd: root, encoding: "utf8" }).trim();
const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const subject = execFileSync("git", ["show", "-s", "--format=%s", h1], { cwd: root, encoding: "utf8" }).trim();
const parents = execFileSync("git", ["show", "-s", "--format=%P", h1], { cwd: root, encoding: "utf8" }).trim().split(/\s+/);
assert.equal(h0, expectedH0, "H0 commit changed");
assert.equal(subject, "proof(N-09): record controls I/O browser proof # checkpoint: N-09-h1");
assert.ok(parents.includes(h0), "H1 must descend directly from N-09 H0");
assert.equal(execFileSync("git", ["merge-base", "--is-ancestor", h1, head], { cwd: root, stdio: "ignore" })?.length ?? 0, 0);

const sourcePaths = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
];
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const expectedRed = JSON.parse(readFileSync(resolve(pkg, "h1/browser/N-09-red.json"), "utf8"));
const green = JSON.parse(readFileSync(resolve(pkg, "h1/browser/N-09-green.json"), "utf8"));
assert.equal(expectedRed.source.headCommit, h0);
assert.equal(expectedRed.source.sourceBlobCommit, execFileSync("git", ["rev-parse", `${h0}^`], { cwd: root, encoding: "utf8" }).trim());
assert.equal(expectedRed.mode, "expect-red");
assert.match(expectedRed.result, /^EXPECTED RED:/);
assert.equal(green.source.headCommit, h0);
assert.equal(green.source.sourceBlobCommit, h0);
assert.equal(green.mode, "green");
assert.equal(green.result, "PASS");

for (const path of sourcePaths) {
  const h0Blob = execFileSync("git", ["show", `${h0}:${path}`], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
  const working = readFileSync(resolve(root, path));
  assert.equal(digest(working), digest(h0Blob), `${path} no longer matches H0`);
}

const checks = [];
for (const result of [expectedRed, green]) {
  assert.equal(result.runs.length, 2);
  for (const run of result.runs) {
    assert.equal(run.runner.verdict, "PASS", `${result.mode} ${run.name}`);
    assert.equal(run.runner.sourceCommitSha, h0);
    assert.equal(run.runner.completedOperations, result.mode === "green" ? 59 : 17);
    assert.deepEqual(run.runner.browserErrors, []);
    assert.ok(run.screenshots.length >= (result.mode === "green" ? 3 : 1));
    checks.push(`${result.mode} ${run.name}: ${run.runner.completedOperations} operations, ${run.screenshots.length} captures, 0 browser errors`);
  }
}

for (const result of [expectedRed, green]) {
  for (const run of result.runs) {
    const runRoot = resolve(pkg, run.runDir);
    const browser = JSON.parse(readFileSync(resolve(runRoot, "browser-results.json"), "utf8"));
    const launcher = JSON.parse(readFileSync(resolve(runRoot, "launcher-results.json"), "utf8"));
    assert.equal(browser.verdict, "PASS");
    assert.equal(launcher.verdict, "PASS");
    assert.deepEqual(browser.browserErrors, []);
    assert.equal(browser.sourceCommitSha, h0);
    assert.equal(browser.completedOperations, browser.plannedOperations);
    assert.ok(browser.expectedCancellations.every(item => item.url === "http://127.0.0.1:8101/api/pricing-research" && item.maximum <= 2));
    for (const shot of run.screenshots) {
      const file = resolve(runRoot, shot.file);
      assert.ok(existsSync(file), `missing screenshot ${file}`);
      assert.equal(statSync(file).size, shot.bytes, `byte count mismatch ${file}`);
      assert.equal(digest(readFileSync(file)), shot.sha256, `SHA-256 mismatch ${file}`);
    }
  }
}

for (const path of sourcePaths) {
  for (const result of [expectedRed, green]) {
    const file = result.source.files.find(entry => entry.path === path);
    assert.ok(file, `missing source digest ${path}`);
    const blob = execFileSync("git", ["show", `${file.blobCommit}:${path}`], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
    assert.equal(digest(blob), file.gitBlobSha256, `source blob digest mismatch ${path} (${result.mode})`);
  }
}

const step = readFileSync(resolve(pkg, "h1/steps/N-09.md"), "utf8");
assert.match(step, /7e0ec8343dea366acd8e1dd2e065bbb317d40db2/);
assert.match(step, /Remaining limits/);
const row = readFileSync(resolve(root, "PROFESSIONAL-A-Z-CHECKLIST.md"), "utf8").split(/\r?\n/).find(line => line.includes("**N-09 Controls, PLC and I/O schedules**"));
assert.ok(row?.startsWith("- [ ] "), "N-09 must remain unchecked");
assert.match(row, /State: partial/);
assert.match(row, /Jev review pending/);

console.log("PASS N-09 H2 commit-pinned verification");
console.log(`H0 ${h0}`);
console.log(`H1 ${h1}`);
console.log(`HEAD ${head} (contains H1)`);
for (const line of checks) console.log(line);
console.log("All screenshot byte counts and SHA-256 digests match the captured browser results.");
console.log("Source files match H0, expected-red is pinned to its parent, and the N-09 row is partial and unchecked.");
