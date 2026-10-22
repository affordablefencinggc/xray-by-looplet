import test from 'node:test';
import assert from 'node:assert/strict';
import { COST_RATE_KEY, costRateSchema, describeCost, operationCost, readCostRate, saveCostRate, type CostRate } from './usageCost.ts';

/** Synthetic rate: invented, not any provider's price. */
const rate: CostRate = { currency: 'AUD', perMillionTokens: '3.60', source: 'Synthetic price sheet QA-1' };
const amount = (total: number) => (operationCost({ total, recordedResponses: 1, missingResponses: 0 }, rate) as { amount: string }).amount;

test('cost is tokens times the typed rate per million, with the arithmetic shown', () => {
  assert.equal(amount(1_000_000), '3.6000');
  assert.equal(amount(2500), '0.0090', '2500 tokens at 3.60 per million is exactly 0.0090');
  assert.match(describeCost(operationCost({ total: 2500, recordedResponses: 2, missingResponses: 0 }, rate)), /2,500 tokens reported by the provider \| AUD 0\.0090 at AUD 3\.60 per million tokens \(Synthetic price sheet QA-1\)/);
});

test('cost rounds UP to four decimals, never down', () => {
  assert.equal(amount(1), '0.0001', '0.0000036 rounds up');
  assert.equal(amount(27778), '0.1001', '0.1000008 rounds up');
  assert.equal(amount(27777), '0.1000', '0.0999972 rounds up to 0.1000');
});

test('with no rate entered nothing is priced, and with no reported usage nothing is claimed', () => {
  assert.deepEqual(operationCost({ total: 900, recordedResponses: 1, missingResponses: 0 }, null), { status: 'no-rate', tokens: 900 });
  assert.match(describeCost(operationCost({ total: 900, recordedResponses: 1, missingResponses: 0 }, null)), /cost not shown: no rate entered/);
  assert.deepEqual(operationCost(undefined, rate), { status: 'no-usage' });
  assert.deepEqual(operationCost({ total: 0, recordedResponses: 0, missingResponses: 2 }, rate), { status: 'no-usage' });
});

test('a response that reported no tokens makes the figure a minimum', () => {
  const cost = operationCost({ total: 1_000_000, recordedResponses: 2, missingResponses: 1 }, rate);
  assert.equal(cost.status, 'minimum');
  assert.match(describeCost(cost), /at least AUD 3\.6000/);
});

test('a rate needs a currency, a positive amount and a source, and nothing is defaulted', () => {
  assert.throws(() => costRateSchema.parse({ ...rate, source: ' ' }));
  assert.throws(() => costRateSchema.parse({ ...rate, perMillionTokens: '0' }));
  assert.throws(() => costRateSchema.parse({ ...rate, perMillionTokens: '3,60' }));
  assert.throws(() => costRateSchema.parse({ ...rate, currency: 'aud' }));
  assert.equal(readCostRate({ getItem: () => null }), null);
  assert.equal(readCostRate({ getItem: () => '{"junk":1}' }), null);
});

test('the typed rate is saved, read back and removed', () => {
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  saveCostRate(storage, rate);
  assert.deepEqual(readCostRate(storage), rate);
  assert.ok(store.has(COST_RATE_KEY));
  saveCostRate(storage, null);
  assert.equal(readCostRate(storage), null);
});

test('the settings and the task record are wired to the same rate and wording', async () => {
  const { readFileSync } = await import('node:fs');
  const settings = readFileSync(new URL('./ExecutionSettings.tsx', import.meta.url), 'utf8');
  const panel = readFileSync(new URL('./WorkPacketPanel.tsx', import.meta.url), 'utf8');
  assert.match(settings, /Where this price comes from/);
  assert.match(settings, /saveCostRate\(localStorage, parsed\.data\)/);
  assert.match(panel, /describeCost\(operationCost\(packet\.tokenUsage, rate\)\)/);
  assert.match(panel, /describeCost\(operationCost\(item\.tokenUsage, rate\)\)/);
});

test('an open task record shrinks and scrolls inside the panel so the composer stays reachable', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('./workPacket.css', import.meta.url), 'utf8');
  assert.match(css, /\.assistant-work-packet-shell \{[^}]*flex: 0 1 auto;[^}]*min-height: 0;[^}]*overflow-y: auto;/);
});
