import test from "node:test";
import assert from "node:assert/strict";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, parsePriceBookLibrary, persistPriceBooks, readPriceBooks, type PriceImport, type PriceBookLibrary } from "./priceBooks.ts";
import { addReviewedConversion } from "./currencyConversion.ts";
import { addReviewedEscalation } from "./estimateEscalation.ts";
import { setEstimateAdjustments } from "./estimateAdjustments.ts";
import { issueQuote } from "./quotePdf.ts";
import { verifyIssuedQuote } from "./quoteSeal.ts";
import { decideVariation, proposeVariation, reconcileCosts, recordCost, verifyReconciliation } from "./costControl.ts";

/** Synthetic E-14 fixture: invented rates, names and ids, no customer data. */
let counter = 1900;
const makeId = () => `00000000-0000-4000-8000-${String(counter++).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;
const NOW = "2027-01-05T10:00:00.000Z";
const source = { fileName: "rates.csv", sha256: "a".repeat(64), sizeBytes: 100, delimiter: "," as const, kind: "csv" as const,
  headers: ["code", "description", "unit", "rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } };
const book = (currency: string, rate: number): PriceImport => ({ metadata: { supplier: "QA synthetic supplier", currency, amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: "2026-10-22", sourceReference: "Synthetic E-14 fixture" },
  source, rows: [{ sourceLine: 2, stockCode: "QA-1", description: "Synthetic item", unit: "each", rate }] });
function library(specs: [string, number, string][]): PriceBookLibrary {
  let lib = emptyPriceBookLibrary("job-e14");
  specs.forEach(([currency, rate, qty], i) => {
    lib = appendPriceBookRevision(lib, book(currency, rate), `Book ${i}`, null, makeId, "2026-10-22T00:00:00.000Z");
    lib = addPricedLine(lib, lib.books[i].id, 1, 2, qty, makeId, "2026-10-22T00:00:00.000Z");
  });
  return lib;
}
const details = (reference: string) => ({ from: "QA Fencing Co", customer: "QA customer", siteAddress: "Synthetic site", reference, validDays: 30, notes: "Synthetic." });
const seal = { approvedBy: "QA approver", basis: "Reviewed", exclusions: ["Site clearing"], revisionLabel: "Rev A", targetCurrency: "AUD" as string | null };
/** The E-13 example: AUD 1000.00 + USD 200.00 composes to AUD 1574.06. */
function sealedLibrary(): { lib: PriceBookLibrary; quoteId: string; hash: string } {
  let lib = library([["AUD", 100, "10"], ["USD", 20, "10"]]);
  lib = addReviewedEscalation(lib, { label: "Supplier increase", percent: "4", bookId: null, ratesDatedOnOrBefore: "2026-12-31", effectiveDate: "2027-01-01", source: "Synthetic notice", reviewedBy: "QA reviewer" }, makeId, "2026-12-01T00:00:00.000Z");
  lib = addReviewedConversion(lib, { from: "USD", to: "AUD", rate: "1.5", toDecimals: 2, source: "Synthetic treasury sheet", effectiveDate: "2026-12-01", reviewedBy: "QA reviewer" }, makeId, "2026-12-01T00:00:00.000Z");
  lib = setEstimateAdjustments(lib, { discountPercent: "10", contingencyPercent: "5", marginPercent: "12", note: "Synthetic" });
  lib = issueQuote(lib, details("Q-CC-1"), null, new Date(NOW), makeId, seal);
  const quote = lib.issuedQuotes![0];
  return { lib, quoteId: quote.issue.id, hash: quote.seal!.delivery.contentSha256 };
}
const who = (over = {}) => ({ decidedBy: "QA approver", source: "Synthetic variation order VO-1", ...over });

test("the baseline is the sealed total and cost-to-complete starts equal to it", () => {
  const { lib, quoteId, hash } = sealedLibrary();
  const r = reconcileCosts(lib, quoteId);
  assert.equal(r.quoteSha256, hash);
  assert.equal(r.currency, "AUD");
  assert.equal(r.originalMinor, 157406);
  assert.equal(r.original, "1574.06");
  assert.equal(r.approvedTotal, "1574.06");
  assert.equal(r.costToDate, "0.00");
  assert.equal(r.costToComplete, "1574.06");
  assert.equal(r.reference, "Q-CC-1");
});

test("approved variations and costs reconcile: cost-to-complete is the approved total minus cost to date", () => {
  let { lib, quoteId } = sealedLibrary();
  lib = proposeVariation(lib, quoteId, { label: "Extra gate", amount: "200.00", reason: "Client added a second gate", source: "Synthetic request R-1" }, makeId, NOW);
  const proposed = reconcileCosts(lib, quoteId);
  assert.equal(proposed.approvedTotal, "1574.06", "a proposed variation is not counted");
  assert.equal(proposed.proposedTotal, "200.00");
  const variationId = proposed.variations[0].id;
  lib = decideVariation(lib, quoteId, variationId, { decision: "approved", ...who() }, makeId, NOW);
  lib = proposeVariation(lib, quoteId, { label: "Omit post caps", amount: "-50.00", reason: "Credit for caps not supplied", source: "Synthetic request R-2" }, makeId, NOW);
  lib = decideVariation(lib, quoteId, reconcileCosts(lib, quoteId).variations[1].id, { decision: "approved", ...who({ source: "Synthetic variation order VO-2" }) }, makeId, NOW);
  lib = proposeVariation(lib, quoteId, { label: "Rock excavation", amount: "900.00", reason: "Unexpected rock", source: "Synthetic request R-3" }, makeId, NOW);
  lib = decideVariation(lib, quoteId, reconcileCosts(lib, quoteId).variations[2].id, { decision: "rejected", ...who({ source: "Synthetic decision D-3" }) }, makeId, NOW);
  lib = recordCost(lib, quoteId, { label: "Posts delivered", amount: "400.00", incurredOn: "2027-01-10", source: "Synthetic invoice INV-100" }, makeId, NOW);
  lib = recordCost(lib, quoteId, { label: "Labour week 1", amount: "350.50", incurredOn: "2027-01-17", source: "Synthetic timesheet TS-1" }, makeId, NOW);
  const r = reconcileCosts(lib, quoteId);
  // 1574.06 + 200.00 - 50.00 = 1724.06 approved; costs 750.50; to complete 973.56. The rejected 900.00 is not counted.
  assert.deepEqual({ original: r.original, approved: r.approvedVariationsTotal, total: r.approvedTotal, cost: r.costToDate, toComplete: r.costToComplete, rejected: r.rejectedTotal },
    { original: "1574.06", approved: "150.00", total: "1724.06", cost: "750.50", toComplete: "973.56", rejected: "900.00" });
  assert.equal(r.overrun, false);
  assert.deepEqual(r.variations.map(v => [v.label, v.status]), [["Extra gate", "approved"], ["Omit post caps", "approved"], ["Rock excavation", "rejected"]]);
  assert.equal(verifyReconciliation(r), true);
});

test("an issued quote is byte-identical after a variation, a decision and a cost are added", () => {
  let { lib, quoteId } = sealedLibrary();
  const before = JSON.stringify(lib.issuedQuotes);
  lib = proposeVariation(lib, quoteId, { label: "Extra gate", amount: "200.00", reason: "Added", source: "Synthetic R-1" }, makeId, NOW);
  lib = decideVariation(lib, quoteId, reconcileCosts(lib, quoteId).variations[0].id, { decision: "approved", ...who() }, makeId, NOW);
  lib = recordCost(lib, quoteId, { label: "Posts", amount: "10.00", incurredOn: "2027-01-10", source: "Synthetic INV" }, makeId, NOW);
  assert.equal(JSON.stringify(lib.issuedQuotes), before);
  assert.deepEqual(verifyIssuedQuote(lib.issuedQuotes![0]), { ok: true, problems: [] });
});

test("each event references the quote's hash and the events are append-only through persistence", () => {
  let { lib, quoteId, hash } = sealedLibrary();
  lib = proposeVariation(lib, quoteId, { label: "Extra gate", amount: "200.00", reason: "Added", source: "Synthetic R-1" }, makeId, NOW);
  assert.ok(lib.costControl!.every(e => e.quoteSha256 === hash && e.quoteId === quoteId));
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  const first = readPriceBooks(storage, "job-e14");
  const seeded = persistPriceBooks(storage, first, { ...lib, revision: first.value.revision + 1 });
  const reloaded = parsePriceBookLibrary(store.get("xray:price-books:v1:job-e14")!, "job-e14");
  assert.equal(reconcileCosts(reloaded, quoteId).proposedTotal, "200.00");
  const edited = JSON.parse(JSON.stringify({ ...seeded.value, revision: seeded.value.revision + 1 }));
  edited.costControl[0].amount = "1.00";
  assert.throws(() => persistPriceBooks(storage, seeded, parsePriceBookLibrary(JSON.stringify(edited), "job-e14")), /Cost-control history cannot be removed or overwritten/);
  const removed = { ...seeded.value, revision: seeded.value.revision + 1, costControl: [] };
  assert.throws(() => persistPriceBooks(storage, seeded, removed), /Cost-control history cannot be removed or overwritten/);
});

test("a variation is decided once, and only a proposed one can be decided", () => {
  let { lib, quoteId } = sealedLibrary();
  lib = proposeVariation(lib, quoteId, { label: "Extra gate", amount: "200.00", reason: "Added", source: "Synthetic R-1" }, makeId, NOW);
  const id = reconcileCosts(lib, quoteId).variations[0].id;
  lib = decideVariation(lib, quoteId, id, { decision: "approved", ...who() }, makeId, NOW);
  assert.throws(() => decideVariation(lib, quoteId, id, { decision: "rejected", ...who() }, makeId, NOW), /already decided/i);
  assert.throws(() => decideVariation(lib, quoteId, "00000000-0000-4000-8000-0000000000ee", { decision: "approved", ...who() }, makeId, NOW), /no longer exists/i);
});

test("only an intact sealed quote can be a baseline", () => {
  const plain = issueQuote(library([["AUD", 100, "10"]]), details("Q-PLAIN"), null, new Date(NOW), makeId);
  assert.throws(() => reconcileCosts(plain, plain.issuedQuotes![0].issue.id), /sealed quote/i);
  const { lib, quoteId } = sealedLibrary();
  const tampered = JSON.parse(JSON.stringify(lib)) as PriceBookLibrary;
  (tampered.issuedQuotes![0].seal!.exclusions as string[])[0] = "Site clearing.";
  assert.throws(() => proposeVariation(tampered, quoteId, { label: "x", amount: "1.00", reason: "r", source: "s" }, makeId, NOW), /seal check failed/i);
  assert.throws(() => reconcileCosts(lib, "00000000-0000-4000-8000-0000000000ee"), /no longer exists/i);
});

test("every input is typed and sourced: label, reason, source, decider, amount and date are required and bounded", () => {
  const { lib, quoteId } = sealedLibrary();
  const ok = { label: "Extra gate", amount: "200.00", reason: "Added", source: "Synthetic R-1" };
  for (const bad of [{ ...ok, label: " " }, { ...ok, reason: "" }, { ...ok, source: "" }, { ...ok, amount: "1.005" }, { ...ok, amount: "abc" }, { ...ok, amount: "" }])
    assert.throws(() => proposeVariation(lib, quoteId, bad, makeId, NOW), Error, JSON.stringify(bad));
  const withVariation = proposeVariation(lib, quoteId, ok, makeId, NOW);
  const id = reconcileCosts(withVariation, quoteId).variations[0].id;
  for (const bad of [who({ decidedBy: "" }), who({ source: "" })]) assert.throws(() => decideVariation(withVariation, quoteId, id, { decision: "approved", ...bad }, makeId, NOW), Error);
  const cost = { label: "Posts", amount: "10.00", incurredOn: "2027-01-10", source: "Synthetic INV" };
  for (const bad of [{ ...cost, amount: "-1.00" }, { ...cost, incurredOn: "10/01/2027" }, { ...cost, source: "" }, { ...cost, label: "" }, { ...cost, amount: "1.234" }])
    assert.throws(() => recordCost(lib, quoteId, bad, makeId, NOW), Error, JSON.stringify(bad));
});

test("spending beyond the approved total is flagged as an overrun with a negative cost-to-complete", () => {
  let { lib, quoteId } = sealedLibrary();
  lib = recordCost(lib, quoteId, { label: "Everything", amount: "1600.00", incurredOn: "2027-02-01", source: "Synthetic INV-9" }, makeId, NOW);
  const r = reconcileCosts(lib, quoteId);
  assert.equal(r.costToComplete, "-25.94");
  assert.equal(r.overrun, true);
  assert.equal(verifyReconciliation(r), true);
});

test("a sealed quote with several currencies needs an explicit currency, which must exist", () => {
  let lib = library([["AUD", 100, "10"], ["USD", 20, "10"]]);
  lib = setEstimateAdjustments(lib, { discountPercent: "0", contingencyPercent: "0", marginPercent: "0", note: "Synthetic" });
  lib = issueQuote(lib, details("Q-MULTI"), null, new Date(NOW), makeId, { ...seal, targetCurrency: null });
  const id = lib.issuedQuotes![0].issue.id;
  assert.throws(() => reconcileCosts(lib, id), /choose the currency/i);
  assert.equal(reconcileCosts(lib, id, "USD").original, "220.00");
  assert.equal(reconcileCosts(lib, id, "AUD").original, "1100.00");
  assert.throws(() => reconcileCosts(lib, id, "NZD"), /no sealed total in NZD/i);
});

test("the independent check catches a tampered reconciliation", () => {
  let { lib, quoteId } = sealedLibrary();
  lib = recordCost(lib, quoteId, { label: "Posts", amount: "10.00", incurredOn: "2027-01-10", source: "Synthetic INV" }, makeId, NOW);
  const r = reconcileCosts(lib, quoteId);
  assert.equal(verifyReconciliation({ ...r, costToCompleteMinor: r.costToCompleteMinor + 1 }), false);
  assert.equal(verifyReconciliation({ ...r, approvedTotalMinor: r.approvedTotalMinor - 1 }), false);
});
