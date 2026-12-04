import { createHash } from "node:crypto";
import { appendPriceBookRevision, emptyPriceBookLibrary, parsePriceCsv, previewPriceRows, type PriceImport } from "../pricing/priceBooks.ts";
import { acceptProductMatch, addRequestedItem } from "../pricing/procurementActions.ts";

const fixtureId = (suffix: number) => `00000000-0000-4000-8000-${String(suffix).padStart(12, "0")}` as const;
export const fixtureIds = {
  book: fixtureId(1), east: fixtureId(2), west: fixtureId(3), eastMatch: fixtureId(12), westMatch: fixtureId(13),
  eastLine: fixtureId(20), westLine: fixtureId(21), genericLine: fixtureId(22), alternative: fixtureId(23),
};
export const fixtureTime = "2026-12-04T00:00:00.000Z";
export const fixtureAttributes = { grade: "A", size: "40 mm", finish: "zinc" };

/** Node-side test fixture. The original CSV, imported rows and source receipt correspond byte for byte. */
export function makeAcceptedMatchCatalogue(rate = 12) {
  const csv = 'Code,Description,Unit,Rate\r\nBR-A,"Bracket A, 40 mm, zinc",ea,' + rate + '\r\nBR-B,"Bracket B, 40 mm, zinc",ea,7\r\n';
  const table = parsePriceCsv(csv);
  const mapping = { stockCode: 0, description: 1, unit: 2, rate: 3 };
  const { rows, errors } = previewPriceRows(table, mapping);
  if (errors.length) throw Error(errors.join(" "));
  const supply: PriceImport = {
    metadata: { supplier: "Fixture supplier", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10,
      effectiveDate: "2026-12-04", sourceReference: "Fixture bracket schedule" },
    source: { fileName: "fixture-brackets.csv", sizeBytes: Buffer.byteLength(csv), sha256: createHash("sha256").update(csv).digest("hex"),
      delimiter: ",", headers: table.headers, mapping },
    rows,
  };
  return { csv, supply };
}

/** Two independent requests deliberately share the same catalogue rate and quantity. */
export function makeAcceptedMatchPricingFixture({ jobId = "fixture-p04-matched-worksheet", quantity = "3", rate = 12 } = {}) {
  const { csv, supply } = makeAcceptedMatchCatalogue(rate);
  let library = appendPriceBookRevision(emptyPriceBookLibrary(jobId), supply, "Fixture bracket catalogue", null, () => fixtureIds.book, fixtureTime);
  for (const [description, itemId, matchId] of [
    ["East bracket", fixtureIds.east, fixtureIds.eastMatch],
    ["West bracket", fixtureIds.west, fixtureIds.westMatch],
  ] as const) {
    library = addRequestedItem(library, { description, quantity, unit: "ea", attributes: fixtureAttributes }, () => itemId, fixtureTime);
    library = acceptProductMatch(library, { itemId, bookId: fixtureIds.book, bookRevision: 1, sourceLine: 2, offered: fixtureAttributes },
      "Fixture estimator", () => matchId, fixtureTime);
  }
  return { library, supply, csv };
}
