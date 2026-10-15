import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cadView, cadViewRequestSchema } from './cadView.server.ts';

const python = process.env.XRAY_PYTHON_EXECUTABLE || 'python';
const havePython = spawnSync(python, ['-c', 'import ezdxf, pikepdf'], { windowsHide: true }).status === 0;

// A closed 6 x 4 m outline in millimetres, written by ezdxf itself so the test data is a real DXF.
const make = `
import io, sys, ezdxf
doc = ezdxf.new("R2018"); doc.units = ezdxf.units.MM
doc.modelspace().add_lwpolyline([(0, 0), (6000, 0), (6000, 4000), (0, 4000)], close=True)
buf = io.StringIO(); doc.write(buf); sys.stdout.write(buf.getvalue())
`;
const made = havePython ? spawnSync(python, ['-c', make], { windowsHide: true, encoding: 'utf8' }) : null;
const dxf = Buffer.from(made?.status === 0 ? made.stdout : '0\nEOF\n', 'utf8');
const sha = createHash('sha256').update(dxf).digest('hex');

test('request schema is strict and bounded', () => {
  const ok = { dxfBase64: dxf.toString('base64'), sha256: sha };
  assert.equal(cadViewRequestSchema.safeParse(ok).success, true);
  assert.equal(cadViewRequestSchema.safeParse({ ...ok, extra: 1 }).success, false);
  assert.equal(cadViewRequestSchema.safeParse({ ...ok, sha256: 'ABC' }).success, false);
  assert.equal(cadViewRequestSchema.safeParse({ ...ok, dxfBase64: 'not base64!' }).success, false);
});

test('an invalid request is a 400 and never starts Python', async () => {
  await assert.rejects(cadView({ nope: true }), (e: unknown) => (e as { status?: number }).status === 400);
});

test('the Python bridge returns a hash-bound PDF view', { skip: !havePython && 'python with ezdxf/pikepdf is unavailable' }, async () => {
  const result = await cadView({ dxfBase64: dxf.toString('base64'), sha256: sha });
  assert.equal(result.schema, 'xray.cad-view/v1');
  assert.equal(result.sourceSha256, sha);
  assert.ok(String(result.pdfBase64).length > 100);
  const pages = (result.map as { pages: { unit: string; ratio: string }[] }).pages;
  assert.equal(pages[0].unit, 'mm');
});

test('a non-DXF payload is refused with a safe 422', { skip: !havePython && 'python unavailable' }, async () => {
  const junk = Buffer.from('definitely not a drawing\n'.repeat(10));
  await assert.rejects(
    cadView({ dxfBase64: junk.toString('base64'), sha256: createHash('sha256').update(junk).digest('hex') }),
    (e: unknown) => (e as { status?: number }).status === 422 && !/Traceback/.test((e as Error).message));
});
