import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, parsePriceBookLibrary, resolvePricedLine,
} from "../../../src/studio/pricing/priceBooks.ts";
import {
  acceptProductMatch, addRequestedItem, previewProductMatch, removeProductMatch,
} from "../../../src/studio/pricing/procurementActions.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const baseline = "261374a81e5e74d4befef699651afac392928c42";
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const paths = ["src/studio/pricing/priceBooks.ts", "src/studio/pricing/procurement.ts", "src/studio/pricing/procurementActions.ts"];
git("diff", "--exit-code", baseline, "--", ...paths);
const id = (number) => "00000000-0000-4000-8000-" + String(number).padStart(12, "0");
const at = "2026-12-04T00:00:00.000Z";
const job = "fixture-p04-independent";
const bookId = id(1);
const book = {
  metadata: { supplier: "Fixture catalogue", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: "2026-12-04", sourceReference: "Fixture rate sheet" },
  source: { fileName: "fixture.csv", sizeBytes: 100, sha256: "b".repeat(64), delimiter: ",", headers: ["Code", "Description", "Unit", "Rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } },
  rows: [
    { sourceLine: 2, stockCode: "BR-A", description: "Bracket Grade A, 40 mm, zinc", unit: "ea", rate: 12 },
    { sourceLine: 3, stockCode: "BR-B", description: "Bracket Grade B, 40 mm, zinc", unit: "ea", rate: 7 },
  ],
};
const wanted = { grade: "A", size: "40 mm", finish: "zinc" };
let value = appendPriceBookRevision(emptyPriceBookLibrary(job), book, "Fixture supplier book", null, () => bookId, at);
for (const [number, description] of [[2, "East bracket"], [3, "West bracket"]]) {
  const itemId = id(number);
  value = addRequestedItem(value, { description, unit: "ea", quantity: "3", attributes: wanted }, () => itemId, at);
  value = acceptProductMatch(value, { itemId, bookId, bookRevision: 1, sourceLine: 2, offered: wanted }, "Fixture reviewer", () => id(number + 10), at);
}
const reopen = (library) => parsePriceBookLibrary(JSON.stringify(library), job);
value = reopen(value);
assert.equal(value.procurement.matches.length, 2);
assert.equal(value.worksheet.length, 0);
assert.deepEqual(value.procurement.matches.map((match) => [match.itemId, match.id, match.bookId, match.bookRevision, match.sourceLine]), [
  [id(2), id(12), bookId, 1, 2], [id(3), id(13), bookId, 1, 2],
]);
const different = { itemId: id(2), bookId, bookRevision: 1, sourceLine: 3, offered: { ...wanted, grade: "B" } };
const refusal = previewProductMatch(value, different);
assert.equal(refusal.ok, false);
assert.deepEqual(refusal.problems, ["Grade differs: requested A, offered B."]);
assert.throws(() => acceptProductMatch(value, different, "Fixture reviewer"), /Grade differs/);

function priceSeparately(sourceLine, lineId) {
  const library = reopen(addPricedLine(value, bookId, 1, sourceLine, "3", () => id(lineId), at));
  const line = library.worksheet[0];
  const { row, amount } = resolvePricedLine(library, line);
  return { library, line, stockCode: row.stockCode, amount };
}
const acceptedSource = priceSeparately(2, 20);
const otherSource = priceSeparately(3, 21);
assert.equal(acceptedSource.amount, "36.00");
assert.equal(otherSource.amount, "21.00");
assert.deepEqual(Object.keys(acceptedSource.line).sort(), ["addedAt", "bookId", "bookRevision", "id", "quantity", "sourceLine"]);
const afterRemoval = reopen(removeProductMatch(removeProductMatch(acceptedSource.library, id(12)), id(13)));
assert.equal(afterRemoval.procurement.matches.length, 0);
assert.deepEqual(afterRemoval.worksheet, acceptedSource.library.worksheet);
console.log(JSON.stringify({
  baseline, current: git("rev-parse", "HEAD"), sourceTree: git("rev-parse", "HEAD:src"), node: process.version,
  requested: value.procurement.items.map(({ id, description, quantity, unit }) => ({ id, description, quantity, unit })),
  accepted: value.procurement.matches.map(({ id, itemId, bookId, bookRevision, sourceLine }) => ({ id, itemId, bookId, bookRevision, sourceLine })),
  worksheetAfterAcceptance: value.worksheet.length, wrongGradeRefusal: refusal.problems,
  pricedIndependently: [acceptedSource, otherSource].map(({ stockCode, line, amount }) => ({ stockCode, line, amount })),
  remaining: { pricedLines: afterRemoval.worksheet.length, acceptedMatches: afterRemoval.procurement.matches.length },
}, null, 2));
