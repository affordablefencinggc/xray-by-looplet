import { z } from 'zod';
import { AssistantServiceError } from './assistantAi.server.ts';

/**
 * Local-only bridge that asks the Python engine to draw a DXF as a vector PDF
 * view (engine/python/xray/cad_view.py). Same posture as sourceGeometry.server:
 * strict schema, one job at a time, bounded time and output, and the result is
 * only accepted when it is bound to the exact bytes that were sent.
 */
export const cadViewRequestSchema = z.object({
  dxfBase64: z.string().min(4).max(40 * 1024 * 1024).regex(/^[A-Za-z0-9+/]*={0,2}$/),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();

const MAX_RESULT_BYTES = 28 * 1024 * 1024;
const TIMEOUT_MS = 60_000;

let busy = false;
export async function cadView(raw: unknown, signal?: AbortSignal) {
  const parsed = cadViewRequestSchema.safeParse(raw);
  if (!parsed.success) throw new AssistantServiceError('Invalid CAD view request.', 400);
  if (busy) throw new AssistantServiceError('A CAD view is already being drawn.', 409);
  signal?.throwIfAborted();
  busy = true;
  try {
    const { spawn } = await import('node:child_process');
    const { resolve, delimiter } = await import('node:path');
    const input = parsed.data;
    return await new Promise<Record<string, unknown>>((fulfil, reject) => {
      const child = spawn(process.env.XRAY_PYTHON_EXECUTABLE || 'python', ['-m', 'xray.cad_view'], {
        cwd: process.cwd(), windowsHide: true, shell: false,
        env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', PYTHONPATH: [resolve('engine/python'), process.env.PYTHONPATH].filter(Boolean).join(delimiter) },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      const chunks: Buffer[] = []; let bytes = 0; let finished = false;
      const done = (error?: Error, value?: Record<string, unknown>) => {
        if (finished) return; finished = true;
        clearTimeout(timer); signal?.removeEventListener('abort', abort);
        if (error) { child.kill(); reject(error); } else fulfil(value!);
      };
      const abort = () => done(new AssistantServiceError('CAD view cancelled.', 499));
      const timer = setTimeout(() => done(new AssistantServiceError('Drawing the CAD view timed out.', 504)), TIMEOUT_MS);
      signal?.addEventListener('abort', abort, { once: true });
      child.on('error', () => done(new AssistantServiceError('The Python engine is unavailable. No CAD view was drawn.', 503)));
      child.stdin.on('error', () => done(new AssistantServiceError('The Python engine could not read the drawing.', 502)));
      child.stderr.resume();
      child.stdout.on('data', (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > MAX_RESULT_BYTES) done(new AssistantServiceError('This drawing is too large to draw as one sheet.', 413));
        else chunks.push(chunk);
      });
      child.on('close', code => {
        if (finished) return;
        try {
          const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (value.error) throw new AssistantServiceError(String(value.error).slice(0, 300), 422);
          if (code !== 0) throw new AssistantServiceError('The Python engine could not draw this drawing.', 422);
          if (value.schema !== 'xray.cad-view/v1' || value.sourceSha256 !== input.sha256)
            throw new AssistantServiceError('The CAD view does not match the drawing that was sent.', 422);
          done(undefined, value);
        } catch (error) {
          done(error instanceof AssistantServiceError ? error : new AssistantServiceError('Invalid result from the Python engine.', 422));
        }
      });
      if (signal?.aborted) abort(); else child.stdin.end(JSON.stringify(input));
    });
  } finally { busy = false; }
}
