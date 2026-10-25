import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const h0 = '52999c59d99f180c2d0ab85c6c4c89355458f95d';
const h1 = 'f4fa175d2a901f777075b80a080b0afa6fa146e8';
const baseline = 'ee07d9a40dc27891a6e6cbfa7747028295b636c9';
const dir = import.meta.dirname;
const pkg = resolve(dir, '..');
const root = resolve(pkg, '../../..');
const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', timeout: 20000 }).trim();
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const check = (label, fn) => { fn(); return `PASS ${label}`; };
const lines = [];

lines.push(check('baseline, H0 and H1 commits exist with exact ancestry', () => {
  for (const sha of [baseline, h0, h1]) assert.equal(git(['rev-parse', `${sha}^{commit}`]), sha);
  assert.equal(git(['rev-parse', `${h0}^`]), baseline);
  execFileSync('git', ['merge-base', '--is-ancestor', h0, h1], { cwd: root, stdio: 'ignore' });
}));

const h0Files = [
  'src/studio/industries/electrical/ElectricalDraftResult.tsx',
  'src/studio/industries/industryDrafts.css',
  'proof/growth/2026-10-26-n07-way-card-width/h1/browser/n07-width.mjs',
  'proof/growth/2026-10-26-n07-way-card-width/h0/N-07-width-red.log',
  'proof/growth/2026-10-26-n07-way-card-width/h0/N-07-width-precommit-green.log',
];
lines.push(check('H0 pins the reviewed layout fix, harness and red-first evidence', () => {
  for (const path of h0Files) execFileSync('git', ['cat-file', '-e', `${h0}:${path}`], { cwd: root, stdio: 'ignore' });
  const css = git(['show', `${h0}:src/studio/industries/industryDrafts.css`]);
  const jsx = git(['show', `${h0}:src/studio/industries/electrical/ElectricalDraftResult.tsx`]);
  assert.match(css, /electrical-result-table-wrap table \{ width: 100%; min-width: 640px; table-layout: fixed; \}/);
  assert.match(css, /data-electrical-section="voltage-drop"\] \{ min-width: 0; max-width: 100%; \}/);
  assert.match(jsx, /aria-label="Voltage drop results by circuit" tabIndex=\{0\}/);
}));

const red = JSON.parse(readFileSync(join(pkg, 'h1/browser/N-07-width-red.json'), 'utf8'));
const green = JSON.parse(readFileSync(join(pkg, 'h1/browser/N-07-width-green.json'), 'utf8'));
lines.push(check('expected-red and green runs are pinned to pre-fix baseline and H0', () => {
  assert.equal(red.result, 'EXPECTED RED: result-table columns collapse at the compact panel width');
  assert.equal(red.source.checkoutCommit, baseline);
  assert.equal(green.result, 'PASS');
  assert.equal(green.source.checkoutCommit, h0);
  const runtimePaths = Object.keys(green.source.runtimeFileSha256);
  assert.ok(runtimePaths.length > 0);
  for (const path of runtimePaths) {
    assert.match(green.source.runtimeFileSha256[path], /^[a-f0-9]{64}$/);
    assert.match(git(['rev-parse', `${h0}:${path}`]), /^[a-f0-9]{40}$/);
  }
  execFileSync('git', ['diff', '--quiet', h0, h1, '--', ...runtimePaths], { cwd: root, stdio: 'ignore' });
  assert.equal(red.browserErrors.length, 0);
  assert.equal(green.browserErrors.length, 0);
}));

const expectedSizes = {
  'desktop-1280x800': { name: 'desktop-1280x800', width: 1280, height: 800 },
  'tablet-834x1112': { name: 'tablet-834x1112', width: 834, height: 1112 },
};
lines.push(check('both viewports reproduce the red widths and pass the green width/layout assertions', () => {
  assert.equal(red.runs.length, 2);
  assert.equal(green.runs.length, 2);
  for (const run of red.runs) {
    const expected = expectedSizes[run.viewport.name];
    assert.deepEqual(run.viewport, expected);
    assert.ok(run.layout.columns.some((column) => column.width < 100));
    assert.ok(run.checks.some((item) => item.id === 'expected-red-narrow-table-columns' && item.pass));
  }
  for (const run of green.runs) {
    const expected = expectedSizes[run.viewport.name];
    assert.deepEqual(run.viewport, expected);
    assert.ok(run.layout.columns.every((column) => column.width >= 100));
    assert.ok(run.layout.documentWidth <= run.layout.viewportWidth);
    assert.equal(run.layout.wrapperRole, 'region');
    assert.equal(run.layout.wrapperTabIndex, '0');
    assert.ok(run.checks.every((item) => item.pass));
  }
  const desktop = green.runs.find((run) => run.viewport.name === 'desktop-1280x800').layout;
  assert.equal(desktop.tableWidth, 640);
  assert.equal(desktop.wrapperClientWidth, 496);
  assert.equal(desktop.wrapperScrollWidth, 640);
  const tablet = green.runs.find((run) => run.viewport.name === 'tablet-834x1112').layout;
  assert.equal(tablet.tableWidth, 726);
  assert.equal(tablet.wrapperClientWidth, 726);
}));

lines.push(check('every committed red and green screenshot matches its recorded SHA and viewport size', () => {
  for (const evidence of [red, green]) {
    for (const run of evidence.runs) {
      for (const capture of run.captures) {
        const path = join(pkg, capture.file);
        assert.ok(existsSync(path), path);
        const bytes = readFileSync(path);
        assert.equal(digest(bytes), capture.sha256, path);
        assert.equal(bytes.readUInt32BE(16), run.viewport.width, path);
        assert.equal(bytes.readUInt32BE(20), run.viewport.height, path);
      }
    }
  }
}));

lines.push(check('H1 records N-07 as partial and unchecked with synthetic data only', () => {
  const row = git(['show', `${h1}:PROFESSIONAL-A-Z-CHECKLIST.md`]).split(/\r?\n/).find((line) => line.includes('**N-07 Panel and switchboard schedules**'));
  assert.ok(row);
  assert.match(row, /^- \[ \]/);
  assert.match(readFileSync(join(pkg, 'steps/N-07.md'), 'utf8'), /row remains partial and unchecked/);
  assert.match(green.input, /Synthetic electrical inputs only/);
}));

lines.push(check('H1 proof package exists on the pinned proof commit', () => {
  for (const path of [
    'proof/growth/2026-10-26-n07-way-card-width/steps/N-07.md',
    'proof/growth/2026-10-26-n07-way-card-width/h1/browser/N-07-width-red.json',
    'proof/growth/2026-10-26-n07-way-card-width/h1/browser/N-07-width-green.json',
    'proof/growth/2026-10-26-n07-way-card-width/h1/browser/n07-width.mjs',
  ]) execFileSync('git', ['cat-file', '-e', `${h1}:${path}`], { cwd: root, stdio: 'ignore' });
}));

lines.push(`PASS ${lines.length}/7 checks, 0 failures`);
const report = [
  'N-07 narrow result-table follow-up H2 verification',
  `BASELINE ${baseline}`,
  `H0 ${h0}`,
  `H1 ${h1}`,
  ...lines,
  '',
].join('\n');
writeFileSync(join(dir, 'verification.log'), report);
process.stdout.write(report);
