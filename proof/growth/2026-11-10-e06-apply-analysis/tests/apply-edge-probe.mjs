// Reads and RUNS the shipped apply planner (src/studio/pricing/priceBookApply.ts, edited by nobody) on four edges that neither the unit suite (priceBookApply.test.ts) nor the browser journey covers:
//   1 a revision with the same tax basis but another tax percent        2 stock codes and units that differ only in case or spaces
//   3 a rate that does not move (delta "0")                              4 two revisions of one book where the line is already on the newest one
//   node --experimental-strip-types tests/apply-edge-probe.mjs      prints one line per edge and writes apply-edge-probe.json next to this file
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary } from "../../../../src/studio/pricing/priceBooks.ts";
import { applyPriceBookPlan, planPriceBookApply, undoPriceBookApply } from "../../../../src/studio/pricing/priceBookApply.ts";

let counter = 500;
const makeId = () => `00000000-0000-4000-8000-${String(counter++).padStart(12, "0")}`;
const source = { fileName: "rates.csv", sha256: "b".repeat(64), sizeBytes: 100, delimiter: ",", kind: "csv", headers: ["code", "description", "unit", "rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } };
const meta = (date, extra = {}) => ({ supplier: "QA synthetic supplier", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: date, sourceReference: "Synthetic E-06 edge probe", ...extra });
const row = (sourceLine, stockCode, rate, unit = "ea") => ({ sourceLine, stockCode, description: `Item ${stockCode}`, unit, rate });
const build = (revisions, lineRows, lineRevision = 1) => {
  let lib = appendPriceBookRevision(emptyPriceBookLibrary("job-e06-probe"), revisions[0], "Probe book", null, makeId, "2026-10-01T00:00:00.000Z");
  const bookId = lib.books[0].id;
  for (const r of revisions.slice(1)) lib = appendPriceBookRevision(lib, r, "Probe book", bookId, makeId, "2026-11-01T00:00:00.000Z");
  for (const line of lineRows) lib = addPricedLine(lib, bookId, lineRevision, line, "5", makeId, "2026-10-02T00:00:00.000Z");
  return { lib, bookId };
};
const out = [], say = (id, finding, data) => { out.push({ id, finding, data }); console.log(`${id}: ${finding}`); };

// 1 same basis, another percent
{
  const r1 = { metadata: meta("2026-10-01"), source, rows: [row(2, "POST", 10)] };
  const r2 = { metadata: meta("2026-11-01", { taxPercent: 15 }), source, rows: [row(2, "POST", 11)] };
  const { lib, bookId } = build([r1, r2], [2]);
  const plan = planPriceBookApply(lib, { bookId, revision: 2 });
  say("1-tax-percent-differs", `status ${plan.entries[0].status}; reason "${plan.entries[0].reason}"`, { status: plan.entries[0].status, reason: plan.entries[0].reason, counts: plan.counts });
}
// 2 case and spaces
{
  const r1 = { metadata: meta("2026-10-01"), source, rows: [row(2, "post-1", 10, "EA")] };
  const r2 = { metadata: meta("2026-11-01"), source, rows: [row(2, "POST-1", 12, " ea ")] };
  const { lib, bookId } = build([r1, r2], [2]);
  const plan = planPriceBookApply(lib, { bookId, revision: 2 });
  say("2-case-and-spaces", `a stock code that differs only in case, and a unit that differs in case and spaces: status ${plan.entries[0].status}`, { status: plan.entries[0].status, reason: plan.entries[0].reason ?? null, delta: plan.entries[0].delta ?? null });
}
// 3 a rate that does not move
{
  const r1 = { metadata: meta("2026-10-01"), source, rows: [row(2, "PAL", 3)] };
  const r2 = { metadata: meta("2026-11-01"), source, rows: [row(2, "PAL", 3)] };
  const { lib, bookId } = build([r1, r2], [2]);
  const plan = planPriceBookApply(lib, { bookId, revision: 2 });
  const applied = applyPriceBookPlan(lib, plan);
  const undone = undoPriceBookApply(applied.library);
  say("3-rate-does-not-move", `status ${plan.entries[0].status}, delta "${plan.entries[0].delta}", the line is re-pinned to revision ${applied.library.worksheet[0].bookRevision} (the library revision goes ${lib.revision} -> ${applied.library.revision}); undo puts it back on ${undone.worksheet[0].bookRevision}`,
    { status: plan.entries[0].status, delta: plan.entries[0].delta, pinAfterApply: applied.library.worksheet[0].bookRevision, pinAfterUndo: undone.worksheet[0].bookRevision });
}
// 4 line already on the newest revision, preview of an older one
{
  const r1 = { metadata: meta("2026-10-01"), source, rows: [row(2, "RAIL", 12)] };
  const r2 = { metadata: meta("2026-11-01"), source, rows: [row(2, "RAIL", 13)] };
  const { lib, bookId } = build([r1, r2], [2], 2);
  const plan = planPriceBookApply(lib, { bookId, revision: 1 });
  say("4-apply-an-older-revision", `a line on revision 2 previewed against revision 1: status ${plan.entries[0].status}, rate ${plan.entries[0].fromRate} -> ${plan.entries[0].toRate} (${plan.entries[0].delta}); an older revision can be applied, nothing marks it as a step back`, { status: plan.entries[0].status, from: plan.entries[0].fromRate, to: plan.entries[0].toRate, delta: plan.entries[0].delta });
}
writeFileSync(join(import.meta.dirname, "apply-edge-probe.json"), JSON.stringify({ schema: "xray.e06-apply-edge-probe/v1", results: out }, null, 2) + "\n");
