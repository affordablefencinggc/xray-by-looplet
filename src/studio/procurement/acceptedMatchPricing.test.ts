import assert from "node:assert/strict";
import test from "node:test";
import { addPricedLine, editPriceBook, priceBookLibrarySchema } from "../pricing/priceBooks.ts";
import { approveAlternative } from "../pricing/procurementActions.ts";
import { acceptedMatchPriceIssues, acceptedMatchPriceLink, assertAcceptedMatchPricesPreserved } from "./acceptedMatchPriceLink.ts";
import { acceptedMatchPricingAvailable, previewAcceptedMatchPrice, priceAcceptedMatch } from "./acceptedMatchPricing.ts";
import { fixtureAttributes, fixtureIds as ids, fixtureTime, makeAcceptedMatchPricingFixture } from "./acceptedMatchPricing.fixture.ts";

function linkedFixture() {
  const { library } = makeAcceptedMatchPricingFixture();
  const priced = addPricedLine(library, ids.book, 1, 2, "3", () => ids.westLine, fixtureTime);
  const line = { ...priced.worksheet[0], acceptedMatch: { matchId: ids.westMatch, itemId: ids.west } };
  return { library: { ...priced, worksheet: [line] }, line };
}

test("P-04 selects the named accepted match among same-source requests and resolves the exact revision", () => {
  const { library } = makeAcceptedMatchPricingFixture();
  const west = previewAcceptedMatchPrice(library, ids.westMatch);
  const east = previewAcceptedMatchPrice(library, ids.eastMatch);
  assert.deepEqual([west.match.id, west.item.id, west.item.description, west.match.matchedBy],
    [ids.westMatch, ids.west, "West bracket", "Fixture estimator"]);
  assert.deepEqual([east.match.id, east.item.id, east.row.stockCode], [ids.eastMatch, ids.east, "BR-A"]);
  assert.deepEqual([west.book.id, west.revision.revision, west.row.sourceLine, west.row.rate, west.item.quantity, west.amount],
    [ids.book, 1, 2, 12, "3", "36.00"]);
  assert.deepEqual([west.revision.metadata.currency, west.revision.metadata.taxBasis, west.item.attributes], ["AUD", "exclusive", fixtureAttributes]);
  assert.equal(library.worksheet.length, 0);
});

test("P-04 uses the worksheet's decimal rounding and upper quantity limit without replacing the request", () => {
  const { library } = makeAcceptedMatchPricingFixture({ quantity: "0.125", rate: 14.6 });
  const { item, amount } = previewAcceptedMatchPrice(library, ids.eastMatch);
  assert.deepEqual([item.quantity, amount], ["0.125", "1.83"]);
  const tooMany = makeAcceptedMatchPricingFixture({ quantity: "1000000001" }).library;
  assert.throws(() => previewAcceptedMatchPrice(tooMany, ids.westMatch), /1,000,000,000/);
});

test("P-04 admission refuses a missing match, archived book, changed requirement, wrong unit and approved alternative", () => {
  const { library } = makeAcceptedMatchPricingFixture();
  assert.throws(() => priceAcceptedMatch(library, ids.genericLine), /existing accepted/);
  assert.throws(() => priceAcceptedMatch(editPriceBook(library, ids.book, { archived: true }), ids.westMatch), /archived/);
  for (const attribute of ["grade", "size", "finish"] as const) {
    const corrupt = structuredClone(library);
    delete corrupt.procurement!.matches[1].offered[attribute];
    assert.throws(() => priceAcceptedMatch(corrupt, ids.westMatch), /supplier does not state/);
  }
  const wrongUnit = structuredClone(library);
  wrongUnit.procurement!.items[1].unit = "m";
  assert.throws(() => priceAcceptedMatch(wrongUnit, ids.westMatch), /Unit differs/);
  const alternative = approveAlternative(library, { itemId: ids.west, bookId: ids.book, bookRevision: 1, sourceLine: 3, offered: { ...fixtureAttributes, grade: "B" } },
    { reason: "Fixture decision", approvedBy: "Fixture approver" }, "Fixture estimator", () => ids.alternative, fixtureTime);
  assert.throws(() => priceAcceptedMatch(alternative, ids.alternative), /approved alternative/);
});

test("P-04 validates both IDs, the source tuple, requested quantity, duplicate pricing and exclusive quantity provenance", () => {
  const { library, line } = linkedFixture();
  assert.deepEqual(acceptedMatchPriceLink(line), { matchId: ids.westMatch, itemId: ids.west });
  assert.deepEqual(acceptedMatchPriceIssues(library), []);
  const withLine = (changes: Partial<Pick<typeof line, "bookId" | "bookRevision" | "sourceLine" | "quantity" | "acceptedMatch">> & { bom?: unknown }) =>
    ({ ...library, worksheet: [{ ...line, ...changes }] });
  assert.match(acceptedMatchPriceIssues(withLine({ acceptedMatch: { matchId: ids.eastMatch, itemId: ids.west } })).join(" "), /original accepted/);
  for (const changes of [{ bookRevision: 2 }, { sourceLine: 3 }, { bookId: ids.alternative }])
    assert.match(acceptedMatchPriceIssues(withLine(changes)).join(" "), /supplier book, revision and source line/);
  assert.match(acceptedMatchPriceIssues(withLine({ quantity: "2" })).join(" "), /requested quantity/);
  assert.match(acceptedMatchPriceIssues(withLine({ bom: {} })).join(" "), /material register or takeoff/);
  assert.match(acceptedMatchPriceIssues({ ...library, worksheet: [line, { ...line, id: ids.eastLine }] }).join(" "), /already has a priced/);
  const { acceptedMatch: _removed, ...generic } = line;
  assert.match(acceptedMatchPriceIssues({ ...library, removals: [{ lines: [{ line: generic }] }] }).join(" "), /unique line identity/);
});

test("P-04 preserves existing line provenance and protects requested items and accepted records retained in undo history", () => {
  const { library, line } = linkedFixture();
  const removal = { bookId: ids.book, removedAt: fixtureTime, lines: [{ index: 0, line }] };
  const undo = { ...library, worksheet: [], removals: [removal] };
  assert.doesNotThrow(() => assertAcceptedMatchPricesPreserved(library, undo));
  assert.deepEqual(acceptedMatchPriceIssues(undo), []);
  assert.match(acceptedMatchPriceIssues({ ...undo, procurement: { items: [], matches: [] } }).join(" "), /original accepted/);
  const retargeted = { ...line, acceptedMatch: { matchId: ids.eastMatch, itemId: ids.east } };
  assert.throws(() => assertAcceptedMatchPricesPreserved(library, { ...library, worksheet: [retargeted] }), /cannot change its accepted product match/);
  const changedChecker = structuredClone(undo);
  changedChecker.procurement!.matches[1].matchedBy = "Another checker";
  assert.throws(() => assertAcceptedMatchPricesPreserved(undo, changedChecker), /original checker/);
  const changedItem = structuredClone(library);
  changedItem.procurement!.items[1].description = "Another request";
  assert.throws(() => assertAcceptedMatchPricesPreserved(library, changedItem), /original checker/);
});

test("P-04 reports the installed schema capability and preserves unrelated generic prices", () => {
  const { library } = makeAcceptedMatchPricingFixture();
  const ordinary = addPricedLine(library, ids.book, 1, 3, "3", () => ids.genericLine, fixtureTime);
  assert.equal(acceptedMatchPriceLink(ordinary.worksheet[0]), undefined);
  assert.deepEqual(acceptedMatchPriceIssues(ordinary), []);
  assert.doesNotThrow(() => assertAcceptedMatchPricesPreserved(library, ordinary));
  assert.equal(acceptedMatchPricingAvailable(), Object.hasOwn(priceBookLibrarySchema.shape.worksheet.element.shape, "acceptedMatch"));
  if (!acceptedMatchPricingAvailable()) assert.throws(() => priceAcceptedMatch(library, ids.westMatch), /worksheet version cannot save/);
});
