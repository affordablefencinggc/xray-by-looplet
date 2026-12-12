import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, ServerResponse, type IncomingMessage } from 'node:http';
import { Readable } from 'node:stream';
import test, { type TestContext } from 'node:test';
import { serveServiceRouting } from './serviceRoutingHttp.server.ts';

const bytes = (value: unknown) => Buffer.from(JSON.stringify(value));
const files = { 'report.json': 'e30=', 'sheet.svg': 'PHN2Zy8+', 'schedule.csv': 'YQ==' };
const valid = bytes({report: {complete: false}, files});
async function fixture(t: TestContext, run: Parameters<typeof serveServiceRouting>[2]) {
  const server = createServer((req, res) => void serveServiceRouting(req, res, run));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.close(); server.closeAllConnections(); });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const origin = 'http://127.0.0.1:' + address.port;
  return (headers: Record<string, string> = {}, body = '{"request":{}}', method = 'POST') =>
    fetch(origin + '/api/service-routing', { method, body, headers: {
      origin, 'Content-Type': 'application/json', 'X-Xray-Client': 'service-routing',
      'Sec-Fetch-Site': 'same-origin', ...headers,
    } });
}

test('service routing checks local origin, JSON framing and byte limits before running Python', async t => {
  let calls = 0;
  const post = await fixture(t, async () => { calls++; return valid; });
  const invalid: Record<string, string>[] = [{origin:''}, {origin:'https://example.com'}, {'Sec-Fetch-Site':'cross-site'},
    {'X-Xray-Client':'live-assistant'}, {'X-Forwarded-For':'127.0.0.1'}, {Forwarded:'for=127.0.0.1'}];
  for (const h of invalid) assert.equal((await post(h)).status, 403);
  assert.equal((await post({}, '', 'PUT')).status, 405);
  assert.equal((await post({'Content-Type':'text/html'})).status, 415);
  for (const body of ['{', '{}', '{"request":[]}', '{"request":{},"path":"x"}', '{"request":{},"design":null}'])
    assert.equal((await post({}, body)).status, 400);
  assert.equal((await post({}, ' '.repeat(8*1024*1024+1))).status, 413);
  assert.equal(calls, 0);
});

test('one child at a time and incomplete reports are successful', async t => {
  let started!: () => void, finish!: () => void;
  const ready = new Promise<void>(r => { started = r; });
  const hold = new Promise<void>(r => { finish = r; });
  const post = await fixture(t, async () => { started(); await hold; return valid; });
  const first = post();
  await ready;
  try { assert.equal((await post()).status, 409); } finally { finish(); }
  const result = await first;
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), {report:{complete:false}, files});
  assert.equal((await post()).status, 200);
});

test('a non-loopback peer is refused, and a local job receives a 15 second abort deadline', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const incoming = (remoteAddress: string) => Object.assign(Readable.from([bytes({request:{}})]), {
    method: 'POST', socket: {remoteAddress, localAddress:'127.0.0.1'},
    headers: {host:'localhost', origin:'http://localhost', 'content-type':'application/json', 'x-xray-client':'service-routing'},
  }) as unknown as IncomingMessage;
  const remote = incoming('192.0.2.1'), refused = new ServerResponse(remote);
  await serveServiceRouting(remote, refused, async () => valid);
  assert.equal(refused.statusCode, 403);
  const req = incoming('::1'), res = new ServerResponse(req);
  let started!: (signal: AbortSignal) => void;
  const ready = new Promise<AbortSignal>(resolve => { started = resolve; });
  const pending = serveServiceRouting(req, res, async (_, signal) => {
    started(signal);
    await once(signal, 'abort');
    throw Error('cancelled');
  });
  const signal = await ready;
  t.mock.timers.tick(14_999);
  assert.equal(signal.aborted, false);
  t.mock.timers.tick(1);
  await pending;
  assert.equal(signal.aborted, true);
  assert.equal(res.statusCode, 504);
});

test('malformed or oversized engine replies and private failures are not echoed', async t => {
  const outputs = [bytes({error:'private detail'}), bytes({report:{}, files:{...files, 'other.txt':'YQ=='}}),
    bytes({report:{}, files:{...files, 'sheet.svg':'?'}}), Buffer.from('private detail'), Buffer.alloc(24*1024*1024+1)];
  const post = await fixture(t, async () => {
    const next = outputs.shift();
    if (!next) throw Error('private detail');
    return next;
  });
  for (const expected of [400, 502, 502, 502, 502, 503]) {
    const response = await post();
    assert.equal(response.status, expected);
    assert.doesNotMatch(await response.text(), /private detail/);
  }
});
