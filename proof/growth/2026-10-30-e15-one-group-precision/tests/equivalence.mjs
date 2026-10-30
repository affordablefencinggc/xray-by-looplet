// Codex A finding 12: the fix must change nothing where every source of a group keeps one precision. This composes the same synthetic libraries with the
// code before the fix (estimateComposition.ts, preliminaries.ts and scenarios.ts from the given commit, copied to a temporary folder) and with the working
// tree, and compares the JSON byte for byte. Then it prints the finding's own input both ways.
//   node --experimental-strip-types proof/growth/2026-10-30-e15-one-group-precision/tests/equivalence.mjs [before-commit]
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "../../../..");
const before = process.argv[2] ?? "28cd4e335";
const pricing = pathToFileURL(join(root, "src/studio/pricing")).href + "/";
const dir = mkdtempSync(join(tmpdir(), "finding12-"));
for (const name of ["estimateComposition", "preliminaries", "scenarios"]) {
  let text = execFileSync("git", ["show", `${before}:src/studio/pricing/${name}.ts`], { cwd: root, encoding: "utf8" });
  text = text.replace(/from "\.\/(estimateComposition|preliminaries)\.ts"/g, 'from "./$1.ts"').replace(/from "\.\/(?!estimateComposition\.ts|preliminaries\.ts)/g, `from "${pricing}`);
  writeFileSync(join(dir, `${name}.ts`), text);
}
const load = (p) => import(pathToFileURL(p).href);
const old = { c: await load(join(dir, "estimateComposition.ts")), p: await load(join(dir, "preliminaries.ts")), s: await load(join(dir, "scenarios.ts")) };
const now = { c: await load(join(root, "src/studio/pricing/estimateComposition.ts")), p: await load(join(root, "src/studio/pricing/preliminaries.ts")), s: await load(join(root, "src/studio/pricing/scenarios.ts")) };
const pb = await load(join(root, "src/studio/pricing/priceBooks.ts"));
const { addReviewedConversion } = await load(join(root, "src/studio/pricing/currencyConversion.ts"));
const { addReviewedEscalation } = await load(join(root, "src/studio/pricing/estimateEscalation.ts"));
const { setEstimateAdjustments } = await load(join(root, "src/studio/pricing/estimateAdjustments.ts"));

let seq = 9000;
const makeId = () => `00000000-0000-4000-8000-${String(seq++).padStart(12, "0")}`;
const T = "2026-10-22T00:00:00.000Z";
const source = { fileName: "rates.csv", sha256: "f".repeat(64), sizeBytes: 100, delimiter: ",", kind: "csv", headers: ["code", "description", "unit", "rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } };
const book = (currency, rate, amountDecimals = 2, taxBasis = "exclusive") => ({ metadata: { supplier: "QA synthetic supplier", currency, amountDecimals, taxBasis, taxPercent: taxBasis === "inclusive" ? 10 : 10, effectiveDate: "2026-10-22", sourceReference: "Synthetic" },
  source, rows: [{ sourceLine: 2, stockCode: "QA-1", description: "Synthetic item", unit: "each", rate }] });
function lib(specs) {
  let l = pb.emptyPriceBookLibrary("job-eq");
  specs.forEach(([currency, rate, qty, dp = 2, basis = "exclusive"], i) => { l = pb.appendPriceBookRevision(l, book(currency, rate, dp, basis), `Book ${i}`, null, makeId, T); l = pb.addPricedLine(l, l.books[i].id, 1, 2, qty, makeId, T); });
  return l;
}
const esc = (l) => addReviewedEscalation(l, { label: "Supplier increase", percent: "4", bookId: null, ratesDatedOnOrBefore: "2026-12-31", effectiveDate: "2027-01-01", source: "Synthetic notice", reviewedBy: "QA" }, makeId, T);
const conv = (l, toDecimals = 2, from = "USD") => addReviewedConversion(l, { from, to: "AUD", rate: "1.5", toDecimals, source: "Synthetic sheet", effectiveDate: "2026-12-01", reviewedBy: "QA" }, makeId, T);
const adj = (l) => setEstimateAdjustments(l, { discountPercent: "10", contingencyPercent: "5", marginPercent: "12", note: "Synthetic" });
const prelim = (l, over) => now.p.addPreliminary(l, { label: "Site establishment", kind: "fixed", currency: "AUD", taxBasis: "exclusive", taxPercent: 10, amount: "500.00", source: "Synthetic", notInMeasuredRates: true, ...over }, makeId, T);
const e13 = () => adj(conv(esc(lib([["AUD", 100, "10"], ["USD", 20, "10"]]))));
const cases = [
  ["E-13 example, target AUD", e13(), "AUD"],
  ["E-13 example, no target", e13(), null],
  ["no conversion recorded, target AUD", adj(lib([["AUD", 100, "10"], ["USD", 20, "10"]])), "AUD"],
  ["tax included", adj(lib([["AUD", 11, "10", 2, "inclusive"]])), null],
  ["tax included and excluded in one currency", adj(lib([["AUD", 11, "10", 2, "inclusive"], ["AUD", 100, "3"]])), null],
  ["E-15 fixed, time-related and percent items", prelim(prelim(prelim(e13()), { label: "Supervision", kind: "time-related", amount: undefined, weeklyRate: "1200.00", weeks: "2.5" }), { label: "Scaffold", kind: "percent-of-measured", amount: undefined, percent: "3.33" }), "AUD"],
  ["E-15 USD item converted", prelim(e13(), { currency: "USD", label: "Crane" }), "AUD"],
  ["three decimals throughout, converted to three", adj(conv(lib([["AUD", 0.005, "7", 3], ["USD", 0.333, "3", 3]]), 3)), "AUD"],
  ["four decimals only", lib([["AUD", 0.0005, "9", 4]]), null],
  ["zero decimals only", lib([["JPY", 120, "4", 0]]), null],
];
let same = 0, differ = 0;
for (const [name, library, target] of cases) {
  const a = JSON.stringify(old.c.composeEstimate(library, target)), b = JSON.stringify(now.c.composeEstimate(library, target));
  const pa = JSON.stringify([...old.p.preliminaryAmounts(library)].map(([k, v]) => [k, String(v.minor), v.basis])), pbb = JSON.stringify([...now.p.preliminaryAmounts(library)].map(([k, v]) => [k, String(v.minor), v.basis]));
  const ok = a === b && pa === pbb;
  ok ? same++ : differ++;
  console.log(`${ok ? "SAME  " : "DIFFER"} ${name}: ${now.c.composeEstimate(library, target).groups.map((g) => `${g.currency} ${g.total}`).join(", ")} (${b.length} bytes of JSON)`);
}
// The E-11 comparison with an option.
{
  let l = e13();
  l = now.s.addScenario(l, { name: "Extra fence run", kind: "option", reason: "Client option", source: "Synthetic R-1", omits: [], adds: [{ bookId: l.books[0].id, bookRevision: 1, sourceLine: 2, quantity: "5" }] }, makeId, T);
  const a = JSON.stringify(old.s.compareScenarios(l, "AUD")), b = JSON.stringify(now.s.compareScenarios(l, "AUD"));
  a === b ? same++ : differ++;
  console.log(`${a === b ? "SAME  " : "DIFFER"} E-11 scenario comparison with an option (${b.length} bytes of JSON)`);
}
console.log(`\n${same} of ${same + differ} single-precision cases are byte for byte the same before (${before}) and after.`);
// The finding's own input.
{
  const l = now.p.addPreliminary(lib([["AUD", 0.005, "1", 3]]), { label: "Site sign", kind: "fixed", currency: "AUD", taxBasis: "exclusive", taxPercent: 10, amount: "0.01", source: "Synthetic", notInMeasuredRates: true }, makeId, T);
  const show = (e) => e.groups.map((g) => `${g.currency} ${g.decimals} dp: net ${g.net}, tax ${g.tax}, total ${g.total}`).join(" | ");
  console.log(`\nFinding 12 input (AUD 0.005 x 1 kept to 3 dp; fixed preliminary AUD 0.01; both tax excluded 10%):\n  before: ${show(old.c.composeEstimate(l))}\n  after:  ${show(now.c.composeEstimate(l))}`);
}
process.exitCode = differ ? 1 : 0;
