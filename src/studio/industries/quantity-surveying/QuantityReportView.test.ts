import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { INDUSTRY_SOURCE_BINDING_SCHEMA, createIndustrySourceBinding, type IndustrySourceState } from '../sourceBinding.ts';
import type { QuantityForm } from './quantityForm.ts';
import { createEmptyQsWorksheetState } from './qsWorksheetState.ts';
import { emptyPriceBookLibrary } from '../../pricing/priceBooks.ts';
import type { QsPricingSource } from './qsPricingContext.ts';

const here = dirname(fileURLToPath(import.meta.url));
mkdirSync(resolve('node_modules/.cache'), { recursive: true });
const dir = mkdtempSync(resolve('node_modules/.cache/quantity-report-'));
// The worksheet panel imports the shared source-binding contract from the parent directory, so that
// module is transpiled too and its relative require is rewritten alongside the same-directory ones.
for (const name of ['classification.ts', 'quantityForm.ts', 'report.ts', 'qsReportFormatter.ts', 'qsItemBinding.ts', 'qsEntityHighlight.ts', 'qsMeasuredGeometryContext.ts', 'qsPricingContext.ts', 'qsWorksheetState.ts', 'qsRateBook.ts', 'qsDeltaComparison.ts', 'qsPackageExport.ts', 'QSCostPlanPackagePanel.tsx', 'QSWorksheet.tsx', 'QSItemBindingLedger.tsx', 'QSReportPanel.tsx', 'QuantityReportView.tsx', 'QuantityDraftPanel.tsx', '../sourceBinding.ts', '../draftStorage.ts', '../deliveryRecord.ts', '../../fencingStockContract.ts', '../../persistence/moduleIdbCache.ts', '../../pricing/quoteRecord.ts', '../../pricing/unitNormalization.ts', '../../pricing/procurement.ts', '../../pricing/priceBooks.ts', '../../tabular.ts', '../../architect/pdfFonts.ts', '../../architect/pdfText.ts', '../../architect/pdfCoverage.ts']) {
  const code = ts.transpileModule(readFileSync(join(here, name), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX }, fileName: name,
  }).outputText
    // CSS is verified in the browser; this harness executes real component markup.
    .replace(/require\("[^"\n]+\.css"\);?/g, '')
    .replace(/require\("((?:\.\.?\/)+[\w/-]+?)(?:\.tsx?)?"\)/g, (_match, dependency: string) => `require("./${basename(dependency)}.cjs")`);
  writeFileSync(join(dir, basename(name).replace(/\.tsx?$/, '.cjs')), code);
}
const require = createRequire(import.meta.url);
const { QuantityDraftPanel } = require(join(dir, 'QuantityDraftPanel.cjs')) as typeof import('./QuantityDraftPanel');
const { QsPricingContext } = require(join(dir, 'qsPricingContext.cjs')) as typeof import('./qsPricingContext');
after(() => rmSync(dir, { recursive: true, force: true }));
const form: QuantityForm = { hierarchyId: 'QA', hierarchyRevision: '1', calculated: true,
  nodes: [{ key: 'r', code: 'Building', label: 'Building work', parentKey: '' }, { key: 'w', code: 'Walls', label: 'Wall finishes', parentKey: 'r' }],
  items: [{ key: 'a', reference: 'Item A', quantity: '0.1', unit: 'm2', evidence: 'unverified', nodeKey: 'w' },
    { key: 'b', reference: 'Item B', quantity: '0.2', unit: 'm2', evidence: 'unverified', nodeKey: '' }] };
const render = (value: QuantityForm, disabled = false,
  source: IndustrySourceState = { projectId: 'p1', sourceRevision: null, calibrationId: null }) =>
  renderToStaticMarkup(React.createElement(QuantityDraftPanel, { value, disabled, source, onChange() {} }));

test('real worksheet renders separated report totals, item rows, filters and expandable hierarchy', () => {
  const html = render(form);
  assert.match(html, /Whole draft totals/); assert.match(html, /Shown item totals/);
  assert.match(html, /<td>0\.3<\/td><td>0\.1<\/td><td>0\.2<\/td>/);
  assert.match(html, /Show quantities<select/); assert.match(html, /Unassigned items/);
  assert.match(html, /Classification branch<select/);
  assert.match(html, /<details><summary>Explore classification hierarchy/);
  assert.match(html, /<details><summary>Building/); assert.match(html, /<details><summary>Walls/);
  assert.match(html, /Unavailable — manual entry/);
  assert.equal((html.match(/<th scope="row">Item [AB]<\/th>/g) ?? []).length, 2, 'actual report item rows are not duplicated by ancestors');
});

test('stale or invalid form never exposes a downloadable result', () => {
  assert.doesNotMatch(render({ ...form, calculated: false }), /Download shown item rows/);
  assert.doesNotMatch(render({ ...form, items: [{ ...form.items[0], quantity: 'bad' }] }), /Download shown item rows/);
});

test('locked worksheet cannot download while host writes are unavailable', () => {
  assert.match(render(form, true), /<button type="button" disabled="">Download shown item rows \(CSV\)<\/button>/);
});

// --- QS-03: the source binding block ---

const SHA = 'a'.repeat(64);
const SOURCE: IndustrySourceState = { projectId: 'p1', sourceRevision: { id: 'rev-1', sha256: SHA }, calibrationId: 'cal-1' };
const BINDING = createIndustrySourceBinding({ schema: INDUSTRY_SOURCE_BINDING_SCHEMA, projectId: 'p1',
  sourceRevisionId: 'rev-1', sha256: SHA, sourceName: 'rev-1', locator: { kind: 'page', pageIndex: 2 },
  calibrationId: 'cal-1', units: 'm', evidenceClass: 'traced', reference: 'Sheet A-201 north plane', boundAt: '2026-09-16T02:00:00.000Z' });

test('a project with no current source revision disables binding with a readable explanation', () => {
  const html = render(form, false, { projectId: 'p1', sourceRevision: null, calibrationId: null });
  assert.match(html, /Source binding/);
  assert.match(html, /No project source revision is available to bind to/);
  assert.match(html, /<button type="button" disabled="">Bind to current project source<\/button>/);
});

test('an unbound worksheet shows explicit, unpopulated binding inputs from the live source', () => {
  const html = render(form, false, SOURCE);
  assert.match(html, /Source page index \(0-based\)<input inputMode="numeric" maxLength="12" value=""/);
  assert.match(html, /Choose length unit/);
  assert.match(html, /Choose evidence class/);
  assert.match(html, /<button type="button">Bind to current project source<\/button>/);
  assert.match(html, /Not bound to a project source/);
});

test('a bound worksheet shows its reference, evidence, source and current status', () => {
  const html = render({ ...form, binding: BINDING }, false, SOURCE);
  assert.match(html, /Reference: Sheet A-201 north plane/);
  assert.match(html, /Evidence class: traced/);
  assert.match(html, /Source-derived traced evidence/);
  assert.match(html, /Bound to the current source revision/);
  assert.match(html, /<button type="button">Clear binding<\/button>/);
});

test('a stale binding withholds the report and names the reason instead of showing totals', () => {
  const html = render({ ...form, binding: BINDING }, false, { projectId: 'p1', sourceRevision: null, calibrationId: null });
  assert.match(html, /Classification report withheld/);
  assert.match(html, /no longer in the project/);
  assert.doesNotMatch(html, /Download shown item rows/);
  assert.doesNotMatch(html, /Whole draft totals/);
});

test('an unbound worksheet still presents its unverified report exactly as before', () => {
  const html = render(form, false, SOURCE);
  assert.match(html, /Whole draft totals/);
  assert.match(html, /Draft classification · Not for verified quotes/);
});

function renderPricing(value: QuantityForm, pricing: QsPricingSource, disabled = false) {
  return renderToStaticMarkup(React.createElement(QsPricingContext.Provider, { value: pricing },
    React.createElement(QuantityDraftPanel, { value, disabled, source: SOURCE, onChange() {} })));
}
const PRICING_SOURCE: QsPricingSource = { projectId: 'p1', library: emptyPriceBookLibrary('p1'), loading: false, error: null, sourceReady: true };

test('SC11 package panel is mounted inside the real measured worksheet and shares source/storage locks', () => {
  for (const disabled of [false, true]) {
    const html = renderPricing(form, PRICING_SOURCE, disabled);
    assert.equal((html.match(/aria-label="Cost plan package"/g) ?? []).length, 1);
    assert.ok(html.indexOf('data-testid="qs-cost-worksheet"') < html.indexOf('aria-label="Cost plan package"'));
    assert.match(html, /Cost plan title/); assert.match(html, /Reopen and inspect/);
    assert.match(html, /type="file"[^>]+disabled=""/, 'source hashing is pending in SSR; no import can bypass it');
    assert.match(html, /Draft quantities remain draft/);
  }
  assert.doesNotMatch(renderPricing(form, { ...PRICING_SOURCE, projectId: 'other-project' }), /aria-label="Cost plan package"/);
});

test('SC10 real quantity panel mounts supplier-backed cost controls and withholds unbound pricing', () => {
  const html = renderPricing(form, PRICING_SOURCE);
  assert.match(html, /data-testid="qs-cost-worksheet"/);
  assert.match(html, /Material supplier book/);
  assert.match(html, /Save an explicit supplier rate definition for this row/);
  assert.doesNotMatch(html, /data-testid="qs-cost-base-total"/);
  assert.match(html, /Checking source geometry/);
  assert.match(html, /<fieldset disabled="" class="qs-cost-section">/);
});
test('SC10 source loading keeps cost changes disabled while exposing the reason', () => {
  const html = renderPricing(form, { ...PRICING_SOURCE, sourceReady: false });
  assert.match(html, /Cost changes remain disabled/);
  assert.match(html, /aria-label="Quantity cost pricing" aria-disabled="true"/);
  assert.match(html, /disabled="">Save immutable cost revision 1/);
});
test('SC10 unreadable or loading price books never mount recovered-empty supplier pricing', () => {
  const blocked = renderPricing(form, { ...PRICING_SOURCE, library: null, error: 'Saved supplier bytes failed validation.' });
  assert.match(blocked, /role="alert">Saved supplier bytes failed validation/);
  assert.doesNotMatch(blocked, /data-testid="qs-cost-worksheet"/);
  const loading = renderPricing(form, { ...PRICING_SOURCE, library: null, loading: true });
  assert.match(loading, /Loading this project&#x27;s supplier library/);
  assert.doesNotMatch(loading, /data-testid="qs-cost-worksheet"/);
});
test('SC10 project switches cannot expose prior-project cost controls or saved choices', () => {
  const oldContext = renderPricing(form, { ...PRICING_SOURCE, projectId: 'other-project', library: emptyPriceBookLibrary('other-project') });
  assert.match(oldContext, /current project is not connected/); assert.doesNotMatch(oldContext, /data-testid="qs-cost-worksheet"/);
  const oldForm = renderPricing({ ...form, pricing: createEmptyQsWorksheetState('other-project') }, PRICING_SOURCE);
  assert.match(oldForm, /Saved cost choices belong to another project/); assert.doesNotMatch(oldForm, /data-testid="qs-cost-worksheet"/);
});
test('SC10 host storage errors keep mounted cost mutations disabled', () => {
  const html = renderPricing({ ...form, pricing: createEmptyQsWorksheetState('p1') }, PRICING_SOURCE, true);
  assert.match(html, /<fieldset disabled="" class="qs-cost-section">/);
  assert.match(html, /disabled="">Save immutable cost revision 1/);
});

test('SC10 measured-copy action is distinct from bind-only and disabled before current geometry is ready', () => {
  const value: QuantityForm = { ...form, items: form.items.map((item, index) => index ? item : { ...item,
    entityBinding: { format: 'xray.qs-item-binding/v1', itemId: item.reference, projectId: SOURCE.projectId,
      entityId: 'measured-run', entityType: 'wall-run', measuredQuantity: '5.999999930955706', unit: 'm',
      entityGeometrySha256: 'b'.repeat(64), sourceSha256: SHA, calibrationId: 'cal-1',
      boundAt: '2026-09-19T04:00:00.000Z', boundBy: 'Estimator' } }) };
  for (const pricing of [PRICING_SOURCE, { ...PRICING_SOURCE, sourceReady: false }, { ...PRICING_SOURCE, projectId: 'old-project' }]) {
    const html = renderPricing(value, pricing);
    assert.match(html, /<button type="button">Rebind current geometry<\/button>/, 'existing action keeps bind-only semantics');
    assert.match(html, /<button type="button" disabled="">Use measured quantity and rebind<\/button>/);
    assert.match(html, /maxLength="80" value="0.1"/, 'mounting never copies measurement implicitly');
  }
  assert.doesNotMatch(renderPricing(form, PRICING_SOURCE), /Use measured quantity and rebind/, 'unbound rows must first choose an entity');
});

// T-15 (2026-10-30): a classification that takeoff items use cannot be removed from the worksheet; the row says which items and where
// to reclassify them. Without the host's list, or for a node no takeoff item uses, Remove behaves as before.
test('T-15: Remove is refused for a classification that takeoff items use, and the row says which items', () => {
  const withFloor: QuantityForm = { ...form, nodes: [...form.nodes, { key: 'f', code: 'Floor', label: 'Floor finishes', parentKey: '' }] };
  const removeFloor = /<button type="button" aria-label="Remove classification 3"([^>]*)>/;
  const free = render(withFloor).match(removeFloor)?.[1] ?? '';
  assert.doesNotMatch(free, /disabled/, 'no takeoff item uses it: it can be removed');
  const used = renderToStaticMarkup(React.createElement(QuantityDraftPanel, { value: withFloor, disabled: false, source: { projectId: 'p1', sourceRevision: null, calibrationId: null }, onChange() {},
    classificationInUse: new Map([['f', ['Floor slab', 'Screed']]]) }));
  assert.match(used.match(removeFloor)?.[1] ?? '', /disabled=""/, 'two takeoff items use it: Remove is disabled');
  assert.match(used, /<p class="industry-note" data-classification-in-use="f">Takeoff items Floor slab and Screed use this classification\. Reclassify them in Takeoff &gt; Takeoff items before removing it\.<\/p>/);
  const one = renderToStaticMarkup(React.createElement(QuantityDraftPanel, { value: withFloor, disabled: false, source: { projectId: 'p1', sourceRevision: null, calibrationId: null }, onChange() {},
    classificationInUse: new Map([['f', ['Floor slab']]]) }));
  assert.match(one, /Takeoff item Floor slab uses this classification\. Reclassify it in Takeoff &gt; Takeoff items before removing it\./);
  assert.doesNotMatch(render(withFloor), /data-classification-in-use/, "nothing is said without the host's list");
});
