import test from "node:test";
import assert from "node:assert/strict";
import { emptyPriceBookLibrary, parsePriceBookLibrary, persistPriceBooks, pricedWorksheetTotals, readPriceBooks, resolvePricedLine } from "./priceBooks.ts";
import { addTypedPricedLine } from "./typedRate.ts";
import { buildQuoteDraft, issueQuote } from "./quotePdf.ts";
import { formatQuantity, linkFor, missingTakeoffSentence, modelWallOffers, staleQuoteProblem, staleTakeoffLines, takeoffLineState, takeoffQuantityOffers, unlinkTakeoffLine, updateLineFromTakeoff, wallRunLengthMm, withModelWallOffers, type TakeoffQuantityOffer } from "./takeoffQuantities.ts";
import type { ItemTotal, TakeoffMeasurement, TakeoffTotals } from "../takeoffItems.ts";

const ids = () => { let n = 0; return () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}` as ReturnType<typeof crypto.randomUUID>; };
const opts = () => ({ today: "2026-10-26", now: "2026-10-26T01:00:00.000Z", makeId: ids() });
const item = (id: string, name: string, kind: "length" | "area" | "count", quantity: number, wastePercent = 0, orderQuantity = quantity, extra: Partial<ItemTotal> = {}): ItemTotal => ({
  item: { id, name, kind, wastePercent, note: "" }, unit: kind === "length" ? "m" : kind === "area" ? "m²" : "ea", quantity, orderQuantity, bySheet: [], measurements: 1, uncounted: 0,
  overlapHeld: 0, overlapHeldQuantity: 0, overlapExcluded: 0, overlapExcludedQuantity: 0, countedMeasurements: 1, ...extra });
const totals = (...items: ItemTotal[]): TakeoffTotals => ({ items, unassigned: [], uncounted: [], overlapPairs: [], overlapIssues: [] });
const offer = (itemId: string, label: string, unit: "m" | "m2" | "each", quantity: string): TakeoffQuantityOffer => ({ itemId, label, unit, quantity, basis: "as measured" });

test("a takeoff item is offered as a quantity in the unit a rate is written in, without float noise, and only when something is counted", () => {
  const offers = takeoffQuantityOffers(totals(
    item("w", "Walls", "length", 22.130000000001),
    item("f", "Pool fence", "length", 36, 5, 37.8),
    item("g", "Gates", "count", 2, 0, 2),
    item("a", "Floor", "area", 22.62),
    item("e", "Nothing counted", "length", 0),
  ));
  assert.deepEqual(offers.map(o => [o.itemId, o.label, o.unit, o.quantity]), [["w", "Walls", "m", "22.13"], ["f", "Pool fence", "m", "37.8"], ["g", "Gates", "each", "2"], ["a", "Floor", "m2", "22.62"]]);
  assert.equal(offers[0].basis, "as measured");
  assert.equal(offers[1].basis, "measured 36 plus 5% allowance");
  assert.equal(formatQuantity(0.1 + 0.2), "0.3");
  assert.equal(formatQuantity(1234567.8916), "1234567.89");
  assert.equal(formatQuantity(37.999), "38", "a run measured 37.999 m is the 38.00 m the takeoff shows");
  assert.equal(formatQuantity(39.9), "39.9");
  assert.equal(formatQuantity(2.4, "each"), "2");
});

test("an item with measurements not countable yet says so, so the person knows the figure is partial", () => {
  const [partial] = takeoffQuantityOffers(totals(item("w", "Walls", "length", 10, 0, 10, { uncounted: 1 })));
  assert.match(partial.basis, /1 not countable yet/);
});

// Chief's decision (2026-10-30, after T-08): a quote must never carry a quantity the takeoff itself withholds. An item with any
// measurement held for overlap review is not offered for pricing until the review is done; a line already priced from it reads as
// missing and names the hold, and the quote refuses to issue, naming the item and the hold.
test("held for overlap review: the item is not offered for pricing until the review is done", () => {
  const held = takeoffQuantityOffers(totals(item("w", "Walls", "length", 10, 0, 10, { overlapHeld: 2, overlapHeldQuantity: 9 }), item("g", "Gates", "count", 2)));
  assert.deepEqual(held.map(o => o.itemId), ["g"], "only the item with nothing held is offered");
  assert.equal(linkFor(held.find(o => o.itemId === "w"), "10"), undefined, "nothing to link a line to");
  const reviewed = takeoffQuantityOffers(totals(item("w", "Walls", "length", 19, 0, 19, { overlapExcluded: 1, overlapExcludedQuantity: 3 }), item("g", "Gates", "count", 2)));
  assert.deepEqual(reviewed.map(o => [o.itemId, o.quantity]), [["w", "19"], ["g", "2"]], "once reviewed, the item is offered again at its counted quantity");
});

test("held for overlap review: a line priced from the item reads missing and names the hold, also with the 3D model's offers added", async () => {
  const library = await linkedLibrary();
  const offers = takeoffQuantityOffers(totals(item("w", "Walls", "length", 10, 0, 10, { overlapHeld: 2, overlapHeldQuantity: 9 }), item("g", "Gates", "count", 2)));
  const link = library.worksheet[0].takeoff;
  assert.deepEqual(takeoffLineState(link, offers), { state: "missing", label: "Walls", held: 2 });
  assert.deepEqual(takeoffLineState(link, withModelWallOffers(offers, wallModel("4000 mm wall"))), { state: "missing", label: "Walls", held: 2 }, "the hold is kept when the panel adds the model's offers");
  assert.equal(missingTakeoffSentence(link!, { state: "missing", label: "Walls", held: 2 }),
    "The takeoff withholds Walls: 2 measurements are held for overlap review. Review them in Takeoff; until then this item cannot be priced from the takeoff.");
  assert.equal(missingTakeoffSentence(link!, { state: "missing", label: "Walls", held: 1 }),
    "The takeoff withholds Walls: 1 measurement is held for overlap review. Review it in Takeoff; until then this item cannot be priced from the takeoff.");
  assert.equal(missingTakeoffSentence(link!, { state: "missing", label: "Walls" }), "The takeoff has no counted quantity for Walls any more.", "an item that has gone reads as before");
  assert.equal(missingTakeoffSentence({ itemId: "measurement:run:r1", label: "Run 01", unit: "m", quantity: "5" }, { state: "missing", label: "Run 01" }), "The takeoff no longer lists Run 01 on its own (it may now be inside an item).");
  assert.throws(() => updateLineFromTakeoff(library, library.worksheet[0].id, offers), /Walls has 2 measurements held for overlap review in the takeoff, so there is no quantity to update to until they are reviewed/);
});

test("held for overlap review: the quote refuses to issue, naming the item and the hold", async () => {
  const library = await linkedLibrary();
  const offers = takeoffQuantityOffers(totals(item("w", "Walls", "length", 10, 0, 10, { overlapHeld: 2, overlapHeldQuantity: 9 }), item("g", "Gates", "count", 2)));
  const sentence = "The takeoff withholds Walls: 2 measurements are held for overlap review, and a quote cannot carry a quantity the takeoff withholds. Review them in Takeoff, then update the priced line and prepare the quote.";
  assert.equal(staleQuoteProblem(library, offers), sentence);
  const details = { from: "Synthetic Builder", customer: "Synthetic Client", siteAddress: "", reference: "Q-1", validDays: 30, notes: "" };
  assert.throws(() => buildQuoteDraft(library, details, null, new Date(2026, 9, 26, 9, 0), offers), (error: Error) => error.message.includes(sentence));
  assert.throws(() => issueQuote(library, details, null, new Date(2026, 9, 26, 9, 0), undefined, undefined, offers), (error: Error) => error.message.includes(sentence));
  // A held item and another line that moved: both are named, each with its own sentence.
  const both = takeoffQuantityOffers(totals(item("w", "Walls", "length", 10, 0, 10, { overlapHeld: 2 }), item("g", "Gates", "count", 3)));
  assert.equal(staleQuoteProblem(library, both), `${sentence} The takeoff changed after this line was priced (Gates). Open Estimate > Priced worksheet and update it to the takeoff quantity, then prepare the quote.`);
  // Once reviewed, the line follows the counted quantity again and the quote can be made after the update.
  const reviewed = takeoffQuantityOffers(totals(item("w", "Walls", "length", 22.13), item("g", "Gates", "count", 2)));
  assert.equal(staleQuoteProblem(library, reviewed), null);
});

test("a line is current while the takeoff still reads its quantity, changed when it moves, missing when the item goes", () => {
  const link = { itemId: "w", label: "Walls", unit: "m", quantity: "22.13" };
  assert.equal(takeoffLineState(undefined, [offer("w", "Walls", "m", "22.13")]), null, "a line with no link has no state");
  assert.deepEqual(takeoffLineState(link, [offer("w", "Walls", "m", "22.13")]), { state: "current" });
  assert.deepEqual(takeoffLineState(link, [offer("w", "Walls", "m", "22.130000")]), { state: "current" }, "the same number written another way is the same");
  assert.deepEqual(takeoffLineState(link, [offer("w", "Walls", "m", "38.99")]), { state: "changed", label: "Walls", unit: "m", was: "22.13", now: "38.99" });
  assert.deepEqual(takeoffLineState(link, [offer("w", "Walls", "m2", "22.13")]), { state: "changed", label: "Walls", unit: "m2", was: "22.13", now: "22.13" }, "another unit is a change even at the same number");
  assert.deepEqual(takeoffLineState(link, [offer("x", "Other", "m", "5")]), { state: "missing", label: "Walls" });
  assert.deepEqual(takeoffLineState(link, []), { state: "missing", label: "Walls" });
});

async function linkedLibrary() {
  const o = opts();
  const first = await addTypedPricedLine(emptyPriceBookLibrary("job"), { description: "Walls", unit: "m", rate: "85", quantity: "22.13", takeoff: { itemId: "w", label: "Walls", unit: "m", quantity: "22.13" } }, o);
  const second = await addTypedPricedLine(first.library, { description: "Gates", unit: "each", rate: "590", quantity: "2", takeoff: { itemId: "g", label: "Gates", unit: "each", quantity: "2" } }, o);
  const third = await addTypedPricedLine(second.library, { description: "Lining", unit: "m2", rate: "50", quantity: "4" }, o);
  return third.library;
}

test("a typed line made from a takeoff item remembers it, a typed line does not, and an old library without links still opens", async () => {
  const library = await linkedLibrary();
  assert.deepEqual(library.worksheet.map(line => line.takeoff?.itemId ?? null), ["w", "g", null]);
  const reopened = parsePriceBookLibrary(JSON.stringify(library), "job");
  assert.deepEqual(reopened.worksheet[0].takeoff, { itemId: "w", label: "Walls", unit: "m", quantity: "22.13" });
  const old = JSON.parse(JSON.stringify(library)); for (const line of old.worksheet) delete line.takeoff;
  assert.equal(parsePriceBookLibrary(JSON.stringify(old), "job").worksheet.length, 3);
});

test("the lines whose takeoff moved are found, and the quote is refused with a sentence that names them", async () => {
  const library = await linkedLibrary();
  const current = [offer("w", "Walls", "m", "22.13"), offer("g", "Gates", "each", "2")];
  const moved = [offer("w", "Walls", "m", "38.99"), offer("g", "Gates", "each", "2")];
  assert.deepEqual(staleTakeoffLines(library, current), []);
  assert.deepEqual(staleTakeoffLines(library, moved).map(s => [s.state.state, s.state.label]), [["changed", "Walls"]]);
  assert.equal(staleQuoteProblem(library, current), null);
  assert.equal(staleQuoteProblem(library, null), null, "no takeoff to compare with: nothing to refuse");
  assert.match(staleQuoteProblem(library, moved) ?? "", /The takeoff changed after this line was priced \(Walls\)\. Open Estimate > Priced worksheet and update it to the takeoff quantity, then prepare the quote\./);
  assert.match(staleQuoteProblem(library, [])!, /after these lines were priced \(Walls, Gates\)/);
  const details = { from: "Synthetic Builder", customer: "Synthetic Client", siteAddress: "", reference: "Q-1", validDays: 30, notes: "" };
  assert.doesNotThrow(() => buildQuoteDraft(library, details, null, new Date(2026, 9, 26, 9, 0), current));
  assert.doesNotThrow(() => buildQuoteDraft(library, details, null, new Date(2026, 9, 26, 9, 0)));
  assert.throws(() => buildQuoteDraft(library, details, null, new Date(2026, 9, 26, 9, 0), moved), /The takeoff changed after this line was priced \(Walls\)/);
  assert.throws(() => issueQuote(library, details, null, new Date(2026, 9, 26, 9, 0), undefined, undefined, moved), /The takeoff changed after this line was priced \(Walls\)/);
});

test("updating a line to the takeoff changes its quantity and amount at its own rate, in one library revision, and touches nothing else", async () => {
  const library = await linkedLibrary();
  const moved = [offer("w", "Walls", "m", "38.99"), offer("g", "Gates", "each", "2")];
  const updated = updateLineFromTakeoff(library, library.worksheet[0].id, moved);
  assert.equal(updated.revision, library.revision + 1);
  assert.equal(updated.worksheet[0].quantity, "38.99");
  assert.deepEqual(updated.worksheet[0].takeoff, { itemId: "w", label: "Walls", unit: "m", quantity: "38.99" });
  assert.equal(resolvePricedLine(updated, updated.worksheet[0]).amount, "3314.15"); // 38.99 x 85
  assert.deepEqual(updated.worksheet.slice(1), library.worksheet.slice(1));
  assert.deepEqual(staleTakeoffLines(updated, moved), []);
  // 3314.15 + 2 x 590 = 1180.00 + 4 x 50 = 200.00
  assert.equal(pricedWorksheetTotals(updated)[0].amount, "4694.15");
  assert.throws(() => updateLineFromTakeoff(library, library.worksheet[0].id, []), /no longer has a counted quantity for Walls, so there is nothing to update to/);
  assert.throws(() => updateLineFromTakeoff(library, library.worksheet[2].id, moved), /not linked to a takeoff item/);
});

test("unlinking keeps the quantity as typed and ends the warnings for that line", async () => {
  const library = await linkedLibrary();
  const unlinked = unlinkTakeoffLine(library, library.worksheet[0].id);
  assert.equal(unlinked.revision, library.revision + 1);
  assert.equal(unlinked.worksheet[0].quantity, "22.13");
  assert.equal(unlinked.worksheet[0].takeoff, undefined);
  assert.deepEqual(staleTakeoffLines(unlinked, []).map(s => s.state.label), ["Gates"], "only the still-linked line is stale");
  assert.throws(() => unlinkTakeoffLine(library, library.worksheet[2].id), /not linked/);
});

test("a link is recorded only when the quantity is the takeoff's own; a figure the person typed over it is theirs", () => {
  const walls = offer("w", "Walls", "m", "22.13");
  assert.deepEqual(linkFor(walls, "22.13"), { itemId: "w", label: "Walls", unit: "m", quantity: "22.13" });
  assert.deepEqual(linkFor(walls, "22.130"), { itemId: "w", label: "Walls", unit: "m", quantity: "22.13" });
  assert.equal(linkFor(walls, "23"), undefined);
  assert.equal(linkFor(undefined, "22.13"), undefined);
});

test("link, update and unlink each save as exactly one library revision, through the same lock and check as every other change", async () => {
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
  let session = readPriceBooks(storage, "job");
  const o = opts();
  const added = await addTypedPricedLine(session.value, { description: "Walls", unit: "m", rate: "85", quantity: "22.13", takeoff: { itemId: "w", label: "Walls", unit: "m", quantity: "22.13" } }, o);
  session = persistPriceBooks(storage, session, added.library);
  const moved = [offer("w", "Walls", "m", "38.99")];
  session = persistPriceBooks(storage, session, updateLineFromTakeoff(session.value, session.value.worksheet[0].id, moved));
  session = persistPriceBooks(storage, session, unlinkTakeoffLine(session.value, session.value.worksheet[0].id));
  assert.equal(session.value.revision, 3);
  const reread = readPriceBooks(storage, "job").value;
  assert.equal(reread.worksheet[0].quantity, "38.99");
  assert.equal(reread.worksheet[0].takeoff, undefined);
});

const measured = (entityType: "run" | "gate", entityId: string, label: string, unit: "m" | "ea", quantity: number | null): TakeoffMeasurement => ({ entityType, entityId, label, sheet: 1, kind: unit === "m" ? "length" : "count", unit, quantity, reason: quantity === null ? "The sheet is not calibrated." : null, itemId: null });

test("a traced measurement that is in no item is offered on its own, so a builder who only traced a run can price it (walk 45 L2)", () => {
  const offers = takeoffQuantityOffers({ ...totals(item("w", "Walls", "length", 10)), unassigned: [measured("run", "run-1", "Run 01", "m", 22.35), measured("gate", "g1", "Gate 01", "ea", 1), measured("run", "run-2", "Run 02", "m", null), measured("run", "run-3", "Run 03", "m", 0)] });
  assert.deepEqual(offers.map(o => [o.itemId, o.label, o.unit, o.quantity]), [["w", "Walls", "m", "10"], ["measurement:run:run-1", "Run 01", "m", "22.35"], ["measurement:gate:g1", "Gate 01", "each", "1"]],
    "items first, then the counted measurements in no item; one that cannot be counted yet, or counts nothing, is not offered");
  assert.equal(offers[1].basis, "measured, not in a takeoff item yet");
});

test("a line priced from a lone measurement follows it, and says so when the measurement has gone into an item", async () => {
  const o = opts();
  const added = await addTypedPricedLine(emptyPriceBookLibrary("job"), { description: "Run 01", unit: "m", rate: "85", quantity: "22.35", takeoff: { itemId: "measurement:run:run-1", label: "Run 01", unit: "m", quantity: "22.35" } }, o);
  const offered = takeoffQuantityOffers({ ...totals(), unassigned: [measured("run", "run-1", "Run 01", "m", 22.35)] });
  assert.deepEqual(staleTakeoffLines(added.library, offered), []);
  assert.equal(resolvePricedLine(added.library, added.library.worksheet[0]).amount, "1899.75"); // 22.35 x 85
  const lengthened = takeoffQuantityOffers({ ...totals(), unassigned: [measured("run", "run-1", "Run 01", "m", 25)] });
  assert.deepEqual(staleTakeoffLines(added.library, lengthened).map(s => [s.state.state, s.state.label]), [["changed", "Run 01"]]);
  // Put into an item, the measurement is no longer offered on its own: the line says that, not that it counts nothing.
  const inItem = takeoffQuantityOffers(totals(item("f", "Fence", "length", 22.35)));
  assert.deepEqual(takeoffLineState(added.library.worksheet[0].takeoff, inItem), { state: "missing", label: "Run 01" });
  assert.throws(() => updateLineFromTakeoff(added.library, added.library.worksheet[0].id, inItem), /no longer has a counted quantity for Run 01 on its own \(it may now be inside an item\)/);
});

const part = (type: string, label: string) => ({ type, label });
const wallModel = (...labels: string[]) => ({ kind: "plan-trace", parts: [...labels.map(label => part("wall", label)), part("window", "1200 mm window"), part("roof", "Estimated hip roof")] });

test("the wall runs of the automatic-trace 3D model are offered as one quantity in metres (walk 37 L1)", () => {
  assert.equal(wallRunLengthMm("16933 mm wall"), 16933);
  assert.equal(wallRunLengthMm("2822.5 mm wall"), 2822.5);
  for (const label of ["wall", "0 mm wall", "-5 mm wall", "12 mm walls", "1e3 mm wall", "Estimated hip roof", ""]) assert.equal(wallRunLengthMm(label), null, label);
  // 4000 + 3000 + 2800 = 9800 mm = 9.8 m; the window and the roof are not walls.
  const [offer] = modelWallOffers(wallModel("4000 mm wall", "3000 mm wall", "2800 mm wall"));
  assert.deepEqual([offer.itemId, offer.label, offer.unit, offer.quantity], ["model:walls", "Walls (3D model)", "m", "9.8"]);
  assert.match(offer.basis, /^3 wall runs read from the automatic trace; run lengths only, no height, thickness, openings or allowance$/);
  assert.equal(modelWallOffers(wallModel("12934.4 mm wall"))[0].quantity, "12.93", "the takeoff's two decimals");
  assert.match(modelWallOffers(wallModel("5000 mm wall"))[0].basis, /^1 wall run read/);
});

test("a wall run with no length is named and left out, and no model, another kind of model or no walls offers nothing", () => {
  const model = wallModel("4000 mm wall", "wall of unknown length");
  const [offer] = modelWallOffers(model);
  assert.equal(offer.quantity, "4");
  assert.match(offer.basis, /1 wall run read from the automatic trace.*; 1 without a length left out$/);
  assert.deepEqual(modelWallOffers(null), []);
  assert.deepEqual(modelWallOffers(undefined), []);
  assert.deepEqual(modelWallOffers({ ...wallModel("4000 mm wall"), kind: "framing" }), [], "only the automatic trace carries wall runs");
  assert.deepEqual(modelWallOffers({ ...wallModel("4000 mm wall"), kind: "components" }), []);
  assert.deepEqual(modelWallOffers({ kind: "plan-trace", parts: [part("roof", "Estimated hip roof")] }), []);
  assert.deepEqual(modelWallOffers(wallModel("wall of unknown length")), [], "nothing countable");
});

test("a line priced from the 3D model's walls follows it, is updated when the model is re-read, and is not refused while the model is simply not open", async () => {
  const o = opts();
  const [walls] = modelWallOffers(wallModel("4000 mm wall", "3000 mm wall", "2800 mm wall"));
  const added = await addTypedPricedLine(emptyPriceBookLibrary("job"), { description: "Walls", unit: "m", rate: "85", quantity: walls.quantity, takeoff: linkFor(walls, walls.quantity) }, o);
  assert.equal(added.library.worksheet[0].takeoff?.itemId, "model:walls");
  assert.equal(resolvePricedLine(added.library, added.library.worksheet[0]).amount, "833.00"); // 9.8 x 85
  const same = [walls], line = added.library.worksheet[0];
  assert.deepEqual(takeoffLineState(line.takeoff, same), { state: "current" });
  // Re-traced with a longer wall: 4000 + 3000 + 3600 = 10600 mm.
  const [longer] = modelWallOffers(wallModel("4000 mm wall", "3000 mm wall", "3600 mm wall"));
  assert.deepEqual(takeoffLineState(line.takeoff, [longer]), { state: "changed", label: "Walls (3D model)", unit: "m", was: "9.8", now: "10.6" });
  const details = { from: "Synthetic Builder", customer: "Synthetic Client", siteAddress: "", reference: "Q-1", validDays: 30, notes: "" };
  assert.throws(() => buildQuoteDraft(added.library, details, null, new Date(2026, 9, 26, 9, 0), [longer]), /The 3D model changed after this line was priced \(Walls \(3D model\)\)\. Open Estimate > Priced worksheet and update it to the 3D model quantity, then prepare the quote\./);
  const updated = updateLineFromTakeoff(added.library, line.id, [longer]);
  assert.equal(updated.worksheet[0].quantity, "10.6");
  assert.equal(resolvePricedLine(updated, updated.worksheet[0]).amount, "901.00"); // 10.6 x 85
  assert.equal(updated.revision, added.library.revision + 1);
  // The model not being open is not a change: nothing to check against, so the line is "unchecked", no quote is refused, and there is nothing to update to.
  assert.deepEqual(takeoffLineState(line.takeoff, []), { state: "unchecked", label: "Walls (3D model)" });
  assert.deepEqual(staleTakeoffLines(added.library, []), []);
  assert.equal(staleQuoteProblem(added.library, []), null);
  assert.doesNotThrow(() => buildQuoteDraft(added.library, details, null, new Date(2026, 9, 26, 9, 0), []));
  assert.throws(() => updateLineFromTakeoff(added.library, line.id, []), /The 3D model is not open for this drawing, so there is no wall length to update to/);
  // A line from an ordinary takeoff item that has gone is still "missing" and still refuses the quote.
  assert.deepEqual(takeoffLineState({ itemId: "w", label: "Walls", unit: "m", quantity: "22.13" }, []), { state: "missing", label: "Walls" });
});
