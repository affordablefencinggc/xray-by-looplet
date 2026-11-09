// X-10 second-layer fix: the route-level outcome of every row with the fix and with the fix's loop taken out (the module as it was before this change), side by side (wk-b12, 2026-11-10).
// Reads x10-route-second-layer.json (green) and x10-route-second-layer-red-layer-offsets-not-added.json (the loop that lists the single-layer spellings at offsets emptied: exactly the previous tip's behaviour).
// The claim to show: the rows that differ are second-layer rows and only those, each was delivered before and is refused now; every other row (the first fix's rows, the transforms caught before, the URL-encoded
// layer, the named and new gaps, every control) has the same outcome with and without this change.
//   node compare-route-runs.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const here = import.meta.dirname;
const withFix = JSON.parse(readFileSync(join(here, "x10-route-second-layer.json"), "utf8"));
const without = JSON.parse(readFileSync(join(here, "x10-route-second-layer-red-layer-offsets-not-added.json"), "utf8"));
const a = new Map(withFix.outcomes.map((o) => [o.id, o.outcome])), b = new Map(without.outcomes.map((o) => [o.id, o.outcome]));
const ids = [...a.keys()];
const differ = ids.filter((id) => a.get(id) !== b.get(id)).map((id) => ({ id, withoutTheChange: b.get(id), withTheChange: a.get(id) }));
const same = ids.filter((id) => a.get(id) === b.get(id));
const secondLayer = ids.filter((id) => id.startsWith("second-layer-"));
const evidence = { schema: "xray.x10.route-second-layer-compare/v1", rows: ids.length, sameWithAndWithoutTheChange: same.length, differ: differ.length, differingRows: differ,
  everyDifferingRowIsASecondLayerRow: differ.every((d) => d.id.startsWith("second-layer-")),
  everyDifferingRowWasDeliveredBeforeAndRefusedNow: differ.every((d) => d.withoutTheChange === "delivered" && d.withTheChange === "refused"),
  everySecondLayerRowIsRefusedNow: secondLayer.every((id) => a.get(id) === "refused"), secondLayerRows: secondLayer.length,
  secondLayerRowsAlreadyRefusedBefore: secondLayer.filter((id) => b.get(id) === "refused").length,
  unchangedRowsByKind: { refusedBothWays: same.filter((id) => a.get(id) === "refused").length, deliveredBothWays: same.filter((id) => a.get(id) === "delivered").length,
    deliveredBothWaysAreControlsOrNamedGaps: same.filter((id) => a.get(id) === "delivered").every((id) => /^(control-|still-not-caught-)/.test(id)) } };
writeFileSync(join(here, "compare-route-runs.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log(`rows ${ids.length}; same with and without the change ${same.length}; differ ${differ.length}; second-layer rows ${secondLayer.length} of which already refused before ${evidence.secondLayerRowsAlreadyRefusedBefore}`);
console.log(`every differing row is a second-layer row: ${evidence.everyDifferingRowIsASecondLayerRow}; delivered before and refused now: ${evidence.everyDifferingRowWasDeliveredBeforeAndRefusedNow}; every second-layer row refused now: ${evidence.everySecondLayerRowIsRefusedNow}`);
console.log(`unchanged: ${JSON.stringify(evidence.unchangedRowsByKind)}`);
process.exit(evidence.everyDifferingRowIsASecondLayerRow && evidence.everyDifferingRowWasDeliveredBeforeAndRefusedNow && evidence.everySecondLayerRowIsRefusedNow && evidence.unchangedRowsByKind.deliveredBothWaysAreControlsOrNamedGaps ? 0 : 1);
