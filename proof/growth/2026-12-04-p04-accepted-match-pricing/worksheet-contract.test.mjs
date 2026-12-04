import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  addPricedLine, appendPriceBookRevision, parsePriceBookLibrary, persistPriceBooks, priceBookKey,
  pricedWorksheetTotals, readPriceBooks, removePricedLine, resolvePricedLine,
} from "../../../src/studio/pricing/priceBooks.ts";
import {
  applyPriceBookPlan, applyPriceBookRemoval, planPriceBookApply, planPriceBookRemoval,
  undoPriceBookApply, undoPriceBookRemoval,
} from "../../../src/studio/pricing/priceBookApply.ts";
import { copyPriceBooksToDuplicate } from "../../../src/studio/pricing/projectDuplicatePriceBooks.ts";
import { acceptProductMatch, approveAlternative, removeProductMatch } from "../../../src/studio/pricing/procurementActions.ts";
import { acceptedMatchPriceLink } from "../../../src/studio/procurement/acceptedMatchPriceLink.ts";
import { priceAcceptedMatch } from "../../../src/studio/procurement/acceptedMatchPricing.ts";
import { fixtureAttributes, fixtureIds as ids, fixtureTime, makeAcceptedMatchCatalogue, makeAcceptedMatchPricingFixture } from "../../../src/studio/procurement/acceptedMatchPricing.fixture.ts";

function storedFixture() {
  const { library, csv, supply } = makeAcceptedMatchPricingFixture();
  const data = new Map([[priceBookKey(library.jobId), JSON.stringify(library)]]);
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
  const reopen = () => readPriceBooks(storage, library.jobId);
  return { library, csv, supply, storage, reopen, save: value => persistPriceBooks(storage, reopen(), value) };
}
const west = library => priceAcceptedMatch(library, ids.westMatch, () => ids.westLine, fixtureTime);
const east = library => priceAcceptedMatch(library, ids.eastMatch, () => ids.eastLine, fixtureTime);
const reopenJson = library => parsePriceBookLibrary(JSON.stringify(library), library.jobId);
const firstAmount = library => resolvePricedLine(library, library.worksheet[0]).amount;
const changed = (library, modify) => { const copy = structuredClone(library); modify(copy); return copy; };

test("P-04 real store and project copy retain the explicit West and East matches even when request, unit and catalogue amounts coincide", () => {
  const { csv, supply, storage, reopen, save } = storedFixture();
  assert.equal(Buffer.byteLength(csv), 101);
  assert.equal(createHash("sha256").update(csv).digest("hex"), supply.source.sha256);
  const initial = reopen();
  save(west(initial.value));
  const first = reopen();
  assert.equal(first.blocked, false);
  assert.equal(first.value.revision, initial.value.revision + 1);
  assert.deepEqual(acceptedMatchPriceLink(first.value.worksheet[0]), { matchId: ids.westMatch, itemId: ids.west });
  const priced = resolvePricedLine(first.value, first.value.worksheet[0]);
  assert.deepEqual([priced.row.stockCode, first.value.worksheet[0].quantity, priced.row.rate, priced.revision.revision, priced.amount], ["BR-A", "3", 12, 1, "36.00"]);
  assert.throws(() => west(first.value), /already has a priced/);
  assert.throws(() => persistPriceBooks(storage, initial, east(initial.value)), /another window/);
  assert.deepEqual(reopen().raw, first.raw);
  save(east(first.value));
  const both = reopen().value;
  assert.deepEqual(both.worksheet.map(acceptedMatchPriceLink), [
    { matchId: ids.westMatch, itemId: ids.west }, { matchId: ids.eastMatch, itemId: ids.east },
  ]);
  assert.deepEqual(pricedWorksheetTotals(both).map(g => [g.currency, g.taxBasis, g.amount]), [["AUD", "exclusive", "72.00"]]);
  assert.equal(copyPriceBooksToDuplicate(storage, both.jobId, "fixture-p04-copy").copied, true);
  assert.deepEqual(readPriceBooks(storage, "fixture-p04-copy").value.worksheet, both.worksheet);
});

test("P-04 old generic lines survive the real parser with no implied matching record and keep their independent arithmetic", () => {
  const { library, save, reopen } = storedFixture();
  save(addPricedLine(library, ids.book, 1, 3, "3", () => ids.genericLine, fixtureTime));
  const restored = reopen().value;
  assert.equal(acceptedMatchPriceLink(restored.worksheet[0]), undefined);
  assert.equal(Object.hasOwn(restored.worksheet[0], "acceptedMatch"), false);
  assert.equal(firstAmount(restored), "21.00");
  const removed = removeProductMatch(removeProductMatch(restored, ids.eastMatch), ids.westMatch);
  assert.equal(removed.procurement.matches.length, 0);
  assert.deepEqual(removed.worksheet, restored.worksheet);
});

test("P-04 refused variants, alternative approval, wrong or duplicate linked quantities cannot enter the ordinary library reader", () => {
  const { library, storage, reopen } = storedFixture();
  const accepted = west(library);
  const readChanged = mutate => reopenJson(changed(accepted, mutate));
  for (const field of ["grade", "size", "finish"]) {
    assert.throws(() => readChanged(copy => { copy.procurement.matches[1].offered[field] = "different"; }), /differs/);
    assert.throws(() => readChanged(copy => { delete copy.procurement.matches[1].offered[field]; }), /does not state/);
  }
  assert.throws(() => readChanged(copy => { copy.procurement.items[1].unit = "m"; }), /Unit differs/);
  assert.throws(() => readChanged(copy => { copy.worksheet[0].acceptedMatch.matchId = ids.eastMatch; }), /original accepted/);
  assert.throws(() => readChanged(copy => { copy.worksheet[0].sourceLine = 3; }), /accepted supplier/);
  assert.throws(() => readChanged(copy => { copy.worksheet[0].quantity = "2"; }), /requested quantity/);
  assert.throws(() => readChanged(copy => { copy.worksheet.push({ ...copy.worksheet[0], id: ids.eastLine }); }), /already has a priced/);
  const approved = approveAlternative(library, { itemId: ids.west, bookId: ids.book, bookRevision: 1, sourceLine: 3, offered: { ...fixtureAttributes, grade: "B" } },
    { reason: "Fixture decision", approvedBy: "Fixture approver" }, "Fixture estimator", () => ids.alternative, fixtureTime);
  assert.throws(() => priceAcceptedMatch(approved, ids.alternative), /approved alternative/);
  assert.throws(() => reopenJson({ ...approved, worksheet: [{ ...accepted.worksheet[0], sourceLine: 3,
    acceptedMatch: { matchId: ids.alternative, itemId: ids.west } }] }), /alternative cannot stand in/);
  const corruptedBytes = JSON.stringify(changed(accepted, copy => { copy.worksheet[0].acceptedMatch.matchId = ids.eastMatch; }));
  storage.setItem(priceBookKey(library.jobId), corruptedBytes);
  const rejected = reopen();
  assert.equal(rejected.blocked, true);
  assert.throws(() => persistPriceBooks(storage, rejected, accepted), /preserved/);
  assert.equal(storage.getItem(priceBookKey(library.jobId)), corruptedBytes);
});

test("P-04 real save keeps an existing line's exact accepted identity and original checker while allowing intentional line removal", () => {
  const { library, save, reopen } = storedFixture();
  save(west(library));
  const committed = reopen();
  const saveChange = mutate => save(changed(committed.value, copy => { copy.revision++; mutate(copy); }));
  assert.throws(() => saveChange(copy => { delete copy.worksheet[0].acceptedMatch; }), /cannot change its accepted product match/);
  assert.throws(() => saveChange(copy => { copy.worksheet[0].acceptedMatch = { matchId: ids.eastMatch, itemId: ids.east }; }), /cannot change its accepted product match/);
  assert.throws(() => saveChange(copy => { copy.procurement.matches[1].matchedBy = "Another reviewer"; }), /original checker/);
  assert.throws(() => saveChange(copy => { copy.procurement.items[1].description = "Another request"; }), /original checker/);
  assert.throws(() => removeProductMatch(committed.value, ids.westMatch), /original accepted/);
  assert.equal(reopen().raw, committed.raw);
  save(removePricedLine(committed.value, ids.westLine));
  save(removeProductMatch(reopen().value, ids.westMatch));
  assert.equal(reopen().value.worksheet.length, 0);
  assert.deepEqual(reopen().value.procurement.matches.map(match => match.id), [ids.eastMatch]);
});

test("P-04 same-stock revision apply skips the accepted rate, moves an ordinary neighbour and can undo its change", () => {
  const { library, save, reopen } = storedFixture();
  save(west(library));
  save(addPricedLine(reopen().value, ids.book, 1, 2, "3", () => ids.genericLine, fixtureTime));
  save(appendPriceBookRevision(reopen().value, makeAcceptedMatchCatalogue(18).supply, "Fixture bracket catalogue", ids.book, undefined, fixtureTime));
  const revised = reopen().value;
  const plan = planPriceBookApply(revised, { bookId: ids.book, revision: 2 });
  assert.deepEqual(plan.entries.map(entry => [entry.lineId, entry.status]), [[ids.westLine, "skipped"], [ids.genericLine, "change"]]);
  assert.match(plan.entries[0].reason, /accepted product match/);
  save(applyPriceBookPlan(revised, plan, fixtureTime).library);
  const repriced = reopen().value;
  assert.deepEqual(repriced.worksheet.map(line => [line.bookRevision, resolvePricedLine(repriced, line).amount]), [[1, "36.00"], [2, "54.00"]]);
  assert.deepEqual(acceptedMatchPriceLink(repriced.worksheet[0]), { matchId: ids.westMatch, itemId: ids.west });
  save(undoPriceBookApply(repriced));
  assert.deepEqual(reopen().value.worksheet, revised.worksheet);
  const secondMatch = acceptProductMatch(revised, { itemId: ids.west, bookId: ids.book, bookRevision: 2, sourceLine: 2, offered: fixtureAttributes },
    "Revision reviewer", () => ids.alternative, fixtureTime);
  assert.throws(() => priceAcceptedMatch(secondMatch, ids.alternative), /already has a priced/);
  const switched = priceAcceptedMatch(removePricedLine(secondMatch, ids.westLine), ids.alternative, () => ids.eastLine, fixtureTime);
  assert.equal(resolvePricedLine(switched, switched.worksheet[1]).amount, "54.00");
  assert.deepEqual(acceptedMatchPriceLink(switched.worksheet[1]), { matchId: ids.alternative, itemId: ids.west });
});

test("P-04 bulk remove and historical undo preserve the link and refuse deletion of a still-restorable match", () => {
  const { library, save, reopen } = storedFixture();
  save(west(library));
  const original = reopen().value;
  save(applyPriceBookRemoval(original, planPriceBookRemoval(original, { bookId: ids.book }), fixtureTime));
  const removed = reopen().value;
  assert.equal(removed.worksheet.length, 0);
  assert.deepEqual(removed.removals[0].lines[0].line, original.worksheet[0]);
  assert.throws(() => removeProductMatch(removed, ids.westMatch), /original accepted/);
  assert.throws(() => west(removed), /restorable/);
  const { removals, ...withoutHistory } = removed;
  const legacy = reopenJson({ ...withoutHistory, lastRemoval: removals[0] });
  assert.throws(() => removeProductMatch(legacy, ids.westMatch), /original accepted/);
  assert.deepEqual(undoPriceBookRemoval(legacy).worksheet, original.worksheet);
  save(undoPriceBookRemoval(removed));
  assert.deepEqual(reopen().value.worksheet, original.worksheet);
});

test("P-04 decimal midpoint survives the common save and reload path", () => {
  const { library } = makeAcceptedMatchPricingFixture({ quantity: "0.125", rate: 14.6 });
  const priced = reopenJson(west(library));
  assert.deepEqual([priced.worksheet[0].quantity, firstAmount(priced)], ["0.125", "1.83"]);
});
