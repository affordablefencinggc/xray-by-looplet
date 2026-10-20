import test from "node:test";
import assert from "node:assert/strict";
import {
  LEGACY_REFERENCE_PRICE_SHEET_KEY,
  emptyReferencePriceSheet,
  persistReferencePriceSheet,
  readReferencePriceSheet,
  referencePriceSheetKey,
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
