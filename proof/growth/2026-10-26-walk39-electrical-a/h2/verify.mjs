import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const h2Dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(h2Dir, '../../../..');
const readText = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const readJson = (p) => JSON.parse(readText(p).replace(/^\uFEFF/, ''));
const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const hash = (p) => createHash('sha256').update(fs.readFileSync(path.join(h2Dir, p))).digest('hex');
const pins = {
  review: '02d445bc98612aa684ddd8d071068dedaffc8fe3',
  code: 'f03251d7e7393440f9d4185ebf40950b383b2c2d',
  proof: '768978c370b591ec97378b55dfe17b375cf801d9'
};
const gates = readJson('proof/growth/2026-10-26-walk39-electrical-a/h2/gates.json');
const inputs = readJson('proof/growth/2026-10-26-walk39-electrical-a/h2/dans1-inputs.json');
const completion = readJson('proof/growth/2026-10-26-walk39-electrical-a/h2/dans1-completion.json');
const results = readJson('proof/growth/2026-10-26-walk39-electrical-a/h2/dans1-results.json');
const h1 = readJson('proof/growth/2026-10-26-walk39-electrical-a/h1/verification.json');
const log = readText('proof/growth/2026-10-26-walk39-electrical-a/h2/verification.log');

for (const sha of Object.values(pins)) {
  assert.match(git(['rev-parse', '--verify', sha + '^{commit}']), /^[a-f0-9]{40}$/);
  execFileSync('git', ['merge-base', '--is-ancestor', sha, 'HEAD'], { cwd: root, stdio: 'ignore' });
}
assert.match(git(['show', '-s', '--format=%s', pins.review]), /# checkpoint: N-01-N-03-review-h0$/);
assert.match(git(['show', '-s', '--format=%s', pins.code]), /# checkpoint: N-01-N-03-h0$/);
assert.match(git(['show', '-s', '--format=%s', pins.proof]), /# checkpoint: N-01-N-03-h1$/);
assert.equal(gates.commits.h0Review, pins.review);
assert.equal(gates.commits.h0Code, pins.code);
assert.equal(gates.commits.h1Proof, pins.proof);
assert.equal(gates.commits.tipBeforeH2, pins.proof);
assert.equal(inputs.sourceCommit, pins.proof);
assert.equal(gates.dans1WebBuild.sourceCommit, pins.proof);
assert.equal(gates.dans1WebBuild.sourceSha256, inputs.sourceSha256);
assert.equal(completion.sourceSha256, inputs.sourceSha256);
assert.equal(completion.nativeSourceSha256, inputs.nativeInputSha256);
assert.equal(completion.computer, 'DANS1');
assert.equal(completion.buildEnvironment.RAYON_NUM_THREADS, '16');
assert.equal(completion.buildEnvironment.VITE_AUTH_ENABLED, 'false');
assert.equal(completion.artifacts.length, 24);
assert.match(inputs.remoteCompletionSha256, /^[a-f0-9]{64}$/);
assert.match(inputs.remoteResultsSha256, /^[a-f0-9]{64}$/);
assert.equal(hash('dans1-completion.json'), inputs.completionSha256);
assert.equal(hash('dans1-results.json'), inputs.resultsSha256);
assert.equal(inputs.workerSha256, createHash('sha256').update(fs.readFileSync(path.join(root, 'scripts/dans1-build-worker.ps1'))).digest('hex'));

const expectedSteps = ['dependencies', 'typecheck', 'focused-tests', 'web-build'];
assert.deepEqual(results.map((r) => r.step), expectedSteps);
for (const step of results) {
  assert.equal(step.exitCode, 0, step.step + ' failed');
  assert.equal(step.priority, 'High', step.step + ' priority');
  assert.equal(step.rayonWorkers, 16, step.step + ' worker count');
}
assert.equal(gates.dans1WebBuild.nativeBuildRun, false);
assert.equal(gates.localGates.typecheck.exitCode, 0);
assert.deepEqual(
  { tests: gates.localGates.sourceSuite.tests, pass: gates.localGates.sourceSuite.pass, fail: gates.localGates.sourceSuite.fail, skipped: gates.localGates.sourceSuite.skipped },
  { tests: 4251, pass: 4250, fail: 0, skipped: 1 }
);
assert.deepEqual(
  { tests: gates.localGates.planningSuite.tests, pass: gates.localGates.planningSuite.pass, fail: gates.localGates.planningSuite.fail, skipped: gates.localGates.planningSuite.skipped },
  { tests: 34, pass: 34, fail: 0, skipped: 0 }
);
assert.equal(gates.localGates.proofExpiry.expired, 0);
assert.equal(gates.localGates.proofExpiry.partialStale, 0);
assert.equal(gates.browserProof.allPassed, true);
assert.equal(gates.browserProof.runCount, 2);
assert.equal(gates.browserProof.viewportRuns, 4);
assert.equal(gates.browserProof.baselineSource, pins.review);
assert.equal(gates.browserProof.fixedSource, pins.code);
assert.equal(gates.browserProof.noElectricalSourceChangesAfterH0, true);

for (const mode of ['expect-red', 'green']) {
  const run = h1.runs.find((candidate) => candidate.mode === mode);
  assert.ok(run, 'Missing ' + mode + ' run');
  assert.equal(run.previewType, 'Built Vercel production output');
  assert.equal(run.viewports.length, 2);
  for (const view of run.viewports) {
    assert.equal(view.passed, true);
    assert.deepEqual(view.viewport, view.tag === 'desktop' ? { width: 1280, height: 800 } : { width: 834, height: 1112 });
    for (const key of ['pageErrors', 'consoleErrors', 'httpFailures', 'failedRequests']) assert.equal(view.browser[key].length, 0, mode + ' ' + view.tag + ' ' + key);
  }
}
const green = h1.runs.find((candidate) => candidate.mode === 'green');
for (const view of green.viewports) {
  assert.equal(view.before.issueCount, 0);
  assert.equal(view.green.missingSourceCount, 5);
  assert.equal(view.green.alertFocused, true);
  assert.equal(view.green.resultPreserved, true);
  assert.equal(view.green.diagramPreservedAfterRefusal, true);
  assert.equal(view.green.sharedSourceValues.length, 5);
  assert.ok(view.green.voltageResult.includes('1.664'));
  assert.ok(view.green.voltageResult.includes('0.416'));
  assert.equal(view.green.finalDiagram.svgWidth, view.green.finalDiagram.visibleWidth);
}
const screenshotPaths = gates.browserProof.screenshots;
for (const name of screenshotPaths) {
  const p = path.join(root, 'proof/growth/2026-10-26-walk39-electrical-a/h1', name);
  const png = fs.readFileSync(p);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', name + ' PNG signature');
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  assert.ok((width === 1280 && height === 800) || (width === 834 && height === 1112), name + ' dimensions');
  assert.ok(git(['ls-files', '--error-unmatch', 'proof/growth/2026-10-26-walk39-electrical-a/h1/' + name]).length > 0);
}
for (const rowId of ['N-01', 'N-03']) {
  const row = readText('PROFESSIONAL-A-Z-CHECKLIST.md').split(/\r?\n/).find((line) => line.startsWith('- [ ] **' + rowId + ' '));
  assert.ok(row, rowId + ' must remain unchecked');
  assert.match(row, /State: partial/);
  const step = readText('proof/growth/2026-10-26-walk39-electrical-a/h1/steps/' + rowId + '.md');
  assert.ok(step.includes(pins.review));
  assert.ok(step.includes(pins.code));
  assert.ok(step.includes('The row remains partial.'));
}
for (const tracked of [
  'PROFESSIONAL-A-Z-CHECKLIST.md',
  'public/industry-coverage/catalogue.json',
  'public/industry-coverage/index.html',
  'public/industry-coverage/requirements.csv'
]) git(['ls-files', '--error-unmatch', tracked]);
for (const sha of [pins.review, pins.code, pins.proof]) assert.ok(log.includes(sha));
for (const file of ['dans1-inputs.json', 'dans1-completion.json', 'dans1-results.json', 'gates.json', 'verification.log']) {
  const bytes = fs.readFileSync(path.join(h2Dir, file));
  assert.equal([...bytes].some((byte) => byte > 127), false, file + ' must be ASCII');
}
console.log('H2 verification passed: pinned H0/H1, partial register rows, production browser evidence, post-merge gates, and DANS1 web build identity.');