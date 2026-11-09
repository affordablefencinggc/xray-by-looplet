// Q-11: compares the failing checks of every expected-red run of the in-app journey with the predictions (predictions-q11.md and predictions-q11-amendments.md, both committed before any red run).
// usage: node compare-predictions.mjs   (reads browser/q11-evidence-break-<name>.json, written by q11-evidence-journey.mjs --tag=break-<name>)
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
const dir = import.meta.dirname;
const PREDICTED = {
  "A1-hash-of-other-bytes": ["S2:the-recorded-sha256-is-the-sha256-of-the-downloaded-bytes", "S2:the-recorded-size-is-the-size-of-the-downloaded-bytes", "S2:the-page-shows-that-hash-and-says-current", "S3:after-a-reload-the-page-lists-the-same-hash", "S4:the-second-manifest-has-its-own-recorded-hash", "S5:the-newest-entry-is-current-and-the-earlier-two-are-unchanged", "S6:one-changed-byte-in-the-first-manifest-no-longer-matches-the-log"],
  "A2-size-off-by-one": ["S2:the-recorded-size-is-the-size-of-the-downloaded-bytes"],
  "A3-out-of-date-never-reported": ["S5:after-the-project-moved-on-the-earlier-exports-read-out-of-date", "S5:the-page-says-current-for-the-newest-only"],
  "A4-build-commit-shown-wrong": ["S7:the-about-page-names-the-commit-this-copy-was-built-from"],
};
let allAsPredicted = true;
for (const [name, predicted] of Object.entries(PREDICTED)) {
  const file = join(dir, `q11-evidence-break-${name}.json`);
  if (!existsSync(file)) { console.log(`${name}: no result file`); allAsPredicted = false; continue; }
  const e = JSON.parse(readFileSync(file, "utf8"));
  for (const [size, red] of Object.entries(e.failedIds)) {
    const redSet = new Set(red), missing = predicted.filter((id) => !redSet.has(id)), extra = red.filter((id) => !predicted.includes(id));
    if (missing.length || extra.length) allAsPredicted = false;
    console.log(`${name} | ${size}: ${red.length} red, predicted ${predicted.length}; predicted but green: ${JSON.stringify(missing)}; red but not predicted: ${JSON.stringify(extra)}`);
  }
}
console.log(allAsPredicted ? "ALL AS PREDICTED" : "NOT ALL AS PREDICTED");
