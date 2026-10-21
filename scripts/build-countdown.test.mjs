import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rows, replaceBlock, STATES } from './build-countdown-lib.mjs';

const row = (id, state, ticked = false) =>
  `- [${ticked ? 'x' : ' '}] **${id} Title** — Acceptance. State: ${state} (note).`;

test('parses category and state from ticked, unticked and two-letter rows only', () => {
  const text = [
    '# Heading', row('A-01', 'gap'), row('D-14', 'verified', true), row('SO-03', 'partial'),
    '- plain bullet State: verified', `  ${row('B-02', 'gap')}`,
  ].join('\n');
  assert.deepEqual(rows(text), [
    { category: 'A', state: 'gap' }, { category: 'D', state: 'verified' }, { category: 'SO', state: 'partial' },
  ]);
});

test('every known state parses and an unknown state is refused', () => {
  assert.deepEqual(rows(STATES.map((s, i) => row(`Q-${i + 1}`, s)).join('\n')).map(r => r.state), STATES);
  assert.throws(() => rows(row('C-01', 'done')), /Unknown register state "done"/);
});

test('the live register parses to 375 rows', () => {
  assert.equal(rows(readFileSync(new URL('../PROFESSIONAL-A-Z-CHECKLIST.md', import.meta.url), 'utf8')).length, 375);
});

test('replaceBlock swaps only the marked block, is idempotent, and refuses a missing marker', () => {
  const doc = 'before\n<!-- countdown:start -->\nold\nlines\n<!-- countdown:end -->\nafter\n';
  const once = replaceBlock(doc, 'new');
  assert.equal(once, 'before\n<!-- countdown:start -->\nnew\n<!-- countdown:end -->\nafter\n');
  assert.equal(replaceBlock(once, 'new'), once);
  assert.equal(replaceBlock(doc.replaceAll('\n', '\r\n'), 'new').startsWith('before\r\n<!-- countdown:start -->\nnew\n<!-- countdown:end -->\r\nafter'), true);
  assert.throws(() => replaceBlock('no markers', 'x'), /no countdown markers/);
});
