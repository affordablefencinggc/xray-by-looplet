// Q-07 analysis (2026-11-10): my first run of the SC-10 seed (proof/growth/2026-10-22-e08-e09-build-up/browser/seed-source.mjs) threw a ZodError at appendPriceBookRevision. This script repeats the seed price-book call in plain node (Node 24 imports the .ts source directly) with the supplier id the e08/e09 harness passes (a UUID) and with the id I had passed (not a UUID), to find out whether the seed is stale. It is not: the cause was MY input.
// and prints the ZodError's issues: the exact message and the schema field that does not match. The shared seed is NOT edited and NOT repaired (other rows cite it). No browser.
// Usage: node seed-zod-error.mjs > seed-zod-error.out.txt
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
const repo = join(import.meta.dirname, "..", "..", "..", "..");
const price = await import(pathToFileURL(join(repo, "src/studio/pricing/priceBooks.ts")).href);
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const projectId = "seed-zod-probe", now = new Date().toISOString();
const csv = "Stock code,Description,Unit,Rate" + String.fromCharCode(13, 10) + "WALL-MAT,Wall material,m,10" + String.fromCharCode(13, 10) + "LAB-H,Labour per hour,h,40" + String.fromCharCode(13, 10) + "PLANT-H,Plant per hour,h,100" + String.fromCharCode(13, 10);
const csvBytes = new TextEncoder().encode(csv);
const table = price.parsePriceCsv(csv), mapping = price.suggestPriceMapping(table.headers), preview = price.previewPriceRows(table, mapping);
console.log("preview rows: " + preview.rows.length + ", errors: " + preview.errors.length);
// the seed's own call, with the supplier id it is given: the e08/e09 harness passes a UUID (e08-e09-build-up.mjs line 16); my first attempt passed a non-UUID string (my mistake)
function attempt(label, supplierId) {
  try {
    price.appendPriceBookRevision(price.emptyPriceBookLibrary(projectId), {
      metadata: { supplier: "Controlled SC10 Supplier", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: "2026-09-19", sourceReference: "SC10 controlled supplier schedule revision 1" },
      source: { fileName: "sc10-supplier-r1.csv", sha256: digest(csvBytes), sizeBytes: csvBytes.byteLength, kind: "csv", delimiter: ",", headers: table.headers, mapping }, rows: preview.rows,
    }, "SC10 material and labour", null, () => supplierId, now);
    console.log(label + " (" + supplierId + "): NO ERROR, the seed's price-book call is accepted today");
  } catch (error) {
    console.log(label + " (" + supplierId + "): " + error.name);
    for (const i of (error.issues ?? [])) console.log("  path " + JSON.stringify(i.path) + " code " + i.code + " message: " + i.message);
  }
}
attempt("the harness's own supplier id", "10000000-0000-4000-8000-000000000010");
attempt("the id I passed first (not a UUID)", "supplier-q07");
