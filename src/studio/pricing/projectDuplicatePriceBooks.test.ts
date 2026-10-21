import test from "node:test";
import assert from "node:assert/strict";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, parsePriceBookLibrary, priceBookKey, readPriceBooks, type PriceImport } from "./priceBooks.ts";
import { addReviewedConversion } from "./currencyConversion.ts";
import { copyPriceBooksToDuplicate, removeDuplicatedPriceBooks } from "./projectDuplicatePriceBooks.ts";

/** Synthetic B-03 fixture: invented rates and ids, no customer data. */
let counter = 500;
const makeId = () => `00000000-0000-4000-8000-${String(counter++).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;
const source = { fileName: "rates.csv", sha256: "c".repeat(64), sizeBytes: 100, delimiter: "," as const, kind: "csv" as const,
  headers: ["code", "description", "unit", "rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } };
const revisionOne: PriceImport = { metadata: { supplier: "QA synthetic supplier", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: "2026-10-22", sourceReference: "Synthetic B-03 fixture" },
  source, rows: [{ sourceLine: 2, stockCode: "QA-1", description: "Synthetic item", unit: "each", rate: 10 }] };

function sourceStorage() {
  let lib = appendPriceBookRevision(emptyPriceBookLibrary("job-source"), revisionOne, "Shared rates", null, makeId, "2026-10-22T00:00:00.000Z");
  lib = addPricedLine(lib, lib.books[0].id, 1, 2, "4", makeId, "2026-10-22T00:00:00.000Z");
  lib = addReviewedConversion({ ...lib }, { from: "USD", to: "AUD", rate: "1.5", toDecimals: 2, source: "Synthetic sheet", effectiveDate: "2026-10-22", reviewedBy: "QA" }, makeId, "2026-10-22T00:00:00.000Z");
  const store = new Map<string, string>([[priceBookKey("job-source"), JSON.stringify(lib)]]);
  return { store, storage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) }, lib };
}

test("the duplicate gets its own library under the new project id with the same rates and priced lines", () => {
  const { storage, store, lib } = sourceStorage();
  const result = copyPriceBooksToDuplicate(storage, "job-source", "job-copy");
  assert.equal(result.copied, true);
  const copy = readPriceBooks(storage, "job-copy");
  assert.equal(copy.blocked, false);
  assert.equal(copy.value.jobId, "job-copy");
  assert.deepEqual(copy.value.books, lib.books);
  assert.deepEqual(copy.value.worksheet, lib.worksheet);
  assert.equal(copy.value.conversions?.length, 1);
  assert.equal(store.get(priceBookKey("job-source")), JSON.stringify(lib), "the source record is byte-identical");
});

test("the copy shares no mutable records with the source", () => {
  const { storage } = sourceStorage();
  copyPriceBooksToDuplicate(storage, "job-source", "job-copy");
  const copy = readPriceBooks(storage, "job-copy").value;
  const next = addPricedLine(copy, copy.books[0].id, 1, 2, "9", makeId, "2026-10-23T00:00:00.000Z");
  storage.setItem(priceBookKey("job-copy"), JSON.stringify(next));
  assert.equal(readPriceBooks(storage, "job-source").value.worksheet.length, 1);
  assert.equal(readPriceBooks(storage, "job-copy").value.worksheet.length, 2);
});

test("issued quotes and the undo record stay with the source project", () => {
  const { storage, store, lib } = sourceStorage();
  const withExtras = { ...lib, lastApply: { bookId: lib.books[0].id, appliedRevision: 1, appliedAt: "2026-10-22T00:00:00.000Z", lines: [{ lineId: lib.worksheet[0].id, previousRevision: 1, previousSourceLine: 2, appliedSourceLine: 2 }] } };
  store.set(priceBookKey("job-source"), JSON.stringify(withExtras));
  copyPriceBooksToDuplicate(storage, "job-source", "job-copy");
  const copy = readPriceBooks(storage, "job-copy").value;
  assert.equal(copy.lastApply, undefined);
  assert.equal(copy.issuedQuotes, undefined);
});

test("no source library means nothing is written; an existing target is never overwritten", () => {
  const empty = new Map<string, string>();
  const storage = { getItem: (k: string) => empty.get(k) ?? null, setItem: (k: string, v: string) => void empty.set(k, v), removeItem: (k: string) => void empty.delete(k) };
  assert.deepEqual(copyPriceBooksToDuplicate(storage, "job-source", "job-copy"), { copied: false });
  assert.equal(empty.size, 0);
  const { storage: s2, store } = sourceStorage();
  store.set(priceBookKey("job-copy"), "existing");
  assert.throws(() => copyPriceBooksToDuplicate(s2, "job-source", "job-copy"), /already has price books/i);
  assert.equal(store.get(priceBookKey("job-copy")), "existing");
});

test("an unreadable source library blocks the copy and leaves everything unchanged", () => {
  const { storage, store } = sourceStorage();
  store.set(priceBookKey("job-source"), "{not json");
  assert.throws(() => copyPriceBooksToDuplicate(storage, "job-source", "job-copy"), Error);
  assert.equal(store.has(priceBookKey("job-copy")), false);
  assert.equal(store.get(priceBookKey("job-source")), "{not json");
});

test("cleanup removes only the duplicate's library", () => {
  const { storage, store } = sourceStorage();
  copyPriceBooksToDuplicate(storage, "job-source", "job-copy");
  removeDuplicatedPriceBooks(storage, "job-copy");
  assert.equal(store.has(priceBookKey("job-copy")), false);
  assert.equal(store.has(priceBookKey("job-source")), true);
  assert.equal(parsePriceBookLibrary(store.get(priceBookKey("job-source"))!, "job-source").books.length, 1);
});

test("the target must differ from the source", () => {
  const { storage } = sourceStorage();
  assert.throws(() => copyPriceBooksToDuplicate(storage, "job-source", "job-source"), /fresh project/i);
});
