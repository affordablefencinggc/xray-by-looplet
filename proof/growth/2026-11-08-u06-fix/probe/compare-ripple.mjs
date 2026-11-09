// U-06 fixes (2026-11-08), probe 2: the ripple check in numbers. Reads result files only (no browser).
// Part 1, T-14 (the cited batch-restore journey, which uses the Choose box the fix resizes): the byte-identical copy run on the fix (2026-11-08-u06-fix-ripple) beside the committed result of the original package
// (2026-11-06-t14-batch-restore): verdict, commit it ran on, number of checks and scenario runs per viewport.
// Part 2, the header-bearing journey (the cited U-02 command palette journey, which opens the palette from the header's Commands button): the byte-identical copy run unchanged on the tip's style sheet and on the fix
// (2026-11-08-u06-fix-ripple-header), and the DERIVED copy (2026-11-08-u06-fix-ripple-header-derived: the one regular expression for the palette's no-match wording updated) on both. The question each pair answers:
// does the CSS change alter the outcome? Same verdict, same failure text if it fails, same number of checks if it passes.
//
//   run from the repository root:  node proof/growth/2026-11-08-u06-fix/probe/compare-ripple.mjs      writes ripple.out.txt next to this file
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const growth = join(here, "..", "..");
const lines = [];
const say = (t = "") => { lines.push(t); console.log(t); };
const read = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null);
const short = (c) => String(c ?? "").slice(0, 9);
const firstLine = (t) => String(t ?? "").split("\n")[0].replace(/\s+/g, " ").slice(0, 150);
const checkCount = (j) => (j?.scenarioResults?.length ? j.scenarioResults.reduce((n, s) => n + (s.checks ?? 0), 0) : 0) || (j?.checks ?? []).reduce((n, c) => n + (c.found ? Object.keys(c.found).length : c.steps ? c.steps.length : 1), 0);
const scenarios = (j) => (j?.scenarioResults ?? []).map((s) => `${s.scenario}@${String(s.viewport).slice(0, 7)}:${s.result}`).join(" ");
let allOk = true;

say("U-06 fixes, probe 2, part 1: the cited T-14 journey (the Choose box) beside the committed result of its package");
for (const [name, old, now] of [
  ["T-14 batch restore, desktop 1280x800", "2026-11-06-t14-batch-restore/browser/t14-batch-desktop.json", "2026-11-08-u06-fix-ripple/browser/t14-batch-desktop.json"],
  ["T-14 batch restore, tablet 834x1112", "2026-11-06-t14-batch-restore/browser/t14-batch-tablet.json", "2026-11-08-u06-fix-ripple/browser/t14-batch-tablet.json"],
]) {
  const a = read(join(growth, old)), b = read(join(growth, now));
  const equal = a?.result === "PASS" && b?.result === "PASS" && checkCount(a) === checkCount(b) && scenarios(a) === scenarios(b);
  if (!equal) allOk = false;
  say();
  say(name);
  say(`  committed result (original package) : ${a?.result ?? "missing"} on ${short(a?.source?.commit)}; ${checkCount(a)} checks; ${scenarios(a)}`);
  say(`  byte-identical copy run on the fix  : ${b?.result ?? "missing"} on ${short(b?.source?.commit)}; ${checkCount(b)} checks; ${scenarios(b)}`);
  say(`  same verdict, same checks, same scenarios: ${equal}`);
}

say();
say("U-06 fixes, probe 2, part 2: the header-bearing journey (U-02 command palette: opens the palette from the header's Commands button)");
const rows = [
  ["cited, unchanged, tip's style sheet", "2026-11-08-u06-fix-ripple-header/browser/u02-command-palette.on-tip.json"],
  ["cited, unchanged, fix", "2026-11-08-u06-fix-ripple-header/browser/u02-command-palette.on-fix.json"],
  ["derived (new no-match wording), tip's style sheet", "2026-11-08-u06-fix-ripple-header-derived/browser/u02-command-palette.on-tip.json"],
  ["derived (new no-match wording), fix", "2026-11-08-u06-fix-ripple-header-derived/browser/u02-command-palette.on-fix.json"],
];
const got = rows.map(([label, file]) => ({ label, j: read(join(growth, file)) }));
for (const { label, j } of got) say(`  ${label.padEnd(54)}: ${(j?.result ?? "missing").padEnd(7)} on ${short(j?.source?.commit)}; ${j?.result === "PASS" ? checkCount(j) + " checks" : "stops at: " + firstLine(j?.failure)}`);
const [citedTip, citedFix, derivedTip, derivedFix] = got.map((g) => g.j);
const sameFailure = citedTip?.result === "FAIL" && citedFix?.result === "FAIL" && firstLine(citedTip.failure) === firstLine(citedFix.failure);
const bothPass = derivedTip?.result === "PASS" && derivedFix?.result === "PASS" && checkCount(derivedTip) === checkCount(derivedFix) && checkCount(derivedFix) > 0;
if (!sameFailure || !bothPass) allOk = false;
say();
say(`  the cited journey fails at the same place on the tip and on the fix (a moved word, not the style sheet): ${sameFailure}`);
say(`  the derived journey passes on both with the same number of checks: ${bothPass}`);
say();
say(allOk ? "RIPPLE: nothing changed on any cited journey between the tip's style sheet / the committed result and the fix" : "RIPPLE: NOT all equal, read the lines above");
writeFileSync(join(here, "ripple.out.txt"), lines.join("\n") + "\n", "ascii");
