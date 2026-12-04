import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { priceRevisionCsv, pricedWorksheetCsv, pricedWorksheetTable, resolvePricedLine } from "../../../src/studio/pricing/priceBooks.ts";
import { buildTypedRateImport, typedRateCsv } from "../../../src/studio/pricing/typedRate.ts";
import { digest, expected, makeP05Fixture, moment, typedInput } from "./fixture.mjs";

function csvExport(text) {
  const code = 'import sys,csv,io,json; r=csv.DictReader(io.StringIO(sys.stdin.buffer.read().decode("utf-8-sig"),newline="")); print(json.dumps({"headers":r.fieldnames,"rows":list(r)}))';
  return JSON.parse(execFileSync("python", ["-X", "utf8", "-c", code], { input: text, encoding: "utf8" }));
}
const options = { today: "2026-12-04", now: moment };
const fields = ["Pack size", "Stock or lead time", "Delivery"];
const terms = row => fields.map(field => row[field]);

test("P-05 an imported row keeps supplied pack and delivery, missing stock, own tax, and matching source bytes through a fresh store", async () => {
  const { library } = await makeP05Fixture();
  const r = resolvePricedLine(library, library.worksheet[0]);
  assert.deepEqual(r.row.conditions, expected.imported);
  assert.deepEqual([r.revision.metadata.taxBasis, r.amount, r.revision.source.sizeBytes, r.revision.source.sha256],
    ["inclusive", "17.50", 115, expected.importedSha256]);
  const csv = csvExport(priceRevisionCsv(r.book, 1));
  assert.deepEqual(terms(csv.rows[0]), ["Carton of 4", "not stated", "Local only"]);
});

test("P-05 missing, empty and whitespace-only typed terms preserve the historical 49-byte CSV, hash and column map", async () => {
  for (const conditions of [undefined, {}, { pack: "", stock: " ", delivery: "\t" }]) {
    const source = typedRateCsv("Fixture cleat", "each", "12.50", conditions);
    const got = await buildTypedRateImport({ ...typedInput, conditions }, options);
    assert.equal(source, expected.legacySource);
    assert.equal(digest(source), expected.legacySha256);
    assert.deepEqual([got.source.sha256, got.source.sizeBytes, got.source.headers], [expected.legacySha256, 49, ["Description", "Unit", "Rate"]]);
    assert.deepEqual(got.source.mapping, { stockCode: null, description: 0, unit: 1, rate: 2 });
    assert.equal(Object.hasOwn(got.rows[0], "conditions"), false);
  }
  const { library, steps } = await makeP05Fixture();
  const book = library.books.find(book => book.id === steps[0].bookId);
  assert.equal(csvExport(priceRevisionCsv(book, 1)).headers.includes(fields[0]), false);
});

test("P-05 supplied estimator terms have independently predicted quoted source bytes and preserve unstated fields", async () => {
  for (const [conditions, source, hash, length] of [
    [expected.original, expected.originalSource, expected.originalSha256, 109],
    [expected.changed, expected.changedSource, expected.changedSha256, 136],
  ]) {
    const got = await buildTypedRateImport({ ...typedInput, conditions }, options);
    assert.equal(typedRateCsv("Fixture cleat", "each", "12.50", conditions), source);
    assert.equal(digest(source), hash);
    assert.deepEqual([got.source.sha256, got.source.sizeBytes, got.rows[0].conditions], [hash, length, conditions]);
    assert.equal(got.metadata.supplier, "Entered by the estimator");
    assert.deepEqual(got.source.mapping, { stockCode: null, description: 0, unit: 1, rate: 2, pack: 3, stock: 4, delivery: 5 });
  }
});

test("P-05 a changed stock phrase alone advances the source revision, an unchanged phrase reuses it, and each price reopens at its original amount", async () => {
  const { library, steps } = await makeP05Fixture();
  assert.equal(new Set(steps.map(step => step.bookId)).size, 1);
  assert.deepEqual(steps.map(({ revision, reused }) => [revision, reused]), [[1, false], [2, false], [3, false], [3, true]]);
  assert.deepEqual(library.worksheet.slice(1).map(line => {
    const r = resolvePricedLine(library, line);
    return [line.bookRevision, line.quantity, r.row.rate, r.amount, r.revision.metadata.taxBasis, r.row.conditions];
  }), [
    [1, "3", 12.5, "37.50", "exclusive", undefined],
    [2, "3", 12.5, "37.50", "exclusive", expected.original],
    [3, "3", 12.5, "37.50", "exclusive", expected.changed],
    [3, "2", 12.5, "25.00", "exclusive", expected.changed],
  ]);
});

test("P-05 independent CSV readback and worksheet table retain the actual terms by revision for imported, legacy and newly typed lines", async () => {
  const { library, steps } = await makeP05Fixture();
  const all = csvExport(pricedWorksheetCsv(library));
  const expectedRows = [
    ["Carton of 4", "not stated", "Local only"], ["not stated", "not stated", "not stated"],
    ["Box of 8, zinc", "not stated", "Collect at depot"],
    ["Box of 8, zinc", 'Awaiting "Monday" count', "Collect at depot"],
    ["Box of 8, zinc", 'Awaiting "Monday" count', "Collect at depot"],
  ];
  assert.deepEqual(all.rows.map(terms), expectedRows);
  const table = pricedWorksheetTable(library);
  assert.deepEqual(table.columns.slice(-3).map(column => column.header), fields);
  assert.deepEqual(table.rows.map(row => row.slice(-3)), expectedRows);
  const book = library.books.find(book => book.id === steps[0].bookId);
  for (const [revision, expectedIndex] of [[2, 2], [3, 3]]) {
    const row = csvExport(priceRevisionCsv(book, revision)).rows[0];
    assert.deepEqual(terms(row), expectedRows[expectedIndex]);
    assert.equal(row["Tax basis"], "exclusive");
    assert.equal(row["Source SHA-256"], revision === 2 ? expected.originalSha256 : expected.changedSha256);
  }
});
