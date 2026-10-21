import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { readAssessment } from './assessment.mjs';
import { categories } from './catalogue.mjs';
import { assertTraceable, rowPaths, rowsWithoutEvidence, unresolvedPaths } from './evidence-paths.mjs';

const root = resolve(import.meta.dirname, '../..');
const checklist = readFileSync(resolve(root, 'PROFESSIONAL-A-Z-CHECKLIST.md'), 'utf8');
const ids = categories.flatMap(category => category.items.map(item => item.id));
const reviewed = readAssessment(checklist, ids);
const rows = reviewed.rows;

test('every path a register row names resolves on disk', () => {
  const missing = unresolvedPaths(root, rows);
  assert.deepEqual(missing, [], `unresolved register paths: ${missing.map(entry => `${entry.id}: ${entry.path}`).join('; ')}`);
});

test('every checked register row names both code and evidence', () => {
  const incomplete = rowsWithoutEvidence(rows);
  assert.deepEqual(incomplete, []);
  const checked = [...rows.entries()].filter(([, row]) => row.checked);
  assert.ok(checked.length > 0);
  for (const [id, row] of checked) {
    const { code, evidence } = rowPaths(row);
    assert.ok(code.length, `${id} names no code`);
    assert.ok(evidence.length, `${id} names no evidence`);
  }
});

test('the gate passes a complete register and fails closed on a missing path', () => {
  const complete = new Map([['QA-01', { checked: true, code: ['planning/professional-coverage/evidence-paths.mjs'], evidence: ['proof/growth/2026-10-21-q01-traceability/steps/QA-absent-proof.md'] }]]);
  assert.throws(() => assertTraceable(root, complete), /unresolved path/);
  const resolved = new Map([['QA-01', { checked: true, code: ['planning/professional-coverage/evidence-paths.mjs'], evidence: ['planning/professional-coverage/validation.json'] }]]);
  assert.equal(assertTraceable(root, resolved).rows, 1);
});

test('the gate fails closed when a checked row names no evidence', () => {
  const rowsWithoutProof = new Map([['QA-02', { checked: true, code: ['planning/professional-coverage/evidence-paths.mjs'], evidence: [] }]]);
  assert.throws(() => assertTraceable(root, rowsWithoutProof), /checked rows without code or proof: QA-02/);
});

test('the gate fails closed when a checked row names an untracked path', () => {
  const rows = new Map([['QA-03', { checked: true, code: ['planning/professional-coverage/evidence-paths.mjs'], evidence: ['planning/professional-coverage/validation.json'] }]]);
  assert.throws(() => assertTraceable(root, rows, { isTracked: () => false }), /untracked path/);
  assert.equal(assertTraceable(root, rows, { isTracked: () => true }).rows, 1);
});
