import test from "node:test";
import assert from "node:assert/strict";
import { emptyPriceBookLibrary, parsePriceBookLibrary, parsePriceCsv, persistPriceBooks, previewPriceRows, priceImportSchema, pricedWorksheetTotals, readPriceBooks, resolvePricedLine } from "./priceBooks.ts";
import { buildQuoteDraft } from "./quotePdf.ts";
import { addTypedPricedLine, buildTypedRateImport, localDate, typedRateCsv, typedRateProblem, TYPED_RATE_SUPPLIER } from "./typedRate.ts";

const ids = () => { let n = 0; return () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}` as ReturnType<typeof crypto.randomUUID>; };
const opts = (today = "2026-10-26") => ({ today, now: `${today}T01:00:00.000Z`, makeId: ids() });
const walls = { description: "Walls", unit: "m", rate: "85", quantity: "22.13" };

test("a typed rate is saved as a real price book revision with honest provenance", async () => {
  const incoming = await buildTypedRateImport(walls, opts());
  assert.equal(priceImportSchema.safeParse(incoming).success, true);
  assert.equal(incoming.metadata.supplier, TYPED_RATE_SUPPLIER);
  assert.match(incoming.metadata.sourceReference, /Typed in X-Ray on 2026-10-26; not from a supplier price sheet/);
  assert.equal(incoming.metadata.effectiveDate, "2026-10-26");
  assert.equal(incoming.source.fileName, "Typed in X-Ray - Walls");
  // The source is the one-row CSV the typed values make: hand-written here, so the test does not trust the module's own text.
  const csv = "Description,Unit,Rate\r\nWalls,m,85\r\n";
  assert.equal(typedRateCsv("Walls", "m", "85"), csv);
  assert.equal(incoming.source.sizeBytes, csv.length);
  // SHA-256 of exactly those 35 bytes, computed with `sha256sum` and with node:crypto, not with the module under test.
  assert.equal(incoming.source.sha256, "cbc4cb86cf94d18f4fbb242cb04216a93f72ebc118c3ceb69167605f5f32dd83");
  // Re-reading that CSV through the ordinary importer gives the same row.
  const again = previewPriceRows(parsePriceCsv(csv, ","), incoming.source.mapping);
  assert.deepEqual(again.rows, incoming.rows);
  assert.deepEqual(incoming.rows, [{ sourceLine: 2, stockCode: "", description: "Walls", unit: "m", rate: 85 }]);
});

test("22.13 m at a typed 85.00 is AUD 1881.05, by hand: 22.13 x 85 = 1881.05", async () => {
  const result = await addTypedPricedLine(emptyPriceBookLibrary("job"), walls, opts());
  const library = parsePriceBookLibrary(JSON.stringify(result.library), "job");
  assert.equal(library.books.length, 1);
  assert.equal(library.books[0].name, "Typed rate: Walls");
  assert.equal(library.worksheet.length, 1);
  assert.equal(library.worksheet[0].quantity, "22.13");
  assert.equal(resolvePricedLine(library, library.worksheet[0]).amount, "1881.05");
  assert.deepEqual(pricedWorksheetTotals(library).map(t => [t.currency, t.amount, t.taxBasis, t.count]), [["AUD", "1881.05", "unspecified", 1]]);
  assert.match(result.message, /Added 22\.13 m of Walls at AUD 85 = AUD 1881\.05\. The rate is marked as typed by you, not from a supplier sheet\./);
});

test("the same rate again adds a second line on the saved rate, not a second book", async () => {
  const o = opts();
  const first = await addTypedPricedLine(emptyPriceBookLibrary("job"), walls, o);
  const second = await addTypedPricedLine(first.library, { ...walls, quantity: "10" }, o);
  assert.equal(second.reusedRate, true);
  assert.equal(second.library.books.length, 1);
  assert.equal(second.library.books[0].revisions.length, 1);
  assert.equal(second.library.worksheet.length, 2);
  // 22.13 x 85 = 1881.05 and 10 x 85 = 850.00, so 2731.05
  assert.equal(pricedWorksheetTotals(second.library)[0].amount, "2731.05");
});

test("a different rate for the same description is a new revision; the earlier line stays on its old rate and says so", async () => {
  const o = opts();
  const first = await addTypedPricedLine(emptyPriceBookLibrary("job"), walls, o);
  const second = await addTypedPricedLine(first.library, { ...walls, rate: "90", quantity: "10" }, o);
  assert.equal(second.reusedRate, false);
  assert.equal(second.library.books.length, 1);
  assert.equal(second.library.books[0].revisions.length, 2);
  const [early, late] = second.library.worksheet.map(line => resolvePricedLine(second.library, line));
  assert.equal(early.amount, "1881.05");   // 22.13 x 85
  assert.equal(early.outdated, true);
  assert.equal(late.amount, "900.00");     // 10 x 90
  assert.equal(late.outdated, false);
});

test("a different tax basis is a different rate, so totals never mix tax bases", async () => {
  const o = opts();
  const first = await addTypedPricedLine(emptyPriceBookLibrary("job"), walls, o);
  const second = await addTypedPricedLine(first.library, { ...walls, taxBasis: "exclusive", taxPercent: "10" }, o);
  assert.equal(second.reusedRate, false);
  const totals = pricedWorksheetTotals(second.library);
  assert.equal(totals.length, 2);
  assert.deepEqual(totals.map(t => [t.taxBasis, t.taxPercent]).sort(), [["exclusive", 10], ["unspecified", null]]);
});

test("a leading dollar sign is dropped, a comma or letter is refused, and a refusal changes nothing", async () => {
  const library = emptyPriceBookLibrary("job");
  const dollars = await addTypedPricedLine(library, { ...walls, rate: "$85.5" }, opts());
  assert.equal(dollars.library.books[0].revisions[0].rows[0].rate, 85.5);
  for (const [patch, message] of [
    [{ description: "  " }, /Type what the line is/],
    [{ unit: "" }, /Type the unit/],
    [{ rate: "" }, /Type your rate/],
    [{ rate: "1,250" }, /plain number such as 85\.50/],
    [{ rate: "85 per m" }, /plain number such as 85\.50/],
    [{ rate: "-5" }, /plain number such as 85\.50/],
    [{ rate: "1.1234567" }, /plain number such as 85\.50/],
    [{ quantity: "" }, /Type the quantity/],
    [{ quantity: "1e3" }, /plain number such as 22\.13/],
    [{ quantity: "-2" }, /plain number such as 22\.13/],
    [{ quantity: "1000000001" }, /too large/],
    [{ taxBasis: "exclusive", taxPercent: "abc" }, /tax percent/],
    [{ taxBasis: "exclusive", taxPercent: "101" }, /tax percent/],
    [{ currency: "dollars" }, /three-letter/],
  ] as const) {
    const input = { ...walls, ...patch };
    assert.match(typedRateProblem(input) ?? "", message, JSON.stringify(patch));
    await assert.rejects(() => addTypedPricedLine(library, input, opts()), message, JSON.stringify(patch));
  }
});

test("a description with a comma, a quote or a line break survives the CSV round trip", async () => {
  const description = 'Wall, "external" & plinth';
  const incoming = await buildTypedRateImport({ ...walls, description }, opts());
  assert.equal(incoming.rows[0].description, description);
  assert.equal(typedRateCsv(description, "m", "85"), 'Description,Unit,Rate\r\n"Wall, ""external"" & plinth",m,85\r\n');
});

test("the date on a typed rate is the local day, not the UTC day", () => {
  assert.equal(localDate(new Date(2026, 9, 26, 3, 30)), "2026-10-26");
  assert.equal(localDate(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
});

test("a quote made from a typed rate says who typed it, in the quote itself", async () => {
  const added = await addTypedPricedLine(emptyPriceBookLibrary("job"), walls, opts());
  const draft = buildQuoteDraft(added.library, { from: "Synthetic Builder", customer: "Synthetic Client", siteAddress: "", reference: "Q-1", validDays: 30, notes: "" }, null, new Date(2026, 9, 26, 9, 0));
  assert.equal(draft.lines.length, 1);
  assert.equal(draft.lines[0].amount, "1881.05");
  assert.equal(draft.lines[0].description, "Walls");
  const provenance = JSON.stringify(draft);
  assert.match(provenance, /Typed rate: Walls revision 1/);
  assert.match(provenance, /Typed by you/);
  assert.match(provenance, /effective 2026-10-26/);
});

test("each typed line is exactly one library revision, so it saves through the same lock and revision check as every other change", async () => {
  const data = new Map<string, string>();
  const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, raw: string) => { data.set(key, raw); } };
  let session = readPriceBooks(storage, "job");
  const o = opts();
  for (const patch of [{}, { quantity: "10" }, { rate: "90", quantity: "10" }]) {
    const added = await addTypedPricedLine(session.value, { ...walls, ...patch }, o);
    assert.equal(added.library.revision, session.value.revision + 1);
    session = persistPriceBooks(storage, session, added.library);
  }
  assert.equal(session.value.revision, 3);
  assert.equal(readPriceBooks(storage, "job").value.worksheet.length, 3);
  assert.equal(pricedWorksheetTotals(readPriceBooks(storage, "job").value)[0].amount, "3631.05"); // 1881.05 + 850.00 + 900.00
});
