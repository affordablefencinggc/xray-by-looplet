import { z } from 'zod';

/**
 * X-11: per-operation cost of the assistant. The provider reports tokens per response and the task record keeps their total,
 * so an operation's usage is the provider's own figure. The app never knows a price: the operator types one rate (currency,
 * amount per million tokens and where it came from) and cost is that arithmetic, rounded UP to four decimals. With no rate
 * entered no cost is shown; with any response that reported no tokens the figure is labelled a minimum.
 */
export const COST_RATE_KEY = 'xray:assistant-cost-rate:v1';
export const costRateSchema = z.object({
  currency: z.string().regex(/^[A-Z]{3}$/, 'Use a three-letter currency code.'),
  perMillionTokens: z.string().regex(/^(?:0|[1-9]\d{0,7})(?:\.\d{1,6})?$/, 'Enter the amount per million tokens with up to six decimals.').refine(v => /[1-9]/.test(v), 'The rate must be above zero.'),
  source: z.string().trim().min(1, 'Say where this rate comes from.').max(300),
}).strict();
export type CostRate = z.infer<typeof costRateSchema>;
export const COST_RATE_EVENT = 'xray:assistant-cost-rate';
export type TokenUsage = { total: number; recordedResponses: number; missingResponses: number };

export function readCostRate(storage?: Pick<Storage, 'getItem'> | null): CostRate | null {
  try { const parsed = costRateSchema.safeParse(JSON.parse(storage?.getItem(COST_RATE_KEY) || 'null')); return parsed.success ? parsed.data : null; } catch { return null; }
}
export function saveCostRate(storage: Pick<Storage, 'setItem' | 'removeItem'>, rate: CostRate | null) {
  if (rate === null) { storage.removeItem(COST_RATE_KEY); return null; }
  const parsed = costRateSchema.parse(rate);
  storage.setItem(COST_RATE_KEY, JSON.stringify(parsed));
  return parsed;
}

const SCALE = 6;
const scaled = (value: string) => { const [whole, fraction = ''] = value.split('.'); return BigInt(whole + fraction.padEnd(SCALE, '0')); };
/** tokens x rate per million, in ten-thousandths of the currency, rounded UP. */
export function costInTenThousandths(tokens: number, rate: CostRate): bigint {
  // tokens * (rate / 10^6 per token) * 10^4, with the rate carried at 10^6 scale.
  const numerator = BigInt(tokens) * scaled(rate.perMillionTokens) * 10_000n, divisor = 10n ** BigInt(SCALE) * 1_000_000n;
  return (numerator + divisor - 1n) / divisor;
}
const format = (units: bigint) => { const digits = units.toString().padStart(5, '0'); return `${digits.slice(0, -4)}.${digits.slice(-4)}`; };

export type OperationCost =
  | { status: 'no-usage' } | { status: 'no-rate'; tokens: number }
  | { status: 'reported' | 'minimum'; tokens: number; amount: string; currency: string; rate: CostRate };

export function operationCost(usage: TokenUsage | undefined, rate: CostRate | null): OperationCost {
  if (!usage || !usage.recordedResponses) return { status: 'no-usage' };
  if (!rate) return { status: 'no-rate', tokens: usage.total };
  return { status: usage.missingResponses ? 'minimum' : 'reported', tokens: usage.total, amount: format(costInTenThousandths(usage.total, rate)), currency: rate.currency, rate };
}
export function describeCost(cost: OperationCost): string {
  if (cost.status === 'no-usage') return 'Usage not reported by the provider';
  if (cost.status === 'no-rate') return `${cost.tokens.toLocaleString('en-US')} tokens reported by the provider | cost not shown: no rate entered`;
  return `${cost.tokens.toLocaleString('en-US')} tokens reported by the provider | ${cost.status === 'minimum' ? 'at least ' : ''}${cost.currency} ${cost.amount} at ${cost.rate.currency} ${cost.rate.perMillionTokens} per million tokens (${cost.rate.source})`;
}
