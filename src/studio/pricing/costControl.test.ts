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
  assert.equal(r.originalMinor, 157406n);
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
  assert.equal(verifyReconciliation({ ...r, costToCompleteMinor: r.costToCompleteMinor + 1n }), false);
  assert.equal(verifyReconciliation({ ...r, approvedTotalMinor: r.approvedTotalMinor - 1n }), false);
});

// Chrome QA 2026-10-28 (E-14): a sealed quote with an AUD tax-exclusive group (1650.00) and an AUD tax-inclusive group (3000.00) showed an
// original budget of AUD 1650.00 and silently left the 3000.00 out. The baseline for a currency is every sealed group in that currency.
function twoTaxGroups(): { lib: PriceBookLibrary; quoteId: string } {
  const inclusive: PriceImport = { ...book("AUD", 300), metadata: { ...book("AUD", 300).metadata, taxBasis: "inclusive", taxPercent: 10, sourceReference: "Synthetic inclusive sheet" } };
  let lib = emptyPriceBookLibrary("job-e14-groups");
  lib = appendPriceBookRevision(lib, book("AUD", 150), "Exclusive book", null, makeId, "2026-10-22T00:00:00.000Z");
  lib = addPricedLine(lib, lib.books[0].id, 1, 2, "10", makeId, "2026-10-22T00:00:00.000Z");
  lib = appendPriceBookRevision(lib, inclusive, "Inclusive book", null, makeId, "2026-10-22T00:00:00.000Z");
  lib = addPricedLine(lib, lib.books[1].id, 1, 2, "10", makeId, "2026-10-22T00:00:00.000Z");
  lib = issueQuote(lib, details("Q-CC-GROUPS"), null, new Date(NOW), makeId, seal);
  return { lib, quoteId: lib.issuedQuotes![0].issue.id };
}

test("a sealed quote with two tax groups in one currency measures against both: 1650.00 + 3000.00 = 4650.00, with the parts listed", () => {
  const { lib, quoteId } = twoTaxGroups();
  const groups = lib.issuedQuotes![0].seal!.composed.groups;
  assert.deepEqual(groups.map((g) => [g.currency, g.taxBasis, g.total]), [["AUD", "exclusive", "1650.00"], ["AUD", "inclusive", "3000.00"]], "the fixture really is two AUD groups");
  const r = reconcileCosts(lib, quoteId);
  assert.equal(r.currency, "AUD");
  assert.equal(r.original, "4650.00");
  assert.deepEqual(r.originalParts.map((p) => [p.taxLabel, p.total]), [["tax excluded (10%)", "1650.00"], ["tax included", "3000.00"]]);
  assert.equal(r.costToComplete, "4650.00");
  assert.ok(verifyReconciliation(r));
  let next = recordCost(lib, quoteId, { label: "Posts", amount: "1000.00", incurredOn: "2027-01-06", source: "Synthetic invoice 1" }, makeId, NOW);
  next = proposeVariation(next, quoteId, { label: "Extra gate", amount: "350.00", reason: "Client request", source: "Synthetic VO-2" }, makeId, NOW);
  next = decideVariation(next, quoteId, next.costControl!.at(-1)!.id, { decision: "approved", ...who({ source: "Synthetic VO-2 signed" }) }, makeId, NOW);
  const after = reconcileCosts(next, quoteId);
  assert.deepEqual([after.approvedTotal, after.costToDate, after.costToComplete], ["5000.00", "1000.00", "4000.00"]);
});

test("the independent check refuses an original budget that is not the sum of its listed parts", () => {
  const { lib, quoteId } = twoTaxGroups();
  const r = reconcileCosts(lib, quoteId);
  assert.equal(verifyReconciliation({ ...r, originalParts: r.originalParts.slice(0, 1) }), false);
});

test("the cost control panel shows the parts of an original budget made of several tax groups", async () => {
  const { readFileSync } = await import("node:fs");
  const panel = readFileSync(new URL("./CostControlSection.tsx", import.meta.url), "utf8");
  assert.match(panel, /r\.originalParts\.map\(p => `\$\{p\.total\} \$\{p\.taxLabel\}`\)\.join\(" \+ "\)/);
});

// J-09 (change events and approvals): a proposed variation can never enter the approved total early, by any path the stored record offers.
test("J-09: a proposed variation is outside the approved total until a named decision; a rejected one never enters", () => {
  let { lib, quoteId } = sealedLibrary();
  const before = reconcileCosts(lib, quoteId).approvedTotal;
  lib = proposeVariation(lib, quoteId, { label: "Extra gate", amount: "200.00", reason: "Added", source: "Synthetic VO-7" }, makeId, NOW);
  let r = reconcileCosts(lib, quoteId);
  assert.equal(r.approvedTotal, before, "proposed: not counted");
  assert.equal(r.proposedTotal, "200.00");
  const id = r.variations[0].id;
  const rejected = decideVariation(lib, quoteId, id, { decision: "rejected", ...who() }, makeId, NOW);
  assert.equal(reconcileCosts(rejected, quoteId).approvedTotal, before, "rejected: never counted");
  lib = decideVariation(lib, quoteId, id, { decision: "approved", ...who() }, makeId, NOW);
  r = reconcileCosts(lib, quoteId);
  assert.notEqual(r.approvedTotal, before, "approved: counted");
  assert.equal(r.variations[0].decidedBy, "QA approver");
});

test("J-09: a stored record cannot smuggle an approval in: a decision without its proposal, a decision before its proposal, a second decision, or a decision citing another quote's hash is refused when the library is read", () => {
  const { lib, quoteId, hash } = sealedLibrary();
  const proposed = proposeVariation(lib, quoteId, { label: "Extra gate", amount: "200.00", reason: "Added", source: "Synthetic VO-8" }, makeId, NOW);
  const proposal = proposed.costControl!.at(-1)!;
  const decision = { type: "variation-decided", id: "00000000-0000-4000-8000-0000000000d1", quoteId, quoteSha256: hash, currency: "AUD", at: NOW, variationId: proposal.id, decision: "approved", decidedBy: "Forged", source: "Forged" };
  const raw = (events: unknown[]) => JSON.stringify({ ...proposed, revision: proposed.revision + 1, costControl: events });
  assert.throws(() => parsePriceBookLibrary(raw([decision]), proposed.jobId), /must follow its proposal/i, "a decision with no proposal");
  assert.throws(() => parsePriceBookLibrary(raw([decision, proposal]), proposed.jobId), /must follow its proposal/i, "a decision stored before its proposal");
  assert.throws(() => parsePriceBookLibrary(raw([proposal, decision, { ...decision, id: "00000000-0000-4000-8000-0000000000d2" }]), proposed.jobId), /decided once/i, "a second decision");
  assert.throws(() => parsePriceBookLibrary(raw([proposal, { ...decision, quoteSha256: "b".repeat(64) }]), proposed.jobId), /cite a sealed issued quote and its exact hash/i, "a decision citing another hash");
  assert.doesNotThrow(() => parsePriceBookLibrary(raw([proposal, decision]), proposed.jobId), "the proper order is accepted");
});

// E-14 (third slice): a typed forecast of the final cost. Forecast final cost = cost to date when the forecast was recorded + the estimate
// to complete; forecast variance = approved total - forecast final cost (positive: under the approved total).
function withCosts() {
  let { lib, quoteId } = sealedLibrary();
  lib = proposeVariation(lib, quoteId, { label: "Extra gate", amount: "200.00", reason: "Client added a second gate", source: "Synthetic request R-1" }, makeId, NOW);
  lib = decideVariation(lib, quoteId, reconcileCosts(lib, quoteId).variations[0].id, { decision: "approved", ...who() }, makeId, NOW);
  lib = recordCost(lib, quoteId, { label: "Posts delivered", amount: "450.00", incurredOn: "2027-01-10", source: "Synthetic invoice INV-100" }, makeId, NOW);
  return { lib, quoteId };
}
const forecast = (over = {}) => ({ estimateToComplete: "1500.00", asOf: "2027-01-20", basis: "Remaining panels and labour, site meeting 20 Jan", forecastBy: "QA estimator", ...over });

test("E-14 forecast: forecast final cost is the cost to date plus the estimate to complete, and the variance is against the approved total", async () => {
  const { recordForecast } = await import("./costControl.ts");
  let { lib, quoteId } = withCosts();
  assert.equal(reconcileCosts(lib, quoteId).forecast, null, "no forecast until one is recorded");
  lib = recordForecast(lib, quoteId, forecast(), makeId, NOW);
  const r = reconcileCosts(lib, quoteId);
  // Approved 1574.06 + 200.00 = 1774.06; cost to date 450.00; estimate to complete 1500.00: forecast final 1950.00, 175.94 over.
  assert.deepEqual({ approved: r.approvedTotal, toComplete: r.costToComplete, etc: r.forecast?.estimateToComplete, atForecast: r.forecast?.costToDateAtForecast,
    final: r.forecast?.forecastFinal, variance: r.forecast?.variance, over: r.forecast?.overApproved, since: r.forecast?.costsSinceForecast },
    { approved: "1774.06", toComplete: "1324.06", etc: "1500.00", atForecast: "450.00", final: "1950.00", variance: "-175.94", over: true, since: 0 });
  assert.equal(r.forecast?.basis, "Remaining panels and labour, site meeting 20 Jan");
  assert.equal(verifyReconciliation(r), true);
});

test("E-14 forecast: the latest forecast counts and earlier ones are kept; a cost recorded after it is flagged, not counted twice", async () => {
  const { recordForecast } = await import("./costControl.ts");
  let { lib, quoteId } = withCosts();
  lib = recordForecast(lib, quoteId, forecast(), makeId, NOW);
  lib = recordForecast(lib, quoteId, forecast({ estimateToComplete: "1200.00", asOf: "2027-01-27", basis: "Second gate priced by the supplier" }), makeId, NOW);
  let r = reconcileCosts(lib, quoteId);
  assert.deepEqual([r.forecast?.forecastFinal, r.forecast?.variance, r.forecast?.overApproved], ["1650.00", "124.06", false], "450.00 + 1200.00 against 1774.06");
  assert.deepEqual(r.forecasts.map(f => [f.asOf, f.estimateToComplete]), [["2027-01-20", "1500.00"], ["2027-01-27", "1200.00"]], "both kept, oldest first");
  lib = recordCost(lib, quoteId, { label: "Labour week 2", amount: "300.00", incurredOn: "2027-01-31", source: "Synthetic timesheet TS-2" }, makeId, NOW);
  r = reconcileCosts(lib, quoteId);
  assert.equal(r.costToDate, "750.00");
  assert.deepEqual([r.forecast?.costToDateAtForecast, r.forecast?.forecastFinal, r.forecast?.costsSinceForecast], ["450.00", "1650.00", 1],
    "the forecast stays as recorded, and the later cost is flagged for a new forecast");
  assert.equal(verifyReconciliation(r), true);
});

test("E-14 forecast: every figure is typed and sourced; zero to complete is allowed; the record cites the quote and survives a reload", async () => {
  const { recordForecast } = await import("./costControl.ts");
  const { lib: base, quoteId } = withCosts();
  for (const [over, why] of [[{ estimateToComplete: "" }, "no amount"], [{ estimateToComplete: "-5.00" }, "negative"], [{ estimateToComplete: "12.345" }, "three decimals"],
    [{ asOf: "" }, "no date"], [{ basis: " " }, "no basis"], [{ forecastBy: "" }, "no name"]] as const)
    assert.throws(() => recordForecast(base, quoteId, forecast(over), makeId, NOW), Error, why);
  const done = recordForecast(base, quoteId, forecast({ estimateToComplete: "0" }), makeId, NOW);
  assert.equal(reconcileCosts(done, quoteId).forecast?.forecastFinal, "450.00", "work complete: the forecast is the cost to date");
  const event = done.costControl!.at(-1)!;
  assert.equal(event.type, "forecast-recorded");
  assert.equal(event.quoteSha256, done.issuedQuotes![0].seal!.delivery.contentSha256);
  assert.equal(JSON.stringify(done.issuedQuotes), JSON.stringify(base.issuedQuotes), "the issued quote is not touched");
  const store = new Map<string, string>(), port = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  const session = readPriceBooks(port, done.jobId);
  persistPriceBooks(port, session, { ...done, revision: session.value.revision + 1 });
  assert.equal(reconcileCosts(readPriceBooks(port, done.jobId).value, quoteId).forecast?.forecastFinal, "450.00");
});

test("E-14 forecast: the independent check catches a tampered forecast", async () => {
  const { recordForecast } = await import("./costControl.ts");
  let { lib, quoteId } = withCosts();
  lib = recordForecast(lib, quoteId, forecast(), makeId, NOW);
  const r = reconcileCosts(lib, quoteId), f = r.forecast!;
  assert.equal(verifyReconciliation({ ...r, forecast: { ...f, forecastFinalMinor: f.forecastFinalMinor + 1n } }), false);
  assert.equal(verifyReconciliation({ ...r, forecast: { ...f, varianceMinor: f.varianceMinor + 1n } }), false);
  assert.equal(verifyReconciliation({ ...r, forecast: { ...f, overApproved: !f.overApproved } }), false);
  assert.equal(verifyReconciliation({ ...r, forecast: { ...f, forecastFinal: "1.00" } }), false);
  assert.equal(verifyReconciliation({ ...r, forecasts: [] }), false, "the counted forecast must be the latest recorded");
  // The same change in both copies: only re-deriving each forecast from its own figures catches it.
  for (const changed of [{ ...f, forecastFinalMinor: f.forecastFinalMinor + 1n }, { ...f, estimateToCompleteMinor: f.estimateToCompleteMinor + 1n }, { ...f, costToDateAtForecastMinor: f.costToDateAtForecastMinor + 1n }])
    assert.equal(verifyReconciliation({ ...r, forecast: changed, forecasts: [changed] }), false);
  // A coherent forgery: final and variance moved together with their texts. Only the sum of cost to date and estimate to complete catches it.
  const cents = (m: bigint) => { const abs = m < 0n ? -m : m; return `${m < 0n ? "-" : ""}${abs / 100n}.${String(abs % 100n).padStart(2, "0")}`; };
  const forged = { ...f, forecastFinalMinor: f.forecastFinalMinor - 10000n, forecastFinal: cents(f.forecastFinalMinor - 10000n), varianceMinor: f.varianceMinor + 10000n, variance: cents(f.varianceMinor + 10000n) };
  forged.overApproved = forged.varianceMinor < 0n;
  assert.equal(verifyReconciliation({ ...r, forecast: forged, forecasts: [forged] }), false, "a final 100.00 lower than its own parts");
});

test("E-14 forecast: the cost control panel records a forecast and shows the forecast final cost and its variance", async () => {
  const { readFileSync } = await import("node:fs");
  const panel = readFileSync(new URL("./CostControlSection.tsx", import.meta.url), "utf8");
  for (const wanted of ['aria-label="Estimate to complete"', 'aria-label="Forecast as of"', 'aria-label="Forecast basis"', 'aria-label="Forecast by"', ">Record forecast<",
    "recordForecast(library, selected!.issue.id,", "data-forecast-final", "data-forecast-variance", "costsSinceForecast"]) assert.ok(panel.includes(wanted), wanted);
});

test("Codex A finding 14: aggregate cents above Number.MAX_SAFE_INTEGER stay exact (91 costs of AUD 999999999999.99, then a forecast of 0 to complete)", async () => {
  const { recordForecast } = await import("./costControl.ts");
  let { lib, quoteId } = sealedLibrary();
  // Each cost is within the 12-digit amount schema and 91 is within the 5,000-event limit; together they are 9099999999999909 cents.
  for (let i = 1; i <= 91; i++) lib = recordCost(lib, quoteId, { label: `Synthetic cost ${i}`, amount: "999999999999.99", incurredOn: "2027-01-10", source: `Synthetic invoice INV-${i}` }, makeId, NOW);
  lib = recordForecast(lib, quoteId, forecast({ estimateToComplete: "0" }), makeId, NOW);
  const r = reconcileCosts(lib, quoteId);
  assert.ok(9099999999999909 > Number.MAX_SAFE_INTEGER, "the aggregate is past the exact range of a JavaScript number");
  assert.equal(verifyReconciliation(r), true, "the schema-valid reconciliation reconciles");
  // No minor-unit figure anywhere in the reconciliation is a number that has lost cents.
  const unsafe: string[] = [];
  const walk = (value: unknown, path: string) => {
    if (typeof value === "number" && /Minor$/.test(path) && !Number.isSafeInteger(value)) unsafe.push(`${path} = ${value}`);
    else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(v, path ? `${path}.${k}` : k);
  };
  walk(r, "");
  assert.deepEqual(unsafe, []);
  // 1574.06 approved (the sealed E-13 example); cost to date and forecast final 90999999999999.09; to complete and variance 1574.06 - 90999999999999.09.
  assert.deepEqual({ costToDate: r.costToDate, costToDateMinor: String(r.costToDateMinor), final: r.forecast?.forecastFinal, finalMinor: String(r.forecast?.forecastFinalMinor),
    atForecastMinor: String(r.forecast?.costToDateAtForecastMinor), toComplete: r.costToComplete, toCompleteMinor: String(r.costToCompleteMinor), variance: r.forecast?.variance,
    varianceMinor: String(r.forecast?.varianceMinor), overrun: r.overrun, over: r.forecast?.overApproved },
  { costToDate: "90999999999999.09", costToDateMinor: "9099999999999909", final: "90999999999999.09", finalMinor: "9099999999999909", atForecastMinor: "9099999999999909",
    toComplete: "-90999999998425.03", toCompleteMinor: "-9099999999842503", variance: "-90999999998425.03", varianceMinor: "-9099999999842503", overrun: true, over: true });
  // One cent off at this size is still caught (a number this large cannot even hold the changed cent).
  assert.equal(verifyReconciliation({ ...r, costToDateMinor: r.costToDateMinor + 1n }), false);
  const f = r.forecast!, nudged = { ...f, forecastFinalMinor: f.forecastFinalMinor + 1n };
  assert.equal(verifyReconciliation({ ...r, forecast: nudged, forecasts: [nudged] }), false);
});
