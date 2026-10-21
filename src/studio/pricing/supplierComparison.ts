import { conversionFor, convertMinor } from "./currencyConversion.ts";
import { comparisonQuoteSchema, priceBookLibrarySchema, supplierComparisonSchema, type PriceBookLibrary } from "./priceBooks.ts";

/**
 * E-07: compares supplier quotes for one specification. A quote must be for the specification's own quantity and unit and
 * in one currency (or a reviewed conversion); anything else is reported as not comparable and is never scaled or guessed.
 * Landed cost is the quoted lines plus every stated charge, with tax once. Exclusions stay visible; an exclusion may carry the
 * estimator's own allowance, which gives an adjusted figure, and quotes with different exclusions are never called like for like.
 */
export type ComparisonQuote = NonNullable<PriceBookLibrary["comparisons"]>[number]["quotes"][number];
export type QuoteInput = Omit<ComparisonQuote, "id">;
export type ComparisonRow = {
  quoteId: string; supplier: string; currency: string; taxBasis: string; validUntil: string | null; sourceReference: string;
  linesMinor: number; chargesMinor: number; netMinor: number; taxMinor: number; payableMinor: number; adjustedPayableMinor: number;
  payable: string; adjustedPayable: string; exclusions: ComparisonQuote["exclusions"]; notes: string[]; expired: boolean;
};
export type ComparisonResult = {
  comparisonId: string; name: string; specification: { description: string; quantity: string; unit: string }; targetCurrency: string;
  rows: ComparisonRow[]; notComparable: { supplier: string; reason: string }[]; likeForLike: boolean; warnings: string[];
  lowestPayable: string | null; lowestAdjusted: string | null;
};

export function addComparison(library: PriceBookLibrary, input: { name: string; specification: { description: string; quantity: string; unit: string } }, makeId = () => crypto.randomUUID(), now = new Date().toISOString()): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  const comparison = supplierComparisonSchema.parse({ id: makeId(), name: input.name, specification: input.specification, createdAt: now, quotes: [] });
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1, comparisons: [...(current.comparisons ?? []), comparison] });
}

export function addComparisonQuote(library: PriceBookLibrary, comparisonId: string, input: QuoteInput, makeId = () => crypto.randomUUID()): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  const comparison = current.comparisons?.find(c => c.id === comparisonId);
  if (!comparison) throw Error("That comparison no longer exists.");
  const quote = comparisonQuoteSchema.parse({ ...input, id: makeId() });
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1,
    comparisons: current.comparisons!.map(c => c.id === comparisonId ? { ...c, quotes: [...c.quotes, quote] } : c) });
}

export function removeComparisonQuote(library: PriceBookLibrary, comparisonId: string, quoteId: string): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  const comparison = current.comparisons?.find(c => c.id === comparisonId);
  if (!comparison?.quotes.some(q => q.id === quoteId)) throw Error("That quote no longer exists.");
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1,
    comparisons: current.comparisons!.map(c => c.id === comparisonId ? { ...c, quotes: c.quotes.filter(q => q.id !== quoteId) } : c) });
}

const fraction = (value: string) => { const [whole, part = ""] = value.split("."); return { n: BigInt(whole + part), d: 10n ** BigInt(part.length) }; };
const sameNumber = (a: string, b: string) => { const x = fraction(a), y = fraction(b); return x.n * y.d === y.n * x.d; };
const money = (value: string) => { const [whole, part = ""] = value.split("."); return BigInt(whole + part.padEnd(2, "0")); };
const text = (minor: bigint) => { const digits = minor.toString().padStart(3, "0"); return `${digits.slice(0, -2)}.${digits.slice(-2)}`; };
/** Quantity x rate in cents, half up. */
const lineMinor = (quantity: string, rate: string) => { const q = fraction(quantity), r = fraction(rate), d = q.d * r.d; return (q.n * r.n * 100n * 2n + d) / (2n * d); };
const taxOn = (net: bigint, percent: number | null, basis: string) => {
  if (basis !== "exclusive" || percent === null) return 0n;
  const scaled = BigInt(Math.round(percent * 1_000_000)), divisor = 100_000_000n;
  return (net * scaled + divisor / 2n) / divisor;
};
const normal = (value: string) => value.trim().replace(/\s+/g, " ").toLocaleLowerCase();

export function compareSupplierQuotes(library: PriceBookLibrary, comparisonId: string, targetCurrency: string | null = null, onDate = new Date().toISOString().slice(0, 10)): ComparisonResult {
  const current = priceBookLibrarySchema.parse(library);
  const comparison = current.comparisons?.find(c => c.id === comparisonId);
  if (!comparison) throw Error("That comparison no longer exists.");
  const spec = comparison.specification, target = targetCurrency ?? comparison.quotes[0]?.currency ?? "AUD";
  const rows: ComparisonRow[] = [], notComparable: ComparisonResult["notComparable"] = [];
  for (const q of comparison.quotes) {
    if (!sameNumber(q.quotedQuantity, spec.quantity)) { notComparable.push({ supplier: q.supplier, reason: `Quoted quantity ${q.quotedQuantity} differs from the specification ${spec.quantity}; it is not scaled.` }); continue; }
    if (normal(q.quotedUnit) !== normal(spec.unit)) { notComparable.push({ supplier: q.supplier, reason: `Quoted unit ${q.quotedUnit} differs from the specification ${spec.unit}; it is not converted.` }); continue; }
    const notes: string[] = [];
    let conversion: ReturnType<typeof conversionFor> = null;
    if (q.currency !== target) {
      conversion = conversionFor(current, q.currency, target);
      if (!conversion) { notComparable.push({ supplier: q.supplier, reason: `No reviewed conversion from ${q.currency} to ${target}; it is not compared.` }); continue; }
      if (conversion.toDecimals !== 2) { notComparable.push({ supplier: q.supplier, reason: `The reviewed ${q.currency} to ${target} conversion is not to the cent, so it is not compared.` }); continue; }
    }
    const lines = lineMinor(spec.quantity, q.rate), charges = q.charges.reduce((s, c) => s + money(c.amount), 0n), net = lines + charges;
    const tax = taxOn(net, q.taxPercent, q.taxBasis), payable = net + tax;
    const allowances = q.exclusions.reduce((s, e) => s + (e.allowance === null ? 0n : money(e.allowance)), 0n);
    const adjustedNet = net + allowances, adjustedPayable = adjustedNet + taxOn(adjustedNet, q.taxPercent, q.taxBasis);
    if (q.taxBasis === "unspecified") notes.push("Tax basis not stated; the payable figure has no tax added and may be understated.");
    if (q.taxBasis === "exclusive" && q.taxPercent === null) notes.push("Tax is excluded but no percentage was stated.");
    for (const e of q.exclusions) if (e.allowance === null) notes.push(`Excludes "${e.text}" with no allowance entered, so the adjusted figure does not cover it.`);
    const expired = q.validUntil !== null && q.validUntil < onDate;
    if (expired) notes.push(`Quote expired on ${q.validUntil}.`);
    let pay = payable, adj = adjustedPayable, ln = lines, ch = charges, nt = net, tx = tax;
    if (conversion) {
      const to = (v: bigint) => convertMinor(v, 2, conversion!.rate, conversion!.toDecimals);
      pay = to(payable); adj = to(adjustedPayable); ln = to(lines); ch = to(charges); nt = to(net); tx = to(tax);
      notes.push(`${q.currency} converted at ${conversion.rate} (${conversion.source}, effective ${conversion.effectiveDate}, reviewed by ${conversion.reviewedBy}).`);
    }
    rows.push({ quoteId: q.id, supplier: q.supplier, currency: target, taxBasis: q.taxBasis, validUntil: q.validUntil, sourceReference: q.sourceReference,
      linesMinor: Number(ln), chargesMinor: Number(ch), netMinor: Number(nt), taxMinor: Number(tx), payableMinor: Number(pay), adjustedPayableMinor: Number(adj),
      payable: text(pay), adjustedPayable: text(adj), exclusions: q.exclusions, notes, expired });
  }
  const signature = (row: ComparisonRow) => JSON.stringify(row.exclusions.map(e => normal(e.text)).sort());
  const likeForLike = rows.length < 2 || rows.every(row => signature(row) === signature(rows[0]));
  const warnings: string[] = [];
  if (!likeForLike) warnings.push("Quote exclusions differ, so these quotes are not like for like. Compare the adjusted figures only where you entered allowances.");
  if (new Set(rows.map(r => r.taxBasis)).size > 1) warnings.push("Tax bases differ between quotes; payable figures are compared as stated.");
  const live = rows.filter(r => !r.expired);
  const lowest = (key: "payableMinor" | "adjustedPayableMinor") => live.reduce<ComparisonRow | null>((best, row) => (best === null || row[key] < best[key] ? row : best), null)?.supplier ?? null;
  return { comparisonId, name: comparison.name, specification: spec, targetCurrency: target, rows, notComparable, likeForLike, warnings, lowestPayable: lowest("payableMinor"), lowestAdjusted: lowest("adjustedPayableMinor") };
}
