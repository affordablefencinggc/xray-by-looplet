import test from "node:test";
import assert from "node:assert/strict";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, persistPriceBooks, priceBookKey, readPriceBooks, type PriceImport } from "./priceBooks.ts";
import { describeSaveState, nextSaveState } from "./priceBookSaveState.ts";

/** Synthetic B-02 fixture: invented rates, no customer data. */
let counter = 1500;
const makeId = () => `00000000-0000-4000-8000-${String(counter++).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;
const source = { fileName: "rates.csv", sha256: "b".repeat(64), sizeBytes: 100, delimiter: "," as const, kind: "csv" as const,
  headers: ["code", "description", "unit", "rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } };
const rev: PriceImport = { metadata: { supplier: "QA synthetic supplier", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: "2026-10-22", sourceReference: "Synthetic B-02 fixture" },
  source, rows: [{ sourceLine: 2, stockCode: "QA-1", description: "Synthetic item", unit: "each", rate: 10 }] };
function storageOf(behaviour: "ok" | "drop" | "quota" | "corrupt") {
  const store = new Map<string, string>();
  return { store, storage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { if (behaviour === "quota") throw Error("QuotaExceededError"); if (behaviour === "drop") return; store.set(k, behaviour === "corrupt" ? v.slice(0, -5) : v); },
  } };
}
function seeded() {
  const base = storageOf("ok");
  const session = readPriceBooks(base.storage, "job-b02");
  const lib = appendPriceBookRevision({ ...emptyPriceBookLibrary("job-b02"), revision: 0 }, rev, "Book", null, makeId, "2026-10-22T00:00:00.000Z");
  return { base, saved: persistPriceBooks(base.storage, session, lib) };
}

test("a write that storage silently drops is reported as not confirmed saved and the previous copy is kept", () => {
  const { base, saved } = seeded();
  const before = base.store.get(priceBookKey("job-b02"));
  const lib = addPricedLine(saved.value, saved.value.books[0].id, 1, 2, "3", makeId, "2026-10-22T00:00:00.000Z");
  const dropping = { ...base.storage, setItem: (_k: string, _v: string) => undefined };
  assert.throws(() => persistPriceBooks(dropping, saved, lib), /not confirmed saved/i);
  assert.equal(base.store.get(priceBookKey("job-b02")), before);
});

test("a write that reads back different bytes is reported as not confirmed saved and the previous copy is restored", () => {
  const { base, saved } = seeded();
  const before = base.store.get(priceBookKey("job-b02"));
  const lib = addPricedLine(saved.value, saved.value.books[0].id, 1, 2, "3", makeId, "2026-10-22T00:00:00.000Z");
  let writes = 0;
  const corrupting = { getItem: base.storage.getItem, setItem: (k: string, v: string) => { base.store.set(k, writes++ === 0 ? v.slice(0, -5) : v); } };
  const attempt = () => persistPriceBooks(corrupting, saved, lib);
  assert.throws(attempt, /not confirmed saved/i);
  assert.equal(base.store.get(priceBookKey("job-b02")), before, "the earlier saved bytes were put back");
});

test("a quota failure surfaces and leaves the saved copy unchanged", () => {
  const { base, saved } = seeded();
  const before = base.store.get(priceBookKey("job-b02"));
  const lib = addPricedLine(saved.value, saved.value.books[0].id, 1, 2, "3", makeId, "2026-10-22T00:00:00.000Z");
  const quota = { getItem: base.storage.getItem, setItem: () => { throw Error("QuotaExceededError"); } };
  assert.throws(() => persistPriceBooks(quota, saved, lib), /Quota/);
  assert.equal(base.store.get(priceBookKey("job-b02")), before);
});

test("a confirmed write returns the new session and a verified revision", () => {
  const { base, saved } = seeded();
  assert.equal(saved.blocked, false);
  assert.equal(saved.value.revision, 1);
  assert.equal(base.store.get(priceBookKey("job-b02")), saved.raw);
});

test("the visible state says Saved only after a confirmed write, and failures keep a retry", () => {
  const at = "2026-10-22T02:00:00.000Z";
  assert.equal(describeSaveState(null), "");
  const saved = nextSaveState({ kind: "saving" }, { ok: true, revision: 4, at });
  assert.deepEqual(saved, { kind: "saved", revision: 4, at });
  assert.match(describeSaveState(saved), /Saved to this device/);
  assert.match(describeSaveState(saved), /revision 4/);
  const failed = nextSaveState({ kind: "saving" }, { ok: false, message: "The price books could not be confirmed saved.", at });
  assert.equal(failed.kind, "failed");
  assert.match(describeSaveState(failed), /Not confirmed saved/);
  assert.doesNotMatch(describeSaveState(failed), /^Saved/);
  assert.equal(describeSaveState({ kind: "saving" }), "Saving...");
  // A later failure never leaves the old Saved text on screen.
  assert.equal(nextSaveState(saved, { ok: false, message: "x", at }).kind, "failed");
});

// Z-09 / B-13: a full browser is said in words on the save line, and the previous copy is still stated unchanged.
test("a quota failure on the save line says storage is full in words, not the raw exception", async () => {
  const { describeSaveState } = await import("./priceBookSaveState.ts");
  const text = describeSaveState({ kind: "failed", message: "Failed to execute 'setItem' on 'Storage': Setting the value of 'k' exceeded the quota.", at: "2026-10-22T00:00:00.000Z" });
  assert.match(text, /^Not confirmed saved\. This browser's storage is full, so nothing was saved\./);
  assert.ok(!/setItem|Failed to execute/.test(text));
  assert.match(text, /Your previous saved copy is unchanged\. Retry, or keep this window open\.$/);
  assert.match(describeSaveState({ kind: "failed", message: "Another message", at: "2026-10-22T00:00:00.000Z" }), /^Not confirmed saved\. Another message Your previous/);
});
