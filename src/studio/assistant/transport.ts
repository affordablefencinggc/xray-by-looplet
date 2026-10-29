import { assistantRequestSchema, assistantResponseSchema, type AssistantRequest, type AssistantResponse } from './contract.ts';
import { safeErrorText } from '../../lib/credentialShapes.ts';
import { providerEndpoint, providerToolError, useAssistantProvider, type AssistantProvider } from './provider.ts';
import { AssistantTransportError } from './providerRetry.ts';
import { z } from 'zod';
/** X-11, review finding 10: a route's refusal under the usage cap, recorded in the task record when it arrives. */
const capRefusalSchema = z.object({ basis: z.enum(['provider-count', 'utf8-bytes']), inputTokens: z.number().int().nonnegative().safe(), images: z.number().int().nonnegative().safe(), guaranteed: z.boolean(), remainingTokens: z.number().int().nonnegative().safe() }).strict();
const native = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
/** Tauri rejects with the command's message string; keep that message instead of a generic failure. */
const nativeError = (error: unknown): never => { throw error instanceof Error ? error : Error(typeof error === 'string' && error ? error : 'Assistant request failed in the desktop app.'); };
/** X-11, review finding 10: the web Gemini route counts a capped request's input with Gemini before sending it; every other path is bounded in the browser by bytes. */
export const providerCountsInput = (provider: AssistantProvider): boolean => provider === 'gemini' && !native();
/**
 * Use the selected provider; each provider has its own route and never reroutes to another.
 */
export async function assistantStatus(provider: AssistantProvider = useAssistantProvider.getState().provider) {
  if (native()) { const { invoke } = await import('@tauri-apps/api/core'); return invoke<{ provider: string; model: string; configured: boolean; available: boolean; message: string }>(provider === 'minimax' ? 'xray_minimax_status' : 'xray_assistant_status').catch(nativeError); }
  const response = await fetch(providerEndpoint(provider), { cache: 'no-store' });
  if (!response.ok) throw Error('Assistant service status unavailable.');
  return response.json() as Promise<{ provider: string; model: string; configured: boolean; available: boolean; message: string }>;
}
export async function assistantTurn(request: AssistantRequest, signal: AbortSignal, provider: AssistantProvider = useAssistantProvider.getState().provider): Promise<AssistantResponse> {
  signal.throwIfAborted();
  if (provider === 'minimax' && request.webSearch) throw Error(providerToolError(provider, 'web_search'));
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
    const response = await fetch(providerEndpoint(provider), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal })
      .catch(error => { if (signal.aborted) throw error; throw new AssistantTransportError('Could not reach the assistant service. Check the connection.', { retryable: true }); });
    let data: { error?: unknown; retryable?: unknown; capRefusal?: unknown } = {}, hadJson = true;
    try { data = await response.json(); } catch { hadJson = false; if (response.ok) throw Error('Assistant returned an unreadable response.'); }
    if (!response.ok) {
      // The route says whether the provider was down (true) or refused (false). A JSON answer that does not say is not guessed at. With no JSON body at all
      // (a proxy or gateway answered instead of the route) a server error is an outage.
      const retryable = typeof data.retryable === 'boolean' ? data.retryable : !hadJson && response.status >= 500;
      const refusal = capRefusalSchema.safeParse(data.capRefusal);
      throw new AssistantTransportError(safeErrorText(data.error, `Assistant request failed (${response.status}).`), { retryable, status: response.status, capRefusal: refusal.success ? refusal.data : null });
    }
    result = data;
  }
  signal.throwIfAborted();
  const parsed = assistantResponseSchema.parse(result);
  if (parsed.requestId !== request.requestId) throw Error('Assistant response identity mismatch.');
  return parsed;
}
