import test from "node:test";
import assert from "node:assert/strict";
import { appendPriceBookRevision, emptyPriceBookLibrary, parsePriceBookLibrary, priceBookLibrarySchema, type PriceImport } from "./priceBooks.ts";
import { checkProductMatch, compareRfqOffers, formatMinor, lineAmountMinor, orderTotalMinor, type Rfq } from "./procurement.ts";
import { acceptProductMatch, addRequestedItem, addRfqOffer, approveAlternative, approvePurchaseOrder, cleanAttributes, createPurchaseOrder, issuePurchaseOrder, prepareRfq, previewProductMatch, purchaseOrderText, rejectAlternative, removeProductMatch, removePurchaseOrder, removeRequestedItem, removeRfqOffer, rfqText, setPurchaseOrderQuantities } from "./procurementActions.ts";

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

/** P-11 fixture: two requested items and an RFQ to three invented suppliers. */
const railId = "00000000-0000-4000-8000-0000000000c2", rfqId = "00000000-0000-4000-8000-0000000000e1";
const withRfq = () => {
  const items = addRequestedItem(withItem(), { description: "Fence rail", quantity: "40", unit: "ea", attributes: { size: "2.4 m", finish: "Galvanised" } }, () => railId, now);
  return prepareRfq(items, { reference: "RFQ-001", currency: "aud", taxBasis: "exclusive", dueDate: "2026-11-05", suppliers: ["Supplier A", "Supplier B", "Supplier C"], itemIds: [itemId, railId], preparedBy: "Estimator" }, () => rfqId, now);
};
let offerNo = 0;
const offer = (library: ReturnType<typeof withRfq>, supplier: string, post: { rate: string; grade?: string } | null, rail: string | null, exclusions: string[]) =>
  addRfqOffer(library, rfqId, { supplier, supplierReference: `${supplier} Q1`, exclusions, lines: [
    ...(post ? [{ itemId, rate: post.rate, offered: { ...POST, grade: post.grade ?? "C450" }, leadTime: "5 days" }] : []),
    ...(rail ? [{ itemId: railId, rate: rail, offered: { size: "2.4 m", finish: "Galvanised" } }] : []),
  ] }, () => `00000000-0000-4000-8000-0000000001${String(++offerNo).padStart(2, "0")}`, now);

test("P-11: an RFQ freezes its lines, and offers are compared over matched scope", () => {
  let library = withRfq();
  const rfq = library.procurement!.rfqs![0];
  assert.deepEqual(rfq.lines.map(l => [l.description, l.quantity, l.unit, l.attributes]), [["Fence post", "24", "ea", POST], ["Fence rail", "40", "ea", { size: "2.4 m", finish: "Galvanised" }]]);
  assert.equal(rfq.currency, "AUD");
  assert.match(rfqText(rfq), /^Request for quotation RFQ-001\nPrepared by Estimator on 2026-10-29\. Reply by 2026-11-05\./);
  assert.match(rfqText(rfq), /1\. Fence post: 24 ea\. Grade C450, Size 65x65x2\.5, Finish Galvanised\.\n2\. Fence rail: 40 ea\. Size 2\.4 m, Finish Galvanised\.$/);
  library = offer(library, "Supplier A", { rate: "48" }, "12.5", ["Delivery"]);
  library = offer(library, "Supplier B", { rate: "45" }, "13", ["delivery "]);
  library = offer(library, "Supplier C", { rate: "40" }, null, []);
  const reread = parsePriceBookLibrary(JSON.stringify(library), "job-p04");
  const result = compareRfqOffers(reread.procurement!.rfqs![0]);
  assert.deepEqual(result.offers.map(o => [o.supplier, o.matchedLines, o.fullScope, o.matchedTotalMinor]), [["Supplier A", 2, true, 165200n], ["Supplier B", 2, true, 160000n], ["Supplier C", 1, false, 96000n]]);
  assert.deepEqual(result.likeForLike, ["Supplier A", "Supplier B"]);
  assert.deepEqual(result.lowest, { supplier: "Supplier B", totalMinor: 160000n }, "the cheaper partial offer from C is never ranked lowest");
  assert.deepEqual(result.warnings, ["Supplier C covers 1 of 2 lines as asked, so it is not compared on price."]);
  assert.deepEqual(result.offers[2].lines.map(l => [l.status, l.problems]), [["matched", []], ["not-quoted", ["Not priced in this offer."]]]);
  // Later changes to the requested items do not change what was asked.
  const removed = removeRequestedItem(reread, railId);
  assert.equal(removed.procurement!.rfqs![0].lines.length, 2);
});

test("P-11: a different grade is not matched scope, and different exclusions are not like for like", () => {
  let library = offer(withRfq(), "Supplier A", { rate: "48" }, "12.5", ["Delivery"]);
  library = offer(library, "Supplier B", { rate: "30", grade: "C350" }, "12", ["Delivery"]);
  let result = compareRfqOffers(library.procurement!.rfqs![0]);
  assert.deepEqual(result.offers[1].lines[0], { itemId, description: "Fence post", status: "differs", amountMinor: 72000n, problems: ["Grade differs: requested C450, offered C350."], leadTime: "5 days" });
  assert.deepEqual(result.lowest, { supplier: "Supplier A", totalMinor: 165200n });
  library = removeRfqOffer(library, rfqId, library.procurement!.rfqs![0].offers[1].id);
  library = offer(library, "Supplier B", { rate: "45" }, "13", []);
  result = compareRfqOffers(library.procurement!.rfqs![0]);
  assert.equal(result.lowest, null);
  assert.deepEqual(result.likeForLike, []);
  assert.ok(result.warnings.includes("Full-scope offers state different exclusions, so they are not like for like. Price is compared only within one set of exclusions."));
});

test("P-11: offers are refused from suppliers not asked, twice from one supplier, or for items not asked; amounts round half up", () => {
  const library = offer(withRfq(), "Supplier A", { rate: "48" }, "12.5", []);
  assert.throws(() => offer(library, "Supplier Z", { rate: "1" }, null, []), /Supplier Z was not asked in RFQ-001/);
  assert.throws(() => offer(library, "supplier a", { rate: "1" }, null, []), /already holds an offer from supplier a/);
  const stray = JSON.parse(JSON.stringify(library));
  stray.procurement.rfqs[0].offers[0].lines[0].itemId = "00000000-0000-4000-8000-0000000000ff";
  assert.throws(() => priceBookLibrarySchema.parse(stray), /prices an item that RFQ-001 did not ask for/);
  assert.throws(() => prepareRfq(withRfq(), { reference: "rfq-001", currency: "AUD", taxBasis: "exclusive", dueDate: "2026-11-05", suppliers: ["A"], itemIds: [itemId], preparedBy: "E" }, undefined, now), /own identity and reference/);
  assert.throws(() => prepareRfq(withItem(), { reference: "RFQ-2", currency: "AUD", taxBasis: "exclusive", dueDate: "2026-10-01", suppliers: ["A"], itemIds: [itemId], preparedBy: "E" }, undefined, now), /already past/);
  assert.throws(() => prepareRfq(withItem(), { reference: "RFQ-2", currency: "AUD", taxBasis: "exclusive", dueDate: "2026-11-05", suppliers: ["A", "a"], itemIds: [itemId], preparedBy: "E" }, undefined, now), /names a supplier twice/);
  assert.equal(lineAmountMinor("0.125", "3"), 38n, "0.375 rounds half up to 0.38");
  assert.equal(lineAmountMinor("12.345678", "2.5"), 3086n, "30.864195 rounds to 30.86");
});

test("P-11/P-12: amounts are exact integer cents beyond Number's safe range, so totals and the lowest offer are right to the cent", () => {
  // Independent review 2026-10-29, finding 1: both inputs pass the schemas, and 999999999.99 x 90073 = 90,072,999,999,099.27 exactly.
  assert.equal(lineAmountMinor("999999999.99", "90073"), 9007299999909927n, "as a Number this was 9007299999909928, a cent high");
  const big = "00000000-0000-4000-8000-0000000000e1", sundry = "00000000-0000-4000-8000-0000000000e2";
  const line = (itemId: string, description: string, quantity: string) => ({ itemId, description, quantity, unit: "ea", attributes: {} });
  const quote = (id: string, supplier: string, sundryRate: string) => ({ id, supplier, supplierReference: `${supplier}-1`, receivedAt: now, exclusions: [],
    lines: [{ itemId: big, rate: "999999999.99", offered: {} }, { itemId: sundry, rate: sundryRate, offered: {} }] });
  const rfq: Rfq = { id: "00000000-0000-4000-8000-0000000000e0", reference: "RFQ-BIG", currency: "AUD", taxBasis: "exclusive", dueDate: "2026-11-05",
    suppliers: ["Supplier A", "Supplier B"], lines: [line(big, "Bulk item", "90073"), line(sundry, "Sundry", "1")], preparedAt: now, preparedBy: "Estimator",
    offers: [quote("00000000-0000-4000-8000-0000000000e3", "Supplier B", "0.05"), quote("00000000-0000-4000-8000-0000000000e4", "Supplier A", "0.03")] };
  const result = compareRfqOffers(rfq);
  assert.deepEqual(result.offers.map(o => [o.supplier, o.matchedTotalMinor]), [["Supplier B", 9007299999909932n], ["Supplier A", 9007299999909930n]]);
  assert.deepEqual(result.lowest, { supplier: "Supplier A", totalMinor: 9007299999909930n },
    "A is two cents cheaper; as Numbers both totals were 9007299999909932, and B, listed first, was named lowest");
  const order = { lines: [{ itemId: big, description: "Bulk item", quantity: "90073", unit: "ea", rate: "999999999.99" }, { itemId: sundry, description: "Sundry", quantity: "1", unit: "ea", rate: "0.03" }] };
  assert.equal(orderTotalMinor(order), 9007299999909930n);
  assert.equal(formatMinor(9007299999909930n), "90,072,999,999,099.30");
  assert.equal(formatMinor(9007299999909930n, false), "90072999999099.30");
  assert.deepEqual([formatMinor(5n), formatMinor(160000n), formatMinor(0n)], ["0.05", "1,600.00", "0.00"]);
});

test("P-11: a blank rate is a line not priced, and a stored offer from a supplier not asked is rejected on load", () => {
  const library = addRfqOffer(withRfq(), rfqId, { supplier: "Supplier A", supplierReference: "A-7", exclusions: [], lines: [
    { itemId, rate: "48", offered: POST }, { itemId: railId, rate: "  ", offered: {} }] }, () => "00000000-0000-4000-8000-000000000201", now);
  assert.deepEqual(library.procurement!.rfqs![0].offers[0].lines.map(l => l.itemId), [itemId]);
  assert.equal(compareRfqOffers(library.procurement!.rfqs![0]).offers[0].lines[1].status, "not-quoted");
  const stranger = JSON.parse(JSON.stringify(library));
  stranger.procurement.rfqs[0].offers[0].supplier = "Supplier Z";
  assert.throws(() => priceBookLibrarySchema.parse(stranger), /Supplier Z was not asked in RFQ-001/);
});

/** P-12 fixture: RFQ-001 with offers from A (both lines), B (both lines) and C (post as C350, rail). */
const orderId = "00000000-0000-4000-8000-0000000000f1", order2Id = "00000000-0000-4000-8000-0000000000f2";
const offers = () => {
  let library = offer(withRfq(), "Supplier A", { rate: "48" }, "12.5", []);
  library = offer(library, "Supplier B", { rate: "45" }, "13", []);
  return offer(library, "Supplier C", { rate: "30", grade: "C350" }, "11", []);
};
const offerId = (library: ReturnType<typeof offers>, supplier: string) => library.procurement!.rfqs![0].offers.find(o => o.supplier === supplier)!.id;
const draft = (library: ReturnType<typeof offers>, supplier = "Supplier B", post = "24", rail = "40", id = orderId, number = "PO-001") =>
  createPurchaseOrder(library, { number, rfqId, offerId: offerId(library, supplier), createdBy: "Estimator", lines: [{ itemId, quantity: post }, { itemId: railId, quantity: rail }] }, () => id, now);

test("P-12: an order takes the offer's rates, is approved as it stands, and only then issued", () => {
  let library = draft(offers());
  let order = library.procurement!.orders![0];
  assert.deepEqual(order.lines.map(l => [l.description, l.quantity, l.unit, l.rate]), [["Fence post", "24", "ea", "45"], ["Fence rail", "40", "ea", "13"]]);
  assert.equal(orderTotalMinor(order), 160000n);
  assert.throws(() => issuePurchaseOrder(library, orderId, "Buyer"), /Approve PO-001 before issuing it\. Only approved quantities and rates are issued\./);
  library = approvePurchaseOrder(library, orderId, "Project manager", now);
  library = issuePurchaseOrder(library, orderId, "Buyer", now);
  const reread = parsePriceBookLibrary(JSON.stringify(library), "job-p04");
  order = reread.procurement!.orders![0];
  assert.deepEqual([order.approval?.approvedBy, order.issue?.issuedBy], ["Project manager", "Buyer"]);
  assert.deepEqual(order.approval?.lines, order.lines);
  assert.match(purchaseOrderText(order, "AUD"), /^Purchase order PO-001 to Supplier B\nIssued by Buyer on 2026-10-29; approved by Project manager\.\n\n1\. Fence post: 24 ea at 45 = AUD 1080\.00\n2\. Fence rail: 40 ea at 13 = AUD 520\.00\nTotal AUD 1600\.00$/);
  assert.throws(() => setPurchaseOrderQuantities(reread, orderId, { [railId]: "10" }), /issued and cannot be changed/);
  assert.throws(() => removePurchaseOrder(reread, orderId), /kept as issued/);
});

test("P-12: changing a quantity withdraws the approval, and a stored order whose lines left its approval is rejected", () => {
  let library = approvePurchaseOrder(draft(offers()), orderId, "Project manager", now);
  library = setPurchaseOrderQuantities(library, orderId, { [railId]: "30" });
  assert.equal(library.procurement!.orders![0].approval, undefined);
  assert.throws(() => issuePurchaseOrder(library, orderId, "Buyer"), /Approve PO-001 before issuing it/);
  const tampered = JSON.parse(JSON.stringify(approvePurchaseOrder(library, orderId, "Project manager", now)));
  tampered.procurement.orders[0].lines[1].quantity = "35";
  assert.throws(() => priceBookLibrarySchema.parse(tampered), /PO-001: the approval does not cover the order's current lines/);
  const rated = JSON.parse(JSON.stringify(library));
  rated.procurement.orders[0].lines[0].rate = "40";
  assert.throws(() => priceBookLibrarySchema.parse(rated), /the order rate 40 is not the offered rate 45/);
  const unapproved = JSON.parse(JSON.stringify(library));
  unapproved.procurement.orders[0].issue = { issuedBy: "Buyer", issuedAt: now };
  assert.throws(() => priceBookLibrarySchema.parse(unapproved), /PO-001 is issued without an approval/);
});

test("P-12: quantities cannot exceed what is still to order, and a product that differs cannot be ordered", () => {
  assert.throws(() => draft(offers(), "Supplier B", "25"), /Fence post: 25 ea is more than the 24 ea still to order of the 24 asked/);
  let library = approvePurchaseOrder(draft(offers(), "Supplier B", "20", "40"), orderId, "Project manager", now);
  assert.throws(() => draft(library, "Supplier A", "5", "", order2Id, "PO-002"), /Fence post: 5 ea is more than the 4 ea still to order of the 24 asked/);
  library = draft(library, "Supplier A", "4", "", order2Id, "PO-002");
  assert.deepEqual(library.procurement!.orders![1].lines.map(l => [l.description, l.quantity, l.rate]), [["Fence post", "4", "48"]]);
  // Two drafts may each ask for the full quantity, but only one can be approved.
  let race = draft(draft(offers(), "Supplier B", "24", "", orderId, "PO-001"), "Supplier A", "24", "", order2Id, "PO-002");
  race = approvePurchaseOrder(race, orderId, "Project manager", now);
  assert.throws(() => approvePurchaseOrder(race, order2Id, "Project manager", now), /24 ea is more than the 0 ea still to order/);
  assert.throws(() => draft(offers(), "Supplier C", "24", ""), /Fence post: the offered product does not meet the request, so it cannot be ordered\./);
  assert.throws(() => draft(library, "Supplier B", "1", "", "00000000-0000-4000-8000-0000000000f3", "po-001"), /own identity and number/);
  assert.throws(() => approvePurchaseOrder(draft(offers()), orderId, " "), /who approved/);
  assert.throws(() => removeRfqOffer(draft(offers()), rfqId, offerId(offers(), "Supplier B")), /offer no longer exists/);
});

test("P-13 -> P-12: approved alternatives carry original spec and decision into purchase orders, and rejected/removed alternatives are logged", () => {
  const c350 = { ...POST, grade: "C350" };
  let library = offers();
  // Supplier C offers C350 for the C450 post. Without an approved alternative, ordering is refused.
  assert.throws(() => draft(library, "Supplier C", "24", ""), /does not meet the request, so it cannot be ordered/);

  // Log a rejected alternative first (no match created; decision retained in alternativeDecisions).
  const rejectId = "00000000-0000-4000-8000-0000000000e1";
  library = rejectAlternative(library, { itemId, bookId, bookRevision: 1, sourceLine: 3, offered: c350 }, { reason: "Wind zone requires C450", decidedBy: "Structural engineer" }, () => rejectId, now);
  assert.equal(library.procurement!.matches.length, 0);
  assert.equal(library.procurement!.alternativeDecisions!.length, 1);
  assert.deepEqual(
    [library.procurement!.alternativeDecisions![0].outcome, library.procurement!.alternativeDecisions![0].original.grade, library.procurement!.alternativeDecisions![0].offered.grade],
    ["rejected", "C450", "C350"],
  );

  // Approve C350 as an alternative, then carry it explicitly into a purchase order from Supplier C's offer.
  library = approveAlternative(library, { itemId, bookId, bookRevision: 1, sourceLine: 3, offered: c350 }, { reason: "Engineer approved C350 for sheltered boundary", approvedBy: "Chief engineer" }, "Estimator", () => matchId, now, "3 days");
  library = createPurchaseOrder(library, {
    number: "PO-ALT-1",
    rfqId,
    offerId: offerId(library, "Supplier C"),
    createdBy: "Estimator",
    lines: [{ itemId, quantity: "24", substitutionMatchId: matchId }],
  }, () => orderId, now);
  library = approvePurchaseOrder(library, orderId, "Project manager", now);
  library = issuePurchaseOrder(library, orderId, "Buyer", now);

  const reloaded = parsePriceBookLibrary(JSON.stringify(library), "job-p04");
  const po = reloaded.procurement!.orders![0];
  assert.equal(po.lines[0].substitution?.matchId, matchId);
  assert.equal(po.lines[0].substitution?.original.grade, "C450");
  assert.equal(po.lines[0].substitution?.offered.grade, "C350");
  assert.equal(po.lines[0].substitution?.approvedBy, "Chief engineer");
  const printed = purchaseOrderText(po, "AUD");
  assert.match(printed, /Approved alternative by Chief engineer: requested Grade C450.*supplied Grade C350.*sheltered boundary/);

  // Referenced approved alternative cannot be deleted while an order cites it.
  assert.throws(() => removeProductMatch(reloaded, matchId), /referenced by a purchase order/);

  // Removing an unreferenced approved alternative with a reason appends a "removed" decision entry.
  let unreferenced = approveAlternative(offers(), { itemId, bookId, bookRevision: 1, sourceLine: 3, offered: c350 }, { reason: "Temporary substitute", approvedBy: "Engineer" }, "Estimator", () => matchId, now);
  const removedLogId = "00000000-0000-4000-8000-0000000000e2";
  unreferenced = removeProductMatch(unreferenced, matchId, { reason: "C450 back in stock", removedBy: "Buyer" }, () => removedLogId, now);
  assert.equal(unreferenced.procurement!.matches.length, 0);
  assert.equal(unreferenced.procurement!.alternativeDecisions!.length, 1);
  assert.deepEqual([unreferenced.procurement!.alternativeDecisions![0].outcome, unreferenced.procurement!.alternativeDecisions![0].matchId], ["removed", matchId]);
});
