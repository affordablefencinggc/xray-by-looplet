import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = import.meta.dirname;
const readJson = (path) => JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
const expectedCommit = "4ae45f141fe62a44af6b1dcc5eb92d3cb4603b4d";
const runs = [
  {
    name: "desktop-1280x800",
    runId: "c03probe9",
    viewport: [1280, 800],
    scenarioSha256: "55be95070c203a9a75a31df8114ad817fd56f1e60e1480a45bd119756375f7a1",
  },
  {
    name: "tablet-834x1112",
    runId: "c03tablet2",
    viewport: [834, 1112],
    scenarioSha256: "63c35fb8361b69b1010302b672da8925afa74f2fe873296464a45273e88c94bd",
  },
];
const expectedLines = [
  { a: [0, 0], b: [0, 1500] },
  { a: [1000, 1000], b: [1500, 0] },
  { a: [-3000, 0], b: [-3000, 1500] },
  { a: [2500, 1000], b: [2500, 0] },
];
const near = (actual, expected, tolerance = 0.01, label = "") =>
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}: expected ${expected}, observed ${actual}`,
  );
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const summary = [];

for (const run of runs) {
  const dir = resolve(root, "runs", run.name);
  const results = readJson(resolve(dir, "browser-results.json"));
  const binding = readJson(resolve(dir, "run-binding.json"));
  const launcher = readJson(resolve(dir, "launcher-results.json"));
  const scenario = readJson(resolve(dir, "scenario.json"));
  const manifest = readJson(resolve(dir, "sha256-manifest.json"));

  assert.equal(results.verdict, "PASS", `${run.name}: browser verdict`);
  assert.equal(results.error, null, `${run.name}: browser error`);
  assert.equal(results.completedOperations, 53, `${run.name}: completed op count`);
  assert.equal(results.plannedOperations, 53, `${run.name}: planned op count`);
  assert.deepEqual(results.browserErrors, [], `${run.name}: browser errors`);
  assert.equal(results.sourceCommitSha, expectedCommit, `${run.name}: source commit`);
  assert.equal(results.origin, "http://127.0.0.1:8093", `${run.name}: origin`);

  assert.equal(binding.runId, run.runId, `${run.name}: run id`);
  assert.equal(binding.origin, "http://127.0.0.1:8093", `${run.name}: binding origin`);
  assert.equal(binding.sourceCommitSha, expectedCommit, `${run.name}: binding commit`);
  assert.equal(binding.scenarioSha256, run.scenarioSha256, `${run.name}: source scenario hash`);
  assert.match(binding.browserVersion.product, /^Chrome\/155\./, `${run.name}: browser build`);

  assert.equal(launcher.verdict, "PASS", `${run.name}: launcher verdict`);
  assert.equal(launcher.nodeExitCode, 0, `${run.name}: launcher node exit`);
  assert.equal(launcher.preview.mode, "dev", `${run.name}: preview mode`);
  assert.equal(launcher.preview.uri, "http://127.0.0.1:8093/", `${run.name}: preview uri`);

  const viewport = scenario.operations.find((operation) => operation[0] === "viewport");
  assert.deepEqual(viewport?.slice(2), run.viewport, `${run.name}: viewport op`);
  const seed = scenario.operations.find(
    (operation) => operation[0] === "eval" && String(operation[2]).includes("c03-line-h"),
  );
  assert.ok(seed, `${run.name}: synthetic seed operation present`);
  for (const fragment of [
    "c03-line-h",
    "c03-line-v",
    "C-03 synthetic object-snap fixture",
    "Synthetic QA fixture for C-03",
  ]) {
    assert.ok(String(seed[2]).includes(fragment), `${run.name}: seed fragment ${fragment}`);
  }

  const finalEval = results.receipts
    .filter((receipt) => receipt.opcode === "eval" && Array.isArray(receipt.value?.lines))
    .at(-1);
  assert.ok(finalEval, `${run.name}: final eval receipt`);
  assert.equal(finalEval.value.revision, 5, `${run.name}: project revision`);
  assert.equal(finalEval.value.lineCount, 6, `${run.name}: project line count`);
  assert.equal(finalEval.value.lines.length, 4, `${run.name}: authored line count`);
  assert.ok(finalEval.value.status.includes("perpendicular"), `${run.name}: final snap kind`);
  assert.ok(finalEval.value.status.includes("X 2500.0"), `${run.name}: final X`);
  assert.ok(finalEval.value.status.includes("Y 0.0"), `${run.name}: final Y`);

  const [l1, l2, l3, l4] = finalEval.value.lines;
  for (const [index, line] of finalEval.value.lines.entries()) {
    for (const endpoint of ["a", "b"]) {
      near(line[endpoint][0], expectedLines[index][endpoint][0], 0.01, `${run.name} line ${index + 1}.${endpoint}.x`);
      near(line[endpoint][1], expectedLines[index][endpoint][1], 0.01, `${run.name} line ${index + 1}.${endpoint}.y`);
    }
  }
  assert.equal(l4.a[0], l4.b[0], `${run.name}: perpendicular is exactly vertical`);
  assert.equal(l4.b[1], 0, `${run.name}: perpendicular foot lies on the seed line`);
  assert.ok(l1.a[0] === 0 && l1.a[1] === 0, `${run.name}: midpoint pick exact`);
  assert.ok(l2.b[0] === 1500 && l2.b[1] === 0, `${run.name}: intersection pick exact`);
  assert.ok(l3.a[0] === -3000 && l3.a[1] === 0, `${run.name}: endpoint pick exact`);

  const errorsReceipt = results.receipts.at(-1);
  assert.equal(errorsReceipt.opcode, "errors", `${run.name}: final opcode`);
  assert.equal(errorsReceipt.value.count, 0, `${run.name}: final error count`);

  assert.equal(results.screenshots.length, 5, `${run.name}: screenshot count`);
  assert.deepEqual(
    results.screenshots.map((shot) => shot.file),
    ["01-midpoint.png", "02-intersection.png", "03-endpoint.png", "04-perpendicular.png", "05-saved.png"],
    `${run.name}: screenshot names`,
  );
  for (const shot of results.screenshots) {
    const bytes = readFileSync(resolve(dir, shot.file));
    assert.equal(bytes.length, shot.bytes, `${run.name}: ${shot.file} bytes`);
    assert.equal(sha256(bytes), shot.sha256, `${run.name}: ${shot.file} sha256`);
  }

  for (const entry of manifest.entries) {
    const file = resolve(dir, entry.path);
    assert.ok(existsSync(file), `${run.name}: manifest file ${entry.path}`);
    const bytes = readFileSync(file);
    assert.equal(bytes.length, entry.bytes, `${run.name}: manifest bytes ${entry.path}`);
    assert.equal(sha256(bytes), entry.sha256, `${run.name}: manifest sha256 ${entry.path}`);
  }

  summary.push(
    `${run.name}: PASS 53/53 ops, 0 browser errors, 5 screenshots, 6 lines ` +
      `(midpoint 0,0; intersection 1500,0; endpoint -3000,0; perpendicular 2500,0)`,
  );
}

console.log("C-03 live object snaps: PASS");
for (const line of summary) console.log(`- ${line}`);
console.log(`- source commit: ${expectedCommit}`);
console.log("- verifier: Node crypto sha256, browser-results + sha256-manifest + committed-line eval");
