import { appendPriceBookRevision, emptyPriceBookLibrary, type PriceImport } from "../pricing/priceBooks.ts";
import { acceptProductMatch, addRequestedItem } from "../pricing/procurementActions.ts";

const fixtureId = (suffix: number) => `00000000-0000-4000-8000-${String(suffix).padStart(12, "0")}` as const;
export const fixtureIds = {
  book: fixtureId(1), east: fixtureId(2), west: fixtureId(3), eastMatch: fixtureId(12), westMatch: fixtureId(13),
  eastLine: fixtureId(20), westLine: fixtureId(21), genericLine: fixtureId(22), alternative: fixtureId(23),
};
export const fixtureTime = "2026-12-04T00:00:00.000Z";
export const fixtureAttributes = { grade: "A", size: "40 mm", finish: "zinc" };

/** Two independent requests deliberately share the same catalogue rate and quantity. */
export function makeAcceptedMatchPricingFixture({ jobId = "fixture-p04-matched-worksheet", quantity = "3", rate = 12 } = {}) {
  const supply: PriceImport = {
    metadata: { supplier: "Fixture supplier", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10,
      effectiveDate: "2026-12-04", sourceReference: "Fixture bracket schedule" },
    source: { fileName: "fixture-brackets.csv", sizeBytes: 120, sha256: "b".repeat(64), delimiter: ",",
      headers: ["Code", "Description", "Unit", "Rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } },
    rows: [
      { sourceLine: 2, stockCode: "BR-A", description: "Bracket A, 40 mm, zinc", unit: "ea", rate },
      { sourceLine: 3, stockCode: "BR-B", description: "Bracket B, 40 mm, zinc", unit: "ea", rate: 7 },
    ],
  };
  let library = appendPriceBookRevision(emptyPriceBookLibrary(jobId), supply, "Fixture bracket catalogue", null, () => fixtureIds.book, fixtureTime);
  for (const [description, itemId, matchId] of [
    ["East bracket", fixtureIds.east, fixtureIds.eastMatch],
    ["West bracket", fixtureIds.west, fixtureIds.westMatch],
  ] as const) {
    library = addRequestedItem(library, { description, quantity, unit: "ea", attributes: fixtureAttributes }, () => itemId, fixtureTime);
    library = acceptProductMatch(library, { itemId, bookId: fixtureIds.book, bookRevision: 1, sourceLine: 2, offered: fixtureAttributes },
      "Fixture estimator", () => matchId, fixtureTime);
  }
  return { library, supply };
}
