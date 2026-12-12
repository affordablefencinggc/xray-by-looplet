import { spawn } from 'node:child_process';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolve } from 'node:path';

const addresses = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const maxInput = 8 * 1024 * 1024, maxOutput = 24 * 1024 * 1024;
const requiredFiles = ['schedule.csv', 'sheet.svg', 'report.json'];
const allowedFiles = new Set([...requiredFiles, 'coordination.dxf', 'coordination.glb']);
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const parse = (bytes: Buffer): unknown => JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes));
let active = false;

function local(req: IncomingMessage) {
  const { headers, socket } = req;
  const host = headers.host ?? '';
  return addresses.has(socket.remoteAddress ?? '') && addresses.has(socket.localAddress ?? '') &&
    /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host) &&
    headers.origin === 'http://' + host && headers['x-xray-client'] === 'service-routing' &&
    (headers['sec-fetch-site'] === undefined || headers['sec-fetch-site'] === 'same-origin') &&
    !Object.keys(headers).some(k => k === 'forwarded' || k.startsWith('x-forwarded-') || k === 'x-real-ip');
}

// The request only supplies JSON on stdin. It cannot choose the module, working directory or environment.
function runPython(input: Buffer, signal: AbortSignal): Promise<Buffer> {
  return new Promise((fulfil, reject) => {
    signal.throwIfAborted();
    const child = spawn(process.platform === 'win32' ? 'python' : 'python3', ['-B', '-m', 'xray.service_protocol'], {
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
    Object.entries(files).every(([k, v]) => allowedFiles.has(k) && typeof v === 'string' &&
      v.length > 0 && Buffer.from(v, 'base64').toString('base64') === v);
}

export async function serveServiceRouting(req: IncomingMessage, res: ServerResponse, run = runPython) {
  const reply = (status: number, data: unknown) => {
    if (res.destroyed || res.writableEnded) return;
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(JSON.stringify(data));
  };
  const refuse = (status: number, error: string) => reply(status, {error});
  if (!local(req)) return refuse(403, 'Use the local X-Ray server directly.');
  if (req.method !== 'POST') return refuse(405, 'Use POST.');
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
    return refuse(415, 'Expected JSON.');
  const invalid = () => refuse(400, 'Check the service routing request and design.');
  const badOutput = () => refuse(502, 'The local engine returned an invalid result.');
  const chunks: Buffer[] = [];
  let size = 0, input: Buffer;
  try {
    for await (const chunk of req.iterator({destroyOnReturn: false})) {
      size += chunk.length;
      if (size > maxInput) {
        req.resume();
        return refuse(413, 'The service routing request exceeds 8 MiB.');
      }
      chunks.push(chunk);
    }
    input = Buffer.concat(chunks);
    const data = parse(input);
    if (!record(data) || !record(data.request) || ('design' in data && !record(data.design)) ||
        Object.keys(data).some(k => k !== 'request' && k !== 'design')) return invalid();
  } catch { return invalid(); }
  if (active) return refuse(409, 'A service routing job is already running.');
  if (res.destroyed || req.aborted) return;
  active = true;
  const abort = new AbortController();
  const stop = () => abort.abort();
  const timer = setTimeout(stop, 15_000);
  res.once('close', stop);
  try {
    const output = await run(input, abort.signal);
    if (abort.signal.aborted) return refuse(504, 'Service routing timed out.');
    if (output.length > maxOutput) return badOutput();
    let value: unknown;
    try { value = parse(output); } catch { return badOutput(); }
    if (!record(value)) return badOutput();
    if (typeof value.error === 'string') return invalid();
    if (!record(value.report) || !validFiles(value.files)) return badOutput();
    return reply(200, {report: value.report, files: value.files});
  } catch {
    if (abort.signal.aborted) return refuse(504, 'Service routing timed out.');
    return refuse(503, 'The local Python routing engine is unavailable.');
  } finally {
    clearTimeout(timer);
    res.off('close', stop);
    active = false;
  }
}
