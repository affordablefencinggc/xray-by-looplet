import test from "node:test";
import assert from "node:assert/strict";
import {
  FOOT_M, INCH_M, SQUARE_FOOT_M2, CUBIC_YARD_M3,
  formatLength, formatArea, formatVolume, formatQuantityWithUnit, parseLength, parseArea, parseImperialScale,
  readUnitSystem, writeUnitSystem, UNIT_SYSTEM_KEY, unitsNote,
} from "./units.ts";

// U-11 (Daniel, 2026-10-29): metric stays the default; imperial is a choice. Every figure below was worked by hand from the exact
// definitions (1 in = 25.4 mm, so 1 ft = 304.8 mm; 1 sq ft = 0.3048^2 m2; 1 cu yd = 0.9144^3 m3). Saved values stay metric.

test("the conversion factors are the exact international definitions", () => {
  assert.equal(FOOT_M, 0.3048);
  assert.equal(INCH_M, 0.0254);
  assert.equal(SQUARE_FOOT_M2, 0.09290304);
  assert.equal(CUBIC_YARD_M3, 0.764554857984);
  assert.ok(Math.abs(12 * INCH_M - FOOT_M) < 1e-15, "12 in is 1 ft (to floating-point precision)");
});

test("metric display is unchanged: two decimals and the metric unit", () => {
  assert.equal(formatLength(4, "metric"), "4.00 m");
  assert.equal(formatLength(12.345, "metric"), "12.35 m");
  assert.equal(formatArea(20, "metric"), "20.00 m²");
  assert.equal(formatVolume(1, "metric"), "1.00 m³");
});

test("imperial lengths show feet and inches to the nearest sixteenth, fractions reduced, carrying into the next foot", () => {
  // 4 m = 4 / 0.0254 = 157.480 in = 13 ft 1.480 in; 1.480 x 16 = 23.7, nearest 24/16 = 1 1/2 in.
  assert.equal(formatLength(4, "imperial"), "13' 1 1/2\"");
  assert.equal(formatLength(0.3048, "imperial"), "1' 0\"");
  // 12.345 m = 486.024 in = 40 ft 6.024 in; 6.024 x 16 = 96.4, nearest 96/16 = 6 in.
  assert.equal(formatLength(12.345, "imperial"), "40' 6\"");
  // 0.3047 m = 11.996 in; x 16 = 191.9, nearest 192/16 = 12 in, which is the next foot.
  assert.equal(formatLength(0.3047, "imperial"), "1' 0\"");
  // 10 mm = 0.3937 in; x 16 = 6.3, nearest 6/16 = 3/8 in.
  assert.equal(formatLength(0.01, "imperial"), "0' 3/8\"");
  // 1 m = 39.370 in = 3 ft 3.370 in; x 16 = 53.9, nearest 54/16 = 3 3/8 in.
  assert.equal(formatLength(1, "imperial"), "3' 3 3/8\"");
  assert.equal(formatLength(0, "imperial"), "0' 0\"");
});

test("imperial areas are square feet and volumes cubic yards, two decimals", () => {
  // 20 m2 / 0.09290304 = 215.278 sq ft.
  assert.equal(formatArea(20, "imperial"), "215.28 sq ft");
  assert.equal(formatArea(SQUARE_FOOT_M2, "imperial"), "1.00 sq ft");
  // 1 m3 / 0.764554857984 = 1.30795 cu yd.
  assert.equal(formatVolume(1, "imperial"), "1.31 cu yd");
  assert.equal(formatVolume(CUBIC_YARD_M3, "imperial"), "1.00 cu yd");
});

test("a quantity in a takeoff unit is shown in the chosen system; counts never change", () => {
  assert.equal(formatQuantityWithUnit(4, "m", "imperial"), "13' 1 1/2\"");
  assert.equal(formatQuantityWithUnit(20, "m²", "imperial"), "215.28 sq ft");
  assert.equal(formatQuantityWithUnit(3, "ea", "imperial"), "3 ea");
  assert.equal(formatQuantityWithUnit(4, "m", "metric"), "4.00 m");
  assert.equal(formatQuantityWithUnit(3, "ea", "metric"), "3 ea");
});

test("typed lengths: feet-inches in every common form, a bare number in the chosen unit, explicit metric always honoured", () => {
  const close = (got: { ok: true; metres: number } | { ok: false; reason: string }, want: number) => {
    assert.ok(got.ok, JSON.stringify(got));
    if (got.ok) assert.ok(Math.abs(got.metres - want) < 1e-12, `${got.metres} != ${want}`);
  };
  // 13 ft 1 1/2 in = 13 x 0.3048 + 1.5 x 0.0254 = 3.9624 + 0.0381 = 4.0005 m.
  for (const text of ["13' 1 1/2\"", "13'-1 1/2\"", "13' 1-1/2\"", "13 ft 1.5 in", "13ft 1.5in", "13'1.5\""]) close(parseLength(text, "imperial"), 4.0005);
  close(parseLength("6\"", "imperial"), 0.1524);
  close(parseLength("1/2\"", "imperial"), 0.0127);
  close(parseLength("12.5'", "imperial"), 3.81);
  close(parseLength("10", "imperial"), 3.048);
  close(parseLength("10", "metric"), 10);
  close(parseLength("3.2 m", "imperial"), 3.2);
  close(parseLength("150 mm", "imperial"), 0.15);
  close(parseLength("13' 1 1/2\"", "metric"), 4.0005);
  for (const bad of ["", "abc", "-3", "3'' 4", "1/0\"", "5 m 2", "0", "12' 13\""]) {
    const got = parseLength(bad, "imperial");
    assert.equal(got.ok, false, bad);
  }
});

test("typed areas: a bare number is in the chosen unit; explicit units are honoured", () => {
  const value = (text: string, system: "metric" | "imperial") => { const got = parseArea(text, system); assert.ok(got.ok, text); return got.ok ? got.squareMetres : NaN; };
  assert.ok(Math.abs(value("100", "imperial") - 9.290304) < 1e-12);
  assert.equal(value("100", "metric"), 100);
  assert.ok(Math.abs(value("100 sq ft", "metric") - 9.290304) < 1e-12);
  assert.equal(value("12 m2", "imperial"), 12);
  assert.equal(value("12 m²", "imperial"), 12);
  assert.equal(parseArea("-1", "metric").ok, false);
});

test("imperial printed scales read as a drawing ratio", () => {
  // 1/4 in on paper = 12 in real: 12 / 0.25 = 48.
  assert.equal(parseImperialScale("1/4\" = 1'-0\""), 48);
  assert.equal(parseImperialScale("1/8\"=1'-0\""), 96);
  assert.equal(parseImperialScale("3/16\" = 1'-0\""), 64);
  assert.equal(parseImperialScale("1-1/2\" = 1'-0\""), 8);
  assert.equal(parseImperialScale("1\" = 10'"), 120);
  assert.equal(parseImperialScale("1\" = 20'-0\""), 240);
  assert.equal(parseImperialScale("1:100"), null, "a metric ratio is not an imperial scale");
  assert.equal(parseImperialScale("1/4\" = 0'"), null);
});

test("the choice is kept per device: only the exact value imperial means imperial; anything else, or no storage, is metric", () => {
  const map = new Map<string, string>();
  const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); }, removeItem: (k: string) => { map.delete(k); } };
  assert.equal(readUnitSystem(storage), "metric");
  assert.equal(writeUnitSystem(storage, "imperial"), true);
  assert.equal(map.get(UNIT_SYSTEM_KEY), "imperial");
  assert.equal(readUnitSystem(storage), "imperial");
  map.set(UNIT_SYSTEM_KEY, "IMPERIAL ");
  assert.equal(readUnitSystem(storage), "metric", "a damaged value is metric");
  assert.equal(writeUnitSystem(storage, "metric"), true);
  assert.equal(map.has(UNIT_SYSTEM_KEY), false, "metric is the default, so it is stored as no value");
  assert.equal(readUnitSystem(undefined), "metric");
  const throwing = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
  assert.equal(readUnitSystem(throwing), "metric");
  assert.equal(writeUnitSystem(throwing, "imperial"), false);
});

test("exports say their units: values stay metric whatever is shown", () => {
  assert.equal(unitsNote("metric"), "Units: metric (lengths in m, areas in m², counts each).");
  assert.equal(unitsNote("imperial"), "Units: metric (lengths in m, areas in m², counts each). The screen was set to imperial; exported values stay metric.");
});

// U-11 delivery 2 (chief, 2026-10-29): rates are stored metric and shown and typed per ft, sq ft or cu yd when imperial is chosen.
// The conversions are exact decimal arithmetic, not floating point: a rate per ft is the rate per m x 0.3048 exactly, and back.
import { rateToImperial, rateToMetric, quantityToImperial, quantityToMetric, imperialUnitOf, metricUnitOf, roundDecimal } from "./units.ts";

test("a stored metric rate shown per imperial unit is the exact product", () => {
  assert.equal(rateToImperial("45", "m"), "13.716");          // 45 x 0.3048
  assert.equal(rateToImperial("12.34", "m"), "3.761232");     // 12.34 x 0.3048
  assert.equal(rateToImperial("100", "m2"), "9.290304");      // 100 x 0.09290304
  assert.equal(rateToImperial("50", "m3"), "38.2277428992");  // 50 x 0.764554857984
  assert.equal(rateToImperial("0.000001", "m"), "0.0000003048");
});

test("a rate typed per imperial unit is stored per metric unit, exactly when it divides and rounded half-up to 6 decimals when it does not", () => {
  assert.equal(rateToMetric("13.716", "ft"), "45");
  assert.equal(rateToMetric("9.290304", "sq ft"), "100");
  assert.equal(rateToMetric("38.2277428992", "cu yd"), "50");
  assert.equal(rateToMetric("13", "ft"), "42.650919");        // 13 / 0.3048 = 42.6509186351...
  assert.equal(rateToMetric("1", "sq ft"), "10.76391");       // 1 / 0.09290304 = 10.7639104167... -> 10.763910
  assert.equal(rateToMetric("1", "cu yd"), "1.307951");       // 1 / 0.764554857984 = 1.3079506193...
  assert.equal(rateToMetric("$13.716", "ft"), "45", "a leading dollar sign is not part of the number");
  assert.equal(rateToMetric("1,000", "ft"), null, "separators are not guessed");
});

test("round trips leave the stored metric rate unchanged, and a typed imperial rate reads back as typed", () => {
  const metric = ["45", "12.34", "0.01", "999999.999999", "85.5", "3.333333", "0.000001", "100"];
  for (const unit of ["m", "m2", "m3"] as const) for (const rate of metric) {
    assert.equal(rateToMetric(rateToImperial(rate, unit)!, imperialUnitOf(unit)!), rate, `${rate} per ${unit}`);
  }
  const typed = ["13", "13.5", "13.72", "7.25", "0.99", "1234.5678", "2.000001", "0.5"];
  for (const unit of ["ft", "sq ft", "cu yd"] as const) for (const rate of typed) {
    const decimals = rate.includes(".") ? rate.split(".")[1].length : 0;
    const back = roundDecimal(rateToImperial(rateToMetric(rate, unit)!, metricUnitOf(unit)!)!, decimals);
    assert.equal(back, rate, `${rate} per ${unit} -> ${rateToMetric(rate, unit)} per ${metricUnitOf(unit)} -> ${back}`);
  }
});

test("quantities convert to 6 decimals, and a takeoff quantity survives the trip to feet and back", () => {
  assert.equal(quantityToImperial("4", "m"), "13.12336");     // 4 / 0.3048 = 13.1233595801...
  assert.equal(quantityToMetric("13.12336", "ft"), "4");      // 13.12336 x 0.3048 = 4.000000128 -> 4.000000
  assert.equal(quantityToImperial("20", "m2"), "215.278208"); // 20 / 0.09290304 = 215.2782083...
  assert.equal(quantityToMetric("215.278208", "sq ft"), "20");
  assert.equal(quantityToMetric("100", "sq ft"), "9.290304");
  for (const q of ["4", "4.4", "12.35", "0.01", "99.99", "1234.56"]) {
    for (const unit of ["m", "m2", "m3"] as const) assert.equal(quantityToMetric(quantityToImperial(q, unit)!, imperialUnitOf(unit)!), q, `${q} ${unit}`);
  }
});

test("unit names: metric m, m2, m3 pair with ft, sq ft, cu yd; common spellings are read; anything else has no pair", () => {
  assert.equal(imperialUnitOf("m"), "ft"); assert.equal(imperialUnitOf("m²"), "sq ft"); assert.equal(imperialUnitOf("M2"), "sq ft"); assert.equal(imperialUnitOf("m3"), "cu yd");
  assert.equal(imperialUnitOf("each"), null); assert.equal(imperialUnitOf("hour"), null);
  for (const name of ["ft", "feet", "LF", "lin ft"]) assert.equal(metricUnitOf(name), "m", name);
  for (const name of ["sq ft", "sqft", "ft2", "ft²", "SF"]) assert.equal(metricUnitOf(name), "m2", name);
  for (const name of ["cu yd", "yd3", "yd³", "CY"]) assert.equal(metricUnitOf(name), "m3", name);
  assert.equal(metricUnitOf("m"), null, "a metric unit is not an imperial one");
  assert.equal(roundDecimal("3.7612325", 6), "3.761233"); assert.equal(roundDecimal("13.7159999", 2), "13.72"); assert.equal(roundDecimal("45.000", 2), "45");
});

// U-11 delivery 3: calibration. A known distance can be typed in feet and inches, and an imperial printed scale reads as a ratio.
import { parseFeetAndInches, readPrintedScale } from "./units.ts";
test("feet and inches read as a whole number of inches, exactly", () => {
  // 13' 1 1/2" = 13 x 12 + 1.5 = 157.5 in (13.125 ft).
  for (const text of ["13' 1 1/2\"", "13'-1 1/2\"", "13' 1-1/2\"", "13ft 1.5in", "13 ft 1.5 in"]) assert.deepEqual(parseFeetAndInches(text), { ok: true, inches: 157.5 }, text);
  assert.deepEqual(parseFeetAndInches("13'"), { ok: true, inches: 156 });
  assert.deepEqual(parseFeetAndInches("6\""), { ok: true, inches: 6 });
  assert.deepEqual(parseFeetAndInches("3/8\""), { ok: true, inches: 0.375 });
  assert.deepEqual(parseFeetAndInches("12.5'"), { ok: true, inches: 150 });
  // A plain number has no mark, so the Unit box decides what it means; malformed or zero figures are refused.
  for (const text of ["13.5", "", "abc", "12' 13\"", "1/0\"", "0'", "-3'"]) assert.equal(parseFeetAndInches(text).ok, false, text);
});

test("a printed scale reads as a ratio from 1:n, a bare n, or an imperial scale", () => {
  assert.deepEqual(readPrintedScale("100"), { ok: true, denominator: 100, imperial: null });
  assert.deepEqual(readPrintedScale("1:100"), { ok: true, denominator: 100, imperial: null });
  assert.deepEqual(readPrintedScale(" 1 : 50 "), { ok: true, denominator: 50, imperial: null });
  // 1/4" on paper = 1'-0" = 12" real: 12 / 0.25 = 48.
  assert.deepEqual(readPrintedScale("1/4\" = 1'-0\""), { ok: true, denominator: 48, imperial: "1/4\" = 1'-0\"" });
  assert.deepEqual(readPrintedScale("1\" = 20'"), { ok: true, denominator: 240, imperial: "1\" = 20'" });
  for (const text of ["", "0", "1:0", "abc", "1:100000000", "1/4\" = 0'"]) assert.equal(readPrintedScale(text).ok, false, text);
});
