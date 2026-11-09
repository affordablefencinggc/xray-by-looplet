// Narrow-width follow-up (2026-11-10): the accessibility scan summary of this follow-up against the one of the U-05 fix delivery, line by line (lines only in one of them). Reads the two summary.out.txt files only.
//   run from the repository root:  node proof/growth/2026-11-10-narrow-strip-fix/probe/compare-a11y.mjs      writes a11y-compare.out.txt next to this file
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const here = import.meta.dirname, G = join(here, "..", "..");
const A = readFileSync(join(G, "2026-11-10-u05-fix-a11y", "probe", "summary.out.txt"), "utf8").split(/\r?\n/), B = readFileSync(join(G, "2026-11-10-narrow-strip-fix-a11y", "probe", "summary.out.txt"), "utf8").split(/\r?\n/);
const setA = new Set(A), setB = new Set(B);
const onlyA = A.filter((l) => !setB.has(l)), onlyB = B.filter((l) => !setA.has(l));
const lines = [`lines in the U-05 fix summary: ${A.length}; in this follow-up's summary: ${B.length}; only in the U-05 fix summary: ${onlyA.length}; only in the follow-up's: ${onlyB.length}`];
for (const l of onlyA) lines.push("   U-05 fix only:  " + l.slice(0, 260));
for (const l of onlyB) lines.push("   follow-up only: " + l.slice(0, 260));
console.log(lines.join("\n")); writeFileSync(join(here, "a11y-compare.out.txt"), lines.join("\n") + "\n", "ascii");
