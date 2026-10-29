import { useSyncExternalStore } from "react";

/**
 * U-11 (Daniel, 2026-10-29): metric is the default and imperial a choice. The choice changes what is shown and how a typed
 * figure is read; it never changes what is saved. Everything stored stays in metres, square metres and cubic metres, so a
 * project means the same whichever setting opened it. Conversions use the exact international definitions.
 */
export type UnitSystem = "metric" | "imperial";

export const INCH_M = 0.0254;
export const FOOT_M = 0.3048;
export const SQUARE_FOOT_M2 = 0.09290304;
export const CUBIC_YARD_M3 = 0.764554857984;

export const UNIT_SYSTEM_KEY = "xray:unit-system:v1";
export const UNIT_SYSTEM_CHANGED = "xray:unit-system-changed";
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Only the exact value "imperial" means imperial; a damaged value, no storage or blocked storage all read as metric. */
export function readUnitSystem(storage: StorageLike | undefined): UnitSystem {
  try { return storage?.getItem(UNIT_SYSTEM_KEY) === "imperial" ? "imperial" : "metric"; } catch { return "metric"; }
}

/** False when the choice could not be saved, so the page can say it holds for this visit only. Metric is stored as no value. */
export function writeUnitSystem(storage: StorageLike | undefined, system: UnitSystem): boolean {
  try {
    if (!storage) return false;
    if (system === "imperial") storage.setItem(UNIT_SYSTEM_KEY, "imperial"); else storage.removeItem(UNIT_SYSTEM_KEY);
    return true;
  } catch { return false; }
}

const browserStorage = (): Storage | undefined => { try { return typeof window === "undefined" ? undefined : window.localStorage; } catch { return undefined; } };
let visitChoice: UnitSystem | null = null;
const listeners = new Set<() => void>();
const notify = () => { for (const listener of listeners) listener(); };
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => { if (event.key === UNIT_SYSTEM_KEY || event.key === null) { visitChoice = null; notify(); } });
}

/** The unit system in use on this device now. */
export function currentUnitSystem(): UnitSystem { return visitChoice ?? readUnitSystem(browserStorage()); }

/** Choose a unit system; returns false when this browser could not keep the choice (it then holds for this visit only). */
export function chooseUnitSystem(system: UnitSystem): boolean {
  const saved = writeUnitSystem(browserStorage(), system);
  visitChoice = saved ? null : system;
  notify();
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(UNIT_SYSTEM_CHANGED, { detail: { system } }));
  return saved;
}

export function useUnitSystem(): UnitSystem {
  // The same reading on the server (static render in tests) as in the browser: there is no separate server state.
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, currentUnitSystem, currentUnitSystem);
}

function fraction(sixteenths: number): string {
  if (sixteenths === 0) return "";
  let n = sixteenths, d = 16;
  while (n % 2 === 0) { n /= 2; d /= 2; }
  return `${n}/${d}`;
}

/** A length in metres, shown in the chosen system: "4.00 m", or feet and inches to the nearest 1/16 in such as 13' 1 1/2". */
export function formatLength(metres: number, system: UnitSystem): string {
  if (system === "metric") return `${metres.toFixed(2)} m`;
  const negative = metres < 0;
  const totalSixteenths = Math.round(Math.abs(metres) / INCH_M * 16);
  const feet = Math.floor(totalSixteenths / (12 * 16));
  const rest = totalSixteenths - feet * 12 * 16;
  const inches = Math.floor(rest / 16), part = fraction(rest % 16);
  const inchText = inches > 0 && part ? `${inches} ${part}` : inches > 0 ? String(inches) : part || "0";
  return `${negative ? "-" : ""}${feet}' ${inchText}"`;
}

export function formatArea(squareMetres: number, system: UnitSystem): string {
  return system === "metric" ? `${squareMetres.toFixed(2)} m²` : `${(squareMetres / SQUARE_FOOT_M2).toFixed(2)} sq ft`;
}

export function formatVolume(cubicMetres: number, system: UnitSystem): string {
  return system === "metric" ? `${cubicMetres.toFixed(2)} m³` : `${(cubicMetres / CUBIC_YARD_M3).toFixed(2)} cu yd`;
}

/** A takeoff quantity (stored in m, m² or each) with its unit, in the chosen system. Counts are whole and never change. */
export function formatQuantityWithUnit(value: number, unit: "m" | "m²" | "ea", system: UnitSystem): string {
  if (unit === "ea") return `${Math.round(value)} ea`;
  return unit === "m" ? formatLength(value, system) : formatArea(value, system);
}

/** The unit a length field reads a bare number in. */
export function lengthFieldUnit(system: UnitSystem): string { return system === "metric" ? "m" : "ft and in, for example 13' 1 1/2\""; }

export type ParsedLength = { ok: true; metres: number } | { ok: false; reason: string };
export type ParsedArea = { ok: true; squareMetres: number } | { ok: false; reason: string };

const NUMBER = String.raw`\d+(?:\.\d+)?`;
/** A number of inches: 6, 6.5, 1/2, 1 1/2 or 1-1/2. */
const INCHES = String.raw`(?:(\d+(?:\.\d+)?)(?:[ -]+(\d+)\/(\d+))?|(\d+)\/(\d+))`;
const FEET_MARK = String.raw`\s*(?:'|ft|feet|foot)`;
const INCH_MARK = String.raw`\s*(?:"|in|inch|inches)`;
const FEET_INCHES = new RegExp(String.raw`^(${NUMBER})${FEET_MARK}(?:\s*-?\s*${INCHES}${INCH_MARK})?$`, "i");
const INCHES_ONLY = new RegExp(String.raw`^${INCHES}${INCH_MARK}$`, "i");

function inchValue(whole: string | undefined, num: string | undefined, den: string | undefined, onlyNum: string | undefined, onlyDen: string | undefined): number | null {
  if (onlyNum !== undefined) { const d = Number(onlyDen); return d > 0 ? Number(onlyNum) / d : null; }
  if (whole === undefined) return 0;
  if (num !== undefined) { const d = Number(den); if (!(d > 0)) return null; return Number(whole) + Number(num) / d; }
  return Number(whole);
}

/**
 * Read a typed length. Explicit units are always honoured (m, mm, cm, ft and in in any of the usual forms); a bare number is read in
 * the chosen system's unit (metres, or feet when imperial). Zero, negative and malformed figures are refused with a reason.
 */
export function parseLength(text: string, system: UnitSystem): ParsedLength {
  const t = text.trim();
  const refuse = (reason: string): ParsedLength => ({ ok: false, reason });
  if (!t) return refuse("Type a length.");
  let metres: number | null = null;
  const metric = t.match(new RegExp(String.raw`^(${NUMBER})\s*(mm|cm|m)$`, "i"));
  const bare = t.match(new RegExp(String.raw`^(${NUMBER})$`));
  const feetInches = t.match(FEET_INCHES);
  const inchesOnly = t.match(INCHES_ONLY);
  if (metric) metres = Number(metric[1]) * ({ mm: 0.001, cm: 0.01, m: 1 } as Record<string, number>)[metric[2].toLowerCase()];
  else if (bare) metres = Number(bare[1]) * (system === "metric" ? 1 : FOOT_M);
  else if (feetInches) {
    const inches = inchValue(feetInches[2], feetInches[3], feetInches[4], feetInches[5], feetInches[6]);
    if (inches === null) return refuse("That fraction has no size: check the number under the line.");
    if (inches >= 12) return refuse("Inches after feet must be less than 12.");
    metres = Number(feetInches[1]) * FOOT_M + inches * INCH_M;
  } else if (inchesOnly) {
    const inches = inchValue(inchesOnly[1], inchesOnly[2], inchesOnly[3], inchesOnly[4], inchesOnly[5]);
    if (inches === null) return refuse("That fraction has no size: check the number under the line.");
    metres = inches * INCH_M;
  } else return refuse(system === "metric" ? "Type a length in metres, such as 4.2, or with its unit, such as 4200 mm or 13' 9\"." : "Type feet and inches, such as 13' 1 1/2\", or a length with its unit, such as 4.2 m.");
  if (!Number.isFinite(metres) || !(metres > 0)) return refuse("A length must be more than zero.");
  return { ok: true, metres };
}

/** Read a typed area: m2 / m² / sq m, or sq ft / ft2 / ft²; a bare number is in the chosen system's unit. */
export function parseArea(text: string, system: UnitSystem): ParsedArea {
  const t = text.trim();
  const match = t.match(new RegExp(String.raw`^(${NUMBER})\s*(m2|m²|sq\s*m|sq\s*ft|ft2|ft²)?$`, "i"));
  if (!match) return { ok: false, reason: system === "metric" ? "Type an area in m², such as 12.5." : "Type an area in sq ft, such as 135." };
  const unit = match[2]?.toLowerCase().replace(/\s+/g, " ");
  const imperial = unit ? /ft/.test(unit) : system === "imperial";
  const squareMetres = Number(match[1]) * (imperial ? SQUARE_FOOT_M2 : 1);
  if (!(squareMetres > 0)) return { ok: false, reason: "An area must be more than zero." };
  return { ok: true, squareMetres };
}

/** An imperial printed scale such as 1/4" = 1'-0" as a ratio (48), or null when the text is not one. */
export function parseImperialScale(text: string): number | null {
  const match = text.trim().match(new RegExp(String.raw`^${INCHES}${INCH_MARK}\s*=\s*(${NUMBER})${FEET_MARK}(?:\s*-?\s*${INCHES}${INCH_MARK})?$`, "i"));
  if (!match) return null;
  const paper = inchValue(match[1], match[2], match[3], match[4], match[5]);
  const realInches = inchValue(match[7], match[8], match[9], match[10], match[11]);
  if (paper === null || !(paper > 0) || realInches === null) return null;
  const real = Number(match[6]) * 12 + realInches;
  if (!(real > 0)) return null;
  return real / paper;
}

/** The line exports carry: values are always metric, and when the screen showed imperial the export says so. */
export function unitsNote(system: UnitSystem): string {
  const base = "Units: metric (lengths in m, areas in m², counts each).";
  return system === "imperial" ? `${base} The screen was set to imperial; exported values stay metric.` : base;
}

/*
 * U-11 delivery 2: rates and quantities in pricing are decimal strings (a rate may have up to 6 decimals). They convert with exact decimal
 * arithmetic, never floating point: per ft = per m x 0.3048 exactly, and per m = per ft / 0.3048 rounded half-up to 6 decimals only when the
 * division does not end. A stored metric rate shown per ft and read back is therefore the same stored rate, digit for digit.
 */
type Dec = { n: bigint; s: number };
const DECIMAL = /^(\d+)(?:\.(\d+))?$/;
function parseDecimal(text: string): Dec | null {
  const match = text.trim().replace(/^\$\s*/, "").match(DECIMAL);
  if (!match) return null;
  const fraction = match[2] ?? "";
  return { n: BigInt(match[1] + fraction), s: fraction.length };
}
function decimalText(value: Dec): string {
  const digits = value.n.toString().padStart(value.s + 1, "0");
  const whole = digits.slice(0, digits.length - value.s), fraction = digits.slice(digits.length - value.s).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}
const pow10 = (k: number) => 10n ** BigInt(k);
/** a / b, rounded half-up to the given number of decimals (both positive). */
function divideRounded(a: Dec, b: Dec, places: number): Dec {
  const numerator = a.n * pow10(b.s + places), denominator = b.n * pow10(a.s);
  return { n: (2n * numerator + denominator) / (2n * denominator), s: places };
}
const multiply = (a: Dec, b: Dec): Dec => ({ n: a.n * b.n, s: a.s + b.s });

export type MetricPricingUnit = "m" | "m2" | "m3";
export type ImperialPricingUnit = "ft" | "sq ft" | "cu yd";
const FACTOR: Record<MetricPricingUnit, Dec> = { m: parseDecimal("0.3048")!, m2: parseDecimal("0.09290304")!, m3: parseDecimal("0.764554857984")! };
const PAIR: Record<MetricPricingUnit, ImperialPricingUnit> = { m: "ft", m2: "sq ft", m3: "cu yd" };
const unitKey = (unit: string) => unit.trim().toLowerCase().replace(/\s+/g, " ").replace("²", "2").replace("³", "3");

/** The imperial unit shown for a stored metric pricing unit (m, m2, m3 and their spellings), or null for units with no pair (each, hour, kg ...). */
export function imperialUnitOf(unit: string): ImperialPricingUnit | null {
  const key = unitKey(unit);
  return key === "m" ? "ft" : key === "m2" || key === "sq m" ? "sq ft" : key === "m3" || key === "cu m" ? "cu yd" : null;
}
/** The metric unit an imperial pricing unit is stored in, reading the common spellings; null when the unit is not imperial. */
export function metricUnitOf(unit: string): MetricPricingUnit | null {
  const key = unitKey(unit);
  if (["ft", "feet", "foot", "lf", "lin ft", "linear ft"].includes(key)) return "m";
  if (["sq ft", "sqft", "ft2", "sf", "square feet"].includes(key)) return "m2";
  if (["cu yd", "yd3", "cy", "cubic yards", "cubic yard"].includes(key)) return "m3";
  return null;
}
const metricKey = (unit: string): MetricPricingUnit | null => { const imperial = imperialUnitOf(unit); return imperial ? (Object.keys(PAIR) as MetricPricingUnit[]).find((k) => PAIR[k] === imperial)! : null; };

/** A rate per metric unit, shown per the paired imperial unit: the exact product with the factor. Null when it is not a plain number or has no pair. */
export function rateToImperial(rate: string, metricUnit: string): string | null {
  const value = parseDecimal(rate), key = metricKey(metricUnit);
  return value && key ? decimalText(multiply(value, FACTOR[key])) : null;
}
/** A rate typed per imperial unit, as the rate per metric unit to store: exact, or rounded half-up to 6 decimals when the division does not end. */
export function rateToMetric(rate: string, imperialUnit: string): string | null {
  const value = parseDecimal(rate), key = metricUnitOf(imperialUnit);
  return value && key ? decimalText(divideRounded(value, FACTOR[key], 6)) : null;
}
/** A metric quantity in the paired imperial unit, to 6 decimals. */
export function quantityToImperial(quantity: string, metricUnit: string): string | null {
  const value = parseDecimal(quantity), key = metricKey(metricUnit);
  return value && key ? decimalText(divideRounded(value, FACTOR[key], 6)) : null;
}
/** An imperial quantity as the metric quantity to store, to 6 decimals. */
export function quantityToMetric(quantity: string, imperialUnit: string): string | null {
  const value = parseDecimal(quantity), key = metricUnitOf(imperialUnit);
  return value && key ? decimalText(divideRounded(multiply(value, FACTOR[key]), { n: 1n, s: 0 }, 6)) : null;
}
/** A decimal string rounded half-up to the given places, trailing zeros dropped. */
export function roundDecimal(text: string, places: number): string {
  const value = parseDecimal(text);
  return value ? decimalText(divideRounded(value, { n: 1n, s: 0 }, places)) : text;
}

/** U-11 delivery 3: a length typed with feet or inch marks (13' 1 1/2", 6", 12.5'), as inches; a plain number has no mark and is refused here. */
export function parseFeetAndInches(text: string): { ok: true; inches: number } | { ok: false } {
  const t = text.trim();
  const feetInches = t.match(FEET_INCHES), inchesOnly = feetInches ? null : t.match(INCHES_ONLY);
  let inches: number | null = null;
  if (feetInches) {
    const part = inchValue(feetInches[2], feetInches[3], feetInches[4], feetInches[5], feetInches[6]);
    if (part === null || part >= 12) return { ok: false };
    inches = Number(feetInches[1]) * 12 + part;
  } else if (inchesOnly) inches = inchValue(inchesOnly[1], inchesOnly[2], inchesOnly[3], inchesOnly[4], inchesOnly[5]);
  return inches !== null && Number.isFinite(inches) && inches > 0 ? { ok: true, inches } : { ok: false };
}

/**
 * A printed drawing scale as typed in the ratio field: a plain denominator (100), a ratio (1:100), or an imperial scale (1/4" = 1'-0", read as 1:48).
 * The denominator must be from 1 to 100000, the range the field has always taken.
 */
export function readPrintedScale(text: string): { ok: true; denominator: number; imperial: string | null } | { ok: false } {
  const t = text.trim();
  const ratio = t.match(/^(?:1\s*:\s*)?(\d+(?:\.\d+)?)$/);
  const denominator = ratio ? Number(ratio[1]) : parseImperialScale(t);
  if (denominator === null || !Number.isFinite(denominator) || denominator < 1 || denominator > 100000) return { ok: false };
  return { ok: true, denominator, imperial: ratio ? null : t };
}
