import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const generator = readFileSync('planning/professional-coverage/generate.mjs', 'utf8');
const report = readFileSync('public/industry-coverage/index.html', 'utf8');
const catalogue = JSON.parse(readFileSync('public/industry-coverage/catalogue.json', 'utf8'));
const proofDirectory = 'public/industry-coverage/proof';

test('industry coverage does not publish unreviewed or stale screenshot assets', () => {
  assert.match(generator, /const proofSources\s*=\s*\[\s*\]\s*;/);
  assert.match(generator, /const approvedProofNames\s*=\s*new Set/);
  assert.match(generator, /entry\.isFile\(\).*approvedProofNames/);
  assert.match(report, /No reviewed synthetic captures are published here yet\./);
  assert.doesNotMatch(report, /<img\b/i);
  assert.match(report, /Unassessed from the current public evidence set/);

  const publicImages = existsSync(proofDirectory)
    ? readdirSync(proofDirectory).filter((name) => /\.(png|jpe?g|webp|gif)$/i.test(name))
    : [];
  assert.deepEqual(publicImages, []);
});

test('industry coverage describes all catalogue rows without implying blocked items are testable', () => {
  const requirements = catalogue.categories.flatMap((category) => category.items);
  assert.match(catalogue.revision, /^[a-f0-9]{16}$/);
  assert.match(report, new RegExp(`<strong>${requirements.length}</strong><span>Requirements in A–Z register</span>`));
  assert.ok(report.includes(`<meta name="xray-coverage-revision" content="${catalogue.revision}">`));
  assert.match(report, /supplied catalogue baseline contains 375 requirements\. One additional X-Ray target, F-15.*376 requirements across the same 68 industry profiles/i);
  assert.doesNotMatch(generator, /Unchecked items remain open/);
  assert.doesNotMatch(report, /Testable requirements/i);
  assert.ok(report.includes(`Showing '+count+' of ${requirements.length} requirements`));
});

test('A–Z status summary preserves every assessed row and identifies only explicit Post-V1 deferrals', () => {
  const requirements = catalogue.categories.flatMap((category) => category.items);
  const states = ['verified', 'partial', 'gap', 'dependency-blocked', 'failed', 'in-progress', 'not-assessed'];
  const stateCounts = Object.fromEntries(states.map((state) => [state, requirements.filter((item) => item.state === state).length]));
  const deferredIds = requirements.filter((item) => /POST-V1-BACKLOG/.test(item.assessmentText ?? '')).map((item) => item.id);

  assert.match(report, /id="status"/);
  assert.match(report, /This is a product capability roadmap, not a test report saying existing screens have failed\./);
  assert.doesNotMatch(report, /Unchecked items remain open/);
  assert.equal((report.match(/class="requirement" data-state=/g) ?? []).length, requirements.length);
  assert.equal((report.match(/<article id="requirement-[^"]+" class="requirement"[^>]*data-deferred="true"/g) ?? []).length, deferredIds.length);
  assert.equal((report.match(/<article id="requirement-[^"]+" class="requirement"[^>]*data-checked="true"/g) ?? []).length, requirements.filter((item) => item.checked).length);
  for (const state of states) {
    assert.match(report, new RegExp(`<div class="state-count" data-state="${state}"><div><strong>${stateCounts[state]}</strong>`));
    assert.match(report, new RegExp(`<option value="${state}">`));
  }
  assert.match(report, /Post-V1 backlog/);
  assert.match(report, /status\.addEventListener\('change',filter\)/);
  assert.match(report, /status\.value=''/);
  assert.match(report, /\.toolbar input,\.toolbar select\{min-height:44px\}/);
});
