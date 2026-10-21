import test from "node:test";
import assert from "node:assert/strict";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, parsePriceBookLibrary, persistPriceBooks, readPriceBooks, type PriceImport, type PriceBookLibrary } from "./priceBooks.ts";
import { addReviewedEscalation, escalatedWorksheet, removeReviewedEscalation, verifyEscalatedLine } from "./estimateEscalation.ts";

/** Synthetic E-12 fixture: invented rates and ids, no customer data. */
let counter = 900;
const makeId = () => `00000000-0000-4000-8000-${String(counter++).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;
const source = { fileName: "rates.csv", sha256: "e".repeat(64), sizeBytes: 100, delimiter: "," as const, kind: "csv" as const,
  headers: ["code", "description", "unit", "rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } };
const book = (rate: number, effectiveDate: string, currency = "AUD"): PriceImport => ({ metadata: { supplier: "QA synthetic supplier", currency, amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate, sourceReference: "Synthetic E-12 fixture" },
  source, rows: [{ sourceLine: 2, stockCode: "QA-1", description: "Synthetic item", unit: "each", rate }] });
/** specs: [rate, effectiveDate, quantity, currency] one book per spec. */
function library(specs: [number, string, string, string?][]): PriceBookLibrary {
  let lib = emptyPriceBookLibrary("job-e12");
  specs.forEach(([rate, date, qty, currency], i) => {
    lib = appendPriceBookRevision(lib, book(rate, date, currency), `Book ${i}`, null, makeId, "2026-10-22T00:00:00.000Z");
    lib = addPricedLine(lib, lib.books[i].id, 1, 2, qty, makeId, "2026-10-22T00:00:00.000Z");
  });
  return lib;
}
const esc = (percent: string, over: Partial<Parameters<typeof addReviewedEscalation>[1]> = {}) => ({ label: "Annual supplier increase", percent, bookId: null, ratesDatedOnOrBefore: "2026-12-31",
  effectiveDate: "2027-01-01", source: "Synthetic supplier price notice 2026-12", reviewedBy: "QA reviewer", ...over });

test("a reviewed escalation raises each applicable line and keeps its source and effective date", () => {
  const lib = addReviewedEscalation(library([[100, "2026-10-22", "10"]]), esc("4"), makeId, "2026-12-01T00:00:00.000Z");
  const result = escalatedWorksheet(lib);
  assert.equal(result.lines[0].baseMinor, 100000);
  assert.equal(result.lines[0].escalatedMinor, 104000);
  assert.deepEqual(result.lines[0].applied.map(a => [a.percent, a.source, a.effectiveDate]), [["4", "Synthetic supplier price notice 2026-12", "2027-01-01"]]);
  assert.equal(result.groups[0].escalated, "1040.00");
  assert.equal(result.groups[0].base, "1000.00");
  assert.equal(verifyEscalatedLine(result.lines[0]), true);
});

test("several escalations compound in effective-date order and each step rounds up to the cent", () => {
  // 100.01 x 1.035 = 103.51035 -> 103.52 (up); then x 1.02 = 105.5904 -> 105.60 (up).
  let lib = library([[100.01, "2026-10-22", "1"]]);
  lib = addReviewedEscalation(lib, esc("2", { effectiveDate: "2027-07-01" }), makeId, "2026-12-01T00:00:00.000Z");
  lib = addReviewedEscalation(lib, esc("3.5", { effectiveDate: "2027-01-01" }), makeId, "2026-12-01T00:00:00.000Z");
  const line = escalatedWorksheet(lib).lines[0];
  assert.deepEqual(line.steps.map(s => [s.percent, s.afterMinor]), [["3.5", 10352], ["2", 10560]]);
  assert.equal(line.escalatedMinor, 10560);
  assert.ok(line.escalatedMinor * 1_000_000 >= 10001 * 1035 * 1020, "never below the exact compounded amount");
});

test("a book-specific escalation only touches that book; rates dated after the cut-off are skipped with a reason", () => {
  let lib = library([[100, "2026-10-22", "1"], [50, "2026-10-22", "2"], [10, "2027-03-01", "1"]]);
  lib = addReviewedEscalation(lib, esc("10", { bookId: lib.books[0].id }), makeId, "2026-12-01T00:00:00.000Z");
  assert.deepEqual(escalatedWorksheet(lib).lines.map(l => l.escalatedMinor), [11000, 10000, 1000], "only the first book moves");
  lib = addReviewedEscalation(lib, esc("5"), makeId, "2026-12-02T00:00:00.000Z");
  const out = escalatedWorksheet(lib);
  // line 1: 100.00 -> 110.00 -> 115.50; line 2: 100.00 -> 105.00; line 3 is dated 2027-03-01, after the 2026-12-31 cut-off, so it stays 10.00.
  assert.deepEqual(out.lines.map(l => l.escalatedMinor), [11550, 10500, 1000]);
  assert.match(out.lines[2].skipped.join(" "), /dated after/i);
  assert.equal(out.lines[2].steps.length, 0);
});

test("removing an escalation returns every line to its base amount", () => {
  let lib = addReviewedEscalation(library([[100, "2026-10-22", "10"]]), esc("4"), makeId, "2026-12-01T00:00:00.000Z");
  lib = removeReviewedEscalation(lib, lib.escalations![0].id);
  assert.equal(escalatedWorksheet(lib).groups[0].escalated, "1000.00");
  assert.equal(lib.escalations!.length, 0);
});

test("an escalation needs a bounded non-negative percentage, a source, a reviewer and valid dates", () => {
  const lib = library([[100, "2026-10-22", "1"]]);
  for (const bad of [esc("-1"), esc("1001"), esc("abc"), esc("1.1234567"), esc("4", { source: "" }), esc("4", { reviewedBy: "" }), esc("4", { effectiveDate: "1/1/2027" }), esc("4", { ratesDatedOnOrBefore: "2027-02-30" }), esc("4", { label: "" })])
    assert.throws(() => addReviewedEscalation(lib, bad, makeId), Error, JSON.stringify(bad));
  assert.throws(() => addReviewedEscalation(lib, esc("4", { bookId: "00000000-0000-4000-8000-0000000000aa" }), makeId), /no longer exists/i);
});

test("currencies and tax groups stay separate and adding an escalation never rewrites priced lines or books", () => {
  const lib = library([[100, "2026-10-22", "1"], [10, "2026-10-22", "1", "USD"]]);
  const after = addReviewedEscalation(lib, esc("10"), makeId, "2026-12-01T00:00:00.000Z");
  assert.deepEqual(escalatedWorksheet(after).groups.map(g => `${g.currency} ${g.escalated}`).sort(), ["AUD 110.00", "USD 11.00"]);
  assert.deepEqual(after.worksheet, lib.worksheet);
  assert.deepEqual(after.books, lib.books);
});

test("escalations persist through save and reload and a tampered line fails the independent check", () => {
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  const first = readPriceBooks(storage, "job-e12");
  const seeded = persistPriceBooks(storage, first, { ...library([[100, "2026-10-22", "10"]]), revision: first.value.revision + 1 });
  const next = addReviewedEscalation(seeded.value, esc("4"), makeId, "2026-12-01T00:00:00.000Z");
  persistPriceBooks(storage, seeded, next);
  const reloaded = parsePriceBookLibrary(store.get("xray:price-books:v1:job-e12")!, "job-e12");
  const line = escalatedWorksheet(reloaded).lines[0];
  assert.equal(line.escalatedMinor, 104000);
  assert.equal(verifyEscalatedLine({ ...line, escalatedMinor: line.escalatedMinor + 1 }), false);
});
