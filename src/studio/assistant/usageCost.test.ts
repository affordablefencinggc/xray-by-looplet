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

// X-11 (second pass): input and output tokens priced separately when the provider reports them, and a cap on the tokens the provider has reported.
import { REPORTED_TOKEN_CAP_KEY, addResponseUsage, readReportedTokenCap, reportedCapReached, saveReportedTokenCap, type TokenUsage } from './usageCost.ts';

const splitRate: CostRate = { currency: 'AUD', inputPerMillionTokens: '3.00', outputPerMillionTokens: '15.00', source: 'Synthetic price sheet QA-2' };
const costOf = (usage: TokenUsage, r: CostRate | null = splitRate) => operationCost(usage, r);

test('a response adds its total, and its input and output only when they add up to that total', () => {
  let usage = addResponseUsage(undefined, { totalTokens: 4000, inputTokens: 3000, outputTokens: 1000 });
  assert.deepEqual(usage, { total: 4000, recordedResponses: 1, missingResponses: 0, inputTokens: 3000, outputTokens: 1000, splitResponses: 1 });
  usage = addResponseUsage(usage, { totalTokens: 500 });
  assert.deepEqual(usage, { total: 4500, recordedResponses: 2, missingResponses: 0, inputTokens: 3000, outputTokens: 1000, splitResponses: 1 });
  usage = addResponseUsage(usage, {});
  assert.equal(usage.missingResponses, 1);
  assert.equal(usage.total, 4500);
  // A split that does not add up to the total is not trusted: the response counts as a total only.
  const odd = addResponseUsage(undefined, { totalTokens: 4000, inputTokens: 3000, outputTokens: 2000 });
  assert.deepEqual(odd, { total: 4000, recordedResponses: 1, missingResponses: 0, inputTokens: 0, outputTokens: 0, splitResponses: 0 });
  const half = addResponseUsage(undefined, { totalTokens: 4000, inputTokens: 3000 });
  assert.equal(half.splitResponses, 0, 'an input figure without an output figure is not a split');
});

test('input and output tokens are priced at their own rates and rounded up once, not per part', () => {
  const usage: TokenUsage = { total: 4000, recordedResponses: 1, missingResponses: 0, inputTokens: 3000, outputTokens: 1000, splitResponses: 1 };
  const cost = costOf(usage) as { status: string; amount: string };
  assert.equal(cost.status, 'reported');
  assert.equal(cost.amount, '0.0240', '3000 x 3.00 + 1000 x 15.00 = 24000 per million = 0.024');
  // 1 input token at 3.00 per million plus 1 output token at 15.00 per million = 0.000018, rounded up once to 0.0001.
  const one = costOf({ total: 2, recordedResponses: 1, missingResponses: 0, inputTokens: 1, outputTokens: 1, splitResponses: 1 }) as { amount: string };
  assert.equal(one.amount, '0.0001');
  // Same figures, the rates swapped: the parts are not interchangeable.
  const swapped = costOf(usage, { ...splitRate, inputPerMillionTokens: '15.00', outputPerMillionTokens: '3.00' }) as { amount: string };
  assert.equal(swapped.amount, '0.0480');
});

test('tokens with no split are priced at the higher of the two rates and the line says so', () => {
  const usage: TokenUsage = { total: 4500, recordedResponses: 2, missingResponses: 0, inputTokens: 3000, outputTokens: 1000, splitResponses: 1 };
  const cost = costOf(usage) as { status: string; amount: string };
  assert.equal(cost.amount, '0.0315', '3000 x 3 + 1000 x 15 + 500 x 15 (the higher rate) = 31500 per million');
  const text = describeCost(costOf(usage));
  assert.match(text, /4,500 tokens reported by the provider \(3,000 input, 1,000 output, 500 with no split\)/);
  assert.match(text, /AUD 0\.0315 at AUD 3\.00 per million input tokens and AUD 15\.00 per million output tokens \(Synthetic price sheet QA-2\)/);
  assert.match(text, /500 tokens had no input and output split and are priced at the higher rate/);
  // All tokens unsplit under a split rate: everything at the higher rate, still labelled.
  const none = costOf({ total: 1000, recordedResponses: 1, missingResponses: 0 }) as { amount: string };
  assert.equal(none.amount, '0.0150');
});

test('a split rate with a response that reported no tokens is a minimum, and with no rate only the tokens show', () => {
  const usage: TokenUsage = { total: 4000, recordedResponses: 1, missingResponses: 1, inputTokens: 3000, outputTokens: 1000, splitResponses: 1 };
  assert.equal(costOf(usage).status, 'minimum');
  assert.match(describeCost(costOf(usage)), /at least AUD 0\.0240/);
  const none = describeCost(costOf(usage, null));
  assert.match(none, /4,000 tokens reported by the provider \(3,000 input, 1,000 output\) \| cost not shown: no rate entered/);
});

test('a blended price still works as before, and a rate is either blended or split, never both or half of each', () => {
  assert.equal(costRateSchema.safeParse({ currency: 'AUD', perMillionTokens: '3.60', source: 'x' }).success, true);
  assert.equal(costRateSchema.safeParse(splitRate).success, true);
  assert.equal(costRateSchema.safeParse({ ...splitRate, perMillionTokens: '3.60' }).success, false, 'both kinds at once');
  assert.equal(costRateSchema.safeParse({ currency: 'AUD', inputPerMillionTokens: '3.00', source: 'x' }).success, false, 'input without output');
  assert.equal(costRateSchema.safeParse({ ...splitRate, outputPerMillionTokens: '0' }).success, false, 'a zero rate');
  assert.equal(costRateSchema.safeParse({ ...splitRate, source: ' ' }).success, false);
  // A blended rate saved before the split existed still reads back.
  const store = new Map<string, string>([[COST_RATE_KEY, JSON.stringify(rate)]]);
  assert.deepEqual(readCostRate({ getItem: k => store.get(k) ?? null }), rate);
  // A blended usage record from before the split existed is priced as it always was.
  assert.equal((operationCost({ total: 2500, recordedResponses: 1, missingResponses: 0 }, rate) as { amount: string }).amount, '0.0090');
});

test('the cap on provider-reported tokens is read, saved, removed, and reached at or above the cap', () => {
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  assert.equal(readReportedTokenCap(storage), null, 'no cap until one is typed');
  assert.equal(saveReportedTokenCap(storage, 5000), 5000);
  assert.ok(store.has(REPORTED_TOKEN_CAP_KEY));
  assert.equal(readReportedTokenCap(storage), 5000);
  for (const bad of [0, -1, 999, 1.5, Number.NaN, 5e9]) assert.throws(() => saveReportedTokenCap(storage, bad), /./, String(bad));
  assert.equal(readReportedTokenCap({ getItem: () => '{"x":1}' }), null);
  assert.equal(readReportedTokenCap({ getItem: () => '"7"' }), null);
  saveReportedTokenCap(storage, null);
  assert.equal(readReportedTokenCap(storage), null);
  const usage = (total: number): TokenUsage => ({ total, recordedResponses: 1, missingResponses: 0 });
  assert.equal(reportedCapReached(usage(4999), 5000), false);
  assert.equal(reportedCapReached(usage(5000), 5000), true);
  assert.equal(reportedCapReached(usage(9000), 5000), true);
  assert.equal(reportedCapReached(undefined, 5000), false);
  assert.equal(reportedCapReached(usage(9000), null), false);
});

test('the settings, the runtime and the chat are wired to the split rate and the cap', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.match(read('./ExecutionSettings.tsx'), /Input price per million tokens/);
  assert.match(read('./ExecutionSettings.tsx'), /Output price per million tokens/);
  assert.match(read('./ExecutionSettings.tsx'), /Stop a task at this many reported tokens/);
  assert.match(read('./workPacketRuntime.ts'), /addResponseUsage\(packet\.tokenUsage, response\)/);
  assert.match(read('./workPacketRuntime.ts'), /usage-cap-reached/);
  assert.match(read('./useAssistantChat.ts'), /assertReportedCap/);
});
