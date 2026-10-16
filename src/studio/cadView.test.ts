import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { forgetCadViews, requestCadView, CadViewError } from './cadView.ts';
import { handleBox, parseViewMap } from './cadViewMap.ts';

const dxf = new TextEncoder().encode('0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n');
const sha = createHash('sha256').update(dxf).digest('hex');
const pdf = new TextEncoder().encode('%PDF-1.7 test view');
const pdfSha = createHash('sha256').update(pdf).digest('hex');
const map = {
  schema: 'xray.view-map/v1', kind: 'cad', source: 'plan.dxf',
  pages: [{ n: 1, widthPt: 2383.9, heightPt: 1683.8, ratio: '1:20', mmPerPt: 7.0556, unit: 'mm',
    unitBasis: 'block name WIN_1200MM', unitVerified: true, unitMismatch: false }],
  handles: { '9B': [100, 200, 160, 260], A1: [500.5, 90, 400, 40], bad: [1, 2] },
};
const good = { schema: 'xray.cad-view/v1', sourceSha256: sha, map, pdfBase64: Buffer.from(pdf).toString('base64'), pdfSha256: pdfSha };
const reply = (status: number, body: unknown) =>
  (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

beforeEach(() => forgetCadViews());

test('parseViewMap keeps pages and valid handle boxes and normalises corners', () => {
  const parsed = parseViewMap(map);
  assert.ok(parsed);
  assert.deepEqual(Object.keys(parsed.handles).sort(), ['9B', 'A1']);
  assert.deepEqual(parsed.handles.A1, [400, 40, 500.5, 90]);
  assert.equal(parsed.pages[0].mmPerPt, 7.0556);
  assert.equal(parseViewMap({ ...map, schema: 'other' }), null);
  assert.equal(parseViewMap({ ...map, pages: [] }), null);
});

test('handleBox falls back from a nested INSERT chain to its root only', () => {
  const parsed = parseViewMap(map)!;
  assert.deepEqual(handleBox(parsed, '9B/AC/FF'), [100, 200, 160, 260]);
  assert.equal(handleBox(parsed, 'ZZ/9B'), null);
});

test('requestCadView returns bytes and map for a hash-bound reply', async () => {
  let sent: { dxfBase64: string; sha256: string } | null = null;
  const fetcher = (async (_url: string, init: RequestInit) => {
    sent = JSON.parse(String(init.body));
    return new Response(JSON.stringify(good), { status: 200 });
  }) as unknown as typeof fetch;
  const view = await requestCadView(dxf, sha, { fetcher });
  assert.equal(sent!.sha256, sha);
  assert.equal(Buffer.from(sent!.dxfBase64, 'base64').equals(Buffer.from(dxf)), true);
  assert.equal(new TextDecoder().decode(view.pdfBytes), '%PDF-1.7 test view');
  assert.equal(view.map.pages[0].ratio, '1:20');
  assert.equal(view.takeoff, null, 'a reply without a takeoff yields none');
  assert.equal(view.takeoffError, null);
});

test('the engine takeoff and its failure reason are carried through', async () => {
  const takeoff = { quantities: [{ id: 'q', item: 'DOOR_900MM', qty: 5, unit: 'ea', tier: 'reconciled', evidence: ['9B'] }] };
  const withTakeoff = await requestCadView(dxf, sha, { fetcher: reply(200, { ...good, takeoff, takeoffError: null }) });
  assert.deepEqual(withTakeoff.takeoff, takeoff);
  forgetCadViews();
  const failed = await requestCadView(dxf, sha, {
    fetcher: reply(200, { ...good, takeoff: null, takeoffError: 'The engine could not read quantities from this drawing.' }),
  });
  assert.equal(failed.takeoff, null);
  assert.match(failed.takeoffError ?? '', /could not read quantities/);
  assert.equal(failed.pdfBytes.length > 0, true, 'the sheet is still returned');
});

test('the linework of the drawing is carried through, and bad linework is dropped without failing the sheet', async () => {
  const linework = { lines: [0, 0, 10, 0, 10, 0, 10, 5], points: [1, 1, 2, 2], truncated: false };
  const view = await requestCadView(dxf, sha, { fetcher: reply(200, { ...good, linework }) });
  assert.deepEqual(Array.from(view.linework!.lines), linework.lines);
  assert.deepEqual(Array.from(view.linework!.points), linework.points);
  forgetCadViews();
  const none = await requestCadView(dxf, sha, { fetcher: reply(200, good) });
  assert.equal(none.linework, null, 'an older engine sends none');
  forgetCadViews();
  const junk = await requestCadView(dxf, sha, { fetcher: reply(200, { ...good, linework: { lines: ['a', null, 1, 2, NaN, 0], points: 'x', truncated: 'yes' } }) });
  assert.equal(junk.linework, null);
  assert.equal(junk.pdfBytes.length > 0, true);
  forgetCadViews();
  const partial = await requestCadView(dxf, sha, { fetcher: reply(200, { ...good, linework: { lines: [0, 0, 1, 1], points: [], truncated: true } }) });
  assert.equal(partial.linework!.truncated, true);
});

test('a reply bound to a different drawing is refused', async () => {
  await assert.rejects(
    requestCadView(dxf, sha, { fetcher: reply(200, { ...good, sourceSha256: 'f'.repeat(64) }) }),
    (e: unknown) => e instanceof CadViewError && /does not match/.test(e.message));
});

test('a PDF that does not hash to its stated digest is refused', async () => {
  await assert.rejects(
    requestCadView(dxf, sha, { fetcher: reply(200, { ...good, pdfSha256: '0'.repeat(64) }) }),
    (e: unknown) => e instanceof CadViewError && /corrupted/.test(e.message));
});

test('a server error surfaces its message and is not cached', async () => {
  await assert.rejects(
    requestCadView(dxf, sha, { fetcher: reply(422, { error: 'This drawing cannot be shown: the drawing has no geometry to draw.' }) }),
    (e: unknown) => e instanceof CadViewError && e.status === 422 && /no geometry/.test(e.message));
  const view = await requestCadView(dxf, sha, { fetcher: reply(200, good) });
  assert.equal(view.sourceSha256, sha);
});

test('a successful reply is cached by hash', async () => {
  let calls = 0;
  const fetcher = (async () => { calls += 1; return new Response(JSON.stringify(good), { status: 200 }); }) as unknown as typeof fetch;
  await requestCadView(dxf, sha, { fetcher });
  await requestCadView(dxf, sha, { fetcher });
  assert.equal(calls, 1);
});

test('an unreachable engine and an invalid hash give clear errors', async () => {
  const down = (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch;
  await assert.rejects(requestCadView(dxf, sha, { fetcher: down }), /could not be reached/);
  await assert.rejects(requestCadView(dxf, 'nope', { fetcher: reply(200, good) }), /valid hash/);
});
