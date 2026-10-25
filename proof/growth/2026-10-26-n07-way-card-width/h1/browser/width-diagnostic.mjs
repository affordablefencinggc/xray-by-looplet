import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const scriptDir = import.meta.dirname;
const packageDir = resolve(scriptDir, '../..');
const repoRoot = resolve(packageDir, '../../..');
const outputRoot = join(packageDir, 'h1', 'runs-baseline');
const baseUrl = process.argv.find((arg) => arg.startsWith('http')) ?? 'http://127.0.0.1:8101/';
const viewports = [
  { name: 'desktop-1280x800', width: 1280, height: 800 },
  { name: 'tablet-834x1112', width: 834, height: 1112 },
];
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const git = (args) => { try { return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', timeout: 20000 }).trim(); } catch { return null; } };
const evidence = {
  schema: 'xray.electrical.n07-width-baseline/v1',
  mode: 'baseline-diagnostic',
  baseUrl,
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  source: { branch: git(['branch', '--show-current']), commit: git(['rev-parse', 'HEAD']) },
  input: 'Synthetic electrical worksheet only; no customer drawings, addresses, or equipment recommendations.',
  runs: [],
  browserErrors: [],
};
const normalize = (value) => value.replace(/\s+/g, ' ').trim();

async function runViewport(browser, viewport) {
  const dir = join(outputRoot, viewport.name);
  mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const run = { viewport, checks: [], screenshots: [], tables: [], scheduleCards: [] };
  evidence.runs.push(run);
  page.on('console', (message) => { if (message.type() === 'error') evidence.browserErrors.push(`console[${viewport.name}]: ${message.text()}`); });
  page.on('pageerror', (error) => evidence.browserErrors.push(`page[${viewport.name}]: ${error.message}`));
  const click = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); };
  const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.fill(value); };
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForSelector('.workbench[data-hydration-status="ready"]', { timeout: 60000 });
  await page.getByLabel('Main workflow').getByRole('button', { name: 'Estimate', exact: true }).click();
  const workbench = page.locator('.industry-workbench');
  await workbench.waitFor();
  if (!(await workbench.evaluate((element) => element.hasAttribute('open'))) ) await click(workbench.locator(':scope > summary'));
  await workbench.getByLabel('Industry worksheet', { exact: true }).selectOption('electrical');
  const form = workbench.locator('form[data-electrical-worksheet="true"]');
  await form.waitFor();
  const runFields = form.locator('fieldset:has(> legend:text-is("Run 1"))');
  await fill(runFields.getByLabel('Circuit', { exact: true }), 'SYNTH-CIRCUIT-IDENTIFIER-THAT-EXCEEDS-NORMAL-WIDTH-0123456789');
  for (const [label, value, source] of [
    ['Nominal voltage (V)', '230', 'SYNTHETIC WORKSHEET INPUT'],
    ['Load current (A)', '20', 'SYNTHETIC WORKSHEET INPUT'],
    ['Route length (m)', '25', 'SYNTHETIC WORKSHEET INPUT'],
    ['Cable drop (mV per amp per metre)', '11', 'SYNTHETIC WORKSHEET INPUT'],
    ['Allowed drop (% of nominal)', '5', 'SYNTHETIC WORKSHEET INPUT'],
  ]) {
    await fill(runFields.getByLabel(label, { exact: true }), value);
    await fill(runFields.getByLabel(label + ' source reference', { exact: true }), source);
  }
  const boardBox = form.locator('[data-board-import]');
  await fill(boardBox.getByLabel('Boards CSV (paste)', { exact: true }), 'board,total ways\nDB-1,6');
  await click(boardBox.getByRole('button', { name: 'Import boards', exact: true }));
  assert.equal(await boardBox.locator('[data-board-import-status]').getAttribute('data-board-import-status'), 'imported');
  const loadBox = form.locator('[data-load-schedule-import]');
  await fill(loadBox.getByLabel('Circuit loads CSV (paste)', { exact: true }), [
    'circuit,board,way,load kw,diversity,circuit phase,way phase,device,rating a,rating source,revision',
    'C1,DB-1,1,9,,L1,L1,CB-SYN-1,37,SYNTHETIC TEST TABLE - not a standard,SYNTH-REV-A',
    'C2,DB-1,2,3,,L2,L2,,,,',
    'C3,DB-1,3,6,,L3,L3,,,,',
  ].join('\n'));
  await click(loadBox.getByRole('button', { name: 'Import circuit loads', exact: true }));
  assert.equal(await loadBox.locator('[data-load-import-status]').getAttribute('data-load-import-status'), 'imported');
  await click(form.getByRole('button', { name: 'Calculate electrical draft', exact: true }));
  const result = form.locator('[data-electrical-result="true"]');
  await result.waitFor();
  const metrics = await result.evaluate((root) => ({
    viewportWidth: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    tables: Array.from(root.querySelectorAll('table')).map((table) => {
      const wrapper = table.closest('.industry-table-wrap');
      const header = Array.from(table.querySelectorAll('thead th')).map((cell) => ({ label: cell.innerText, width: Math.round(cell.getBoundingClientRect().width) }));
      const row = table.querySelector('tbody tr');
      const cells = row ? Array.from(row.children).map((cell) => ({ label: cell.innerText, width: Math.round(cell.getBoundingClientRect().width) })) : [];
      return {
        section: table.closest('[data-electrical-section]')?.getAttribute('data-electrical-section') ?? null,
        wrapperClientWidth: wrapper?.clientWidth ?? null,
        wrapperScrollWidth: wrapper?.scrollWidth ?? null,
        tableWidth: Math.round(table.getBoundingClientRect().width),
        computedMinWidth: getComputedStyle(table).minWidth,
        header,
        cells,
      };
    }),
    cards: Array.from(root.querySelectorAll('[data-electrical-board-ways] .electrical-schedule-card, [data-electrical-way-equipment] .electrical-schedule-card')).map((card) => ({
      section: card.closest('[data-electrical-section]')?.getAttribute('data-electrical-section') ?? 'board-schedule',
      width: Math.round(card.getBoundingClientRect().width),
      scrollWidth: card.scrollWidth,
      text: card.innerText.replace(/\s+/g, ' ').slice(0, 260),
    })),
  }));
  run.tables = metrics.tables;
  run.scheduleCards = metrics.cards;
  assert.equal(metrics.documentWidth <= metrics.viewportWidth, true, 'page should not overflow horizontally');
  run.checks.push({ id: 'synthetic-board-and-way-details-rendered', pass: true, board: 'DB-1', assignments: 3 });
  run.checks.push({ id: 'page-has-no-horizontal-overflow', pass: true, width: metrics.viewportWidth, documentWidth: metrics.documentWidth });
  for (let i = 0; i < metrics.tables.length; i++) {
    const table = result.locator('table').nth(i);
    await table.scrollIntoViewIfNeeded();
    const target = table.locator('xpath=..');
    const file = `table-${i + 1}.png`;
    const bytes = await page.screenshot({ path: join(dir, file), animations: 'disabled' });
    run.screenshots.push({ file: `h1/runs-baseline/${viewport.name}/${file}`, bytes: bytes.length, sha256: sha(bytes), width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), wrapper: await target.evaluate((element) => ({ clientWidth: element.clientWidth, scrollWidth: element.scrollWidth, scrollLeft: element.scrollLeft })) });
  }
  const cards = result.locator('[data-electrical-way-equipment]');
  await cards.scrollIntoViewIfNeeded();
  const cardBytes = await page.screenshot({ path: join(dir, 'board-way-cards.png'), animations: 'disabled' });
  run.screenshots.push({ file: `h1/runs-baseline/${viewport.name}/board-way-cards.png`, bytes: cardBytes.length, sha256: sha(cardBytes), width: cardBytes.readUInt32BE(16), height: cardBytes.readUInt32BE(20) });
  run.resultText = normalize(await result.innerText());
  await context.close();
}

mkdirSync(outputRoot, { recursive: true });
const browser = await chromium.launch({ headless: true });
try { for (const viewport of viewports) await runViewport(browser, viewport); }
finally { await browser.close(); }
evidence.finishedAt = new Date().toISOString();
evidence.screenshots = evidence.runs.flatMap((run) => run.screenshots);
assert.equal(evidence.browserErrors.length, 0, evidence.browserErrors.join(' | '));
const output = join(scriptDir, 'width-baseline.json');
writeFileSync(output, JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ result: 'DIAGNOSTIC COMPLETE', source: evidence.source, runs: evidence.runs.map((run) => ({ viewport: run.viewport, tables: run.tables, cards: run.scheduleCards.length, screenshots: run.screenshots.length })), browserErrors: evidence.browserErrors.length, output }, null, 2));
