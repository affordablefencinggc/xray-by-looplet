import { priceBookLibrarySchema, costEventSchema, type PriceBookLibrary } from "./priceBooks.ts";
import { verifyIssuedQuote } from "./quoteSeal.ts";

/**
 * E-14: cost-to-complete and variations against a SEALED issued quote. The baseline is the quote's frozen composed total
 * (E-13). A variation never edits the quote: it is an append-only event that cites the quote's content hash, as are its
 * decision and every cost to date. Every input is typed and sourced. Approved total = original + approved variations;
 * cost-to-complete = approved total - cost to date. Proposed and rejected variations are shown and never counted.
 */
export type CostEvent = NonNullable<PriceBookLibrary["costControl"]>[number];
export type VariationInput = { label: string; amount: string; reason: string; source: string; currency?: string };
export type DecisionInput = { decision: "approved" | "rejected"; decidedBy: string; source: string };
export type CostInput = { label: string; amount: string; incurredOn: string; source: string; currency?: string };
export type ForecastInput = { estimateToComplete: string; asOf: string; basis: string; forecastBy: string; currency?: string };
/**
 * E-14: a typed forecast of the final cost. The forecast final cost is the cost to date when the forecast was recorded plus its estimate to
 * complete, so a cost recorded afterwards is not counted twice: it is counted in costsSinceForecast, a prompt for a new forecast. The variance
 * is the approved total less the forecast final cost: positive is under the approved total, negative over it.
 */
export type ReconciledForecast = { id: string; estimateToComplete: string; estimateToCompleteMinor: number; asOf: string; basis: string; forecastBy: string;
  costToDateAtForecast: string; costToDateAtForecastMinor: number; forecastFinal: string; forecastFinalMinor: number; variance: string; varianceMinor: number;
  overApproved: boolean; costsSinceForecast: number };
export type ReconciledVariation = { id: string; label: string; amount: string; amountMinor: number; reason: string; source: string; status: "proposed" | "approved" | "rejected"; decidedBy: string | null; decisionSource: string | null };
export type Reconciliation = {
  quoteId: string; reference: string; quoteSha256: string; currency: string;
  original: string; originalMinor: number; originalParts: { taxLabel: string; total: string; totalMinor: number }[]; variations: ReconciledVariation[];
  approvedVariationsTotal: string; approvedVariationsMinor: number; proposedTotal: string; proposedMinor: number; rejectedTotal: string; rejectedMinor: number;
  approvedTotal: string; approvedTotalMinor: number;
  costs: { id: string; label: string; amount: string; amountMinor: number; incurredOn: string; source: string }[];
  costToDate: string; costToDateMinor: number; costToComplete: string; costToCompleteMinor: number; overrun: boolean;
  /** Every forecast, oldest first; `forecast` is the latest, or null when none is recorded. */
  forecasts: ReconciledForecast[]; forecast: ReconciledForecast | null;
};

const toMinor = (value: string): bigint => { const negative = value.startsWith("-"), [whole, part = ""] = value.replace("-", "").split("."); const n = BigInt(whole + part.padEnd(2, "0")); return negative ? -n : n; };
const toText = (minor: bigint): string => { const negative = minor < 0n, digits = (negative ? -minor : minor).toString().padStart(3, "0"); return `${negative ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}`; };

function sealedQuote(library: PriceBookLibrary, quoteId: string) {
  const quote = library.issuedQuotes?.find(q => q.issue.id === quoteId);
  if (!quote) throw Error("That quote no longer exists.");
  if (!quote.seal) throw Error("Only a sealed quote has a frozen total to measure against. Issue it with an approval first.");
  const check = verifyIssuedQuote(quote);
  if (!check.ok) throw Error("The quote's seal check failed, so it cannot be a baseline: " + check.problems.join(" "));
  return quote;
}

/**
 * The baseline in one currency is EVERY sealed group in that currency (a quote can hold tax-excluded and tax-included lines in the same
 * currency, each its own group). Chrome QA 2026-10-28: only the first group was taken, so a second AUD group was silently left out.
 */
function chooseCurrency(quote: ReturnType<typeof sealedQuote>, currency?: string) {
  const groups = quote.seal!.composed.groups, currencies = [...new Set(groups.map(g => g.currency))];
  if (!currency && currencies.length !== 1) throw Error(`Choose the currency to measure against: ${currencies.join(", ")}.`);
  const chosen = currency ?? currencies[0], mine = groups.filter(g => g.currency === chosen);
  if (!mine.length) throw Error(`This quote has no sealed total in ${chosen}.`);
  if (mine.some(g => g.decimals !== 2)) throw Error("Cost control supports two-decimal currencies only.");
  const parts = mine.map(g => ({ taxLabel: g.taxBasis === "exclusive" ? (g.taxPercent === null ? "tax excluded" : `tax excluded (${g.taxPercent}%)`) : g.taxBasis === "inclusive" ? "tax included" : "tax basis not stated",
    total: g.total, totalMinor: g.totalMinor }));
  return { currency: chosen, totalMinor: parts.reduce((s, p) => s + p.totalMinor, 0), parts };
}

function append(library: PriceBookLibrary, event: unknown): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  const parsed = costEventSchema.parse(event);
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1, costControl: [...(current.costControl ?? []), parsed] });
}

export function proposeVariation(library: PriceBookLibrary, quoteId: string, input: VariationInput, makeId = () => crypto.randomUUID(), now = new Date().toISOString()): PriceBookLibrary {
  const quote = sealedQuote(priceBookLibrarySchema.parse(library), quoteId), group = chooseCurrency(quote, input.currency);
  return append(library, { type: "variation-proposed", id: makeId(), quoteId, quoteSha256: quote.seal!.delivery.contentSha256, currency: group.currency, at: now, label: input.label, amount: input.amount, reason: input.reason, source: input.source });
}

export function decideVariation(library: PriceBookLibrary, quoteId: string, variationId: string, input: DecisionInput, makeId = () => crypto.randomUUID(), now = new Date().toISOString()): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library), quote = sealedQuote(current, quoteId);
  const proposal = current.costControl?.find(e => e.type === "variation-proposed" && e.id === variationId && e.quoteId === quoteId);
  if (!proposal) throw Error("That variation no longer exists.");
  if (current.costControl?.some(e => e.type === "variation-decided" && e.variationId === variationId)) throw Error("That variation is already decided.");
  return append(current, { type: "variation-decided", id: makeId(), quoteId, quoteSha256: quote.seal!.delivery.contentSha256, currency: proposal.currency, at: now, variationId, decision: input.decision, decidedBy: input.decidedBy, source: input.source });
}

export function recordCost(library: PriceBookLibrary, quoteId: string, input: CostInput, makeId = () => crypto.randomUUID(), now = new Date().toISOString()): PriceBookLibrary {
  const quote = sealedQuote(priceBookLibrarySchema.parse(library), quoteId), group = chooseCurrency(quote, input.currency);
  return append(library, { type: "cost-recorded", id: makeId(), quoteId, quoteSha256: quote.seal!.delivery.contentSha256, currency: group.currency, at: now, label: input.label, amount: input.amount, incurredOn: input.incurredOn, source: input.source });
}

export function recordForecast(library: PriceBookLibrary, quoteId: string, input: ForecastInput, makeId = () => crypto.randomUUID(), now = new Date().toISOString()): PriceBookLibrary {
  const quote = sealedQuote(priceBookLibrarySchema.parse(library), quoteId), group = chooseCurrency(quote, input.currency);
  return append(library, { type: "forecast-recorded", id: makeId(), quoteId, quoteSha256: quote.seal!.delivery.contentSha256, currency: group.currency, at: now,
    estimateToComplete: input.estimateToComplete, asOf: input.asOf, basis: input.basis, forecastBy: input.forecastBy });
}

export function reconcileCosts(library: PriceBookLibrary, quoteId: string, currency?: string): Reconciliation {
  const current = priceBookLibrarySchema.parse(library), quote = sealedQuote(current, quoteId), group = chooseCurrency(quote, currency);
  const events = (current.costControl ?? []).filter(e => e.quoteId === quoteId && e.currency === group.currency);
  const decisions = new Map(events.flatMap(e => e.type === "variation-decided" ? [[e.variationId, e] as const] : []));
  const variations: ReconciledVariation[] = events.flatMap(e => {
    if (e.type !== "variation-proposed") return [];
    const d = decisions.get(e.id);
    return [{ id: e.id, label: e.label, amount: e.amount, amountMinor: Number(toMinor(e.amount)), reason: e.reason, source: e.source, status: d ? d.decision : "proposed" as const, decidedBy: d?.decidedBy ?? null, decisionSource: d?.source ?? null }];
  });
  const costs = events.flatMap(e => e.type === "cost-recorded" ? [{ id: e.id, label: e.label, amount: e.amount, amountMinor: Number(toMinor(e.amount)), incurredOn: e.incurredOn, source: e.source }] : []);
  const sum = (items: { amountMinor: number }[]) => items.reduce((s, i) => s + BigInt(i.amountMinor), 0n);
  const original = BigInt(group.totalMinor), approved = sum(variations.filter(v => v.status === "approved")), total = original + approved, spent = sum(costs), toComplete = total - spent;
  let costsSoFar = 0n, costCount = 0;
  const forecasts: ReconciledForecast[] = [];
  for (const e of events) {
    if (e.type === "cost-recorded") { costsSoFar += toMinor(e.amount); costCount++; continue; }
    if (e.type !== "forecast-recorded") continue;
    const etc = toMinor(e.estimateToComplete), final = costsSoFar + etc, variance = total - final;
    forecasts.push({ id: e.id, estimateToComplete: toText(etc), estimateToCompleteMinor: Number(etc), asOf: e.asOf, basis: e.basis, forecastBy: e.forecastBy,
      costToDateAtForecast: toText(costsSoFar), costToDateAtForecastMinor: Number(costsSoFar), forecastFinal: toText(final), forecastFinalMinor: Number(final),
      variance: toText(variance), varianceMinor: Number(variance), overApproved: variance < 0n, costsSinceForecast: -costCount });
  }
  for (const f of forecasts) f.costsSinceForecast += costCount;
  return { forecasts, forecast: forecasts.at(-1) ?? null, quoteId, reference: quote.reference, quoteSha256: quote.seal!.delivery.contentSha256, currency: group.currency, original: toText(original), originalMinor: Number(original), originalParts: group.parts, variations,
    approvedVariationsTotal: toText(approved), approvedVariationsMinor: Number(approved), proposedTotal: toText(sum(variations.filter(v => v.status === "proposed"))), proposedMinor: Number(sum(variations.filter(v => v.status === "proposed"))),
    rejectedTotal: toText(sum(variations.filter(v => v.status === "rejected"))), rejectedMinor: Number(sum(variations.filter(v => v.status === "rejected"))),
    approvedTotal: toText(total), approvedTotalMinor: Number(total), costs, costToDate: toText(spent), costToDateMinor: Number(spent), costToComplete: toText(toComplete), costToCompleteMinor: Number(toComplete), overrun: toComplete < 0n };
}

/** Independent check: re-derives every total from the listed variations, costs and the original. */
export function verifyReconciliation(r: Reconciliation): boolean {
  const sum = (items: { amountMinor: number }[]) => items.reduce((s, i) => s + i.amountMinor, 0);
  const approved = sum(r.variations.filter(v => v.status === "approved")), spent = sum(r.costs);
  const total = r.originalMinor + approved;
  return r.originalParts.length > 0 && r.originalParts.reduce((s, p) => s + p.totalMinor, 0) === r.originalMinor && r.approvedVariationsMinor === approved && r.approvedTotalMinor === total && r.costToDateMinor === spent && r.costToCompleteMinor === total - spent
    && r.overrun === (total - spent < 0) && r.proposedMinor === sum(r.variations.filter(v => v.status === "proposed")) && r.rejectedMinor === sum(r.variations.filter(v => v.status === "rejected"))
    && r.approvedTotal === toText(BigInt(total)) && r.costToComplete === toText(BigInt(total - spent)) && r.costToDate === toText(BigInt(spent))
    && r.forecasts.every(f => f.forecastFinalMinor === f.costToDateAtForecastMinor + f.estimateToCompleteMinor && f.varianceMinor === total - f.forecastFinalMinor
      && f.overApproved === (f.varianceMinor < 0) && f.costToDateAtForecastMinor <= spent && f.estimateToCompleteMinor >= 0 && f.costsSinceForecast >= 0
      && f.forecastFinal === toText(BigInt(f.forecastFinalMinor)) && f.variance === toText(BigInt(f.varianceMinor)) && f.costToDateAtForecast === toText(BigInt(f.costToDateAtForecastMinor))
      && f.estimateToComplete === toText(BigInt(f.estimateToCompleteMinor)))
    && JSON.stringify(r.forecast) === JSON.stringify(r.forecasts.at(-1) ?? null);
}
