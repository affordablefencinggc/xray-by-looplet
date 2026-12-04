import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { emptyPriceBookLibrary, parsePriceCsv, persistPriceBooks, priceConditionsText, pricedWorksheetCsv, priceRevisionCsv, readPriceBooks, resolvePricedLine } from "../pricing/priceBooks.ts";
import { addTypedPricedLine, buildTypedRateImport, typedRateCsv, typedRateProblem, type TypedRateInput } from "../pricing/typedRate.ts";
import { emptyTypedRateDraft, readTypedRateDraft, typedRateDraftKey, writeTypedRateDraft } from "../pricing/typedRateDraft.ts";
import { typedRateToMetric } from "../pricing/typedRateUnits.ts";

const rate = { description: "Brackets", unit: "ea", rate: "12.50", quantity: "3", taxBasis: "exclusive", taxPercent: "10" } as const;
const terms = { pack: 'Carton of 6, marked "bulk"', stock: "3 days", delivery: "Collection only" };
const date = { today: "2026-12-04", now: "2026-12-04T01:00:00.000Z" };
const fixtureStorage = () => {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value), removeItem: (key: string) => values.delete(key) };
};

test("manually stated conditions round-trip through the exact quoted CSV bytes and ordinary importer", async () => {
  const expected = 'Description,Unit,Rate,Pack size,Stock,Delivery\r\nBrackets,ea,12.50,"Carton of 6, marked ""bulk""",3 days,Collection only\r\n';
  const input: TypedRateInput = { ...rate, conditions: terms };
  assert.equal(typedRateCsv(rate.description, rate.unit, rate.rate, terms), expected);
  const incoming = await buildTypedRateImport(input, date);
  assert.equal(incoming.source.sha256, createHash("sha256").update(expected).digest("hex"));
  assert.equal(incoming.source.sizeBytes, Buffer.byteLength(expected));
  assert.deepEqual(incoming.source.mapping, { stockCode: null, description: 0, unit: 1, rate: 2, pack: 3, stock: 4, delivery: 5 });
  assert.deepEqual(incoming.rows[0].conditions, terms);
  assert.match(incoming.metadata.sourceReference, /Typed in X-Ray/);
  assert.equal(incoming.metadata.supplier, "Entered by the estimator");
});

test("blank and absent terms preserve the historical typed source bytes, digest, mapped fields and draft", async () => {
  const old = { description: "Walls", unit: "m", rate: "85", quantity: "22.13" };
  for (const conditions of [undefined, {}, { pack: "  ", stock: "", delivery: " " }]) {
    const imported = await buildTypedRateImport({ ...old, conditions }, date);
    assert.equal(typedRateCsv(old.description, old.unit, old.rate, conditions), "Description,Unit,Rate\r\nWalls,m,85\r\n");
    assert.equal(imported.source.sha256, "cbc4cb86cf94d18f4fbb242cb04216a93f72ebc118c3ceb69167605f5f32dd83");
    assert.deepEqual(imported.source.headers, ["Description", "Unit", "Rate"]);
    assert.deepEqual(imported.source.mapping, { stockCode: null, description: 0, unit: 1, rate: 2 });
    assert.equal(imported.rows[0].conditions, undefined);
  }
  const storage = fixtureStorage();
  const oldDraft = { ...emptyTypedRateDraft, description: "Walls", quantity: "2", unit: "m", rate: "85" };
  storage.setItem(typedRateDraftKey("old"), JSON.stringify(oldDraft));
  assert.deepEqual(readTypedRateDraft(storage, "old"), oldDraft);
  writeTypedRateDraft(storage, "old", { ...oldDraft, conditions: { pack: "", delivery: " " } });
  assert.equal(storage.getItem(typedRateDraftKey("old")), JSON.stringify(oldDraft));
});

test("terms-only revisions keep each historical line, exact amount and unknowns after normal save and export", async () => {
  const storage = fixtureStorage();
  let session = readPriceBooks(storage, "fixture-terms");
  const entries = [terms, { ...terms, delivery: "Freight quoted separately" }, { stock: "3 days" }, undefined];
  for (const conditions of entries) {
    const added = await addTypedPricedLine(session.value, { ...rate, conditions }, date);
    assert.equal(added.reusedRate, false);
    session = persistPriceBooks(storage, session, added.library);
  }
  const reopened = readPriceBooks(storage, "fixture-terms").value;
  assert.equal(reopened.books.length, 1);
  assert.deepEqual(reopened.worksheet.map(line => line.bookRevision), [1, 2, 3, 4]);
  assert.deepEqual(reopened.worksheet.map(line => resolvePricedLine(reopened, line).row.conditions), entries);
  assert.deepEqual(reopened.worksheet.map(line => resolvePricedLine(reopened, line).amount), ["37.50", "37.50", "37.50", "37.50"]);
  const repeated = await addTypedPricedLine(reopened, { ...rate, conditions: { stock: " " } }, date);
  assert.equal(repeated.reusedRate, true);
  assert.equal(repeated.revision, 4);
  const work = parsePriceCsv(pricedWorksheetCsv(reopened), ",");
  const cells = (index: number) => ["Pack size", "Stock or lead time", "Delivery"].map(header => work.records[index].cells[work.headers.indexOf(header)]);
  assert.deepEqual(cells(0), [terms.pack, terms.stock, terms.delivery]);
  assert.deepEqual(cells(1), [terms.pack, terms.stock, "Freight quoted separately"]);
  assert.deepEqual(cells(2), ["not stated", "3 days", "not stated"]);
  assert.deepEqual(cells(3), ["not stated", "not stated", "not stated"]);
  assert.match(priceRevisionCsv(reopened.books[0], 2), /Freight quoted separately/);
  assert.match(priceConditionsText(reopened.books[0].revisions[2].rows[0].conditions), /Pack: not stated/);
});

test("each changed wording creates a revision, while repeated wording reuses the same rate", async () => {
  const input = { ...rate, conditions: terms };
  const first = await addTypedPricedLine(emptyPriceBookLibrary("fixture-field-edits"), input, date);
  for (const field of ["pack", "stock", "delivery"] as const) {
    const changed = await addTypedPricedLine(first.library, { ...input, conditions: { ...terms, [field]: terms[field] + " after review" } }, date);
    assert.equal(changed.revision, 2);
  }
  const same = await addTypedPricedLine(first.library, { ...input, quantity: "8", conditions: { ...terms, stock: " 3 days " } }, date);
  assert.equal(same.reusedRate, true);
  assert.equal(same.revision, 1);
});

test("one stated field survives unit conversion and preserves commas, quotes and embedded line breaks", async () => {
  const delivery = 'Truck, "tail lift"\nby appointment';
  const converted = typedRateToMetric({ ...rate, unit: "ft", quantity: "13.12336", rate: "13.716", conditions: { delivery } });
  assert.ok(converted.ok);
  const saved = await addTypedPricedLine(emptyPriceBookLibrary("fixture-converted"), converted.input, date);
  const line = resolvePricedLine(saved.library, saved.library.worksheet[0]);
  assert.deepEqual(line.row.conditions, { delivery });
  assert.equal(line.amount, "180.00");
  assert.equal(typedRateProblem({ ...rate, conditions: { delivery: "x".repeat(200) } }), null);
  assert.match(typedRateProblem({ ...rate, conditions: { delivery: "x".repeat(201) } }) ?? "", /delivery/i);
  await assert.rejects(buildTypedRateImport({ ...rate, conditions: { delivery: "x".repeat(201) } }, date));
});

test("a terms-only draft belongs to its project and can be cleared without recording blank conditions", () => {
  const storage = fixtureStorage();
  const draft = { ...emptyTypedRateDraft, conditions: { delivery: "Pickup after 2 pm" } };
  writeTypedRateDraft(storage, "one", draft);
  assert.deepEqual(readTypedRateDraft(storage, "one"), draft);
  assert.deepEqual(readTypedRateDraft(storage, "two"), emptyTypedRateDraft);
  writeTypedRateDraft(storage, "one", { ...emptyTypedRateDraft, conditions: { delivery: "" } });
  assert.equal(storage.getItem(typedRateDraftKey("one")), null);
});
