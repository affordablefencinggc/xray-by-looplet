import test from "node:test";
import assert from "node:assert/strict";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, priceBookLibrarySchema, type PriceImport, type PriceBookLibrary } from "./priceBooks.ts";
import { addReviewedConversion } from "./currencyConversion.ts";
import { addReviewedEscalation } from "./estimateEscalation.ts";
import { setEstimateAdjustments } from "./estimateAdjustments.ts";
import { breakdownRows, composeEstimate, verifyComposedGroup } from "./estimateComposition.ts";
import { addPreliminary, preliminaryMinor, removePreliminary, type PreliminaryInput } from "./preliminaries.ts";

/** Synthetic E-15 fixture: invented rates and ids, the same measured example as E-13 (1574.06). */
let counter = 1500;
const makeId = () => `00000000-0000-4000-8000-${String(counter++).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;
const NOW = "2026-10-22T00:00:00.000Z";
const source = { fileName: "rates.csv", sha256: "f".repeat(64), sizeBytes: 100, delimiter: "," as const, kind: "csv" as const,
  headers: ["code", "description", "unit", "rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } };
const book = (currency: string, rate: number): PriceImport => ({
  metadata: { supplier: "QA synthetic supplier", currency, amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: "2026-10-22", sourceReference: "Synthetic fixture" },
  source, rows: [{ sourceLine: 2, stockCode: "QA-1", description: "Synthetic item", unit: "each", rate }] });
function measured(): PriceBookLibrary {
  let lib = emptyPriceBookLibrary("job-e15");
  [["AUD", 100], ["USD", 20]].forEach(([currency, rate], i) => {
    lib = appendPriceBookRevision(lib, book(currency as string, rate as number), `Book ${i}`, null, makeId, NOW);
    lib = addPricedLine(lib, lib.books[i].id, 1, 2, "10", makeId, NOW);
  });
  lib = addReviewedEscalation(lib, { label: "Supplier increase", percent: "4", bookId: null, ratesDatedOnOrBefore: "2026-12-31", effectiveDate: "2027-01-01", source: "Synthetic notice", reviewedBy: "QA reviewer" }, makeId, NOW);
  lib = addReviewedConversion(lib, { from: "USD", to: "AUD", rate: "1.5", toDecimals: 2, source: "Synthetic treasury sheet", effectiveDate: "2026-12-01", reviewedBy: "QA reviewer" }, makeId, NOW);
  return setEstimateAdjustments(lib, { discountPercent: "10", contingencyPercent: "5", marginPercent: "12", note: "Synthetic" });
}
const fixed: PreliminaryInput = { label: "Site establishment", kind: "fixed", currency: "AUD", taxBasis: "exclusive", taxPercent: 10, amount: "500.00", source: "Synthetic allowance sheet", notInMeasuredRates: true };
const timed: PreliminaryInput = { label: "Site supervision", kind: "time-related", currency: "AUD", taxBasis: "exclusive", taxPercent: 10, weeklyRate: "1200.00", weeks: "2.5", source: "Synthetic programme", notInMeasuredRates: true };

test("without preliminaries the composed estimate is unchanged: 1574.06 and no preliminary fields", () => {
  const [g] = composeEstimate(measured(), "AUD").groups;
  assert.equal(g.total, "1574.06");
  assert.equal("preliminariesMinor" in g, false);
  assert.equal(g.components.some(c => "preliminary" in c), false);
});

test("a time-related item is weekly rate times weeks, rounded up to the cent", () => {
  assert.equal(preliminaryMinor({ kind: "time-related", weeklyRate: "1200.00", weeks: "2.5" }), 300000n);
  assert.equal(preliminaryMinor({ kind: "time-related", weeklyRate: "333.33", weeks: "0.01" }), 334n, "3.3333 rounds up to 3.34");
  assert.equal(preliminaryMinor({ kind: "fixed", amount: "500.00" }), 50000n);
});

test("preliminaries enter after escalation and conversion and before discount, contingency, margin and tax", () => {
  // Measured after escalation and conversion: 1352.00. Fixed 500.00 is not escalated: 1852.00.
  // Discount 10% = 185.20 -> 1666.80. Contingency 5% = 83.34 -> 1750.14. Margin 12% = 210.0168 -> 210.02 -> 1960.16.
  // GST 10% = 196.016 -> 196.02. Total 2156.18.
  const lib = addPreliminary(measured(), fixed, makeId, NOW);
  const [g] = composeEstimate(lib, "AUD").groups;
  assert.deepEqual({ preliminaries: g.preliminariesMinor, converted: g.convertedMinor, escalated: g.escalatedMinor, discount: g.discountMinor, contingency: g.contingencyMinor, margin: g.marginMinor, net: g.netMinor, tax: g.taxMinor, total: g.totalMinor },
    { preliminaries: 50000, converted: 185200, escalated: 174800, discount: 18520, contingency: 8334, margin: 21002, net: 196016, tax: 19602, total: 215618 });
  assert.equal(g.total, "2156.18");
  assert.equal(verifyComposedGroup(g), true);
  assert.match(g.formula, /includes preliminaries 500\.00, not escalated/);
});

test("the percentages apply once to measured plus preliminaries, not separately", () => {
  const base = composeEstimate(measured(), "AUD").groups[0];
  const withPrelim = composeEstimate(addPreliminary(measured(), fixed, makeId, NOW), "AUD").groups[0];
  const alone = composeEstimate(addPreliminary({ ...measured(), worksheet: [] }, fixed, makeId, NOW), "AUD").groups[0];
  assert.equal(withPrelim.taxMinor, 19602, "one tax computation on the combined net");
  assert.ok(Math.abs(withPrelim.totalMinor - (base.totalMinor + alone.totalMinor)) <= 3, "differs from two separate totals by rounding only");
});

test("the breakdown lists preliminaries on their own line and still reconciles to the total", () => {
  const [g] = composeEstimate(addPreliminary(addPreliminary(measured(), fixed, makeId, NOW), timed, makeId, NOW), "AUD").groups;
  const { rows, reconciles, totalMinor } = breakdownRows(g);
  assert.equal(reconciles, true);
  assert.equal(totalMinor, g.totalMinor);
  assert.equal(rows.filter(r => /Preliminaries/.test(r.label)).length, 1, "one merged AUD preliminaries component");
  assert.equal(rows.find(r => /Preliminaries/.test(r.label))?.amount, "3500.00", "500.00 fixed + 3000.00 supervision");
  assert.equal(rows.filter(r => r.kind === "escalation").length, 2, "no escalation row for the preliminaries");
});

test("a preliminary in another currency converts only through a reviewed conversion", () => {
  const usd: PreliminaryInput = { ...fixed, label: "Crane hire", currency: "USD", amount: "100.00" };
  const [g] = composeEstimate(addPreliminary(measured(), usd, makeId, NOW), "AUD").groups;
  assert.equal(g.preliminariesMinor, 15000, "100.00 USD at the reviewed 1.5");
  assert.equal(verifyComposedGroup(g), true);
  const noConversion = composeEstimate(addPreliminary(emptyPriceBookLibrary("job-x"), usd, makeId, NOW), "AUD");
  assert.match(noConversion.unconverted.map(u => u.reason).join(" "), /No reviewed conversion from USD to AUD/);
});

test("nothing is defaulted: unstated tax, a missing amount, a missing source and an unconfirmed declaration are refused", () => {
  const lib = measured();
  assert.throws(() => addPreliminary(lib, { ...fixed, taxPercent: null }, makeId, NOW), /tax percentage/);
  assert.throws(() => addPreliminary(lib, { ...fixed, amount: undefined }, makeId, NOW), /needs an amount/);
  assert.throws(() => addPreliminary(lib, { ...timed, weeks: undefined }, makeId, NOW), /weekly rate and weeks/);
  assert.throws(() => addPreliminary(lib, { ...fixed, source: " " }, makeId, NOW));
  assert.throws(() => addPreliminary(lib, { ...fixed, notInMeasuredRates: false as unknown as true }, makeId, NOW), /not already inside a measured rate/);
  assert.throws(() => addPreliminary(lib, { ...fixed, amount: "0.00" }, makeId, NOW), /more than zero/);
  assert.throws(() => addPreliminary(lib, { ...fixed, amount: "12.345" }, makeId, NOW));
});

test("double counting is refused: the same item twice, or an item named like a measured line", () => {
  const once = addPreliminary(measured(), fixed, makeId, NOW);
  assert.throws(() => addPreliminary(once, { ...fixed, label: "  site   ESTABLISHMENT " }, makeId, NOW), /already entered/);
  assert.throws(() => addPreliminary(measured(), { ...fixed, label: "Synthetic item" }, makeId, NOW), /already in the estimate/);
  const other = addPreliminary(once, { ...fixed, taxBasis: "inclusive", taxPercent: null }, makeId, NOW);
  assert.equal(other.preliminaries?.length, 2, "the same name under a different tax basis is a different group, not a duplicate");
});

test("removing an item restores the measured total exactly, and a tampered preliminaries figure fails the check", () => {
  const once = addPreliminary(measured(), fixed, makeId, NOW);
  const back = removePreliminary(once, once.preliminaries![0].id);
  assert.equal(composeEstimate(back, "AUD").groups[0].total, "1574.06");
  assert.throws(() => removePreliminary(back, makeId()), /no longer exists/);
  const [g] = composeEstimate(once, "AUD").groups;
  assert.equal(verifyComposedGroup({ ...g, preliminariesMinor: 40000 }), false);
  assert.equal(verifyComposedGroup({ ...g, components: g.components.map(c => c.preliminary ? { ...c, escalatedMinor: c.escalatedMinor + 1 } : c) }), false);
});

test("preliminaries survive a round trip through the library schema", () => {
  const once = addPreliminary(measured(), timed, makeId, NOW);
  const parsed = priceBookLibrarySchema.parse(JSON.parse(JSON.stringify(once)));
  assert.deepEqual(parsed.preliminaries, once.preliminaries);
});

// Chrome QA 2026-10-28 (E-15): the blank form started with the tax basis already set to "Tax excluded", although every tax basis must be typed.
test("the blank preliminary form has no tax basis chosen, and the form is not complete until one is", async () => {
  const { EMPTY_PRELIMINARY_FORM, preliminaryFormComplete } = await import("./preliminaries.ts");
  assert.equal(EMPTY_PRELIMINARY_FORM.taxBasis, "", "no tax basis is preselected");
  const filled = { ...EMPTY_PRELIMINARY_FORM, label: "Scaffold", currency: "AUD", source: "Synthetic quote", declared: true, amount: "500" };
  assert.equal(preliminaryFormComplete(filled), false, "every other field typed, tax basis still unchosen: not complete");
  assert.equal(preliminaryFormComplete({ ...filled, taxPercent: "10" }), false, "a percentage without a chosen basis is not a basis");
  assert.equal(preliminaryFormComplete({ ...filled, taxBasis: "inclusive" }), true);
  assert.equal(preliminaryFormComplete({ ...filled, taxBasis: "exclusive" }), false, "tax excluded still needs its percentage");
  assert.equal(preliminaryFormComplete({ ...filled, taxBasis: "exclusive", taxPercent: "10" }), true);
  const { readFileSync } = await import("node:fs");
  const form = readFileSync(new URL("./PreliminariesSection.tsx", import.meta.url), "utf8");
  assert.match(form, /useState<PreliminaryFormState\["taxBasis"\]>\(EMPTY_PRELIMINARY_FORM\.taxBasis\)/, "the tax basis starts unchosen");
  assert.match(form, /const complete = preliminaryFormComplete\(/, "the Add button follows the same completeness rule");
  assert.match(form, /<option value="" disabled>Choose tax basis<\/option>/, "the select shows that a choice is needed");
});

test("an unchosen tax basis is refused by the model too, not only by the form", () => {
  const base = { label: "Scaffold", kind: "fixed" as const, currency: "AUD", taxPercent: null, amount: "500.00", source: "Synthetic quote", notInMeasuredRates: true };
  assert.throws(() => addPreliminary(emptyPriceBookLibrary("job-e15"), { ...base, taxBasis: "" as unknown as "inclusive" }));
});
