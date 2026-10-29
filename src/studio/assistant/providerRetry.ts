import { z } from 'zod';

/**
 * X-14: what the assistant does when the provider is unavailable.
 *
 * A provider request that failed changed nothing: tools run only after a response arrives, so sending the same request again
 * cannot repeat work (and a provider that answers with a tool call it already made is refused by call ID and by what the call
 * draws, see conversation.ts). The policy is therefore small and visible:
 *  - only a failure the route marked retryable (the provider reported a server error, or the connection dropped) is tried again;
 *    a refusal, a rate limit, a blocked or malformed answer, a timeout and a stop never are;
 *  - at most `retries` more attempts (two by default, zero to three, set in Assistant settings), each after a short wait that is
 *    shown in the chat with its reason, and Stop ends the wait at once;
 *  - every attempt is a provider request the same as the first, so the figures the provider reports for answered requests are the
 *    only usage recorded: a failed attempt reports none.
 */
export class AssistantTransportError extends Error {
  readonly retryable: boolean;
  readonly status: number | null;
  /** X-11, review finding 10: the route refused the request under the usage cap; its input bound and basis, for the task record. */
  readonly capRefusal: { basis: 'provider-count' | 'utf8-bytes'; inputTokens: number; images: number; guaranteed: boolean; remainingTokens: number } | null;
  constructor(message: string, options: { retryable?: boolean; status?: number | null; capRefusal?: AssistantTransportError['capRefusal'] } = {}) {
    super(message);
    this.name = 'AssistantTransportError';
    this.retryable = options.retryable ?? false;
    this.status = options.status ?? null;
    this.capRefusal = options.capRefusal ?? null;
  }
}

export const DEFAULT_RETRIES = 2;
export const MAX_RETRIES = 3;
/** Stored under the execution-limits family (it is one of those limits), so the persisted-store inventory already classes it as a setting, not data. */
export const RETRY_COUNT_KEY = 'xray:assistant-execution-budget:provider-retries:v1';
/** The wait before the first, second and third retry. Short on purpose: an outage that outlasts these is for the person to decide on. */
export const RETRY_DELAYS_MS: readonly number[] = [1500, 4000, 8000];
const retryCountSchema = z.number().int().min(0).max(MAX_RETRIES);

export function readRetryCount(storage?: Pick<Storage, 'getItem'> | null): number {
  try { const parsed = retryCountSchema.safeParse(JSON.parse(storage?.getItem(RETRY_COUNT_KEY) ?? 'null')); return parsed.success ? parsed.data : DEFAULT_RETRIES; } catch { return DEFAULT_RETRIES; }
}
export function saveRetryCount(storage: Pick<Storage, 'setItem'>, count: number): number {
  const parsed = retryCountSchema.parse(count);
  storage.setItem(RETRY_COUNT_KEY, JSON.stringify(parsed));
  return parsed;
}

export type RetryNotice = { attempt: number; of: number; delayMs: number; reason: string };

export const abortableSleep = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  signal.throwIfAborted();
  const done = () => { signal.removeEventListener('abort', stop); resolve(); };
  const stop = () => { clearTimeout(timer); reject(signal.reason ?? new DOMException('Aborted', 'AbortError')); };
  const timer = setTimeout(done, ms);
  signal.addEventListener('abort', stop, { once: true });
});

export async function withProviderRetries<T>(options: {
  retries: number;
  signal: AbortSignal;
  send: (attempt: number) => Promise<T>;
  /** Called with the retry about to be waited for, and with null when the retries have ended. */
  onWait: (notice: RetryNotice | null) => void | Promise<void>;
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
}): Promise<T> {
  const { retries, signal, send, onWait, sleep = abortableSleep } = options;
  try {
    for (let attempt = 1; ; attempt++) {
      signal.throwIfAborted();
      try { return await send(attempt); }
      catch (error) {
        const again = !signal.aborted && error instanceof AssistantTransportError && error.retryable && attempt <= retries;
        if (!again) {
          if (attempt > 1 && error instanceof AssistantTransportError) throw new AssistantTransportError(`${error.message} The assistant tried ${attempt} times and stopped. Nothing was changed by the failed attempts.`, { retryable: false, status: error.status });
          throw error;
        }
        const delayMs = RETRY_DELAYS_MS[Math.min(attempt - 1, RETRY_DELAYS_MS.length - 1)];
        await onWait({ attempt: attempt + 1, of: retries + 1, delayMs, reason: (error as Error).message });
        await sleep(delayMs, signal);
      }
    }
  } finally { await onWait(null); }
}
