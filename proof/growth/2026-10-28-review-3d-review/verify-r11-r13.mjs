import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";

const h0 = "840ed3d8953ad65bf61999178f1e60449f6df74f";
const h1 = "0141060fb689c60bd5d458091e68be43e6fab3aa";
const root = process.cwd();
const proofDir = path.join(root, "proof/growth/2026-10-28-review-3d-review");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();

assert.equal(git("show", "-s", "--format=%H", h0), h0, "H0 commit exists");
assert.equal(git("show", "-s", "--format=%H", h1), h1, "H1 commit exists");
assert.equal(git("merge-base", "--is-ancestor", h0, h1) === "", true, "H0 is an ancestor of H1");
assert.equal(git("merge-base", "--is-ancestor", h1, "HEAD") === "", true, "H1 is on the delivered branch");
assert.match(git("show", "-s", "--format=%s", h0), /# checkpoint: R-11-R-13-h0$/);
assert.match(git("show", "-s", "--format=%s", h1), /# checkpoint: R-11-R-13-h1$/);

const evidencePath = path.join(proofDir, "browser/r11-r13-review-proof.json");
const evidence = JSON.parse(readFileSync(evidencePath, "utf8"));
assert.equal(evidence.mode, "green-and-expected-red");
assert.equal(evidence.result, "PASS");
assert.equal(evidence.source.commit, h0);
assert.equal(evidence.source.changes, "");
assert.equal(evidence.browserErrors.length, 0);
assert.equal(evidence.screenshots.length, 14);
assert.deepEqual(evidence.checks[0].viewports.map(({ width, height }) => `${width}x${height}`).sort(), ["1280x800", "834x1112"]);

const perViewport = new Map();
for (const capture of evidence.screenshots) {
  const viewport = `${capture.viewport.width}x${capture.viewport.height}`;
  perViewport.set(viewport, (perViewport.get(viewport) ?? 0) + 1);
  const file = path.join(proofDir, "browser", capture.file);
  assert.ok(existsSync(file), `capture exists: ${capture.file}`);
  const bytes = readFileSync(file);
  assert.equal(bytes.length, capture.bytes, `capture size matches: ${capture.file}`);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), capture.sha256, `capture hash matches: ${capture.file}`);
}
assert.deepEqual([...perViewport.entries()].sort(), [["1280x800", 7], ["834x1112", 7]]);

for (const row of ["R-11", "R-12", "R-13"]) {
  assert.ok(existsSync(path.join(proofDir, `steps/${row}.md`)), `${row} step note exists`);
}

console.log(`PASS R-11/R-12/R-13 H2 pinned verification`);
console.log(`H0 ${h0}`);
console.log(`H1 ${git("show", "-s", "--format=%H", h1)}`);
console.log(`Browser evidence: ${evidence.result}; 2 viewports; ${evidence.screenshots.length} captures; 0 browser errors`);
