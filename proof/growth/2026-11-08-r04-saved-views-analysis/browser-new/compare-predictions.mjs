// Compares the failing checks of every expected-red run of the R-04 drawing-sets journey with the predictions (predictions-r04-drawing-sets.md plus predictions-amendments.md).
// usage: node compare-predictions.mjs   (reads the evidence JSON of new-journey-first-run/ for break 1 and new-journey/ for breaks 2 to 4)
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
const root = resolve(import.meta.dirname, "..");
const P = (stage, ids) => ids.map((id) => `${stage}:${id}`);
const S2 = ["restore-gives-the-recorded-picture", "restore-presses-the-chips-of-set-A", "restore-gives-the-viewers-list-of-set-A"];
const S4 = ["restore-after-reload-gives-the-recorded-picture", "restore-after-reload-presses-the-chips-of-set-A", "restore-after-reload-gives-the-viewers-list-of-set-A"];
const PNG = (stage) => P(stage, ["png-is-a-valid-recorded-view-file", "png-footer-carries-the-note"]);
const BREAKS = {
  "restore-sets-no-visibility": { dir: "new-journey-first-run", note: "run before any source edit of the session; the amendment re-derives S3 png-differs-from-the-other-set as green",
    certain: { both: [...P("S2", S2), "S3:png-differs-from-the-other-set", ...P("S4", S4), ...P("S5", ["restore-after-reload-gives-set-B", "restore-presses-the-chips-of-set-B"])] },
    either: { both: [...PNG("S3"), ...PNG("S4")] } },
  "record-drops-visibility": { dir: "new-journey",
    certain: { framing: [...P("S2", ["the-record-holds-exactly-set-A", ...S2]), ...P("S4", ["after-a-reload-the-record-is-offered-with-set-A", ...S4]), ...P("S5", ["one-record-holding-exactly-set-B", "restore-after-reload-gives-set-B", "restore-presses-the-chips-of-set-B"])],
      "plan-trace": [...P("S2", ["the-record-holds-exactly-set-A", ...S2]), ...P("S4", ["after-a-reload-the-record-is-offered-with-set-A", ...S4]), ...P("S5", ["one-record-holding-exactly-set-B"])] }, either: {} },
  "reload-loses-record": { dir: "new-journey", certain: { both: P("S4", ["after-a-reload-the-record-is-offered-with-set-A"]).concat(P("S5", ["later-stages-were-run"])) }, either: {} },
  "framing-digest-raw": { dir: "new-journey",
    certain: { framing: [...P("S2", ["restore-gives-the-recorded-picture", "restore-puts-the-camera-back"]), ...P("S4", ["restore-after-reload-gives-the-recorded-picture", "restore-after-reload-puts-the-camera-back"]), "S5:restore-after-reload-gives-set-B"], "plan-trace": [] },
    either: { framing: [...P("S2", ["restore-presses-the-chips-of-set-A", "restore-gives-the-viewers-list-of-set-A"]), ...PNG("S3"), ...PNG("S4"), ...P("S4", ["restore-after-reload-presses-the-chips-of-set-A", "restore-after-reload-gives-the-viewers-list-of-set-A"]), "S5:restore-presses-the-chips-of-set-B"] } },
};
const rows = [];
for (const [name, spec] of Object.entries(BREAKS)) for (const size of ["desktop", "tablet"]) {
  const e = JSON.parse(readFileSync(join(root, spec.dir, `r04-drawing-sets-break-${name}-${size}.json`), "utf8"));
  for (const walk of e.runs) {
    const mode = walk.name.split(" / ")[1], red = new Set(walk.checks.filter((c) => !c.pass).map((c) => `${c.stage}:${c.id}`));
    const certain = new Set([...(spec.certain.both ?? []), ...(spec.certain[mode] ?? [])]), either = new Set([...(spec.either.both ?? []), ...(spec.either[mode] ?? [])]);
    const greenButPredictedRed = [...certain].filter((id) => !red.has(id)), redNotPredicted = [...red].filter((id) => !certain.has(id) && !either.has(id));
    const eitherRed = [...either].filter((id) => red.has(id)), eitherGreen = [...either].filter((id) => !red.has(id));
    rows.push({ break: name, size, walk: mode, red: red.size, certainRed: certain.size - greenButPredictedRed.length, certainPredicted: certain.size, greenButPredictedRed, redNotPredicted, eitherRed: eitherRed.length, eitherGreen: eitherGreen.length });
  }
}
for (const r of rows) console.log(`${r.break} | ${r.size} | ${r.walk}: ${r.red} red; certain ${r.certainRed}/${r.certainPredicted}; either red ${r.eitherRed} green ${r.eitherGreen}; predicted red but green: ${JSON.stringify(r.greenButPredictedRed)}; red but not predicted: ${JSON.stringify(r.redNotPredicted)}`);
