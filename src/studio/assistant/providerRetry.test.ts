import test from 'node:test';
import assert from 'node:assert/strict';
import { AssistantTransportError, DEFAULT_RETRIES, MAX_RETRIES, RETRY_COUNT_KEY, RETRY_DELAYS_MS, readRetryCount, saveRetryCount, withProviderRetries, type RetryNotice } from './providerRetry.ts';
import { assistantTurn } from './transport.ts';
import { assistantRequestSchema } from './contract.ts';

const outage = (message = 'Provider is down.') => new AssistantTransportError(message, { retryable: true, status: 502 });
const refusal = () => new AssistantTransportError('Provider refused the request.', { retryable: false, status: 502 });
const noWait = async () => {};

test('an outage is tried again up to the number of retries, with a visible wait before each one, and then succeeds', async () => {
  const notices: Array<RetryNotice | null> = [], delays: number[] = [];
  let attempts = 0;
  const result = await withProviderRetries({ retries: 2, signal: new AbortController().signal,
    send: async () => { if (++attempts < 3) throw outage(); return 'answer'; },
    onWait: notice => { notices.push(notice); }, sleep: async ms => { delays.push(ms); } });
  assert.equal(result, 'answer');
  assert.equal(attempts, 3);
  assert.deepEqual(delays, RETRY_DELAYS_MS.slice(0, 2));
  const waits = notices.filter((notice): notice is RetryNotice => notice !== null);
  assert.deepEqual(waits.map(n => [n.attempt, n.of]), [[2, 3], [3, 3]]);
  assert.match(waits[0].reason, /Provider is down/);
  assert.equal(notices.at(-1), null, 'the notice is cleared when the retries end');
});

test('retries stop at the limit and the last failure says how many times it was tried', async () => {
  let attempts = 0;
  await assert.rejects(withProviderRetries({ retries: 2, signal: new AbortController().signal, send: async () => { attempts++; throw outage('Still down.'); }, onWait: () => {}, sleep: noWait }),
    error => { assert.match((error as Error).message, /Still down\./); assert.match((error as Error).message, /tried 3 times/); return true; });
  assert.equal(attempts, 3);
});

test('a refusal, an unknown failure or a policy of zero retries is never tried again', async () => {
  for (const [label, error, retries] of [['refusal', refusal(), 2], ['unknown error', new Error('Boom'), 2], ['zero retries', outage(), 0]] as const) {
    let attempts = 0;
    await assert.rejects(withProviderRetries({ retries, signal: new AbortController().signal, send: async () => { attempts++; throw error; }, onWait: () => {}, sleep: noWait }), label);
    assert.equal(attempts, 1, label);
  }
  // The message of a failure that was not retried is left exactly as the provider route reported it.
  await assert.rejects(withProviderRetries({ retries: 2, signal: new AbortController().signal, send: async () => { throw refusal(); }, onWait: () => {}, sleep: noWait }),
    error => (error as Error).message === 'Provider refused the request.');
});

test('Stop during a wait ends the retries at once and sends nothing more', async () => {
  const controller = new AbortController();
  let attempts = 0;
  await assert.rejects(withProviderRetries({ retries: 3, signal: controller.signal, send: async () => { attempts++; throw outage(); }, onWait: () => controller.abort(),
    sleep: async (_ms, signal) => { signal.throwIfAborted(); } }));
  assert.equal(attempts, 1);
  // And a signal that is already stopped sends nothing at all.
  let sent = 0;
  const stopped = new AbortController(); stopped.abort();
  await assert.rejects(withProviderRetries({ retries: 3, signal: stopped.signal, send: async () => { sent++; return 'x'; }, onWait: () => {}, sleep: noWait }));
  assert.equal(sent, 0);
});

test('the number of retries is a saved setting from zero to three, two by default, and never unbounded', () => {
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  assert.equal(DEFAULT_RETRIES, 2);
  assert.equal(readRetryCount(storage), 2);
  assert.equal(saveRetryCount(storage, 0), 0);
  assert.equal(readRetryCount(storage), 0, 'zero turns automatic retries off');
  assert.ok(store.has(RETRY_COUNT_KEY));
  assert.equal(saveRetryCount(storage, MAX_RETRIES), MAX_RETRIES);
  for (const bad of [-1, 4, 1.5, Number.NaN]) assert.throws(() => saveRetryCount(storage, bad), /./, String(bad));
  store.set(RETRY_COUNT_KEY, '99'); assert.equal(readRetryCount(storage), 2, 'a stored value out of range falls back to the default');
  store.set(RETRY_COUNT_KEY, 'garbage'); assert.equal(readRetryCount(storage), 2);
  assert.equal(readRetryCount(null), 2);
  assert.ok(RETRY_DELAYS_MS.length >= MAX_RETRIES && RETRY_DELAYS_MS.every(ms => ms > 0 && ms <= 10000), 'every wait is short and there is one for every retry');
});

// The transport turns what the route and the network say into an error that carries "can trying again help".
const request = assistantRequestSchema.parse({ schema: 'xray.assistant-request/v1', requestId: '5c806de6-124e-4232-925b-0196c1258646', contents: [{ role: 'user', parts: [{ text: 'Hello' }] }], declarations: [], webSearch: false });
async function transportOutcome(fetcher: () => Promise<Response>, signal = new AbortController().signal) {
  const original = globalThis.fetch;
  globalThis.fetch = fetcher as typeof fetch;
  try { await assistantTurn(request, signal, 'minimax'); return null; } catch (error) { return error as Error & { retryable?: boolean; status?: number | null }; }
  finally { globalThis.fetch = original; }
}
test('the transport reports an outage as retryable and a refusal as not, from what the route says', async () => {
  const route = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const down = await transportOutcome(route(502, { error: 'MiniMax rejected the assistant request (HTTP 503).', retryable: true }));
  assert.equal(down?.retryable, true);
  assert.equal(down?.status, 502);
  assert.match(down?.message ?? '', /HTTP 503/);
  assert.equal((await transportOutcome(route(502, { error: 'MiniMax rejected the assistant request (HTTP 401).', retryable: false })))?.retryable, false, 'the route says trying again will not help, even on a 502');
  assert.equal((await transportOutcome(route(429, { error: 'The assistant is busy with three requests.' })))?.retryable, false, 'a rate limit is left to the person');
  assert.equal((await transportOutcome(route(502, { error: 'Some other service said no.' })))?.retryable, false, 'a JSON answer that does not say is not guessed at');
  assert.equal((await transportOutcome(async () => new Response('<html>Bad gateway</html>', { status: 502 })))?.retryable, true, 'a gateway error with no JSON body is an outage');
  assert.equal((await transportOutcome(async () => new Response('<html>Not found</html>', { status: 404 })))?.retryable, false);
  const dropped = await transportOutcome(async () => { throw new TypeError('Failed to fetch'); });
  assert.equal(dropped?.retryable, true);
  assert.match(dropped?.message ?? '', /X-Ray server isn't running|Could not reach the assistant service/);
});
test('a stopped request is not turned into an outage, and credential-shaped text in a route error is still replaced', async () => {
  const controller = new AbortController();
  const stopped = await transportOutcome(async () => { controller.abort(); throw new DOMException('Aborted', 'AbortError'); }, controller.signal);
  assert.equal(stopped?.name, 'AbortError');
  const leaked = await transportOutcome(async () => new Response(JSON.stringify({ error: 'failed with Authorization: Bearer abcDEF1234567890xyz', retryable: true }), { status: 502 }));
  assert.equal(leaked?.retryable, true);
  assert.equal((leaked?.message ?? '').includes('abcDEF1234567890xyz'), false);
});

test('the chat, the conversation view and the settings are wired to the retry policy', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.match(read('./useAssistantChat.ts'), /withProviderRetries\(\{ retries: readRetryCount\(localStorage\)/);
  assert.match(read('./useAssistantChat.ts'), /noteProviderRetry/);
  assert.match(read('./workPacketRuntime.ts'), /write\('provider-retry'/);
  assert.match(read('./ConversationView.tsx'), /data-retry-notice/);
  assert.match(read('../LiveAssistant.tsx'), /notice=\{chat\.notice\}/);
  assert.match(read('./ExecutionSettings.tsx'), /Automatic retries after a provider outage/);
  assert.match(read('./transport.ts'), /AssistantTransportError/);
});
