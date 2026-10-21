import test from "node:test";
import assert from "node:assert/strict";
import {
  addPricedLine,
  appendPriceBookRevision,
  emptyPriceBookLibrary,
  parsePriceBookLibrary,
  persistPriceBooks,
  priceBookKey,
  priceRevisionCsv,
  readPriceBooks,
  resolvePricedLine,
  type PriceImport,
} from "./priceBooks.ts";
import { buildQuoteDraft, issueQuote, quoteDraftPdf } from "./quotePdf.ts";

/**
 * Synthetic E-03 fixture: one named supplier price book, two supplier revisions
 * of the same rate line, and one issued estimate taken against revision 1.
 * The values are invented and no customer plan, address, model or source
 * document is involved.
 */
const bookId = "00000000-0000-4000-8000-000000000011";
let counter = 20;
const makeId = () =>
  `00000000-0000-4000-8000-${String(counter++).padStart(12, "0")}` as
    | `${string}-${string}-${string}-${string}-${string}`;
const issuedAt = "2026-10-21T11:00:00.000Z";
const jobId = "job-e03";
const bookName = "QA supplier rates";
const revisionOne: PriceImport = {
  metadata: {
    supplier: "QA synthetic supplier",
    currency: "AUD",
    amountDecimals: 2,
    taxBasis: "exclusive",
    taxPercent: 10,
    effectiveDate: "2026-10-21",
    sourceReference: "Synthetic E-03 fixture revision 1",
  },
  source: {
    fileName: "e03-r1.csv",
    sizeBytes: 136,
    sha256: "1".repeat(64),
    delimiter: ",",
    headers: ["Code", "Description", "Unit", "Rate"],
    mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 },
  },
  rows: [
    {
      sourceLine: 2,
      stockCode: "QA-POST",
      description: "Synthetic treated pine post 100x100x2400mm",
      unit: "ea",
      rate: 18.5,
    },
  ],
};
const revisionTwo: PriceImport = {
  ...revisionOne,
  metadata: {
    ...revisionOne.metadata,
    effectiveDate: "2026-10-22",
    sourceReference: "Synthetic E-03 fixture revision 2",
  },
  source: { ...revisionOne.source, fileName: "e03-r2.csv", sha256: "2".repeat(64) },
  rows: [{ ...revisionOne.rows[0], rate: 24 }],
};
const details = {
  from: "X-Ray QA synthetic",
  customer: "QA synthetic customer",
  siteAddress: "Synthetic site, QA",
  reference: "Q-E03-R1",
  validDays: 30,
  notes: "Synthetic E-03 proof.",
};
function storageFixture() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, raw: string) => {
      data.set(key, raw);
    },
  };
}
/**
 * The saved library after revision 2 was appended and the page was reloaded.
 * Every step is persisted on its own, exactly as the workspace saves after
 * each reviewed action, and the final state is read back from storage.
 */
function storedAfterRevisionTwo() {
  const storage = storageFixture();
  let session = readPriceBooks(storage, jobId);
  let library = appendPriceBookRevision(
    emptyPriceBookLibrary(jobId),
    revisionOne,
    bookName,
    null,
    () => bookId,
    issuedAt,
  );
  session = persistPriceBooks(storage, session, library);
  library = addPricedLine(session.value, bookId, 1, 2, "3", makeId, issuedAt);
  session = persistPriceBooks(storage, session, library);
  library = issueQuote(session.value, details, null, new Date(issuedAt), makeId);
  session = persistPriceBooks(storage, session, library);
  const issuedSnapshot = JSON.stringify(session.value.issuedQuotes![0]);
  library = appendPriceBookRevision(
    session.value,
    revisionTwo,
    bookName,
    bookId,
    makeId,
    issuedAt,
  );
  session = persistPriceBooks(storage, session, library);
  const restored = parsePriceBookLibrary(session.raw!, jobId);
  return { storage, restored, savedAgain: session, issuedSnapshot };
}
async function pdfText(bytes: Uint8Array) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes });
  const doc = await task.promise;
  try {
    const parts: string[] = [];
    for (let page = 1; page <= doc.numPages; page++) {
      const content = await (await doc.getPage(page)).getTextContent();
      parts.push(
        content.items
          .map((item) => ("str" in item ? item.str : ""))
          .join(" "),
      );
    }
    return parts.join(" ");
  } finally {
    await task.destroy();
  }
}

test("supplier revisions coexist and the earlier revision keeps its original rates", () => {
  const { restored } = storedAfterRevisionTwo();
  const book = restored.books[0];
  assert.equal(book.name, bookName);
  assert.equal(book.revisions.length, 2);
  assert.equal(book.revisions[0].revision, 1);
  assert.equal(book.revisions[0].rows[0].rate, 18.5);
  assert.equal(book.revisions[0].source.sha256, revisionOne.source.sha256);
  assert.equal(book.revisions[1].revision, 2);
  assert.equal(book.revisions[1].rows[0].rate, 24);
  assert.equal(book.revisions[1].source.sha256, revisionTwo.source.sha256);
  const exported = priceRevisionCsv(book, 1);
  assert.ok(exported.includes("18.50"), "revision 1 export keeps its original rate");
  assert.ok(!exported.includes("24.00"), "revision 1 export does not carry the newer rate");
  assert.ok(priceRevisionCsv(book, 2).includes("24.00"));
});

test("an old estimate reproduces against its original price book revision after a newer revision and a reload", async () => {
  const { storage, restored, issuedSnapshot } = storedAfterRevisionTwo();
  const snapshot = issuedSnapshot;
  assert.equal(restored.issuedQuotes![0].pricingBasis.books[0].revision, 1);
  assert.equal(restored.issuedQuotes![0].pricingBasis.books[0].sha256, revisionOne.source.sha256);
  assert.equal(restored.issuedQuotes![0].totals[0].amount, "55.50");
  assert.equal(restored.issuedQuotes![0].totals[0].totalWithTax, "61.05");
  assert.equal(restored.issuedQuotes![0].pricingBasis.books[0].revision, 1);
  assert.equal(restored.issuedQuotes![0].pricingBasis.books[0].sha256, revisionOne.source.sha256);
  assert.equal(restored.issuedQuotes![0].totals[0].totalWithTax, "61.05");
  assert.equal(storage.getItem(priceBookKey(jobId)), JSON.stringify(restored));

  const line = restored.worksheet[0];
  const resolved = resolvePricedLine(restored, line);
  assert.equal(line.bookRevision, 1);
  assert.equal(resolved.revision.revision, 1);
  assert.equal(resolved.row.rate, 18.5);
  assert.equal(resolved.amount, "55.50");
  assert.equal(resolved.outdated, true, "the newer revision must be reported as available");

  const text = await pdfText(await quoteDraftPdf(restored.issuedQuotes![0]));
  assert.match(text, /ISSUED QUOTE/);
  assert.match(text, /Q-E03-R1/);
  assert.match(text, /18\.50/);
  assert.match(text, /AUD 55\.50/);
  assert.match(text, /AUD 61\.05/);
  assert.match(text, /revision 1/);
  assert.ok(!text.includes("24.00"), "the old estimate must not show the newer rate");
});

test("a new estimate priced from the newer revision differs while the old estimate is untouched", () => {
  const { restored } = storedAfterRevisionTwo();
  const snapshot = JSON.stringify(restored.issuedQuotes![0]);
  const withNewLine = addPricedLine(restored, bookId, 2, 2, "2", makeId, issuedAt);
  const draft = buildQuoteDraft(
    withNewLine,
    { ...details, reference: "Q-E03-R2" },
    null,
    new Date(issuedAt),
  );
  assert.deepEqual(
    draft.lines.map((line) => [line.rate, line.amount]),
    [
      ["18.50", "55.50"],
      ["24.00", "48.00"],
    ],
  );
  assert.deepEqual(
    draft.pricingBasis.books.map((book) => book.revision).sort(),
    [1, 2],
  );
  assert.equal(draft.totals[0].amount, "103.50");
  assert.equal(JSON.stringify(restored.issuedQuotes![0]), snapshot);
});
