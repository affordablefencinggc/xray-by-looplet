import { createHash } from "node:crypto";
import { appendPriceBookRevision, emptyPriceBookLibrary, parsePriceBookLibrary } from "../../../src/studio/pricing/priceBooks.ts";
import { acceptProductMatch, addRequestedItem } from "../../../src/studio/pricing/procurementActions.ts";
import { priceAcceptedMatch } from "../../../src/studio/procurement/acceptedMatchPricing.ts";

const id = (number) => "00000000-0000-4000-8000-" + String(number).padStart(12, "0");
const at = "2026-12-04T00:00:00.000Z";
export const matchPricingIds = {
  book: id(1), eastItem: id(2), westItem: id(3), eastMatch: id(12), westMatch: id(13), eastLine: id(20), westLine: id(21),
};
const csv = "Code,Description,Unit,Rate\nBR-A,Grade A zinc bracket 40 mm,ea,12.00\nBR-B,Grade B zinc bracket 40 mm,ea,7.00\n";
const attributes = { grade: "A", size: "40 mm", finish: "Zinc" };

export function matchPricingFixture(jobId, { pricedEast = false } = {}) {
  const book = {
    metadata: { supplier: "Fixture catalogue", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10,
      effectiveDate: "2026-12-04", sourceReference: "Fixture bracket catalogue" },
    source: { fileName: "fixture-brackets.csv", sizeBytes: Buffer.byteLength(csv), sha256: createHash("sha256").update(csv).digest("hex"),
      delimiter: ",", headers: ["Code", "Description", "Unit", "Rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } },
    rows: [
      { sourceLine: 2, stockCode: "BR-A", description: "Grade A zinc bracket 40 mm", unit: "ea", rate: 12 },
      { sourceLine: 3, stockCode: "BR-B", description: "Grade B zinc bracket 40 mm", unit: "ea", rate: 7 },
    ],
  };
  let library = appendPriceBookRevision(emptyPriceBookLibrary(jobId), book, "Fixture bracket rates", null, () => matchPricingIds.book, at);
  for (const [description, itemId, matchId] of [
    ["East bracket", matchPricingIds.eastItem, matchPricingIds.eastMatch],
    ["West bracket", matchPricingIds.westItem, matchPricingIds.westMatch],
  ]) {
    library = addRequestedItem(library, { description, unit: "ea", quantity: "3", attributes }, () => itemId, at);
    library = acceptProductMatch(library, { itemId, bookId: matchPricingIds.book, bookRevision: 1, sourceLine: 2, offered: attributes },
      "Fixture reviewer", () => matchId, at);
  }
  if (pricedEast) library = priceAcceptedMatch(library, matchPricingIds.eastMatch, () => matchPricingIds.eastLine, at);
  return parsePriceBookLibrary(JSON.stringify(library), jobId);
}
