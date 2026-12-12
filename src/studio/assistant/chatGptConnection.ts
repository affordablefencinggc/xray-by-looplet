import { AI_OFF_MESSAGE, isProjectAiOff } from '../aiPrivacy.ts';
import { safeErrorText } from '../../lib/credentialShapes.ts';
import { providerEndpoint } from './provider.ts';
import { CHATGPT_MODEL, chatGptState, parseChatGptReply, prepareChatGptTurn } from './chatGptProtocol.ts';
import type { AssistantRequest } from './contract.ts';

type ConnectionAction = 'status' | 'login' | 'cancel' | 'logout';

export async function chatGptConnection(action: ConnectionAction) {
  const inactive = (message: string) => ({
    provider: 'ChatGPT', model: CHATGPT_MODEL, configured: false, available: false, state: 'unavailable' as const, message,
  });
  if ((action === 'status' || action === 'login') && isProjectAiOff()) return inactive(AI_OFF_MESSAGE);
  try {
    let data: unknown;
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      const { invoke } = await import('@tauri-apps/api/core');
      data = await invoke('xray_chatgpt_connection', { action });
    } else {
      const response = await fetch(providerEndpoint('chatgpt'), {
        method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: { 'Content-Type': 'application/json', 'X-Xray-Client': 'live-assistant' },
        body: JSON.stringify({ action }),
      });
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json'))
        return inactive('Use X-Ray on this computer through the local server or desktop app.');
      data = await response.json();
    }
    const { state, message } = chatGptState.parse(data);
    const available = state === 'connected';
    return { state, provider: 'ChatGPT', model: CHATGPT_MODEL, configured: available, available,
      message: safeErrorText(message, 'Check the ChatGPT connection on this computer.') };
  } catch {
    return inactive('Could not check ChatGPT on this computer. Check the local X-Ray service and try again.');
  }
}

export async function nativeChatGptTurn(request: AssistantRequest, signal: AbortSignal) {
  const turn = prepareChatGptTurn(request);
  const { invoke } = await import('@tauri-apps/api/core');
  signal.throwIfAborted();
  const cancel = () => { void invoke('xray_chatgpt_cancel', { requestId: turn.requestId }).catch(() => {}); };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    const output = await invoke<Parameters<typeof parseChatGptReply>[1]>('xray_chatgpt_turn', { turn })
      .catch(error => { throw Error(safeErrorText(error, 'ChatGPT request failed. Check your connection.')); });
    signal.throwIfAborted();
    return parseChatGptReply(request, output);
  } finally { signal.removeEventListener('abort', cancel); }
}
