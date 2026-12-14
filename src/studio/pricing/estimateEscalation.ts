import { priceBookLibrarySchema, pricedWorksheetTotals, resolvePricedLine, resolveProjectTaxSetting, reviewedEscalationSchema, type PriceBookLibrary } from "./priceBooks.ts";

/**
 * E-12: reviewed escalation. Each factor carries its source, effective date and reviewer and is applied per priced line,
 * in effective-date order, compounding. It only raises rates, and every step rounds up to the cent. A factor applies to a
 * line only when the line's supplier rate is dated on or before the factor's cut-off. Exchange rates are the reviewed
 * conversions in currencyConversion.ts and carry the same source, date and reviewer.
 */
export type ReviewedEscalation = NonNullable<PriceBookLibrary["escalations"]>[number];
export type EscalationInput = Omit<ReviewedEscalation, "id" | "reviewedAt">;
export type EscalationStep = { id: string; label: string; percent: string; source: string; effectiveDate: string; reviewedBy: string; afterMinor: number };
export type EscalatedLine = { lineId: string; description: string; currency: string; taxBasis: string; taxPercent: number | null; decimals: number; baseMinor: number; escalatedMinor: number;
  usesProjectTax?: true; steps: EscalationStep[]; applied: EscalationStep[]; skipped: string[] };
type Group = ReturnType<typeof pricedWorksheetTotals>[number];
export type EscalatedGroup = Pick<Group, "currency" | "taxBasis" | "taxPercent" | "decimals" | "count"> & { base: string; escalated: string; baseMinor: number; escalatedMinor: number };

export function addReviewedEscalation(library: PriceBookLibrary, input: EscalationInput, makeId = () => crypto.randomUUID(), now = new Date().toISOString()): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  if (input.bookId !== null && !current.books.some(book => book.id === input.bookId)) throw Error("That price book no longer exists.");
  const escalation = reviewedEscalationSchema.parse({ ...input, id: makeId(), reviewedAt: now });
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1, escalations: [...(current.escalations ?? []), escalation] });
}

export function removeReviewedEscalation(library: PriceBookLibrary, id: string): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  if (!current.escalations?.some(entry => entry.id === id)) throw Error("That escalation no longer exists.");
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1, escalations: current.escalations.filter(entry => entry.id !== id) });
}

const percent = (value: string) => { const [whole, fraction = ""] = value.split("."); return { n: BigInt(whole + fraction), d: 100n * 10n ** BigInt(fraction.length) }; };
const raise = (amount: bigint, value: string) => { const p = percent(value); return (amount * (p.d + p.n) + p.d - 1n) / p.d; };
const format = (minor: bigint, decimals: number) => {
  const digits = minor.toString().padStart(decimals + 1, "0");
  return decimals ? `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}` : digits;
};

export function escalatedWorksheet(library: PriceBookLibrary): { lines: EscalatedLine[]; groups: EscalatedGroup[] } {
  const current = priceBookLibrarySchema.parse(library);
  const projectTax = resolveProjectTaxSetting(current);
  const factors = [...(current.escalations ?? [])].sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate) || a.reviewedAt.localeCompare(b.reviewedAt) || a.id.localeCompare(b.id));
  const lines = current.worksheet.map(line => {
    const resolved = resolvePricedLine(current, line), meta = resolved.revision.metadata;
    const base = BigInt(resolved.amount.replace(".", ""));
    let amount = base;
    const steps: EscalationStep[] = [], skipped: string[] = [];
    for (const factor of factors) {
      if (factor.bookId !== null && factor.bookId !== line.bookId) continue;
      if (meta.effectiveDate > factor.ratesDatedOnOrBefore) { skipped.push(`Rate dated ${meta.effectiveDate} is dated after the cut-off ${factor.ratesDatedOnOrBefore} of "${factor.label}", so it is not escalated.`); continue; }
      amount = raise(amount, factor.percent);
      steps.push({ id: factor.id, label: factor.label, percent: factor.percent, source: factor.source, effectiveDate: factor.effectiveDate, reviewedBy: factor.reviewedBy, afterMinor: Number(amount) });
    }
    // Match the draft before grouping measured bases and composing the estimate. A declared zero wins.
    // Inclusive amounts remain gross and an unknown basis still needs review.
    // Formula assembly lines (line.assembly) also follow the project's live tax setting (e.g. GST-free 0%).
    const usesProjectTax = meta.taxBasis === "exclusive" && (meta.taxPercent === null || Boolean(line.assembly));
    return { lineId: line.id, description: resolved.row.description, currency: meta.currency, taxBasis: meta.taxBasis,
      taxPercent: usesProjectTax ? projectTax.taxPercent : meta.taxPercent, ...(usesProjectTax ? { usesProjectTax: true as const } : {}), decimals: meta.amountDecimals,
      baseMinor: Number(base), escalatedMinor: Number(amount), steps, applied: steps, skipped };
  });
  const groups = new Map<string, { group: EscalatedGroup; base: bigint; escalated: bigint }>();
  for (const line of lines) {
    const key = JSON.stringify([line.currency, line.taxBasis, line.taxPercent, line.decimals]);
    const entry = groups.get(key) ?? { group: { currency: line.currency, taxBasis: line.taxBasis as Group["taxBasis"], taxPercent: line.taxPercent, decimals: line.decimals, count: 0, base: "", escalated: "", baseMinor: 0, escalatedMinor: 0 }, base: 0n, escalated: 0n };
    entry.group.count++; entry.base += BigInt(line.baseMinor); entry.escalated += BigInt(line.escalatedMinor); groups.set(key, entry);
  }
  return { lines, groups: [...groups.values()].map(({ group, base, escalated }) => ({ ...group, base: format(base, group.decimals), escalated: format(escalated, group.decimals), baseMinor: Number(base), escalatedMinor: Number(escalated) })) };
}

/** Independent check: re-derives every compounding step from the base amount and the recorded percentages. */
export function verifyEscalatedLine(line: EscalatedLine): boolean {
  let amount = BigInt(line.baseMinor);
  for (const step of line.steps) { amount = raise(amount, step.percent); if (BigInt(step.afterMinor) !== amount) return false; }
  return BigInt(line.escalatedMinor) === amount;
}
