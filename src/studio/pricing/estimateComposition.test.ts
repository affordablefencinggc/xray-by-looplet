import test from "node:test";
import assert from "node:assert/strict";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, type PriceImport, type PriceBookLibrary } from "./priceBooks.ts";
import { addReviewedConversion } from "./currencyConversion.ts";
import { addReviewedEscalation } from "./estimateEscalation.ts";
import { setEstimateAdjustments } from "./estimateAdjustments.ts";
import { COMPOSITION_ORDER, composeEstimate, verifyComposedGroup } from "./estimateComposition.ts";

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
