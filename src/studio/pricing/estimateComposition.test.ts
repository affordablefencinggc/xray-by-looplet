import test from "node:test";
import assert from "node:assert/strict";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, setProjectTaxSetting, type PriceImport, type PriceBookLibrary } from "./priceBooks.ts";
import { addReviewedConversion } from "./currencyConversion.ts";
import { addReviewedEscalation } from "./estimateEscalation.ts";
import { setEstimateAdjustments } from "./estimateAdjustments.ts";
import { COMPOSITION_ORDER, breakdownRows, composeEstimate, verifyComposedGroup } from "./estimateComposition.ts";
import { addPreliminary } from "./preliminaries.ts";

/** Synthetic E-13 composition fixture: invented rates and ids, no customer data. */
let counter = 1100;
const makeId = () => `00000000-0000-4000-8000-${String(counter++).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;
const source = { fileName: "rates.csv", sha256: "f".repeat(64), sizeBytes: 100, delimiter: "," as const, kind: "csv" as const,
  headers: ["code", "description", "unit", "rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } };
const book = (currency: string, rate: number, taxBasis: "exclusive" | "inclusive" = "exclusive"): PriceImport => ({
  metadata: { supplier: "QA synthetic supplier", currency, amountDecimals: 2, taxBasis, taxPercent: 10, effectiveDate: "2026-10-22", sourceReference: "Synthetic composition fixture" },
  source, rows: [{ sourceLine: 2, stockCode: "QA-1", description: "Synthetic item", unit: "each", rate }] });
function library(specs: [string, number, string, ("exclusive" | "inclusive")?][]): PriceBookLibrary {
  let lib = emptyPriceBookLibrary("job-e13");
  specs.forEach(([currency, rate, qty, basis], i) => {
    lib = appendPriceBookRevision(lib, book(currency, rate, basis), `Book ${i}`, null, makeId, "2026-10-22T00:00:00.000Z");
    lib = addPricedLine(lib, lib.books[i].id, 1, 2, qty, makeId, "2026-10-22T00:00:00.000Z");
  });
  return lib;
}
const escalation = { label: "Supplier increase", percent: "4", bookId: null, ratesDatedOnOrBefore: "2026-12-31", effectiveDate: "2027-01-01", source: "Synthetic notice", reviewedBy: "QA reviewer" };
const conversion = { from: "USD", to: "AUD", rate: "1.5", toDecimals: 2, source: "Synthetic treasury sheet", effectiveDate: "2026-12-01", reviewedBy: "QA reviewer" };
const adjustments = { discountPercent: "10", contingencyPercent: "5", marginPercent: "12", note: "Synthetic" };
function full(): PriceBookLibrary {
  let lib = library([["AUD", 100, "10"], ["USD", 20, "10"]]);
  lib = addReviewedEscalation(lib, escalation, makeId, "2026-12-01T00:00:00.000Z");
  lib = addReviewedConversion(lib, conversion, makeId, "2026-12-01T00:00:00.000Z");
  return setEstimateAdjustments(lib, adjustments);
}

test("E-14: only a missing exclusive rate inherits project tax, with zero, mixed and unknown bases preserved", () => {
  const lib = library([["AUD", 100, "1"], ["AUD", 20, "1"], ["AUD", 30, "1"], ["AUD", 40, "1", "inclusive"], ["AUD", 50, "1"]]);
  const rates = lib.books.map(b => b.revisions[0].metadata);
  rates[0].taxPercent = null;
  rates[1].taxPercent = 0;
  rates[3].taxPercent = null;
  rates[4].taxBasis = "unspecified";
  rates[4].taxPercent = null;
  const { groups } = composeEstimate(setProjectTaxSetting(lib, "custom", 7.5));
  assert.deepEqual(groups.map(g => [g.taxBasis, g.taxPercent, g.tax, g.total]), [
    ["exclusive", 7.5, "7.50", "107.50"], ["exclusive", 0, "0.00", "20.00"], ["exclusive", 10, "3.00", "33.00"],
    ["inclusive", null, null, "40.00"], ["unspecified", null, null, "50.00"],
  ]);
  assert.ok(groups.every(verifyComposedGroup));
  const free = composeEstimate(setProjectTaxSetting(lib, "gst-free")).groups;
  assert.deepEqual(free.map(g => [g.taxPercent, g.total]), [[0, "120.00"], [10, "33.00"], [null, "40.00"], [null, "50.00"]]);
});

test("E-14: project and declared rates share one rounding group and measured allowance base", () => {
  const lib = library([["AUD", 0.05, "1"], ["AUD", 0.05, "1"]]);
  lib.books[0].revisions[0].metadata.taxPercent = null;
  const summed = composeEstimate(lib).groups;
  assert.deepEqual(summed.map(g => [g.tax, g.total]), [["0.01", "0.11"]]);
  const withAllowance = addPreliminary(lib, { label: "Site allowance", kind: "percent-of-measured", currency: "AUD",
    taxBasis: "exclusive", taxPercent: 10, percent: "20", source: "Synthetic", notInMeasuredRates: true }, makeId, "2026-10-22T00:00:00.000Z");
  const [group] = composeEstimate(withAllowance).groups;
  assert.deepEqual([group.preliminariesMinor, group.tax, group.total], [2, "0.01", "0.13"]);
  assert.ok(verifyComposedGroup(group));
});

test("the fixed order is escalation, conversion, discount, contingency, margin, then tax once", () => {
  assert.deepEqual([...COMPOSITION_ORDER], ["escalation", "conversion", "discount", "contingency", "margin", "tax"]);
});

test("1000.00 AUD and 200.00 USD compose to 1574.06 AUD across escalation, conversion, adjustments and GST", () => {
  // Before escalation, in AUD: 1000.00 + 200.00 USD x 1.5 = 1300.00. AUD 1000.00 + 4% = 1040.00. USD 200.00 + 4% = 208.00, x 1.5 = 312.00 AUD. Merged 1352.00.
  // Discount 10% = 135.20 -> 1216.80. Contingency 5% = 60.84 -> 1277.64. Margin 12% = 153.3168 -> 153.32 -> 1430.96.
  // GST 10% = 143.096 -> 143.10 (half up). Total 1574.06.
  const result = composeEstimate(full(), "AUD");
  assert.equal(result.groups.length, 1);
  const [g] = result.groups;
  assert.deepEqual({ base: g.baseMinor, escalated: g.escalatedMinor, converted: g.convertedMinor, discount: g.discountMinor, afterDiscount: g.afterDiscountMinor, contingency: g.contingencyMinor,
    margin: g.marginMinor, net: g.netMinor, tax: g.taxMinor, total: g.totalMinor },
    { base: 130000, escalated: 124800, converted: 135200, discount: 13520, afterDiscount: 121680, contingency: 6084, margin: 15332, net: 143096, tax: 14310, total: 157406 });
  assert.equal(g.total, "1574.06");
  assert.equal(g.currency, "AUD");
  assert.equal(result.unconverted.length, 0);
  assert.equal(verifyComposedGroup(g), true);
});

test("an independent cent-level derivation agrees with the composer", () => {
  const cents = (n: number) => Math.round(n);
  const aud = 100000, usd = 20000;
  const up = (x: number, pct: number) => Math.ceil(x * (1 + pct / 100) - 1e-9);
  const escAud = up(aud, 4), escUsd = up(usd, 4);
  const conv = Math.floor((escUsd * 15 + 5) / 10); // x 1.5 half up
  const net0 = escAud + conv;
  const afterDisc = net0 - Math.floor(net0 * 10 / 100);
  const afterCont = afterDisc + Math.ceil(afterDisc * 5 / 100);
  const net = afterCont + Math.ceil(afterCont * 12 / 100);
  const tax = Math.floor(net * 10 / 100 + 0.5);
  assert.equal(composeEstimate(full(), "AUD").groups[0].totalMinor, net + tax);
  assert.equal(cents(net + tax), 157406);
});

test("without a target currency each currency is composed on its own and never merged", () => {
  const result = composeEstimate(full());
  const byCurrency = Object.fromEntries(result.groups.map(g => [g.currency, g]));
  // AUD: 1040.00 -> -104.00 = 936.00 -> +46.80 = 982.80 -> +117.94 = 1100.74 -> GST 110.07 -> 1210.81.
  assert.equal(byCurrency.AUD.total, "1210.81");
  // USD: 208.00 -> -20.80 = 187.20 -> +9.36 = 196.56 -> +23.59 = 220.15 -> GST 22.02 (half up of 22.015) -> 242.17.
  assert.equal(byCurrency.USD.total, "242.17");
  assert.ok(result.groups.every(verifyComposedGroup));
});

test("a currency with no reviewed conversion stays separate and is reported, never guessed", () => {
  let lib = library([["AUD", 100, "10"], ["USD", 20, "10"]]);
  lib = setEstimateAdjustments(lib, adjustments);
  const result = composeEstimate(lib, "AUD");
  assert.deepEqual(result.groups.map(g => g.currency).sort(), ["AUD", "USD"]);
  assert.match(result.unconverted.map(u => u.reason).join(" "), /No reviewed conversion from USD to AUD/);
});

test("tax-included groups are adjusted as gross and no tax is added on top", () => {
  let lib = library([["AUD", 11, "10", "inclusive"]]);
  lib = setEstimateAdjustments(lib, { discountPercent: "0", contingencyPercent: "0", marginPercent: "10", note: "Synthetic" });
  const [g] = composeEstimate(lib).groups;
  assert.equal(g.total, "121.00");
  assert.equal(g.tax, null);
  assert.equal(verifyComposedGroup(g), true);
});

test("a tampered group fails the independent check", () => {
  const [g] = composeEstimate(full(), "AUD").groups;
  assert.equal(verifyComposedGroup({ ...g, totalMinor: g.totalMinor + 1 }), false);
  assert.equal(verifyComposedGroup({ ...g, convertedMinor: g.convertedMinor - 1 }), false);
  assert.equal(verifyComposedGroup({ ...g, taxMinor: g.taxMinor + 1 }), false);
});

test("with nothing configured the composed totals equal the plain worksheet totals", () => {
  const result = composeEstimate(library([["AUD", 100, "10"]]));
  assert.equal(result.groups[0].total, "1100.00", "1000.00 plus 10 percent GST, as the quote shows today");
  assert.equal(result.groups[0].net, "1000.00");
});

// Codex A review, finding 12 (2026-10-29): one currency and tax group must not split because its sources keep different decimal places.
// A price book may keep amounts to 0 to 4 decimals and a preliminary is kept to two; the group is composed at the finest of them, exactly.
const bookAt = (currency: string, rate: number, amountDecimals: number): PriceImport => ({ ...book(currency, rate), metadata: { ...book(currency, rate).metadata, amountDecimals } });
function libraryAt(specs: [string, number, string, number][]): PriceBookLibrary {
  let lib = emptyPriceBookLibrary("job-precision");
  specs.forEach(([currency, rate, qty, decimals], i) => {
    lib = appendPriceBookRevision(lib, bookAt(currency, rate, decimals), `Precision book ${i}`, null, makeId, "2026-10-22T00:00:00.000Z");
    lib = addPricedLine(lib, lib.books[i].id, 1, 2, qty, makeId, "2026-10-22T00:00:00.000Z");
  });
  return lib;
}
const cent = { label: "Site sign", kind: "fixed" as const, currency: "AUD", taxBasis: "exclusive" as const, taxPercent: 10, amount: "0.01", source: "Synthetic allowance", notInMeasuredRates: true as const };

test("finding 12: an AUD 0.005 line kept to three decimals and an AUD 0.01 preliminary, both tax excluded at 10%, are one group: 0.015, tax 0.002 once, total 0.017", () => {
  const lib = addPreliminary(libraryAt([["AUD", 0.005, "1", 3]]), cent, makeId, "2026-10-22T00:00:00.000Z");
  const result = composeEstimate(lib);
  assert.equal(result.groups.length, 1, `one AUD tax-excluded 10% group, not ${result.groups.map(g => `${g.currency} ${g.decimals} dp ${g.total}`).join(" and ")}`);
  const [g] = result.groups;
  // 0.005 + 0.010 = 0.015; tax 10% = 0.0015, half up at three decimals = 0.002 (two groups taxed apart gave 0.001 + 0.00).
  assert.deepEqual({ decimals: g.decimals, base: g.base, net: g.net, tax: g.tax, total: g.total, preliminaries: g.preliminariesMinor, count: g.count },
    { decimals: 3, base: "0.015", net: "0.015", tax: "0.002", total: "0.017", preliminaries: 10, count: 1 });
  assert.equal(verifyComposedGroup(g), true);
  const { rows, reconciles } = breakdownRows(g);
  assert.equal(reconciles, true, "the printed rows add to the total");
  assert.deepEqual(rows.filter(r => r.kind === "subtotal" || r.kind === "item" || r.kind === "tax").map(r => `${r.label}: ${r.amount}`),
    ["Subtotal AUD: 0.005", "Preliminaries and site allowances: 0.010", "of which: Site sign (fixed): 0.01", "Tax 10% (once, on the final net): +0.002"]);
});

test("finding 12: two measured books in one currency and tax group, kept to two and to three decimals, compose as one group at three decimals", () => {
  // 10 x 1.00 = 10.00 and 3 x 0.333 = 0.999: one net of 10.999, tax 1.0999 -> 1.100, total 12.099.
  const [g, ...rest] = composeEstimate(libraryAt([["AUD", 1, "10", 2], ["AUD", 0.333, "3", 3]])).groups;
  assert.equal(rest.length, 0, "one group");
  assert.deepEqual({ decimals: g.decimals, net: g.net, tax: g.tax, total: g.total }, { decimals: 3, net: "10.999", tax: "1.100", total: "12.099" });
  assert.equal(verifyComposedGroup(g), true);
  assert.equal(breakdownRows(g).reconciles, true);
  // A record whose unconverted component claims a precision other than its source's is refused even when every sum agrees
  // (here the two-decimal line's 10.00 is restated as an escalated 10.000 at three decimals, ten times its real escalated amount).
  const two = g.components.find(c => c.fromDecimals === 2)!;
  const forged = { ...g, escalatedMinor: g.escalatedMinor - two.escalatedMinor + two.convertedMinor, components: g.components.map(c => c === two ? { ...c, escalatedMinor: c.convertedMinor, toDecimals: 3 } : c) };
  assert.equal(verifyComposedGroup(forged), false);
});

test("finding 12: a currency converted to two decimals joins a native group kept to three, exactly; the conversion still rounds at its own reviewed precision", () => {
  let lib = libraryAt([["AUD", 0.005, "1", 3], ["USD", 0.333, "1", 3]]);
  lib = addReviewedConversion(lib, { ...conversion, rate: "1.5" }, makeId, "2026-12-01T00:00:00.000Z");
  const [g, ...rest] = composeEstimate(lib, "AUD").groups;
  assert.equal(rest.length, 0, "one AUD group");
  // USD 0.333 x 1.5 = 0.4995, rounded half up at the reviewed two decimals = AUD 0.50, held as 0.500; plus AUD 0.005 = 0.505; tax 0.0505 -> 0.051; total 0.556.
  const usd = g.components.find(c => c.currency === "USD")!;
  assert.deepEqual({ toDecimals: usd.toDecimals, convertedMinor: usd.convertedMinor }, { toDecimals: 2, convertedMinor: 500 });
  assert.deepEqual({ decimals: g.decimals, net: g.net, tax: g.tax, total: g.total }, { decimals: 3, net: "0.505", tax: "0.051", total: "0.556" });
  assert.equal(verifyComposedGroup(g), true);
  assert.equal(verifyComposedGroup({ ...g, components: g.components.map(c => c === usd ? { ...c, convertedMinor: 499 } : c) }), false, "a converted amount not equal to the reviewed rounding fails");
  assert.equal(verifyComposedGroup({ ...g, components: g.components.map(c => c === usd ? { ...c, toDecimals: 4 } : c) }), false, "a component finer than its group fails");
});
