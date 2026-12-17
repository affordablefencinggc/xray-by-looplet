import test from "node:test";
import assert from "node:assert/strict";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, parsePriceBookLibrary, persistPriceBooks, priceBookKey, readPriceBooks, resolveProjectTaxSetting, setProjectTaxSetting, type PriceImport } from "./priceBooks.ts";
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

test("E-14: preserve historical seals and line evidence without presenting a tax correction as two price movements", async () => {
  const { compareQuoteRevision } = await import("./quoteRevision.ts");
  const { sealContentJson, verifyIssuedQuote } = await import("./quoteSeal.ts");
  const { createHash } = await import("node:crypto");
  const incoming = { ...rates, metadata: { ...rates.metadata, taxPercent: null } };
  const base = appendPriceBookRevision(emptyPriceBookLibrary("legacy"), incoming, "Synthetic", null, () => bookId, now);
  const priced = addPricedLine(base, bookId, 1, 2, "10", makeId, now);
  const lib = issueQuote(priced, details, null, new Date(now), makeId, {
    approvedBy: "Reviewer", basis: "Synthetic", revisionLabel: "A", exclusions: ["None"], targetCurrency: null, includeLineSources: true,
  });
  const quote = lib.issuedQuotes![0], group = quote.seal!.composed.groups[0];
  // Reconstruct an older issue whose lines carried project tax but whose sealed group did not.
  Object.assign(group, { taxPercent: null, taxMinor: 0, tax: null, total: group.net, totalMinor: group.netMinor });
  delete group.components[0].usesProjectTax;
  quote.seal!.delivery.contentSha256 = createHash("sha256").update(sealContentJson(quote)).digest("hex");
  assert.ok(verifyIssuedQuote(quote).ok);
  const frozen = JSON.stringify(quote);
  lib.worksheet[0].quantity = "12.5";
  const comparison = compareQuoteRevision(lib, quote, null, []);
  assert.ok("groups" in comparison);
  assert.deepEqual(comparison.groups, []);
  assert.match(comparison.warnings.join(" "), /omitted a tax rate.*new approval/i);
  assert.equal(comparison.changes?.[0].difference, "+46.25");
  assert.equal(JSON.stringify(quote), frozen);
  assert.ok(verifyIssuedQuote(quote).ok);
});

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

// ---- #96: Project tax setting, mixed-tax single AUD grand total, "not sure" issue blocking, takeoff waste basis & collapsed PDF button ----

test("#96: project tax setting defaults to AU GST 10% and persists gst-free and custom modes", () => {
  const fresh = emptyPriceBookLibrary("job-tax");
  assert.deepEqual(resolveProjectTaxSetting(fresh), { taxMode: "au-gst-10", taxPercent: 10, label: "AU GST (10%)" });

  const gstFree = setProjectTaxSetting(fresh, "gst-free");
  assert.deepEqual(resolveProjectTaxSetting(gstFree), { taxMode: "gst-free", taxPercent: 0, label: "GST-free (0%)" });

  const custom = setProjectTaxSetting(gstFree, "custom", 15);
  assert.deepEqual(resolveProjectTaxSetting(custom), { taxMode: "custom", taxPercent: 15, label: "Custom tax (15%)" });

  const restored = parsePriceBookLibrary(JSON.stringify(custom), "job-tax");
  assert.deepEqual(resolveProjectTaxSetting(restored), { taxMode: "custom", taxPercent: 15, label: "Custom tax (15%)" });
});

test("#96: mixed-tax AUD quote normalizes exclusive, inclusive, and GST-free lines into ONE AUD grand total", async () => {
  const { composeEstimate } = await import("./estimateComposition.ts");
  const bookExclId = "00000000-0000-4000-8000-000000000201";
  const bookInclId = "00000000-0000-4000-8000-000000000202";
  const bookFreeId = "00000000-0000-4000-8000-000000000203";
  const bookDefaultExclId = "00000000-0000-4000-8000-000000000204";

  const mkImport = (taxBasis: "exclusive" | "inclusive", taxPercent: number | null, desc: string, rate: number): PriceImport => ({
    metadata: { supplier: "Mixed Supplier", currency: "AUD", amountDecimals: 2, taxBasis, taxPercent, effectiveDate: "2026-09-23", sourceReference: "Mixed fixture" },
    source: { ...rates.source, sha256: "d".repeat(64) },
    rows: [{ sourceLine: 2, stockCode: "MX-1", description: desc, unit: "ea", rate }],
  });

  let lib = emptyPriceBookLibrary("job-mixed");
  lib = appendPriceBookRevision(lib, mkImport("exclusive", 10, "Timber frame (ex GST 10%)", 100), "Excl 10", null, () => bookExclId, now);
  lib = appendPriceBookRevision(lib, mkImport("inclusive", 10, "Hardware pack (inc GST 10%)", 110), "Incl 10", null, () => bookInclId, now);
  lib = appendPriceBookRevision(lib, mkImport("exclusive", 0, "Exempt permit fee (GST-free)", 50), "GST-free", null, () => bookFreeId, now);
  lib = appendPriceBookRevision(lib, mkImport("exclusive", null, "Labour (project default GST)", 200), "Default Excl", null, () => bookDefaultExclId, now);

  lib = addPricedLine(lib, bookExclId, 1, 2, "1", makeId, now);        // ex 100, gst 10, inc 110
  lib = addPricedLine(lib, bookInclId, 1, 2, "1", makeId, now);        // ex 100, gst 10, inc 110
  lib = addPricedLine(lib, bookFreeId, 1, 2, "1", makeId, now);        // ex 50,  gst 0,  inc 50
  lib = addPricedLine(lib, bookDefaultExclId, 1, 2, "1", makeId, now); // ex 200, gst 20, inc 220 (uses default 10%)

  const draft = buildQuoteDraft(lib, details, null, new Date(now));
  assert.equal(draft.totals.length, 1, "one unified AUD grand total, never split by tax treatment");
  assert.deepEqual(draft.totals[0], {
    currency: "AUD",
    amount: "450.00",
    taxAmount: "40.00",
    totalWithTax: "490.00",
    taxLabel: "GST (10%)",
  });

  // Verify both plain draft PDF and composeEstimate-backed draft PDF emit ONE AUD grand total.
  for (const est of [null, composeEstimate(lib, null)]) {
    const text = await quoteText(await quoteDraftPdf(draft, est));
    assert.ok(text.includes("Subtotal (ex GST)"), `missing Subtotal (ex GST): ${text}`);
    assert.ok(text.includes("AUD 450.00"), `missing AUD 450.00: ${text}`);
    assert.ok(text.includes("GST (10%)"), `missing GST (10%): ${text}`);
    assert.ok(text.includes("AUD 40.00"), `missing AUD 40.00: ${text}`);
    assert.ok(text.includes("Total (inc GST)"), `missing Total (inc GST): ${text}`);
    assert.ok(text.includes("AUD 490.00"), `missing AUD 490.00: ${text}`);
    assert.ok(!text.includes("Totals by tax treatment"), "never splits totals by tax treatment");
    assert.ok(!text.includes("not added together"), "never prints split-group disclaimer");
  }

  // Issuing succeeds when all lines have resolved tax basis.
  const issuedLib = issueQuote(lib, details, null, new Date(now), makeId);
  assert.equal(issuedLib.issuedQuotes![0].totals[0].totalWithTax, "490.00");
});

test("#96: 'not sure' (unspecified) tax line flags review in draft/PDF and blocks issueQuote()", async () => {
  const unspecId = "00000000-0000-4000-8000-000000000301";
  const unspecImport: PriceImport = {
    metadata: { supplier: "Unknown Tax Co", currency: "AUD", amountDecimals: 2, taxBasis: "unspecified", taxPercent: null, effectiveDate: "2026-09-23", sourceReference: "Unspec fixture" },
    source: { ...rates.source, sha256: "e".repeat(64) },
    rows: [{ sourceLine: 2, stockCode: "UN-1", description: "Unspecified tax line", unit: "ea", rate: 75 }],
  };
  let lib = appendPriceBookRevision(emptyPriceBookLibrary("job-unspec"), rates, "Taxed Book", null, () => bookId, now);
  lib = appendPriceBookRevision(lib, unspecImport, "Unspec Book", null, () => unspecId, now);
  lib = addPricedLine(lib, bookId, 1, 2, "2", makeId, now);
  lib = addPricedLine(lib, unspecId, 1, 2, "1", makeId, now);

  const draft = buildQuoteDraft(lib, details, null, new Date(now));
  assert.equal(draft.totals.length, 1);
  assert.equal(draft.totals[0].taxAmount, null);
  assert.equal(draft.totals[0].totalWithTax, null);
  assert.ok(draft.taxReviewIssues && draft.taxReviewIssues.length === 1);
  assert.match(draft.taxReviewIssues![0], /Unspecified tax line/);

  const text = await quoteText(await quoteDraftPdf(draft));
  assert.match(text, /Tax basis needs review \(not sure\)/);
  assert.match(text, /Unspecified tax line/);

  assert.throws(() => issueQuote(lib, details, null, new Date(now), makeId), /Resolve tax basis \('not sure'\) on all quote lines before issuing\./);
});

test("#96: takeoff waste basis note explicitly names takeoff waste instead of claiming no waste added", async () => {
  let lib = appendPriceBookRevision(emptyPriceBookLibrary("job-waste"), rates, "AFGC", null, () => bookId, now);
  lib = addPricedLine(lib, bookId, 1, 2, "105", makeId, now, {
    itemId: "slab-1",
    label: "Slab area",
    unit: "m2",
    quantity: "105",
    wastePercent: 5,
    measuredQuantity: "100",
  });
  const draft = buildQuoteDraft(lib, details, null, new Date(now));
  assert.ok(draft.wasteNotes?.some((n) => /Includes 5% waste from takeoff item Slab area/i.test(n)));
  const text = await quoteText(await quoteDraftPdf(draft));
  assert.match(text, /Includes 5% waste from takeoff item Slab area/i);
  assert.doesNotMatch(text, /No waste, delivery/);

  // Also test detection via takeoffOffers basis string when wastePercent wasn't persisted on the link directly.
  let lib2 = appendPriceBookRevision(emptyPriceBookLibrary("job-waste-2"), rates, "AFGC", null, () => bookId, now);
  lib2 = addPricedLine(lib2, bookId, 1, 2, "105", makeId, now, {
    itemId: "slab-2",
    label: "Slab area",
    unit: "m2",
    quantity: "105",
  });
  const draftFromOffers = buildQuoteDraft(lib2, details, null, new Date(now), [
    { itemId: "slab-2", label: "Slab area", unit: "m2", quantity: "105", basis: "measured 100 plus 5% allowance" },
  ]);
  assert.ok(draftFromOffers.wasteNotes?.some((n) => /Includes 5% waste from takeoff item Slab area/i.test(n)));
});

test("#96: mixed non-zero tax rates label as GST (mixed rates) and sealed mixed-tax PDF prints unified AUD total", async () => {
  const b10Id = "00000000-0000-4000-8000-000000000401";
  const b15Id = "00000000-0000-4000-8000-000000000402";
  const mkImport = (taxPercent: number, desc: string, rate: number): PriceImport => ({
    metadata: { supplier: "Mixed Rate Supplier", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent, effectiveDate: "2026-09-23", sourceReference: "Mixed rate fixture" },
    source: { ...rates.source, sha256: "f".repeat(64) },
    rows: [{ sourceLine: 2, stockCode: `MR-${taxPercent}`, description: desc, unit: "ea", rate }],
  });
  let lib = emptyPriceBookLibrary("job-mixed-rates");
  lib = appendPriceBookRevision(lib, mkImport(10, "AU item (10%)", 100), "Rate 10", null, () => b10Id, now);
  lib = appendPriceBookRevision(lib, mkImport(15, "Custom item (15%)", 200), "Rate 15", null, () => b15Id, now);
  lib = addPricedLine(lib, b10Id, 1, 2, "1", makeId, now); // ex 100, gst 10
  lib = addPricedLine(lib, b15Id, 1, 2, "1", makeId, now); // ex 200, gst 30

  const draft = buildQuoteDraft(lib, details, null, new Date(now));
  assert.equal(draft.totals[0].taxLabel, "GST (mixed rates)");
  assert.equal(draft.totals[0].amount, "300.00");
  assert.equal(draft.totals[0].taxAmount, "40.00");
  assert.equal(draft.totals[0].totalWithTax, "340.00");

  const draftText = await quoteText(await quoteDraftPdf(draft));
  assert.match(draftText, /Subtotal \(ex GST\)\s+AUD 300\.00/);
  assert.match(draftText, /GST \(mixed rates\)\s+AUD 40\.00/);
  assert.match(draftText, /Total \(inc GST\)\s+AUD 340\.00/);
  assert.doesNotMatch(draftText, /GST \(10%\)/);

  const sealedLib = issueQuote(lib, details, null, new Date(now), makeId, {
    approvedBy: "QA approver",
    basis: "Mixed-rate test",
    exclusions: ["None"],
    revisionLabel: "Rev A",
    targetCurrency: "AUD",
  });
  const sealedText = await quoteText(await quoteDraftPdf(sealedLib.issuedQuotes![0]));
  assert.match(sealedText, /Subtotal \(ex GST\)\s+AUD 300\.00/);
  assert.match(sealedText, /GST \(mixed rates\)\s+AUD 40\.00/);
  assert.match(sealedText, /Total \(inc GST\)\s+AUD 340\.00/);
  assert.doesNotMatch(sealedText, /Totals by currency and tax treatment|not added together/);
});

test("#96: PriceBookPanel renders Download draft quote PDF outside the collapsed Draft quote details with disabled reason & tax alert", () => {
  const panel = readFileSync(new URL("./PriceBookPanel.tsx", import.meta.url), "utf8");
  const quickIdx = panel.indexOf('data-testid="quote-tax-and-quick-actions"');
  const btnIdx = panel.indexOf('data-testid="download-draft-quote-pdf"');
  const detailsIdx = panel.indexOf('<details className="price-review" aria-label="Draft quote">');
  assert.ok(quickIdx > 0 && btnIdx > quickIdx && detailsIdx > btnIdx, "Download draft quote PDF sits outside the collapsed Draft quote <details>");
  assert.match(panel, /data-quote-disabled-reason="true"/);
  assert.match(panel, /data-tax-review-alert="true"/);
  assert.match(panel, /data-testid="project-tax-mode"/);
});

test("#126: two exclusive lines without per-line rate use project AU GST 10% in composed PDF", async () => {
  const { composeEstimate } = await import("./estimateComposition.ts");
  const b1 = "00000000-0000-4000-8000-000000000401";
  const b2 = "00000000-0000-4000-8000-000000000402";
  const mkExcl = (desc: string, rate: number): PriceImport => ({
    metadata: { supplier: "Typed Estimator Rate", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: null, effectiveDate: "2026-12-09", sourceReference: "Entered" },
    source: { ...rates.source, sha256: "f".repeat(64) },
    rows: [{ sourceLine: 2, stockCode: "T-1", description: desc, unit: "ea", rate }],
  });
  let lib = emptyPriceBookLibrary("job-r4-gst");
  lib = appendPriceBookRevision(lib, mkExcl("Slab area", 180), "Slab Rate", null, () => b1, now);
  lib = appendPriceBookRevision(lib, mkExcl("Site establishment", 1500), "Site Est", null, () => b2, now);
  lib = addPricedLine(lib, b1, 1, 2, "88.97", makeId, now); // 16,014.60
  lib = addPricedLine(lib, b2, 1, 2, "1", makeId, now);     //  1,500.00 -> sub 17,514.60, gst 1,751.46, inc 19,266.06
  const draft = buildQuoteDraft(lib, details, null, new Date(now));
  const est = composeEstimate(lib, null);
  const text = await quoteText(await quoteDraftPdf(draft, est));
  assert.match(text, /Subtotal \(ex GST\)\s+AUD 17,514\.60/);
  assert.match(text, /GST \(10%\)\s+AUD 1,751\.46/);
  assert.match(text, /Total \(inc GST\)\s+AUD 19,266\.06/);
});

test("#216: mixed-tax quote PDF shows Amount (ex GST) column where visible line amounts sum exactly to Subtotal (ex GST)", async () => {
  const bEx1 = "00000000-0000-4000-8000-000000000501";
  const bEx2 = "00000000-0000-4000-8000-000000000502";
  const bInc = "00000000-0000-4000-8000-000000000503";
  const mk = (taxBasis: "exclusive" | "inclusive", taxPercent: number, desc: string, rate: number): PriceImport => ({
    metadata: { supplier: "Round18 Supplier", currency: "AUD", amountDecimals: 2, taxBasis, taxPercent, effectiveDate: "2026-12-10", sourceReference: "R18" },
    source: { ...rates.source, sha256: "a".repeat(64) },
    rows: [{ sourceLine: 2, stockCode: "R18", description: desc, unit: "ea", rate }],
  });
  let lib = emptyPriceBookLibrary("job-r18-216");
  lib = appendPriceBookRevision(lib, mk("exclusive", 10, "Timber framing", 1235), "Frame", null, () => bEx1, now);
  lib = appendPriceBookRevision(lib, mk("exclusive", 0, "Council permit", 250), "Permit", null, () => bEx2, now);
  lib = appendPriceBookRevision(lib, mk("inclusive", 10, "Door hardware", 599.97), "Hardware", null, () => bInc, now);
  lib = addPricedLine(lib, bEx1, 1, 2, "1", makeId, now); // 1,235.00 ex
  lib = addPricedLine(lib, bEx2, 1, 2, "1", makeId, now); // 250.00 ex (GST-free)
  lib = addPricedLine(lib, bInc, 1, 2, "1", makeId, now); // 599.97 inc = 545.43 ex + 54.54 GST
  const draft = buildQuoteDraft(lib, details, null, new Date(now));
  const text = await quoteText(await quoteDraftPdf(draft));
  assert.ok(text.includes("Amount (ex GST)"), "column header names Amount (ex GST)");
  assert.ok(text.includes("AUD 1,235.00"), "ex GST line 1 printed");
  assert.ok(text.includes("AUD 250.00"), "ex GST line 2 printed");
  assert.ok(text.includes("AUD 545.43"), "tax-inclusive line prints ex GST amount 545.43 in Amount column so lines sum to 2,030.43");
  assert.ok(text.includes("Inc GST AUD 599.97 (545.43 ex + 54.54 GST)"), "inclusive note explains the 599.97 -> 545.43 + 54.54 split");
  assert.match(text, /Subtotal \(ex GST\)\s+AUD 2,030\.43/);
  assert.match(text, /GST \(10%\)\s+AUD 178\.04/);
  assert.match(text, /Total \(inc GST\)\s+AUD 2,208\.47/);
});

test("#219: PriceBookPanel marks required import fields and explains missing requirements beside Review import", () => {
  const panel = readFileSync(new URL("./PriceBookPanel.tsx", import.meta.url), "utf8");
  assert.match(panel, /Supplier \*/);
  assert.match(panel, /Source reference \*/);
  assert.match(panel, /Effective date \*/);
  assert.match(panel, /data-testid="review-import-missing"/);
  assert.match(panel, /Required before review:/);
});

test("JEV-COM-01: mixed-tax composed PDF itemizes discount/contingency/margin, excludes 0% pass-through fees from markup, and reconciles to exact cent", async () => {
  const { setEstimateAdjustments } = await import("./estimateAdjustments.ts");
  const { composeEstimate, verifyComposedGroup } = await import("./estimateComposition.ts");
  const bTaxed = "00000000-0000-4000-8000-000000000601";
  const bFree = "00000000-0000-4000-8000-000000000602";
  const mk = (taxPercent: number, desc: string, rate: number): PriceImport => ({
    metadata: { supplier: "Commercial Audit Supplier", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent, effectiveDate: "2026-12-17", sourceReference: "JEV-COM" },
    source: { ...rates.source, sha256: "b".repeat(64) },
    rows: [{ sourceLine: 2, stockCode: `JEV-${taxPercent}`, description: desc, unit: "ea", rate }],
  });
  let lib = emptyPriceBookLibrary("job-jev-com");
  lib = appendPriceBookRevision(lib, mk(10, "Superstructure works", 562723.5), "Works", null, () => bTaxed, now);
  lib = appendPriceBookRevision(lib, mk(0, "Council & QLeave statutory fees", 6450), "Statutory", null, () => bFree, now);
  lib = addPricedLine(lib, bTaxed, 1, 2, "1", makeId, now);
  lib = addPricedLine(lib, bFree, 1, 2, "1", makeId, now);
  lib = setEstimateAdjustments(lib, {
    discountPercent: "2",
    contingencyPercent: "5",
    marginPercent: "11.5",
    note: "Builder margin; statutory pass-through fees excluded",
    excludeZeroTaxFromAdjustments: true,
  });

  const composed = composeEstimate(lib, null);
  assert.equal(composed.groups.length, 2);
  assert.ok(composed.groups.every(verifyComposedGroup), "every composed group verifies independently");
  const freeGroup = composed.groups.find((g) => g.taxPercent === 0)!;
  const taxedGroup = composed.groups.find((g) => g.taxPercent === 10)!;
  assert.equal(freeGroup.discountMinor, 0, "0% statutory pass-through fee has 0 discount");
  assert.equal(freeGroup.contingencyMinor, 0, "0% statutory pass-through fee has 0 contingency");
  assert.equal(freeGroup.marginMinor, 0, "0% statutory pass-through fee has 0 margin");
  assert.equal(freeGroup.net, "6450.00", "0% statutory pass-through fee stays exact $6,450.00");
  assert.equal(freeGroup.tax, "0.00");
  assert.ok(taxedGroup.marginMinor > 0, "10% group receives builder margin");

  // Check exact cent reconciliation between itemized rows and subtotal
  const expectedNetMinor =
    (taxedGroup.baseMinor + freeGroup.baseMinor) -
    taxedGroup.discountMinor +
    taxedGroup.contingencyMinor +
    taxedGroup.marginMinor;
  assert.equal(expectedNetMinor, taxedGroup.netMinor + freeGroup.netMinor);

  const draft = buildQuoteDraft(lib, details, null, new Date(now));
  const text = await quoteText(await quoteDraftPdf(draft, composed));
  assert.match(text, /Lines subtotal \(ex GST\)\s+AUD 569,173\.50/);
  assert.match(text, /Discount 2% \(excl\. 0% pass-through\)/);
  assert.match(text, /Contingency 5% \(excl\. 0% pass-through\)/);
  assert.match(text, /Margin 11\.5% \(excl\. 0% pass-through\)/);
  assert.match(text, /Discount, contingency and margin adjustments are itemized in the estimate breakdown above/);
  assert.match(text, /adjustments round conservatively to the cent \(discount down; contingency and margin up\), and GST rounds half-up on taxable lines only/);
  assert.doesNotMatch(text, /No waste, delivery, labour, margin or site conditions are added unless listed above/);
});

test("JEV-COM-02: saved quote header details round-trip cleanly through PriceBookLibrary JSON for v4 backup restore", async () => {
  const { setSavedQuoteDetails } = await import("./priceBooks.ts");
  const base = priced();
  const withHeader = setSavedQuoteDetails(base, {
    from: "Affordable Constructions Pty Ltd",
    abn: "12 345 678 901",
    licenceNumber: "QBCC 1512345",
    customer: "Lot 412 Currumbin Owner",
    siteAddress: "Lot 412 RP214890, Currumbin QLD 4223",
    reference: "Q-C1-LOT412-REV1",
    validDays: 30,
    notes: "Includes Class P bored piers and BAL-29 compliance.",
  });
  const roundTripped = parsePriceBookLibrary(JSON.stringify(withHeader), withHeader.jobId);
  assert.deepEqual(roundTripped.quoteDetails, withHeader.quoteDetails);
  assert.equal(roundTripped.quoteDetails?.customer, "Lot 412 Currumbin Owner");
  assert.equal(roundTripped.quoteDetails?.reference, "Q-C1-LOT412-REV1");
});
