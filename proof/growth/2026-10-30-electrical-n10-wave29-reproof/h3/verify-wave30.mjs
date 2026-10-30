import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';

const root = process.cwd();
const pkg = resolve(root, 'proof/growth/2026-10-30-electrical-n10-wave29-reproof');
const h3 = resolve(pkg, 'h3');
const integrationPin = 'b2ad468e9f0edb16d50d1bb50d1c45731226f8d0';
const checkoutCommit = 'f28ef77e00bf16f5a0f48bd5106e3501e2c16360';
const branch = 'feature/electrical-n10-wave29-reproof';
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const readJson = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const file = path => resolve(h3, path);
const exit = path => Number(readFileSync(file(path), 'utf8').trim());
const sumMatches = (text, pattern) => [...text.matchAll(pattern)].reduce((sum, match) => sum + Number(match[1]), 0);

assert.equal(git('branch', '--show-current'), branch);
execFileSync('git', ['merge-base', '--is-ancestor', integrationPin, 'HEAD'], { cwd: root, stdio: 'ignore' });
execFileSync('git', ['merge-base', '--is-ancestor', checkoutCommit, 'HEAD'], { cwd: root, stdio: 'ignore' });
const sourceDiff = git('diff', '--name-only', `${integrationPin}..HEAD`, '--', 'src/studio/industries/electrical', 'src/studio/industries/industryDrafts.css');
assert.equal(sourceDiff, '', 'N-10 product source changed after wave 30.');
const chiefOwnedDiff = git('diff', '--name-only', `${integrationPin}..HEAD`, '--', 'PROFESSIONAL-A-Z-CHECKLIST.md', 'planning/professional-coverage/validation.json', 'planning/professional-coverage/audit-crosswalk.test.mjs', 'public/industry-coverage', 'scripts/src-test-files.json');
assert.equal(chiefOwnedDiff, '', 'A chief-owned register, coverage or test-manifest file changed after integration.');

const red = readJson(file('browser/n10-red-wave29-wave30-r4.json'));
const green = readJson(file('browser/n10-green-wave29-wave30-r1.json'));
for (const [report, mode] of [[red, 'red'], [green, 'green']]) {
  assert.equal(report.mode, mode);
  assert.equal(report.source.testedIntegrationPin, integrationPin);
  assert.equal(report.source.testedCheckoutCommit, checkoutCommit);
  assert.equal(report.source.branch, branch);
  assert.equal(report.browserErrors.length, 0);
}
assert.match(red.result, /^EXPECTED RED:/);
assert.equal(green.result, 'PASS');
assert.deepEqual(red.runs.map(run => [run.viewport.width, run.viewport.height, run.runner.completedOperations, run.screenshots.length]), [[1280, 800, 17, 1], [834, 1112, 17, 1]]);
assert.deepEqual(green.runs.map(run => [run.viewport.width, run.viewport.height, run.runner.completedOperations, run.screenshots.length]), [[1280, 800, 97, 7], [834, 1112, 88, 5]]);
assert.equal(red.screenshots.length, 2);
assert.equal(green.screenshots.length, 12);

const captures = [];
for (const report of [red, green]) {
  for (const run of report.runs) {
    assert.equal(run.runner.verdict, 'PASS');
    assert.equal(run.runner.launcherVerdict, 'PASS');
    assert.equal(run.runner.sourceCommitSha, checkoutCommit);
    assert.equal(run.runner.plannedOperations, run.runner.completedOperations);
    assert.deepEqual(run.runner.browserErrors, []);
    const runDir = resolve(pkg, run.runDir);
    assert.ok(runDir.startsWith(pkg + sep), `Run directory escaped proof package: ${run.runDir}`);
    const browser = readJson(resolve(runDir, 'browser-results.json'));
    const launcher = readJson(resolve(runDir, 'launcher-results.json'));
    const manifest = readJson(resolve(runDir, 'sha256-manifest.json'));
    assert.equal(browser.verdict, 'PASS');
    assert.equal(launcher.verdict, 'PASS');
    assert.equal(browser.sourceCommitSha, checkoutCommit);
    assert.equal(browser.completedOperations, run.runner.completedOperations);
    for (const shot of run.screenshots) {
      const capturePath = resolve(runDir, shot.file);
      assert.ok(capturePath.startsWith(runDir + sep), `Capture escaped run directory: ${shot.file}`);
      assert.ok(existsSync(capturePath), `Missing capture: ${capturePath}`);
      const bytes = readFileSync(capturePath);
      assert.equal(bytes.length, shot.bytes, `${shot.file} byte count`);
      const digest = createHash('sha256').update(bytes).digest('hex');
      assert.equal(digest, shot.sha256, `${shot.file} report hash`);
      assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${shot.file} PNG signature`);
      assert.equal(bytes.readUInt32BE(16), run.viewport.width, `${shot.file} width`);
      assert.equal(bytes.readUInt32BE(20), run.viewport.height, `${shot.file} height`);
      const entry = manifest.entries.find(item => item.path === shot.file);
      assert.ok(entry, `${shot.file} missing from runner manifest`);
      assert.equal(entry.bytes, shot.bytes);
      assert.equal(entry.sha256, shot.sha256);
      captures.push({ mode: report.mode, viewport: run.name, file: shot.file, bytes: shot.bytes, sha256: shot.sha256 });
    }
  }
}
assert.equal(captures.length, 14);
assert.equal(exit('red-wave30-r4-command.exit'), 0);
assert.equal(exit('green-wave30-r1-command.exit'), 0);
assert.equal(exit('source-restore-wave30-r4.exit'), 0);
const baselineSwitch = readJson(file('expected-red-source-switch-wave30-r4.json'));
const currentRestore = readJson(file('current-source-restore-wave30-r4.json'));
assert.equal(baselineSwitch.testedIntegrationPin, integrationPin);
assert.equal(baselineSwitch.testedCheckoutCommit, checkoutCommit);
assert.equal(baselineSwitch.mode, 'baseline');
assert.equal(baselineSwitch.after.every(item => item.matches), true);
assert.equal(currentRestore.mode, 'current');
assert.equal(currentRestore.testedIntegrationPin, integrationPin);
assert.equal(currentRestore.testedCheckoutCommit, checkoutCommit);
assert.equal(currentRestore.changedTrackedPathsFromIntegration.length, 0);

const focused = readFileSync(resolve(pkg, 'h3/n10-focused-tests.log'), 'utf8');
assert.ok(focused.includes(String.fromCharCode(0x2139) + ' tests 94'));
assert.ok(focused.includes(String.fromCharCode(0x2139) + ' pass 94'));
assert.ok(focused.includes(String.fromCharCode(0x2139) + ' fail 0'));
assert.equal(exit('gates/source-tests.exit'), 0);
const sourceTests = readFileSync(file('gates/source-tests.log'), 'utf8');
const symbol = String.fromCharCode(0x2139);
const testCount = sumMatches(sourceTests, new RegExp(`${symbol} tests (\\d+)`, 'g'));
const passCount = sumMatches(sourceTests, new RegExp(`${symbol} pass (\\d+)`, 'g'));
const failCount = sumMatches(sourceTests, new RegExp(`${symbol} fail (\\d+)`, 'g'));
const skippedCount = sumMatches(sourceTests, new RegExp(`${symbol} skipped (\\d+)`, 'g'));
assert.deepEqual({ testCount, passCount, failCount, skippedCount }, { testCount: 5630, passCount: 5629, failCount: 0, skippedCount: 1 });
assert.equal(exit('gates/tsc.exit'), 0);
assert.equal(readFileSync(file('gates/tsc.log'), 'utf8').trim(), '');
const planning = readFileSync(file('gates/planning-tests.log'), 'utf8');
assert.match(planning, /# tests 34/);
assert.match(planning, /# pass 34/);
assert.match(planning, /# fail 0/);
assert.equal(exit('gates/planning-tests.exit'), 0);
assert.equal(exit('gates/proof-expiry-default.exit'), 0);
assert.equal(exit('gates/proof-expiry-register.exit'), 0);
const defaultExpiry = readFileSync(file('gates/proof-expiry-default.log'), 'utf8');
const registerExpiry = readFileSync(file('gates/proof-expiry-register.log'), 'utf8');
assert.match(defaultExpiry, /20 verified rows: 20 current, 0 expired, 0 unpinned/);
assert.match(registerExpiry, /55 ticked rows outside the pricing-rows package: 55 current, 0 expired/);
assert.equal(/55 ticked rows outside the pricing-rows package: \d+ current, ([1-9]\d*) expired/.test(registerExpiry), false);
const cpuCap = readJson(file('gates/build-cpu-cap.json'));
assert.equal(cpuCap.sourceCommit, checkoutCommit);
assert.equal(cpuCap.command, 'npm run build');
assert.equal(cpuCap.hardCapPercent, 20);
assert.equal(cpuCap.cpuRateHundredthsOfPercent, 2000);
assert.equal(cpuCap.controlFlags, 5);
assert.equal(cpuCap.capReadBackBeforeResume, true);
assert.equal(cpuCap.activeJobProcessesAfterExit, 0);
assert.equal(cpuCap.exitCode, 0);
assert.equal(exit('gates/build-runner.exit'), 0);
for (const path of ['h3/RESULTS.md', 'h3/capture-review.md']) {
  assert.equal(/[^\x00-\x7f]/.test(readFileSync(resolve(pkg, path), 'utf8')), false, `${path} must be ASCII.`);
}
const result = {
  verification: 'PASS',
  branch,
  integrationPin,
  testedCheckoutCommit: checkoutCommit,
  rowDisposition: 'N-10 remains partial and unchecked; no register, coverage or test-manifest edit was made after wave 30.',
  focusedTests: '94 passed, 0 failed',
  browser: { expectedRed: '17/17 desktop and 17/17 tablet', green: '97/97 desktop and 88/88 tablet', capturesRead: captures.length, browserErrors: 0 },
  fullSourceTests: { batches: 14, tests: testCount, passed: passCount, failed: failCount, skipped: skippedCount },
  typecheck: { command: 'npx tsc --noEmit', exitCode: 0, logBytes: 0 },
  planning: { tests: 34, passed: 34, failed: 0 },
  build: { command: 'npm run build', exitCode: 0, hardCapPercent: 20, activeJobProcessesAfterExit: 0 },
  proofExpiry: { verified: '20/20 current, 0 expired', tickedRows: '55/55 current, 0 expired', expiredTickedRows: [] },
  captureHashesAndDimensions: '14/14 match the browser reports and runner manifests.',
  limitations: ['MVA phone 390x844 and tablet 820x1180 show Read-Only Mode; behavior is unverified there.', 'The synthetic values do not verify an actual network, licensed loss data, installed route or qualified review.', 'The desktop results table is narrow and source references wrap heavily.'],
};
console.log(JSON.stringify(result, null, 2));




