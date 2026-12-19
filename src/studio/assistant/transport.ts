import { assistantRequestSchema, assistantResponseSchema, type AssistantRequest, type AssistantResponse } from './contract.ts';
import { safeErrorText } from '../../lib/credentialShapes.ts';
import { chatGptConnection, nativeChatGptTurn } from './chatGptConnection.ts';
import { claudeConnection, nativeClaudeTurn } from './claudeConnection.ts';
import { geminiOAuthConnection, nativeGeminiOAuthTurn } from './geminiOAuthConnection.ts';
import { readReportedTokenCap } from './usageCost.ts';
import { providerEndpoint, providerLabel, providerToolError, useAssistantProvider, type AssistantProvider } from './provider.ts';
import { AssistantTransportError } from './providerRetry.ts';
import { AI_OFF_MESSAGE, isProjectAiOff } from '../aiPrivacy.ts';
import { z } from 'zod';
/** X-11, review finding 10: a route's refusal under the usage cap, recorded in the task record when it arrives. */
const capRefusalSchema = z.object({ basis: z.enum(['provider-count', 'utf8-bytes']), inputTokens: z.number().int().nonnegative().safe(), images: z.number().int().nonnegative().safe(), guaranteed: z.boolean(), remainingTokens: z.number().int().nonnegative().safe() }).strict();
const native = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
/** Tauri rejects with the command's message string; keep that message instead of a generic failure. */
const nativeError = (error: unknown): never => { throw error instanceof Error ? error : Error(typeof error === 'string' && error ? error : 'Assistant request failed in the desktop app.'); };
/** X-11, review finding 10: the web Gemini route counts a capped request's input with Gemini before sending it; every other path is bounded in the browser by bytes. */
export const providerCountsInput = (provider: AssistantProvider): boolean => provider === 'gemini' && !native();
export const SERVER_UNREACHABLE_MESSAGE = "The X-Ray server isn't running. Restart it.";

export type ServerHealthStatus = {
  ok: boolean;
  pid?: number;
  uptimeSec?: number;
  envReady?: boolean;
};

export async function checkServerHealth(signal?: AbortSignal): Promise<ServerHealthStatus> {
  if (native()) return { ok: true };
  try {
    const timeoutSignal = !signal && typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(3000)
      : undefined;
    const response = await fetch('/api/health', { cache: 'no-store', signal: signal ?? timeoutSignal });
    if (!response.ok) return { ok: false };
    const data = await response.json().catch(() => null) as Record<string, unknown> | null;
    if (!data || data.ok !== true) return { ok: false };
    return {
      ok: true,
      pid: typeof data.pid === 'number' ? data.pid : undefined,
      uptimeSec: typeof data.uptimeSec === 'number' ? data.uptimeSec : undefined,
      envReady: typeof data.envReady === 'boolean' ? data.envReady : undefined,
    };
  } catch {
    return { ok: false };
  }
}

function extractProjectIdFromRequest(request: AssistantRequest): string | null {
  for (let i = request.contents.length - 1; i >= 0; i--) {
    const content = request.contents[i];
    if (!content || content.role !== 'user') continue;
    for (const part of content.parts) {
      if (typeof part.text !== 'string') continue;
      const match = /^Current X-Ray project ID:\s*([^\r\n]+)/m.exec(part.text);
      if (match?.[1]?.trim()) return match[1].trim();
    }
  }
  return null;
}

/**
 * Use the selected provider; each provider has its own route and never reroutes to another.
 */
export async function assistantStatus(
  provider: AssistantProvider = useAssistantProvider.getState().provider,
  projectId?: string | null,
) {
  if (isProjectAiOff(projectId)) {
    return {
      provider: providerLabel(provider),
      model: '',
      configured: false,
      available: false,
      message: AI_OFF_MESSAGE,
    };
  }
  if (provider === 'chatgpt') return chatGptConnection('status');
  if (provider === 'claude') return claudeConnection('status');
  if (provider === 'gemini-oauth') return geminiOAuthConnection('status');
  if (native()) { const { invoke } = await import('@tauri-apps/api/core'); return invoke<{ provider: string; model: string; configured: boolean; available: boolean; message: string }>(provider === 'minimax' ? 'xray_minimax_status' : 'xray_assistant_status').catch(nativeError); }
  const response = await fetch(providerEndpoint(provider), { cache: 'no-store' }).catch(async () => {
    const health = await checkServerHealth().catch(() => ({ ok: false }));
    throw Error(health.ok ? 'Assistant service status unavailable.' : SERVER_UNREACHABLE_MESSAGE);
  });
  if (!response.ok) {
    if (response.status >= 500) {
      const health = await checkServerHealth().catch(() => ({ ok: false }));
      if (!health.ok) throw Error(SERVER_UNREACHABLE_MESSAGE);
    }
    throw Error('Assistant service status unavailable.');
  }
  return response.json() as Promise<{ provider: string; model: string; configured: boolean; available: boolean; message: string }>;
}
export async function assistantTurn(
  request: AssistantRequest,
  signal: AbortSignal,
  provider: AssistantProvider = useAssistantProvider.getState().provider,
  projectId?: string | null,
): Promise<AssistantResponse> {
  signal.throwIfAborted();
  if (isProjectAiOff(projectId ?? extractProjectIdFromRequest(request))) {
    throw new AssistantTransportError(AI_OFF_MESSAGE, { retryable: false });
  }
  if (provider === 'chatgpt') {
    // Codex exec has no hard output token limit. Preserve the user's cap by
    // refusing the turn before dispatch instead of silently overspending.
    if (request.usageCap || readReportedTokenCap(typeof localStorage === 'undefined' ? undefined : localStorage) !== null)
      throw new AssistantTransportError('ChatGPT cannot enforce the configured token cap. Choose another provider. Nothing was sent.', { retryable: false });
    if (native()) return nativeChatGptTurn(request, signal);
  }
  if (provider === 'claude') {
    if (request.usageCap || readReportedTokenCap(typeof localStorage === 'undefined' ? undefined : localStorage) !== null)
      throw new AssistantTransportError('Claude cannot enforce the configured token cap. Choose another provider. Nothing was sent.', { retryable: false });
    if (native()) return nativeClaudeTurn(request, signal);
  }
  if (provider === 'gemini-oauth') {
    if (request.usageCap || readReportedTokenCap(typeof localStorage === 'undefined' ? undefined : localStorage) !== null)
      throw new AssistantTransportError('Gemini (Google login) cannot enforce the configured token cap. Choose another provider. Nothing was sent.', { retryable: false });
    if (native()) return nativeGeminiOAuthTurn(request, signal);
  }
  if (provider !== 'gemini' && provider !== 'chatgpt' && request.webSearch) throw Error(providerToolError(provider, 'web_search'));
  const body = JSON.stringify(assistantRequestSchema.parse(request));
  let result: unknown;
  if (native()) {
    const { invoke } = await import('@tauri-apps/api/core');
    const cancel = () => { void invoke('xray_cancel_assistant', { requestId: request.requestId }).catch(() => {}); };
    signal.addEventListener('abort', cancel, { once: true });
    try { signal.throwIfAborted(); result = await invoke(provider === 'minimax' ? 'xray_minimax_turn' : 'xray_assistant_turn', { requestJson: body }).catch(nativeError); }
    finally { signal.removeEventListener('abort', cancel); }
  } else {
    // A dropped connection is an outage (trying again can help). A stop is not: it is passed on untouched.
    const response = await fetch(providerEndpoint(provider), { method: 'POST', headers: { 'Content-Type': 'application/json', ...(provider === 'chatgpt' ? { 'X-Xray-Client': 'live-assistant' } : {}) }, body, signal, redirect: 'error' })
      .catch(async (error) => {
        if (signal.aborted) throw error;
        const health = await checkServerHealth().catch(() => ({ ok: false }));
        throw new AssistantTransportError(
          health.ok ? 'Could not reach the assistant provider service. Trying again shortly.' : SERVER_UNREACHABLE_MESSAGE,
          { retryable: true },
        );
      });
    let data: { error?: unknown; retryable?: unknown; capRefusal?: unknown } = {}, hadJson = true;
    try { data = await response.json(); } catch { hadJson = false; if (response.ok) throw Error('Assistant returned an unreadable response.'); }
    if (!response.ok) {
      // The route says whether the provider was down (true) or refused (false). A JSON answer that does not say is not guessed at. With no JSON body at all
      // (a proxy or gateway answered instead of the route) a server error is an outage.
      if (!hadJson && response.status >= 502) {
        const health = await checkServerHealth().catch(() => ({ ok: false }));
        if (!health.ok) throw new AssistantTransportError(SERVER_UNREACHABLE_MESSAGE, { retryable: true, status: response.status });
      }
      const retryable = typeof data.retryable === 'boolean' ? data.retryable : !hadJson && response.status >= 500;
      const refusal = capRefusalSchema.safeParse(data.capRefusal);
      throw new AssistantTransportError(safeErrorText(data.error, `Assistant request failed (${response.status}).`), { retryable, status: response.status, capRefusal: refusal.success ? refusal.data : null });
    }
    result = data;
  }
  signal.throwIfAborted();
  const parsed = assistantResponseSchema.parse(result);
  if (parsed.requestId !== request.requestId) throw Error('Assistant response identity mismatch.');
  if (provider === 'chatgpt' && parsed.model !== 'ChatGPT-Codex') throw Error('ChatGPT provider mismatch.');
  return parsed;
}
