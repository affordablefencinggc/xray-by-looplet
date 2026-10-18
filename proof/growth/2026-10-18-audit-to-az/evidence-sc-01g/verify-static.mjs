import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const evidenceDirectory = resolve('proof/growth/2026-10-18-audit-to-az/evidence-sc-01g');
const route = 'http://127.0.0.1:8080/industry-coverage/index.html';
const response = await fetch(route);
assert.equal(response.status, 200);
const html = await response.text();
assert.match(html, /No reviewed synthetic captures are published here yet\./);
assert.match(html, /Unassessed from the current public evidence set/);
assert.doesNotMatch(html, /Geometry and native visual checks pass/);
assert.doesNotMatch(html, /<img\b/i);

const removedAssets = [];
for (const name of ['dwg-review.png', 'dwg-imported.png']) {
  const assetResponse = await fetch(new URL(`proof/${name}`, route));
  removedAssets.push({ asset: name, status: assetResponse.status });
  assert.equal(assetResponse.status, 404);
}

const catalogue = JSON.parse(readFileSync('public/industry-coverage/catalogue.json', 'utf8'));
const items = catalogue.categories.flatMap((category) => category.items);
const states = Object.fromEntries([...new Set(items.map((item) => item.state))].sort().map((state) => [state, items.filter((item) => item.state === state).length]));
const checkedIds = items.filter((item) => item.checked).map((item) => item.id).sort();
assert.equal(items.length, 375);
assert.equal(catalogue.industries.length, 68);
assert.deepEqual(checkedIds, ['B-01', 'B-07', 'B-10', 'D-09', 'Q-03']);

const proofDirectory = 'public/industry-coverage/proof';
const publicImages = existsSync(proofDirectory)
  ? readdirSync(proofDirectory).filter((name) => /\.(png|jpe?g|webp|gif)$/i.test(name))
  : [];
assert.deepEqual(publicImages, []);

const result = {
  result: 'PASS',
  reportStatus: response.status,
  publishedImageTags: 0,
  publicProofImages: publicImages,
  removedAssets,
  auditSummary: 'Roof facade marked unassessed from current public evidence.',
  catalogue: { requirements: items.length, profiles: catalogue.industries.length, stateCounts: states, checkedIds },
};
writeFileSync(resolve(evidenceDirectory, 'static-verification.json'), `${JSON.stringify(result, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
