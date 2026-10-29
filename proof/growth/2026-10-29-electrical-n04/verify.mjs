import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const h0 = 'ca4845f521c92cf09f890fb65345afe728165a99';
const h1 = '0db69d65eaa7533569784cc13120d3aa112aee07';
const packageRoot = 'proof/growth/2026-10-29-electrical-n04';
const repoRoot = process.cwd();

function git(args, options = {}) {
  return execFileSync('git', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    windowsHide: true,
    ...options,
  }).trim();
}

function existsInCommit(sha, path) {
  execFileSync('git', ['cat-file', '-e', `${sha}:${path}`], {
    cwd: repoRoot,
    stdio: 'ignore',
    windowsHide: true,
  });
}

function ancestor(older, newer) {
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', older, newer], {
      cwd: repoRoot,
      stdio: 'ignore',
      windowsHide: true,
    });
    return true;
  } catch {
    return false;
  }
}

function readJson(path) {
  return JSON.parse(readFileSync(resolve(repoRoot, path), 'utf8'));
}

function assertManifest(dir) {
  const manifestPath = `${packageRoot}/browser/${dir}/sha256-manifest.json`;
  const manifest = readJson(manifestPath);
  for (const entry of manifest.entries) {
    const path = resolve(repoRoot, packageRoot, 'browser', dir, entry.path);
    const bytes = readFileSync(path);
    assert.equal(bytes.length, entry.bytes, `${dir}/${entry.path} byte count`);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256, `${dir}/${entry.path} hash`);
  }
  return manifest.entries.length;
}

const head = git(['rev-parse', 'HEAD']);
assert.ok(ancestor(h0, head), 'H0 must be an ancestor of this verification');
assert.ok(ancestor(h1, head), 'H1 must be an ancestor of this verification');
assert.equal(git(['show', '-s', '--format=%s', h0]).includes('# checkpoint: N-04-h0'), true);
assert.equal(git(['show', '-s', '--format=%s', h1]).includes('# checkpoint: N-04-h1'), true);

for (const path of [
  `${packageRoot}/h0-red.log`,
  `${packageRoot}/h0-green-unit.log`,
  `${packageRoot}/source-tests-final.log`,
  `${packageRoot}/n04-typecheck-final.log`,
]) existsInCommit(h0, path);

for (const path of [
  `${packageRoot}/steps/N-04.md`,
  `${packageRoot}/browser/expected-red-pinned/browser-results.json`,
  `${packageRoot}/browser/expected-red-pinned/run-binding.json`,
  `${packageRoot}/browser/expected-red-pinned/scenario.json`,
  `${packageRoot}/browser/expected-red-pinned/sha256-manifest.json`,
  `${packageRoot}/browser/green-pinned/browser-results.json`,
  `${packageRoot}/browser/green-pinned/run-binding.json`,
  `${packageRoot}/browser/green-pinned/scenario.json`,
  `${packageRoot}/browser/green-pinned/sha256-manifest.json`,
  `${packageRoot}/proof-expiry-source.log`,
  `${packageRoot}/proof-expiry-register.log`,
]) existsInCommit(h1, path);

const red = readJson(`${packageRoot}/browser/expected-red-pinned/browser-results.json`);
const green = readJson(`${packageRoot}/browser/green-pinned/browser-results.json`);
for (const [name, result, operations, shots] of [
  ['expected-red', red, 46, 3],
  ['green', green, 110, 7],
]) {
  assert.equal(result.verdict, 'PASS', `${name} verdict`);
  assert.equal(result.sourceCommitSha, h0, `${name} code commit`);
  assert.equal(result.plannedOperations, operations, `${name} planned operations`);
  assert.equal(result.completedOperations, operations, `${name} completed operations`);
  assert.equal(result.browserErrors.length, 0, `${name} browser error count`);
  assert.equal(result.screenshots.length, shots, `${name} screenshot count`);
  assert.equal(result.origin, 'http://127.0.0.1:8111', `${name} loopback origin`);
}

assert.equal(assertManifest('expected-red-pinned'), 6);
assert.equal(assertManifest('green-pinned'), 10);
for (const [dir, result] of [['expected-red-pinned', red], ['green-pinned', green]]) {
  const binding = readJson(`${packageRoot}/browser/${dir}/run-binding.json`);
  const scenario = readFileSync(resolve(repoRoot, packageRoot, 'browser', dir, 'scenario.json'));
  const scenarioHash = createHash('sha256').update(scenario).digest('hex');
  assert.equal(binding.sourceCommitSha, h0, `${dir} run binding commit`);
  assert.equal(binding.scenarioSha256, scenarioHash, `${dir} run binding scenario hash`);
  assert.equal(result.scenarioSha256, scenarioHash, `${dir} result scenario hash`);
}

const preFix = git(['show', `${h0}:${packageRoot}/h0-red.log`]);
const focused = git(['show', `${h0}:${packageRoot}/h0-green-unit.log`]);
const sourceSuite = git(['show', `${h0}:${packageRoot}/source-tests-final.log`]);
const initialTypecheck = git(['show', `${h0}:${packageRoot}/n04-typecheck-final.log`]);
assert.match(preFix, /tests\s+12/);
assert.match(preFix, /pass\s+10/);
assert.match(preFix, /fail\s+2/);
assert.match(focused, /tests\s+95/);
assert.match(focused, /pass\s+95/);
assert.match(focused, /fail\s+0/);
assert.match(sourceSuite, /tests\s+409/);
assert.match(sourceSuite, /pass\s+409/);
assert.match(sourceSuite, /fail\s+0/);
assert.match(initialTypecheck, /exit code:\s*0/);

const typecheck = readFileSync(resolve(repoRoot, packageRoot, 'n04-typecheck-h1.log'), 'utf8');
assert.match(typecheck, /command=npx tsc --noEmit/);
assert.match(typecheck, /exit_code=0/);

const expirySource = git(['show', `${h1}:${packageRoot}/proof-expiry-source.log`]);
const expiryRegister = git(['show', `${h1}:${packageRoot}/proof-expiry-register.log`]);
assert.match(expirySource, /15 verified rows:\s*15 current, 0 expired/);
assert.match(expiryRegister, /45 ticked rows outside the pricing-rows package: 45 current, 0 expired/);

const serverLog = readFileSync(resolve(repoRoot, packageRoot, 'dev-server-pinned.log'), 'utf8');
const resizeObserverErrors = serverLog.match(/ResizeObserver loop completed with undelivered notifications\./g) ?? [];
assert.equal(resizeObserverErrors.length, 2, 'the two observed Vite ResizeObserver errors stay disclosed');

console.log(`PASS H0 ${h0} is pinned with red and green tests, full source suite, and typecheck log.`);
console.log(`PASS H1 ${h1} is pinned with two browser runs, source bindings, and verified screenshot manifests.`);
console.log('PASS browser proof: expected-red 46/46, green 110/110, 3 and 7 screenshots, loopback origin.');
console.log('PASS source tests: pre-fix 10 pass / 2 fail; focused 95/95; full suite 409/409; tsc exit 0.');
console.log('PASS expiry: 15 verified current; 45 register-ticked current; 0 ticked rows expired.');
console.log('LIMIT two untriaged ResizeObserver errors in Vite log; sourceTreeClean=false during browser runs.');
