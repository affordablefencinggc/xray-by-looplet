import test from "node:test";
import assert from "node:assert/strict";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, persistPriceBooks, readPriceBooks, type PriceImport, type PriceBookLibrary } from "./priceBooks.ts";
import { applyPriceBookPlan, planPriceBookApply, undoPriceBookApply } from "./priceBookApply.ts";

/** Synthetic E-06 fixture: invented supplier rates, no customer data. */
let counter = 100;
const makeId = () => `00000000-0000-4000-8000-${String(counter++).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;
const metadata = (effectiveDate: string, currency = "AUD") => ({ supplier: "QA synthetic supplier", currency, amountDecimals: 2,
  taxBasis: "exclusive" as const, taxPercent: 10, effectiveDate, sourceReference: "Synthetic E-06 fixture" });
const source = { fileName: "rates.csv", sha256: "a".repeat(64), sizeBytes: 100, delimiter: "," as const, kind: "csv" as const,
  headers: ["code", "description", "unit", "rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } };
const row = (sourceLine: number, stockCode: string, rate: number, unit = "each") => ({ sourceLine, stockCode, description: `Item ${stockCode}`, unit, rate });
const rev1: PriceImport = { metadata: metadata("2026-10-01"), source, rows: [row(2, "POST", 10.5), row(3, "RAIL", 4.25), row(4, "GATE", 99)] };
const rev2: PriceImport = { metadata: metadata("2026-11-01"), source, rows: [row(2, "POST", 11.75), row(3, "RAIL", 4.25, "m"), row(5, "NEW", 1)] };

function fixture() {
  let lib: PriceBookLibrary = appendPriceBookRevision(emptyPriceBookLibrary("job-e06"), rev1, "Book", null, makeId, "2026-10-01T00:00:00.000Z");
  const bookId = lib.books[0].id;
  lib = appendPriceBookRevision(lib, rev2, "Book", bookId, makeId, "2026-11-01T00:00:00.000Z");
  for (const line of [2, 3, 4]) lib = addPricedLine(lib, bookId, 1, line, "5", makeId, "2026-10-02T00:00:00.000Z");
  return { lib, bookId, lines: lib.worksheet.map(l => l.id) };
}

test("preview lists rate change, unit mismatch, missing code and keeps manual overrides, without mutating", () => {
  const { lib, bookId, lines } = fixture();
  const before = JSON.stringify(lib);
  const plan = planPriceBookApply(lib, { bookId, revision: 2, manualLineIds: [lines[2]] });
  assert.equal(JSON.stringify(lib), before);
  const by = Object.fromEntries(plan.entries.map(e => [e.lineId, e]));
  assert.equal(by[lines[0]].status, "change");
  assert.equal(by[lines[0]].fromRate, 10.5);
  assert.equal(by[lines[0]].toRate, 11.75);
  assert.equal(by[lines[0]].delta, "1.25");
  assert.equal(by[lines[1]].status, "skipped");
  assert.match(by[lines[1]].reason!, /unit/i);
  assert.equal(by[lines[2]].status, "kept-manual");
  assert.deepEqual(plan.counts, { change: 1, skipped: 1, keptManual: 1, unchanged: 0 });
});

test("a different currency is never applied", () => {
  const { lib, bookId, lines } = fixture();
  const usd = appendPriceBookRevision(lib, { ...rev2, metadata: metadata("2026-12-01", "USD") }, "Book", bookId, makeId, "2026-12-01T00:00:00.000Z");
  const plan = planPriceBookApply(usd, { bookId, revision: 3 });
  assert.ok(plan.entries.every(e => e.status === "skipped"));
  assert.match(plan.entries.find(e => e.lineId === lines[0])!.reason!, /currency/i);
});

test("apply re-pins only changing lines and undo restores the previous pins exactly", () => {
  const { lib, bookId, lines } = fixture();
  const plan = planPriceBookApply(lib, { bookId, revision: 2, manualLineIds: [lines[2]] });
  const applied = applyPriceBookPlan(lib, plan);
  assert.equal(applied.library.revision, lib.revision + 1);
  const pin = (l: PriceBookLibrary, id: string) => l.worksheet.find(w => w.id === id)!;
  assert.equal(pin(applied.library, lines[0]).bookRevision, 2);
  assert.equal(pin(applied.library, lines[1]).bookRevision, 1);
  assert.equal(pin(applied.library, lines[2]).bookRevision, 1);
  assert.equal(pin(applied.library, lines[0]).quantity, "5");
  const restored = undoPriceBookApply(applied.library);
  assert.deepEqual(restored.worksheet, lib.worksheet);
  assert.equal(restored.lastApply, undefined);
  assert.deepEqual(applied.library.lastApply, applied.undo);
  assert.throws(() => undoPriceBookApply(restored), /nothing to undo|no price book apply/i);
  assert.equal(restored.revision, applied.library.revision + 1);
  assert.deepEqual(restored.books, lib.books);
});

test("undo refuses when a line was re-pinned or removed after the apply, but keeps later quantity edits", () => {
  const { lib, bookId, lines } = fixture();
  const applied = applyPriceBookPlan(lib, planPriceBookApply(lib, { bookId, revision: 2 }));
  const repinned = { ...applied.library, worksheet: applied.library.worksheet.map(w => w.id === lines[0] ? { ...w, bookRevision: 1, sourceLine: 2 } : w) };
  assert.throws(() => undoPriceBookApply(repinned), /changed after/i);
  const removed = { ...applied.library, worksheet: applied.library.worksheet.filter(w => w.id !== lines[0]) };
  assert.throws(() => undoPriceBookApply(removed), /changed after/i);
  const edited = { ...applied.library, worksheet: applied.library.worksheet.map(w => w.id === lines[0] ? { ...w, quantity: "9" } : w) };
  const restored = undoPriceBookApply(edited);
  const line = restored.worksheet.find(w => w.id === lines[0])!;
  assert.equal(line.bookRevision, 1);
  assert.equal(line.sourceLine, 2);
  assert.equal(line.quantity, "9");
});

test("a stale plan is refused", () => {
  const { lib, bookId } = fixture();
  const plan = planPriceBookApply(lib, { bookId, revision: 2 });
  assert.throws(() => applyPriceBookPlan({ ...lib, revision: lib.revision + 1 }, plan), /changed since/i);
});

test("an archived or missing revision cannot be applied", () => {
  const { lib, bookId } = fixture();
  assert.throws(() => planPriceBookApply(lib, { bookId, revision: 9 }), /revision/i);
  assert.throws(() => planPriceBookApply(lib, { bookId: "00000000-0000-4000-8000-0000000000ff", revision: 1 }), /no longer exists/i);
});

test("the undo record survives a save and reload through the persistence layer", () => {
  const { lib, bookId } = fixture();
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  const first = readPriceBooks(storage, "job-e06");
  const seeded = persistPriceBooks(storage, first, { ...lib, revision: first.value.revision + 1 });
  const applied = applyPriceBookPlan(seeded.value, planPriceBookApply(seeded.value, { bookId, revision: 2 })).library;
  persistPriceBooks(storage, seeded, applied);
  const reloaded = readPriceBooks(storage, "job-e06");
  assert.equal(reloaded.blocked, false);
  assert.equal(reloaded.value.lastApply?.lines.length, 1);
  const undone = undoPriceBookApply(reloaded.value);
  assert.deepEqual(undone.worksheet, seeded.value.worksheet);
});

test("lines priced from the material register are skipped, so a later material sync cannot silently undo an apply", async () => {
  const { setBomMapping, syncBomPricedLines } = await import("./bomPricing.ts");
  const bookId = "00000000-0000-4000-8000-0000000007aa";
  let lib = appendPriceBookRevision(emptyPriceBookLibrary("job-e06"), rev1, "Book", null, () => bookId, "2026-10-01T00:00:00.000Z");
  lib = appendPriceBookRevision(lib, rev2, "Book", bookId, makeId, "2026-11-01T00:00:00.000Z");
  const source = { commitRevision: 1, current: true, lines: [{ key: "POST", description: "Posts", quantity: "6", unit: "each" }] };
  lib = setBomMapping(lib, { key: "POST", bookId, bookRevision: 1, sourceLine: 2, factor: "1", rounding: "exact" });
  lib = syncBomPricedLines(lib, source, makeId, "2026-10-02T00:00:00.000Z").library;
  assert.equal(lib.worksheet.length, 1);
  const plan = planPriceBookApply(lib, { bookId, revision: 2 });
  assert.equal(plan.entries[0].status, "skipped");
  assert.match(plan.entries[0].reason!, /material register/i);
  assert.equal(plan.counts.change, 0);
  assert.throws(() => applyPriceBookPlan(lib, plan), /nothing to apply/i);
  // The material sync keeps the mapped revision, which is exactly why the apply must not touch such a line.
  const resynced = syncBomPricedLines(lib, source, makeId, "2026-10-03T00:00:00.000Z").library;
  assert.equal(resynced.worksheet[0].bookRevision, 1);
});

// E-06 (second slice): a whole price book can be removed from the priced lines, with a preview that keeps chosen lines, and the removal can be undone exactly.
test("removing a price book: the preview lists every line from it, kept lines and material-register lines stay, nothing changes until it is applied", async () => {
  const { planPriceBookRemoval } = await import("./priceBookApply.ts");
  let { lib, bookId, lines } = fixture();
  const other = appendPriceBookRevision(lib, { ...rev1, metadata: { ...rev1.metadata, supplier: "Other supplier" } }, "Other", null, makeId, "2026-10-03T00:00:00.000Z");
  lib = addPricedLine(other, other.books[1].id, 1, 2, "1", makeId, "2026-10-04T00:00:00.000Z");
  const before = JSON.stringify(lib);
  const plan = planPriceBookRemoval(lib, { bookId, keptLineIds: [lines[1]] });
  assert.equal(JSON.stringify(lib), before);
  assert.deepEqual(plan.entries.map((e) => [e.lineId, e.status]), [[lines[0], "remove"], [lines[1], "kept-manual"], [lines[2], "remove"]]);
  assert.deepEqual(plan.counts, { remove: 2, keptManual: 1, skipped: 0 });
  assert.equal(plan.entries.some((e) => e.lineId === lib.worksheet[3].id), false, "a line from another book is not part of the plan");
});

test("apply removes the lines and records an exact undo; undo puts the same lines back in the same places; the undo survives a reload", async () => {
  const { planPriceBookRemoval, applyPriceBookRemoval, undoPriceBookRemoval } = await import("./priceBookApply.ts");
  const { lib, bookId, lines } = fixture();
  const removed = applyPriceBookRemoval(lib, planPriceBookRemoval(lib, { bookId, keptLineIds: [lines[1]] }), "2026-11-05T00:00:00.000Z");
  assert.deepEqual(removed.worksheet.map((l) => l.id), [lines[1]]);
  assert.equal(removed.removals?.at(-1)?.lines.length, 2);
  const store = new Map<string, string>(), port = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  let session = readPriceBooks(port, lib.jobId);
  session = persistPriceBooks(port, session, { ...removed, revision: session.value.revision + 1 });
  const reloaded = readPriceBooks(port, lib.jobId).value;
  assert.equal(reloaded.removals?.at(-1)?.lines.length, 2, "the undo record is kept with the project");
  const restored = undoPriceBookRemoval(reloaded);
  assert.deepEqual(restored.worksheet.map((l) => l.id), lines, "the same lines, in their original order");
  assert.deepEqual(restored.worksheet, lib.worksheet.map((l) => ({ ...l })), "byte for byte");
  assert.equal(restored.removals, undefined);
  assert.throws(() => undoPriceBookRemoval(restored), /no price book removal to undo/i);
});

// E-06 (third slice): more than the last removal can be undone, newest first, and a removal can archive the book it emptied.
test("several removals are kept and undone newest first, each putting its lines back exactly, also after a reload", async () => {
  const { planPriceBookRemoval, applyPriceBookRemoval, undoPriceBookRemoval, removalHistory } = await import("./priceBookApply.ts");
  let { lib, bookId, lines } = fixture();
  const other = appendPriceBookRevision(lib, { ...rev1, metadata: { ...rev1.metadata, supplier: "Other supplier" } }, "Other", null, makeId, "2026-10-03T00:00:00.000Z");
  const otherId = other.books[1].id;
  lib = addPricedLine(other, otherId, 1, 3, "2", makeId, "2026-10-04T00:00:00.000Z");
  lib = addPricedLine(lib, bookId, 1, 2, "7", makeId, "2026-10-05T00:00:00.000Z");
  const original = lib.worksheet.map((l) => ({ ...l }));
  // 1: Book's first and third lines. 2: the Other book's line. 3: Book's remaining two lines.
  const first = applyPriceBookRemoval(lib, planPriceBookRemoval(lib, { bookId, keptLineIds: [lines[1], original[4].id] }), "2026-11-05T00:00:00.000Z");
  const second = applyPriceBookRemoval(first, planPriceBookRemoval(first, { bookId: otherId }), "2026-11-06T00:00:00.000Z");
  const third = applyPriceBookRemoval(second, planPriceBookRemoval(second, { bookId }), "2026-11-07T00:00:00.000Z");
  assert.deepEqual(third.worksheet, []);
  assert.deepEqual(removalHistory(third).map((r) => [r.bookId, r.lines.length, r.removedAt]),
    [[bookId, 2, "2026-11-05T00:00:00.000Z"], [otherId, 1, "2026-11-06T00:00:00.000Z"], [bookId, 2, "2026-11-07T00:00:00.000Z"]], "oldest first, all three kept");
  const store = new Map<string, string>(), port = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  const session = readPriceBooks(port, lib.jobId);
  persistPriceBooks(port, session, { ...third, revision: session.value.revision + 1 });
  const reloaded = readPriceBooks(port, lib.jobId).value;
  assert.equal(removalHistory(reloaded).length, 3, "the history is kept with the project");
  const back2 = undoPriceBookRemoval(reloaded);
  assert.deepEqual(back2.worksheet, second.worksheet, "the newest undo gives the worksheet as it was before the third removal");
  const back1 = undoPriceBookRemoval(back2);
  assert.deepEqual(back1.worksheet, first.worksheet, "then as it was before the second");
  const back0 = undoPriceBookRemoval(back1);
  assert.deepEqual(back0.worksheet, original, "and then exactly the original lines, in their places");
  assert.equal(removalHistory(back0).length, 0);
  assert.throws(() => undoPriceBookRemoval(back0), /no price book removal to undo/i);
});

test(`the ${10} most recent removals are kept; an older one drops out of the history and its lines stay removed`, async () => {
  const { planPriceBookRemoval, applyPriceBookRemoval, undoPriceBookRemoval, removalHistory, PRICE_BOOK_REMOVAL_HISTORY } = await import("./priceBookApply.ts");
  assert.equal(PRICE_BOOK_REMOVAL_HISTORY, 10);
  let { lib, bookId } = fixture();
  for (let i = 0; i < 8; i++) lib = addPricedLine(lib, bookId, 1, 2, String(i + 10), makeId, "2026-10-06T00:00:00.000Z");
  const ids = lib.worksheet.map((l) => l.id);
  assert.equal(ids.length, 11);
  for (const id of ids) lib = applyPriceBookRemoval(lib, planPriceBookRemoval(lib, { bookId, keptLineIds: ids.filter((other) => other !== id) }));
  assert.deepEqual(lib.worksheet, []);
  assert.equal(removalHistory(lib).length, 10);
  for (let i = 0; i < 10; i++) lib = undoPriceBookRemoval(lib);
  assert.deepEqual(lib.worksheet.map((l) => l.id), ids.slice(1), "ten lines are back in order; the first removal is no longer undoable");
  assert.throws(() => undoPriceBookRemoval(lib), /no price book removal to undo/i);
});

test("a removal can archive the book it emptied; undo puts the lines back and makes the book active again", async () => {
  const { planPriceBookRemoval, applyPriceBookRemoval, undoPriceBookRemoval, removalHistory } = await import("./priceBookApply.ts");
  const { lib, bookId, lines } = fixture();
  const plan = planPriceBookRemoval(lib, { bookId });
  assert.equal(plan.archiveBlocked, null);
  const removed = applyPriceBookRemoval(lib, plan, "2026-11-05T00:00:00.000Z", { archive: true });
  assert.equal(removed.books[0].archived, true, "the removed book is archived");
  assert.equal(removalHistory(removed).at(-1)?.archivedBook, true);
  assert.deepEqual(removed.worksheet, []);
  const restored = undoPriceBookRemoval(removed);
  assert.equal(restored.books[0].archived, false, "undo restores the book");
  assert.deepEqual(restored.worksheet.map((l) => l.id), lines);
  assert.deepEqual(restored.books, lib.books, "the book is exactly as it was");
  // Without the option the book stays active, as before.
  assert.equal(applyPriceBookRemoval(lib, plan).books[0].archived, false);
});

test("the book is not archived while anything still uses it, or when it is archived already; a refused archive changes nothing", async () => {
  const { planPriceBookRemoval, applyPriceBookRemoval } = await import("./priceBookApply.ts");
  const { editPriceBook } = await import("./priceBooks.ts");
  const { setBomMapping } = await import("./bomPricing.ts");
  const { lib, bookId, lines } = fixture();
  const keeping = planPriceBookRemoval(lib, { bookId, keptLineIds: [lines[0]] });
  assert.match(keeping.archiveBlocked!, /1 line you keep still uses Book/);
  assert.throws(() => applyPriceBookRemoval(lib, keeping, undefined, { archive: true }), /still uses Book/);
  const mapped = setBomMapping(lib, { key: "POST", bookId, bookRevision: 1, sourceLine: 2, factor: "1", rounding: "exact" });
  assert.match(planPriceBookRemoval(mapped, { bookId }).archiveBlocked!, /material register mapping still uses Book/);
  const archived = editPriceBook(lib, bookId, { archived: true });
  assert.match(planPriceBookRemoval(archived, { bookId }).archiveBlocked!, /already archived/);
  const before = JSON.stringify(lib);
  assert.throws(() => applyPriceBookRemoval(lib, keeping, undefined, { archive: true }));
  assert.equal(JSON.stringify(lib), before);
});

test("a removal saved before the history existed (lastRemoval) still loads and undoes, and a new removal keeps it in the history", async () => {
  const { planPriceBookRemoval, applyPriceBookRemoval, undoPriceBookRemoval, removalHistory } = await import("./priceBookApply.ts");
  const { priceBookLibrarySchema } = await import("./priceBooks.ts");
  const { lib, bookId, lines } = fixture();
  const removedLine = lib.worksheet[0];
  const legacy = priceBookLibrarySchema.parse({ ...lib, revision: lib.revision + 1, worksheet: lib.worksheet.slice(1),
    lastRemoval: { bookId, removedAt: "2026-10-20T00:00:00.000Z", lines: [{ index: 0, line: removedLine }] } });
  assert.deepEqual(removalHistory(legacy).map((r) => r.removedAt), ["2026-10-20T00:00:00.000Z"]);
  assert.deepEqual(undoPriceBookRemoval(legacy).worksheet.map((l) => l.id), lines, "the old record undoes as before");
  const next = applyPriceBookRemoval(legacy, planPriceBookRemoval(legacy, { bookId, keptLineIds: [lines[2]] }), "2026-11-05T00:00:00.000Z");
  assert.equal(next.lastRemoval, undefined, "the old field is folded into the history");
  assert.deepEqual(removalHistory(next).map((r) => r.removedAt), ["2026-10-20T00:00:00.000Z", "2026-11-05T00:00:00.000Z"]);
  assert.deepEqual(undoPriceBookRemoval(undoPriceBookRemoval(next)).worksheet.map((l) => l.id), lines);
});

test("removal is refused when nothing would go, when the preview is stale, and undo refuses when a removed line's identity is back", async () => {
  const { planPriceBookRemoval, applyPriceBookRemoval, undoPriceBookRemoval } = await import("./priceBookApply.ts");
  const { lib, bookId, lines } = fixture();
  assert.throws(() => applyPriceBookRemoval(lib, planPriceBookRemoval(lib, { bookId, keptLineIds: lines })), /nothing to remove/i);
  const plan = planPriceBookRemoval(lib, { bookId });
  const moved = addPricedLine(lib, bookId, 2, 2, "1", makeId, "2026-11-02T00:00:00.000Z");
  assert.throws(() => applyPriceBookRemoval(moved, plan), /changed since this preview/i);
  const removed = applyPriceBookRemoval(lib, plan);
  const clash = { ...removed, worksheet: [...removed.worksheet, { ...lib.worksheet[0] }] };
  assert.throws(() => undoPriceBookRemoval(clash), /already back/i);
  assert.throws(() => planPriceBookRemoval(lib, { bookId: "00000000-0000-4000-8000-0000000000ff" }), /no longer exists/i);
});

test("Estimate shows the removal section beside the apply section, with its preview, keep, remove and undo controls", async () => {
  const { readFileSync } = await import("node:fs");
  const host = readFileSync(new URL("./ApplyRevisionSection.tsx", import.meta.url), "utf8"), section = readFileSync(new URL("./RemovePriceBookSection.tsx", import.meta.url), "utf8");
  assert.match(host, /<RemovePriceBookSection library=\{library\} disabled=\{disabled\} onSave=\{onSave\} \/>/);
  assert.equal((host.match(/\{removal\}/g) ?? []).length, 2, "shown both when an apply is possible and when it is not");
  for (const wanted of ["Preview removal", "Keep this line", "Undo last removal", "applyPriceBookRemoval(library, plan, undefined, { archive: archive && !plan.archiveBlocked })", "undoPriceBookRemoval(library)",
    "removalHistory(library)", "data-removal-history", "Archive the book after removing"]) assert.ok(section.includes(wanted), wanted);
  // The archive checkbox sits directly in the section, not in a line card; it is sized like the keep checkboxes (it drew as a 44 px box).
  assert.match(readFileSync(new URL("./priceBooks.css", import.meta.url), "utf8"), /\.price-review label\.price-keep input\[type="checkbox"\] \{ width: 22px; height: 22px;/);
});
