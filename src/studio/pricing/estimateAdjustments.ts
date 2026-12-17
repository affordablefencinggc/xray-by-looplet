import { estimateAdjustmentsSchema, priceBookLibrarySchema, pricedWorksheetTotals, type PriceBookLibrary } from "./priceBooks.ts";

/**
 * E-10: discount, contingency and margin over the priced worksheet. Percentages are always user-supplied. The formula
 * order is fixed and shown: discount on the subtotal, contingency on the discounted amount, margin on the amount after
 * contingency (a markup on cost). Each currency and tax group is adjusted on its own and never merged. Every money amount
 * errs upward: the discount rounds down to the cent, contingency and margin round up. No tax is recomputed.
 */
export const ADJUSTMENT_ORDER = ["discount", "contingency", "margin"] as const;
export type EstimateAdjustments = NonNullable<PriceBookLibrary["adjustments"]>;
type Totals = ReturnType<typeof pricedWorksheetTotals>[number];
export type AdjustedGroup = Pick<Totals, "currency" | "taxBasis" | "taxPercent" | "decimals" | "count"> & {
  baseMinor: number; discountMinor: number; afterDiscountMinor: number; contingencyMinor: number; afterContingencyMinor: number; marginMinor: number; totalMinor: number;
  base: string; total: string; order: readonly string[]; discountPercent: string; contingencyPercent: string; marginPercent: string; formula: string;
};

export function setEstimateAdjustments(library: PriceBookLibrary, input: EstimateAdjustments): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1, adjustments: estimateAdjustmentsSchema.parse(input) });
}

const format = (minor: bigint, decimals: number) => {
  const digits = minor.toString().padStart(decimals + 1, "0");
  return decimals ? `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}` : digits;
};
const percent = (value: string) => { const [whole, fraction = ""] = value.split("."); return { n: BigInt(whole + fraction), d: 100n * 10n ** BigInt(fraction.length) }; };
const floorMul = (amount: bigint, p: { n: bigint; d: bigint }) => amount * p.n / p.d;
const ceilMul = (amount: bigint, p: { n: bigint; d: bigint }) => (amount * p.n + p.d - 1n) / p.d;

/** The three adjustment steps on one amount in minor units. Shared with the composed estimate. */
export function adjustMinor(base: bigint, a: { discountPercent: string; contingencyPercent: string; marginPercent: string }) {
  const discount = floorMul(base, percent(a.discountPercent)), afterDiscount = base - discount;
  const contingency = ceilMul(afterDiscount, percent(a.contingencyPercent)), afterContingency = afterDiscount + contingency;
  const margin = ceilMul(afterContingency, percent(a.marginPercent));
  return { discount, afterDiscount, contingency, afterContingency, margin, net: afterContingency + margin };
}

const ZERO_ADJ = { discountPercent: "0", contingencyPercent: "0", marginPercent: "0" } as const;

/** Whether a 0% GST-free pass-through group (e.g. statutory/council/QLeave fees) is excluded from builder adjustments. */
export function isPassThroughGroupExcluded(
  group: { taxBasis: string; taxPercent: number | null },
  adjustments: EstimateAdjustments,
): boolean {
  return Boolean(adjustments.excludeZeroTaxFromAdjustments && group.taxBasis === "exclusive" && group.taxPercent === 0);
}

export function adjustWorksheetTotals(library: PriceBookLibrary): AdjustedGroup[] {
  const current = priceBookLibrarySchema.parse(library);
  const a = current.adjustments ?? { discountPercent: "0", contingencyPercent: "0", marginPercent: "0", note: "" };
  return pricedWorksheetTotals(current).map(group => {
    const excluded = isPassThroughGroupExcluded(group, a);
    const eff = excluded ? ZERO_ADJ : a;
    const base = BigInt(group.amount.replace(".", ""));
    const discount = floorMul(base, percent(eff.discountPercent)), afterDiscount = base - discount;
    const contingency = ceilMul(afterDiscount, percent(eff.contingencyPercent)), afterContingency = afterDiscount + contingency;
    const margin = ceilMul(afterContingency, percent(eff.marginPercent)), total = afterContingency + margin;
    return { currency: group.currency, taxBasis: group.taxBasis, taxPercent: group.taxPercent, decimals: group.decimals, count: group.count,
      baseMinor: Number(base), discountMinor: Number(discount), afterDiscountMinor: Number(afterDiscount), contingencyMinor: Number(contingency),
      afterContingencyMinor: Number(afterContingency), marginMinor: Number(margin), totalMinor: Number(total),
      base: group.amount, total: format(total, group.decimals), order: ADJUSTMENT_ORDER,
      discountPercent: eff.discountPercent, contingencyPercent: eff.contingencyPercent, marginPercent: eff.marginPercent,
      formula: excluded
        ? `${format(base, group.decimals)} (0% GST-free pass-through excluded from discount, contingency and margin) = ${format(total, group.decimals)}`
        : `${format(base, group.decimals)} - discount ${eff.discountPercent}% (${format(discount, group.decimals)}) + contingency ${eff.contingencyPercent}% of ${format(afterDiscount, group.decimals)} (${format(contingency, group.decimals)}) + margin ${eff.marginPercent}% of ${format(afterContingency, group.decimals)} (${format(margin, group.decimals)}) = ${format(total, group.decimals)}` };
  });
}

/** Independent check: re-derives every step from the base and the three percentages with exact rational arithmetic. */
export function verifyAdjustedTotal(group: AdjustedGroup): boolean {
  const base = BigInt(group.baseMinor), pD = percent(group.discountPercent), pC = percent(group.contingencyPercent), pM = percent(group.marginPercent);
  // JS BigInt `/` truncates toward zero (unlike floor division), so compute exact ceiling via quotient + remainder.
  const ceilRatio = (num: bigint, den: bigint) => (num / den) + (num % den === 0n ? 0n : 1n);
  const discount = (base * pD.n) / pD.d, afterDiscount = base - discount;
  const contingency = ceilRatio(afterDiscount * pC.n, pC.d), afterContingency = afterDiscount + contingency;
  const margin = ceilRatio(afterContingency * pM.n, pM.d), total = afterContingency + margin;
  return BigInt(group.discountMinor) === discount && BigInt(group.afterDiscountMinor) === afterDiscount && BigInt(group.contingencyMinor) === contingency
    && BigInt(group.afterContingencyMinor) === afterContingency && BigInt(group.marginMinor) === margin && BigInt(group.totalMinor) === total
    && group.baseMinor - group.discountMinor + group.contingencyMinor + group.marginMinor === group.totalMinor;
}
