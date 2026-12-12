import type { IncomingMessage, ServerResponse } from 'node:http';
import { isIP } from 'node:net';
import { z } from 'zod';
import { assistantRequestSchema, ASSISTANT_LIMITS } from '../studio/assistant/contract.ts';
import { chatGptState, prepareChatGptTurn, parseChatGptReply, ChatGptProtocolError } from '../studio/assistant/chatGptProtocol.ts';
import outputSchema from '../studio/assistant/chatGptOutput.json' with { type: 'json' };
import { chatGptCliConnection, chatGptCliTurn, ChatGptCliError } from './chatGptCli.server.ts';
import { assistantTurnGate } from './assistantTurnGate.ts';
import { containsSecret } from './secretBoundary.ts';

const actionSchema = z.object({ action: z.enum(['status', 'login', 'cancel', 'logout']) }).strict();
const localAddresses = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const cliStatus = { invalid: 400, pending: 409, unavailable: 503, signedOut: 503, cancelled: 499, timeout: 504, failed: 502 };
const bridge = { connect: chatGptCliConnection, turn: chatGptCliTurn };

// Mounted only on the Node preview/dev listener, before any SPA fallback. Never
// derive local authority from a forwarded hostname, a URL query or a request body.
function localRequest(request: IncomingMessage) {
  const { headers, socket } = request;
  const host = headers.host ?? '';
  const peer = socket.remoteAddress ?? '';
  return isIP(peer) && localAddresses.has(peer) && localAddresses.has(socket.localAddress ?? '') &&
    /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host) &&
    headers.origin === 'http://' + host && headers['x-xray-client'] === 'live-assistant' &&
    (!headers['sec-fetch-site'] || headers['sec-fetch-site'] === 'same-origin') &&
    !Object.keys(headers).some(k => k === 'forwarded' || k.startsWith('x-forwarded-') || k === 'x-real-ip');
}

export async function serveChatGpt(request: IncomingMessage, response: ServerResponse, cli = bridge) {
  const abort = new AbortController();
  const stop = () => { if (!response.writableEnded) abort.abort(); };
  const reply = (status: number, value: unknown) => {
    if (response.destroyed || response.writableEnded) return;
    response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    response.end(JSON.stringify(value));
  };
  const refuse = (status: number, error: string) => reply(status, { error, retryable: false });
  if (!localRequest(request)) return refuse(403, 'ChatGPT requires a direct connection to the local X-Ray server.');
  if (request.method !== 'POST') return refuse(405, 'Use the ChatGPT connection control.');
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
    return refuse(415, 'Expected JSON.');
  request.on('aborted', stop);
  response.on('close', stop);
  try {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > ASSISTANT_LIMITS.requestBytes) {
        request.resume();
        return refuse(413, 'Message too large.');
      }
      chunks.push(chunk);
    }
    const data: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
    const control = actionSchema.safeParse(data);
    if (control.success) return reply(200, chatGptState.parse(await cli.connect(control.data.action)));
    const parsed = assistantRequestSchema.safeParse(data);
    if (!parsed.success) return refuse(400, 'Invalid ChatGPT request.');
    const turn = prepareChatGptTurn(parsed.data);
    const slot = assistantTurnGate.acquire(turn.requestId);
    if (!slot.accepted) return refuse(409, 'A request is already running. Wait for it to finish.');
    try {
      abort.signal.throwIfAborted();
      const result = await cli.turn(turn, JSON.stringify(outputSchema), abort.signal);
      const answer = parseChatGptReply(parsed.data, result);
      if (containsSecret(answer)) return refuse(502, 'ChatGPT reply failed output validation.');
      return reply(200, answer);
    } finally { slot.release(); }
  } catch (error) {
    if (error instanceof ChatGptCliError) return refuse(cliStatus[error.code], error.message);
    if (error instanceof ChatGptProtocolError) return refuse(400, error.message);
    if (error instanceof SyntaxError) return refuse(400, 'Invalid JSON.');
    return refuse(502, 'ChatGPT is unavailable. Check the connection and try again.');
  } finally {
    request.off('aborted', stop);
    response.off('close', stop);
  }
}
