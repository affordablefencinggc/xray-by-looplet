// The reader-day tests below need a zone whose calendar day differs from UTC for part of the day; a test file runs in its own process, so this affects no other suite.
process.env.TZ = "Australia/Brisbane";
import test from "node:test";
import assert from "node:assert/strict";
import { emptyPriceBookLibrary, parsePriceBookLibrary, priceBookLibrarySchema, parsePriceCsv, persistPriceBooks, previewPriceRows, priceImportSchema, pricedWorksheetTotals, readPriceBooks, resolvePricedLine } from "./priceBooks.ts";
import { buildQuoteDraft, issueQuote, quoteDraftPdf } from "./quotePdf.ts";
import { emptyTypedRateDraft, readTypedRateDraft, typedRateDraftKey, writeTypedRateDraft } from "./typedRateDraft.ts";
import { addTypedPricedLine, addTypedQuotedOnlyRate, buildTypedRateImport, isTypedRateSupplier, localDate, typedRateBookName, typedRateCsv, typedRateProblem, TYPED_RATE_SUPPLIER } from "./typedRate.ts";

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
  assert.equal(library.books[0].name, "Typed rate: Walls (m)");
  assert.equal(library.worksheet.length, 1);
  assert.equal(library.worksheet[0].quantity, "22.13");
  assert.equal(resolvePricedLine(library, library.worksheet[0]).amount, "1881.05");
  assert.deepEqual(pricedWorksheetTotals(library).map(t => [t.currency, t.amount, t.taxBasis, t.count]), [["AUD", "1881.05", "unspecified", 1]]);
  assert.match(result.message, /Added 22\.13 m of Walls at AUD 85 = AUD 1881\.05\. The rate is saved as your own rate, not a supplier price\./);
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
    [{ rate: "0" }, /rate is 0, which would price this line at nothing/],
    [{ rate: "0.00" }, /rate is 0, which would price this line at nothing/],
    [{ rate: "1,250" }, /plain number such as 85\.50/],
    [{ rate: "85 per m" }, /plain number such as 85\.50/],
    [{ rate: "-5" }, /plain number such as 85\.50/],
    [{ rate: "1.1234567" }, /plain number such as 85\.50/],
    [{ quantity: "" }, /Type the quantity/],
    [{ quantity: "0" }, /quantity is 0, which would price nothing/],
    [{ quantity: "0.000" }, /quantity is 0, which would price nothing/],
    [{ description: "x".repeat(301) }, /301 characters; the most is 300/],
    [{ unit: "u".repeat(41) }, /41 characters; the most is 40/],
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
  const provenance = draft.provenance.join(" "); // the printed basis lines; the stored basis keeps the file name and hash for the record
  assert.match(provenance, /Typed rate: Walls \(m\) revision 1/);
  assert.match(provenance, /rate entered by the estimator, effective 2026-10-26; not from a supplier price sheet/);
  // Nothing that only makes sense to the estimator goes to the customer: no "you", no file name, no hash.
  assert.doesNotMatch(provenance, /Typed by you|Typed in X-Ray|SHA-256|cbc4cb86/);
  const printed = await pdfPages(await quoteDraftPdf(draft));
  assert.doesNotMatch(printed, /Typed by you|Typed in X-Ray|SHA-256|cbc4cb86/);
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

test("the same description with another unit is another book: a rate per m2 is not a newer price than a rate per m", async () => {
  const o = opts();
  const perM = await addTypedPricedLine(emptyPriceBookLibrary("job"), walls, o);
  const perM2 = await addTypedPricedLine(perM.library, { ...walls, unit: "m2", rate: "120", quantity: "5" }, o);
  assert.equal(perM2.library.books.length, 2);
  assert.deepEqual(perM2.library.books.map(b => b.name).sort(), ["Typed rate: Walls (m)", "Typed rate: Walls (m2)"]);
  assert.deepEqual(perM2.library.books.map(b => b.revisions.length), [1, 1]);
  const lines = perM2.library.worksheet.map(line => resolvePricedLine(perM2.library, line));
  assert.deepEqual(lines.map(l => l.outdated), [false, false]);
  assert.deepEqual(lines.map(l => l.amount), ["1881.05", "600.00"]); // 22.13 x 85 and 5 x 120
});

test("case and extra spaces do not make a new rate: Walls, walls and '  walls  ' are one saved rate", async () => {
  const o = opts();
  const first = await addTypedPricedLine(emptyPriceBookLibrary("job"), walls, o);
  const second = await addTypedPricedLine(first.library, { ...walls, description: "  walls  ", unit: "M", quantity: "1" }, o);
  assert.equal(second.reusedRate, true);
  assert.equal(second.library.books.length, 1);
  assert.equal(second.library.books[0].revisions.length, 1);
  assert.equal(second.library.books[0].revisions[0].rows[0].description, "Walls"); // the first spelling is the one kept
  assert.equal(second.library.worksheet.length, 2);
  assert.equal(resolvePricedLine(second.library, second.library.worksheet[0]).outdated, false);
});

test("a rate typed before the supplier wording changed is still found as a typed rate", async () => {
  const o = opts();
  const first = await addTypedPricedLine(emptyPriceBookLibrary("job"), walls, o);
  const legacy = priceBookLibrarySchema.parse({ ...first.library, books: first.library.books.map(b => ({ ...b, revisions: b.revisions.map(r => ({ ...r, metadata: { ...r.metadata, supplier: "Typed by you" } })) })) });
  assert.equal(isTypedRateSupplier("Typed by you"), true);
  assert.equal(isTypedRateSupplier("Entered by the estimator"), true);
  assert.equal(isTypedRateSupplier("A real supplier"), false);
  const again = await addTypedPricedLine(legacy, { ...walls, quantity: "1" }, o);
  assert.equal(again.library.books.length, 1);
  assert.equal(again.library.books[0].revisions.length, 1);
});

test("a long description gets a book name within 120 characters, and two long descriptions that share their start do not share a book", async () => {
  const o = opts(), start = "Wall framing, 90 mm studs at 600 mm centres, including noggings, bracing, plates and fixings to engineer details ".repeat(2);
  const a = start + "north elevation", b = start + "south elevation";
  assert.ok(typedRateBookName(a, "m").length <= 120);
  assert.notEqual(typedRateBookName(a, "m"), typedRateBookName(b, "m"));
  assert.match(typedRateBookName(a, "m"), /\.\.\. #[0-9a-f]{6} \(m\)$/);
  const first = await addTypedPricedLine(emptyPriceBookLibrary("job"), { ...walls, description: a }, o);
  const second = await addTypedPricedLine(first.library, { ...walls, description: b }, o);
  assert.equal(second.library.books.length, 2);
  // And the same long description finds its own book again.
  const third = await addTypedPricedLine(second.library, { ...walls, description: a, quantity: "2" }, o);
  assert.equal(third.library.books.length, 2);
  assert.equal(third.reusedRate, true);
});

async function pdfPages(bytes: Uint8Array) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs"), task = getDocument({ data: bytes }), doc = await task.promise;
  const parts: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) parts.push((await (await doc.getPage(n)).getTextContent()).items.map(i => "str" in i ? i.str : "").join(" "));
  await task.destroy();
  return parts.join(" ");
}
const quoteDetails = { from: "Synthetic Builder", customer: "Synthetic Client", siteAddress: "", reference: "Q-1", validDays: 30, notes: "" };

test("a quote with mixed lines including 'not sure' produces a single AUD total and flags 'not sure' lines for review", async () => {
  const o = opts();
  let library = (await addTypedPricedLine(emptyPriceBookLibrary("job"), { ...walls, description: "Framing", unit: "m", rate: "100", quantity: "2", taxBasis: "exclusive", taxPercent: "10" }, o)).library;
  library = (await addTypedPricedLine(library, { ...walls, description: "Lining", unit: "m2", rate: "50", quantity: "4" }, o)).library;
  const text = await pdfPages(await quoteDraftPdf(buildQuoteDraft(library, quoteDetails, null, new Date(2026, 9, 26, 9, 0))));
  assert.match(text, /Total \(tax basis needs review, not sure\)\s+AUD 400\.00/);
  assert.match(text, /Tax basis needs review \(not sure\)/);
  assert.match(text, /Resolve tax basis \('not sure'\) on all quote lines before issuing\./);
});

test("a quote whose lines all have the tax basis not stated ('not sure') shows the total with review warning", async () => {
  const added = await addTypedPricedLine(emptyPriceBookLibrary("job"), walls, opts());
  const text = await pdfPages(await quoteDraftPdf(buildQuoteDraft(added.library, quoteDetails, null, new Date(2026, 9, 26, 9, 0))));
  assert.match(text, /Total \(tax basis needs review, not sure\)\s+AUD 1,881\.05/);
  assert.match(text, /Resolve tax basis \('not sure'\) on all quote lines before issuing\./);
  assert.doesNotMatch(text, /Totals by tax treatment/);
});

test("the quote states where the quantities came from, and dates it by the reader's day", async () => {
  const added = await addTypedPricedLine(emptyPriceBookLibrary("job"), { ...walls, taxBasis: "exclusive", taxPercent: "10" }, opts());
  const when = new Date(2026, 9, 26, 0, 30); // half past midnight on the 26th, local: the UTC day is the 25th in Brisbane
  const text = await pdfPages(await quoteDraftPdf(buildQuoteDraft(added.library, quoteDetails, null, when)));
  assert.match(text, /All quantities entered by the estimator\./);
  assert.match(text, /Quantities require site verification\./);
  assert.doesNotMatch(text, /Quantities come from drawing takeoff/);
  assert.equal((text.match(/entered by the estimator/g) ?? []).length, 2, "the origin is said once in the basis (the rate line and the quantity line), not repeated in the closing sentence");
  assert.match(text, /Prepared:\s+2026-10-26/);
  const issued = issueQuote(added.library, quoteDetails, null, when, () => "00000000-0000-4000-8000-0000000000aa").issuedQuotes![0];
  const issuedText = await pdfPages(await quoteDraftPdf(issued));
  assert.match(issuedText, /Issued:\s+2026-10-26/);
  assert.match(issuedText, /Record details \(for your files; not needed to read the quote\)/);
  assert.ok(issuedText.indexOf("Record details") > issuedText.indexOf("Basis of this issued quote"), "the technical record comes after the quote, not in the middle of it");
  assert.match(issuedText, /Issue ID: 00000000-0000-4000-8000-0000000000aa/);
  assert.match(issuedText, /Issued at \(UTC\): \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/);
});

test("a description with no spaces is broken inside its column on the quote, not run off the page, and the customer never sees the book fingerprint", async () => {
  const o = opts(), long = "L".repeat(300);
  const added = await addTypedPricedLine(emptyPriceBookLibrary("job"), { ...walls, description: long }, o);
  const draft = buildQuoteDraft(added.library, quoteDetails, null, new Date(2026, 9, 26, 9, 0));
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs"), task = getDocument({ data: await quoteDraftPdf(draft) }), doc = await task.promise;
  const page = await doc.getPage(1), content = await page.getTextContent(), pageWidth = page.view[2];
  const right = Math.max(...content.items.filter(i => "str" in i && i.str.trim()).map(i => (i as { transform: number[]; width: number }).transform[4] + (i as { width: number }).width));
  await task.destroy();
  assert.ok(right <= pageWidth - 40, `the widest text ends at ${right.toFixed(1)} of a ${pageWidth.toFixed(1)} wide page`);
  const text = await pdfPages(await quoteDraftPdf(draft));
  assert.doesNotMatch(text, /#[0-9a-f]{6}/, "the internal fingerprint of a long book name is not printed");
});

test("issuing blocks 'not sure' lines, and a sealed quote over resolved mixed tax lines shows unified AUD total", async () => {
  const o = opts();
  let libWithUnsure = (await addTypedPricedLine(emptyPriceBookLibrary("job"), { ...walls, description: "Framing", unit: "m", rate: "100", quantity: "2", taxBasis: "exclusive", taxPercent: "10" }, o)).library;
  libWithUnsure = (await addTypedPricedLine(libWithUnsure, { ...walls, description: "Lining", unit: "m2", rate: "50", quantity: "4" }, o)).library;
  const seal = { approvedBy: "Synthetic Approver", basis: "", exclusions: ["Site clearing"], revisionLabel: "Rev A", targetCurrency: null };
  assert.throws(() => issueQuote(libWithUnsure, quoteDetails, null, new Date(2026, 9, 26, 9, 0), () => "00000000-0000-4000-8000-0000000000bb", seal), /Resolve tax basis \('not sure'\) on all quote lines before issuing\./);

  let library = (await addTypedPricedLine(emptyPriceBookLibrary("job"), { ...walls, description: "Framing", unit: "m", rate: "100", quantity: "2", taxBasis: "exclusive", taxPercent: "10" }, o)).library;
  library = (await addTypedPricedLine(library, { ...walls, description: "Lining", unit: "m2", rate: "50", quantity: "4", taxBasis: "exclusive", taxPercent: "0" }, o)).library;
  const draftText = await pdfPages(await quoteDraftPdf(buildQuoteDraft(library, quoteDetails, null, new Date(2026, 9, 26, 9, 0))));
  assert.match(draftText, /Subtotal \(ex GST\)\s+AUD 400\.00/);
  assert.match(draftText, /GST \(10%\)\s+AUD 20\.00/);
  assert.match(draftText, /Total \(inc GST\)\s+AUD 420\.00/);
  const issued = issueQuote(library, quoteDetails, null, new Date(2026, 9, 26, 9, 0), () => "00000000-0000-4000-8000-0000000000bc", seal).issuedQuotes![0];
  const text = await pdfPages(await quoteDraftPdf(issued));
  assert.match(text, /Subtotal \(ex GST\)\s+AUD 400\.00/);
  assert.match(text, /GST \(10%\)\s+AUD 20\.00/);
  assert.match(text, /Total \(inc GST\)\s+AUD 420\.00/);
  assert.doesNotMatch(text, /Totals by currency and tax treatment|not added together/);
  assert.doesNotMatch(text, /AUD AUD|Escalation AUD \+0\.00|Discount 0%|Contingency 0%|Margin 0%/, "no duplicate currency and no row for a zero factor on what a customer reads");
});

function draftStorage(initial: Record<string, string> = {}, failWrites = false) {
  const map = new Map(Object.entries(initial));
  return { map, getItem: (k: string) => map.get(k) ?? null, removeItem: (k: string) => void map.delete(k),
    setItem: (k: string, v: string) => { if (failWrites) throw Object.assign(new Error("The quota has been exceeded."), { name: "QuotaExceededError" }); map.set(k, v); } };
}
test("the half-typed line is kept per project, restored, and never trusts what it reads", () => {
  const storage = draftStorage();
  const draft = { description: "Walls", quantity: "7", unit: "m", rate: "", taxBasis: "inclusive" as const, taxPercent: "10" };
  writeTypedRateDraft(storage, "job-a", draft);
  assert.deepEqual(readTypedRateDraft(storage, "job-a"), draft);
  assert.deepEqual(readTypedRateDraft(storage, "job-b"), emptyTypedRateDraft, "another project's draft is not shown");
  writeTypedRateDraft(storage, "job-a", emptyTypedRateDraft);
  assert.equal(storage.getItem(typedRateDraftKey("job-a")), null, "an empty form leaves nothing stored");
  // Hostile or foreign bytes give an empty form and never throw; the stored bytes are not touched by a read.
  for (const raw of ["not json", "[1,2,3]", "null", "42", '"text"', "{", JSON.stringify({ description: 5, quantity: {}, unit: [], rate: null, taxBasis: "bribe", taxPercent: false }),
    JSON.stringify({ description: "x".repeat(10000) }), "x".repeat(9000)]) {
    const bad = draftStorage({ [typedRateDraftKey("job-a")]: raw });
    const read = readTypedRateDraft(bad, "job-a");
    assert.equal(read.taxBasis, "unspecified");
    assert.ok(read.description.length <= 400 && read.quantity.length <= 400 && read.unit.length <= 400 && read.rate.length <= 400 && read.taxPercent.length <= 400);
    assert.equal(bad.getItem(typedRateDraftKey("job-a")), raw, "a read never rewrites the stored bytes");
  }
  assert.deepEqual(readTypedRateDraft(draftStorage({ [typedRateDraftKey("job-a")]: "not json" }), "job-a", { description: "Seed" }).description, "Seed", "an unreadable draft falls back to the starting values");
  // A full or missing store is not an error: the draft is simply not kept.
  assert.doesNotThrow(() => writeTypedRateDraft(draftStorage({}, true), "job-a", draft));
  const throwing = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
  assert.deepEqual(readTypedRateDraft(throwing, "job-a"), emptyTypedRateDraft);
  assert.doesNotThrow(() => writeTypedRateDraft(throwing, "job-a", draft));
});

// U-11 delivery 2: with imperial chosen the form takes a quantity and a rate per ft, sq ft or cu yd; the saved line is metric.
import { typedRateToMetric, shownQuantityRate } from "./typedRateUnits.ts";
test("U-11: a line typed per ft, sq ft or cu yd is saved per m, m2 or m3 with the same amount", async () => {
  const base = { description: "Boundary fence", taxBasis: "exclusive" as const, currency: "AUD" };
  // 13.12336 ft at 13.716 per ft: saved as 4 m at 45 per m = 180.00.
  const fence = typedRateToMetric({ ...base, quantity: "13.12336", unit: "ft", rate: "13.716" });
  assert.deepEqual(fence, { ok: true, input: { ...base, quantity: "4", unit: "m", rate: "45" } });
  // Feet and inches are read too: 13' 1 1/2" = 4.0005 m.
  const inches = typedRateToMetric({ ...base, quantity: "13' 1 1/2\"", unit: "ft", rate: "10" });
  assert.ok(inches.ok && inches.input.quantity === "4.0005" && inches.input.rate === "32.808399", JSON.stringify(inches)); // 10 / 0.3048 = 32.8083989...
  // 100 sq ft at 2.5 per sq ft: 9.290304 m2 at 26.909776 per m2 (2.5 / 0.09290304 = 26.9097760...).
  const slab = typedRateToMetric({ ...base, quantity: "100", unit: "sq ft", rate: "2.5" });
  assert.ok(slab.ok && slab.input.quantity === "9.290304" && slab.input.unit === "m2" && slab.input.rate === "26.909776", JSON.stringify(slab));
  const added = await addTypedPricedLine(emptyPriceBookLibrary("job"), fence.ok ? fence.input : base as never, opts());
  const line = added.library.worksheet[0];
  assert.equal(line.quantity, "4");
  assert.equal(resolvePricedLine(added.library, line).amount, "180.00", "the amount is the same either way: 13.12336 ft x 13.716 = 179.9999..., 4 m x 45 = 180.00");
  assert.equal(added.library.books[0].name, "Typed rate: Boundary fence (m)", "the saved book is metric");
});

test("U-11: other units pass through untouched, metric units are honoured in imperial, and a bad imperial quantity says why", () => {
  const base = { description: "Gate", taxBasis: "unspecified" as const, currency: "AUD" };
  assert.deepEqual(typedRateToMetric({ ...base, quantity: "2", unit: "each", rate: "350" }), { ok: true, input: { ...base, quantity: "2", unit: "each", rate: "350" } });
  assert.deepEqual(typedRateToMetric({ ...base, quantity: "4", unit: "m", rate: "45" }), { ok: true, input: { ...base, quantity: "4", unit: "m", rate: "45" } });
  const bad = typedRateToMetric({ ...base, quantity: "thirteen", unit: "ft", rate: "13" });
  assert.equal(bad.ok, false);
  assert.match(bad.ok ? "" : bad.reason, /feet/);
});

test("U-11: a saved metric line is shown per imperial unit when imperial is chosen, and exactly as before in metric", () => {
  assert.equal(shownQuantityRate("4", "m", "45", "metric"), "4 m × 45.00");
  assert.equal(shownQuantityRate("4", "m", "45", "imperial"), "13.12 ft × 13.716");
  assert.equal(shownQuantityRate("9.290304", "m2", "26.909776", "imperial"), "100.00 sq ft × 2.50");
  assert.equal(shownQuantityRate("2", "each", "350", "imperial"), "2 each × 350.00");
});

test("U-11: the Estimate screens use the conversions: the typed form saves the converted line, the library line saves the metric quantity, the worksheet and takeoff note show the chosen unit", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8");
  const form = read("./TypedRateForm.tsx"), panel = read("./PriceBookPanel.tsx");
  assert.match(form, /const ready = prepared\(\);[\s\S]*typedRateProblem\(ready\.input\)[\s\S]*onAdd\(ready\.input\)/, "the typed form checks and saves the converted (metric) line");
  assert.match(form, /linkFor\(offers\.find\(o => o\.itemId === fromItem\), converted\.input\.quantity\)/, "the takeoff link compares the metric quantity");
  assert.match(panel, /addPricedLine\(value, selection\.bookId, selection\.revision, selection\.sourceLine, lineQuantity,/, "a library rate's line saves the metric quantity");
  assert.match(panel, /priceLineAmount\(rate\.rate, lineQuantity,/, "and its amount is priced from it");
  assert.match(panel, /shownQuantityRate\(line\.quantity, resolved\.row\.unit, resolved\.row\.rate, units\)/, "the worksheet shows the chosen unit");
  assert.match(panel, /now says \{shownQuantity\(state\.now, state\.unit, units\)\}/, "the takeoff note shows the chosen unit");
  assert.match(panel, /The quote lists quantities and rates as saved, in metric/, "the quote says it stays metric");
});

test("P-06: typed rates can be saved as quoted-only without adding a zero-dollar worksheet line", async () => {
  const o = opts();
  assert.equal(typedRateProblem({ description: "Custom steel stair", unit: "each", rate: "", quantity: "", quotedOnly: true }), null);
  assert.match(typedRateProblem({ description: "Custom steel stair", unit: "each", rate: "500", quantity: "", quotedOnly: true }) ?? "", /clear the numeric rate/i);
  await assert.rejects(() => addTypedPricedLine(emptyPriceBookLibrary("job"), { description: "Custom steel stair", unit: "each", rate: "", quantity: "1", quotedOnly: true }, o), /quoted-only/i);

  const saved = await addTypedQuotedOnlyRate(emptyPriceBookLibrary("job"), { description: "Custom steel stair", unit: "each" }, o);
  assert.equal(saved.library.books.length, 1);
  assert.equal(saved.library.books[0].revisions[0].rows[0].rate, null);
  assert.equal(saved.library.books[0].revisions[0].rows[0].pricingBasis, "quoted-only");
  assert.equal(saved.library.worksheet.length, 0, "quoted-only typed rate never adds a $0.00 line to the worksheet");
  assert.deepEqual(pricedWorksheetTotals(saved.library), []);
  assert.match(saved.message, /quoted-only/i);
});
