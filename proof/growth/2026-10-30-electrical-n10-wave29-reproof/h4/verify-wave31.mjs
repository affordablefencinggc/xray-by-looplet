import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, relative, sep, isAbsolute } from "node:path";

const root = process.cwd();
const pkg = resolve(root, "proof/growth/2026-10-30-electrical-n10-wave29-reproof");
const h4 = resolve(pkg, "h4");
const integrationPin = "2afdefae51ec4ae9968b7d6c44fdd903b9d08480";
const checkoutPin = "a7722dd61b3199ebc79610fbb1ef9ce44af9d699";
const branch = "feature/electrical-n10-wave29-reproof";
const git = args => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const toPosix = value => value.split(sep).join("/");
const head = git(["rev-parse", "HEAD"]);
execFileSync("git", ["merge-base", "--is-ancestor", checkoutPin, "HEAD"], { cwd: root, stdio: "ignore" });
assert.equal(git(["branch", "--show-current"]), branch);
for (const pin of ["7683fbe5", integrationPin]) {
  execFileSync("git", ["merge-base", "--is-ancestor", pin, "HEAD"], { cwd: root, stdio: "ignore" });
}
execFileSync("git", ["diff", "--quiet", integrationPin, "HEAD", "--",
  "src/studio/industries/electrical", "src/studio/industries/industryDrafts.css"], { cwd: root, stdio: "ignore" });

const expectedRuns = {
  red: { file: "n10-red-wave31-r2.json", result: "EXPECTED RED", desktop: 17, tablet: 17, desktopShots: 1, tabletShots: 1 },
  green: { file: "n10-green-wave31-r1.json", result: "PASS", desktop: 97, tablet: 88, desktopShots: 7, tabletShots: 5 },
};
const captures = [];
const reports = {};
for (const [mode, expected] of Object.entries(expectedRuns)) {
  const reportPath = resolve(h4, "browser", expected.file);
  const report = JSON.parse(readFileSync(reportPath, "utf8"));
  assert.equal(report.mode, mode);
  assert.ok(report.result.startsWith(expected.result));
  assert.equal(report.source.testedIntegrationPin, integrationPin);
  assert.equal(report.source.testedCheckoutCommit, checkoutPin);
  assert.equal(report.source.sourceFilesMatchPinnedBlobs, true);
  assert.equal(report.runs.length, 2);
  assert.deepEqual(report.browserErrors, []);
  for (const run of report.runs) {
    const isDesktop = run.name === "desktop-1280x800";
    assert.ok(isDesktop || run.name === "tablet-834x1112");
    const operations = isDesktop ? expected.desktop : expected.tablet;
    const shotCount = isDesktop ? expected.desktopShots : expected.tabletShots;
    assert.equal(run.runner.verdict, "PASS");
    assert.equal(run.runner.launcherVerdict, "PASS");
    assert.equal(run.runner.sourceCommitSha, checkoutPin);
    assert.equal(run.runner.completedOperations, operations);
    assert.equal(run.runner.plannedOperations, operations);
    assert.deepEqual(run.runner.browserErrors, []);
    assert.equal(run.screenshots.length, shotCount);
    const runRoot = resolve(root, run.runDir);
    for (const shot of run.screenshots) {
      const path = resolve(runRoot, shot.file);
      const fromRoot = relative(root, path);
      assert.ok(fromRoot && !isAbsolute(fromRoot) && !fromRoot.startsWith(".."), "Capture escaped clone root.");
      const bytes = readFileSync(path);
      const sha256 = createHash("sha256").update(bytes).digest("hex");
      assert.equal(bytes.length, shot.bytes, shot.file + " byte count");
      assert.equal(sha256, shot.sha256, shot.file + " SHA-256");
      assert.deepEqual([...bytes.subarray(0, 8)], [137,80,78,71,13,10,26,10], shot.file + " PNG signature");
      const width = bytes.readUInt32BE(16);
      const height = bytes.readUInt32BE(20);
      assert.equal(width, run.viewport.width, shot.file + " width");
      assert.equal(height, run.viewport.height, shot.file + " height");
      captures.push({
        mode,
        viewport: run.name,
        localPath: toPosix(fromRoot),
        bytes: bytes.length,
        sha256,
        dimensions: width + "x" + height,
      });
    }
  }
  reports[mode] = {
    file: toPosix(relative(root, reportPath)),
    result: report.result,
    operations: report.runs.map(run => ({ viewport: run.name, completed: run.runner.completedOperations })),
    browserErrors: 0,
  };
}
assert.equal(captures.length, 14);
assert.ok(captures.some(item => item.localPath.endsWith("/06-mva-phone.png")));
assert.ok(captures.some(item => item.localPath.endsWith("/07-mva-tablet.png")));

const gates = resolve(h4, "gates");
const readExit = name => Number(readFileSync(resolve(gates, name + ".exit"), "utf8").trim());
assert.equal(readExit("n10-focused-tests"), 0);
assert.match(readFileSync(resolve(gates, "n10-focused-tests.log"), "utf8"), /ℹ tests 94[\s\S]*ℹ pass 94[\s\S]*ℹ fail 0/);
assert.equal(readExit("source-tests"), 0);
const sourceLog = readFileSync(resolve(gates, "source-tests.log"), "utf8");
const sum = key => [...sourceLog.matchAll(new RegExp("^ℹ " + key + " (\\d+)$", "gm"))].reduce((total, match) => total + Number(match[1]), 0);
assert.deepEqual({ tests: sum("tests"), pass: sum("pass"), fail: sum("fail"), skipped: sum("skipped") },
  { tests: 5636, pass: 5635, fail: 0, skipped: 1 });
assert.equal(readExit("tsc"), 0);
assert.equal(readFileSync(resolve(gates, "tsc.command.txt"), "utf8").trim(), "npx tsc --noEmit");
assert.equal(readExit("planning-tests"), 0);
assert.match(readFileSync(resolve(gates, "planning-tests.log"), "utf8"), /# tests 34[\s\S]*# pass 34[\s\S]*# fail 0/);
assert.equal(readExit("proof-expiry-default"), 0);
assert.match(readFileSync(resolve(gates, "proof-expiry-default.log"), "utf8"), /20 verified rows: 20 current, 0 expired, 0 unpinned/);
assert.equal(readExit("proof-expiry-register"), 0);
assert.match(readFileSync(resolve(gates, "proof-expiry-register.log"), "utf8"), /55 ticked rows outside the pricing-rows package: 55 current, 0 expired/);
assert.equal(readExit("build-runner"), 0);
const build = JSON.parse(readFileSync(resolve(gates, "build-cpu-cap.json"), "utf8").replace(/^\uFEFF/, ""));
assert.equal(build.sourceCommit, checkoutPin);
assert.equal(build.hardCapPercent, 20);
assert.equal(build.cpuRateHundredthsOfPercent, 2000);
assert.equal(build.capReadBackBeforeResume, true);
assert.equal(build.activeJobProcessesAfterExit, 0);
assert.equal(build.exitCode, 0);

const manifest = {
  schema: "xray.electrical.n10-wave31-captures/v1",
  testedIntegrationPin: integrationPin,
  testedCheckoutCommit: checkoutPin,
  generatedAt: new Date().toISOString(),
  note: "Screenshots were opened and read during the review and remain only in the ignored local node_modules/.cache tree; this manifest records the files without copying them into the branch.",
  reports,
  count: captures.length,
  captures,
};
writeFileSync(resolve(h4, "browser/capture-manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log(JSON.stringify({
  result: "PASS",
  branch,
  testedIntegrationPin: integrationPin,
  testedCheckoutCommit: checkoutPin,
  verificationHead: head,
  captures: captures.length,
  focusedTests: "94/94",
  sourceTests: "5635 passed, 1 skipped, 0 failed of 5636",
  tscExit: readExit("tsc"),
  planning: "34/34",
  defaultExpiry: "20 current, 0 expired",
  tickedExpiry: "55 current, 0 expired",
  build: "exit 0; 20% hard cap verified; 0 active job processes",
  manifest: toPosix(relative(root, resolve(h4, "browser/capture-manifest.json"))),
}, null, 2));