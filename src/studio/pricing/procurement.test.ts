import test from "node:test";
import assert from "node:assert/strict";
import { appendPriceBookRevision, emptyPriceBookLibrary, parsePriceBookLibrary, priceBookLibrarySchema, type PriceImport } from "./priceBooks.ts";
import { checkProductMatch } from "./procurement.ts";
import { acceptProductMatch, addRequestedItem, approveAlternative, cleanAttributes, previewProductMatch, removeProductMatch, removeRequestedItem } from "./procurementActions.ts";

/** Synthetic procurement fixture: invented supplier, products and ids only. */
const bookId = "00000000-0000-4000-8000-0000000000b1", itemId = "00000000-0000-4000-8000-0000000000c1", matchId = "00000000-0000-4000-8000-0000000000d1";
const now = "2026-10-29T01:00:00.000Z";
const supply: PriceImport = {
  metadata: { supplier: "Synthetic steel supplier", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: "2026-10-29", sourceReference: "Synthetic P-04 schedule" },
  source: { fileName: "steel.csv", sizeBytes: 100, sha256: "b".repeat(64), delimiter: ",", headers: ["Code", "Description", "Unit", "Rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } },
  rows: [
    { sourceLine: 2, stockCode: "SHS-450", description: "SHS post 65x65x2.5 C450 galvanised", unit: "ea", rate: 48 },
    { sourceLine: 3, stockCode: "SHS-350", description: "SHS post 65x65x2.5 C350 galvanised", unit: "ea", rate: 41 },
    { sourceLine: 4, stockCode: "SHS-M", description: "SHS post per metre", unit: "m", rate: 16 },
  ],
};
const base = () => appendPriceBookRevision(emptyPriceBookLibrary("job-p04"), supply, "Synthetic steel", null, () => bookId, now);
const POST = { grade: "C450", size: "65x65x2.5", finish: "Galvanised" };
const withItem = () => addRequestedItem(base(), { description: "Fence post", quantity: "24", unit: "ea", attributes: POST }, () => itemId, now);
const input = (sourceLine: number, offered: Record<string, string>) => ({ itemId, bookId, bookRevision: 1, sourceLine, offered: cleanAttributes(offered) });

test("P-04: an exact grade, size and finish is matched, and the match survives a save and reload", () => {
  const preview = previewProductMatch(withItem(), input(2, { grade: "c450", size: "65x65x2.5", finish: "galvanised" }));
  assert.equal(preview.ok, true, preview.problems.join(" "));
  assert.deepEqual(preview.attributes.map(a => a.status), ["match", "match", "match"]);
  const matched = acceptProductMatch(withItem(), input(2, POST), "Estimator", () => matchId, now);
  const reread = parsePriceBookLibrary(JSON.stringify(matched), "job-p04");
  assert.deepEqual(reread.procurement?.matches.map(m => [m.itemId, m.sourceLine, m.offered.grade, m.matchedBy]), [[itemId, 2, "C450", "Estimator"]]);
});

test("P-04: a different grade, size or finish is refused and names what differs", () => {
  const library = withItem();
  const grade = previewProductMatch(library, input(3, { ...POST, grade: "C350" }));
  assert.equal(grade.ok, false);
  assert.deepEqual(grade.problems, ["Grade differs: requested C450, offered C350."]);
  assert.throws(() => acceptProductMatch(library, input(3, { ...POST, grade: "C350" }), "Estimator"), /cannot be matched to Fence post\. Grade differs: requested C450, offered C350\./);
  assert.deepEqual(previewProductMatch(library, input(2, { ...POST, size: "65x65x2.0" })).problems, ["Size differs: requested 65x65x2.5, offered 65x65x2.0."]);
  assert.deepEqual(previewProductMatch(library, input(2, { ...POST, finish: "Black" })).problems, ["Finish differs: requested Galvanised, offered Black."]);
  // A near value is still a different value: no fuzzy matching.
  assert.equal(previewProductMatch(library, input(2, { ...POST, grade: "C450L0" })).ok, false);
});

test("P-04: a requirement the supplier does not state, or a different unit, is refused; unrequested attributes are ignored", () => {
  const library = withItem();
  assert.deepEqual(previewProductMatch(library, input(2, { grade: "C450", size: "65x65x2.5" })).problems, ["Finish Galvanised is required but the supplier does not state it."]);
  assert.deepEqual(previewProductMatch(library, input(4, POST)).problems, ["Unit differs: requested ea, the rate is per m."]);
  const loose = addRequestedItem(base(), { description: "Any post", quantity: "2", unit: "ea", attributes: cleanAttributes({ grade: "C450", size: " ", finish: "" }) }, () => itemId, now);
  const check = previewProductMatch(loose, input(2, { grade: "C450", finish: "Black" }));
  assert.equal(check.ok, true);
  assert.deepEqual(check.attributes.map(a => a.status), ["match", "not-requested", "not-requested"]);
});

test("P-04: a stored match that no longer meets its item is rejected on load", () => {
  const matched = acceptProductMatch(withItem(), input(2, POST), "Estimator", () => matchId, now);
  const tampered = JSON.parse(JSON.stringify(matched));
  tampered.procurement.matches[0].offered.grade = "C350";
  assert.throws(() => priceBookLibrarySchema.parse(tampered), /Fence post does not meet it: Grade differs/);
  const moved = JSON.parse(JSON.stringify(matched));
  moved.procurement.matches[0].sourceLine = 4;
  assert.throws(() => priceBookLibrarySchema.parse(moved), /Unit differs/);
  const orphan = JSON.parse(JSON.stringify(matched));
  orphan.procurement.matches[0].itemId = "00000000-0000-4000-8000-0000000000ff";
  assert.throws(() => priceBookLibrarySchema.parse(orphan), /missing requested item/);
});

test("P-04: items and matches are managed explicitly", () => {
  const matched = acceptProductMatch(withItem(), input(2, POST), "Estimator", () => matchId, now);
  assert.throws(() => acceptProductMatch(matched, input(2, POST), "Estimator"), /already matched/);
  assert.throws(() => acceptProductMatch(withItem(), input(2, POST), "  "), /who checked/);
  assert.throws(() => removeRequestedItem(matched, itemId), /matched products first/);
  assert.equal(removeRequestedItem(removeProductMatch(matched, matchId), itemId).procurement?.items.length, 0);
  assert.throws(() => addRequestedItem(withItem(), { description: "fence post", quantity: "1", unit: "ea", attributes: {} }), /already exists/);
  assert.throws(() => addRequestedItem(base(), { description: "Post", quantity: "0", unit: "ea", attributes: {} }), /above zero/);
  // The pure check needs no library.
  assert.equal(checkProductMatch({ description: "x", unit: "m²", attributes: {} }, {}, "m2").ok, true);
});

test("P-13: an approved alternative keeps the original requirements, the reason and who approved it", () => {
  const library = approveAlternative(withItem(), { ...input(3, { ...POST, grade: "C350" }) }, { reason: "C450 out of stock for six weeks; engineer accepts C350 for a 1.8 m fence.", approvedBy: "Site engineer" },
    "Estimator", () => matchId, now, "In stock");
  const reread = parsePriceBookLibrary(JSON.stringify(library), "job-p04");
  const match = reread.procurement!.matches[0];
  assert.deepEqual(match.substitution, { original: POST, reason: "C450 out of stock for six weeks; engineer accepts C350 for a 1.8 m fence.", approvedBy: "Site engineer", approvedAt: now });
  assert.equal(match.offered.grade, "C350");
  assert.equal(match.leadTime, "In stock");
  assert.deepEqual(reread.procurement!.items[0].attributes, POST, "the item's own requirements are unchanged");
});

test("P-13: an alternative needs a reason and an approver, the same unit, and a real difference", () => {
  const library = withItem(), decision = { reason: "Accepted", approvedBy: "Engineer" };
  assert.throws(() => approveAlternative(library, input(3, { ...POST, grade: "C350" }), { ...decision, reason: " " }, "Estimator"), /why this alternative/);
  assert.throws(() => approveAlternative(library, input(3, { ...POST, grade: "C350" }), { ...decision, approvedBy: "" }, "Estimator"), /who approved/);
  assert.throws(() => approveAlternative(library, input(4, POST), decision, "Estimator"), /cannot be recorded as an alternative for Fence post\. Unit differs: requested ea, the rate is per m\. An alternative must be priced in the same unit\./);
  assert.throws(() => approveAlternative(library, input(2, POST), decision, "Estimator"), /cannot be recorded as an alternative for Fence post\. This product meets every requirement, so it is a match, not an alternative/);
  // An unstated requirement can be accepted as an alternative, and the record says so by keeping the requirement.
  const unstated = approveAlternative(library, input(2, { grade: "C450", size: "65x65x2.5" }), decision, "Estimator", () => matchId, now);
  assert.equal(unstated.procurement!.matches[0].substitution!.original.finish, "Galvanised");
});

test("P-13: a stored alternative whose original requirements or approval were altered is rejected on load", () => {
  const library = approveAlternative(withItem(), input(3, { ...POST, grade: "C350" }), { reason: "Accepted", approvedBy: "Engineer" }, "Estimator", () => matchId, now);
  const rewritten = JSON.parse(JSON.stringify(library));
  rewritten.procurement.matches[0].substitution.original.grade = "C350";
  assert.throws(() => priceBookLibrarySchema.parse(rewritten), /no longer records the item's original requirements/);
  const unapproved = JSON.parse(JSON.stringify(library));
  delete unapproved.procurement.matches[0].substitution;
  assert.throws(() => priceBookLibrarySchema.parse(unapproved), /does not meet it: Grade differs/);
  const nowExact = JSON.parse(JSON.stringify(library));
  nowExact.procurement.matches[0].offered.grade = "C450";
  assert.throws(() => priceBookLibrarySchema.parse(nowExact), /approved alternative for Fence post is not valid: This product meets every requirement/);
  const blank = JSON.parse(JSON.stringify(library));
  blank.procurement.matches[0].substitution.approvedBy = " ";
  assert.throws(() => priceBookLibrarySchema.parse(blank));
  // A plain match keeps its exact stored shape: no lead time or substitution fields unless given.
  const plain = acceptProductMatch(withItem(), input(2, POST), "Estimator", () => matchId, now);
  assert.deepEqual(Object.keys(plain.procurement!.matches[0]).sort(), ["bookId", "bookRevision", "id", "itemId", "matchedAt", "matchedBy", "offered", "sourceLine"]);
});
