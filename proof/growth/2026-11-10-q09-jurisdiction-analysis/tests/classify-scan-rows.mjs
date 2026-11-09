// Q-09: the 23 sentences of scan-claims.json that use a compliance, certification or conformance word and are not negated in the same sentence, each READ by a person and given a category and a reason (this file is the reading; the scan is
// scan-claims.mjs). A "positive claim" would be a sentence that says the product's own output complies with, is certified to, or conforms to something. None is.
//   node classify-scan-rows.mjs      writes classify-scan-rows.json and prints the table
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const scan = JSON.parse(readFileSync(join(import.meta.dirname, "scan-claims.json"), "utf8"));
const rows = scan.rows.filter((r) => !r.test && r.kind !== "standard-named" && !r.negated);
const BY = [
  [/^src\/studio\/industries\/plumbing\//, "exclusion", "an item of the worksheet's exclusions list (what the draft does NOT do)"],
  [/^src\/studio\/industries\/electrical\/testHandover\.ts/, "exclusion", "an item of the exclusions list"],
  [/^src\/studio\/architect\/alterationSchedules\.ts/, "requirement", "an 'unknowns' entry: says a person with a licence or registration must certify; the product certifies nothing"],
  [/^src\/studio\/architect\/ArchitectCadExchange\.tsx:530/, "negated-across-lines", "the end of a sentence whose negation is on the previous line ('...no structural or regulatory certification is implied')"],
  [/^src\/studio\/industries\/hvac\/ductMaterialBasis\.ts/, "negated-across-lines", "the end of a comment sentence whose negation is on the previous line ('... no ... certification here')"],
  [/^src\/studio\/industries\/residential-building\/ResidentialBuildingDraftPanel\.tsx/, "statement-of-law", "states the legal duty of the person using the draft (WHS Act 2011 s26A); not a claim about what the product's output meets"],
  [/^engine\/python\/xray\/markup_writer\.py/, "technical-standard", "'standards-compliant PDF viewer': about the PDF file format, not a regulatory claim"],
  [/^public\/industry-coverage\/catalogue\.json/, "catalogue-text", "the name of an industry in the coverage catalogue ('Building certification and inspection')"],
  [/^public\/mindmap-topdown\.html/, "admin-feature-text", "descriptions of staff-certification and marketing-compliance features in a static mind-map page, not product output"],
  [/^public\/ocr\/TESSERACT-JS-LICENSE\.md/, "licence-text", "third-party licence wording"],
];
const out = rows.map((r) => { const hit = BY.find(([re]) => re.test(`${r.file}:${r.line}`)); return { file: r.file, line: r.line, word: r.match, category: hit?.[1] ?? "UNCLASSIFIED", reason: hit?.[2] ?? "", sentence: r.text.slice(0, 200) }; });
const counts = {}; for (const o of out) counts[o.category] = (counts[o.category] ?? 0) + 1;
writeFileSync(join(import.meta.dirname, "classify-scan-rows.json"), JSON.stringify({ schema: "xray.q09-scan-reading/v1", sentences: out.length, byCategory: counts, positiveClaimsAboutTheProductsOutput: out.filter((o) => o.category === "UNCLASSIFIED" || o.category === "positive-claim").length, rows: out }, null, 2) + "\n");
console.log(`${out.length} sentences read: ${JSON.stringify(counts)}; positive claims about the product's output: ${out.filter((o) => o.category === "UNCLASSIFIED" || o.category === "positive-claim").length}`);
