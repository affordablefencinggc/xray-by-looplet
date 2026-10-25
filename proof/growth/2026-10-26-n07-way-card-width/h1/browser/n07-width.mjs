import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const browserDir = import.meta.dirname;
const packageDir = resolve(browserDir, '../..');
const repoRoot = resolve(packageDir, '../../..');
const red = process.argv.includes('--expect-red');
const baseUrl = process.argv.find((arg) => arg.startsWith('http')) ?? 'http://127.0.0.1:8101/';
const viewports = [
  { name: 'desktop-1280x800', width: 1280, height: 800 },
  { name: 'tablet-834x1112', width: 834, height: 1112 },
];
const runtimeFiles = [
  'src/studio/industries/electrical/ElectricalDraftResult.tsx',
  'src/studio/industries/industryDrafts.css',
];
const fileSha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const git = (args) => { try { return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', timeout: 20000 }).trim(); } catch { return null; } };
const stressCircuit = 'SYNTH-CIRCUIT-IDENTIFIER-THAT-EXCEEDS-NORMAL-WIDTH-0123456789';
const fileDigests = Object.fromEntries(runtimeFiles.map((file) => [file, fileSha(readFileSync(join(repoRoot, file)))]));
const evidence = {
  schema: 'xray.electrical.n07-way-card-width/v1',
  mode: red ? 'expect-red' : 'green',
  baseUrl,
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  source: {
    branch: git(['branch', '--show-current']),
    checkoutCommit: git(['rev-parse', 'HEAD']),
    runtimeFileSha256: fileDigests,
  },
  input: 'Synthetic electrical inputs only. Long circuit identifier is a layout stress value; the equipment rating source says SYNTHETIC TEST TABLE - not a standard.',
  runs: [],
  browserErrors: [],
};
const normalize = (value) => value.replace(/\s+/g, ' ').trim();

async function journey(browser, viewport) {
  const folder = join(packageDir, 'h1', red ? 'runs-red' : 'runs-green', viewport.name);
  mkdirSync(folder, { recursive: true });
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const run = { viewport, checks: [], captures: [], layout: null };
  evidence.runs.push(run);
  page.on('console', (message) => { if (message.type() === 'error') evidence.browserErrors.push(`console[${viewport.name}]: ${message.text()}`); });
  page.on('response', (response) => { if (response.status() >= 400) evidence.browserErrors.push(`response[${viewport.name}]: ${response.status()} ${response.url()}`); });
  page.on('pageerror', (error) => evidence.browserErrors.push(`page[${viewport.name}]: ${error.message}`));
  const click = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); };
  const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.fill(value); };
  const capture = async (target, filename, label) => {
    await target.evaluate((element) => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
    const bytes = await page.screenshot({ path: join(folder, filename), animations: 'disabled' });
    assert.ok(bytes.length > 24 && bytes[0] === 0x89 && bytes.toString('ascii', 1, 4) === 'PNG');
    run.captures.push({ file: `h1/${red ? 'runs-red' : 'runs-green'}/${viewport.name}/${filename}`, label, bytes: bytes.length, sha256: fileSha(bytes), width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) });
  };

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForSelector('.workbench[data-hydration-status="ready"]', { timeout: 60000 });
  await page.getByLabel('Main workflow').getByRole('button', { name: 'Estimate', exact: true }).click();
  const workbench = page.locator('.industry-workbench');
  await workbench.waitFor();
  if (!(await workbench.evaluate((element) => element.hasAttribute('open'))) ) await click(workbench.locator(':scope > summary'));
  await workbench.getByLabel('Industry worksheet', { exact: true }).selectOption('electrical');
  const form = workbench.locator('form[data-electrical-worksheet="true"]');
  await form.waitFor();

  const voltageRun = form.locator('fieldset:has(> legend:text-is("Run 1"))');
  await fill(voltageRun.getByLabel('Circuit', { exact: true }), stressCircuit);
  for (const [label, value] of [
    ['Nominal voltage (V)', '230'],
    ['Load current (A)', '20'],
    ['Route length (m)', '25'],
    ['Cable drop (mV per amp per metre)', '11'],
    ['Allowed drop (% of nominal)', '5'],
  ]) {
    await fill(voltageRun.getByLabel(label, { exact: true }), value);
    await fill(voltageRun.getByLabel(label + ' source reference', { exact: true }), 'SYNTHETIC WORKSHEET INPUT');
  }

  const boardBox = form.locator('[data-board-import]');
  await fill(boardBox.getByLabel('Boards CSV (paste)', { exact: true }), 'board,total ways\nDB-1,6');
  await click(boardBox.getByRole('button', { name: 'Import boards', exact: true }));
  assert.equal(await boardBox.locator('[data-board-import-status]').getAttribute('data-board-import-status'), 'imported');
  const loadBox = form.locator('[data-load-schedule-import]');
  await fill(loadBox.getByLabel('Circuit loads CSV (paste)', { exact: true }), [
    'circuit,board,way,load kw,diversity,circuit phase,way phase,device,rating a,rating source,revision',
    `${stressCircuit},DB-1,1,9,,L1,L1,CB-SYN-1,37,SYNTHETIC TEST TABLE - not a standard,SYNTH-REV-A`,
    'C2,DB-1,2,3,,L2,L2,,,,',
    'C3,DB-1,3,6,,L3,L3,,,,',
  ].join('\n'));
  await click(loadBox.getByRole('button', { name: 'Import circuit loads', exact: true }));
  assert.equal(await loadBox.locator('[data-load-import-status]').getAttribute('data-load-import-status'), 'imported');
  await click(form.getByRole('button', { name: 'Calculate electrical draft', exact: true }));

  const result = form.locator('[data-electrical-result="true"]');
  const table = result.locator("[data-electrical-section='voltage-drop'] table");
  await table.waitFor();
  const wrapper = table.locator('xpath=..');
  const measurements = await page.evaluate(() => {
    const tableElement = document.querySelector("[data-electrical-section='voltage-drop'] table");
    const wrapperElement = tableElement?.closest('.industry-table-wrap');
    const row = tableElement?.querySelector('tbody tr');
    return {
      viewportWidth: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      wrapperClientWidth: wrapperElement?.clientWidth ?? 0,
      wrapperScrollWidth: wrapperElement?.scrollWidth ?? 0,
      wrapperTabIndex: wrapperElement?.getAttribute('tabindex'),
      wrapperRole: wrapperElement?.getAttribute('role'),
      wrapperLabel: wrapperElement?.getAttribute('aria-label'),
      guidance: wrapperElement?.querySelector('.industry-note')?.innerText ?? '',
      tableWidth: Math.round(tableElement?.getBoundingClientRect().width ?? 0),
      tableMinWidth: getComputedStyle(tableElement).minWidth,
      tableLayout: getComputedStyle(tableElement).tableLayout,
      columns: Array.from(tableElement?.querySelectorAll('thead th') ?? []).map((cell) => ({ label: cell.innerText, width: Math.round(cell.getBoundingClientRect().width) })),
      firstRow: row ? Array.from(row.children).map((cell) => ({ text: cell.innerText, width: Math.round(cell.getBoundingClientRect().width), scrollWidth: cell.scrollWidth, clientWidth: cell.clientWidth })) : [],
    };
  });
  run.layout = measurements;
  const cardMetrics = await result.locator('[data-electrical-way-equipment] .electrical-schedule-card').evaluateAll((cards) => cards.map((card) => ({ width: card.clientWidth, scrollWidth: card.scrollWidth, title: card.querySelector('h4')?.innerText ?? '' })));
  const boardText = normalize(await result.locator('[data-electrical-board-ways]').innerText());
  const equipmentText = normalize(await result.locator('[data-electrical-way-equipment]').innerText());
  assert.ok(boardText.includes('Board DB-1') && boardText.includes('Spare way numbers 4, 5, 6'), boardText);
  assert.ok(equipmentText.includes(stressCircuit) && equipmentText.includes('SYNTHETIC TEST TABLE - not a standard') && equipmentText.includes('SYNTH-REV-A'), equipmentText);
  assert.ok(cardMetrics.length >= 3 && cardMetrics.every((card) => card.scrollWidth <= card.width + 1), JSON.stringify(cardMetrics));
  assert.ok(measurements.documentWidth <= measurements.viewportWidth, JSON.stringify(measurements));
  run.checks.push({ id: 'board-way-and-equipment-details-readable-in-cards', pass: true, cardCount: cardMetrics.length, boardSummary: boardText, equipmentSummary: equipmentText.slice(0, 340), cardMetrics });
  run.checks.push({ id: 'no-page-width-horizontal-overflow', pass: true, viewportWidth: measurements.viewportWidth, documentWidth: measurements.documentWidth });

  const narrowColumns = measurements.columns.filter((column) => column.width < 100);
  if (red) {
    assert.ok(measurements.tableWidth < 640 || narrowColumns.length > 0, 'baseline should have collapsed columns: ' + JSON.stringify(measurements));
    assert.notEqual(measurements.wrapperRole, 'region');
    assert.equal(measurements.wrapperTabIndex, null);
    run.checks.push({ id: 'expected-red-narrow-table-columns', pass: true, tableWidth: measurements.tableWidth, narrowColumns, guidance: measurements.guidance });
    await capture(table, '01-table-columns-collapsed.png', 'Baseline result table compresses its columns inside the narrow result panel');
  } else {
    assert.ok(measurements.tableWidth >= 640, 'table has a 640 px minimum: ' + JSON.stringify(measurements));
    assert.ok(measurements.columns.every((column) => column.width >= 100), 'every table column remains readable: ' + JSON.stringify(measurements));
    assert.equal(measurements.tableLayout, 'fixed');
    assert.equal(measurements.wrapperRole, 'region');
    assert.equal(measurements.wrapperTabIndex, '0');
    assert.ok(measurements.wrapperLabel?.length > 0);
    assert.match(measurements.guidance, /Scroll sideways to read every voltage-drop column/);
    assert.equal(measurements.documentWidth <= measurements.viewportWidth, true);
    if (viewport.name === 'desktop-1280x800') assert.ok(measurements.wrapperScrollWidth > measurements.wrapperClientWidth, JSON.stringify(measurements));
    else assert.ok(measurements.tableWidth <= measurements.wrapperClientWidth + 1, JSON.stringify(measurements));
    run.checks.push({ id: 'voltage-table-columns-stay-readable-with-labelled-scroller', pass: true, tableWidth: measurements.tableWidth, columns: measurements.columns, wrapperClientWidth: measurements.wrapperClientWidth, wrapperScrollWidth: measurements.wrapperScrollWidth });
    const left = await wrapper.evaluate((element) => { element.scrollLeft = 0; return element.scrollLeft; });
    assert.equal(left, 0);
    await capture(table, '01-voltage-table-left.png', 'Table headings and the long synthetic circuit identifier at the left edge');
    if (viewport.name === 'desktop-1280x800') {
      const right = await wrapper.evaluate((element) => { element.scrollLeft = element.scrollWidth - element.clientWidth; return element.scrollLeft; });
      assert.ok(right > 0);
      await capture(table, '02-voltage-table-right.png', 'The scroller reaches the final voltage-drop columns');
    }
  }
  const wayCards = result.locator('[data-electrical-way-equipment] .electrical-schedule-card').first();
  await capture(wayCards, '03-way-equipment-card.png', 'The way equipment card retains its phase, equipment, rating source, revision and row source');
  await context.close();
}

const browser = await chromium.launch({ headless: true });
try { for (const viewport of viewports) await journey(browser, viewport); }
finally { await browser.close(); }
evidence.finishedAt = new Date().toISOString();
evidence.captures = evidence.runs.flatMap((run) => run.captures);
assert.equal(evidence.browserErrors.length, 0, evidence.browserErrors.join(' | '));
evidence.result = red ? 'EXPECTED RED: result-table columns collapse at the compact panel width' : 'PASS';
const output = join(browserDir, red ? 'N-07-width-red.json' : 'N-07-width-green.json');
writeFileSync(output, JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ result: evidence.result, source: evidence.source, runs: evidence.runs.map((run) => ({ viewport: run.viewport.name, checks: run.checks.length, tableWidth: run.layout.tableWidth, columns: run.layout.columns.map((column) => column.width), captures: run.captures.length })), browserErrors: evidence.browserErrors.length, output }, null, 2));
