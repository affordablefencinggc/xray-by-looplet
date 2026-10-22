import { z } from "zod";

export const CLAIM_LABEL = "Draft progress claim summary — arithmetic over supplied quantities and rates, not an assessed or certified claim";

const text = z.string().trim().min(1);
const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Not a real calendar date.");

// Quantities carry at most three decimals; rates are whole minor units (cents) per unit.
const quantity = z.number().finite().nonnegative().max(1_000_000_000).refine((value) => Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-6, "At most three decimals.");
const milli = (value: number) => BigInt(Math.round(value * 1000));

const itemSchema = z.object({
  itemCode: text,
  unit: text,
  contractQty: quantity.refine((value) => value > 0, "Contract quantity must be positive."),
  rateMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
}).strict();

const claimSchema = z.object({
  claimNumber: z.number().int().positive(),
  periodEnd: calendarDate,
  // Cumulative quantity complete to the end of the period, per item. An item absent from a claim is
  // not treated as zero: it is carried at the previous claim's figure and flagged as not restated.
  lines: z.array(z.object({ itemCode: text, cumulativeQty: quantity }).strict()),
}).strict();

export const claimsInputSchema = z.object({
  items: z.array(itemSchema).min(1),
  claims: z.array(claimSchema).min(1),
}).strict();

export type ClaimIssue =
  | { kind: "duplicate-item-code"; itemCode: string }
  | { kind: "claims-not-in-order"; claimNumber: number }
  | { kind: "period-not-after-previous"; claimNumber: number }
  | { kind: "line-for-unknown-item"; claimNumber: number; itemCode: string }
  | { kind: "item-listed-twice-in-claim"; claimNumber: number; itemCode: string }
  | { kind: "claimed-less-than-before"; claimNumber: number; itemCode: string }
  | { kind: "claimed-more-than-contract"; claimNumber: number; itemCode: string }
  | { kind: "item-not-restated"; claimNumber: number; itemCode: string };

/** Half-up division of non-negative integers: round(a / b) with .5 rounding away from zero. */
function divHalfUp(a: bigint, b: bigint): bigint {
  return (2n * a + b) / (2n * b);
}

/**
 * Turns cumulative quantity-complete claims into per-claim quantities and amounts. An amount is
 * quantity (exact thousandths) times a supplied rate in whole minor units, rounded half up to a
 * whole minor unit once per item per claim; the claim this period is the difference of cumulative
 * amounts, so rounding never accumulates. Over-claims and falling quantities are reported and still
 * shown. An item left out of a claim is carried at its previous figure and flagged.
 */
export function summariseProgressClaims(input: unknown) {
  const parsed = claimsInputSchema.parse(input);
  const issues: ClaimIssue[] = [];

  const items = new Map<string, { unit: string; contractMilli: bigint; rateMinor: bigint }>();
  for (const item of parsed.items) {
    if (items.has(item.itemCode)) {
      issues.push({ kind: "duplicate-item-code", itemCode: item.itemCode });
      continue;
    }
    items.set(item.itemCode, { unit: item.unit, contractMilli: milli(item.contractQty), rateMinor: BigInt(item.rateMinor) });
  }

  const previousCumulative = new Map<string, { qtyMilli: bigint; amountMinor: bigint }>();
  let previousPeriod: string | null = null;
  const claims = parsed.claims.map((claim, index) => {
    if (claim.claimNumber !== index + 1) issues.push({ kind: "claims-not-in-order", claimNumber: claim.claimNumber });
    if (previousPeriod !== null && claim.periodEnd <= previousPeriod) issues.push({ kind: "period-not-after-previous", claimNumber: claim.claimNumber });
    previousPeriod = claim.periodEnd;

    const seen = new Set<string>();
    const lines = new Map<string, bigint>();
    for (const line of claim.lines) {
      if (seen.has(line.itemCode)) {
        issues.push({ kind: "item-listed-twice-in-claim", claimNumber: claim.claimNumber, itemCode: line.itemCode });
        continue;
      }
      seen.add(line.itemCode);
      if (!items.has(line.itemCode)) {
        issues.push({ kind: "line-for-unknown-item", claimNumber: claim.claimNumber, itemCode: line.itemCode });
        continue;
      }
      lines.set(line.itemCode, milli(line.cumulativeQty));
    }

    let thisClaimMinor = 0n;
    let cumulativeMinor = 0n;
    const rows = [...items.entries()].map(([itemCode, item]) => {
      const before = previousCumulative.get(itemCode) ?? { qtyMilli: 0n, amountMinor: 0n };
      const stated = lines.get(itemCode);
      if (stated === undefined && before.qtyMilli > 0n) issues.push({ kind: "item-not-restated", claimNumber: claim.claimNumber, itemCode });
      const qtyMilli = stated ?? before.qtyMilli;
      if (qtyMilli < before.qtyMilli) issues.push({ kind: "claimed-less-than-before", claimNumber: claim.claimNumber, itemCode });
      if (qtyMilli > item.contractMilli) issues.push({ kind: "claimed-more-than-contract", claimNumber: claim.claimNumber, itemCode });
      const amountMinor = divHalfUp(qtyMilli * item.rateMinor, 1000n);
      const thisMinor = amountMinor - before.amountMinor;
      previousCumulative.set(itemCode, { qtyMilli, amountMinor });
      thisClaimMinor += thisMinor;
      cumulativeMinor += amountMinor;
      return {
        itemCode,
        unit: item.unit,
        cumulativeQty: Number(qtyMilli) / 1000,
        thisClaimQty: Number(qtyMilli - before.qtyMilli) / 1000,
        percentComplete: Number((qtyMilli * 10000n) / item.contractMilli) / 100,
        cumulativeMinor: Number(amountMinor),
        thisClaimMinor: Number(thisMinor),
      };
    });
    return { claimNumber: claim.claimNumber, periodEnd: claim.periodEnd, rows, thisClaimMinor: Number(thisClaimMinor), cumulativeMinor: Number(cumulativeMinor) };
  });

  return {
    status: "draft-unverified" as const,
    label: CLAIM_LABEL,
    ruleset: "construction-progress-claims-v1" as const,
    roundingRule: "Each item's cumulative amount is quantity (thousandths) x rate (minor units) / 1000 rounded half up once; a claim's amount is the difference of cumulative amounts.",
    claims,
    issues,
  };
}
