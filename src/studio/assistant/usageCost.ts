import { z } from 'zod';
import type { AssistantContent } from './contract.ts';

/**
 * X-11: per-operation usage and cost of the assistant. The provider reports tokens per response and the task record keeps them,
 * so an operation's usage is the provider's own figure. When the provider also reports how many were input and how many were
 * output (and the two add up to its total) the record keeps that split. The app never knows a price: the operator types one rate
 * (a single price per million tokens, or an input price and an output price, plus the currency and where it came from) and cost
 * is that arithmetic, rounded UP to four decimals once at the end. With no rate entered no cost is shown; with any response that
 * reported no tokens the figure is labelled a minimum. A second, separate setting caps the tokens the provider has reported for
 * one task: before each further provider request the running reported total is compared with it.
 */
export const COST_RATE_KEY = 'xray:assistant-cost-rate:v1';
const currency = z.string().regex(/^[A-Z]{3}$/, 'Use a three-letter currency code.');
const perMillion = (message: string) => z.string().regex(/^(?:0|[1-9]\d{0,7})(?:\.\d{1,6})?$/, message).refine(v => /[1-9]/.test(v), 'The rate must be above zero.');
const source = z.string().trim().min(1, 'Say where this rate comes from.').max(300);
/** One price for every token. */
export const blendedRateSchema = z.object({ currency, perMillionTokens: perMillion('Enter the amount per million tokens with up to six decimals.'), source }).strict();
/** Separate prices for input and output tokens. */
export const splitRateSchema = z.object({
  currency,
  inputPerMillionTokens: perMillion('Enter the input price per million tokens with up to six decimals.'),
  outputPerMillionTokens: perMillion('Enter the output price per million tokens with up to six decimals.'),
  source,
}).strict();
/** Either one price, or an input price and an output price: never both kinds and never half of the second. */
export const costRateSchema = z.union([blendedRateSchema, splitRateSchema]);
export type CostRate = z.infer<typeof costRateSchema>;
type SplitRate = z.infer<typeof splitRateSchema>;
const isSplit = (rate: CostRate): rate is SplitRate => 'inputPerMillionTokens' in rate;
export const COST_RATE_EVENT = 'xray:assistant-cost-rate';
/** `inputTokens`, `outputTokens` and `splitResponses` cover only the responses whose split the provider reported and which added up to its total. */
export type TokenUsage = { total: number; recordedResponses: number; missingResponses: number; inputTokens?: number; outputTokens?: number; splitResponses?: number };

export function readCostRate(storage?: Pick<Storage, 'getItem'> | null): CostRate | null {
  try { const parsed = costRateSchema.safeParse(JSON.parse(storage?.getItem(COST_RATE_KEY) || 'null')); return parsed.success ? parsed.data : null; } catch { return null; }
}
export function saveCostRate(storage: Pick<Storage, 'setItem' | 'removeItem'>, rate: CostRate | null) {
  if (rate === null) { storage.removeItem(COST_RATE_KEY); return null; }
  const parsed = costRateSchema.parse(rate);
  storage.setItem(COST_RATE_KEY, JSON.stringify(parsed));
  return parsed;
}

/** What one provider response adds to a task's usage. A split that does not add up to the response's total is not trusted. */
export function addResponseUsage(usage: TokenUsage | undefined, response: { totalTokens?: number; inputTokens?: number; outputTokens?: number }): TokenUsage {
  const base = usage ?? { total: 0, recordedResponses: 0, missingResponses: 0 };
  const reported = response.totalTokens !== undefined;
  const split = reported && response.inputTokens !== undefined && response.outputTokens !== undefined && response.inputTokens + response.outputTokens === response.totalTokens;
  return {
    total: base.total + (response.totalTokens ?? 0),
    recordedResponses: base.recordedResponses + (reported ? 1 : 0),
    missingResponses: base.missingResponses + (reported ? 0 : 1),
    inputTokens: (base.inputTokens ?? 0) + (split ? response.inputTokens! : 0),
    outputTokens: (base.outputTokens ?? 0) + (split ? response.outputTokens! : 0),
    splitResponses: (base.splitResponses ?? 0) + (split ? 1 : 0),
  };
}

const SCALE = 6;
const scaled = (value: string) => { const [whole, fraction = ''] = value.split('.'); return BigInt(whole + fraction.padEnd(SCALE, '0')); };
const DIVISOR = 10n ** BigInt(SCALE) * 1_000_000n;
/** tokens x rate per million, in ten-thousandths of the currency, carried undivided so several parts can be added before one round-up. */
const unrounded = (tokens: number, perMillionTokens: string) => BigInt(tokens) * scaled(perMillionTokens) * 10_000n;
const roundUp = (numerator: bigint) => (numerator + DIVISOR - 1n) / DIVISOR;
/** tokens x rate per million, in ten-thousandths of the currency, rounded UP. A blended rate only. */
export function costInTenThousandths(tokens: number, rate: { perMillionTokens: string }): bigint {
  return roundUp(unrounded(tokens, rate.perMillionTokens));
}
const format = (units: bigint) => { const digits = units.toString().padStart(5, '0'); return `${digits.slice(0, -4)}.${digits.slice(-4)}`; };

export type TokenSplit = { input: number; output: number; unsplit: number };
export type OperationCost =
  | { status: 'no-usage' } | { status: 'no-rate'; tokens: number; split?: TokenSplit }
  | { status: 'reported' | 'minimum'; tokens: number; amount: string; currency: string; rate: CostRate; split?: TokenSplit };

/** How many of an operation's tokens the provider split into input and output, and how many it did not. */
function tokenSplit(usage: TokenUsage): TokenSplit {
  const input = usage.splitResponses ? usage.inputTokens ?? 0 : 0, output = usage.splitResponses ? usage.outputTokens ?? 0 : 0;
  return { input, output, unsplit: usage.total - input - output };
}

export function operationCost(usage: TokenUsage | undefined, rate: CostRate | null): OperationCost {
  if (!usage || !usage.recordedResponses) return { status: 'no-usage' };
  const split = usage.splitResponses ? tokenSplit(usage) : undefined;
  if (!rate) return { status: 'no-rate', tokens: usage.total, ...(split ? { split } : {}) };
  let numerator: bigint;
  if (isSplit(rate)) {
    const parts = tokenSplit(usage);
    const higher = scaled(rate.inputPerMillionTokens) >= scaled(rate.outputPerMillionTokens) ? rate.inputPerMillionTokens : rate.outputPerMillionTokens;
    numerator = unrounded(parts.input, rate.inputPerMillionTokens) + unrounded(parts.output, rate.outputPerMillionTokens) + unrounded(parts.unsplit, higher);
  } else numerator = unrounded(usage.total, rate.perMillionTokens);
  return { status: usage.missingResponses ? 'minimum' : 'reported', tokens: usage.total, amount: format(roundUp(numerator)), currency: rate.currency, rate, ...(split ? { split } : {}) };
}

const count = (value: number) => value.toLocaleString('en-US');
export function describeCost(cost: OperationCost): string {
  if (cost.status === 'no-usage') return 'Usage not reported by the provider';
  const split = cost.split ? ` (${count(cost.split.input)} input, ${count(cost.split.output)} output${cost.split.unsplit > 0 ? `, ${count(cost.split.unsplit)} with no split` : ''})` : '';
  const reported = `${count(cost.tokens)} tokens reported by the provider${split}`;
  if (cost.status === 'no-rate') return `${reported} | cost not shown: no rate entered`;
  const rate = cost.rate;
  const priced = isSplit(rate)
    ? `at ${rate.currency} ${rate.inputPerMillionTokens} per million input tokens and ${rate.currency} ${rate.outputPerMillionTokens} per million output tokens (${rate.source})`
    : `at ${rate.currency} ${rate.perMillionTokens} per million tokens (${rate.source})`;
  const unsplit = isSplit(rate) ? (cost.split ? cost.split.unsplit : cost.tokens) : 0;
  const note = unsplit > 0 ? ` | ${count(unsplit)} tokens had no input and output split and are priced at the higher rate` : '';
  return `${reported} | ${cost.status === 'minimum' ? 'at least ' : ''}${cost.currency} ${cost.amount} ${priced}${note}`;
}

/** Stored under the execution-limits family (it is one of those limits), so the persisted-store inventory already classes it as a setting, not data. */
export const REPORTED_TOKEN_CAP_KEY = 'xray:assistant-execution-budget:reported-token-cap:v1';
const reportedCapSchema = z.number().int().min(1000).max(1_000_000_000);
/** The most tokens the provider may have reported for one task before the next provider request is refused; null means no cap. */
export function readReportedTokenCap(storage?: Pick<Storage, 'getItem'> | null): number | null {
  try { const parsed = reportedCapSchema.safeParse(JSON.parse(storage?.getItem(REPORTED_TOKEN_CAP_KEY) || 'null')); return parsed.success ? parsed.data : null; } catch { return null; }
}
export function saveReportedTokenCap(storage: Pick<Storage, 'setItem' | 'removeItem'>, cap: number | null) {
  if (cap === null) { storage.removeItem(REPORTED_TOKEN_CAP_KEY); return null; }
  const parsed = reportedCapSchema.parse(cap);
  storage.setItem(REPORTED_TOKEN_CAP_KEY, JSON.stringify(parsed));
  return parsed;
}
/** True when the provider has already reported at least the cap for this task. Provider-reported tokens only: nothing estimated. */
export function reportedCapReached(usage: TokenUsage | undefined, cap: number | null): boolean {
  return cap !== null && usage !== undefined && usage.total >= cap;
}

/** The fewest output tokens a capped request may be sent with: the execution budget's own minimum for an answer. */
export const MIN_CAPPED_OUTPUT_TOKENS = 1024;
/** Template text a provider may put around the messages and tools it is sent (role markers, a tool header), counted on top of the bytes. */
export const FRAMING_ALLOWANCE_TOKENS = 1024;
/** What the input figure of a capped request is: the provider's own count of it before sending, or its size in UTF-8 bytes. */
export type InputBasis = 'provider-count' | 'utf8-bytes';
export type InputBound = { basis: InputBasis; inputTokens: number; images: number; guaranteed: boolean };
const utf8Bytes = (text: string) => new TextEncoder().encode(text).length;
/**
 * Review finding 10: an upper bound on what the provider can count as this request's input, without the provider's tokenizer. A
 * byte-level tokenizer never makes more tokens than there are bytes, and everything the provider reads is in the request or in the
 * operating manual its route adds. The declarations are counted a second time (a provider may render them again, for example
 * indented) and FRAMING_ALLOWANCE_TOKENS covers the template text around messages and tools. An image's base64 bytes are in the count
 * but its token cost is the provider's and is not documented, so a request that carries images is not guaranteed by this bound.
 */
export function utf8InputBound(request: { contents: readonly AssistantContent[]; declarations: readonly unknown[] }, systemInstruction: string): InputBound {
  const images = request.contents.reduce((count, content) => count + content.parts.filter(part => part.inlineData).length, 0);
  const inputTokens = utf8Bytes(JSON.stringify({ contents: request.contents, declarations: request.declarations })) + utf8Bytes(JSON.stringify(request.declarations))
    + utf8Bytes(systemInstruction) + FRAMING_ALLOWANCE_TOKENS;
  return { basis: 'utf8-bytes', inputTokens, images, guaranteed: images === 0 };
}
const basisWords = (basis: InputBasis, n: string) => basis === 'provider-count' ? `this request's input is ${n} tokens (the provider's own count)` : `this request's input is at most ${n} tokens (its size in bytes, which a byte-level tokenizer never exceeds)`;
export type CapBound = { send: true; maxOutputTokens: number; bounded: boolean } | { send: false; reason: string };
/**
 * X-11: a cap on reported tokens also bounds the next request, the first of a task included. The answer may use only what the cap
 * leaves after the tokens the provider has already reported and the request's own input; the provider enforces that output limit.
 * A request that would leave fewer than MIN_CAPPED_OUTPUT_TOKENS is not sent. The input is the provider's own count where it gives
 * one before sending, otherwise utf8InputBound: never the app's estimate, which a provider can exceed (review finding 10).
 */
export function boundOutputToCap({ cap, reported, input, maxOutput }: { cap: number | null; reported: number; input: Pick<InputBound, 'basis' | 'inputTokens'>; maxOutput: number }): CapBound {
  if (cap === null) return { send: true, maxOutputTokens: maxOutput, bounded: false };
  const room = cap - reported - input.inputTokens;
  if (room < MIN_CAPPED_OUTPUT_TOKENS) {
    const n = (value: number) => Math.max(0, value).toLocaleString('en-US');
    return { send: false, reason: `${basisWords(input.basis, n(input.inputTokens))}; with the ${n(reported)} tokens the provider has already reported for this task, that leaves ${n(room)} of your cap of ${n(cap)} for the answer, fewer than the ${n(MIN_CAPPED_OUTPUT_TOKENS)} an answer needs` };
  }
  return room < maxOutput ? { send: true, maxOutputTokens: room, bounded: true } : { send: true, maxOutputTokens: maxOutput, bounded: false };
}
/**
 * The sentence that tells the model the output limit it is given under a cap, sent as its own part of the system instruction by a
 * route that counts the input itself. It is counted by its bytes at the largest value it can take (the tokens the cap still allows).
 */
export const capLimitSentence = (maxOutputTokens: number) => `Usage cap: the answer to this request may use at most ${maxOutputTokens.toLocaleString('en-US')} tokens.`;
export const capLimitSentenceBytes = (remainingTokens: number) => utf8Bytes(capLimitSentence(remainingTokens));
