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
export type PreliminaryInput = { label: string; kind: "fixed" | "time-related"; currency: string; taxBasis: "exclusive" | "inclusive"; taxPercent: number | null;
  amount?: string; weeklyRate?: string; weeks?: string; source: string; notInMeasuredRates: boolean };

const minorOf = (value: string) => { const [whole, fraction = ""] = value.split("."); return BigInt(whole + fraction.padEnd(2, "0")); };
const weeksHundredths = (weeks: string) => { const [whole, fraction = ""] = weeks.split("."); return BigInt(whole + fraction.padEnd(2, "0")); };
/** The amount of one item in minor units (two decimals). A time-related amount rounds up. */
export function preliminaryMinor(item: Pick<Preliminary, "kind" | "amount" | "weeklyRate" | "weeks">): bigint {
  if (item.kind === "fixed") return minorOf(item.amount ?? "0");
  return (minorOf(item.weeklyRate ?? "0") * weeksHundredths(item.weeks ?? "0") + 99n) / 100n;
}
const groupKey = (p: Pick<Preliminary, "currency" | "taxBasis" | "taxPercent">) => JSON.stringify([p.currency, p.taxBasis, p.taxPercent]);
const normal = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();

export function addPreliminary(library: PriceBookLibrary, input: PreliminaryInput, makeId = () => crypto.randomUUID(), now = new Date().toISOString()): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  const item = preliminarySchema.parse({ id: makeId(), ...input, addedAt: now });
  if (item.kind === "fixed" && (item.weeklyRate !== undefined || item.weeks !== undefined)) throw Error("A fixed item has one amount, not a weekly rate and duration.");
  if (item.kind === "time-related" && item.amount !== undefined) throw Error("A time-related item has a weekly rate and a duration, not a fixed amount.");
  if (preliminaryMinor(item) <= 0n) throw Error("A preliminary item must be more than zero.");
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
export type PreliminaryFormState = { label: string; kind: "fixed" | "time-related"; currency: string; taxBasis: "" | "exclusive" | "inclusive"; taxPercent: string;
  amount: string; weeklyRate: string; weeks: string; source: string; declared: boolean };
export const EMPTY_PRELIMINARY_FORM: PreliminaryFormState = { label: "", kind: "fixed", currency: "", taxBasis: "", taxPercent: "", amount: "", weeklyRate: "", weeks: "", source: "", declared: false };
export function preliminaryFormComplete(f: PreliminaryFormState): boolean {
  return !!(f.label && /^[A-Z]{3}$/.test(f.currency) && f.source && f.declared && f.taxBasis && (f.taxBasis === "inclusive" || f.taxPercent !== "") && (f.kind === "fixed" ? f.amount : f.weeklyRate && f.weeks));
}
