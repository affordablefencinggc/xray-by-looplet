import test from "node:test";
import assert from "node:assert/strict";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, parsePriceBookLibrary, persistPriceBooks, priceBookKey, readPriceBooks, type PriceImport, type PriceBookLibrary } from "./priceBooks.ts";
import { addReviewedConversion } from "./currencyConversion.ts";
import { addReviewedEscalation } from "./estimateEscalation.ts";
import { setEstimateAdjustments } from "./estimateAdjustments.ts";
import { issueQuote } from "./quotePdf.ts";
import { compareQuoteRevision } from "./quoteRevision.ts";
import { setBomMapping, syncBomPricedLines } from "./bomPricing.ts";
import { canonicalJson, sealContentJson, verifyIssuedQuote } from "./quoteSeal.ts";
import { assertDeliveryContentIntact } from "../industries/deliveryRecord.ts";
import { sha256Hex } from "../architect/designedScene.ts";

import { createDefaultJob, createReviewDecision, createRunSpecification, type FencingJob } from "../domain.ts";
import { createScaleCalibrationCandidate, createUnverifiedCalibration, lockCalibration } from "../calibration.ts";
import { drawingTakeoffOffers } from "./drawingTakeoff.ts";
import { linkFor, updateLineFromTakeoff } from "./takeoffQuantities.ts";

/** Synthetic E-13 seal fixture: invented rates, names and ids, no customer data. */
let counter = 1300;
const makeId = () => `00000000-0000-4000-8000-${String(counter++).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;
const now = new Date("2027-01-05T10:00:00.000Z");
const source = { fileName: "rates.csv", sha256: "a".repeat(64), sizeBytes: 100, delimiter: "," as const, kind: "csv" as const,
  headers: ["code", "description", "unit", "rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } };
const book = (currency: string, rate: number, taxBasis: "exclusive" | "inclusive" = "exclusive"): PriceImport => ({
  metadata: { supplier: "QA synthetic supplier", currency, amountDecimals: 2, taxBasis, taxPercent: 10, effectiveDate: "2026-10-22", sourceReference: "Synthetic seal fixture" },
  source, rows: [{ sourceLine: 2, stockCode: "QA-1", description: "Synthetic item", unit: "each", rate }] });
function library(specs: [string, number, string, ("exclusive" | "inclusive")?][]): PriceBookLibrary {
  let lib = emptyPriceBookLibrary("job-e13");
  specs.forEach(([currency, rate, qty, basis], i) => {
    lib = appendPriceBookRevision(lib, book(currency, rate, basis), `Book ${i}`, null, makeId, "2026-10-22T00:00:00.000Z");
    lib = addPricedLine(lib, lib.books[i].id, 1, 2, qty, makeId, "2026-10-22T00:00:00.000Z");
  });
  return lib;
}
const details = (reference: string) => ({ from: "QA Fencing Co", customer: "QA customer", siteAddress: "Synthetic site, QA", reference, validDays: 30, notes: "Synthetic quote." });
const seal = (over: Partial<{ approvedBy: string; basis: string; exclusions: string[]; revisionLabel: string; targetCurrency: string | null }> = {}) =>
  ({ approvedBy: "QA approver", basis: "Reviewed against the supplier notice", exclusions: ["Site clearing", "Council fees"], revisionLabel: "Rev A", targetCurrency: "AUD", ...over });
function full(): PriceBookLibrary {
  let lib = library([["AUD", 100, "10"], ["USD", 20, "10"]]);
  lib = addReviewedEscalation(lib, { label: "Supplier increase", percent: "4", bookId: null, ratesDatedOnOrBefore: "2026-12-31", effectiveDate: "2027-01-01", source: "Synthetic notice", reviewedBy: "QA reviewer" }, makeId, "2026-12-01T00:00:00.000Z");
  lib = addReviewedConversion(lib, { from: "USD", to: "AUD", rate: "1.5", toDecimals: 2, source: "Synthetic treasury sheet", effectiveDate: "2026-12-01", reviewedBy: "QA reviewer" }, makeId, "2026-12-01T00:00:00.000Z");
  return setEstimateAdjustments(lib, { discountPercent: "10", contingencyPercent: "5", marginPercent: "12", note: "Synthetic" });
}

test("revision review freezes the worksheet identity and supplier row inside the approved content", () => {
  const original = library([["AUD", 12.5, "2"]]);
  const saved = issueQuote(original, details("Q-REVIEW"), null, now, makeId, { ...seal(), includeLineSources: true });
  const quote = saved.issuedQuotes![0];
  const record = quote.seal!.lineSources?.[0];
  assert.ok(record, "issued line is missing its source binding");
  assert.equal(record.lineId, original.worksheet[0].id);
  assert.equal(record.bookId, original.books[0].id);
  assert.equal(record.projectId, original.jobId);
  assert.equal(record.sourceLine, 2);
  assert.equal(verifyIssuedQuote(quote).ok, true);
  record.sourceLine = 7;
  assert.equal(verifyIssuedQuote(quote).ok, false);
});

function measuredDrawing(revision = "A", length = 10, offset = 0): FencingJob {
  const job = createDefaultJob();
  job.id = "job-e13";
  const documentId = "plan-" + revision;
  const sourceSha256 = revision.toLowerCase().repeat(64);
  job.documents = [{ id: documentId, name: "Test.pdf", kind: "pdf", source: "web", pageCount: 2, sha256: sourceSha256, importedAt: now.toISOString() }];
  job.activeDocumentId = documentId;
  job.sourceDrawingRegister = { schemaVersion: 1, drawings: [{ id: "set", drawingNumber: "S-101", title: "Boundary",
    discipline: null, currentDocumentId: documentId, revisions: [{ documentId, sourceSha256, revisionLabel: revision,
      issueDateText: null, metadataConfirmed: true, supersedesDocumentId: null }] }] };
  if (revision === "B") {
    const versions = job.sourceDrawingRegister.drawings[0].revisions;
    versions[0].supersedesDocumentId = "plan-A";
    versions.unshift({ ...versions[0], documentId: "plan-A", sourceSha256: "a".repeat(64), revisionLabel: "A", supersedesDocumentId: null });
  }
  job.calibrations = [0, 1].map(sheet => {
    const candidate = createScaleCalibrationCandidate({ id: "checked-" + sheet, pageRotationDeg: 0, source: "declared",
      metresPerUnit: 0.1, confidence: 1, provenance: { method: "Synthetic scale", evidence: "Known scale", documentId, sourceSha256 } });
    return lockCalibration({ ...createUnverifiedCalibration(sheet), coordinateSpace: "source-page-v1", candidates: [candidate] }, candidate.id);
  });
  job.runs = [{ id: "trace", revision: 1, label: "Boundary", sheet: 0, sourceRef: { documentId, sourceSha256 },
    points: [{ x: 10, y: 10 + offset }, { x: 10 + length * 10, y: 10 + offset }], lengthM: length,
    photoIds: [], review: createReviewDecision(), specification: createRunSpecification() }];
  job.takeoffItems = [{ id: "edge", kind: "length", name: "Boundary fence", wastePercent: 0, note: "" }];
  job.takeoffAssignments = [{ itemId: "edge", entityType: "run", entityId: "trace" }];
  return job;
}

function issuedDrawing(supplierTax: number | null = 10) {
  const lib = library([["AUD", 40, "10"]]);
  lib.books[0].revisions[0].metadata.taxPercent = supplierTax;
  lib.books[0].revisions[0].rows[0].unit = "m";
  const offers = drawingTakeoffOffers(measuredDrawing());
  assert.equal(offers[0]?.quantity, "10");
  lib.worksheet[0].takeoff = linkFor(offers[0], "10");
  return issueQuote(lib, details("Q-DRAW"), null, now, makeId, { ...seal(), includeLineSources: true }, offers);
}

test("E-14: project GST on a tax-excluded drawing rate survives issue, reload and revision", () => {
  const saved = parsePriceBookLibrary(JSON.stringify(issuedDrawing(null)), "job-e13");
  const issued = saved.issuedQuotes![0], frozen = JSON.stringify(issued);
  assert.equal(saved.books[0].revisions[0].metadata.taxPercent, null);
  assert.equal(issued.lines[0].taxPercent, 10);
  assert.equal(issued.totals[0].totalWithTax, "440.00");
  const offers = drawingTakeoffOffers(measuredDrawing("B", 12.5));
  const revised = updateLineFromTakeoff(saved, saved.worksheet[0].id, offers);
  const result = compareQuoteRevision(revised, issued, null, offers);
  assert.ok("groups" in result && result.changes);
  assert.deepEqual(result.groups.map(g => [g.before, g.after, g.difference]), [["440.00", "550.00", "+110.00"]]);
  assert.deepEqual(result.groups[0].components, [
    { name: "Priced lines", difference: "+100.00" }, { name: "Tax added", difference: "+10.00" },
  ]);
  assert.equal(result.changes[0].difference, "+100.00");
  assert.equal(result.groups[0].taxPercent, 10);
  assert.deepEqual(result.warnings, []);
  assert.equal(JSON.stringify(revised.issuedQuotes![0]), frozen);
  assert.ok(verifyIssuedQuote(issued).ok);
});

test("drawing review seals the original sheet and reconciles a refreshed measured line to the cent", () => {
  const saved = parsePriceBookLibrary(JSON.stringify(issuedDrawing()), "job-e13");
  const issued = saved.issuedQuotes![0];
  const proof = issued.seal!.lineSources![0].drawing;
  assert.equal(proof?.drawingNumber, "S-101");
  assert.equal(proof?.revisionLabel, "A");
  assert.deepEqual(proof?.sheets, [{ page: 1, measured: "10", count: 1 }]);
  const offers = drawingTakeoffOffers(measuredDrawing("B", 12.5));
  assert.ok("blocked" in compareQuoteRevision(saved, issued, null, offers));
  const revised = updateLineFromTakeoff(saved, saved.worksheet[0].id, offers);
  const result = compareQuoteRevision(revised, issued, null, offers);
  assert.ok("groups" in result && result.changes);
  assert.equal(result.groups[0].difference, "+110.00");
  assert.equal(result.changes[0].difference, "+100.00");
  assert.ok(result.changes[0].reasons.includes("Drawing revision"));
  assert.equal(result.changes[0].after?.source.drawing?.sheets[0].measured, "12.5");
  assert.ok(verifyIssuedQuote(issued).ok);
  proof!.sheets[0].page = 2;
  assert.equal(verifyIssuedQuote(issued).ok, false);
});

test("drawing review detects equal-price revisions and moved traces without inventing quantity changes", () => {
  const lib = issuedDrawing(), issued = lib.issuedQuotes![0];
  for (const [job, reason] of [[measuredDrawing("B"), "Drawing revision"], [measuredDrawing("A", 10, 8), "Measurement evidence"]] as const) {
    const result = compareQuoteRevision(lib, issued, null, drawingTakeoffOffers(job));
    assert.ok("groups" in result && result.changes);
    assert.deepEqual(result.changes[0].reasons, [reason]);
    assert.equal(result.groups[0].difference, "0.00");
  }
  const unchanged = compareQuoteRevision(lib, issued, null, drawingTakeoffOffers(measuredDrawing()));
  assert.ok("groups" in unchanged && unchanged.changes?.length === 0);
});

test("drawing review reconciles all contributing sheets and keeps its digest stable across display reordering", () => {
  const job = measuredDrawing();
  job.runs.push({ ...job.runs[0], id: "second", sheet: 1 });
  job.takeoffAssignments!.push({ itemId: "edge", entityType: "run", entityId: "second" });
  job.takeoffItems![0].wastePercent = 10;
  const before = drawingTakeoffOffers(job)[0];
  assert.equal(before.quantity, "22");
  assert.deepEqual(before.drawing?.sheets, [{ page: 1, measured: "10", count: 1 }, { page: 2, measured: "10", count: 1 }]);
  job.runs.reverse();
  assert.deepEqual(drawingTakeoffOffers(job)[0].drawing, before.drawing);
  job.calibrations[1].locked = false;
  assert.ok(drawingTakeoffOffers(job)[0].drawingIssue);
});

test("drawing review fails closed on a different project, missing current evidence and ambiguous register", () => {
  const saved = issuedDrawing(), issued = saved.issuedQuotes![0];
  const [offer] = drawingTakeoffOffers(measuredDrawing());
  for (const drawing of [undefined, { ...offer.drawing!, projectId: "other-job" }, { ...offer.drawing!, itemId: "other-item" },
    { ...offer.drawing!, quantity: "20" }, { ...offer.drawing!, sheetCount: 2 }]) {
    const result = compareQuoteRevision(saved, issued, null, [{ ...offer, drawing }]);
    assert.ok("blocked" in result);
  }
  const job = measuredDrawing();
  const register = job.sourceDrawingRegister!.drawings[0];
  register.revisions.push({ ...register.revisions[0], documentId: "successor", supersedesDocumentId: job.activeDocumentId });
  const invalid = drawingTakeoffOffers(job);
  assert.ok(invalid[0].drawingIssue);
  assert.throws(() => issueQuote(saved, details("Q-STALE"), null, now, makeId, { ...seal(), includeLineSources: true }, invalid), /current drawing/);
  assert.ok("blocked" in compareQuoteRevision(saved, issued, null, invalid));
});

test("drawing review never infers a historic drawing for a legacy takeoff approval or an unregistered source", () => {
  const saved = issuedDrawing(), [current] = drawingTakeoffOffers(measuredDrawing());
  const legacy = issueQuote(saved, details("Q-LEGACY"), null, now, makeId, { ...seal(), includeLineSources: true }, [{ ...current, drawing: undefined }]);
  const result = compareQuoteRevision(legacy, legacy.issuedQuotes!.at(-1)!, null, [current]);
  assert.ok("groups" in result && !result.changes?.length && result.warnings.some(w => w.includes("no saved drawing")));
  const job = measuredDrawing();
  delete job.sourceDrawingRegister;
  job.takeoffAssignments = [];
  const free = drawingTakeoffOffers(job)[0];
  assert.equal(free.itemId, "measurement:run:trace");
  assert.equal(free.drawing?.registered, false);
  assert.equal(free.drawing?.revisionLabel, null);
  assert.equal(free.drawing?.drawingNumber, null);
  assert.equal(free.drawing?.sheets[0].measured, "10");
});

test("drawing review refuses to infer a successor from the same drawing number or revision letters", () => {
  const lib = issuedDrawing(), issued = lib.issuedQuotes![0];
  for (const change of ["different drawing", "unknown predecessor", "different earlier bytes"]) {
    const other = measuredDrawing("B");
    const set = other.sourceDrawingRegister!.drawings[0];
    if (change === "different drawing") set.id = "another-set";
    if (change === "unknown predecessor") set.revisions.at(-1)!.supersedesDocumentId = null;
    if (change === "different earlier bytes") set.revisions[0].sourceSha256 = "c".repeat(64);
    const result = compareQuoteRevision(lib, issued, null, drawingTakeoffOffers(other));
    assert.ok("groups" in result && result.changes);
    assert.deepEqual(result.changes[0].reasons, ["Drawing source"]);
    assert.equal(result.groups[0].difference, "0.00");
  }
});

function linkedIssue(value: PriceBookLibrary) {
  return issueQuote(value, details("Q-BASE"), null, now, makeId, { ...seal(), includeLineSources: true });
}

function review(lib: PriceBookLibrary) {
  const comparison = compareQuoteRevision(lib, lib.issuedQuotes![0], null, null);
  if ("blocked" in comparison) assert.fail(comparison.blocked);
  return comparison;
}

test("quote revision explains exact, offsetting debits and credits without joining duplicate codes or mutating an issue", () => {
  const base = linkedIssue(library([["AUD", 1.005, "1"], ["AUD", 7, "1"]]));
  const issued = base.issuedQuotes![0];
  const frozen = JSON.stringify(issued);
  const [first, second] = base.worksheet;
  const next = addPricedLine({ ...base, worksheet: [{ ...first, quantity: "2" }] }, second.bookId, 1, 2, "1", makeId, now.toISOString());
  next.worksheet.reverse();
  const before = JSON.stringify(next);
  const result = review(next);
  assert.deepEqual(result.changes?.map(c => [c.reasons, c.difference]), [
    [["Quantity"], "+1.00"], [["Removed"], "-7.00"], [["Added"], "+7.00"],
  ]);
  assert.equal(result.groups[0].difference, "+1.10");
  assert.deepEqual(result.groups[0].components.map(step => step.difference), ["+1.00", "+0.10"]);
  assert.equal(JSON.stringify(next), before);
  assert.equal(JSON.stringify(next.issuedQuotes![0]), frozen);
  assert.equal(verifyIssuedQuote(issued).ok, true);
});

test("quote revision shows both rate sources, same-price repins, and mixed precision after storage round-trip", () => {
  const base = linkedIssue(library([["AUD", 10, "3"], ["AUD", 7, "1"]]));
  const old = base.books[0];
  const replacement = book("AUD", 9.125);
  replacement.source = { ...replacement.source, sha256: "b".repeat(64) };
  replacement.metadata.amountDecimals = 3;
  const updated = appendPriceBookRevision(base, replacement, old.name, old.id, makeId, now.toISOString());
  assert.match(review(updated).warnings[0], /1 worksheet line uses an earlier price book revision/);
  updated.worksheet[0].bookRevision = 2;
  const result = review(parsePriceBookLibrary(JSON.stringify(updated), base.jobId));
  assert.equal(result.unchanged, 1);
  assert.equal(result.changes![0].difference, "-2.625");
  assert.deepEqual(result.changes![0].reasons, ["Rate", "Rate source"]);
  assert.equal(result.changes![0].before?.book.sha256, "a".repeat(64));
  assert.equal(result.changes![0].after?.book.sha256, "b".repeat(64));
  assert.equal(result.groups[0].difference, "-2.887");
  const samePrice = appendPriceBookRevision(base, book("AUD", 10), old.name, old.id, makeId, now.toISOString());
  samePrice.worksheet[0].bookRevision = 2;
  assert.deepEqual(review(samePrice).changes?.map(c => [c.reasons, c.difference]), [[["Rate source"], "0.00"]]);
});

test("quote revision keeps currencies and tax groups separate and explains non-line adjustments", () => {
  const base = linkedIssue(library([["AUD", 10, "2"], ["USD", 20, "1"], ["AUD", 30, "1", "inclusive"]]));
  const next = setEstimateAdjustments(base, { discountPercent: "10", contingencyPercent: "0", marginPercent: "0", note: "Trial" });
  const result = review(next);
  assert.equal(result.unchanged, 3);
  assert.equal(result.changes?.length, 0);
  assert.deepEqual(result.groups.map(g => [g.currency, g.taxBasis, g.difference]).sort(), [
    ["AUD", "exclusive", "-2.20"], ["AUD", "inclusive", "-3.00"], ["USD", "exclusive", "-2.20"],
  ]);
  assert.equal(result.warnings.length, 1);
  assert.equal(review(linkedIssue(full())).groups[0].difference, "0.00");
});

test("quote revision never invents historical matches, trusts a broken seal or crosses projects", () => {
  const base = library([["AUD", 10, "3"]]);
  const legacy = issueQuote(base, details("Q-ORIGINAL"), null, now, makeId, seal());
  assert.equal(review(legacy).changes, null);
  assert.match(review(legacy).warnings[0], /no saved line identities/);
  const current = linkedIssue(base);
  const issued = current.issuedQuotes![0];
  assert.ok("blocked" in compareQuoteRevision({ ...current, jobId: "other-job" }, issued, null, null));
  issued.lines[0].quantity = "4";
  assert.ok("blocked" in compareQuoteRevision(current, issued, null, null));
  const unsealed = issueQuote(base, details("Q-UNSEALED"), null, now, makeId);
  assert.ok("blocked" in compareQuoteRevision(unsealed, unsealed.issuedQuotes![0], null, null));
});

test("quote revision refuses unchecked, ambiguous or changed takeoff evidence, including equal numbers with different units", () => {
  const base = library([["AUD", 10, "11"]]);
  const item = { itemId: "item-7", label: "Gate", unit: "each" as const, quantity: "11", basis: "measured 10 plus 10% allowance" };
  base.worksheet[0].takeoff = { itemId: item.itemId, label: item.label, unit: item.unit, quantity: item.quantity, wastePercent: 10, measuredQuantity: "10" };
  base.books[0].revisions[0].rows[0].unit = "ea";
  const opts = { ...seal(), includeLineSources: true };
  assert.throws(() => issueQuote(base, details("Q-T"), null, now, makeId, opts, null), /takeoff/);
  const frozen = issueQuote(base, details("Q-T"), null, now, makeId, opts, [item]);
  const issued = frozen.issuedQuotes![0];
  assert.equal(issued.seal!.lineSources![0].wastePercent, 10);
  for (const offers of [null, [], [item, item], [{ ...item, quantity: "12" }], [{ ...item, basis: "as measured" }]])
    assert.ok("blocked" in compareQuoteRevision(frozen, issued, null, offers));
  assert.ok("groups" in compareQuoteRevision(frozen, issued, null, [item]));
  for (const rateUnit of ["m", "mm", "pack"]) {
    base.books[0].revisions[0].rows[0].unit = rateUnit;
    assert.throws(() => issueQuote(base, details("Q-T"), null, now, makeId, opts, [item]), /unit/);
  }
});

test("quote revision rechecks a material mapping even at the same register revision", () => {
  const base = library([["AUD", 10, "1"]]);
  base.worksheet = [];
  const mapped = setBomMapping(base, { key: "Gate", bookId: base.books[0].id, bookRevision: 1, sourceLine: 2, factor: "1", rounding: "exact" });
  const register = { current: true, commitRevision: 2, lines: [{ key: "Gate", description: "Gate panel", quantity: "2", unit: "each" }] };
  const synced = syncBomPricedLines(mapped, register).library;
  const sealed = issueQuote(synced, details("Q-R"), register, now, makeId, { ...seal(), includeLineSources: true });
  const issued = sealed.issuedQuotes![0];
  assert.match(issued.seal!.lineSources![0].materialBasis!, /2 each/);
  assert.ok("groups" in compareQuoteRevision(sealed, issued, register, null));
  assert.ok("blocked" in compareQuoteRevision(sealed, issued, { ...register, lines: [] }, null));
  assert.ok("blocked" in compareQuoteRevision(sealed, issued, { ...register, current: false }, null));
  const changed = { ...register, commitRevision: 3, lines: [{ ...register.lines[0], quantity: "3" }] };
  const next = syncBomPricedLines(sealed, changed).library;
  next.worksheet[0].id = makeId();
  const result = compareQuoteRevision(next, issued, changed, null);
  if ("blocked" in result) assert.fail(result.blocked);
  assert.equal(result.changes!.length, 1);
  assert.equal(result.changes![0].difference, "+10.00");
  next.worksheet[0].quantity = "2";
  assert.ok("blocked" in compareQuoteRevision(next, issued, changed, null));
});

test("a sealed issue freezes approval, exclusions, revision, ONE composed total and the frozen sets under a content hash", () => {
  const lib = issueQuote(full(), details("Q-SEAL-1"), null, now, makeId, seal());
  const quote = lib.issuedQuotes![0];
  assert.equal(quote.seal!.approval.approvedBy, "QA approver");
  assert.deepEqual(quote.seal!.exclusions, ["Site clearing", "Council fees"]);
  assert.equal(quote.seal!.revisionLabel, "Rev A");
  assert.equal(quote.seal!.composed.groups.length, 1);
  assert.equal(quote.seal!.composed.groups[0].total, "1574.06");
  assert.equal(quote.seal!.frozenSets.adjustments?.marginPercent, "12");
  assert.equal(quote.seal!.frozenSets.escalations.length, 1);
  assert.equal(quote.seal!.frozenSets.conversions.length, 1);
  assert.equal(quote.seal!.delivery.state, "issued-deliverable");
  assert.equal(quote.seal!.delivery.kind, "quote");
  assert.equal(quote.seal!.delivery.revision, 1);
  assert.match(quote.seal!.delivery.contentSha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(verifyIssuedQuote(quote), { ok: true, problems: [] });
  const second = issueQuote(lib, details("Q-SEAL-2"), null, now, makeId, seal({ revisionLabel: "Rev B" }));
  assert.equal(second.issuedQuotes![1].seal!.delivery.revision, 2);
});

test("one changed byte in the frozen sets fails assertDeliveryContentIntact and the seal verification", () => {
  const quote = issueQuote(full(), details("Q-SEAL-3"), null, now, makeId, seal()).issuedQuotes![0];
  const content = sealContentJson(quote);
  assert.doesNotThrow(() => assertDeliveryContentIntact(quote.seal!.delivery, content, sha256Hex));
  const tampered = JSON.parse(JSON.stringify(quote));
  tampered.seal.frozenSets.escalations[0].source = "Synthetic notioe";
  assert.throws(() => assertDeliveryContentIntact(tampered.seal.delivery, sealContentJson(tampered), sha256Hex), /no longer matches/i);
  assert.equal(verifyIssuedQuote(tampered).ok, false);
  for (const edit of [(q: any) => { q.seal.exclusions[0] = "Site clearing."; }, (q: any) => { q.seal.approval.approvedBy = "Someone else"; }, (q: any) => { q.lines[0].rate = "99.00"; },
    (q: any) => { q.seal.composed.groups[0].totalMinor += 1; }, (q: any) => { q.seal.revisionLabel = "Rev Z"; }]) {
    const copy = JSON.parse(JSON.stringify(quote)); edit(copy);
    assert.equal(verifyIssuedQuote(copy).ok, false);
  }
});

test("later changes to adjustments, escalations or conversions never alter an issued quote, and persistence refuses edits to it", () => {
  const lib = issueQuote(full(), details("Q-SEAL-4"), null, now, makeId, seal());
  const frozen = JSON.stringify(lib.issuedQuotes![0]);
  let later = setEstimateAdjustments(lib, { discountPercent: "50", contingencyPercent: "0", marginPercent: "0", note: "Changed later" });
  later = addReviewedEscalation(later, { label: "Later", percent: "20", bookId: null, ratesDatedOnOrBefore: "2027-12-31", effectiveDate: "2027-06-01", source: "Later notice", reviewedBy: "QA" }, makeId);
  assert.equal(JSON.stringify(later.issuedQuotes![0]), frozen);
  const store = new Map<string, string>([[priceBookKey("job-e13"), JSON.stringify(lib)]]);
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  const session = readPriceBooks(storage, "job-e13");
  const edited = JSON.parse(JSON.stringify({ ...session.value, revision: session.value.revision + 1 }));
  edited.issuedQuotes[0].seal.approval.approvedBy = "Changed";
  assert.throws(() => persistPriceBooks(storage, session, parsePriceBookLibrary(JSON.stringify(edited), "job-e13")), /Issued quotes cannot be removed or overwritten/);
});

test("a tax-included group gets no added tax and an unconverted currency stays a separate group in the sealed total", () => {
  let inclusive = library([["AUD", 11, "10", "inclusive"]]);
  inclusive = setEstimateAdjustments(inclusive, { discountPercent: "0", contingencyPercent: "0", marginPercent: "10", note: "Synthetic" });
  const q1 = issueQuote(inclusive, details("Q-INC"), null, now, makeId, seal({ targetCurrency: null })).issuedQuotes![0];
  assert.equal(q1.seal!.composed.groups[0].tax, null);
  assert.equal(q1.seal!.composed.groups[0].total, "121.00");
  let mixed = library([["AUD", 100, "10"], ["USD", 20, "10"]]);
  mixed = setEstimateAdjustments(mixed, { discountPercent: "0", contingencyPercent: "0", marginPercent: "0", note: "Synthetic" });
  const q2 = issueQuote(mixed, details("Q-MIX"), null, now, makeId, seal()).issuedQuotes![0];
  assert.deepEqual(q2.seal!.composed.groups.map((g: { currency: string }) => g.currency).sort(), ["AUD", "USD"]);
  assert.match(q2.seal!.composed.unconverted.map((u: { reason: string }) => u.reason).join(" "), /No reviewed conversion from USD to AUD/);
  assert.equal(verifyIssuedQuote(q2).ok, true);
});

test("approval, at least one exclusion and a revision label are required to seal", () => {
  for (const bad of [seal({ approvedBy: " " }), seal({ exclusions: [] }), seal({ exclusions: ["  "] }), seal({ revisionLabel: "" })])
    assert.throws(() => issueQuote(full(), details("Q-BAD"), null, now, makeId, bad), Error, JSON.stringify(bad));
});

test("an unsealed issue behaves exactly as before and carries no seal", () => {
  const quote = issueQuote(full(), details("Q-PLAIN"), null, now, makeId).issuedQuotes![0];
  assert.equal("seal" in quote, false);
  assert.deepEqual(verifyIssuedQuote(quote), { ok: false, problems: ["This quote was issued without approval and a content seal."] });
});

test("the canonical form is stable under key order", () => {
  assert.equal(canonicalJson({ b: 1, a: { d: [2, { z: 1, y: 2 }], c: null } }), canonicalJson({ a: { c: null, d: [2, { y: 2, z: 1 }] }, b: 1 }));
});

test("a sealed quote renders to a PDF and its handover JSON carries the seal", async () => {
  const { quoteDraftPdf } = await import("./quotePdf.ts");
  const { quoteHandoverJson } = await import("./quoteHandover.ts");
  const quote = issueQuote(full(), details("Q-PDF"), null, now, makeId, seal()).issuedQuotes![0];
  const bytes = await quoteDraftPdf(quote);
  assert.ok(bytes.length > 1500);
  assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), "%PDF-");
  assert.match(quoteHandoverJson(quote), new RegExp(quote.seal!.delivery.contentSha256));
});

async function pdfText(bytes: Uint8Array) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs"), task = getDocument({ data: bytes }), doc = await task.promise;
  const parts: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) parts.push((await (await doc.getPage(p)).getTextContent()).items.map(i => "str" in i ? i.str : "").join(" "));
  await task.destroy();
  return parts;
}
const toCents = (text: string) => { const m = /^([+-]?)(\d+)\.(\d{2})$/.exec(text.trim()); assert.ok(m, text); return (m![1] === "-" ? -1 : 1) * (Number(m![2]) * 100 + Number(m![3])); };

test("the printed breakdown, including the conversion lines, sums exactly to the sealed 1574.06", async () => {
  const { breakdownRows } = await import("./estimateComposition.ts");
  const { quoteDraftPdf } = await import("./quotePdf.ts");
  const quote = issueQuote(full(), details("Q-BREAK"), null, now, makeId, seal()).issuedQuotes![0];
  const group = quote.seal!.composed.groups[0], { rows, reconciles } = breakdownRows(group);
  assert.equal(reconciles, true);
  assert.deepEqual(rows.map(r => r.amount), ["1000.00", "300.00", "+40.00", "+12.00", "-135.20", "+60.84", "+153.32", "+143.10"]);
  assert.ok(rows.some(r => /Subtotal USD 200\.00 converted at 1\.5/.test(r.label)), "the USD subtotal shows its conversion");
  assert.ok(rows.some(r => /Escalation USD 8\.00 converted at 1\.5/.test(r.label)), "the USD escalation shows its conversion");
  assert.equal(rows.reduce((sum, r) => sum + toCents(r.amount), 0), 157406, "the printed lines add to the sealed total");
  assert.equal(group.total, "1574.06");
  // The PDF prints the same lines and not the legacy unescalated subtotals.
  const text = (await pdfText(await quoteDraftPdf(quote))).join(" ");
  // The PDF writes the currency once, in the amount, so "Subtotal AUD" and "Total AUD" are printed as "Subtotal" and "Total" beside AUD amounts.
  const printed = (label: string) => label.replace(/^(Subtotal|Total) [A-Z]{3}$/, "$1");
  const fmtMoney = (amt: string) => { const n = Number(amt); const sign = amt.startsWith("+") ? "+" : amt.startsWith("-") ? "-" : ""; return sign + Math.abs(n).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  for (const row of rows) { assert.ok(text.includes(printed(row.label)), "missing " + row.label); assert.ok(text.includes("AUD " + fmtMoney(row.amount)), "missing AUD " + fmtMoney(row.amount)); }
  assert.match(text, /Total\s+AUD 1,574\.06/);
  assert.ok(!/Subtotal \(plus tax/.test(text), "legacy per-currency subtotal lines are not printed on a sealed quote");
  assert.ok(text.includes("integrity, not identity"));
});

test("an unsealed quote keeps today's PDF text exactly (golden generated from the HEAD quotePdf.ts)", async () => {
  const { readFileSync } = await import("node:fs");
  const { buildQuoteDraft, quoteDraftPdf } = await import("./quotePdf.ts");
  const golden = JSON.parse(readFileSync(new URL("./fixtures/unsealed-quote-pdf-text.golden.json", import.meta.url), "utf8")) as { draft: string[]; issued: string[] };
  const ids = ["00000000-0000-4000-8000-000000001401", "00000000-0000-4000-8000-000000001402", "00000000-0000-4000-8000-000000001403"];
  let n = 0;
  const gid = () => ids[n++ % ids.length] as `${string}-${string}-${string}-${string}-${string}`;
  const src = { ...source, sha256: "9".repeat(64) };
  let lib = appendPriceBookRevision(emptyPriceBookLibrary("job-golden"), { metadata: { supplier: "QA synthetic supplier", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: "2026-10-22", sourceReference: "Golden fixture" },
    source: src, rows: [{ sourceLine: 2, stockCode: "QA-1", description: "Synthetic item", unit: "ea", rate: 18.5 }] }, "Golden rates", null, gid, "2026-10-22T00:00:00.000Z");
  lib = addPricedLine(lib, lib.books[0].id, 1, 2, "3", gid, "2026-10-22T00:00:00.000Z");
  const gd = { from: "QA Fencing Co", customer: "QA customer", siteAddress: "Synthetic site", reference: "Q-GOLD-1", validDays: 30, notes: "Synthetic golden." };
  const when = new Date("2027-01-05T10:00:00.000Z");
  const draft = buildQuoteDraft(lib, gd, null, when), issued = issueQuote(lib, gd, null, when, gid).issuedQuotes![0];
  // Draft quote total (decision a): a draft prints the composed estimate the review shows. golden.draft was updated on purpose for it; golden.issued is unchanged.
  const { composeEstimate } = await import("./estimateComposition.ts");
  assert.deepEqual(await pdfText(await quoteDraftPdf(draft, composeEstimate(lib, null))), golden.draft);
  assert.deepEqual(await pdfText(await quoteDraftPdf(issued)), golden.issued);
});

// Draft quote total (chief, 2026-10-29, decision a): the draft prints the composed breakdown like the sealed quote. The sealed PDF must stay
// byte for byte as it was: these hashes were taken from quotePdf.ts at 05937e5d9 (fixtures/sealed-quote-pdf-bytes.golden.json), with the clock
// frozen so pdf-lib's creation and modification dates do not vary.
async function frozenClock<T>(run: () => Promise<T>): Promise<T> {
  const Real = Date, fixed = Real.parse("2027-01-05T10:00:00.000Z");
  globalThis.Date = class extends Real { constructor(...args: unknown[]) { if (args.length) super(...(args as [string])); else super(fixed); } static now() { return fixed; } } as DateConstructor;
  try { return await run(); } finally { globalThis.Date = Real; }
}
async function sealedPdfHashes(): Promise<Record<string, string>> {
  const { quoteDraftPdf } = await import("./quotePdf.ts");
  const { addPreliminary } = await import("./preliminaries.ts");
  const { createHash } = await import("node:crypto");
  let ids = 7000;
  const fixedId = () => `00000000-0000-4000-8000-${String(ids++).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;
  const when = new Date("2027-01-05T10:00:00.000Z");
  // Built here with their own ids, reset for each fixture, so the bytes do not depend on which tests ran before.
  const build = (specs: [string, number, string][], extras: boolean) => {
    let lib = emptyPriceBookLibrary("job-e13");
    specs.forEach(([currency, rate, qty], i) => {
      lib = appendPriceBookRevision(lib, book(currency, rate), `Book ${i}`, null, fixedId, "2026-10-22T00:00:00.000Z");
      lib = addPricedLine(lib, lib.books[i].id, 1, 2, qty, fixedId, "2026-10-22T00:00:00.000Z");
    });
    if (!extras) return lib;
    lib = addReviewedEscalation(lib, { label: "Supplier increase", percent: "4", bookId: null, ratesDatedOnOrBefore: "2026-12-31", effectiveDate: "2027-01-01", source: "Synthetic notice", reviewedBy: "QA reviewer" }, fixedId, "2026-12-01T00:00:00.000Z");
    lib = addReviewedConversion(lib, { from: "USD", to: "AUD", rate: "1.5", toDecimals: 2, source: "Synthetic treasury sheet", effectiveDate: "2026-12-01", reviewedBy: "QA reviewer" }, fixedId, "2026-12-01T00:00:00.000Z");
    return setEstimateAdjustments(lib, { discountPercent: "10", contingencyPercent: "5", marginPercent: "12", note: "Synthetic" });
  };
  const two: [string, number, string][] = [["AUD", 100, "10"], ["USD", 20, "10"]];
  const withPrelims = (lib: PriceBookLibrary) => {
    lib = addPreliminary(lib, { label: "Site establishment", kind: "fixed", currency: "AUD", taxBasis: "exclusive", taxPercent: 10, amount: "500.00", source: "Synthetic", notInMeasuredRates: true }, fixedId, "2027-01-02T00:00:00.000Z");
    lib = addPreliminary(lib, { label: "Scaffolding allowance", kind: "percent-of-measured", currency: "AUD", taxBasis: "exclusive", taxPercent: 10, percent: "3.33", source: "Synthetic", notInMeasuredRates: true }, fixedId, "2027-01-02T00:00:00.000Z");
    return addPreliminary(lib, { label: "Crane hire", kind: "fixed", currency: "USD", taxBasis: "exclusive", taxPercent: 10, amount: "100.00", source: "Synthetic", notInMeasuredRates: true }, fixedId, "2027-01-02T00:00:00.000Z"); };
  // A label that fits is drawn exactly as typed, a run of spaces included: wrapping it would close that run up (label wrap, 2026-10-29).
  const spaced = () => addPreliminary(build([["AUD", 100, "10"]], false), { label: "Site  establishment", kind: "fixed", currency: "AUD", taxBasis: "exclusive", taxPercent: 10, amount: "500.00", source: "Synthetic", notInMeasuredRates: true }, fixedId, "2027-01-02T00:00:00.000Z");
  const fixtures: Record<string, () => PriceBookLibrary> = { converted: () => build(two, true), preliminaries: () => withPrelims(build(two, true)), separate: () => build(two, false), spacedLabel: spaced };
  const out: Record<string, string> = {};
  for (const [name, make] of Object.entries(fixtures)) {
    ids = 7000;
    const lib = make();
    const quote = issueQuote(lib, details(`Q-BYTES-${name}`), null, when, fixedId, seal({ targetCurrency: name === "separate" ? null : "AUD" })).issuedQuotes!.at(-1)!;
    out[name] = createHash("sha256").update(await frozenClock(() => quoteDraftPdf(quote))).digest("hex");
  }
  return out;
}

test("draft quote total: a sealed quote PDF is byte for byte the PDF made at 05937e5d9", async () => {
  const { readFileSync } = await import("node:fs");
  const golden = JSON.parse(readFileSync(new URL("./fixtures/sealed-quote-pdf-bytes.golden.json", import.meta.url), "utf8")) as { sha256: Record<string, string> };
  assert.deepEqual(await sealedPdfHashes(), golden.sha256);
});

test("draft quote total: the draft PDF prints the composed breakdown and the same total as the review and the sealed quote", async () => {
  const { breakdownRows, composeEstimate } = await import("./estimateComposition.ts");
  const { buildQuoteDraft, quoteDraftPdf } = await import("./quotePdf.ts");
  const { addPreliminary } = await import("./preliminaries.ts");
  let lib = full();
  lib = addPreliminary(lib, { label: "Site establishment", kind: "fixed", currency: "AUD", taxBasis: "exclusive", taxPercent: 10, amount: "500.00", source: "Synthetic", notInMeasuredRates: true }, makeId, "2027-01-02T00:00:00.000Z");
  const estimate = composeEstimate(lib, "AUD"), group = estimate.groups[0];
  const draft = buildQuoteDraft(lib, details("Q-DRAFT-TOTAL"), null, now);
  const text = (await pdfText(await quoteDraftPdf(draft, estimate))).join(" ");
  const printed = (label: string) => label.replace(/^(Subtotal|Total) [A-Z]{3}$/, "$1");
  assert.ok(text.includes("Estimate - draft, not yet approved"), "the breakdown is headed as a draft");
  const fmtMoney = (amt: string) => { const n = Number(amt); const sign = amt.startsWith("+") ? "+" : amt.startsWith("-") ? "-" : ""; return sign + Math.abs(n).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  for (const row of breakdownRows(group).rows.filter(r => !/^[+-]?0+(\.0+)?$/.test(r.amount))) {
    assert.ok(text.includes(printed(row.label)), "missing " + row.label); assert.ok(text.includes(`${row.currency ?? "AUD"} ${fmtMoney(row.amount)}`), "missing " + fmtMoney(row.amount));
  }
  const flat = (value: string) => value.split(" ").filter(Boolean).join(" ");
  assert.ok(flat(text).includes(`Total AUD ${fmtMoney(group.total)}`), "the draft total is the composed total");
  assert.ok(!text.includes("Subtotal (") && !text.includes("Total with tax"), "the measured-line totals are not printed as the quote's total");
  assert.ok(!text.includes("Approved estimate"), "a draft is not called approved");
  const sealed = issueQuote(lib, details("Q-DRAFT-TOTAL-SEALED"), null, now, makeId, seal()).issuedQuotes!.at(-1)!;
  assert.equal(sealed.seal!.composed.groups[0].total, group.total, "the sealed total is the draft total");
  assert.ok(flat((await pdfText(await quoteDraftPdf(sealed))).join(" ")).includes(`Total AUD ${fmtMoney(group.total)}`), "the sealed PDF prints the same total");
  // A currency with no reviewed conversion is printed as its own group with the note that says why, on a draft as on a sealed quote.
  const unconverted = library([["AUD", 100, "10"], ["USD", 20, "10"]]), toAud = composeEstimate(unconverted, "AUD");
  const draftText = flat((await pdfText(await quoteDraftPdf(buildQuoteDraft(unconverted, details("Q-DRAFT-USD"), null, now), toAud))).join(" "));
  assert.ok(draftText.includes(`USD ${toAud.unconverted[0].amount} is shown separately.`), "the unconverted note is printed on the draft");
});

test("draft quote total: a draft PDF with its estimate is byte for byte the one made when this change was delivered (67c62ef1e)", async () => {
  const { readFileSync } = await import("node:fs");
  const { createHash } = await import("node:crypto");
  const { buildQuoteDraft, quoteDraftPdf } = await import("./quotePdf.ts");
  const { composeEstimate } = await import("./estimateComposition.ts");
  const { addPreliminary } = await import("./preliminaries.ts");
  let ids = 7500;
  const fixedId = () => `00000000-0000-4000-8000-${String(ids++).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;
  let lib = emptyPriceBookLibrary("job-draft-bytes");
  lib = appendPriceBookRevision(lib, book("AUD", 148.57), "Book 0", null, fixedId, "2026-10-22T00:00:00.000Z");
  lib = addPricedLine(lib, lib.books[0].id, 1, 2, "7", fixedId, "2026-10-22T00:00:00.000Z");
  lib = addPreliminary(lib, { label: "Site establishment", kind: "fixed", currency: "AUD", taxBasis: "exclusive", taxPercent: 10, amount: "500.00", source: "Synthetic", notInMeasuredRates: true }, fixedId, "2027-01-02T00:00:00.000Z");
  const draft = buildQuoteDraft(lib, details("Q-DRAFT-BYTES"), null, now);
  const hash = createHash("sha256").update(await frozenClock(() => quoteDraftPdf(draft, composeEstimate(lib, null)))).digest("hex");
  const golden = JSON.parse(readFileSync(new URL("./fixtures/sealed-quote-pdf-bytes.golden.json", import.meta.url), "utf8")) as { draftWithEstimate: string };
  assert.equal(hash, golden.draftWithEstimate);
});

test("draft quote total: the Estimate panel hands the review's composed estimate to the draft PDF; an issued quote keeps its own", async () => {
  const { readFileSync } = await import("node:fs");
  const panel = readFileSync(new URL("./PriceBookPanel.tsx", import.meta.url), "utf8");
  assert.match(panel, /await quoteDraftPdf\(draft, snapshot \? null : composeEstimate\(library, sealCurrency \|\| null\)\)/);
});

// w-editor, 2026-10-29: a long label in the breakdown was drawn as one line, over its own amount and past the page edge.
async function breakdownGeometry(bytes: Uint8Array) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: Uint8Array.from(bytes), verbosity: 0 }), doc = await task.promise, runs: { text: string; x: number; y: number; right: number; page: number }[] = [];
  for (let p = 1; p <= doc.numPages; p++) for (const item of (await (await doc.getPage(p)).getTextContent()).items)
    if ("str" in item && item.str.trim()) runs.push({ text: item.str, x: item.transform[4], y: item.transform[5], right: item.transform[4] + item.width, page: p });
  await task.destroy();
  return runs;
}
const LONG_LABEL = "Temporary site fencing, hoarding and gates around the whole works area including hire, delivery, erection, weekly inspection and removal at the end";

test("quote PDF: a long breakdown label wraps left of its amount, never over it or past the page, on a sealed and a draft quote", async () => {
  const { buildQuoteDraft, quoteDraftPdf } = await import("./quotePdf.ts");
  const { composeEstimate } = await import("./estimateComposition.ts");
  const { addPreliminary } = await import("./preliminaries.ts");
  assert.ok(LONG_LABEL.length > 126 && LONG_LABEL.length <= 200, "a label the schema allows");
  let lib = library([["AUD", 100, "10"]]);
  lib = addPreliminary(lib, { label: LONG_LABEL, kind: "fixed", currency: "AUD", taxBasis: "exclusive", taxPercent: 10, amount: "500.00", source: "Synthetic", notInMeasuredRates: true }, makeId, "2027-01-02T00:00:00.000Z");
  const sealed = issueQuote(lib, details("Q-LONG-SEALED"), null, now, makeId, seal()).issuedQuotes!.at(-1)!;
  const draft = buildQuoteDraft(lib, details("Q-LONG-DRAFT"), null, now);
  for (const [name, bytes] of [["sealed", await quoteDraftPdf(sealed)], ["draft", await quoteDraftPdf(draft, composeEstimate(lib, "AUD"))]] as const) {
    const runs = await breakdownGeometry(bytes);
    // The item's first line, and the runs drawn at its indent below it (the subtotal above it carries the same 500.00).
    const first = runs.find(r => r.text.startsWith("of which: Temporary"))!;
    assert.ok(first, `${name}: the item label is printed`);
    const amount = runs.find(r => r.page === first.page && Math.abs(r.y - first.y) < 0.5 && r.x > 400)!;
    assert.equal(amount?.text, "AUD 500.00", `${name}: the amount sits on the label's first line`);
    const label = runs.filter(r => r.page === first.page && Math.abs(r.x - first.x) < 0.5 && r.y <= first.y + 0.5 && r.y > first.y - 13 * 4 && r.x < amount.x);
    assert.ok(label.length >= 2, `${name}: the long label takes more than one line: ${JSON.stringify(label.map(r => r.text))}`);
    for (const run of label) {
      assert.ok(run.right <= amount.x - 4, `${name}: "${run.text}" ends at ${run.right.toFixed(1)}, past the amount at ${amount.x} - 4`);
      assert.ok(run.right <= 595.28 - 48, `${name}: "${run.text}" runs past the page margin`);
    }
    for (let i = 1; i < label.length; i++) assert.equal(Math.round((label[i - 1].y - label[i].y) * 10) / 10, 13, `${name}: each extra line is 13 pt lower`);
    assert.equal(label.map(r => r.text.trim()).join(" "), `of which: ${LONG_LABEL} (fixed)`, `${name}: every word of the label is printed, in order`);
  }
});

test("quote PDF: a wrapped label keeps 8 pt clear of the amount column from its own indent (one-letter words fill each line to the limit)", async () => {
  const { quoteDraftPdf } = await import("./quotePdf.ts");
  const { addPreliminary } = await import("./preliminaries.ts");
  const fine = Array.from({ length: 95 }, (_, i) => "abcdefghijklmnopqrstuvwxyz"[i % 26]).join(" ");
  let lib = library([["AUD", 100, "10"]]);
  lib = addPreliminary(lib, { label: fine, kind: "fixed", currency: "AUD", taxBasis: "exclusive", taxPercent: 10, amount: "500.00", source: "Synthetic", notInMeasuredRates: true }, makeId, "2027-01-02T00:00:00.000Z");
  const runs = await breakdownGeometry(await quoteDraftPdf(issueQuote(lib, details("Q-FINE"), null, now, makeId, seal()).issuedQuotes!.at(-1)!));
  const first = runs.find(r => r.text.startsWith("of which: a b"))!, amount = runs.find(r => Math.abs(r.y - first.y) < 0.5 && r.x > 400)!;
  const lines = runs.filter(r => Math.abs(r.x - first.x) < 0.5 && r.y <= first.y + 0.5 && r.y > first.y - 13 * 4);
  assert.ok(lines.length >= 2);
  for (const line of lines.slice(0, -1)) {
    assert.ok(line.right <= amount.x - 8 + 0.01, `"${line.text}" ends at ${line.right.toFixed(2)}, inside the 8 pt gap before ${amount.x}`);
    assert.ok(line.right > amount.x - 8 - 12, `"${line.text}" ends at ${line.right.toFixed(2)}: the line is filled to within a word of the limit`);
  }
});

test("quote PDF: a wrapped label is never split from its amount or pushed under the bottom margin, wherever the breakdown meets the end of a page", async () => {
  const { quoteDraftPdf } = await import("./quotePdf.ts");
  const { addPreliminary } = await import("./preliminaries.ts");
  const PERCENT_LABEL = "Scaffolding allowance for the full perimeter of the two storey building including erection, scaffold tags, weekly inspections, edge protection, a loading bay, adjustments as work proceeds, dismantling";
  // Each extra measured line moves the breakdown 16 pt down the page, so 1 to 40 lines bring the two- and three-line labels to every offset from the page end.
  let checked = 0;
  for (let n = 1; n <= 40; n++) {
    let lib = library([["AUD", 100, "1"]]);
    for (let i = 2; i <= n; i++) lib = addPricedLine(lib, lib.books[0].id, 1, 2, String(i), makeId, "2026-10-22T00:00:00.000Z");
    lib = addPreliminary(lib, { label: LONG_LABEL, kind: "fixed", currency: "AUD", taxBasis: "exclusive", taxPercent: 10, amount: "500.00", source: "Synthetic", notInMeasuredRates: true }, makeId, "2027-01-02T00:00:00.000Z");
    lib = addPreliminary(lib, { label: PERCENT_LABEL, kind: "percent-of-measured", currency: "AUD", taxBasis: "exclusive", taxPercent: 10, percent: "3.33", source: "Synthetic", notInMeasuredRates: true }, makeId, "2027-01-02T00:00:00.000Z");
    const runs = await breakdownGeometry(await quoteDraftPdf(issueQuote(lib, details(`Q-PAGE-${n}`), null, now, makeId, seal()).issuedQuotes!.at(-1)!));
    const body = runs.filter(r => !/^Issued quote Q-PAGE-\d+ - page \d+ of \d+$/.test(r.text));
    const low = body.filter(r => r.y < 48 + 30 - 0.01);
    assert.deepEqual(low.map(r => `p${r.page} y ${r.y.toFixed(1)} "${r.text.slice(0, 30)}"`), [], `${n} lines: nothing is drawn under the bottom margin`);
    for (const [start, end, lines] of [["of which: Temporary", "(fixed)", 2], ["of which: Scaffolding", "AUD ", 3]] as const) {
      const first = body.find(r => r.text.startsWith(start))!, amount = body.find(r => r.page === first.page && Math.abs(r.y - first.y) < 0.5 && r.x > 400);
      const last = body.find(r => r.page === first.page && Math.abs(r.x - first.x) < 0.5 && Math.abs(first.y - 13 * (lines - 1) - r.y) < 0.5);
      assert.ok(amount, `${n} lines: "${start}" has its amount on its first line`);
      assert.ok(last && last.text.includes(end), `${n} lines: the ${lines}-line label "${start}..." ends on the same page, ${13 * (lines - 1)} pt under its first line`);
      checked++;
    }
  }
  assert.equal(checked, 80);
});
