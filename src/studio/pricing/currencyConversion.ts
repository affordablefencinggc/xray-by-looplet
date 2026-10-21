import { priceBookLibrarySchema, pricedWorksheetTotals, reviewedConversionSchema, type PriceBookLibrary } from "./priceBooks.ts";

/** E-04: reviewed currency conversion. Mixed currencies total only through a saved, sourced and reviewed rate. */
export type ReviewedConversion = NonNullable<PriceBookLibrary["conversions"]>[number];
export type ConversionInput = Omit<ReviewedConversion, "id" | "reviewedAt">;
type Group = ReturnType<typeof pricedWorksheetTotals>[number];
export type ConvertedTotal = { currency: string; taxBasis: Group["taxBasis"]; taxPercent: number | null; decimals: number; count: number; amount: string; basis: string };
export type UnconvertedTotal = Group & { reason: string };

export function addReviewedConversion(library: PriceBookLibrary, input: ConversionInput, makeId = () => crypto.randomUUID(), now = new Date().toISOString()): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  const conversion = reviewedConversionSchema.parse({ ...input, id: makeId(), reviewedAt: now });
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1, conversions: [...(current.conversions ?? []), conversion] });
}

export function removeReviewedConversion(library: PriceBookLibrary, id: string): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  if (!current.conversions?.some(c => c.id === id)) throw Error("That conversion no longer exists.");
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1, conversions: current.conversions.filter(c => c.id !== id) });
}

/** The latest effective reviewed conversion for a pair; a later review wins a tie. */
export function conversionFor(library: PriceBookLibrary, from: string, to: string): ReviewedConversion | null {
  return [...(library.conversions ?? [])].filter(c => c.from === from && c.to === to)
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate) || a.reviewedAt.localeCompare(b.reviewedAt)).at(-1) ?? null;
}

const minor = (amount: string) => BigInt(amount.replace(".", ""));
function format(value: bigint, decimals: number) {
  const digits = value.toString().padStart(decimals + 1, "0");
  return decimals ? `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}` : digits;
}
/** Exact: from-minor units / 10^fromDecimals * rate, rounded half up to toDecimals. */
export function convertMinor(fromMinor: bigint, fromDecimals: number, rate: string, toDecimals: number) {
  const [whole, fraction = ""] = rate.split("."), rateN = BigInt(whole + fraction), rateScale = 10n ** BigInt(fraction.length);
  const numerator = fromMinor * rateN * 10n ** BigInt(toDecimals), denominator = 10n ** BigInt(fromDecimals) * rateScale;
  return (numerator * 2n + denominator) / (2n * denominator);
}

/**
 * Worksheet totals in a target currency. Groups already in that currency are kept; other groups convert only
 * when a reviewed conversion exists, and each keeps its own tax basis. Others are returned unconverted with a reason.
 */
export function convertedWorksheetTotals(library: PriceBookLibrary, target: string): { converted: ConvertedTotal[]; unconverted: UnconvertedTotal[] } {
  const merged = new Map<string, ConvertedTotal & { minor: bigint }>(), unconverted: UnconvertedTotal[] = [];
  for (const group of pricedWorksheetTotals(library)) {
    let toMinor: bigint, decimals: number, basis = `${group.currency} ${group.amount}`;
    if (group.currency === target) { toMinor = minor(group.amount); decimals = group.decimals; }
    else {
      const conversion = conversionFor(library, group.currency, target);
      if (!conversion) { unconverted.push({ ...group, reason: `No reviewed conversion from ${group.currency} to ${target}; shown separately.` }); continue; }
      decimals = conversion.toDecimals;
      toMinor = convertMinor(minor(group.amount), group.decimals, conversion.rate, decimals);
      basis = `${group.currency} ${group.amount} x ${conversion.rate} = ${target} ${format(toMinor, decimals)} (${conversion.source}, effective ${conversion.effectiveDate}, reviewed by ${conversion.reviewedBy})`;
    }
    const key = JSON.stringify([group.taxBasis, group.taxPercent, decimals]);
    const into = merged.get(key);
    if (into) { into.minor += toMinor; into.count += group.count; into.basis += `; ${basis}`; }
    else merged.set(key, { currency: target, taxBasis: group.taxBasis, taxPercent: group.taxPercent, decimals, count: group.count, amount: "", basis, minor: toMinor });
  }
  return { converted: [...merged.values()].map(({ minor: m, ...t }) => ({ ...t, amount: format(m, t.decimals) })), unconverted };
}
