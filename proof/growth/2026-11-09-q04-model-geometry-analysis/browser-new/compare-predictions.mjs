// Compares the failing checks of every expected-red run of the Q-04 design-faults journey with the predictions (predictions-q04-design-faults.md).
// usage: node compare-predictions.mjs   (reads new-journey/q04-design-faults-break-<name>-<size>.json)
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
const root = resolve(import.meta.dirname, "..");
const S3 = (ids) => ids.map((id) => `S3:${id}`);
const PREDICTED = {
  "duplicate-test-off": S3(["the-four-kinds-are-listed", "duplicate-names-both-walls-and-says-what-to-do", "duplicate-numbers-equal-the-arithmetic", "overlap-names-both-walls-and-the-length", "overlap-numbers-equal-the-arithmetic"]),
  "slab-overlap-off": S3(["count-line-says-four-problems", "the-four-kinds-are-listed", "slab-overlap-names-both-slabs-and-the-areas"]),
  "clear-distance-wrong": S3(["open-room-names-the-room-the-break-and-the-gap"]),
  "listed-area-counts-one-wall": S3(["duplicate-numbers-equal-the-arithmetic", "overlap-numbers-equal-the-arithmetic"]),
};
for (const [name, predicted] of Object.entries(PREDICTED)) for (const size of ["desktop", "tablet"]) {
  const e = JSON.parse(readFileSync(join(root, "new-journey", `q04-design-faults-break-${name}-${size}.json`), "utf8"));
  const red = new Set(e.runs.flatMap((r) => r.checks.filter((c) => !c.pass).map((c) => `${c.stage}:${c.id}`)));
  const missing = predicted.filter((id) => !red.has(id)), extra = [...red].filter((id) => !predicted.includes(id));
  console.log(`${name} | ${size}: ${red.size} red, predicted ${predicted.length}; predicted but green: ${JSON.stringify(missing)}; red but not predicted: ${JSON.stringify(extra)}; source.changes while the break was applied: ${JSON.stringify(e.source.changes)}`);
}
