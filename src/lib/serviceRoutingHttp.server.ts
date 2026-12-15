import { spawn } from 'node:child_process';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolve } from 'node:path';

const addresses = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const requiredFiles = ['schedule.csv', 'sheet.svg', 'report.json'];
const allowedFiles = new Set([...requiredFiles, 'coordination.dxf', 'coordination.glb']);
const requiredBatchFiles = ['report.json', 'schedule.csv'];
const allowedBatchFiles = new Set([...requiredBatchFiles, 'delta.csv', 'coordination.dxf', 'coordination.glb']);
const batchZoneFilePattern =
  /^zone-(?!XR-)[a-zA-Z][a-zA-Z0-9_-]{0,19}\/(?:request\.json|report\.json|schedule\.csv|sheet\.svg|coordination\.dxf|coordination\.glb)$/;
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isBase64 = (v: unknown): v is string =>
  typeof v === 'string' && v.length > 0 && Buffer.from(v, 'base64').toString('base64') === v;
const parse = (bytes: Buffer): unknown => JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes));
const modules = {
  'service-routing': 'xray.service_protocol',
  'service-batch': 'xray.service_protocol',
  'site-context': 'xray.site_context',
} as const;
type PythonJob = {
  client: keyof typeof modules;
  args?: string[];
  maxInput: number;
  maxOutput: number;
  validRequest: (data: unknown) => boolean;
  validFiles?: (files: unknown) => boolean;
  result: (value: Record<string, unknown>, request: unknown) => unknown;
  invalid: string;
  tooLarge: string;
  detailLimit?: string;
  busy: string;
  timeout: string;
  unavailable: string;
};
type Run = (input: Buffer, signal: AbortSignal) => Promise<Buffer>;

function local(req: IncomingMessage, client: PythonJob['client']) {
  const { headers, socket } = req;
  const host = headers.host ?? '';
  return addresses.has(socket.remoteAddress ?? '') && addresses.has(socket.localAddress ?? '') &&
    /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host) &&
    headers.origin === 'http://' + host && headers['x-xray-client'] === client &&
    (headers['sec-fetch-site'] === undefined || headers['sec-fetch-site'] === 'same-origin') &&
    !Object.keys(headers).some(k => k === 'forwarded' || k.startsWith('x-forwarded-') || k === 'x-real-ip');
}

// The request only supplies JSON on stdin. It cannot choose the module, working directory or environment.
function runPython(input: Buffer, signal: AbortSignal, {client, args, maxOutput}: PythonJob): Promise<Buffer> {
  return new Promise((fulfil, reject) => {
    signal.throwIfAborted();
    const child = spawn(process.platform === 'win32' ? 'python' : 'python3', ['-B', '-m', modules[client], ...(args ?? [])], {
      cwd: resolve('engine/python'), windowsHide: true, shell: false,
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PYTHONNOUSERSITE: '1', PYTHONUTF8: '1' },
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const chunks: Buffer[] = [];
    let count = 0, failed = false;
    const stop = () => {
      if (!failed) { failed = true; child.kill('SIGKILL'); }
    };
    signal.addEventListener('abort', stop, { once: true });
    child.on('error', () => { failed = true; });
    child.stdin.on('error', stop);
    child.stdout.on('error', stop);
    child.stdout.on('data', (chunk: Buffer) => {
      count += chunk.length;
      if (count > maxOutput) stop();
      else if (!failed) chunks.push(chunk);
    });
    // Keep the slot until the process and its streams actually close.
    child.once('close', code => {
      signal.removeEventListener('abort', stop);
      if (failed || code !== 0) reject(new Error('Engine failed'));
      else fulfil(Buffer.concat(chunks));
    });
    child.stdin.end(input);
  });
}

function validFiles(files: unknown) {
  return record(files) && requiredFiles.every(k => Object.hasOwn(files, k)) &&
    Object.entries(files).every(([k, v]) => allowedFiles.has(k) && isBase64(v));
}

export function validBatchFiles(files: unknown) {
  return record(files) && requiredBatchFiles.every(k => Object.hasOwn(files, k)) &&
    Object.entries(files).every(([k, v]) =>
      (allowedBatchFiles.has(k) || batchZoneFilePattern.test(k)) && isBase64(v));
}

// Both local CAD jobs have identical origin, timeout and child-process boundaries.
// Each fixed endpoint has one slot so a preview cannot starve service routing.
export function localPythonPost(job: PythonJob) {
  let active = false;
  const start: Run = (input, signal) => runPython(input, signal, job);
  return async function serve(req: IncomingMessage, res: ServerResponse, run = start) {
    const reply = (status: number, data: unknown) => {
      if (res.destroyed || res.writableEnded) return;
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(JSON.stringify(data));
    };
    const refuse = (status: number, error: string) => reply(status, {error});
    if (!local(req, job.client)) return refuse(403, 'Use the local X-Ray server directly.');
    if (req.method !== 'POST') return refuse(405, 'Use POST.');
    if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
      return refuse(415, 'Expected JSON.');
    const invalid = () => refuse(400, job.invalid);
    const badOutput = () => refuse(502, 'The local engine returned an invalid result.');
    const chunks: Buffer[] = [];
    let size = 0, input: Buffer, data: unknown;
    try {
      for await (const chunk of req.iterator({destroyOnReturn: false})) {
        size += chunk.length;
        if (size > job.maxInput) {
          req.resume();
          return refuse(413, job.tooLarge);
        }
        chunks.push(chunk);
      }
      input = Buffer.concat(chunks);
      data = parse(input);
      if (!job.validRequest(data)) return invalid();
    } catch { return invalid(); }
    if (active) return refuse(409, job.busy);
    if (res.destroyed || req.aborted) return;
    active = true;
    const abort = new AbortController();
    const stop = () => abort.abort();
    const timer = setTimeout(stop, 15_000);
    res.once('close', stop);
    try {
      const output = await run(input, abort.signal);
      if (abort.signal.aborted) return refuse(504, job.timeout);
      if (output.length > job.maxOutput) return badOutput();
      let value: unknown;
      try { value = parse(output); } catch { return badOutput(); }
      if (!record(value)) return badOutput();
      if (value.error === 'detail-limit' && job.detailLimit) return refuse(400, job.detailLimit);
      if (typeof value.error === 'string') return invalid();
      if (value.ok === false && record(value.error)) {
        if (value.error.code === 'output-too-large') return badOutput();
        if (value.error.code === 'input-too-large') return refuse(413, job.tooLarge);
        return invalid();
      }
      if (job.validFiles && !job.validFiles(value.files)) return badOutput();
      const result = job.result(value, data);
      return result ? reply(200, result) : badOutput();
    } catch {
      if (abort.signal.aborted) return refuse(504, job.timeout);
      return refuse(503, job.unavailable);
    } finally {
      clearTimeout(timer);
      res.off('close', stop);
      active = false;
    }
  };
}

export const serveServiceRouting = localPythonPost({
  client: 'service-routing',
  maxInput: 8 * 1024 * 1024,
  maxOutput: 24 * 1024 * 1024,
  validRequest: data => record(data) && record(data.request) && (!('design' in data) || record(data.design)) &&
    Object.keys(data).every(k => k === 'request' || k === 'design'),
  validFiles,
  result: value => record(value.report) ? {report: value.report, files: value.files} : null,
  invalid: 'Check the service routing request and design.',
  tooLarge: 'The service routing request exceeds 8 MiB.',
  busy: 'A service routing job is already running.',
  timeout: 'Service routing timed out.',
  unavailable: 'The local Python routing engine is unavailable.',
});

export const serveServiceBatch = localPythonPost({
  client: 'service-batch',
  args: ['--batch'],
  maxInput: 8 * 1024 * 1024,
  maxOutput: 24 * 1024 * 1024,
  validRequest: data =>
    record(data) &&
    record(data.project) &&
    (!('zones' in data.project) || (Array.isArray(data.project.zones) && data.project.zones.length <= 64)) &&
    (!('design' in data) || data.design === null || record(data.design)) &&
    (!('previous' in data) || data.previous === null || record(data.previous)) &&
    Object.keys(data).every(k => k === 'project' || k === 'design' || k === 'previous'),
  validFiles: validBatchFiles,
  result: value =>
    value.ok === true &&
    value.schema === 'xray.service-batch-report/v1' &&
    record(value.report)
      ? { ok: true, schema: value.schema, report: value.report, files: value.files }
      : null,
  invalid: 'Check the service batch project, design and previous report.',
  tooLarge: 'The service batch request exceeds 8 MiB.',
  busy: 'A service batch job is already running.',
  timeout: 'Service batch coordination timed out.',
  unavailable: 'The local Python batch routing engine is unavailable.',
});
