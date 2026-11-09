// How the five units that never failed (millimeter, centimeter, meter, kilometer, mile) were shown to still pass, and what changed for the four that did: the nine exports written by the unchanged tip
// (proof/growth/2026-11-10-i05-landxml-analysis/runs/green/desktop-1280x800-fixtures/export-<unit>.landxml) are compared line by line with the nine written by the fixed code (../runs/fixed/...).
// Every line that differs must be a <Line dir="..."> line, and the difference of the two dir values is the number printed. Nothing is read back from the app: both sides are files.
//   node compare-landxml-exports.mjs      writes compare-landxml-exports.json and compare-landxml-exports.out.txt next to this file
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
const here = import.meta.dirname, growth = resolve(here, "..", "..");
const before = (unit) => readFileSync(join(growth, "2026-11-10-i05-landxml-analysis", "runs", "green", "desktop-1280x800-fixtures", `export-${unit}.landxml`), "utf8").split("\n");
const after = (unit) => readFileSync(join(here, "..", "runs", "fixed", "desktop-1280x800-fixtures", `export-${unit}.landxml`), "utf8").split("\n");
const UNITS = ["millimeter", "centimeter", "meter", "kilometer", "mile", "inch", "foot", "USSurveyFoot", "yard"];
const rows = [], out = [];
for (const unit of UNITS) {
  const a = before(unit), b = after(unit);
  const differing = a.map((line, i) => [line, b[i], i]).filter(([x, y]) => x !== y);
  const onlyDir = a.length === b.length && differing.every(([x, y]) => /^\s*<Line dir="[0-9.]+" length="[^"]*">$/.test(x) && x.replace(/dir="[0-9.]+"/, "") === y.replace(/dir="[0-9.]+"/, ""));
  const deltas = differing.map(([x, y]) => Math.abs(Number(/dir="([0-9.]+)"/.exec(y)[1]) - Number(/dir="([0-9.]+)"/.exec(x)[1])));
  rows.push({ unit, lines: a.length, linesDiffering: differing.length, onlyDirLinesDiffer: onlyDir, dirDeltaDegrees: deltas });
  out.push(`${unit}: ${a.length} lines, ${differing.length} differ, only dir lines: ${onlyDir}${deltas.length ? `; dir moved by ${deltas.map((d) => d.toExponential(2)).join(" and ")} degrees` : "; byte-identical"}`);
}
console.log(out.join("\n"));
writeFileSync(join(here, "compare-landxml-exports.json"), JSON.stringify({ schema: "xray.landxml-export-compare/v1", rows }, null, 2) + "\n");
writeFileSync(join(here, "compare-landxml-exports.out.txt"), out.join("\n") + "\n");
