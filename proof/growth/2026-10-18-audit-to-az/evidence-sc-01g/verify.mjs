import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const evidenceDirectory = resolve('proof/growth/2026-10-18-audit-to-az/evidence-sc-01g');
mkdirSync(evidenceDirectory, { recursive: true });
const route = 'http://127.0.0.1:8080/industry-coverage/index.html';
const reportResponse = await fetch(route);
assert.equal(reportResponse.status, 200, 'industry coverage report must remain available');
const html = await reportResponse.text();
assert.match(html, /No reviewed synthetic captures are published here yet\./);
assert.match(html, /Unassessed from the current public evidence set/);
assert.doesNotMatch(html, /Geometry and native visual checks pass/);
assert.doesNotMatch(html, /<img\b/i, 'report must not contain unreviewed screenshot images');

const removedAssets = [];
for (const name of ['dwg-review.png', 'dwg-imported.png']) {
  const response = await fetch(new URL(`proof/${name}`, route));
  removedAssets.push({ name, status: response.status });
  assert.equal(response.status, 404, `${name} must not remain publicly downloadable`);
}

const catalogue = JSON.parse(readFileSync('public/industry-coverage/catalogue.json', 'utf8'));
const items = catalogue.categories.flatMap((category) => category.items);
const stateCounts = Object.fromEntries([...new Set(items.map((item) => item.state))].sort().map((state) => [state, items.filter((item) => item.state === state).length]));
const checkedIds = items.filter((item) => item.checked).map((item) => item.id).sort();
assert.equal(items.length, 375);
assert.equal(catalogue.industries.length, 68);
assert.deepEqual(checkedIds, ['B-01', 'B-07', 'B-10', 'D-09', 'Q-03']);

const browserErrors = [];
const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (error) => browserErrors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') browserErrors.push(message.text()); });
  const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200);
  const heading = page.getByRole('heading', { name: 'Actual work in progress' });
  await heading.scrollIntoViewIfNeeded();
  const message = page.getByText('No reviewed synthetic captures are published here yet. Requirement records link to their own evidence.', { exact: true });
  assert.equal(await message.isVisible(), true);
  assert.equal(await page.locator('img').count(), 0);
  await page.screenshot({ path: resolve(evidenceDirectory, 'industry-coverage-no-unreviewed-images.png') });
  assert.deepEqual(browserErrors, []);
} finally {
  await browser.close();
}

const result = {
  result: 'PASS',
  routeStatus: reportResponse.status,
  publicScreenshotCount: 0,
  removedAssets,
  catalogue: { requirements: items.length, profiles: catalogue.industries.length, stateCounts, checkedIds },
  browserErrors,
  screenshot: 'industry-coverage-no-unreviewed-images.png',
};
writeFileSync(resolve(evidenceDirectory, 'verification.json'), `${JSON.stringify(result, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
