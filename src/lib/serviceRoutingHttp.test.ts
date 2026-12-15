import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, ServerResponse, type IncomingMessage } from 'node:http';
import { Readable } from 'node:stream';
import test, { type TestContext } from 'node:test';
import { serveServiceBatch, serveServiceRouting, validBatchFiles } from './serviceRoutingHttp.server.ts';

const bytes = (value: unknown) => Buffer.from(JSON.stringify(value));
const files = { 'report.json': 'e30=', 'sheet.svg': 'PHN2Zy8+', 'schedule.csv': 'YQ==' };
const valid = bytes({report: {complete: false}, files});
const batchFiles = {
  'report.json': 'e30=',
  'schedule.csv': 'YQ==',
  'delta.csv': 'Yg==',
  'coordination.dxf': 'Yw==',
  'coordination.glb': 'ZA==',
  'zone-Shaft/request.json': 'e30=',
  'zone-Shaft/report.json': 'e30=',
  'zone-Shaft/schedule.csv': 'YQ==',
  'zone-Shaft/sheet.svg': 'PHN2Zy8+',
  'zone-Shaft/coordination.dxf': 'Yw==',
  'zone-Shaft/coordination.glb': 'ZA==',
};
const validBatch = bytes({
  ok: true,
  schema: 'xray.service-batch-report/v1',
  report: { status: 'routed' },
  files: batchFiles,
});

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

async function batchFixture(t: TestContext, run?: Parameters<typeof serveServiceBatch>[2]) {
  const server = createServer((req, res) => void serveServiceBatch(req, res, run));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.close(); server.closeAllConnections(); });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const origin = 'http://127.0.0.1:' + address.port;
  return (headers: Record<string, string> = {}, body = '{"project":{}}', method = 'POST') =>
    fetch(origin + '/api/service-batch', { method, body, headers: {
      origin, 'Content-Type': 'application/json', 'X-Xray-Client': 'service-batch',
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

test('validBatchFiles requires top-level report and schedule without top-level sheet.svg', () => {
  assert.equal(validBatchFiles(batchFiles), true);
  assert.equal(validBatchFiles({ 'report.json': 'e30=', 'schedule.csv': 'YQ==' }), true);
  assert.equal(validBatchFiles({ ...batchFiles, 'sheet.svg': 'PHN2Zy8+' }), false);
  assert.equal(validBatchFiles({ 'report.json': 'e30=' }), false);
  assert.equal(validBatchFiles({ 'schedule.csv': 'YQ==' }), false);
  assert.equal(validBatchFiles({ ...batchFiles, 'zone-XR-1/report.json': 'e30=' }), false);
  assert.equal(validBatchFiles({ ...batchFiles, 'zone-Shaft/other.txt': 'YQ==' }), false);
  assert.equal(validBatchFiles({ ...batchFiles, 'zone-Shaft/report.json': '?' }), false);
});

test('serveServiceBatch checks origin, JSON framing, zone cap and single active slot', async t => {
  let calls = 0;
  let started!: () => void, finish!: () => void;
  const ready = new Promise<void>(r => { started = r; });
  const hold = new Promise<void>(r => { finish = r; });
  const post = await batchFixture(t, async () => { calls++; started(); await hold; return validBatch; });

  const invalidHeaders: Record<string, string>[] = [
    { origin: '' },
    { origin: 'https://example.com' },
    { 'Sec-Fetch-Site': 'cross-site' },
    { 'X-Xray-Client': 'service-routing' },
    { 'X-Forwarded-For': '127.0.0.1' },
  ];
  for (const h of invalidHeaders) assert.equal((await post(h)).status, 403);
  assert.equal((await post({}, '', 'PUT')).status, 405);
  assert.equal((await post({ 'Content-Type': 'text/html' })).status, 415);

  const tooManyZones = JSON.stringify({ project: { zones: Array.from({ length: 65 }, (_, i) => ({ id: `Z${i}` })) } });
  for (const body of ['{', '{}', '{"project":[]}', '{"project":{},"extra":1}', '{"project":{},"design":[]}', tooManyZones]) {
    assert.equal((await post({}, body)).status, 400);
  }
  assert.equal((await post({}, ' '.repeat(8 * 1024 * 1024 + 1))).status, 413);
  assert.equal(calls, 0);

  const first = post({}, '{"project":{},"design":null,"previous":null}');
  await ready;
  try { assert.equal((await post()).status, 409); } finally { finish(); }
  const res = await first;
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), {
    ok: true,
    schema: 'xray.service-batch-report/v1',
    report: { status: 'routed' },
    files: batchFiles,
  });
});

test('serveServiceBatch handles structured error codes, invalid outputs and 15 second timeout', async t => {
  const outputs: Buffer[] = [
    bytes({ ok: false, error: { code: 'invalid-request', message: 'private detail' } }),
    bytes({ ok: false, error: { code: 'input-too-large', message: 'private detail' } }),
    bytes({ ok: false, error: { code: 'output-too-large', message: 'private detail' } }),
    bytes({ ok: true, schema: 'wrong', report: {}, files: batchFiles }),
    bytes({ ok: true, schema: 'xray.service-batch-report/v1', report: {}, files: { ...batchFiles, 'sheet.svg': 'PHN2Zy8+' } }),
    Buffer.from('private detail'),
    Buffer.alloc(24 * 1024 * 1024 + 1),
  ];
  const post = await batchFixture(t, async () => {
    const next = outputs.shift();
    if (!next) throw Error('private detail');
    return next;
  });
  for (const expected of [400, 413, 502, 502, 502, 502, 502, 503]) {
    const response = await post();
    assert.equal(response.status, expected);
    assert.doesNotMatch(await response.text(), /private detail/);
  }

  t.mock.timers.enable({ apis: ['setTimeout'] });
  const req = Object.assign(Readable.from([bytes({ project: {} })]), {
    method: 'POST', socket: { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1' },
    headers: { host: 'localhost', origin: 'http://localhost', 'content-type': 'application/json', 'x-xray-client': 'service-batch' },
  }) as unknown as IncomingMessage;
  const res = new ServerResponse(req);
  let started!: (signal: AbortSignal) => void;
  const ready = new Promise<AbortSignal>(resolve => { started = resolve; });
  const pending = serveServiceBatch(req, res, async (_, signal) => {
    started(signal);
    await once(signal, 'abort');
    throw Error('cancelled');
  });
  const signal = await ready;
  t.mock.timers.tick(15_000);
  await pending;
  assert.equal(signal.aborted, true);
  assert.equal(res.statusCode, 504);
});

test('serveServiceBatch executes live Python batch protocol end-to-end', async t => {
  const post = await batchFixture(t);
  const project = {
    schema: 'xray.service-batch/v1',
    id: 'LiveBatchTest',
    revision: 1,
    units: 'mm',
    zones: [
      {
        id: 'Z1',
        request: {
          schema: 'xray.services/v1',
          units: 'mm',
          bounds: [[0, 0, 0], [2000, 1000, 1000]],
          clearance: 50,
          bendCost: 100,
          obstacles: [],
          services: [
            { id: 'P1', trade: 'plumbing', start: [100, 500, 500], end: [1900, 500, 500], size: [100, 100, 100] },
          ],
        },
      },
    ],
  };
  const response = await post({}, JSON.stringify({ project }));
  assert.equal(response.status, 200);
  const payload = await response.json() as {
    ok: boolean;
    schema: string;
    report: { status: string; routedCount: number };
    files: Record<string, string>;
  };
  assert.equal(payload.ok, true);
  assert.equal(payload.schema, 'xray.service-batch-report/v1');
  assert.equal(payload.report.status, 'routed');
  assert.equal(payload.report.routedCount, 1);
  assert.ok(payload.files['report.json']);
  assert.ok(payload.files['schedule.csv']);
  assert.ok(payload.files['zone-Z1/report.json']);
  assert.equal(payload.files['sheet.svg'], undefined);
});
