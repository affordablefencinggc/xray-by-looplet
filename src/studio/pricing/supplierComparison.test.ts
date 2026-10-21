import test from "node:test";
import assert from "node:assert/strict";
import { emptyPriceBookLibrary, parsePriceBookLibrary, persistPriceBooks, readPriceBooks, type PriceBookLibrary } from "./priceBooks.ts";
import { addReviewedConversion } from "./currencyConversion.ts";
import { addComparison, addComparisonQuote, compareSupplierQuotes, removeComparisonQuote, type QuoteInput } from "./supplierComparison.ts";

/** Synthetic E-07 fixture: invented suppliers, rates and ids, no customer data. */
let counter = 1700;
const makeId = () => `00000000-0000-4000-8000-${String(counter++).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;
const NOW = "2026-10-22T00:00:00.000Z";
const quote = (over: Partial<QuoteInput> = {}): QuoteInput => ({ supplier: "Supplier A", currency: "AUD", rate: "18.50", quotedQuantity: "20", quotedUnit: "ea", charges: [{ label: "Freight", amount: "60.00" }],
  taxBasis: "exclusive", taxPercent: 10, exclusions: [], validUntil: "2026-12-31", sourceReference: "Synthetic quote A-1", ...over });
function setup(): { lib: PriceBookLibrary; id: string } {
  const lib = addComparison(emptyPriceBookLibrary("job-e07"), { name: "Posts for the front fence", specification: { description: "Treated pine post 100x100x2400mm", quantity: "20", unit: "ea" } }, makeId, NOW);
  return { lib, id: lib.comparisons![0].id };
}
function withQuotes(quotes: QuoteInput[]) {
  let { lib, id } = setup();
  for (const q of quotes) lib = addComparisonQuote(lib, id, q, makeId);
  return { lib, id };
}

test("landed cost is the quoted lines plus every charge, with tax once, and the specification is shown beside it", () => {
  // A: 20 x 18.50 = 370.00 + freight 60.00 = 430.00 net; GST 43.00; payable 473.00.
  const { lib, id } = withQuotes([quote()]);
  const result = compareSupplierQuotes(lib, id);
  const [a] = result.rows;
  assert.deepEqual({ lines: a.linesMinor, charges: a.chargesMinor, net: a.netMinor, tax: a.taxMinor, payable: a.payableMinor }, { lines: 37000, charges: 6000, net: 43000, tax: 4300, payable: 47300 });
  assert.equal(a.payable, "473.00");
  assert.equal(result.specification.quantity, "20");
});

test("the cheapest quote is not like for like when exclusions differ, and allowances restore the comparison", () => {
  // B: 20 x 16.00 = 320.00, no freight; GST 32.00; payable 352.00 but excludes unloading (40.00) and delivery (85.00).
  // Adjusted B: net 445.00, GST 44.50, payable 489.50. A payable is 473.00, so A is cheaper once exclusions are allowed for.
  const { lib, id } = withQuotes([quote(), quote({ supplier: "Supplier B", rate: "16.00", charges: [], sourceReference: "Synthetic quote B-1",
    exclusions: [{ text: "Unloading", allowance: "40.00" }, { text: "Delivery to site", allowance: "85.00" }] })]);
  const result = compareSupplierQuotes(lib, id);
  const byName = Object.fromEntries(result.rows.map(r => [r.supplier, r]));
  assert.equal(byName["Supplier B"].payable, "352.00");
  assert.equal(byName["Supplier B"].adjustedPayable, "489.50");
  assert.equal(byName["Supplier A"].adjustedPayable, "473.00");
  assert.equal(result.likeForLike, false);
  assert.match(result.warnings.join(" "), /exclusions differ/i);
  assert.equal(result.lowestPayable, "Supplier B");
  assert.equal(result.lowestAdjusted, "Supplier A");
});

test("an exclusion with no allowance stays visible and blocks a like-for-like claim", () => {
  const { lib, id } = withQuotes([quote(), quote({ supplier: "Supplier B", rate: "16.00", charges: [], exclusions: [{ text: "Unloading", allowance: null }] })]);
  const result = compareSupplierQuotes(lib, id);
  assert.equal(result.likeForLike, false);
  const b = result.rows.find(r => r.supplier === "Supplier B")!;
  assert.deepEqual(b.exclusions, [{ text: "Unloading", allowance: null }]);
  assert.equal(b.adjustedPayable, b.payable, "no allowance means no invented amount");
  assert.match(b.notes.join(" "), /no allowance/i);
});

test("identical exclusions in any case or order are like for like", () => {
  const { lib, id } = withQuotes([quote({ exclusions: [{ text: "Unloading", allowance: null }, { text: "Delivery", allowance: null }] }),
    quote({ supplier: "Supplier B", exclusions: [{ text: " delivery ", allowance: null }, { text: "UNLOADING", allowance: null }] })]);
  assert.equal(compareSupplierQuotes(lib, id).likeForLike, true);
});

test("a quote for a different quantity or unit is not comparable and is never scaled", () => {
  const { lib, id } = withQuotes([quote(), quote({ supplier: "Supplier C", quotedQuantity: "18" }), quote({ supplier: "Supplier D", quotedUnit: "m" })]);
  const result = compareSupplierQuotes(lib, id);
  assert.deepEqual(result.rows.map(r => r.supplier), ["Supplier A"]);
  assert.deepEqual(result.notComparable.map(n => n.supplier).sort(), ["Supplier C", "Supplier D"]);
  assert.match(result.notComparable.find(n => n.supplier === "Supplier C")!.reason, /quantity 18 differs from the specification 20/i);
  assert.match(result.notComparable.find(n => n.supplier === "Supplier D")!.reason, /unit m differs from the specification ea/i);
});

test("another currency is compared only through a reviewed conversion, never guessed", () => {
  let { lib, id } = withQuotes([quote(), quote({ supplier: "Supplier E", currency: "USD", rate: "10.00", charges: [], sourceReference: "Synthetic quote E-1" })]);
  const before = compareSupplierQuotes(lib, id, "AUD");
  assert.match(before.notComparable.map(n => n.reason).join(" "), /No reviewed conversion from USD to AUD/);
  lib = addReviewedConversion(lib, { from: "USD", to: "AUD", rate: "1.5", toDecimals: 2, source: "Synthetic treasury sheet", effectiveDate: "2026-10-01", reviewedBy: "QA reviewer" }, makeId, NOW);
  const after = compareSupplierQuotes(lib, id, "AUD");
  const e = after.rows.find(r => r.supplier === "Supplier E")!;
  // 20 x 10.00 = 200.00 USD; GST 20.00; 220.00 USD x 1.5 = 330.00 AUD.
  assert.equal(e.payable, "330.00");
  assert.match(e.notes.join(" "), /converted at 1\.5/);
});

test("tax-included and unspecified quotes are compared on what they say and flagged", () => {
  const { lib, id } = withQuotes([quote({ taxBasis: "inclusive", charges: [], rate: "11.00" }), quote({ supplier: "Supplier F", taxBasis: "unspecified", taxPercent: null, charges: [], rate: "10.00" })]);
  const result = compareSupplierQuotes(lib, id);
  const a = result.rows.find(r => r.supplier === "Supplier A")!, f = result.rows.find(r => r.supplier === "Supplier F")!;
  assert.equal(a.payable, "220.00");
  assert.equal(a.taxMinor, 0);
  assert.match(f.notes.join(" "), /tax basis not stated/i);
  assert.match(result.warnings.join(" "), /tax bases differ/i);
});

test("expired quotes are flagged against the comparison date and never ranked silently", () => {
  const { lib, id } = withQuotes([quote({ validUntil: "2026-10-01" }), quote({ supplier: "Supplier B" })]);
  const result = compareSupplierQuotes(lib, id, null, "2026-10-22");
  assert.match(result.rows.find(r => r.supplier === "Supplier A")!.notes.join(" "), /expired on 2026-10-01/i);
  assert.equal(result.lowestPayable, "Supplier B", "an expired quote cannot be the recommended lowest");
});

test("money inputs are bounded: rates up to six places, charges to the cent, no negatives, no empty names", () => {
  const { lib, id } = setup();
  for (const bad of [quote({ rate: "-1" }), quote({ rate: "1.1234567" }), quote({ charges: [{ label: "Freight", amount: "1.005" }] }), quote({ charges: [{ label: "", amount: "1.00" }] }),
    quote({ supplier: " " }), quote({ taxPercent: 150 }), quote({ exclusions: [{ text: "x", allowance: "-5.00" }] }), quote({ sourceReference: "" })])
    assert.throws(() => addComparisonQuote(lib, id, bad, makeId), Error, JSON.stringify(bad));
  assert.throws(() => addComparisonQuote(lib, "00000000-0000-4000-8000-0000000000ee", quote(), makeId), /no longer exists/i);
});

test("removing a quote and persistence: comparisons survive save and reload", () => {
  let { lib, id } = withQuotes([quote(), quote({ supplier: "Supplier B" })]);
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  const first = readPriceBooks(storage, "job-e07");
  const seeded = persistPriceBooks(storage, first, { ...lib, revision: first.value.revision + 1 });
  const reloaded = parsePriceBookLibrary(store.get("xray:price-books:v1:job-e07")!, "job-e07");
  assert.equal(compareSupplierQuotes(reloaded, id).rows.length, 2);
  const removed = removeComparisonQuote(seeded.value, id, reloaded.comparisons![0].quotes[1].id);
  assert.equal(compareSupplierQuotes(removed, id).rows.length, 1);
  assert.equal(removed.revision, seeded.value.revision + 1);
});
