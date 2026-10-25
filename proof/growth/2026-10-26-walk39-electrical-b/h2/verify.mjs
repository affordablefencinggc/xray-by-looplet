import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const baseline = 'b2b7c881dd58a2c694fad11ce39b430dd694a5ed';
const h0 = '48947165b5e732246270af8cbac17226db8e5b6b';
const merged = 'df8652de598a72e68b22e73ce6f2a74840549582';
const h1 = 'bdea9f3eb682cb85e9885b7dcad284a1813fe386';
const dir = import.meta.dirname;
const campaign = resolve(dir, '..');
const root = resolve(campaign, '../../..');
const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', timeout: 30000 }).trim();
const read = (path) => readFileSync(path, 'utf8').replace(String.fromCharCode(65279), '');
const readJson = (path) => JSON.parse(read(path));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const checkLines = [];
const checks = [];
const check = (label, fn) => {
  fn();
  checks.push(label);
  checkLines.push('PASS ' + label);
};
const isAncestor = (ancestor, descendant) => {
  execFileSync('git', ['merge-base', '--is-ancestor', ancestor, descendant], { cwd: root, stdio: 'ignore' });
};
const treeHas = (commit, path) => execFileSync('git', ['cat-file', '-e', commit + ':' + path], { cwd: root, stdio: 'ignore' });
const noTreeDiff = (left, right, path) => execFileSync('git', ['diff', '--quiet', left, right, '--', path], { cwd: root, stdio: 'ignore' });
const summarize = (text, label) => {
  const matches = [...text.matchAll(new RegExp('^.* ' + label + ' ([0-9]+)\r?$', 'gm'))];
  return matches.reduce((sum, match) => sum + Number(match[1]), 0);
};
const red = readJson(join(campaign, 'h1/red/run.json'));
const green = readJson(join(campaign, 'h1/green/run.json'));
const expectedViewports = {
  'desktop-1280x800': { width: 1280, height: 800 },
  'tablet-834x1112': { width: 834, height: 1112 },
};

check('baseline, H0, integration merge, and H1 are exact and ordered', () => {
  for (const commit of [baseline, h0, merged, h1]) assert.equal(git(['rev-parse', commit + '^{commit}']), commit);
  assert.equal(git(['branch', '--show-current']), 'feature/electrical-walk39-b');
  assert.equal(git(['rev-parse', 'HEAD']), h1);
  assert.equal(git(['rev-parse', h1 + '^']), merged);
  isAncestor(h0, merged);
  isAncestor(merged, h1);
  isAncestor(h0, h1);
});

check('H0 electrical code is the same code served by the green run and pinned by H1', () => {
  const codeDir = 'src/studio/industries/electrical';
  for (const file of [
    'ElectricalDraftResult.tsx',
    'ElectricalDraftPanel.tsx',
    'boardSchedule.ts',
    'loadSchedule.ts',
    'voltageDrop.ts',
    'singleLineDiagram.ts',
    'electricalForm.ts',
  ]) treeHas(h0, codeDir + '/' + file);
  noTreeDiff(h0, merged, codeDir);
  noTreeDiff(merged, h1, codeDir);
});

check('red and green journeys pass at both pinned target viewports', () => {
  assert.equal(red.mode, 'expect-red');
  assert.equal(red.pass, true);
  assert.equal(red.servedCommit, baseline);
  assert.equal(red.currentHead, h0);
  assert.equal(green.mode, 'green');
  assert.equal(green.pass, true);
  assert.equal(green.servedCommit, merged);
  assert.equal(green.currentHead, merged);
  assert.equal(red.viewports.length, 2);
  assert.equal(green.viewports.length, 2);
  for (const run of red.viewports) {
    assert.deepEqual(run.size, expectedViewports[run.viewport]);
    assert.ok(run.checks.length > 0 && run.checks.every((item) => item.pass));
  }
  for (const run of green.viewports) {
    assert.deepEqual(run.size, expectedViewports[run.viewport]);
    assert.equal(run.checks.length, 5);
    assert.ok(run.checks.every((item) => item.pass));
    assert.ok(run.layout.documentWidth <= run.layout.viewportWidth);
    assert.ok(run.layout.bodyWidth <= run.layout.viewportWidth);
  }
});

check('browser diagnostics contain only the recorded local-development responses', () => {
  for (const run of red.viewports) {
    assert.deepEqual(run.browser.pageErrors, []);
    assert.deepEqual(run.browser.consoleErrors, []);
    assert.deepEqual(run.browser.httpFailures, []);
    assert.ok(run.browser.failedRequests.length > 0);
    assert.ok(run.browser.failedRequests.every((item) =>
      item.url === 'http://127.0.0.1:8107/api/pricing-research' && item.error === 'net::ERR_ABORTED'));
  }
  for (const run of green.viewports) {
    assert.deepEqual(run.browser.pageErrors, []);
    assert.equal(run.browser.consoleErrors.length, 2);
    assert.ok(run.browser.consoleErrors.every((item) =>
      item.locationUrl === 'http://127.0.0.1:8107/api/auth/get-session' && /404/.test(item.text)));
    assert.equal(run.browser.httpFailures.length, 2);
    assert.ok(run.browser.httpFailures.every((item) =>
      item.status === 404 && item.url === 'http://127.0.0.1:8107/api/auth/get-session'));
    assert.ok(run.browser.failedRequests.length > 0);
    assert.ok(run.browser.failedRequests.every((item) =>
      item.url === 'http://127.0.0.1:8107/api/pricing-research' && item.error === 'net::ERR_ABORTED'));
  }
});

check('all 14 screenshot hashes, byte lengths, and PNG dimensions match their run records', () => {
  let count = 0;
  for (const evidence of [red, green]) {
    for (const capture of evidence.screenshots) {
      const path = join(root, capture.file);
      assert.ok(existsSync(path), path);
      const bytes = readFileSync(path);
      const size = expectedViewports[capture.viewport];
      assert.ok(size, capture.viewport);
      assert.equal(sha256(bytes), capture.sha256, capture.file);
      assert.equal(bytes.length, capture.bytes, capture.file);
      assert.equal(bytes.readUInt32BE(16), size.width, capture.file);
      assert.equal(bytes.readUInt32BE(20), size.height, capture.file);
      count++;
    }
  }
  assert.equal(count, 14);
});

check('H1 contains the per-row proof notes and all three register rows stay partial and unchecked', () => {
  const checklist = git(['show', h1 + ':PROFESSIONAL-A-Z-CHECKLIST.md']);
  for (const id of ['N-01', 'N-02', 'N-03']) {
    const row = checklist.split(String.fromCharCode(10)).find((line) => line.startsWith('- [ ] **' + id));
    assert.ok(row, id + ' must remain unchecked');
    assert.match(row, /State: partial/);
    const stepPath = 'proof/growth/2026-10-26-walk39-electrical-b/h1/steps/' + id + '.md';
    treeHas(h1, stepPath);
    assert.match(git(['show', h1 + ':' + stepPath]), /remains partial and unchecked|stays partial/i);
  }
  for (const path of [
    'proof/growth/2026-10-26-walk39-electrical-b/h1/walk39-b.mjs',
    'proof/growth/2026-10-26-walk39-electrical-b/h1/red/run.json',
    'proof/growth/2026-10-26-walk39-electrical-b/h1/green/run.json',
  ]) treeHas(h1, path);
});

const srcLog = read(join(dir, 'src-tests.log'));
const sourceCounts = Object.fromEntries(['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo'].map((key) => [key, summarize(srcLog, key)]));
check('full source test suite is green with one recorded skip', () => {
  assert.deepEqual(sourceCounts, { tests: 4267, pass: 4266, fail: 0, cancelled: 0, skipped: 1, todo: 0 });
});

const planningLog = read(join(dir, 'planning-tests.log'));
const planningCounts = Object.fromEntries(['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo'].map((key) => [key, summarize(planningLog, key)]));
check('professional-coverage and coordination tests pass 34 of 34', () => {
  assert.deepEqual(planningCounts, { tests: 34, pass: 34, fail: 0, cancelled: 0, skipped: 0, todo: 0 });
});

check('TypeScript typecheck completed without diagnostics', () => {
  assert.equal(read(join(dir, 'tsc-noemit.log')).trim(), '');
});

check('production web build passed with its 20 percent CPU hard cap verified before resume', () => {
  const cap = readJson(join(dir, 'web-build-cap.json'));
  assert.equal(cap.host, 'DANIELS');
  assert.equal(cap.sourceCommit, h1);
  assert.equal(cap.command, 'node scripts/with-app-env.mjs vite build');
  assert.equal(cap.cpuRateControl, 'Windows Job Object hard cap');
  assert.equal(cap.hardCapPercent, 20);
  assert.equal(cap.cpuRateHundredthsOfPercent, 2000);
  assert.equal(cap.controlFlags, 5);
  assert.equal(cap.capReadBackBeforeResume, true);
  assert.equal(cap.activeJobProcessesAfterExit, 0);
  assert.equal(cap.exitCode, 0);
  assert.ok(read(join(dir, 'web-build.stdout.log')).includes('Generated .vercel/output/nitro.json'));
  assert.match(read(join(dir, 'web-build.stderr.log')), /Some chunks are larger than 500 kB/);
  assert.ok(existsSync(join(root, '.vercel/output/nitro.json')));
});

check('proof expiry has no stale or expired tracked rows and the register count is unchanged', () => {
  const expiry = read(join(dir, 'proof-expiry.log'));
  assert.match(expiry, /15 verified rows: 15 current, 0 expired, 0 unpinned/);
  assert.match(expiry, /43 partial rows with a pinned proof: 43 fresh, 0 stale/);
  const countdown = read(join(dir, 'countdown.log'));
  assert.match(countdown, /318 of 375 rows to go/);
  assert.match(countdown, /57 verified/);
});

const summary = [
  'Walk 39 item B H2 verification',
  'BASELINE ' + baseline,
  'H0 ' + h0,
  'INTEGRATION ' + merged,
  'H1 ' + h1,
  'SOURCE_TESTS 4266 passed, 0 failed, 1 skipped of 4267',
  'PLANNING_TESTS 34 passed, 0 failed',
  'TYPECHECK npx tsc --noEmit exit 0',
  'WEB_BUILD node scripts/with-app-env.mjs vite build exit 0 on DANIELS; 20 percent Windows Job Object cap read back before resume; 0 active children at exit',
  'PROOF_EXPIRY 15 verified current, 43 partial fresh, 0 expired, 0 stale, 0 unpinned',
  'REGISTER_COUNT 57 verified of 375; 318 remaining; N-01, N-02, N-03 remain partial and unchecked',
  'BROWSER_DIAGNOSTICS page errors 0; green runs record the local auth-session 404 and pricing-research abort on page close; no other unexpected diagnostics',
  'BUILD_NOTES existing Node deprecation, ineffective dynamic-import, and large-chunk warnings are recorded in web-build.stderr.log',
  ...checkLines,
  'PASS ' + checks.length + '/' + checks.length + ' checks, 0 failures',
  '',
].join(String.fromCharCode(10));
writeFileSync(join(dir, 'verification.log'), summary, 'ascii');
process.stdout.write(summary);
