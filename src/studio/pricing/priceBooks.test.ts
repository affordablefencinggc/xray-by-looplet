import test from "node:test";
import assert from "node:assert/strict";
import { addPricedLine, appendPriceBookRevision, editPriceBook, emptyPriceBookLibrary, parsePriceBookLibrary,
  parsePriceCsv, persistPriceBooks, previewPriceRows, priceBookKey, priceImportSchema, priceLineAmount,
  priceConditionsText, priceRevisionCsv, pricedWorksheetCsv, pricedWorksheetTotals, readPriceBooks, removePricedLine, resolvePricedLine, suggestPriceMapping, type PriceImport } from "./priceBooks.ts";

const bookId = "00000000-0000-4000-8000-000000000001", lineId = "00000000-0000-4000-8000-000000000002";
const now = "2026-09-07T10:00:00.000Z";
const source: PriceImport = {
  metadata: { supplier: "QA supplier", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: "2026-09-07", sourceReference: "QA estimate fixture only" },
  source: { fileName: "supplier.csv", sizeBytes: 100, sha256: "a".repeat(64), delimiter: ",", headers: ["Code", "Description", "Unit", "Rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } },
  rows: [{ sourceLine: 2, stockCode: "ST-1", description: "Structural steel fixture", unit: "kg", rate: 12.345 }],
};
const create = () => appendPriceBookRevision(emptyPriceBookLibrary("job-one"), source, "Structural supplier", null, () => bookId, now);
function storageFixture() { const data = new Map<string, string>(); return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, raw: string) => { data.set(key, raw); } }; }

test("CSV handles BOM, quoted commas, escaped quotes and physical multiline provenance", () => {
  const table = parsePriceCsv('\uFEFFSKU,Item,UOM,Unit price\r\nS1,"Steel, \"\"A\"\"",kg,12.345\r\nC1,"Concrete\r\nservice",m3,140\r\n\r\nE1,Electrical service,hour,0\r\n');
  const result = previewPriceRows(table, suggestPriceMapping(table.headers));
  assert.deepEqual(result.errors, []); assert.equal(result.rows[0].description, 'Steel, "A"');
  assert.deepEqual(result.rows.map(r => r.sourceLine), [2, 3, 6]); assert.equal(result.rows[2].rate, 0);
  assert.equal(result.rows[1].unit, "m3");
});
test("separator is explicit; malformed CSV and ambiguous mapping are blocked", () => {
  const table = parsePriceCsv("Description;Unit;Rate\nEngineering service;hour;150", ";");
  assert.equal(previewPriceRows(table, { stockCode: null, description: 0, unit: 1, rate: 2 }).rows[0].rate, 150);
  assert.throws(() => parsePriceCsv('A,B\n"unfinished,2'), /unclosed/);
  assert.throws(() => parsePriceCsv('A,B\n"closed"oops,2'), /unexpected/);
  assert.match(previewPriceRows(table, { stockCode: null, description: 0, unit: 0, rate: 2 }).errors[0], /different column/);
  assert.match(previewPriceRows(table, { stockCode: null, description: 0, unit: 1, rate: 8 }).errors[0], /existing source column/);
});
test("invalid prices, missing units, duplicate SKU and irregular row lengths fail without partial save", () => {
  for (const value of ["", "-1", "1e3", "NaN", "Infinity", "$25", "1,234", "12.1234567"]) {
    const table = parsePriceCsv(`Code,Description,Unit,Rate\nA,Concrete,m3,"${value}"`);
    assert.equal(previewPriceRows(table, suggestPriceMapping(table.headers)).errors.length, 1, value);
  }
  const table = parsePriceCsv("Code,Description,Unit,Rate\nA,Steel,kg,1\na,Cable,m,2\nB,Service,,3\nC,Concrete,m3,4,extra");
  const result = previewPriceRows(table, suggestPriceMapping(table.headers));
  assert.equal(result.errors.length, 3); assert.match(result.errors[0], /Duplicate stock code/);
});
test("provenance metadata and source mapping are validated, including leap dates", () => {
  assert.ok(priceImportSchema.safeParse(source).success);
  for (const metadata of [{ ...source.metadata, supplier: "" }, { ...source.metadata, currency: "$" }, { ...source.metadata, effectiveDate: "2026-02-29" }, { ...source.metadata, taxBasis: "unspecified" }, { ...source.metadata, amountDecimals: 5 }])
    assert.equal(priceImportSchema.safeParse({ ...source, metadata }).success, false);
  assert.ok(priceImportSchema.safeParse({ ...source, metadata: { ...source.metadata, effectiveDate: "2028-02-29" } }).success);
  assert.equal(priceImportSchema.safeParse({ ...source, source: { ...source.source, sha256: "missing" } }).success, false);
  assert.equal(priceImportSchema.safeParse({ ...source, source: { ...source.source, mapping: { ...source.source.mapping, rate: 20 } } }).success, false);
});
test("revisions preserve original rates and applied worksheet references", () => {
  let library = addPricedLine(create(), bookId, 1, 2, "2", () => lineId, now);
  library = appendPriceBookRevision(library, { ...source, rows: [{ ...source.rows[0], rate: 20 }] }, "Ignored for revisions", bookId, undefined, now);
  const resolved = resolvePricedLine(library, library.worksheet[0]);
  assert.equal(resolved.amount, "24.69"); assert.equal(resolved.outdated, true); assert.equal(resolved.row.rate, 12.345);
  assert.equal(library.books[0].name, "Structural supplier"); assert.equal(library.books[0].revisions[1].rows[0].rate, 20);
  library = editPriceBook(library, bookId, { name: "Supplier renamed", archived: true });
  assert.equal(resolvePricedLine(library, library.worksheet[0]).amount, "24.69");
  assert.throws(() => addPricedLine(library, bookId, 2, 2, "1"), /active/);
  assert.throws(() => appendPriceBookRevision(library, source, "", bookId), /archived/);
  assert.equal(removePricedLine(library, lineId).worksheet.length, 0); assert.equal(library.worksheet.length, 1);
});
test("money calculation uses exact decimal arithmetic and explicit half-up rounding", () => {
  assert.equal(priceLineAmount(0.1, "3", 2), "0.30"); assert.equal(priceLineAmount(1.005, "1", 2), "1.01");
  assert.equal(priceLineAmount(0.000001, "1000000", 2), "1.00");
  assert.equal(priceLineAmount(1000000000, "1000000000", 4), "1000000000000000000.0000");
  assert.equal(priceLineAmount(2.5, "1", 0), "3"); assert.equal(priceLineAmount(2.5, "0", 2), "0.00");
  for (const quantity of ["", "-1", "1e2", "0.0000001", "1000000001", "Infinity", "1,000"]) assert.throws(() => priceLineAmount(1, quantity, 2));
  assert.throws(() => priceLineAmount(0.0000001, "1", 2)); assert.throws(() => priceLineAmount(1, "1", -1));
});
test("storage is job-scoped, preserves legacy rates and rejects stale writes", () => {
  const storage = storageFixture(); storage.setItem("xray.price-sheet.v1", "legacy untouched");
  const session = readPriceBooks(storage, "job-one"), next = create();
  const saved = persistPriceBooks(storage, session, next);
  assert.equal(saved.value.books.length, 1); assert.equal(readPriceBooks(storage, "job-two").value.books.length, 0);
  assert.equal(storage.getItem("xray.price-sheet.v1"), "legacy untouched");
  assert.throws(() => persistPriceBooks(storage, session, next), /another window/);
  assert.throws(() => parsePriceBookLibrary(saved.raw!, "job-two"), /another project/);
  const mutated = structuredClone(saved.value); mutated.revision++; mutated.books[0].revisions[0].rows[0].rate = 999;
  assert.throws(() => persistPriceBooks(storage, saved, mutated), /cannot be removed or overwritten/);
  assert.equal(storage.getItem(priceBookKey("job-one")), saved.raw);
});
test("corrupt and quota-failed storage is preserved; no phantom saved revision", () => {
  const storage = storageFixture(); storage.setItem(priceBookKey("job-one"), "broken");
  const blocked = readPriceBooks(storage, "job-one"); assert.equal(blocked.blocked, true);
  assert.throws(() => persistPriceBooks(storage, blocked, create()), /blocked/); assert.equal(storage.getItem(priceBookKey("job-one")), "broken");
  const fresh = readPriceBooks(storageFixture(), "job-one");
  assert.throws(() => persistPriceBooks({ getItem: () => null, setItem: () => { throw Error("Quota exceeded"); } }, fresh, create()), /Quota/);
  assert.equal(fresh.value.books.length, 0);
});
test("export records provenance and escapes spreadsheet formulas", () => {
  const library = appendPriceBookRevision(emptyPriceBookLibrary("job-one"), { ...source, rows: [{ ...source.rows[0], description: '=HYPERLINK("bad")' }] }, "Export QA", null, () => bookId, now);
  const csv = priceRevisionCsv(library.books[0], 1);
  assert.ok(csv.includes('"\'=HYPERLINK(""bad"")"')); assert.ok(csv.includes("a".repeat(64)));
  assert.ok(csv.includes('"AUD","exclusive","10","QA supplier","2026-09-07"')); assert.ok(csv.includes('"2","Export QA","1"'));
});
test("worksheet totals sum rounded lines and keep currencies and tax bases separate", () => {
  let library = addPricedLine(create(), bookId, 1, 2, "1", () => lineId, now);
  const secondBook = "00000000-0000-4000-8000-000000000003", thirdBook = "00000000-0000-4000-8000-000000000004";
  library = appendPriceBookRevision(library, { ...source, metadata: { ...source.metadata, currency: "USD" } }, "US engineering", null, () => secondBook, now);
  library = appendPriceBookRevision(library, { ...source, metadata: { ...source.metadata, taxBasis: "inclusive" } }, "Electrical", null, () => thirdBook, now);
  library = addPricedLine(library, bookId, 1, 2, "1", () => "00000000-0000-4000-8000-000000000005", now);
  library = addPricedLine(library, secondBook, 1, 2, "1", () => "00000000-0000-4000-8000-000000000006", now);
  library = addPricedLine(library, thirdBook, 1, 2, "1", () => "00000000-0000-4000-8000-000000000007", now);
  const totals = pricedWorksheetTotals(library); assert.equal(totals.length, 3); assert.equal(totals[0].amount, "24.70");
  assert.equal(totals[1].currency, "USD"); assert.equal(totals[2].taxBasis, "inclusive");
  const csv = pricedWorksheetCsv(library); assert.ok(csv.includes('1,"kg",12.345,12.35,"AUD","exclusive"')); assert.ok(csv.includes(source.source.sha256));
});

test("E-02: each bad row is reported once by its physical line in plain words, with no schema jargon", () => {
  const table = parsePriceCsv("SKU,Description,Unit,Rate\nQA-1,Synthetic ok,ea,5\nQA-2,Synthetic no unit,,7\nQA-3,Synthetic bad rate,ea,abc\nQA-4,Synthetic negative,ea,-3\n");
  const result = previewPriceRows(table, { stockCode: 0, description: 1, unit: 2, rate: 3 });
  assert.equal(result.rows.length, 1, "only the valid row is kept");
  assert.deepEqual(result.errors.map(e => e.split(":")[0]), ["Line 3", "Line 4", "Line 5"]);
  assert.equal(result.errors[0], "Line 3: Supplier unit is required.");
  assert.ok(result.errors.every(e => !/Too small|expected string/.test(e)));
});

test("P-05: pack size, stock and delivery are read in the supplier's own words, and a blank cell stays not stated", () => {
  const csv = "Code,Description,Unit,Rate,Pack size,Lead time,Delivery\r\nP-1,Synthetic post,ea,20,Bundle of 10,In stock,Included within 20 km\r\nR-1,Synthetic rail,m,7.5,,5 working days,\r\nS-1,Synthetic screw,ea,0.12,,,\r\n";
  const table = parsePriceCsv(csv);
  const mapping = suggestPriceMapping(table.headers);
  assert.deepEqual(mapping, { stockCode: 0, description: 1, unit: 2, rate: 3, pack: 4, stock: 5, delivery: 6 });
  const result = previewPriceRows(table, mapping);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.rows.map(row => row.conditions ?? null), [
    { pack: "Bundle of 10", stock: "In stock", delivery: "Included within 20 km" }, { stock: "5 working days" }, null]);
  assert.equal("conditions" in result.rows[2], false, "a row with no stated condition carries no conditions field");
  assert.equal(priceConditionsText(result.rows[1].conditions), "Pack: not stated · Stock: 5 working days · Delivery: not stated");
  assert.equal(priceConditionsText(undefined), "Pack: not stated · Stock: not stated · Delivery: not stated");
  // Saved through the import boundary and read back from storage unchanged.
  const imported = priceImportSchema.parse({ ...source, source: { ...source.source, headers: table.headers, mapping }, rows: result.rows });
  const library = appendPriceBookRevision(emptyPriceBookLibrary("job-1"), imported, "Synthetic supplier", null, () => bookId, now);
  const reread = parsePriceBookLibrary(JSON.stringify(library), "job-1");
  assert.deepEqual(reread.books[0].revisions[0].rows.map(row => row.conditions ?? null), result.rows.map(row => row.conditions ?? null));
  const exported = priceRevisionCsv(reread.books[0], 1).split("\r\n");
  assert.ok(exported[0].endsWith('"Pack size","Stock or lead time","Delivery"'));
  assert.ok(exported[2].endsWith('"not stated","5 working days","not stated"'));
  // The priced worksheet export carries the rate's conditions with the line.
  const priced = pricedWorksheetCsv(addPricedLine(reread, bookId, 1, 2, "12", () => lineId, now)).split("\r\n");
  assert.ok(priced[0].endsWith('"Quantity source","Pack size","Stock or lead time","Delivery"'));
  assert.ok(priced[1].endsWith('"entered","Bundle of 10","In stock","Included within 20 km"'));
});

test("P-05: sheets without condition columns import and export exactly as before", () => {
  const table = parsePriceCsv("Code,Description,Unit,Rate\r\nP-1,Synthetic post,ea,20\r\n");
  const mapping = suggestPriceMapping(table.headers);
  assert.deepEqual(mapping, { stockCode: 0, description: 1, unit: 2, rate: 3 });
  const rows = previewPriceRows(table, mapping).rows;
  assert.deepEqual(rows, [{ sourceLine: 2, stockCode: "P-1", description: "Synthetic post", unit: "ea", rate: 20 }]);
  const library = appendPriceBookRevision(emptyPriceBookLibrary("job-1"), priceImportSchema.parse({ ...source, source: { ...source.source, headers: table.headers, mapping }, rows }), "Synthetic supplier", null, () => bookId, now);
  assert.ok(priceRevisionCsv(library.books[0], 1).split("\r\n")[0].endsWith('"Source worksheet","Header row"'));
});

test("P-05: conditions are validated and never inferred", () => {
  const row = { sourceLine: 2, stockCode: "P-1", description: "Synthetic post", unit: "ea", rate: 20 };
  const parse = (conditions: unknown) => priceImportSchema.safeParse({ ...source, rows: [{ ...row, conditions }] }).success;
  assert.equal(parse({ pack: "Bundle of 10" }), true);
  assert.equal(parse({}), false, "an empty conditions object is refused; leave it out instead");
  assert.equal(parse({ pack: "   " }), false);
  assert.equal(parse({ colour: "red" }), false);
  assert.equal(parse({ pack: "x".repeat(201) }), false);
  // A condition column mapped onto a field that is already used is refused, and an unused heading is not guessed.
  assert.equal(previewPriceRows(parsePriceCsv("Code,Description,Unit,Rate\r\nP-1,Post,ea,20\r\n"), { stockCode: 0, description: 1, unit: 2, rate: 3, pack: 3 }).errors.length > 0, true);
  assert.deepEqual(suggestPriceMapping(["Description", "Unit", "Rate", "Notes"]), { stockCode: null, description: 0, unit: 1, rate: 2 });
  // A heading already taken by a required field (here the description fallback) is never also suggested as a condition.
  assert.deepEqual(suggestPriceMapping(["Stock", "Unit", "Rate"]), { stockCode: null, description: 0, unit: 1, rate: 2 });
});

test("P-06: imported sheets keep quoted-only (POA) rates distinct from missing rates and never coerce them to zero", () => {
  const csv = "Code,Description,Unit,Rate\r\nP-1,Standard post,ea,25.50\r\nP-2,Custom architectural gate,ea,POA\r\nP-3,Acoustic panel,m2,Quoted only\r\n";
  const table = parsePriceCsv(csv);
  const mapping = suggestPriceMapping(table.headers);
  const preview = previewPriceRows(table, mapping);
  assert.deepEqual(preview.errors, []);
  assert.equal(preview.rows.length, 3);
  assert.deepEqual(preview.rows[0], { sourceLine: 2, stockCode: "P-1", description: "Standard post", unit: "ea", rate: 25.5 });
  assert.deepEqual(preview.rows[1], { sourceLine: 3, stockCode: "P-2", description: "Custom architectural gate", unit: "ea", rate: null, pricingBasis: "quoted-only" });
  assert.deepEqual(preview.rows[2], { sourceLine: 4, stockCode: "P-3", description: "Acoustic panel", unit: "m2", rate: null, pricingBasis: "quoted-only" });

  // Blank/missing rate is still rejected (not silently treated as quoted-only or 0).
  const blank = previewPriceRows(parsePriceCsv("Code,Description,Unit,Rate\r\nP-4,Missing price,ea,\r\n"), mapping);
  assert.equal(blank.rows.length, 0);
  assert.equal(blank.errors.length, 1);

  // Saving the book preserves quoted-only rows; adding a quoted-only row to numeric worksheet lines is refused.
  let library = appendPriceBookRevision(
    emptyPriceBookLibrary("job-p06"),
    priceImportSchema.parse({ ...source, source: { ...source.source, headers: table.headers, mapping }, rows: preview.rows }),
    "Supplier sheet", null, () => bookId, now,
  );
  assert.throws(() => addPricedLine(library, bookId, 1, 3, "2", () => lineId, now), /quoted-only/i);
  library = addPricedLine(library, bookId, 1, 2, "2", () => lineId, now);
  assert.deepEqual(pricedWorksheetTotals(library).map(t => [t.currency, t.amount, t.count]), [["AUD", "51.00", 1]]);
  const exported = priceRevisionCsv(library.books[0], 1).split("\r\n");
  assert.ok(exported[2].includes('"Quoted only"'));
  assert.equal(exported[2].includes('"0.00"'), false);
});
