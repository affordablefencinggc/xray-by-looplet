import { adjustMinor, isPassThroughGroupExcluded, type EstimateAdjustments } from "./estimateAdjustments.ts";
import { conversionFor, convertMinor } from "./currencyConversion.ts";
import { escalatedWorksheet } from "./estimateEscalation.ts";
import { priceBookLibrarySchema, type PriceBookLibrary } from "./priceBooks.ts";
import { preliminaryAmounts } from "./preliminaries.ts";

/**
 * E-13: ONE composed estimate total. Fixed order: escalation (per priced line, in the supplier currency, against that
 * line's rate date), conversion (reviewed rate, per currency and tax group), discount, contingency, margin, then tax once.
 * GST is computed a single time on the final adjusted net of a tax-excluded group (half up); a tax-included group is
 * adjusted as gross and gets no added tax. This is the price-book total only. The quantity-surveying cost plan is a separate
 * calculator that taxes per component and is never mixed into it. E-15 preliminaries (typed by the estimator, never defaulted) enter
 * after escalation and conversion and before discount: they are typed at today's prices, so they are not escalated, and the
 * discount, contingency, margin and tax then apply once to measured lines plus preliminaries. Currencies without a reviewed conversion stay separate.
 */
export const COMPOSITION_ORDER = ["escalation", "conversion", "discount", "contingency", "margin", "tax"] as const;
const NO_ADJUSTMENTS: EstimateAdjustments = { discountPercent: "0", contingencyPercent: "0", marginPercent: "0", note: "" };

/** E-15: one preliminary item inside its merged component, in the component's own currency and decimals. Detail only: the items add to the
 * component's base, which is what the math uses, so converting the merged amount once keeps the totals exactly as before. Absent on groups sealed earlier. */
export type ComposedPreliminaryItem = { label: string; basis: string; minor: number };
export type ComposedComponent = { currency: string; fromDecimals: number; baseMinor: number; escalatedMinor: number; convertedBaseMinor: number; convertedMinor: number; rate: string | null; toDecimals: number; preliminary?: true;
  items?: ComposedPreliminaryItem[];
  /** At least one measured line used the project rate instead of a supplier declaration. */
  usesProjectTax?: true };
export type ComposedConversion = { id: string; from: string; to: string; rate: string; source: string; effectiveDate: string; reviewedBy: string };
export type ComposedGroup = {
  currency: string; taxBasis: string; taxPercent: number | null; decimals: number; count: number;
  components: ComposedComponent[];
  baseMinor: number; escalatedMinor: number; convertedMinor: number;
  discountMinor: number; afterDiscountMinor: number; contingencyMinor: number; afterContingencyMinor: number; marginMinor: number; netMinor: number; taxMinor: number; totalMinor: number;
  preliminariesMinor?: number;
  base: string; net: string; tax: string | null; total: string;
  discountPercent: string; contingencyPercent: string; marginPercent: string;
  conversions: ComposedConversion[];
  order: readonly string[]; formula: string;
};
export type ComposedEstimate = { targetCurrency: string | null; groups: ComposedGroup[]; unconverted: { currency: string; amount: string; reason: string }[] };

const format = (minor: bigint, decimals: number) => {
  const digits = minor.toString().padStart(decimals + 1, "0");
  return decimals ? `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}` : digits;
};
/** Tax once on the final net: half up, the same rule the quote already used for GST. */
const taxOn = (net: bigint, taxPercent: number | null, taxBasis: string) => {
  if (taxBasis !== "exclusive" || taxPercent === null) return null;
  const scaled = BigInt(Math.round(taxPercent * 1_000_000)), divisor = 100_000_000n;
  return (net * scaled + divisor / 2n) / divisor;
};

type Merged = { currency: string; taxBasis: string; taxPercent: number | null; decimals: number; count: number; components: ComposedComponent[]; conversions: ComposedConversion[] };
/** A component before its group's precision is known: converted amounts in its own decimals (toDecimals). */
type Part = { component: Omit<ComposedComponent, "convertedBaseMinor" | "convertedMinor">; convertedBase: bigint; converted: bigint };
type Gathered = Omit<Merged, "decimals" | "components"> & { parts: Part[] };
/**
 * Codex A finding 12 (2026-10-29): one currency and tax group is ONE group whatever precision its sources keep (a price book keeps 0 to 4
 * decimals, a preliminary 2, a reviewed conversion its own). The group is composed at the finest of them; every component's converted
 * amounts are carried up to it exactly (times a power of ten), so nothing is rounded twice and tax is taken once on the whole net.
 * toDecimals stays the precision the component was converted at (a reviewed conversion still rounds where it was reviewed to).
 */
function atFinest(entry: Gathered): Merged {
  const decimals = Math.max(...entry.parts.map(p => p.component.toDecimals));
  const up = (minor: bigint, from: number) => minor * 10n ** BigInt(decimals - from);
  return { currency: entry.currency, taxBasis: entry.taxBasis, taxPercent: entry.taxPercent, decimals, count: entry.count, conversions: entry.conversions,
    // The same keys in the same order as before, so a record composed from one precision is byte for byte what it was.
    components: entry.parts.map(({ component: c, convertedBase, converted }) => ({ currency: c.currency, fromDecimals: c.fromDecimals, baseMinor: c.baseMinor, escalatedMinor: c.escalatedMinor,
      convertedBaseMinor: Number(up(convertedBase, c.toDecimals)), convertedMinor: Number(up(converted, c.toDecimals)), rate: c.rate, toDecimals: c.toDecimals,
      ...(c.usesProjectTax ? { usesProjectTax: true as const } : {}),
      ...(c.preliminary ? { preliminary: true as const, items: c.items } : {}) })) };
}

export function composeEstimate(library: PriceBookLibrary, targetCurrency: string | null = null): ComposedEstimate {
  const current = priceBookLibrarySchema.parse(library);
  const adjustments = current.adjustments ?? NO_ADJUSTMENTS;
  const { lines } = escalatedWorksheet(current);
  const sources = new Map<string, { currency: string; taxBasis: string; taxPercent: number | null; decimals: number; count: number; base: bigint; escalated: bigint; usesProjectTax?: true; preliminary?: true; items?: ComposedPreliminaryItem[] }>();
  for (const line of lines) {
    const key = JSON.stringify([line.currency, line.taxBasis, line.taxPercent, line.decimals]);
    const entry = sources.get(key) ?? { currency: line.currency, taxBasis: line.taxBasis, taxPercent: line.taxPercent, decimals: line.decimals, count: 0, base: 0n, escalated: 0n };
    if (line.usesProjectTax) entry.usesProjectTax = true;
    entry.count++; entry.base += BigInt(line.baseMinor); entry.escalated += BigInt(line.escalatedMinor); sources.set(key, entry);
  }
  const amounts = preliminaryAmounts(current);
  for (const item of current.preliminaries ?? []) {
    const key = JSON.stringify(["preliminary", item.currency, item.taxBasis, item.taxPercent, 2]);
    const entry = sources.get(key) ?? { currency: item.currency, taxBasis: item.taxBasis, taxPercent: item.taxPercent, decimals: 2, count: 0, base: 0n, escalated: 0n, preliminary: true as const, items: [] };
    const { minor, basis } = amounts.get(item.id)!;
    entry.base += minor; entry.escalated += minor; entry.items!.push({ label: item.label, basis, minor: Number(minor) }); sources.set(key, entry);
  }
  const merged = new Map<string, Gathered>();
  const unconverted: ComposedEstimate["unconverted"] = [];
  for (const source of sources.values()) {
    let currency = source.currency, decimals = source.decimals, convertedBase = source.base, converted = source.escalated, rate: string | null = null;
    const conversions: ComposedConversion[] = [];
    if (targetCurrency !== null && source.currency !== targetCurrency) {
      const conversion = conversionFor(current, source.currency, targetCurrency);
      if (!conversion) unconverted.push({ currency: source.currency, amount: format(source.escalated, source.decimals), reason: `No reviewed conversion from ${source.currency} to ${targetCurrency}; shown separately.` });
      else {
        currency = targetCurrency; decimals = conversion.toDecimals; rate = conversion.rate;
        convertedBase = convertMinor(source.base, source.decimals, conversion.rate, conversion.toDecimals);
        converted = convertMinor(source.escalated, source.decimals, conversion.rate, conversion.toDecimals);
        conversions.push({ id: conversion.id, from: conversion.from, to: conversion.to, rate: conversion.rate, source: conversion.source, effectiveDate: conversion.effectiveDate, reviewedBy: conversion.reviewedBy });
      }
    }
    const component: Part["component"] = { currency: source.currency, fromDecimals: source.decimals, baseMinor: Number(source.base), escalatedMinor: Number(source.escalated),
      rate, toDecimals: decimals, ...(source.usesProjectTax ? { usesProjectTax: true as const } : {}),
      ...(source.preliminary ? { preliminary: true as const, items: source.items } : {}) };
    // One group per currency and tax treatment: the precision a source keeps is not part of the key (finding 12).
    const key = JSON.stringify([currency, source.taxBasis, source.taxPercent]);
    const entry = merged.get(key) ?? { currency, taxBasis: source.taxBasis, taxPercent: source.taxPercent, count: 0, parts: [], conversions: [] };
    entry.count += source.count; entry.parts.push({ component, convertedBase, converted }); entry.conversions.push(...conversions); merged.set(key, entry);
  }
  return { targetCurrency, groups: [...merged.values()].map(entry => buildGroup(atFinest(entry), adjustments)), unconverted };
}

function buildGroup(entry: Merged, a: EstimateAdjustments): ComposedGroup {
  const base = entry.components.reduce((s, c) => s + BigInt(c.convertedBaseMinor), 0n), escalated = entry.components.reduce((s, c) => s + BigInt(c.escalatedMinor), 0n);
  const converted = entry.components.reduce((s, c) => s + BigInt(c.convertedMinor), 0n);
  const passThroughExcluded = isPassThroughGroupExcluded(entry, a);
  const eff = passThroughExcluded ? NO_ADJUSTMENTS : a;
  const step = adjustMinor(converted, eff), tax = taxOn(step.net, entry.taxPercent, entry.taxBasis), total = step.net + (tax ?? 0n), d = entry.decimals;
  const prelim = entry.components.filter(c => c.preliminary).reduce((s, c) => s + BigInt(c.convertedMinor), 0n);
  const taxText = tax === null ? (entry.taxBasis === "inclusive" ? " (tax included, none added)" : " (tax basis not stated)") : ` + tax ${entry.taxPercent}% (${format(tax, d)})`;
  return { currency: entry.currency, taxBasis: entry.taxBasis, taxPercent: entry.taxPercent, decimals: d, count: entry.count, components: entry.components,
    baseMinor: Number(base), escalatedMinor: Number(escalated), convertedMinor: Number(converted), ...(prelim > 0n ? { preliminariesMinor: Number(prelim) } : {}),
    discountMinor: Number(step.discount), afterDiscountMinor: Number(step.afterDiscount), contingencyMinor: Number(step.contingency), afterContingencyMinor: Number(step.afterContingency),
    marginMinor: Number(step.margin), netMinor: Number(step.net), taxMinor: Number(tax ?? 0n), totalMinor: Number(total),
    base: format(base, d), net: format(step.net, d), tax: tax === null ? null : format(tax, d), total: format(total, d),
    discountPercent: eff.discountPercent, contingencyPercent: eff.contingencyPercent, marginPercent: eff.marginPercent, conversions: entry.conversions, order: COMPOSITION_ORDER,
    formula: passThroughExcluded
      ? `${format(base, d)} before escalation -> ${format(converted, d)} after escalation${entry.conversions.length ? " and conversion" : ""} (0% GST-free pass-through excluded from adjustments) = ${format(step.net, d)}${taxText} = ${format(total, d)}`
      : `${format(base, d)} before escalation -> ${format(converted, d)} after escalation${entry.conversions.length ? " and conversion" : ""}${prelim > 0n ? ` (includes preliminaries ${format(prelim, d)}, not escalated)` : ""} - discount ${eff.discountPercent}% (${format(step.discount, d)}) + contingency ${eff.contingencyPercent}% (${format(step.contingency, d)}) + margin ${eff.marginPercent}% (${format(step.margin, d)}) = ${format(step.net, d)}${taxText} = ${format(total, d)}` };
}

/**
 * Whether a quote's line totals (the measured lines, taxed per group) ARE the estimate total. They are not when preliminaries, escalation,
 * conversion or an adjustment change the composed total, and then a total of the lines alone must not be shown as the quote's total.
 * Compared by value, so anything added to the composed estimate later is caught without a list of what can change it. A currency with no
 * reviewed conversion stays its own composed group, so its line total is compared like any other.
 */
export function lineTotalsAreTheEstimate(totals: readonly { currency: string; amount: string; totalWithTax: string | null }[], composed: ComposedEstimate): boolean {
  if (composed.groups.length !== totals.length) return false;
  const lines = totals.map(t => `${t.currency} ${t.totalWithTax ?? t.amount}`).sort(), estimate = composed.groups.map(g => `${g.currency} ${g.total}`).sort();
  return lines.every((value, i) => value === estimate[i]);
}

/** Independent check: re-derives conversion, adjustments, tax and total from the recorded components and percentages. */
export function verifyComposedGroup(group: ComposedGroup): boolean {
  let converted = 0n;
  for (const c of group.components) {
    // A component is in its own precision (toDecimals: its source's, or its reviewed conversion's) carried up exactly to the group's (finding 12).
    // A group recorded before that keeps every component at the group's own precision, so the factor is one and it is checked as before.
    if (!Number.isInteger(c.toDecimals) || c.toDecimals < 0 || c.toDecimals > group.decimals || (c.rate === null && c.toDecimals !== c.fromDecimals)) return false;
    const own = c.rate === null ? BigInt(c.escalatedMinor) : convertMinor(BigInt(c.escalatedMinor), c.fromDecimals, c.rate, c.toDecimals);
    const expected = own * 10n ** BigInt(group.decimals - c.toDecimals);
    if (BigInt(c.convertedMinor) !== expected) return false;
    converted += expected;
  }
  const step = adjustMinor(converted, group);
  const tax = taxOn(step.net, group.taxPercent, group.taxBasis);
  const prelim = group.components.filter(c => c.preliminary).reduce((s, c) => s + c.convertedMinor, 0);
  if ((group.preliminariesMinor ?? 0) !== prelim || group.components.some(c => c.preliminary && c.escalatedMinor !== c.baseMinor)) return false;
  // E-15: listed items must add to their component exactly. A group sealed before items were listed has none, and is checked as before.
  if (group.components.some(c => c.items && c.items.reduce((s, item) => s + item.minor, 0) !== c.baseMinor)) return false;
  return BigInt(group.convertedMinor) === converted && BigInt(group.discountMinor) === step.discount && BigInt(group.contingencyMinor) === step.contingency
    && BigInt(group.marginMinor) === step.margin && BigInt(group.netMinor) === step.net && BigInt(group.taxMinor) === (tax ?? 0n) && BigInt(group.totalMinor) === step.net + (tax ?? 0n)
    && group.escalatedMinor === group.components.reduce((s, c) => s + c.escalatedMinor, 0);
}

/** An "item" row is detail under a preliminaries subtotal (E-15): it is not added again, and `currency` is set when it is in a currency
 * other than the group's (a preliminary converted at a reviewed rate is listed before conversion). */
export type BreakdownRow = { label: string; minor: number; amount: string; kind: "subtotal" | "escalation" | "discount" | "contingency" | "margin" | "tax" | "item"; currency?: string };
/**
 * The lines printed for a sealed quote. Every row except an item adds to the sealed total: the subtotal and escalation of each source
 * currency (a converted currency shows its conversion rate on its own lines), each preliminary item under its subtotal, then discount,
 * contingency, margin and tax.
 */
export function breakdownRows(group: ComposedGroup): { rows: BreakdownRow[]; total: string; totalMinor: number; reconciles: boolean } {
  const d = group.decimals, signed = (minor: number) => (minor < 0 ? "-" : "+") + format(BigInt(Math.abs(minor)), d);
  const rows: BreakdownRow[] = [];
  for (const c of group.components) {
    const converted = c.rate !== null;
    rows.push({ kind: "subtotal", minor: c.convertedBaseMinor, amount: format(BigInt(c.convertedBaseMinor), d),
      label: c.preliminary ? (converted ? `Preliminaries ${c.currency} ${format(BigInt(c.baseMinor), c.fromDecimals)} converted at ${c.rate}` : "Preliminaries and site allowances") : converted ? `Subtotal ${c.currency} ${format(BigInt(c.baseMinor), c.fromDecimals)} converted at ${c.rate}` : `Subtotal ${group.currency}` });
    for (const item of c.items ?? []) rows.push({ kind: "item", minor: item.minor, amount: format(BigInt(item.minor), c.fromDecimals),
      label: `of which: ${item.label} (${item.basis}${converted ? `; ${c.currency}, before conversion` : ""})`, ...(converted ? { currency: c.currency } : {}) });
  }
  for (const c of group.components) {
    if (c.preliminary) continue;
    const minor = c.convertedMinor - c.convertedBaseMinor, converted = c.rate !== null;
    rows.push({ kind: "escalation", minor, amount: signed(minor),
      label: converted ? `Escalation ${c.currency} ${format(BigInt(c.escalatedMinor - c.baseMinor), c.fromDecimals)} converted at ${c.rate}` : "Escalation" });
  }
  rows.push({ kind: "discount", minor: -group.discountMinor, amount: signed(-group.discountMinor), label: `Discount ${group.discountPercent}%` });
  rows.push({ kind: "contingency", minor: group.contingencyMinor, amount: signed(group.contingencyMinor), label: `Contingency ${group.contingencyPercent}%` });
  rows.push({ kind: "margin", minor: group.marginMinor, amount: signed(group.marginMinor), label: `Margin ${group.marginPercent}%` });
  if (group.tax !== null) rows.push({ kind: "tax", minor: group.taxMinor, amount: signed(group.taxMinor), label: `Tax ${group.taxPercent}% (once, on the final net)` });
  const sum = rows.filter(r => r.kind !== "item").reduce((s, r) => s + r.minor, 0);
  return { rows, total: group.total, totalMinor: group.totalMinor, reconciles: sum === group.totalMinor };
}
