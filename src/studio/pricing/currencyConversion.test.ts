import test from "node:test";
import assert from "node:assert/strict";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, parsePriceBookLibrary, type PriceImport, type PriceBookLibrary } from "./priceBooks.ts";
import { addReviewedConversion, convertedWorksheetTotals, removeReviewedConversion } from "./currencyConversion.ts";

/** Synthetic E-04 fixture: invented AUD and USD supplier rates, no customer data. */
let counter = 300;
const makeId = () => `00000000-0000-4000-8000-${String(counter++).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;
const source = { fileName: "rates.csv", sha256: "b".repeat(64), sizeBytes: 100, delimiter: "," as const, kind: "csv" as const,
  headers: ["code", "description", "unit", "rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } };
const book = (currency: string, taxBasis: "exclusive" | "inclusive", rate: number, decimals = 2): PriceImport => ({
  metadata: { supplier: "QA synthetic supplier", currency, amountDecimals: decimals, taxBasis, taxPercent: taxBasis === "exclusive" ? 10 : 10, effectiveDate: "2026-10-22", sourceReference: "Synthetic E-04 fixture" },
  source, rows: [{ sourceLine: 2, stockCode: "QA-1", description: "Synthetic item", unit: "each", rate }] });

function fixture() {
  let lib: PriceBookLibrary = emptyPriceBookLibrary("job-e04");
  const specs: [string, "exclusive" | "inclusive", number, string][] = [["AUD", "exclusive", 10, "2"], ["USD", "exclusive", 7, "3"], ["USD", "inclusive", 5, "1"]];
  for (const [i, [currency, basis, rate, qty]] of specs.entries()) {
    lib = appendPriceBookRevision(lib, book(currency, basis, rate), `Book ${i}`, null, makeId, "2026-10-22T00:00:00.000Z");
    lib = addPricedLine(lib, lib.books[i].id, 1, 2, qty, makeId, "2026-10-22T00:00:00.000Z");
  }
  return lib;
}
const review = { from: "USD", to: "AUD", rate: "1.5", toDecimals: 2, source: "Synthetic treasury sheet 2026-10-22", effectiveDate: "2026-10-22", reviewedBy: "QA reviewer" };

test("without a reviewed conversion every currency stays separate and is flagged", () => {
  const out = convertedWorksheetTotals(fixture(), "AUD");
  assert.equal(out.converted.length, 1);
  assert.equal(out.converted[0].amount, "20.00");
  assert.deepEqual(out.unconverted.map(t => `${t.currency} ${t.amount}`).sort(), ["USD 21.00", "USD 5.00"]);
  assert.ok(out.unconverted.every(t => /no reviewed conversion/i.test(t.reason)));
});

test("a reviewed USD to AUD conversion converts per tax group and never merges tax bases", () => {
  const lib = addReviewedConversion(fixture(), review, makeId, "2026-10-22T01:00:00.000Z");
  const out = convertedWorksheetTotals(lib, "AUD");
  assert.equal(out.unconverted.length, 0);
  const byBasis = Object.fromEntries(out.converted.map(t => [t.taxBasis, t]));
  assert.equal(byBasis.exclusive.amount, "51.50");
  assert.equal(byBasis.exclusive.count, 2);
  assert.equal(byBasis.inclusive.amount, "7.50");
  assert.match(byBasis.exclusive.basis, /USD 21\.00 x 1\.5 = AUD 31\.50/);
  assert.match(byBasis.exclusive.basis, /Synthetic treasury sheet/);
});

test("conversion rounds half up to the target decimals using exact arithmetic", () => {
  const lib = addReviewedConversion(fixture(), { ...review, rate: "1.234567" }, makeId, "2026-10-22T01:00:00.000Z");
  const usd = convertedWorksheetTotals(lib, "AUD").converted.find(t => t.taxBasis === "inclusive")!;
  assert.equal(usd.amount, "6.17"); // 5.00 x 1.234567 = 6.172835
});

test("a conversion needs a positive decimal rate, ISO codes, a source and a reviewer", () => {
  const lib = fixture();
  for (const bad of [{ rate: "0" }, { rate: "-1" }, { rate: "1.2345678" }, { rate: "abc" }, { from: "usd" }, { to: "USD" }, { source: "" }, { reviewedBy: "" }, { effectiveDate: "22/10/2026" }])
    assert.throws(() => addReviewedConversion(lib, { ...review, ...bad }, makeId), Error, JSON.stringify(bad));
});

test("a second conversion for the same pair supersedes none: both stay and the latest effective date is used", () => {
  let lib = addReviewedConversion(fixture(), review, makeId, "2026-10-22T01:00:00.000Z");
  lib = addReviewedConversion(lib, { ...review, rate: "2", effectiveDate: "2026-10-23" }, makeId, "2026-10-23T01:00:00.000Z");
  assert.equal(lib.conversions!.length, 2);
  assert.equal(convertedWorksheetTotals(lib, "AUD").converted.find(t => t.taxBasis === "inclusive")!.amount, "10.00");
});

test("removing a conversion returns the totals to separated groups and the library survives JSON reload", () => {
  const lib = addReviewedConversion(fixture(), review, makeId, "2026-10-22T01:00:00.000Z");
  const reloaded = parsePriceBookLibrary(JSON.stringify(lib), "job-e04");
  assert.equal(reloaded.conversions!.length, 1);
  const removed = removeReviewedConversion(reloaded, reloaded.conversions![0].id);
  assert.equal(removed.conversions!.length, 0);
  assert.equal(convertedWorksheetTotals(removed, "AUD").unconverted.length, 2);
  assert.equal(removed.revision, reloaded.revision + 1);
});

test("an issued quote and priced lines are not rewritten by adding a conversion", () => {
  const before = fixture(), after = addReviewedConversion(before, review, makeId);
  assert.deepEqual(after.worksheet, before.worksheet);
  assert.deepEqual(after.books, before.books);
});
