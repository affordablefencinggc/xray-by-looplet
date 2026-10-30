import { preliminarySchema, priceBookLibrarySchema, type PriceBookLibrary } from "./priceBooks.ts";
import { escalatedWorksheet } from "./estimateEscalation.ts";

/**
 * E-15: preliminaries and site allowances (site establishment, scaffolding, craneage, supervision, waste). They are built up
 * separately from measured rates and every figure is typed by the estimator: nothing is defaulted or suggested. A fixed item is
 * one amount; a time-related item is a weekly rate times a duration in weeks, rounded UP to the cent. Each item declares that it
 * is not already inside a measured rate, and an item named like a measured worksheet line is refused, so one cost is never
 * counted twice. In the composed estimate they enter AFTER escalation and conversion (they are typed at today's prices, so they
 * are not escalated) and BEFORE discount, contingency, margin and tax, which then apply once to measured plus preliminaries.
 */
export type Preliminary = NonNullable<PriceBookLibrary["preliminaries"]>[number];
export type PreliminaryKind = Preliminary["kind"];
export type PreliminaryInput = { label: string; kind: PreliminaryKind; currency: string; taxBasis: "exclusive" | "inclusive"; taxPercent: number | null;
  amount?: string; weeklyRate?: string; weeks?: string; percent?: string; source: string; notInMeasuredRates: boolean };

const minorOf = (value: string) => { const [whole, fraction = ""] = value.split("."); return BigInt(whole + fraction.padEnd(2, "0")); };
const weeksHundredths = (weeks: string) => { const [whole, fraction = ""] = weeks.split("."); return BigInt(whole + fraction.padEnd(2, "0")); };
const formatMinor = (minor: bigint, decimals: number) => { const digits = minor.toString().padStart(decimals + 1, "0"); return decimals ? `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}` : digits; };
/** The measured cost a percentage item is taken of: the escalated measured lines in its currency and tax group, in their own decimals. */
export type MeasuredBase = { minor: bigint; decimals: number };
/**
 * The amount of one item in minor units (two decimals). A time-related amount rounds up; so does a percentage of the measured cost
 * (E-15), which needs the measured base of its currency and tax group.
 */
export function preliminaryMinor(item: Pick<Preliminary, "kind" | "amount" | "weeklyRate" | "weeks" | "percent">, base: MeasuredBase = { minor: 0n, decimals: 2 }): bigint {
  if (item.kind === "fixed") return minorOf(item.amount ?? "0");
  if (item.kind === "time-related") return (minorOf(item.weeklyRate ?? "0") * weeksHundredths(item.weeks ?? "0") + 99n) / 100n;
  // base (10^-d) x percent (hundredths) / 100 / 100, expressed in cents: base x pct x 10^2 / (10^d x 10^4).
  const numerator = base.minor * minorOf(item.percent ?? "0") * 100n, denominator = 10n ** BigInt(base.decimals) * 10000n;
  return (numerator + denominator - 1n) / denominator;
}
const groupKey = (p: Pick<Preliminary, "currency" | "taxBasis" | "taxPercent">) => JSON.stringify([p.currency, p.taxBasis, p.taxPercent]);
const normal = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();
const groupName = (p: Pick<Preliminary, "currency" | "taxBasis" | "taxPercent">) => `${p.currency}, ${p.taxBasis === "exclusive" ? `tax excluded ${p.taxPercent}%` : "tax included"}`;

/**
 * E-15: the measured base of each currency and tax group, after escalation and before conversion and the adjustments. Preliminaries are not in it.
 * Lines kept to different decimal places are summed exactly at the finest of them (Codex A finding 12: a group is one group whatever precision
 * its lines keep; a percentage over them was refused, and one added before a finer line joined fell silently to 0.00).
 */
function measuredBases(library: PriceBookLibrary): Map<string, MeasuredBase> {
  const bases = new Map<string, MeasuredBase>();
  for (const line of escalatedWorksheet(library).lines) {
    const key = groupKey(line as Pick<Preliminary, "currency" | "taxBasis" | "taxPercent">), seen = bases.get(key) ?? { minor: 0n, decimals: line.decimals };
    const decimals = Math.max(seen.decimals, line.decimals), up = (minor: bigint, from: number) => minor * 10n ** BigInt(decimals - from);
    bases.set(key, { minor: up(seen.minor, seen.decimals) + up(BigInt(line.escalatedMinor), line.decimals), decimals });
  }
  return bases;
}
/** Each item's amount in cents and how it was worked out, as printed under the preliminaries subtotal. */
export type PreliminaryAmount = { minor: bigint; basis: string };
export function preliminaryAmounts(library: PriceBookLibrary): Map<string, PreliminaryAmount> {
  const bases = measuredBases(library), out = new Map<string, PreliminaryAmount>();
  for (const item of library.preliminaries ?? []) {
    if (item.kind !== "percent-of-measured") {
      out.set(item.id, { minor: preliminaryMinor(item), basis: item.kind === "fixed" ? "fixed" : `${item.weeklyRate} per week x ${item.weeks} weeks` });
      continue;
    }
    const base = bases.get(groupKey(item)) ?? { minor: 0n, decimals: 2 };
    out.set(item.id, { minor: preliminaryMinor(item, base), basis: `${item.percent}% of measured ${item.currency} ${formatMinor(base.minor, base.decimals)}` });
  }
  return out;
}

export function addPreliminary(library: PriceBookLibrary, input: PreliminaryInput, makeId = () => crypto.randomUUID(), now = new Date().toISOString()): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  const item = preliminarySchema.parse({ id: makeId(), ...input, addedAt: now });
  if (item.kind === "fixed" && (item.weeklyRate !== undefined || item.weeks !== undefined || item.percent !== undefined)) throw Error("A fixed item has one amount, not a weekly rate and duration.");
  if (item.kind === "time-related" && (item.amount !== undefined || item.percent !== undefined)) throw Error("A time-related item has a weekly rate and a duration, not a fixed amount.");
  if (item.kind === "percent-of-measured" && (item.amount !== undefined || item.weeklyRate !== undefined || item.weeks !== undefined))
    throw Error("A percentage item is a percentage of the measured cost, not a fixed amount or a weekly rate.");
  let base: MeasuredBase | undefined;
  if (item.kind === "percent-of-measured") {
    const found = measuredBases(current).get(groupKey(item));
    if (!found || found.minor <= 0n) throw Error(`No measured lines are priced in ${groupName(item)}, so a percentage has nothing to apply to.`);
    base = found;
  }
  if (preliminaryMinor(item, base) <= 0n) throw Error("A preliminary item must be more than zero.");
  const label = normal(item.label);
  if ((current.preliminaries ?? []).some(p => normal(p.label) === label && groupKey(p) === groupKey(item)))
    throw Error(`"${item.label}" is already entered for that currency and tax basis. Edit or remove it instead of adding it again.`);
  const measured = escalatedWorksheet(current).lines.find(line => normal(line.description) === label);
  if (measured) throw Error(`"${item.label}" matches the measured line "${measured.description}". It is already in the estimate, so it is not added again as a preliminary.`);
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1, preliminaries: [...(current.preliminaries ?? []), item] });
}

export function removePreliminary(library: PriceBookLibrary, id: string): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  if (!current.preliminaries?.some(p => p.id === id)) throw Error("That preliminary item no longer exists.");
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1, preliminaries: current.preliminaries.filter(p => p.id !== id) });
}

/**
 * The add form. Nothing is preselected: the tax basis starts unchosen ("") like every typed figure, so an item can only be added once the estimator
 * has said whether its amount includes tax (Chrome QA 2026-10-28: the select used to start on "Tax excluded").
 */
export type PreliminaryFormState = { label: string; kind: PreliminaryKind; currency: string; taxBasis: "" | "exclusive" | "inclusive"; taxPercent: string;
  amount: string; weeklyRate: string; weeks: string; percent: string; source: string; declared: boolean };
export const EMPTY_PRELIMINARY_FORM: PreliminaryFormState = { label: "", kind: "fixed", currency: "", taxBasis: "", taxPercent: "", amount: "", weeklyRate: "", weeks: "", percent: "", source: "", declared: false };
export function preliminaryFormComplete(f: PreliminaryFormState): boolean {
  return !!(f.label && /^[A-Z]{3}$/.test(f.currency) && f.source && f.declared && f.taxBasis && (f.taxBasis === "inclusive" || f.taxPercent !== "")
    && (f.kind === "fixed" ? f.amount : f.kind === "time-related" ? f.weeklyRate && f.weeks : f.percent));
}
