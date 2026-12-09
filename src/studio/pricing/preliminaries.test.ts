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

// E-15 (third slice): a preliminary as a percentage of the measured cost, and each preliminary item listed on the sealed quote and its PDF.
const percent = { label: "Scaffolding allowance", kind: "percent-of-measured", currency: "AUD", taxBasis: "exclusive", taxPercent: 10, percent: "3.33",
  source: "Synthetic allowance policy", notInMeasuredRates: true } as unknown as PreliminaryInput;

test("E-15 percent: an item can be a percentage of the measured cost in its own currency and tax group, rounded up to the cent", async () => {
  const { preliminaryAmounts } = await import("./preliminaries.ts");
  const minorOf = preliminaryMinor as unknown as (item: object, base?: { minor: bigint; decimals: number }) => bigint;
  assert.equal(minorOf({ kind: "percent-of-measured", percent: "3.33" }, { minor: 104000n, decimals: 2 }), 3464n, "1040.00 x 3.33% = 34.632, rounded up to 34.64");
  assert.equal(minorOf({ kind: "percent-of-measured", percent: "3.33" }, { minor: 1040000n, decimals: 3 }), 3464n, "the same base kept to three decimals");
  assert.equal(minorOf({ kind: "percent-of-measured", percent: "5" }, { minor: 104000n, decimals: 2 }), 5200n);
  const lib = addPreliminary(measured(), percent, makeId, NOW);
  const amount = preliminaryAmounts(lib).get(lib.preliminaries![0].id)!;
  assert.equal(amount.minor, 3464n);
  assert.equal(amount.basis, "3.33% of measured AUD 1040.00", "the AUD lines after escalation; the USD lines are another group");
});

test("E-15 percent: the item composes exactly as a fixed item of the amount it works out to", () => {
  const [byPercent] = composeEstimate(addPreliminary(measured(), percent, makeId, NOW), "AUD").groups;
  const [byFixed] = composeEstimate(addPreliminary(measured(), { ...fixed, label: "Scaffolding allowance", amount: "34.64" }, makeId, NOW), "AUD").groups;
  for (const key of ["preliminariesMinor", "convertedMinor", "discountMinor", "contingencyMinor", "marginMinor", "netMinor", "taxMinor", "totalMinor"] as const)
    assert.equal(byPercent[key], byFixed[key], key);
  assert.equal(verifyComposedGroup(byPercent), true);
});

test("E-15 percent: the amount follows the measured lines, and an item with no measured lines in its group is refused", async () => {
  const { preliminaryAmounts } = await import("./preliminaries.ts");
  let lib = addPreliminary(measured(), percent, makeId, NOW);
  const id = lib.preliminaries![0].id, audBook = lib.books[0].id;
  lib = addPricedLine(lib, audBook, 1, 2, "5", makeId, NOW);
  assert.equal(preliminaryAmounts(lib).get(id)!.minor, 5195n, "1560.00 x 3.33% = 51.948, rounded up to 51.95");
  const emptied = { ...lib, worksheet: lib.worksheet.filter(line => line.bookId !== audBook) };
  assert.equal(preliminaryAmounts(emptied).get(id)!.minor, 0n, "no measured AUD lines left: nothing to take a percentage of");
  assert.equal(verifyComposedGroup(composeEstimate(emptied, "AUD").groups[0]), true);
  assert.throws(() => addPreliminary(emptyPriceBookLibrary("job-e15"), percent, makeId, NOW), /No measured lines are priced in AUD, tax excluded 10%/);
  assert.throws(() => addPreliminary(measured(), { ...percent, taxBasis: "inclusive", taxPercent: null }, makeId, NOW), /No measured lines are priced in AUD, tax included/);
});

test("E-15 percent: the item needs its percentage and nothing else; zero, more than 100 and three decimals are refused", () => {
  const lib = measured();
  assert.throws(() => addPreliminary(lib, { ...percent, percent: undefined } as unknown as PreliminaryInput, makeId, NOW), /needs its percentage/);
  assert.throws(() => addPreliminary(lib, { ...percent, amount: "5.00" } as unknown as PreliminaryInput, makeId, NOW), /percentage of the measured cost, not a fixed amount/);
  assert.throws(() => addPreliminary(lib, { ...percent, percent: "100.01" } as unknown as PreliminaryInput, makeId, NOW));
  assert.throws(() => addPreliminary(lib, { ...percent, percent: "12.345" } as unknown as PreliminaryInput, makeId, NOW));
  assert.throws(() => addPreliminary(lib, { ...percent, percent: "0" } as unknown as PreliminaryInput, makeId, NOW), /more than zero/);
  assert.equal(addPreliminary(lib, { ...percent, percent: "100" } as unknown as PreliminaryInput, makeId, NOW).preliminaries!.length, 1);
});

function itemized() {
  let lib = addPreliminary(measured(), fixed, makeId, NOW);
  lib = addPreliminary(lib, timed, makeId, NOW);
  lib = addPreliminary(lib, percent, makeId, NOW);
  return addPreliminary(lib, { ...fixed, label: "Crane hire", currency: "USD", amount: "100.00" }, makeId, NOW);
}

test("E-15 items: the breakdown lists each preliminary under its subtotal as detail, and the rows still reconcile", () => {
  const [g] = composeEstimate(itemized(), "AUD").groups;
  const { rows, reconciles } = breakdownRows(g);
  assert.equal(reconciles, true);
  const items = rows.filter(r => r.kind === "item");
  assert.deepEqual(items.map(r => [r.label, r.amount, r.currency ?? null]), [
    ["of which: Site establishment (fixed)", "500.00", null],
    ["of which: Site supervision (1200.00 per week x 2.5 weeks)", "3000.00", null],
    ["of which: Scaffolding allowance (3.33% of measured AUD 1040.00)", "34.64", null],
    ["of which: Crane hire (fixed; USD, before conversion)", "100.00", "USD"]]);
  const audSubtotal = rows.findIndex(r => r.label === "Preliminaries and site allowances");
  assert.equal(rows[audSubtotal].amount, "3534.64", "the three AUD items add to their subtotal");
  assert.deepEqual(rows.slice(audSubtotal + 1, audSubtotal + 4).map(r => r.kind), ["item", "item", "item"], "each item sits under its subtotal");
  assert.equal(rows.filter(r => r.kind !== "item").reduce((s, r) => s + r.minor, 0), g.totalMinor, "detail rows are not added again");
  assert.equal(verifyComposedGroup(g), true);
});

test("E-15 items: a changed item amount fails the check; a group sealed before items were listed still verifies and prints its old rows", () => {
  const [g] = composeEstimate(itemized(), "AUD").groups;
  const tampered = { ...g, components: g.components.map(c => c.preliminary && c.items ? { ...c, items: c.items.map((item, i) => i === 0 ? { ...item, minor: item.minor + 1 } : item) } : c) };
  assert.equal(verifyComposedGroup(tampered), false);
  const before = { ...g, components: g.components.map(({ items: _items, ...c }) => c) };
  assert.equal(verifyComposedGroup(before), true);
  assert.deepEqual(breakdownRows(before).rows, breakdownRows(g).rows.filter(r => r.kind !== "item"));
});

test("E-15 items: the sealed quote PDF prints each preliminary item, indented under its subtotal", async () => {
  const { issueQuote, quoteDraftPdf } = await import("./quotePdf.ts");
  const { pdfTexts } = await import("../architect/pdfTestReader.ts");
  const details = { from: "QA Fencing Co", customer: "QA customer", siteAddress: "Synthetic site", reference: "Q-E15-ITEMS", validDays: 30, notes: "Synthetic." };
  const quote = issueQuote(itemized(), details, null, new Date("2027-01-05T10:00:00.000Z"), makeId,
    { approvedBy: "QA approver", basis: "Synthetic", exclusions: ["None"], revisionLabel: "Rev A", targetCurrency: "AUD" }).issuedQuotes![0];
  const text = (await pdfTexts(await quoteDraftPdf(quote))).join(" ").replace(/\s+/g, " ");
  for (const wanted of ["of which: Site establishment (fixed) AUD 500.00", "of which: Site supervision (1200.00 per week x 2.5 weeks) AUD 3,000.00",
    "of which: Scaffolding allowance (3.33% of measured AUD 1040.00) AUD 34.64", "of which: Crane hire (fixed; USD, before conversion) USD 100.00"])
    assert.ok(text.includes(wanted), `missing "${wanted}"`);
});

test("E-15 percent: the form offers the percentage kind and is complete only with a percentage", async () => {
  const { EMPTY_PRELIMINARY_FORM, preliminaryFormComplete } = await import("./preliminaries.ts");
  const filled = { ...EMPTY_PRELIMINARY_FORM, label: "Scaffold", kind: "percent-of-measured", currency: "AUD", taxBasis: "inclusive", source: "Synthetic", declared: true } as unknown as typeof EMPTY_PRELIMINARY_FORM;
  assert.equal(preliminaryFormComplete(filled), false, "no percentage typed");
  assert.equal(preliminaryFormComplete({ ...filled, percent: "5" } as typeof EMPTY_PRELIMINARY_FORM), true);
  const { readFileSync } = await import("node:fs");
  const form = readFileSync(new URL("./PreliminariesSection.tsx", import.meta.url), "utf8");
  assert.match(form, /<option value="percent-of-measured">Percentage of measured cost<\/option>/);
  assert.match(form, /aria-label="Preliminary percent of measured cost"/);
  assert.match(form, /preliminaryAmounts\(library\)/, "each item shows the amount it works out to");
  // The declaration checkbox drew as a 44 px box; it now takes the keep-checkbox size. Item rows are indented detail in the breakdown table.
  assert.match(form, /<label className="price-help price-keep"><input type="checkbox" aria-label="Not already in measured rates"/);
  const css = readFileSync(new URL("./priceBooks.css", import.meta.url), "utf8");
  assert.match(css, /\.price-review label\.price-keep input\[type="checkbox"\] \{ width: 22px; height: 22px;/);
  assert.match(css, /\.price-table-wrap tr\[data-row-kind="item"\] td:first-child \{ padding-left: 28px; \}/);
});

// Chief, 2026-10-29: the quote review showed "AUD 1143.99 including AUD 104.00 tax", the measured lines only, above a breakdown totalling 1732.09.
test("quote review: the line totals are shown only when they are the estimate total; otherwise they are called measured lines only", async () => {
  const { buildQuoteDraft } = await import("./quotePdf.ts");
  const { lineTotalsAreTheEstimate } = await import("./estimateComposition.ts");
  const details = { from: "QA Fencing Co", customer: "QA customer", siteAddress: "Synthetic site", reference: "Q-REVIEW", validDays: 30, notes: "" };
  const when = new Date("2027-01-05T10:00:00.000Z");
  let plain = appendPriceBookRevision(emptyPriceBookLibrary("job-review"), book("AUD", 148.57), "Book", null, makeId, NOW);
  plain = addPricedLine(plain, plain.books[0].id, 1, 2, "7", makeId, NOW);
  const draft = (lib: PriceBookLibrary) => buildQuoteDraft(lib, details, null, when);
  assert.deepEqual(draft(plain).totals.map(t => t.totalWithTax), ["1143.99"]);
  assert.equal(lineTotalsAreTheEstimate(draft(plain).totals, composeEstimate(plain, null)), true, "measured lines only: the line total is the estimate");
  const withPrelims = addPreliminary(plain, fixed, makeId, NOW);
  assert.equal(composeEstimate(withPrelims, null).groups[0].total, "1693.99");
  assert.equal(lineTotalsAreTheEstimate(draft(withPrelims).totals, composeEstimate(withPrelims, null)), false, "preliminaries make the estimate more than the lines");
  const escalated = measured();
  assert.equal(lineTotalsAreTheEstimate(draft(escalated).totals, composeEstimate(escalated, "AUD")), false, "escalation, conversion and adjustments too");
  const twoCurrencies = (() => { let lib = appendPriceBookRevision(plain, book("USD", 20), "USD book", null, makeId, NOW); return addPricedLine(lib, lib.books[1].id, 1, 2, "10", makeId, NOW); })();
  assert.equal(lineTotalsAreTheEstimate(draft(twoCurrencies).totals, composeEstimate(twoCurrencies, null)), true, "two currencies kept separate are each their own total");
  assert.equal(lineTotalsAreTheEstimate(draft(twoCurrencies).totals, composeEstimate(twoCurrencies, "AUD")), true, "USD with no reviewed conversion stays its own group, so each line total is still that group's estimate");
  const ownGroup = addPreliminary(plain, { ...fixed, taxBasis: "inclusive", taxPercent: null }, makeId, NOW);
  assert.equal(composeEstimate(ownGroup, null).groups.length, 2, "a tax-included preliminary is a group of its own beside the measured lines");
  assert.equal(lineTotalsAreTheEstimate(draft(ownGroup).totals, composeEstimate(ownGroup, null)), false, "the measured line total still matches its group, but the estimate has another");
  const converting = addPreliminary(twoCurrencies, fixed, makeId, NOW);
  assert.equal(lineTotalsAreTheEstimate(draft(converting).totals, composeEstimate(converting, null)), false, "a preliminary in one of two currencies");
  const { readFileSync } = await import("node:fs");
  const panel = readFileSync(new URL("./PriceBookPanel.tsx", import.meta.url), "utf8");
  assert.match(panel, /hideTotals=\{!linesAreTheTotal\}/, "the review hides the line totals unless they are the estimate total");
  assert.match(panel, /const linesAreTheTotal = !!currentReview && !!composedPreview && lineTotalsAreTheEstimate\(currentReview\.totals, composedPreview\)/);
  assert.match(panel, /These are the measured lines only\. The total to approve is the estimate breakdown below\./);
});

test("an unchosen tax basis is refused by the model too, not only by the form", () => {
  const base = { label: "Scaffold", kind: "fixed" as const, currency: "AUD", taxPercent: null, amount: "500.00", source: "Synthetic quote", notInMeasuredRates: true };
  assert.throws(() => addPreliminary(emptyPriceBookLibrary("job-e15"), { ...base, taxBasis: "" as unknown as "inclusive" }));
});

test("finding 12: a percentage of measured lines kept to two and to three decimals is taken of their exact sum, and stays right when a finer line joins later", async () => {
  const { preliminaryAmounts } = await import("./preliminaries.ts");
  const at = (rate: number, amountDecimals: number): PriceImport => ({ ...book("AUD", rate), metadata: { ...book("AUD", rate).metadata, amountDecimals } });
  const percent: PreliminaryInput = { label: "Scaffold allowance", kind: "percent-of-measured", currency: "AUD", taxBasis: "exclusive", taxPercent: 10, percent: "10", source: "Synthetic allowance sheet", notInMeasuredRates: true };
  // 10 x 1.00 (two decimals) + 3 x 0.333 (three decimals) = 10.999; 10% = 1.0999, rounded up to the cent = 1.10.
  let lib = emptyPriceBookLibrary("job-e15-precision");
  lib = appendPriceBookRevision(lib, at(1, 2), "Two-decimal book", null, makeId, NOW);
  lib = addPricedLine(lib, lib.books[0].id, 1, 2, "10", makeId, NOW);
  // The item is added while only the two-decimal line is priced (10% of 10.00 = 1.00), then the three-decimal line joins the group.
  lib = addPreliminary(lib, percent, makeId, NOW);
  assert.equal(preliminaryAmounts(lib).get(lib.preliminaries![0].id)!.minor, 100n);
  lib = appendPriceBookRevision(lib, at(0.333, 3), "Three-decimal book", null, makeId, NOW);
  lib = addPricedLine(lib, lib.books[1].id, 1, 2, "3", makeId, NOW);
  const amount = preliminaryAmounts(lib).get(lib.preliminaries![0].id)!;
  assert.deepEqual({ minor: amount.minor, basis: amount.basis }, { minor: 110n, basis: "10% of measured AUD 10.999" }, "not 0.00 because the lines keep different decimals");
  const [g, ...rest] = composeEstimate(lib).groups;
  assert.equal(rest.length, 0);
  // 10.999 + 1.100 = 12.099; tax 1.2099 -> 1.210; total 13.309.
  assert.deepEqual({ decimals: g.decimals, net: g.net, tax: g.tax, total: g.total }, { decimals: 3, net: "12.099", tax: "1.210", total: "13.309" });
  assert.equal(verifyComposedGroup(g), true);
  // A second percentage item is now accepted over the mixed lines instead of refused.
  const more = addPreliminary(lib, { ...percent, label: "Waste allowance", percent: "5" }, makeId, NOW);
  assert.equal(preliminaryAmounts(more).get(more.preliminaries![1].id)!.minor, 55n, "5% of 10.999 = 0.54995, rounded up to 0.55");
});
