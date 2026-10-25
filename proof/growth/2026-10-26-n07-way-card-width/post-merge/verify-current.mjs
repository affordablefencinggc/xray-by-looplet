import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const browserDir = import.meta.dirname;
const packageRoot = resolve(browserDir, "..");
const repoRoot = resolve(packageRoot, "../../..");
const evidencePath = resolve(browserDir, "N-07-width-green.json");
const evidence = JSON.parse(readFileSync(evidencePath, "utf8"));
let passed = 0;
function check(label, action) {
  action();
  passed += 1;
  process.stdout.write("PASS " + label + "\n");
}

check("captured source is the merged code tip", () => {
  assert.equal(evidence.source.checkoutCommit, "cd3179e0972cfdd7328b9fcf57a94112fb4ba672");
});
check("proof mode is green and reports no browser errors", () => {
  assert.equal(evidence.mode, "green");
  assert.equal(evidence.result, "PASS");
  assert.deepEqual(evidence.browserErrors, []);
});
check("desktop and tablet runs contain three passing assertions each", () => {
  assert.deepEqual(evidence.runs.map((run) => run.viewport.name), ["desktop-1280x800", "tablet-834x1112"]);
  for (const run of evidence.runs) {
    assert.equal(run.checks.length, 3);
    assert.ok(run.checks.every((item) => item.pass));
    assert.equal(run.layout.documentWidth, run.viewport.width);
    assert.equal(run.layout.wrapperRole, "region");
    assert.equal(run.layout.wrapperTabIndex, "0");
  }
});
check("desktop scroller preserves five 128px columns in the narrow panel", () => {
  const run = evidence.runs[0];
  assert.equal(run.layout.tableWidth, 640);
  assert.equal(run.layout.wrapperClientWidth, 496);
  assert.equal(run.layout.wrapperScrollWidth, 640);
  assert.deepEqual(run.layout.columns.map((item) => item.width), [128, 128, 128, 128, 128]);
});
check("tablet table fits five 145px columns without page overflow", () => {
  const run = evidence.runs[1];
  assert.equal(run.layout.tableWidth, 726);
  assert.equal(run.layout.wrapperClientWidth, 726);
  assert.equal(run.layout.wrapperScrollWidth, 726);
  assert.deepEqual(run.layout.columns.map((item) => item.width), [145, 145, 145, 145, 145]);
});
check("runtime file hashes match the merged-tip browser result", () => {
  for (const [relative, expected] of Object.entries(evidence.source.runtimeFileSha256)) {
    const actual = createHash("sha256").update(readFileSync(resolve(repoRoot, relative))).digest("hex");
    assert.equal(actual, expected, relative);
  }
});
check("all five current-tip captures match recorded PNG hashes and dimensions", () => {
  assert.equal(evidence.captures.length, 5);
  for (const capture of evidence.captures) {
    const bytes = readFileSync(resolve(packageRoot, capture.file));
    assert.equal(createHash("sha256").update(bytes).digest("hex"), capture.sha256, capture.file);
    assert.equal(bytes.toString("ascii", 1, 4), "PNG");
    assert.equal(bytes.readUInt32BE(16), capture.width, capture.file + " width");
    assert.equal(bytes.readUInt32BE(20), capture.height, capture.file + " height");
  }
});
check("merged register keeps N-07 unchecked and partial", () => {
  const register = readFileSync(resolve(repoRoot, "PROFESSIONAL-A-Z-CHECKLIST.md"), "utf8");
  const row = register.split(/\r?\n/).find((line) => line.startsWith("- [ ] **N-07 "));
  assert.ok(row);
  assert.match(row, /State: partial/);
});
process.stdout.write("PASS " + passed + "/8 checks, 0 failures\n");
