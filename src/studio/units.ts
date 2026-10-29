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
