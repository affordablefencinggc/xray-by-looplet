// U-11 re-proof copy (w-services, 2026-10-29): the only change is that CSV quantity columns are looked up by their new names, which carry the unit
// ("Quantity (m or m2 or ea per Unit)" and the like). The values and every other assertion are unchanged.
// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-reprove-T-13/browser/live-download-and-reopen.mjs. Outputs go to this package. Nothing else changed.
// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-18-audit-to-az/evidence-sc-04d-takeoff-csv/live-download/live-download-and-reopen.mjs. Changes: output folder, viewport and app URL come from OUT, VW/VH and BASE; installed Chrome instead of Edge. Nothing else changed.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import * as XLSX from 'xlsx';

const root = resolve(process.env.OUT);
mkdirSync(root, { recursive: true });
const csvPath = resolve(root, 'takeoff-evidence.csv');
const reportPath = resolve(root, 'spreadsheet-reopen-report.json');
const errors = [];
const checkout = {
  branch: execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim(),
  head: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
};
const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><path d="M10 10L90 10"/></svg>');
const sha256 = createHash('sha256').update(svg).digest('hex');
const browser = await chromium.launch({ headless: true, channel: "chrome" });
const context = await browser.newContext({ acceptDownloads: true, viewport: { width: Number(process.env.VW), height: Number(process.env.VH) } });
const page = await context.newPage();
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
try {
  const response = await page.goto(process.env.BASE, { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'The live X-Ray app root should load');
  await page.waitForFunction(() => document.querySelector('.workbench')?.dataset.hydrationStatus === 'ready');
  const fixture = await page.evaluate(async ({ sha256, bytes }) => {
    const [{ useStudio }, { createDefaultJob }, { createUnverifiedCalibration }] = await Promise.all([
      import('/src/studio/store.ts'),
      import('/src/studio/domain.ts'),
      import('/src/studio/calibration.ts'),
    ]);
    const timestamp = '2026-10-19T00:00:00.000Z';
    const base = createDefaultJob(timestamp);
    const projectId = 'project-synthetic-sc04d-export';
    const documentId = 'document-synthetic-sc04d-export';
    const documentName = 'Synthetic-A101-P1.svg';
    const job = {
      ...base,
      id: projectId,
      name: 'Synthetic takeoff export fixture',
      revision: 1,
      updatedAt: timestamp,
      documents: [{ id: documentId, name: documentName, kind: 'svg', importedAt: timestamp, pageCount: 1, sha256, source: 'web' }],
      activeDocumentId: documentId,
      calibrations: [{ ...createUnverifiedCalibration(0), coordinateSpace: 'source-page-v1' }],
      runs: [], gates: [], photos: [], annotations: [], takeoffItems: [], takeoffAssignments: [],
    };
    useStudio.setState({
      job,
      pane: 'measure',
      sheet: 0,
      currentCalibration: job.calibrations[0],
      scaleM: 1,
      pending: [],
      markups: [],
      tool: 'none',
      selectedRunId: null,
      persistenceHydrated: true,
      hydrationStatus: 'ready',
      persistenceRecoveryBlocked: false,
      projectWriteStale: false,
      activePlanProjectId: projectId,
      activePlanBinary: { documentId, name: documentName, kind: 'svg', mimeType: 'image/svg+xml', sizeBytes: bytes.length, sha256, bytes },
      assetReadiness: { document: { state: 'ready', message: null }, photos: {} },
    });
    useStudio.getState().ingestCalibrationCandidate({
      id: 'synthetic-declared-scale',
      source: 'declared',
      metresPerUnit: 0.5,
      confidence: 1,
      provenance: { method: 'Synthetic live export acceptance fixture', evidence: 'Deterministic test drawing scale only.', documentId, sourceSha256: sha256 },
    });
    useStudio.getState().resolveCalibrationCandidate('synthetic-declared-scale');
    useStudio.getState().lockCurrentCalibration('synthetic-declared-scale');
    const itemId = useStudio.getState().addTakeoffItem({ name: 'Synthetic boundary', kind: 'length', wastePercent: 5 });
    if (!itemId) throw new Error('Could not add the synthetic takeoff item.');
    useStudio.getState().setTool('length');
    useStudio.setState({ pending: [{ x: 10, y: 20 }, { x: 30, y: 20 }] });
    useStudio.getState().commitPending();
    const afterRun = useStudio.getState();
    const run = afterRun.job.runs[0];
    if (!run) throw new Error(`Synthetic measurement failed: ${afterRun.traceError ?? afterRun.calibrationError ?? 'no run created'}`);
    if (!useStudio.getState().assignTakeoffItem('run', run.id, itemId)) throw new Error(useStudio.getState().takeoffItemError ?? 'Could not assign synthetic measurement.');
    useStudio.getState().setPane('measure');
    return { projectId, documentId, sha256, itemId, runId: run.id, runLabel: run.label, pane: useStudio.getState().pane, quantityM: useStudio.getState().job.runs[0].netLengthM };
  }, { sha256, bytes: [...svg] });
  assert.equal(fixture.quantityM, 10, 'The locked synthetic scale should produce 10 m');
  const downloadButton = page.getByRole('button', { name: 'Download evidence CSV', exact: true });
  await downloadButton.waitFor({ state: 'visible' });
  assert.equal(await downloadButton.isDisabled(), false, 'Evidence export should be enabled');
  const downloadPromise = page.waitForEvent('download');
  await downloadButton.click();
  const download = await downloadPromise;
  assert.equal(download.suggestedFilename(), 'takeoff-evidence.csv');
  await download.saveAs(csvPath);
  const rawCsv = readFileSync(csvPath, 'utf8');
  assert.ok(rawCsv.includes('Synthetic boundary'), 'Export should include the synthetic assigned item');
  assert.ok(rawCsv.includes('Run 01'), 'Export should include the measurement detail');
  assert.ok(rawCsv.includes('Active drawing'), 'Export should use the neutral drawing label');
  assert.ok(!rawCsv.includes('Synthetic-A101-P1.svg'), 'Export must not include the original source filename');
  assert.ok(!rawCsv.includes(fixture.sha256), 'Export must not include the source checksum');
  const workbook = XLSX.read(readFileSync(csvPath), { type: 'buffer', raw: false });
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1, raw: false });
  assert.equal(workbook.SheetNames.length, 1, 'CSV should reopen as one spreadsheet sheet');
  const header = rows[0];
  const col = name => header.indexOf(name);
  assert.ok(col('Record type') >= 0 && col('Quantity (m or m2 or ea per Unit)') >= 0 && col('Unit') >= 0, 'Reopened worksheet should retain required evidence columns');
  const total = rows.find(row => row[col('Record type')] === 'item-total' && row[col('Item')] === 'Synthetic boundary');
  const detail = rows.find(row => row[col('Record type')] === 'measurement' && row[col('Measurement')] === fixture.runLabel);
  assert.ok(total, 'Spreadsheet should contain the synthetic item total');
  assert.ok(detail, 'Spreadsheet should contain the individual synthetic measurement');
  assert.equal(Number(total[col('Quantity (m or m2 or ea per Unit)')]), 10);
  assert.equal(total[col('Unit')], 'm');
  assert.equal(Number(detail[col('Quantity (m or m2 or ea per Unit)')]), 10);
  assert.equal(detail[col('Unit')], 'm');
  assert.equal(total[col('Related part status')], 'not applicable');
  assert.equal(detail[col('Related part status')], 'no verified model-part association');
  assert.ok(errors.length === 0, `Browser errors: ${errors.join(' | ')}`);
  const report = {
    result: 'PASS',
    completedAtUtc: new Date().toISOString(),
    route: process.env.BASE,
    checkout,
    fixtureName: 'Synthetic-A101-P1.svg',
    sourceData: 'synthetic only',
    interaction: 'Visible Download evidence CSV button clicked and browser download saved.',
    download: { filename: download.suggestedFilename(), bytes: readFileSync(csvPath).length, sha256: createHash('sha256').update(readFileSync(csvPath)).digest('hex') },
    reopenedWith: 'SheetJS XLSX parser',
    rows: { count: rows.length - 1, itemTotalQuantityM: Number(total[col('Quantity (m or m2 or ea per Unit)')]), detailQuantityM: Number(detail[col('Quantity (m or m2 or ea per Unit)')]), itemUnit: total[col('Unit')], detailUnit: detail[col('Unit')], sourceFilenameOmitted: true, sourceSha256Omitted: true, modelPartAssociation: 'explicitly unavailable' },
    syntheticIdentity: { projectId: fixture.projectId, documentId: fixture.documentId, sha256: fixture.sha256, itemId: fixture.itemId, runId: fixture.runId },
    browserErrors: errors,
    screenshots: 'Not applicable to a CSV download; this proof covers the visible download interaction and spreadsheet reopen.'
  };
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} finally {
  await context.close();
  await browser.close();
}
