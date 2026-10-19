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
  assert.match(report, new RegExp(`<strong>${requirements.length}</strong><span>Requirements in A–Z register</span>`));
  assert.doesNotMatch(report, /Testable requirements/i);
  assert.ok(report.includes(`count+' of ${requirements.length} requirements shown.`));
});
