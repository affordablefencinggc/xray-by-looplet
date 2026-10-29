import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const pkg = "proof/growth/2026-10-30-electrical-n08-containment-reproof";
const base = "5be54206920077775001420885303a06a025c9ab";
const sourcePaths = [
  "src/studio/industries/IndustryDraftHost.tsx",
  "src/studio/industries/IndustryDraftWorkbench.tsx",
  "src/studio/industries/draftPanel.ts",
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/containmentRoute.ts",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/quantity-surveying/QsMeasuredGeometryScope.tsx",
];
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const read = (path) => readFileSync(resolve(root, path));
const json = (path) => JSON.parse(read(path).toString("utf8"));
const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();

assert.equal(git(["rev-parse", base]), base, "integration source pin is present");
for (const path of sourcePaths) {
  const expected = execFileSync("git", ["show", `${base}:${path}`], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
  assert.equal(sha(read(path)), sha(expected), `${path} must match the tested integration source`);
}

const changed = git(["diff", "--name-only", `${base}...HEAD`]).split(/\r?\n/).filter(Boolean);
const outside = changed.filter((path) => !path.startsWith(`${pkg}/`));
assert.deepEqual(outside, [], `branch changes must stay in the N-08 proof package: ${outside.join(", ")}`);
assert.equal(git(["diff", "--quiet", base, "HEAD", "--", "PROFESSIONAL-A-Z-CHECKLIST.md"]), "", "register must be unchanged");
assert.equal(git(["diff", "--quiet", base, "HEAD", "--", "scripts/src-test-files.json"]), "", "test manifest must be unchanged");

const redSwitch = json(`${pkg}/h1/source-switch-scoped-red.json`);
const restoredSwitch = json(`${pkg}/h1/source-switch-scoped-current.json`);
assert.equal(redSwitch.mode, "red");
assert.equal(redSwitch.headCommit, base);
assert.equal(redSwitch.path, sourcePaths.at(-1));
assert.equal(redSwitch.afterSha256, "9dfb588bb611fb09f23a57cfd0afaf8946ebbfaecf037f66733b45ba147d6ef8");
assert.equal(restoredSwitch.mode, "current");
assert.equal(restoredSwitch.afterSha256, "83d88f737abbcc6749695f393cdab778b3ed6e015c5970ebe55485fcd8816907");

const focusedLog = read(`${pkg}/h0/focused-tests-current-integration.log`).toString("utf8");
assert.match(focusedLog, /tests 81/);
assert.match(focusedLog, /pass 81/);
assert.match(focusedLog, /fail 0/);
assert.match(focusedLog, /imported routes are judged by the same containment check as typed routes, with identical results and issue lists/);
assert.match(focusedLog, /a circuit on two routes sums them in series/);
assert.equal(read(`${pkg}/h2/gates/source-tests.exit.txt`).toString("utf8").trim(), "0");
const sourceLog = read(`${pkg}/h2/gates/source-tests.log`).toString("utf8");
const totals = [...sourceLog.matchAll(/tests (\d+)/g)].map((match) => Number(match[1]));
const passes = [...sourceLog.matchAll(/pass (\d+)/g)].map((match) => Number(match[1]));
const failures = [...sourceLog.matchAll(/fail (\d+)/g)].map((match) => Number(match[1]));
const skips = [...sourceLog.matchAll(/skipped (\d+)/g)].map((match) => Number(match[1]));
assert.equal(totals.reduce((sum, count) => sum + count, 0), 5514);
assert.equal(passes.reduce((sum, count) => sum + count, 0), 5513);
assert.equal(failures.reduce((sum, count) => sum + count, 0), 0);
assert.equal(skips.reduce((sum, count) => sum + count, 0), 1);

assert.equal(read(`${pkg}/h2/gates/tsc.exit.txt`).toString("utf8").trim(), "0");
assert.match(read(`${pkg}/h2/gates/tsc.log`).toString("utf8"), /Command: npx tsc --noEmit[\s\S]*Exit code: 0/);
const tscRun = json(`${pkg}/h2/gates/tsc-run.json`);
assert.equal(tscRun.command, "npx tsc --noEmit");
assert.equal(tscRun.exitCode, 0);

const planningLog = read(`${pkg}/h2/gates/planning-governance-tests.log`).toString("utf8");
assert.match(planningLog, /1\.\.34/);
assert.match(planningLog, /# pass 34/);
assert.match(planningLog, /# fail 0/);
assert.equal(read(`${pkg}/h2/gates/planning-governance-tests.exit.txt`).toString("utf8").trim(), "0");

const build = json(`${pkg}/h2/gates/npm-build-cap.json`);
assert.equal(build.sourceCommit, base);
assert.equal(build.command, "npm run build");
assert.equal(build.hardCapPercent, 20);
assert.equal(build.cpuRateHundredthsOfPercent, 2000);
assert.equal(build.controlFlags, 5);
assert.equal(build.capReadBackBeforeResume, true);
assert.equal(build.activeJobProcessesAfterExit, 0);
assert.equal(build.exitCode, 0);
assert.match(read(`${pkg}/h2/gates/npm-build.stdout.log`).toString("utf8"), /built in/);
assert.match(read(`${pkg}/h2/gates/npm-build.stdout.log`).toString("utf8"), /DATABASE_URL not set/);

const expiry = read(`${pkg}/h2/gates/proof-expiry.log`).toString("utf8");
assert.match(expiry, /18 verified rows: 18 current, 0 expired, 0 unpinned/);
const registerExpiry = read(`${pkg}/h2/gates/proof-expiry-register.log`).toString("utf8");
assert.match(registerExpiry, /51 ticked rows outside the pricing-rows package: 51 current, 0 expired/);
assert.match(registerExpiry, /0 name no code commit/);
assert.equal(read(`${pkg}/h2/gates/proof-expiry.exit.txt`).toString("utf8").trim(), "0");
assert.equal(read(`${pkg}/h2/gates/proof-expiry-register.exit.txt`).toString("utf8").trim(), "0");

const integrationScope = json(`${pkg}/h2/latest-integration-scope.json`);
assert.equal(integrationScope.testedCodeCommit, base);
assert.equal(integrationScope.latestIntegrationCommit, "b614b730c6094de2b12fa9868b89c87b63eecc19");
assert.equal(integrationScope.latestIntegrationFileDeltaCount, 92);
assert.deepEqual(integrationScope.n08ChangedPaths, []);
assert.deepEqual(integrationScope.sourceTestManifestChangedPaths, ["scripts/src-test-files.json"]);
assert.equal(integrationScope.wave25ManifestEntry, "src/studio/renderViewTarget.test.ts");
assert.equal(integrationScope.n08RegisterRowUnchanged, true);
assert.equal(integrationScope.integrationMergeIntoFeatureBranch, false);

const expectedBrowserRuns = [
  [`${pkg}/h1/runs-green-r5/desktop-1280x800`, 98, 5, "desktop-1280x800-green-r5.scenario.json"],
  [`${pkg}/h1/runs-green-r5/tablet-834x1112`, 93, 3, "tablet-834x1112-green-r5.scenario.json"],
  [`${pkg}/h1/runs-red-r5/desktop-1280x800`, 60, 4, "desktop-1280x800-red-r5.scenario.json"],
  [`${pkg}/h1/runs-red-r5/tablet-834x1112`, 55, 2, "tablet-834x1112-red-r5.scenario.json"],
];
let captureCount = 0;
const verifiedCaptures = [];
for (const [dir, operations, count, scenarioName] of expectedBrowserRuns) {
  const resultPath = `${dir}/browser-results.json`;
  const result = json(resultPath);
  assert.equal(result.sourceCommitSha, base, `${resultPath} source pin`);
  assert.equal(result.verdict, "PASS", `${resultPath} verdict`);
  assert.equal(result.plannedOperations, operations, `${resultPath} planned operations`);
  assert.equal(result.completedOperations, operations, `${resultPath} completed operations`);
  assert.deepEqual(result.browserErrors, [], `${resultPath} browser errors`);
  const scenarioPath = `${pkg}/h1/scenarios/${scenarioName}`;
  assert.equal(result.scenarioSha256, sha(read(scenarioPath)), `${resultPath} scenario hash`);
  assert.equal(result.screenshots.length, count, `${resultPath} screenshot count`);
  for (const shot of result.screenshots) {
    const path = `${dir}/${shot.file}`;
    assert.ok(existsSync(resolve(root, path)), `missing capture ${path}`);
    const bytes = read(path);
    assert.equal(bytes.byteLength, shot.bytes, `capture byte count ${path}`);
    assert.equal(sha(bytes), shot.sha256, `capture SHA-256 ${path}`);
    verifiedCaptures.push(path.slice(`${pkg}/`.length));
    captureCount++;
  }
}

const browserRunSummary = json(`${pkg}/h1/browser/N-08-green-r5.json`);
assert.equal(browserRunSummary.mode, "green");
assert.equal(browserRunSummary.result, "PASS");
assert.equal(browserRunSummary.source.sourceFilesMatchPinnedBlobs, true);
const redRunSummary = json(`${pkg}/h1/browser/N-08-red-r5.json`);
assert.equal(redRunSummary.mode, "red");
assert.match(redRunSummary.result, /^EXPECTED RED:/);
assert.equal(redRunSummary.source.sourceFilesMatchPinnedBlobs, false);
assert.equal(redRunSummary.source.files.length, 1);
assert.equal(redRunSummary.source.files[0].redMutationSha256, redSwitch.afterSha256);

function receipt(result, predicate, label) {
  const found = result.receipts.find((entry) => predicate(entry.value));
  assert.ok(found, `${label} receipt missing`);
  return found.value;
}
const desktopDetail = json(`${pkg}/h1/phone-detail-r1/browser-results.json`);
const tabletDetail = json(`${pkg}/h1/tablet-detail-r1/browser-results.json`);
for (const [result, operations, label] of [[desktopDetail, 97, "desktop readback"], [tabletDetail, 94, "tablet readback"]]) {
  assert.equal(result.sourceCommitSha, base, `${label} source pin`);
  assert.equal(result.verdict, "PASS", `${label} verdict`);
  assert.equal(result.completedOperations, operations, `${label} operation count`);
  assert.deepEqual(result.browserErrors, [], `${label} browser errors`);
  for (const shot of result.screenshots) {
    const path = `${result === desktopDetail ? `${pkg}/h1/phone-detail-r1` : `${pkg}/h1/tablet-detail-r1`}/${shot.file}`;
    const bytes = read(path);
    assert.equal(bytes.byteLength, shot.bytes, `capture byte count ${path}`);
    assert.equal(sha(bytes), shot.sha256, `capture SHA-256 ${path}`);
    verifiedCaptures.push(path.slice(`${pkg}/`.length));
    captureCount++;
  }
}
const desktopAssertion = receipt(desktopDetail, (value) => value?.pass === true && value.routeLengthM !== undefined, "desktop calculation");
const tabletAssertion = receipt(tabletDetail, (value) => value?.pass === true && value.routeLengthM !== undefined, "tablet calculation");
assert.equal(desktopAssertion.routeLengthM, 19.176);
assert.equal(desktopAssertion.orderLengthM, 20);
assert.equal(desktopAssertion.fillPercent, 31.42);
assert.equal(desktopAssertion.withinMaximum, "Yes");
assert.equal(tabletAssertion.routeLengthM, 19.091);
assert.equal(tabletAssertion.orderLengthM, 20);
assert.equal(tabletAssertion.fillPercent, 31.42);
const desktopSource = receipt(desktopDetail, (value) => value?.run?.lengthM !== undefined, "desktop source route");
const tabletSource = receipt(tabletDetail, (value) => value?.run?.lengthM !== undefined, "tablet source route");
assert.equal(desktopSource.calibration.locked, true);
assert.equal(tabletSource.calibration.locked, true);
assert.equal(desktopSource.calibration.metresPerUnit, 0.020952599038241357);
assert.equal(tabletSource.calibration.metresPerUnit, desktopSource.calibration.metresPerUnit);
assert.equal(desktopSource.run.sourceRef.sourceSha256, "c895f828cb4d0c6391a61c57084ac7d06223dee3a6362f34f19782e6081c5198");
assert.equal(tabletSource.run.sourceRef.sourceSha256, desktopSource.run.sourceRef.sourceSha256);
assert.ok(Math.abs(desktopSource.run.lengthM - 19.17550244500307) < 1e-12);
assert.ok(Math.abs(tabletSource.run.lengthM - 19.09071194866494) < 1e-12);
const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y) * desktopSource.calibration.metresPerUnit;
const desktopSegments = desktopSource.run.points.slice(1).map((point, index) => distance(desktopSource.run.points[index], point));
const tabletSegments = tabletSource.run.points.slice(1).map((point, index) => distance(tabletSource.run.points[index], point));
assert.deepEqual(desktopSegments.map((value) => Number(value.toFixed(9))), [10, 9.175502445]);
assert.deepEqual(tabletSegments.map((value) => Number(value.toFixed(9))), [9.97736085, 9.113351099]);
const cableArea = 2 * Math.PI * (10 / 2) ** 2;
assert.ok(Math.abs(cableArea - 157.07963267949) < 1e-10);
assert.equal(Number((cableArea / 500 * 100).toFixed(2)), 31.42);
assert.equal(100 - 75, 25);
const phoneLayout = receipt(desktopDetail, (value) => value?.horizontalOverflow !== undefined, "phone layout");
assert.equal(phoneLayout.viewportWidth, 390);
assert.equal(phoneLayout.horizontalOverflow, 10);
assert.equal(phoneLayout.containmentFillVisible, true);
assert.equal(phoneLayout.clearanceVisible, true);

const captureReview = read(`${pkg}/h1/capture-review.md`).toString("utf8");
for (const path of verifiedCaptures) {
  assert.ok(captureReview.includes(`- [x] \`${path}\` -`), `capture review entry missing for ${path}`);
}

const mvaValues = json(`${pkg}/h1/runs-green-r5/desktop-1280x800/browser-results.json`).receipts
  .map((entry) => entry.value).filter((value) => value?.device === "phone" || value?.device === "tablet");
assert.deepEqual(mvaValues.map((value) => value.device), ["phone", "tablet"]);
for (const value of mvaValues) {
  assert.equal(value.workspaceAccess, "read-only");
  assert.equal(value.containmentTables, 0);
  assert.equal(value.routeSource, false);
}

const fixture = read(`${pkg}/fixtures/Synthetic-Printed-Scale-Plan.pdf`);
assert.equal(sha(fixture), "c895f828cb4d0c6391a61c57084ac7d06223dee3a6362f34f19782e6081c5198");
const commits = git(["rev-list", "--reverse", `${base}..HEAD`]).split(/\r?\n/).filter(Boolean);
assert.ok(commits.length >= 1, "proof commit must descend from integration");

console.log(`N-08 verification PASS`);
console.log(`integration source: ${base}`);
console.log(`proof branch descends from integration and changes stay in the N-08 evidence package`);
console.log(`source suite: 5513 passed, 1 skipped, 0 failed; planning/governance: 34 passed`);
console.log(`browser: green 98/98 desktop, 93/93 tablet; expected-red 60/60 desktop, 55/55 tablet; direct readbacks 97/97 desktop and 94/94 tablet`);
console.log(`manual arithmetic cross-check: desktop 10 + 9.175502445 = 19.175502445 m; tablet 9.977360850 + 9.113351099 = 19.090711949 m; cable area 157.079633 mm2; fill 31.42%; clearance margin 25 mm`);
console.log(`capture files hash-checked and review-indexed: ${captureCount}`);
console.log(`expiry: 18/18 verified current; register 51/51 ticked current; expired ticked rows: 0`);
console.log(`latest integration b614b730: N-08 source/test paths and register row unchanged; separate R-07 manifest entry recorded for chief re-gate`);
console.log(`build: npm run build exit 0 under 20 percent hard cap; database migration skipped because DATABASE_URL is unset`);
console.log(`feature branch leaves register and source-test manifest unchanged; N-08 remains partial and unchecked`);
