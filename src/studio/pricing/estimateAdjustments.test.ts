import test from "node:test";
import assert from "node:assert/strict";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, parsePriceBookLibrary, persistPriceBooks, readPriceBooks, type PriceImport, type PriceBookLibrary } from "./priceBooks.ts";
import { ADJUSTMENT_ORDER, adjustWorksheetTotals, setEstimateAdjustments, verifyAdjustedTotal } from "./estimateAdjustments.ts";

/** Synthetic E-10 fixture: invented rates and ids, no customer data. */
let counter = 700;
const makeId = () => `00000000-0000-4000-8000-${String(counter++).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;
const source = { fileName: "rates.csv", sha256: "d".repeat(64), sizeBytes: 100, delimiter: "," as const, kind: "csv" as const,
  headers: ["code", "description", "unit", "rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } };
const book = (currency: string, rate: number): PriceImport => ({ metadata: { supplier: "QA synthetic supplier", currency, amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: "2026-10-22", sourceReference: "Synthetic E-10 fixture" },
  source, rows: [{ sourceLine: 2, stockCode: "QA-1", description: "Synthetic item", unit: "each", rate }] });
function library(entries: [string, number, string][]): PriceBookLibrary {
  let lib = emptyPriceBookLibrary("job-e10");
  entries.forEach(([currency, rate, qty], i) => {
    lib = appendPriceBookRevision(lib, book(currency, rate), `Book ${i}`, null, makeId, "2026-10-22T00:00:00.000Z");
    lib = addPricedLine(lib, lib.books[i].id, 1, 2, qty, makeId, "2026-10-22T00:00:00.000Z");
  });
  return lib;
}
const adj = (discountPercent: string, contingencyPercent: string, marginPercent: string) => ({ discountPercent, contingencyPercent, marginPercent, note: "Synthetic review" });

test("the order is explicit and the worked example reconciles in cents", () => {
  assert.deepEqual([...ADJUSTMENT_ORDER], ["discount", "contingency", "margin"]);
  // 1000.00 base. Discount 7.5% = 75.00 -> 925.00. Contingency 5% of 925.00 = 46.25 -> 971.25. Margin 12% of 971.25 = 116.55 -> 1087.80.
  const lib = setEstimateAdjustments(library([["AUD", 100, "10"]]), adj("7.5", "5", "12"));
  const [group] = adjustWorksheetTotals(lib);
  assert.deepEqual({ base: group.baseMinor, discount: group.discountMinor, afterDiscount: group.afterDiscountMinor, contingency: group.contingencyMinor, afterContingency: group.afterContingencyMinor, margin: group.marginMinor, total: group.totalMinor },
    { base: 100000, discount: 7500, afterDiscount: 92500, contingency: 4625, afterContingency: 97125, margin: 11655, total: 108780 });
  assert.equal(group.total, "1087.80");
  assert.deepEqual(group.order, ["discount", "contingency", "margin"]);
  assert.equal(verifyAdjustedTotal(group), true);
});

test("money errs upward: add-ons round up to the next cent and the discount rounds down", () => {
  // 100.01 base. Discount 10% = 10.001 -> 10.00 (down). Contingency 3% of 90.01 = 2.7003 -> 2.71 (up). Margin 7% of 92.72 = 6.4904 -> 6.50 (up).
  const lib = setEstimateAdjustments(library([["AUD", 100.01, "1"]]), adj("10", "3", "7"));
  const [group] = adjustWorksheetTotals(lib);
  assert.deepEqual({ discount: group.discountMinor, contingency: group.contingencyMinor, margin: group.marginMinor, total: group.totalMinor }, { discount: 1000, contingency: 271, margin: 650, total: 9922 });
  assert.equal(verifyAdjustedTotal(group), true, "fractional-cent ceiling add-ons reconcile independently");
  const exactTenThousandths = 10001 * 90 * 103 * 107; // 100.01 x 0.9 x 1.03 x 1.07 in cents x 10^6
  assert.ok(group.totalMinor * 1_000_000 >= exactTenThousandths, "the adjusted total is never below the exact value");
});

test("each step uses the running amount as its base, not the original subtotal", () => {
  const [d] = adjustWorksheetTotals(setEstimateAdjustments(library([["AUD", 100, "10"]]), adj("10", "10", "0")));
  assert.equal(d.contingencyMinor, 9000, "contingency is 10% of the discounted 900.00, not of 1000.00");
  assert.equal(d.total, "990.00");
  const [m] = adjustWorksheetTotals(setEstimateAdjustments(library([["AUD", 100, "10"]]), adj("0", "10", "10")));
  assert.equal(m.marginMinor, 11000, "margin is 10% of 1100.00 after contingency, not of 1000.00");
  assert.equal(m.total, "1210.00");
});

test("with no adjustments every total is unchanged and currencies and tax groups stay separate", () => {
  const lib = library([["AUD", 10, "2"], ["USD", 7, "3"]]);
  const none = adjustWorksheetTotals(lib);
  assert.deepEqual(none.map(g => `${g.currency} ${g.total}`).sort(), ["AUD 20.00", "USD 21.00"]);
  assert.ok(none.every(g => g.discountMinor === 0 && g.contingencyMinor === 0 && g.marginMinor === 0));
  const withAdj = adjustWorksheetTotals(setEstimateAdjustments(lib, adj("0", "10", "0")));
  assert.deepEqual(withAdj.map(g => `${g.currency} ${g.total}`).sort(), ["AUD 22.00", "USD 23.10"]);
});

test("the independent reconciliation catches a tampered group", () => {
  const [group] = adjustWorksheetTotals(setEstimateAdjustments(library([["AUD", 100, "10"]]), adj("7.5", "5", "12")));
  assert.equal(verifyAdjustedTotal({ ...group, totalMinor: group.totalMinor + 1 }), false);
  assert.equal(verifyAdjustedTotal({ ...group, marginMinor: group.marginMinor - 1 }), false);
});

test("percentages are user-supplied decimals within bounds; nothing is defaulted", () => {
  const lib = library([["AUD", 100, "10"]]);
  for (const bad of [adj("-1", "0", "0"), adj("100.1", "0", "0"), adj("0", "1000.1", "0"), adj("0", "0", "abc"), adj("0.1234567", "0", "0"), adj("", "0", "0")])
    assert.throws(() => setEstimateAdjustments(lib, bad), Error, JSON.stringify(bad));
  assert.equal(lib.adjustments, undefined);
});

test("adjustments persist through save and reload and bump the library revision", () => {
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  const first = readPriceBooks(storage, "job-e10");
  const seeded = persistPriceBooks(storage, first, { ...library([["AUD", 100, "10"]]), revision: first.value.revision + 1 });
  const next = setEstimateAdjustments(seeded.value, adj("7.5", "5", "12"));
  assert.equal(next.revision, seeded.value.revision + 1);
  persistPriceBooks(storage, seeded, next);
  const reloaded = parsePriceBookLibrary(store.get(`xray:price-books:v1:job-e10`)!, "job-e10");
  assert.deepEqual(reloaded.adjustments, next.adjustments);
  assert.equal(adjustWorksheetTotals(reloaded)[0].total, "1087.80");
});
