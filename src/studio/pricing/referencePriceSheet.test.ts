import test from "node:test";
import assert from "node:assert/strict";
import {
  LEGACY_REFERENCE_PRICE_SHEET_KEY,
  emptyReferencePriceSheet,
  persistReferencePriceSheet,
  readReferencePriceSheet,
  referencePriceSheetKey,
  ReferenceRatesNotSavedError,
} from "./referencePriceSheet.ts";

function storageFixture() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
}

test("reference price sheets are project-addressed and never fall back to the global legacy record", () => {
  const storage = storageFixture();
  storage.setItem(LEGACY_REFERENCE_PRICE_SHEET_KEY, JSON.stringify({ currency: "USD", rows: [{ id: "legacy", description: "Legacy rate", unit: "each", rate: "9" }] }));
  const first = readReferencePriceSheet(storage, "project-a");
  const second = readReferencePriceSheet(storage, "project-b");
  assert.deepEqual(first.value, emptyReferencePriceSheet());
  assert.deepEqual(second.value, emptyReferencePriceSheet());
  assert.equal(storage.getItem(LEGACY_REFERENCE_PRICE_SHEET_KEY)?.includes("Legacy rate"), true);
  assert.notEqual(referencePriceSheetKey("project-a"), referencePriceSheetKey("project-b"));
});

test("a save writes only the active project's address and leaves another project and legacy bytes intact", () => {
  const storage = storageFixture();
  storage.setItem(LEGACY_REFERENCE_PRICE_SHEET_KEY, "legacy untouched");
  const initial = readReferencePriceSheet(storage, "project-a");
  const saved = persistReferencePriceSheet(storage, initial, {
    currency: "AUD",
    rows: [{ id: "rate-a", description: "Concrete", unit: "m3", rate: "240" }],
  });
  assert.equal(readReferencePriceSheet(storage, "project-a").value.rows[0]?.description, "Concrete");
  assert.deepEqual(readReferencePriceSheet(storage, "project-b").value, emptyReferencePriceSheet());
  assert.equal(storage.getItem(LEGACY_REFERENCE_PRICE_SHEET_KEY), "legacy untouched");
  assert.equal(storage.getItem(referencePriceSheetKey("project-a")), saved.raw);
});

test("corrupt scoped data is preserved and blocked rather than replaced", () => {
  const storage = storageFixture();
  const key = referencePriceSheetKey("project-a");
  storage.setItem(key, "not json");
  const session = readReferencePriceSheet(storage, "project-a");
  assert.equal(session.blocked, true);
  assert.throws(() => persistReferencePriceSheet(storage, session, emptyReferencePriceSheet()), /blocked/);
  assert.equal(storage.getItem(key), "not json");
});

test("stale saves are rejected before they can overwrite a changed project sheet", () => {
  const storage = storageFixture();
  const session = readReferencePriceSheet(storage, "project-a");
  storage.setItem(referencePriceSheetKey("project-a"), JSON.stringify({ currency: "AUD", rows: [] }));
  assert.throws(() => persistReferencePriceSheet(storage, session, emptyReferencePriceSheet()), /another window/);
});

test("a full browser and a newer copy are told apart: the thrown reason is the one to show, in words (B-13, B-12)", () => {
  const key = referencePriceSheetKey("project-a");
  const data = new Map<string, string>();
  let full = false;
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { if (full) throw new DOMException("Failed to execute 'setItem' on 'Storage': Setting the value of '" + k + "' exceeded the quota.", "QuotaExceededError"); data.set(k, v); },
  };
  const session = readReferencePriceSheet(storage, "project-a");
  full = true;
  let reason = "";
  try { persistReferencePriceSheet(storage, session, { currency: "AUD", rows: [{ id: "r", description: "Post", unit: "each", rate: "5" }] }); } catch (e) { assert.ok(e instanceof ReferenceRatesNotSavedError); reason = e.message; }
  assert.match(reason, /This browser's storage is full/);
  assert.ok(!/setItem|Failed to execute|exceeded the quota/.test(reason), reason);
  assert.equal(data.get(key) ?? null, null, "nothing was written");
  full = false;
  data.set(key, JSON.stringify({ currency: "NZD", rows: [] }));
  try { persistReferencePriceSheet(storage, session, emptyReferencePriceSheet()); assert.fail("a stale save must be refused"); } catch (e) { assert.ok(e instanceof ReferenceRatesNotSavedError); assert.match(e.message, /changed in another window\. Reload before saving/); assert.ok(!/storage is full/.test(e.message)); }
  assert.equal(data.get(key), JSON.stringify({ currency: "NZD", rows: [] }), "the newer bytes survive");
});
