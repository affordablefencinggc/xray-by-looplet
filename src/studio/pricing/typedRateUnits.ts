import { quoteRate } from "./quoteRecord.ts";
import type { TypedRateInput } from "./typedRate.ts";
import { imperialUnitOf, metricUnitOf, parseArea, parseLength, quantityToImperial, quantityToMetric, rateToImperial, rateToMetric, roundDecimal, type UnitSystem } from "../units.ts";

/**
 * U-11 delivery 2 (chief, 2026-10-29): with imperial chosen, Estimate shows and takes quantities and rates per ft, sq ft or cu yd.
 * What is saved stays metric: a line typed per ft is saved per m with its quantity in m, converted exactly (see units.ts), so the
 * amount, the takeoff link, the quote and every saved price book read the same way whichever setting was used.
 */
export type TypedRateConversion = { ok: true; input: TypedRateInput } | { ok: false; reason: string };

const PLAIN = /^\d+(?:\.\d+)?$/;

/** A typed line in imperial units, as the metric line to save. Lines in any other unit (m, each, hour ...) pass through untouched. */
export function typedRateToMetric(input: TypedRateInput): TypedRateConversion {
  const metricUnit = metricUnitOf(input.unit);
  if (!metricUnit) return { ok: true, input };
  const quantity = typedQuantityToMetric(input.quantity, input.unit);
  if (!quantity) {
    return { ok: false, reason: metricUnit === "m" ? "Type the quantity in feet, such as 13.5, or in feet and inches, such as 13' 6\"."
      : metricUnit === "m2" ? "Type the quantity in square feet, such as 135." : "Type the quantity in cubic yards, such as 4.5." };
  }
  if (!input.rate.trim()) return { ok: true, input: { ...input, quantity, unit: metricUnit } };
  const rate = rateToMetric(input.rate, input.unit);
  if (!rate) return { ok: false, reason: `Type your rate for one ${input.unit.trim()} as a plain number, such as 13.50.` };
  return { ok: true, input: { ...input, quantity, unit: metricUnit, rate } };
}

/** A quantity typed in an imperial unit (a plain number, or feet and inches for ft), as the metric quantity to save; null when it cannot be read. */
export function typedQuantityToMetric(text: string, imperialUnit: string): string | null {
  const typed = text.trim(), metricUnit = metricUnitOf(imperialUnit);
  if (!metricUnit) return null;
  if (PLAIN.test(typed)) { const q = quantityToMetric(typed, imperialUnit); return q && Number(q) > 0 ? q : null; }
  if (metricUnit === "m") { const read = parseLength(typed, "imperial"); return read.ok ? roundDecimal(read.metres.toFixed(9), 6) : null; }
  if (metricUnit === "m2") { const read = parseArea(typed, "imperial"); return read.ok ? roundDecimal(read.squareMetres.toFixed(9), 6) : null; }
  return null;
}

/** A saved metric quantity and rate as the worksheet shows them: unchanged in metric; per ft, sq ft or cu yd in imperial. */
export function shownQuantityRate(quantity: string, unit: string, rate: string | number, units: UnitSystem): string {
  const imperial = units === "imperial" ? imperialUnitOf(unit) : null;
  if (!imperial) return `${quantity} ${unit} × ${quoteRate(rate)}`;
  return `${shownQuantity(quantity, unit, units)} × ${shownRate(rate, unit)}`;
}

/** A saved rate per m, m2 or m3 shown per ft, sq ft or cu yd (rounded to 6 decimals for reading, never written back). A saved rate is a number
 * with at most 6 decimals, so its 6-decimal text is exact. */
export function shownRate(rate: string | number, metricUnit: string): string {
  const text = typeof rate === "number" ? rate.toFixed(6) : rate;
  const converted = rateToImperial(text, metricUnit);
  return quoteRate(converted ? roundDecimal(converted, 6) : rate);
}

/** A saved metric quantity with its unit, as shown: unchanged in metric; to two decimals in the paired imperial unit. */
export function shownQuantity(quantity: string, unit: string, units: UnitSystem): string {
  const imperial = units === "imperial" ? imperialUnitOf(unit) : null;
  if (!imperial) return `${quantity} ${unit}`;
  const converted = quantityToImperial(quantity, unit);
  return converted ? `${Number(roundDecimal(converted, 2)).toFixed(2)} ${imperial}` : `${quantity} ${unit}`;
}

/** The quantity a takeoff offer fills in, in the unit the form shows: feet, square feet or cubic yards (6 decimals) when imperial is chosen. */
export function offerQuantity(quantity: string, unit: string, units: UnitSystem): { quantity: string; unit: string } {
  const imperial = units === "imperial" ? imperialUnitOf(unit) : null;
  const converted = imperial ? quantityToImperial(quantity, unit) : null;
  return imperial && converted ? { quantity: converted, unit: imperial } : { quantity, unit };
}

