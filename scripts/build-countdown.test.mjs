import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rows, replaceBlock, STATES, countdown, baselineVerified, etaDays, etaDate, CHECKLIST } from './build-countdown-lib.mjs';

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

test('countdown splits rows into pools and derives the rate from the baseline', () => {
  const list = ['verified', 'verified', 'partial', 'not-assessed', 'gap', 'planned', 'failed', 'dependency-blocked', 'in-progress']
    .map(state => ({ category: 'A', state }));
  const c = countdown(list, 0);
  assert.deepEqual({ ...c }, {
    total: 9, verified: 2, proofPool: 2, buildPool: 3, blocked: 1, inProgress: 1, remaining: 7, closedInWindow: 2, perDay: 2 / 7,
  });
  assert.equal(countdown(list, null).perDay, null);
});

test('eta is unknown for a missing, zero or negative rate and dated otherwise', () => {
  assert.equal(etaDays(10, null), Infinity);
  assert.equal(etaDays(10, 0), Infinity);
  assert.equal(etaDays(10, -1), Infinity);
  assert.equal(etaDays(10, 2), 5);
  assert.equal(etaDate(Infinity), null);
  assert.equal(etaDate(5, Date.UTC(2026, 9, 22)), '2026-10-27');
});

test('baselineVerified counts verified rows at the commit before the window, or null without one', () => {
  const calls = [];
  const git = (...args) => {
    calls.push(args);
    return args[0] === 'rev-list' ? 'abc123\n' : [row('A-01', 'verified', true), row('A-02', 'gap')].join('\n');
  };
  assert.equal(baselineVerified(git, Date.UTC(2026, 9, 22)), 1);
  assert.deepEqual(calls[0], ['rev-list', '-1', '--before=2026-10-15T00:00:00.000Z', 'HEAD', '--', CHECKLIST]);
  assert.deepEqual(calls[1], ['show', `abc123:${CHECKLIST}`]);
  assert.equal(baselineVerified(() => ''), null);
});

test('replaceBlock swaps only the marked block, is idempotent, and refuses a missing marker', () => {
  const doc = 'before\n<!-- countdown:start -->\nold\nlines\n<!-- countdown:end -->\nafter\n';
  const once = replaceBlock(doc, 'new');
  assert.equal(once, 'before\n<!-- countdown:start -->\nnew\n<!-- countdown:end -->\nafter\n');
  assert.equal(replaceBlock(once, 'new'), once);
  assert.equal(replaceBlock(doc.replaceAll('\n', '\r\n'), 'new').startsWith('before\r\n<!-- countdown:start -->\nnew\n<!-- countdown:end -->\r\nafter'), true);
  assert.throws(() => replaceBlock('no markers', 'x'), /no countdown markers/);
});
