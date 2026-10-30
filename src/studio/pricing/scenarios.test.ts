import test from "node:test";
import assert from "node:assert/strict";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, parsePriceBookLibrary, persistPriceBooks, readPriceBooks, removePricedLine, type PriceImport, type PriceBookLibrary } from "./priceBooks.ts";
import { addReviewedConversion } from "./currencyConversion.ts";
import { addReviewedEscalation } from "./estimateEscalation.ts";
import { setEstimateAdjustments } from "./estimateAdjustments.ts";
import { composeEstimate } from "./estimateComposition.ts";
import { addScenario, compareScenarios, decideScenario, removeScenario } from "./scenarios.ts";

/** Synthetic E-11 fixture: the E-13 measured example (1574.06 AUD) with invented ids, plus alternates and options. */
let counter = 5000;
const makeId = () => `00000000-0000-4000-8000-${String(counter++).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;
const NOW = "2026-10-22T00:00:00.000Z";
const source = { fileName: "rates.csv", sha256: "f".repeat(64), sizeBytes: 100, delimiter: "," as const, kind: "csv" as const,
  headers: ["code", "description", "unit", "rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } };
const book = (currency: string, rate: number): PriceImport => ({
  metadata: { supplier: "QA synthetic supplier", currency, amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: "2026-10-22", sourceReference: "Synthetic fixture" },
  source, rows: [{ sourceLine: 2, stockCode: "QA-1", description: "Synthetic item", unit: "each", rate }] });
/** Deterministic ids so every call builds the identical base library. */
function base(): PriceBookLibrary {
  let seq = 1700;
  const makeId = () => `00000000-0000-4000-8000-${String(seq++).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;
  let lib = emptyPriceBookLibrary("job-e11");
  [["AUD", 100], ["USD", 20]].forEach(([currency, rate], i) => {
    lib = appendPriceBookRevision(lib, book(currency as string, rate as number), `Book ${i}`, null, makeId, NOW);
    lib = addPricedLine(lib, lib.books[i].id, 1, 2, "10", makeId, NOW);
  });
  lib = addReviewedEscalation(lib, { label: "Supplier increase", percent: "4", bookId: null, ratesDatedOnOrBefore: "2026-12-31", effectiveDate: "2027-01-01", source: "Synthetic notice", reviewedBy: "QA reviewer" }, makeId, NOW);
  lib = addReviewedConversion(lib, { from: "USD", to: "AUD", rate: "1.5", toDecimals: 2, source: "Synthetic treasury sheet", effectiveDate: "2026-12-01", reviewedBy: "QA reviewer" }, makeId, NOW);
  return setEstimateAdjustments(lib, { discountPercent: "10", contingencyPercent: "5", marginPercent: "12", note: "Synthetic" });
}
const who = { decidedBy: "QA approver", source: "Synthetic tender decision TD-1" };
const extra = (lib: PriceBookLibrary, quantity: string) => ({ name: "Extra fence run", kind: "option" as const, reason: "Client option", source: "Synthetic request R-1", omits: [] as string[],
  adds: [{ bookId: lib.books[0].id, bookRevision: 1, sourceLine: 2, quantity }] });
const total = (lib: PriceBookLibrary) => composeEstimate(lib, "AUD").groups[0].total;

test("the base is the E-13 example: 1574.06, and with no scenarios the comparison equals it", () => {
  const lib = base();
  assert.equal(total(lib), "1574.06");
  const comparison = compareScenarios(lib, "AUD");
  assert.equal(comparison.base[0].total, "1574.06");
  assert.equal(comparison.scenarios.length, 0);
  assert.equal(comparison.accepted.count, 0);
  assert.equal(comparison.accepted.groups[0].total, "1574.06");
});

test("a scenario total is exactly what the estimate would be with its lines really in the worksheet: the totals never fork", () => {
  const lib = addScenario(base(), extra(base(), "5"), makeId, NOW);
  const real = addPricedLine(base(), base().books[0].id, 1, 2, "5", makeId, NOW);
  const [row] = compareScenarios(lib, "AUD").scenarios[0].rows;
  // Added AUD 500.00: AUD 1500.00 +4% = 1560.00; with USD 312.00 = 1872.00; discount 187.20 -> 1684.80; contingency 84.24 -> 1769.04;
  // margin 12% = 212.2848 -> 212.29 -> 1981.33; GST 198.133 -> 198.13. Total 2179.46.
  assert.equal(row.scenario, "2179.46");
  assert.equal(row.base, "1574.06");
  assert.equal(row.delta, "605.40");
  assert.equal(total(real), "2179.46", "the real worksheet gives the same figure through the same composeEstimate");
  assert.deepEqual(compareScenarios(lib, "AUD").scenarios[0].groups, composeEstimate(real, "AUD").groups, "every composed step is identical, not just the total");
});

test("an omitted base line deducts through the same engine", () => {
  const start = base(), usdLine = start.worksheet[1].id;
  const lib = addScenario(start, { name: "Omit USD item", kind: "alternate", reason: "Deduct", source: "Synthetic R-2", adds: [], omits: [usdLine] }, makeId, NOW);
  const real = removePricedLine(start, usdLine);
  const [row] = compareScenarios(lib, "AUD").scenarios[0].rows;
  assert.equal(row.scenario, total(real));
  assert.ok(row.deltaMinor < 0);
});

test("adding, comparing and accepting scenarios never alters the base worksheet or its total", () => {
  const start = base(), before = JSON.stringify(start.worksheet);
  let lib = addScenario(start, extra(start, "5"), makeId, NOW);
  lib = decideScenario(lib, lib.scenarios![0].id, { decision: "accepted", ...who }, NOW);
  assert.equal(JSON.stringify(lib.worksheet), before, "the saved worksheet is byte-identical");
  assert.equal(total(lib), "1574.06", "the base estimate is unchanged by a scenario, accepted or not");
  const c = compareScenarios(lib, "AUD");
  assert.equal(c.base[0].total, "1574.06");
  assert.equal(c.accepted.rows[0].scenario, "2179.46", "the accepted total is the base with the accepted scenario applied");
});

test("only accepted scenarios move the accepted total; proposed and rejected are shown but not counted", () => {
  let lib = addScenario(base(), extra(base(), "5"), makeId, NOW);
  lib = addScenario(lib, { ...extra(base(), "1"), name: "Second option" }, makeId, NOW);
  assert.equal(compareScenarios(lib, "AUD").accepted.groups[0].total, "1574.06", "nothing accepted yet");
  lib = decideScenario(lib, lib.scenarios![1].id, { decision: "rejected", ...who }, NOW);
  const c = compareScenarios(lib, "AUD");
  assert.equal(c.accepted.groups[0].total, "1574.06");
  assert.deepEqual(c.scenarios.map(s => s.status), ["proposed", "rejected"]);
  assert.equal(c.scenarios[1].rows[0].scenario.length > 0, true, "the rejected scenario still shows its figure");
});

test("accepted scenarios compose together through one engine call, not as a sum of separate deltas", () => {
  const start = base();
  let lib = addScenario(start, extra(start, "5"), makeId, NOW);
  lib = addScenario(lib, { name: "Omit USD item", kind: "alternate", reason: "Deduct", source: "Synthetic R-2", adds: [], omits: [start.worksheet[1].id] }, makeId, NOW);
  lib = decideScenario(lib, lib.scenarios![0].id, { decision: "accepted", ...who }, NOW);
  lib = decideScenario(lib, lib.scenarios![1].id, { decision: "accepted", ...who }, NOW);
  const real = removePricedLine(addPricedLine(start, start.books[0].id, 1, 2, "5", makeId, NOW), start.worksheet[1].id);
  const c = compareScenarios(lib, "AUD");
  assert.equal(c.accepted.count, 2);
  assert.equal(c.accepted.groups[0].total, total(real));
});

test("a decision is made once and a decided scenario is kept as a record", () => {
  let lib = addScenario(base(), extra(base(), "5"), makeId, NOW);
  const id = lib.scenarios![0].id;
  lib = decideScenario(lib, id, { decision: "accepted", ...who }, NOW);
  assert.throws(() => decideScenario(lib, id, { decision: "rejected", ...who }, NOW), /already been decided/);
  assert.throws(() => removeScenario(lib, id), /cannot be removed/);
  assert.throws(() => decideScenario(lib, makeId(), { decision: "accepted", ...who }, NOW), /no longer exists/);
  assert.throws(() => decideScenario(addScenario(base(), extra(base(), "5"), makeId, NOW), makeId(), { decision: "accepted", decidedBy: " ", source: "x" }, NOW));
});

test("an undecided scenario can be removed, and persistence refuses to drop or edit a decided one", () => {
  const lib = addScenario(base(), extra(base(), "5"), makeId, NOW);
  assert.equal(removeScenario(lib, lib.scenarios![0].id).scenarios?.length, 0);
  const decided = decideScenario(lib, lib.scenarios![0].id, { decision: "accepted", ...who }, NOW);
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  const first = readPriceBooks(storage, "job-e11");
  const saved = persistPriceBooks(storage, first, { ...decided, revision: first.value.revision + 1 });
  assert.equal(parsePriceBookLibrary(store.get("xray:price-books:v1:job-e11")!, "job-e11").scenarios?.[0].decision?.decision, "accepted");
  const edited = JSON.parse(JSON.stringify({ ...saved.value, revision: saved.value.revision + 1 }));
  edited.scenarios[0].adds[0].quantity = "9";
  assert.throws(() => persistPriceBooks(storage, saved, parsePriceBookLibrary(JSON.stringify(edited), "job-e11")), /decided scenario cannot be removed or changed/);
  assert.throws(() => persistPriceBooks(storage, saved, { ...saved.value, revision: saved.value.revision + 1, scenarios: [] }), /decided scenario cannot be removed or changed/);
});

test("a scenario must change something, cite real lines and carry a unique name, reason and source", () => {
  const lib = base();
  assert.throws(() => addScenario(lib, { ...extra(lib, "5"), adds: [] }, makeId, NOW), /at least one added or omitted line/);
  assert.throws(() => addScenario(lib, { ...extra(lib, "5"), omits: [makeId()] }, makeId, NOW), /not in the base worksheet/);
  assert.throws(() => addScenario(lib, { ...extra(lib, "5"), adds: [{ bookId: lib.books[0].id, bookRevision: 1, sourceLine: 99, quantity: "1" }] }, makeId, NOW), /missing source rate/);
  assert.throws(() => addScenario(lib, { ...extra(lib, "0") }, makeId, NOW));
  assert.throws(() => addScenario(lib, { ...extra(lib, "5"), reason: " " }, makeId, NOW));
  const once = addScenario(lib, extra(lib, "5"), makeId, NOW);
  assert.throws(() => addScenario(once, { ...extra(lib, "2"), name: "  EXTRA fence RUN" }, makeId, NOW), /already exists/);
});

test("a scenario whose base line was later removed reports the problem instead of a wrong number", () => {
  const start = base();
  let lib = addScenario(start, { name: "Omit USD item", kind: "alternate", reason: "Deduct", source: "Synthetic R-2", adds: [], omits: [start.worksheet[1].id] }, makeId, NOW);
  lib = removePricedLine(lib, start.worksheet[1].id);
  const [s] = compareScenarios(lib, "AUD").scenarios;
  assert.match(s.problem ?? "", /no longer in the worksheet/);
  assert.equal(s.rows.length, 0, "no figure is shown for a scenario that no longer applies");
  assert.equal(compareScenarios(lib, "AUD").base[0].total, total(lib));
});

test("finding 12: a scenario that adds a line kept to three decimals is compared with the base in one group at three decimals, exactly", () => {
  // Base: 10 x AUD 1.00 kept to two decimals, tax excluded 10%: 11.00. The option adds 3 x AUD 0.333 from a book kept to three decimals.
  let lib = emptyPriceBookLibrary("job-e11-precision");
  lib = appendPriceBookRevision(lib, book("AUD", 1), "Two-decimal book", null, makeId, NOW);
  lib = addPricedLine(lib, lib.books[0].id, 1, 2, "10", makeId, NOW);
  lib = appendPriceBookRevision(lib, { ...book("AUD", 0.333), metadata: { ...book("AUD", 0.333).metadata, amountDecimals: 3 } }, "Three-decimal book", null, makeId, NOW);
  lib = addScenario(lib, { name: "Fine option", kind: "option", reason: "Client option", source: "Synthetic request R-3", omits: [],
    adds: [{ bookId: lib.books[1].id, bookRevision: 1, sourceLine: 2, quantity: "3" }] }, makeId, NOW);
  const { base: baseGroups, scenarios: [s] } = compareScenarios(lib, "AUD");
  assert.equal(s.groups.length, 1, "the option composes as one AUD group");
  // With the option: 10.000 + 0.999 = 10.999, tax 1.0999 -> 1.100, total 12.099. The base 11.00 is 11.000 at three decimals.
  assert.equal(s.groups[0].total, "12.099");
  assert.deepEqual(s.rows.map(r => ({ currency: r.currency, decimals: r.decimals, base: r.base, scenario: r.scenario, delta: r.delta, deltaMinor: r.deltaMinor })),
    [{ currency: "AUD", decimals: 3, base: "11.000", scenario: "12.099", delta: "1.099", deltaMinor: 1099 }]);
  assert.equal(baseGroups[0].total, "11.00", "the base is untouched and keeps its own two decimals");
});
