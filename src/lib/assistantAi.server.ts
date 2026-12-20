import { ASSISTANT_LIMITS, ASSISTANT_SYSTEM_INSTRUCTION, assistantRequestSchema, assistantResponseSchema, assistantSourceSchema, type AssistantResponse } from "../studio/assistant/contract.ts";
import { FRAMING_ALLOWANCE_TOKENS, boundOutputToCap, capLimitSentence, capLimitSentenceBytes, type InputBound } from "../studio/assistant/usageCost.ts";
import { containsSecret, redactSecrets } from "./secretBoundary.ts";
import { DEFAULT_EXECUTION_BUDGET } from "../studio/assistant/executionBudget.ts";
import { materialAiStatus } from "./materialAi.server.ts";
import { assistantTurnGate } from './assistantTurnGate.ts';

type Environment = Record<string, string | undefined>;
export class AssistantServiceError extends Error {
  readonly status: number;
  /** True only when the same request might succeed if sent again: the provider reported a server error, or the connection dropped (X-14). */
  readonly retryable: boolean;
  /** Structured facts the browser records with the failure, for example a refusal under the usage cap (X-11, review finding 10). */
  readonly detail?: { capRefusal: InputBound & { remainingTokens: number } };
  constructor(message: string, status = 400, retryable = false, detail?: AssistantServiceError["detail"]) { super(message); this.name = "AssistantServiceError"; this.status = status; this.retryable = retryable; this.detail = detail; }
}
export function assistantAiStatus(env: Environment = process.env) {
  const value = materialAiStatus(env);
  return { ...value, message: !value.configured ? "Assistant provider is not configured." : !value.available ? "The operator has disabled web assistant access." : "Gemini is configured. A request is sent only when you submit a message; configuration does not verify credentials." };
}
/** Origin protection is not account/tenant authorization; web access remains operator opt-in. */
export function allowAssistantRequest(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site"), origin = request.headers.get("origin");
  if (site && site !== "same-origin" && site !== "none") return false;
  return origin ? origin === new URL(request.url).origin : site === "same-origin";
}
export async function readAssistantBody(body: ReadableStream<Uint8Array> | null, limit: number): Promise<string> {
  if (!body) throw new AssistantServiceError("Assistant request or response is empty.");
  const reader = body.getReader(), decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0, raw = "";
  try {
    while (true) {
      const chunk = await reader.read(); if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > limit) { await reader.cancel(); throw new AssistantServiceError("Assistant request or response exceeds its size limit.", 413); }
      raw += decoder.decode(chunk.value, { stream: true });
    }
    return raw + decoder.decode();
  } finally { reader.releaseLock(); }
}
const wholeCount = (value: unknown): number | undefined => Number.isSafeInteger(value) && (value as number) >= 0 ? value as number : undefined;
/**
 * What a provider reported for one response (X-11). The total is passed on when it is a whole count. The input and output
 * counts are passed on only when both are whole counts and add up to that total, so a split is never inferred or rounded.
 */
export function reportedUsage(total: unknown, input: unknown, output: unknown): { totalTokens?: number; inputTokens?: number; outputTokens?: number } {
  const t = wholeCount(total);
  if (t === undefined) return {};
  const i = wholeCount(input), o = wholeCount(output);
  return i !== undefined && o !== undefined && i + o === t ? { totalTokens: t, inputTokens: i, outputTokens: o } : { totalTokens: t };
}
export function assistantFailure(error: unknown, env: Environment = process.env): { error: string; status: number; retryable: boolean; capRefusal?: InputBound & { remainingTokens: number } } {
  return error instanceof AssistantServiceError ? { error: redactSecrets(error.message, env), status: error.status, retryable: error.retryable, ...(error.detail?.capRefusal ? { capRefusal: error.detail.capRefusal } : {}) }
    : { error: "Assistant request failed. No action has been confirmed.", status: 400, retryable: false };
}
const utf8Bytes = (text: string) => new TextEncoder().encode(text).length;
type GeminiRequest = { contents: unknown; systemInstruction: { parts: Array<{ text: string }> }; tools?: unknown; toolConfig?: unknown };
/**
 * #239: Gemini 2.5/3 thinking models reject any model-role functionCall part that lacks a
 * thoughtSignature with HTTP 400 ("Function call is missing a thought_signature"). Host-injected
 * app-preflight tool calls (conversation.ts) have no provider-issued signature, so attach
 * Google's documented bypass sentinel ONLY when a model functionCall part has no signature;
 * every existing provider signature remains byte-identical.
 */
export function prepareContentsForGemini<T extends ReadonlyArray<{ role: string; parts: ReadonlyArray<Record<string, unknown>> }>>(contents: T): T {
  let changed = false;
  const out = contents.map((entry) => {
    if (entry.role !== "model") return entry;
    let entryChanged = false;
    const parts = entry.parts.map((part) => {
      if (part.functionCall && typeof part.thoughtSignature !== "string") {
        entryChanged = true;
        changed = true;
        return { ...part, thoughtSignature: "skip_thought_signature_validator" };
      }
      return part;
    });
    return entryChanged ? { ...entry, parts } : entry;
  });
  return (changed ? out : contents) as T;
}
/**
 * X-11, review finding 10: under a usage cap the input is Gemini's own count of this request, asked for before it is sent; the answer
 * may use only what the cap leaves after it, and a request that would leave too little is not sent. The limit sentence is a part of
 * its own, counted by its bytes at the largest value it can take. If Gemini cannot count, the bound is the request's size in bytes
 * (Gemini's tokenizer falls back to bytes, so it never makes more tokens than bytes). Grounded web search adds input Gemini does not
 * count beforehand, so that bound is not guaranteed; nor is a byte bound with images.
 */
async function boundToCap(gemini: GeminiRequest, remainingTokens: number, model: string, maxOutput: number, request: { contents: Array<{ parts: Array<{ inlineData?: unknown }> }>; webSearch: boolean },
  call: (method: string, body: string) => Promise<Response>): Promise<{ input: InputBound; maxOutputTokens: number }> {
  const images = request.contents.reduce((n, c) => n + c.parts.filter((p) => p.inlineData).length, 0), sentence = capLimitSentenceBytes(remainingTokens);
  const count = await call("countTokens", JSON.stringify({ generateContentRequest: { model: `models/${model}`, ...gemini } }))
    .then(async (r) => r.ok ? (await r.json() as { totalTokens?: unknown })?.totalTokens : null).catch(() => null);
  const input: InputBound = Number.isSafeInteger(count) && (count as number) >= 0
    ? { basis: "provider-count", inputTokens: (count as number) + sentence, images, guaranteed: !request.webSearch }
    : { basis: "utf8-bytes", inputTokens: utf8Bytes(JSON.stringify(gemini)) + utf8Bytes(JSON.stringify(gemini.tools ?? [])) + sentence + FRAMING_ALLOWANCE_TOKENS, images, guaranteed: images === 0 && !request.webSearch };
  const bound = boundOutputToCap({ cap: remainingTokens, reported: 0, input, maxOutput });
  if (!bound.send) throw new AssistantServiceError(`Stopped before the provider request: ${bound.reason.replace(/with the 0 tokens the provider has already reported for this task, that leaves/, "that leaves")}. Nothing was sent.`, 409, false, { capRefusal: { ...input, remainingTokens } });
  return { input, maxOutputTokens: bound.maxOutputTokens };
}

// Requests from independent chat sessions share a bounded provider gate.
export async function assistantAiTurn(raw: string, options: { env?: Environment; fetcher?: typeof fetch; signal?: AbortSignal } = {}): Promise<AssistantResponse> {
  const env = options.env ?? process.env, status = assistantAiStatus(env);
  if (!status.available) throw new AssistantServiceError(status.message, 503);
  if (new TextEncoder().encode(raw).length > ASSISTANT_LIMITS.requestBytes) throw new AssistantServiceError("Assistant request exceeds 12 MB.", 413);
  let request;
  try { request = assistantRequestSchema.parse(JSON.parse(raw)); } catch { throw new AssistantServiceError("Invalid assistant request contract."); }
  if (options.signal?.aborted) throw new AssistantServiceError("Assistant request cancelled.");
  const slot = assistantTurnGate.acquire(request.requestId);
  if (!slot.accepted) throw new AssistantServiceError(slot.reason === 'duplicate'
    ? "This assistant request is already running. Wait before retrying."
    : "The assistant is busy with three requests. Wait before retrying.", slot.reason === 'duplicate' ? 409 : 429);
  const budget = request.execution ?? DEFAULT_EXECUTION_BUDGET;
  const signal = options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(budget.timeoutMs)]) : AbortSignal.timeout(budget.timeoutMs);
  try {
    const tools = request.webSearch ? [{ google_search: {} }] : request.declarations.length ? [{ functionDeclarations: request.declarations }] : [];
    const call = (method: string, body: string) => (options.fetcher ?? fetch)(`https://generativelanguage.googleapis.com/v1beta/models/${status.model}:${method}`, {
      method: "POST", redirect: "error", signal, headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY || env.GOOGLE_API_KEY! }, body });
    const preparedContents = prepareContentsForGemini(request.contents);
    const gemini: GeminiRequest = { contents: preparedContents, systemInstruction: { parts: [{ text: ASSISTANT_SYSTEM_INSTRUCTION }] },
      ...(tools.length ? { tools } : {}), ...(!request.webSearch && request.declarations.length ? { toolConfig: { functionCallingConfig: { mode: "AUTO" } } } : {}) };
    let maxOutputTokens = budget.maxOutputTokens, capBound: AssistantResponse["capBound"];
    if (request.usageCap) {
      const bounded = await boundToCap(gemini, request.usageCap.remainingTokens, status.model, budget.maxOutputTokens, request, call);
      maxOutputTokens = bounded.maxOutputTokens;
      capBound = { ...bounded.input, maxOutputTokens };
      // The model is told the limit it is given, in a part of its own (counted above by its bytes at the largest value it could take).
      gemini.systemInstruction = { parts: [...gemini.systemInstruction.parts, { text: capLimitSentence(maxOutputTokens) }] };
    }
    const response = await call("generateContent", JSON.stringify({ ...gemini, generationConfig: { maxOutputTokens } })).catch(error => {
      // Only a request that never got an answer is an outage worth trying again (a dropped connection, a refused socket).
      if (signal.aborted) throw error;
      throw new AssistantServiceError("Assistant connection failed before the provider answered. No action has been confirmed.", 502, true);
    });
    if (!response.ok) {
      let hint = "";
      try {
        const rawErr = await response.text();
        const parsedErr = JSON.parse(rawErr) as { error?: { message?: unknown } };
        const msg = typeof parsedErr?.error?.message === "string" ? parsedErr.error.message : "";
        if (/token|exceed|too large|payload|size|limit/i.test(msg)) {
          hint = " The conversation payload exceeded the provider's request limit — retry your message and X-Ray will automatically optimise the conversation.";
        }
      } catch { /* ignore unparseable error bodies */ }
      throw new AssistantServiceError(
        `Gemini rejected the assistant request (HTTP ${response.status}).${hint || " Check provider access and quota."}`,
        response.status === 429 ? 429 : 502,
        response.status >= 500,
      );
    }
    const text = await readAssistantBody(response.body, ASSISTANT_LIMITS.responseBytes);
    if (signal.aborted) throw new AssistantServiceError("Assistant request cancelled or timed out.");
    let body;
    try { body = JSON.parse(text); } catch { throw new AssistantServiceError("Assistant returned invalid JSON.", 502); }
    const candidate = body?.candidates?.[0];
    if (candidate?.finishReason !== "STOP" || !candidate.content) {
      const reason = candidate?.finishReason;
      const detail = reason === "MAX_TOKENS" ? "Gemini reached the response length limit. Try a smaller drawing step."
        : reason === "MALFORMED_FUNCTION_CALL" ? "Gemini returned an invalid tool call. Retry this drawing step."
        : reason === "SAFETY" || reason === "RECITATION" ? "Gemini blocked this response."
        : "Gemini returned an incomplete response.";
      throw new AssistantServiceError(`${detail} This response was not executed; previously completed actions remain.`, 502);
    }
    const sources: Array<{title: string; url: string}> = [];
    if (request.webSearch) {
      for (const chunk of Array.isArray(candidate.groundingMetadata?.groundingChunks) ? candidate.groundingMetadata.groundingChunks : []) {
        const parsed = assistantSourceSchema.safeParse({ title: chunk?.web?.title ?? "Source", url: chunk?.web?.uri });
        if (parsed.success && !sources.some(s => s.url === parsed.data.url) && sources.length < 50) sources.push(parsed.data);
      }
    }
    const meta = body.usageMetadata;
    // Gemini bills thinking tokens as output, so they are counted with the candidate tokens.
    const thoughts = meta?.thoughtsTokenCount === undefined ? 0 : wholeCount(meta.thoughtsTokenCount), candidates = wholeCount(meta?.candidatesTokenCount);
    const checked = assistantResponseSchema.safeParse({ requestId: request.requestId, content: candidate.content, sources, model: status.model,
      ...reportedUsage(meta?.totalTokenCount, meta?.promptTokenCount, candidates !== undefined && thoughts !== undefined ? candidates + thoughts : undefined), ...(capBound ? { capBound } : {}) });
    if (!checked.success) throw new AssistantServiceError("Assistant returned unsupported or malformed content.", 502);
    const known = new Set(request.declarations.map(d => d.name));
    if (checked.data.content.parts.some(p => p.functionResponse || (p.functionCall && !known.has(p.functionCall.name)))) throw new AssistantServiceError("Assistant requested an undeclared tool or returned an invalid tool result.", 502);
    const encoded = JSON.stringify(checked.data);
    if (new TextEncoder().encode(encoded).length > ASSISTANT_LIMITS.responseBytes || containsSecret(checked.data, env)) throw new AssistantServiceError("Assistant response failed output validation.", 502);
    return checked.data;
  } catch (error) {
    if (signal.aborted) throw new AssistantServiceError("Assistant request cancelled or timed out.");
    if (error instanceof AssistantServiceError) throw error;
    // Anything else is an answer the provider did send but that could not be read (a body that is not UTF-8, a malformed tool call):
    // sending the same request again is not expected to help, so it is not marked retryable.
    throw new AssistantServiceError("Assistant returned invalid data. No action has been confirmed.", 502, false);
  } finally { slot.release(); }
}
