import { z } from 'zod';
import { allowAssistantRequest, AssistantServiceError } from './assistantAi.server.ts';
import { sourceEngineCapability, type SourceEngineCapability, type SourceEngineReason } from './sourceEngineCapability.ts';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';

/** Preserve the existing local development bridge policy for both methods. */
export function sourceGeometryAccess(request: Request, env: Record<string, string | undefined> = process.env) {
  const localAllowed = env.NODE_ENV === 'development' || env.XRAY_LOCAL_PLAN_TRACE === 'true';
  if (!localAllowed || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(request.url).hostname))
    return 'host-unavailable' as const;
  if (!allowAssistantRequest(request)) return 'cross-site-refused' as const;
  return null;
}

// The actual extractor uses pypdfium2, not PyMuPDF. Exercise its native library
// in memory and import the same bridge module; never accept a version flag alone.
const readinessScript = `import pypdfium2 as pdfium
from xray.assistant_geometry import inspect
from xray.source_wireframe import extract_pdf
assert callable(inspect) and callable(extract_pdf)
with pdfium.PdfDocument.new() as document:
    page = document.new_page(72, 72)
    try:
        assert tuple(page.get_bbox()) == (0, 0, 72, 72)
        assert list(page.get_objects()) == []
    finally:
        page.close()
print('xray.source-engine-ready/v1')
`;

/** One bounded probe at a time; no cached success and no diagnostics in JSON. */
export function createSourceEngineCapabilityProbe(launch: () => Promise<ChildProcessWithoutNullStreams>, timeoutMs = 4000) {
  let pending: Promise<SourceEngineCapability> | null = null;
  return async (signal?: AbortSignal): Promise<SourceEngineCapability> => {
    signal?.throwIfAborted();
    if (!pending) {
      pending = new Promise<SourceEngineCapability>(resolve => {
        void launch().then(child => {
          let finished = false, bytes = 0;
          const chunks: Buffer[] = [];
          const finish = (reason: SourceEngineReason, stop = false) => {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            if (stop) child.kill(); // only this probe's owned child
            resolve(sourceEngineCapability(reason));
          };
          const timer = setTimeout(() => finish('probe-timeout', true), timeoutMs);
          child.on('error', () => finish('runtime-unavailable', true));
          child.stdin.on('error', () => finish('probe-invalid', true));
          const collect = (chunk: Buffer, stdout: boolean) => {
            if (finished) return;
            bytes += chunk.length;
            if (bytes > 4096) finish('probe-invalid', true);
            else if (stdout) chunks.push(chunk);
          };
          child.stdout.on('data', (chunk: Buffer) => collect(chunk, true));
          child.stderr.on('data', (chunk: Buffer) => collect(chunk, false));
          child.on('close', code => {
            // A timed-out result does not prove process exit: retain the gate
            // until close so repeated checks cannot create overlapping workers.
            pending = null;
            finish(code !== 0 ? 'runtime-unavailable'
              : Buffer.concat(chunks).toString('utf8').trim() === 'xray.source-engine-ready/v1' ? 'ready' : 'probe-invalid');
          });
          child.stdin.end();
        }).catch(() => { pending = null; resolve(sourceEngineCapability('runtime-unavailable')); });
      });
    }
    // A disconnected caller must not cancel the shared probe of another caller.
    const result = pending;
    if (!signal) return result;
    return new Promise((resolve, reject) => {
      const abort = () => reject(signal.reason);
      signal.addEventListener('abort', abort, { once: true });
      if (signal.aborted) abort();
      void result.then(value => { signal.removeEventListener('abort', abort); resolve(value); });
    });
  };
}

export const sourceGeometryCapability = createSourceEngineCapabilityProbe(async () => {
  const { spawn } = await import('node:child_process');
  const { resolve, delimiter } = await import('node:path');
  return spawn(process.env.XRAY_PYTHON_EXECUTABLE || 'python', ['-B', '-c', readinessScript], {
    cwd: process.cwd(), windowsHide: true, shell: false,
    env: { ...process.env, PYTHONPATH: [resolve('engine/python'), process.env.PYTHONPATH].filter(Boolean).join(delimiter) },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
});

export async function sourceGeometryCapabilityResponse(request: Request, options: {
  env?: Record<string, string | undefined>;
  probe?: (signal?: AbortSignal) => Promise<SourceEngineCapability>;
} = {}) {
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  const denied = sourceGeometryAccess(request, options.env);
  if (denied) return Response.json(sourceEngineCapability(denied), { status: denied === 'cross-site-refused' ? 403 : 503, headers });
  try {
    return Response.json(await (options.probe ?? sourceGeometryCapability)(request.signal), { headers });
  } catch {
    return Response.json(sourceEngineCapability(request.signal.aborted ? 'cancelled' : 'runtime-unavailable'), { status: request.signal.aborted ? 499 : 503, headers });
  }
}

export const geometryRequestSchema = z.object({
  pdfBase64: z.string().min(4).max(40 * 1024 * 1024).regex(/^[A-Za-z0-9+/]*={0,2}$/),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  page: z.number().int().min(1).max(2000),
  output: z.enum(['inspection', 'wireframe']).optional(),
  region: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1), z.number().positive().max(1), z.number().positive().max(1)])
    .refine(([x,y,w,h]) => x+w <= 1.000001 && y+h <= 1.000001).optional(),
  offset: z.number().int().min(0).max(600000).default(0),
  minimumLengthPt: z.number().min(0).max(1000).default(2),
  scaleSegmentId: z.string().min(1).max(200).optional(),
  knownLengthMm: z.number().positive().max(100000).optional(),
}).strict();

/** The words for a source extraction that failed: a sheet with more shapes than can be shown in one piece says so, anything else stays the general message. */
export function sourceExtractionFailure(error: unknown): string {
  const text = typeof error === 'string' ? error : '';
  if (/too large|limit exceeded|exceeds/i.test(text))
    return `This sheet has more drawing shapes than the source lines can show in one piece (${text.replace(/[.\s]+$/, '')}). The drawing itself still opens in Drawings.`;
  // #255: no library or engine name in what the person reads.
  return 'Source extraction failed for this sheet: its drawing lines could not be read. The drawing itself still opens in Drawings.';
}

let busy = false;
let waiting = false;
export async function sourceGeometry(raw: unknown, signal?: AbortSignal) {
  const parsed = geometryRequestSchema.safeParse(raw);
  if (!parsed.success) throw new AssistantServiceError('Invalid source geometry request.', 400);
  // A switched-page request may arrive while the cancelled worker is closing.
  // At most one caller waits, for at most two seconds; never overlap workers.
  if (busy && parsed.data.output === 'wireframe' && !waiting) {
    waiting = true;
    try {
      const deadline = Date.now() + 2000;
      while (busy && Date.now() < deadline) {
        signal?.throwIfAborted();
        await new Promise<void>(resolve => setTimeout(resolve, 25));
      }
    } finally { waiting = false; }
  }
  if (busy) throw new AssistantServiceError('Source extraction is already running. Wait for it to finish, then regenerate.', 409);
  signal?.throwIfAborted();
  busy = true;
  let ownsChild = false;
  try {
    const { spawn } = await import('node:child_process');
    const { resolve, delimiter } = await import('node:path');
    const input = parsed.data;
    return await new Promise<Record<string, unknown>>((fulfil, reject) => {
      const child = spawn(process.env.XRAY_PYTHON_EXECUTABLE || 'python', ['-m', 'xray.assistant_geometry'], {
        cwd: process.cwd(), windowsHide: true, shell: false,
        env: { ...process.env, PYTHONPATH: [resolve('engine/python'), process.env.PYTHONPATH].filter(Boolean).join(delimiter) },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      ownsChild = true;
      const chunks: Buffer[] = []; let bytes = 0; let finished = false;
      const done = (error?: Error, value?: Record<string, unknown>) => {
        if (finished) return; finished = true;
        clearTimeout(timer); signal?.removeEventListener('abort', abort);
        if (error) { child.kill(); reject(error); } else fulfil(value!);
      };
      const abort = () => done(new AssistantServiceError('Source extraction cancelled.', 499));
      const timer = setTimeout(() => done(new AssistantServiceError('Source extraction timed out.', 504)), 45000);
      signal?.addEventListener('abort', abort, { once: true });
      child.on('error', () => done(new AssistantServiceError('The local source engine is unavailable. No geometry was generated.', 503)));
      child.stdin.on('error', () => done(new AssistantServiceError('The local source engine could not read the document.', 502)));
      child.stderr.resume();
      child.stdout.on('data', (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > 12 * 1024 * 1024) done(new AssistantServiceError(input.output === 'wireframe' ? 'This page exceeds the live wireframe result limit; no partial result was substituted.' : 'Source result too large; select a smaller area.', 413));
        else chunks.push(chunk);
      });
      child.on('close', code => {
        // Rejecting/aborting a request is not proof the worker has exited.
        // Retain single-worker ownership until its stdio and process close.
        busy = false;
        if (finished) return;
        try {
          const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (code !== 0 || value.error) throw new Error(sourceExtractionFailure(value.error));
          const matches = input.output === 'wireframe'
            ? value.schema === 'xray.source-wireframe/v1' && value.source?.sha256 === input.sha256 && value.pages?.length === 1 && value.pages[0].page === input.page
            : value.schema === 'xray.assistant-source-geometry/v1' && value.sourceSha256 === input.sha256 && value.page === input.page;
          if (!matches)
            throw new Error('The source result does not match the requested source.');
          done(undefined, value);
        } catch (error) { done(new AssistantServiceError(error instanceof Error ? error.message : 'Invalid source result.', 422)); }
      });
      if (signal?.aborted) abort(); else child.stdin.end(JSON.stringify(input));
    });
  } finally { if (!ownsChild) busy = false; }
}
