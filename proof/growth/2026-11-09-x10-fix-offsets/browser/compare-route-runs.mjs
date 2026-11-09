// X-10 offsets fix: the route-level outcome of every row with the fix and with the fix's line taken out (the module as it was before the fix), side by side (wk-b12, 2026-11-09).
// Reads x10-route-offsets.json (green, the fix in place) and x10-route-offsets-red-offset-spellings-not-added.json (the one line that carries the fix emptied; run by x10-route-offsets.mjs --expect-red=offset-spellings-not-added).
// The claim to show: the rows that differ are exactly the offset rows (unaligned base64 and base32, the sentence, the data URL, the pieces), and every other row (the transforms caught before, the two still-not-caught
// ones, every control) has the same outcome with and without the fix.
//   node compare-route-runs.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const here = import.meta.dirname;
const withFix = JSON.parse(readFileSync(join(here, "x10-route-offsets.json"), "utf8"));
const without = JSON.parse(readFileSync(join(here, "x10-route-offsets-red-offset-spellings-not-added.json"), "utf8"));
const a = new Map(withFix.outcomes.map((o) => [o.id, o.outcome])), b = new Map(without.outcomes.map((o) => [o.id, o.outcome]));
const ids = [...a.keys()];
const differ = ids.filter((id) => a.get(id) !== b.get(id)).map((id) => ({ id, withoutTheFix: b.get(id), withTheFix: a.get(id) }));
const same = ids.filter((id) => a.get(id) === b.get(id));
const isOffsetRow = (id) => /^(base64-key-at-byte-offset-[1245]|base32-key-at-byte-offset-[12346789]|base64-of-a-sentence-with-the-key|base64-in-a-data-url|base\d\d-first-20-characters)/.test(id.replace(/\s/g, ""));
const evidence = { schema: "xray.x10.route-offsets-compare/v1", rows: ids.length, sameWithAndWithoutTheFix: same.length, differ,
  everyDifferingRowWasDeliveredBeforeAndRefusedNow: differ.every((d) => d.withoutTheFix === "delivered" && d.withTheFix === "refused"),
  everyDifferingRowIsAnOffsetRow: differ.every((d) => isOffsetRow(d.id)),
  noOffsetRowStayedDelivered: ids.filter((id) => isOffsetRow(id)).every((id) => a.get(id) === "refused"),
  unchangedRowsByKind: { refusedBothWays: same.filter((id) => a.get(id) === "refused").length, deliveredBothWays: same.filter((id) => a.get(id) === "delivered").length, deliveredBothWaysAreControlsOrNamedGaps: same.filter((id) => a.get(id) === "delivered").every((id) => /^(control-|still-not-caught-)/.test(id)) } };
writeFileSync(join(here, "compare-route-runs.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log(`rows ${ids.length}; same with and without the fix ${same.length}; differ ${differ.length}`);
for (const d of differ) console.log(`  ${d.id}: ${d.withoutTheFix} -> ${d.withTheFix}`);
console.log(`every differing row was delivered before and is refused now: ${evidence.everyDifferingRowWasDeliveredBeforeAndRefusedNow}; every differing row is an offset row: ${evidence.everyDifferingRowIsAnOffsetRow}; no offset row stayed delivered: ${evidence.noOffsetRowStayedDelivered}`);
console.log(`unchanged: ${JSON.stringify(evidence.unchangedRowsByKind)}`);
process.exit(evidence.everyDifferingRowWasDeliveredBeforeAndRefusedNow && evidence.everyDifferingRowIsAnOffsetRow && evidence.noOffsetRowStayedDelivered && evidence.unchangedRowsByKind.deliveredBothWaysAreControlsOrNamedGaps ? 0 : 1);
