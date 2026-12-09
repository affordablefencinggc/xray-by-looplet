import test from "node:test";
import assert from "node:assert/strict";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, parsePriceBookLibrary, persistPriceBooks, priceBookKey, readPriceBooks, type PriceImport } from "./priceBooks.ts";
import { setBomMapping, setBomNoRate, syncBomPricedLines } from "./bomPricing.ts";
import { quoteHandoverJson, materialCoverageCsv } from "./quoteHandover.ts";
import { buildQuoteDraft, issueQuote, quoteDraftPdf } from "./quotePdf.ts";
import { quoteRate } from "./quoteRecord.ts";

const bookId = "00000000-0000-4000-8000-000000000001";
let next = 50;
const makeId = () => `00000000-0000-4000-8000-${String(next++).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;
const now = "2026-09-23T10:00:00.000Z";
const rates: PriceImport = {
  metadata: { supplier: "AFGC training", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: "2026-09-23", sourceReference: "Fixture" },
  source: { fileName: "rates.csv", sizeBytes: 100, sha256: "c".repeat(64), delimiter: ",", headers: ["Code", "Description", "Unit", "Rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } },
  rows: [
    { sourceLine: 2, stockCode: "FEN-M002", description: "Treated pine post 100x100x2400mm", unit: "ea", rate: 18.5 },
    { sourceLine: 4, stockCode: "FEN-M005", description: "Paling 150x12x1800mm", unit: "ea", rate: 3 },
  ],
};
const details = { from: "Affordable Fencing Gold Coast", customer: "QA customer", siteAddress: "74-78 Annie Street, Auchenflower", reference: "Q-TEST-1", validDays: 30, notes: "Training fixture." };

test("unpriced materials remain visible, block an unreviewed issue and freeze explicit exclusions in every handover", async () => {
  const register = { commitRevision: 3, current: true, lines: [
    { key: "TP-PALING", description: "Timber palings", quantity: "815", unit: "ea" },
    { key: "TP-GATE-OPENING", description: "3m opening", quantity: "1", unit: "ea" },
  ] };
  let library = priced();
  assert.equal(buildQuoteDraft(library, details, register).materialCoverage!.lines[1].status, "unreviewed");
  assert.throws(() => issueQuote(library, details, register), /Review every material/);
  library = setBomNoRate(library, register, "TP-GATE-OPENING", "Supplier gate quote required; 900mm leaves do not fit this opening.", now);
  library = issueQuote(library, details, register, new Date(now), makeId);
  const quote = library.issuedQuotes![0], frozen = JSON.stringify(quote);
  assert.equal(quote.totals[0].totalWithTax, "2750.55");
  assert.equal(quote.materialCoverage!.lines[1].status, "no-rate");
  assert.match(quoteHandoverJson(quote), /Supplier gate quote required/);
  assert.match(materialCoverageCsv(quote), /"TP-GATE-OPENING".*"no-rate"/);
  library = setBomNoRate(library, register, "TP-GATE-OPENING", "Changed later", now);
  assert.equal(JSON.stringify(library.issuedQuotes![0]), frozen);
  assert.throws(() => issueQuote(library, { ...details, reference: "R2" }, { ...register, commitRevision: 4 }), /materials changed/);
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs"), task = getDocument({ data: await quoteDraftPdf(quote) }), doc = await task.promise;
  try {
    let text = "";
    for (let n = 1; n <= doc.numPages; n++) text += (await (await doc.getPage(n)).getTextContent()).items.map(i => "str" in i ? i.str : "").join(" ");
    assert.match(text, /Materials without a separate price/); assert.match(text, /Supplier gate quote required/);
  } finally { await task.destroy(); }
});
function priced() {
  let lib = appendPriceBookRevision(emptyPriceBookLibrary("job-q"), rates, "AFGC", null, () => bookId, now);
  lib = setBomMapping(lib, { key: "TP-PALING", bookId, bookRevision: 1, sourceLine: 4, factor: "1", rounding: "exact" });
  lib = syncBomPricedLines(lib, { commitRevision: 3, lines: [{ key: "TP-PALING", description: "Timber palings", quantity: "815", unit: "ea" }] }, makeId, now).library;
  return addPricedLine(lib, bookId, 1, 2, "3", makeId, now);
}

test("draft totals add tax only when the price book states an exclusive percentage", () => {
  const draft = buildQuoteDraft(priced(), details, { commitRevision: 3, current: true }, new Date(now));
  assert.deepEqual(draft.lines.map(l => [l.description, l.quantity, l.amount, l.source]), [
    ["Paling 150x12x1800mm", "815", "2445.00", "material register 3 (TP-PALING)"],
    ["Treated pine post 100x100x2400mm", "3", "55.50", "entered"],
  ]);
  assert.deepEqual(draft.totals, [{ currency: "AUD", amount: "2500.50", taxAmount: "250.05", totalWithTax: "2750.55", taxLabel: "plus tax 10%" }]);
  assert.match(draft.provenance.join("\n"), /material register 3/);
  assert.deepEqual(draft.lines.map(l => l.rate), ["3.00", "18.50"]);
  assert.equal(draft.pricingBasis.books[0].sha256, rates.source.sha256);
});

test("rate display pads cents without rounding away supplier precision", () => {
  assert.deepEqual([0, 3, 18.5, 1.005, 0.000001, 1000000000].map(quoteRate), ["0.00", "3.00", "18.50", "1.005", "0.000001", "1000000000.00"]);
});

test("an issued snapshot survives new rates, changed quantities and save/reload with its original cents and source", () => {
  const original = priced(), register = { commitRevision: 3, current: true };
  let library = issueQuote(original, details, register, new Date(now), makeId);
  const snapshot = structuredClone(library.issuedQuotes![0]);
  assert.equal(snapshot.issue.issuedAt, now); assert.equal(snapshot.pricingBasis.libraryRevision, original.revision);
  assert.throws(() => issueQuote(library, { ...details, reference: "q-test-1" }, register), /already issued/);
  assert.throws(() => issueQuote(library, { ...details, reference: "Q-2" }, { ...register, current: false }), /materials changed/);
  library = appendPriceBookRevision(library, { ...rates, rows: rates.rows.map(r => ({ ...r, rate: r.rate === null ? null : r.rate * 2 })) }, "AFGC", bookId, makeId, now);
  library = syncBomPricedLines(library, { commitRevision: 4, lines: [{ key: "TP-PALING", description: "Timber palings", quantity: "1000", unit: "ea" }] }, makeId, now).library;
  library = issueQuote(library, { ...details, reference: "Q-TEST-1-R2" }, { commitRevision: 4, current: true }, new Date(now), makeId);
  const restored = parsePriceBookLibrary(JSON.stringify(library), library.jobId);
  assert.deepEqual(restored.issuedQuotes![0], snapshot);
  assert.equal(restored.issuedQuotes![0].totals[0].totalWithTax, "2750.55");
  assert.equal(restored.issuedQuotes![1].totals[0].totalWithTax, "3361.05");
  assert.equal(original.issuedQuotes, undefined);
});

test("storage refuses issue mutation/removal and concurrent updates without replacing saved data", () => {
  const initial = priced(), data = new Map([[priceBookKey(initial.jobId), JSON.stringify(initial)]]);
  const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, raw: string) => { data.set(key, raw); } };
  const before = readPriceBooks(storage, initial.jobId), nextLibrary = issueQuote(initial, details, { commitRevision: 3, current: true }, new Date(now), makeId);
  const saved = persistPriceBooks(storage, before, nextLibrary), savedRaw = saved.raw;
  const changed = structuredClone(saved.value); changed.revision++; changed.issuedQuotes![0].lines[0].amount = "0.00";
  assert.throws(() => persistPriceBooks(storage, saved, changed), /cannot be removed or overwritten/);
  assert.throws(() => persistPriceBooks(storage, saved, { ...saved.value, revision: saved.value.revision + 1, issuedQuotes: [] }), /cannot be removed or overwritten/);
  assert.throws(() => persistPriceBooks(storage, before, nextLibrary), /another window/);
  assert.equal(data.get(priceBookKey(initial.jobId)), savedRaw);
});

test("a stale or missing material register and missing details refuse the draft", () => {
  assert.throws(() => buildQuoteDraft(priced(), details, { commitRevision: 3, current: false }), /materials changed/);
  assert.throws(() => buildQuoteDraft(priced(), details, { commitRevision: 4, current: true }), /materials changed/);
  assert.throws(() => buildQuoteDraft(priced(), details, null), /materials changed/);
  assert.throws(() => buildQuoteDraft(priced(), { ...details, customer: " " }, { commitRevision: 3, current: true }), /customer/);
  assert.throws(() => buildQuoteDraft(emptyPriceBookLibrary("job-q"), details, null), /Add priced lines/);
});

test("issued PDF carries the issue time, rate precision and pinned price library revision", async () => {
  const original = priced(), quote = issueQuote(original, details, { commitRevision: 3, current: true }, new Date(now), makeId).issuedQuotes![0];
  const bytes = await quoteDraftPdf(quote), { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes }), doc = await task.promise;
  try {
    const parts: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) parts.push((await (await doc.getPage(n)).getTextContent()).items.map(i => "str" in i ? i.str : "").join(" "));
    const text = parts.join(" ");
    for (const expected of ["ISSUED QUOTE", now, `Price library revision: ${original.revision}`, "revision 1", "3.00", "18.50", "AUD 2,750.55"])
      assert.ok(text.includes(expected), `missing ${expected}`);
    assert.ok(!text.includes("DRAFT QUOTE"));
  } finally { await task.destroy(); }
});

test("the PDF is a readable draft carrying the lines, totals and not-sent marking", async () => {
  const bytes = await quoteDraftPdf(buildQuoteDraft(priced(), details, { commitRevision: 3, current: true }, new Date(now)));
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes });
  const doc = await task.promise;
  try {
    const page = await doc.getPage(1), content = await page.getTextContent();
    const text = content.items.map(item => ("str" in item ? item.str : "")).join(" ");
    for (const expected of ["DRAFT QUOTE", "not sent", "Affordable Fencing Gold Coast", "QA customer", "Q-TEST-1", "815", "AUD 2,445.00", "AUD 2,500.50", "AUD 250.05", "AUD 2,750.55", "material register 3"])
      assert.ok(text.includes(expected), `missing ${expected}`);
    assert.equal((await doc.getMetadata()).info && (await doc.getMetadata() as { info: { Title?: string } }).info.Title, "Draft quote Q-TEST-1");
  } finally { await task.destroy(); }
});

// ---- the quote PDF is drawn in Liberation Sans and ZapfDingbats (2026-10-29) -------------------------------------------------------------------------------------------------------------------

import { pdfFontNames, pdfPageOperators, pdfTextRuns, pdfTexts } from "../architect/pdfTestReader.ts";
import fontkit from "@pdf-lib/fontkit";
import { readFileSync } from "node:fs";
import { setPdfFontLoader } from "../architect/pdfFonts.ts";

const TICK = String.fromCharCode(0x2713), O_MACRON = String.fromCharCode(0x14c), A_MACRON = String.fromCharCode(0x101), EN_DASH = String.fromCharCode(0x2013), MULT = String.fromCharCode(0xd7);
const ELLIPSIS = String.fromCharCode(0x2026), LEFT_QUOTE = String.fromCharCode(0x201c), RIGHT_QUOTE = String.fromCharCode(0x201d), HAN = String.fromCharCode(0x56fe);
type QuoteWords = { from: string; customer: string; site: string; description: string; notes: string };
/** A library with one priced line, and the details of a quote, holding the given words. */
function wordedQuote(words: QuoteWords) {
  const incoming: PriceImport = { ...rates, rows: [{ sourceLine: 2, stockCode: "FEN-M002", description: words.description, unit: "ea", rate: 18.5 }] };
  let library = appendPriceBookRevision(emptyPriceBookLibrary("job-font"), incoming, "AFGC", null, () => bookId, now);
  library = addPricedLine(library, bookId, 1, 2, "3", makeId, now);
  return { library, quoteDetails: { ...details, from: words.from, customer: words.customer, siteAddress: words.site, notes: words.notes } };
}
const quoteText = async (bytes: Uint8Array) => (await pdfTexts(bytes)).join(" ").replace(/\s+/g, " ");

test("PDF font: a sender, customer, site, description and note with macron letters, a tick and typographic punctuation print as typed in the draft quote and the issued quote, in both faces", async () => {
  const words: QuoteWords = { from: `Ng${A_MACRON}i Tahu Fencing`, customer: `Wh${A_MACRON}nau ${TICK} Ltd`, site: `12 M${A_MACRON}ngere Bridge Rd, ${O_MACRON}tara`,
    description: `Post ${O_MACRON}tara 100${MULT}100 ${EN_DASH} treated ${ELLIPSIS}`, notes: `${LEFT_QUOTE}As built${RIGHT_QUOTE} gate ${EN_DASH} left` };
  const { library, quoteDetails } = wordedQuote(words);
  const draft = buildQuoteDraft(library, quoteDetails, null, new Date(now)), issued = issueQuote(library, quoteDetails, null, new Date(now), makeId).issuedQuotes![0];
  for (const [label, quote] of [["draft", draft], ["issued", issued]] as const) {
    const bytes = await quoteDraftPdf(quote), text = await quoteText(bytes);
    assert.ok(text.includes(words.from), `${label}: the sender: ${text.slice(0, 200)}`);
    assert.ok(text.includes(words.customer), `${label}: the customer`);
    assert.ok(text.includes(words.site), `${label}: the site`);
    assert.ok(text.includes(`${words.description} (FEN-M002)`), `${label}: the line description: ${text.slice(200, 500)}`);
    assert.ok(text.includes(words.notes), `${label}: the note`);
    const fonts = await pdfFontNames(bytes);
    assert.ok(fonts.some((name) => /^[A-Z]{6}\+LiberationSans$/.test(name)) && fonts.some((name) => /^[A-Z]{6}\+LiberationSans-Bold$/.test(name)), `${label}: both faces of Liberation Sans: ${fonts.join(", ")}`);
    assert.ok(fonts.includes("ZapfDingbats"), `${label}: the tick is in ZapfDingbats`);
  }
});

test("PDF font: a character neither font has is a question mark in the quote, and a line break in a note is a space, not a question mark", async () => {
  const { library, quoteDetails } = wordedQuote({ from: "QA Fencing", customer: `A ${HAN} B`, site: "Site", description: "Post", notes: "First line\nsecond line" });
  const bytes = await quoteDraftPdf(buildQuoteDraft(library, quoteDetails, null, new Date(now))), text = await quoteText(bytes);
  assert.ok(text.includes("A ? B"), "the customer: " + text.slice(0, 160));
  assert.ok(text.includes("First line second line"), "the note reads as one paragraph: " + text.slice(text.indexOf("Notes"), text.indexOf("Notes") + 80));
  assert.ok(!(await pdfFontNames(bytes)).includes("ZapfDingbats"), "no sign needed ZapfDingbats");
});

test("PDF font: when the TrueType file cannot be loaded the quote is still made, in Helvetica: a macron and a tick are question marks, punctuation Helvetica has prints as typed", async () => {
  const { library, quoteDetails } = wordedQuote({ from: "QA Fencing", customer: `Wh${A_MACRON}nau ${TICK} Ltd`, site: "Site", description: `Post ${EN_DASH} treated`, notes: `${LEFT_QUOTE}as built${RIGHT_QUOTE}` });
  setPdfFontLoader(async () => { throw Error("offline"); });
  try {
    const bytes = await quoteDraftPdf(buildQuoteDraft(library, quoteDetails, null, new Date(now))), text = await quoteText(bytes);
    assert.deepEqual(await pdfFontNames(bytes), ["Helvetica", "Helvetica-Bold"]);
    assert.ok(text.includes("Wh?nau ? Ltd"), text.slice(0, 200));
    assert.ok(text.includes(`Post ${EN_DASH} treated`) && text.includes(`${LEFT_QUOTE}as built${RIGHT_QUOTE}`), "the en dash and the curly quotes are in Helvetica's character set");
  } finally {
    setPdfFontLoader(null);
  }
});

/** The horizontal rules of a page as written, from its drawing operators: how far up the page each is, how long, and how thick. */
function pageRules(operators: string) {
  const rules: { y: number; length: number; thickness: number }[] = [];
  for (const m of operators.matchAll(/([\d.]+) w\s+\[\] 0 d\s+(-?[\d.]+) (-?[\d.]+) m\s+(?:-?[\d.]+ -?[\d.]+ m\s+)?(-?[\d.]+) (-?[\d.]+) l\s+S/g)) {
    const [, thickness, x1, y1, x2, y2] = m;
    if (Number(y1) === Number(y2)) rules.push({ y: Number(y1), length: Math.abs(Number(x2) - Number(x1)), thickness: Number(thickness) });
  }
  return rules;
}

test("PDF layout: a rule drawn across a quote clears the capitals under it and the descenders over it by at least 2.5 pt, measured from the font's own capital height and descender", async () => {
  const file = new URL("../../../public/pdfjs/standard_fonts/LiberationSans-Bold.ttf", import.meta.url);
  const face = fontkit.create(readFileSync(file));
  const cap = face.capHeight / face.unitsPerEm, descent = -face.descent / face.unitsPerEm;
  assert.ok(cap > 0.6 && cap < 0.75 && descent > 0.15 && descent < 0.3, `the test reads the font's own figures: capital height ${cap} em, descender ${descent} em`);
  const { library, quoteDetails } = wordedQuote({ from: "QA Fencing Co", customer: "QA customer", site: "12 Synthetic Rd", description: "Treated pine post", notes: "Training fixture." });
  const approval = { approvedBy: "QA approver", basis: "Reviewed against the supplier notice", exclusions: ["Site clearing"], revisionLabel: "Rev A", targetCurrency: "AUD" };
  const draft = buildQuoteDraft(library, quoteDetails, null, new Date(now));
  const issued = issueQuote(library, quoteDetails, null, new Date(now), makeId).issuedQuotes![0];
  const sealed = issueQuote(library, { ...quoteDetails, reference: "Q-RULE-SEALED" }, null, new Date(now), makeId, approval).issuedQuotes![0];
  for (const [label, quote] of [["draft", draft], ["issued", issued], ["sealed", sealed]] as const) {
    const bytes = await quoteDraftPdf(quote), runs = await pdfTextRuns(bytes, 0);
    const rules = pageRules((await pdfPageOperators(bytes))[0]).filter((rule) => rule.length > 400);
    assert.ok(rules.length >= 2, `${label}: the rule under the column headings and the rule over the totals are both on the first page (found ${rules.length})`);
    for (const rule of rules) {
      const below = runs.filter((run) => run.y < rule.y - 0.01).sort((a, b) => b.y - a.y)[0], above = runs.filter((run) => run.y > rule.y + 0.01).sort((a, b) => a.y - b.y)[0];
      assert.ok(below && above, `${label}: text on both sides of the rule at ${rule.y}`);
      const underClear = rule.y - rule.thickness / 2 - (below.y + cap * below.size), overClear = above.y - descent * above.size - (rule.y + rule.thickness / 2);
      assert.ok(underClear >= 2.5, `${label}: the rule at ${rule.y.toFixed(2)} is ${underClear.toFixed(2)} pt clear of the capitals of "${below.text.slice(0, 40)}" (${below.size} pt, baseline ${below.y.toFixed(2)}); it needs 2.5`);
      assert.ok(overClear >= 2.5, `${label}: the rule at ${rule.y.toFixed(2)} is ${overClear.toFixed(2)} pt clear of the descenders of "${above.text.slice(0, 40)}" (${above.size} pt, baseline ${above.y.toFixed(2)}); it needs 2.5`);
    }
  }
});
