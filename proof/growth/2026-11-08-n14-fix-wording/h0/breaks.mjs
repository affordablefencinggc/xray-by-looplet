// N-14 fixes (2026-11-08): deliberate breaks of the two wording fixes, (e) the same-day rule said and the set-aside result named, (f) the "differs only in letter case or invisible characters" clause.
// Each break changes ONE spot of a fixed source file, runs the suites that guard it, expects at least one failing test, and puts the file back from its original bytes (the SHA-256 is compared after every
// restore). A break the suites do not catch is reported by name and is either an equivalent mutant (the spot cannot change what the suites can see) or a missing test.
//
//   run from the repository root, with no other job reading these files:
//     node proof/growth/2026-11-08-n14-fix-wording/h0/breaks.mjs
//   writes breaks.json and breaks.log next to this file.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const here = import.meta.dirname;
const repoRoot = resolve(here, "..", "..", "..", "..");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const E = "src/studio/industries/electrical/";
const HANDOVER = E + "testHandover.ts";
const TEXT = E + "electricalIssueText.ts";
const suites = [E + "testHandover.test.ts", E + "electricalIssueText.test.ts"];

const breaks = [
  { id: "T1-same-day-tie-keeps-the-first-entry-for-the-verdict", file: HANDOVER, from: "    } else if (result.testedOn === current.testedOn) {\n      latest.set(key, result);\n", to: "    } else if (result.testedOn === current.testedOn) {\n" },
  { id: "T2-a-later-date-does-not-start-a-new-same-day-group", file: HANDOVER, from: "      sameDay.set(key, [result]);\n", to: "" },
  { id: "T3-an-earlier-dated-result-also-takes-the-verdict", file: HANDOVER, from: "    } else if (result.testedOn === current.testedOn) {", to: "    } else {" },
  { id: "T4-a-single-result-counts-as-a-same-day-case", file: HANDOVER, from: "if (!group || group.length < 2) continue;", to: "if (!group || group.length < 1) continue;" },
  { id: "T5-the-first-in-the-group-is-named-as-judged", file: HANDOVER, from: "const judged = group[group.length - 1]!;", to: "const judged = group[0]!;" },
  { id: "T6-look-alike-ignores-letter-case-no-longer", file: HANDOVER, from: "return value.replace(/\\p{Cf}/gu, \"\").toLowerCase();", to: "return value.replace(/\\p{Cf}/gu, \"\");" },
  { id: "T7-look-alike-ignores-invisible-characters-no-longer", file: HANDOVER, from: "return value.replace(/\\p{Cf}/gu, \"\").toLowerCase();", to: "return value.toLowerCase();" },
  { id: "T8-look-alike-compares-the-circuit-only", file: HANDOVER, from: " && lookAlikeKey(requirement.testType) === lookAlikeKey(result.testType));", to: ");" },
  { id: "T9-the-judging-note-loses-the-same-day-rule", file: HANDOVER, from: " If two are dated the same day, the one lower in the list is judged and the other is set aside.\";", to: "\";" },
  { id: "T10-the-same-day-sentence-says-both-for-three-results", file: HANDOVER, from: "(all.length === 2 ? \"both\" : \"all\")", to: "\"both\"" },
  { id: "T11-the-same-day-sentence-says-is-for-two-set-aside", file: HANDOVER, from: "(entry.setAsideResultIds.length === 1 ? \" is\" : \" are\")", to: "\" is\"" },
  { id: "T12-the-same-day-list-is-not-returned", file: HANDOVER, from: "    issues,\n    sameDayResults,\n", to: "    issues,\n" },
  { id: "S1-the-look-alike-clause-is-never-added-to-the-sentence", file: TEXT, from: "      if (typeof issue.looksLike !== \"object\" || issue.looksLike === null) return unrequired;\n", to: "      return unrequired;\n" },
  { id: "S2-the-clause-names-the-result-not-the-required-circuit", file: TEXT, from: "on circuit ${num(required.circuitId)} only in letter case", to: "on circuit ${num(issue.circuitId)} only in letter case" },
];

const files = [...new Set(breaks.map((brk) => brk.file))];
const originals = new Map(files.map((file) => [file, readFileSync(join(repoRoot, file))]));
const originalShas = new Map(files.map((file) => [file, sha(originals.get(file))]));
const log = [];
const say = (t = "") => { log.push(t); console.log(t); };
const runSuites = () => {
  const run = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--test", "--test-reporter=tap", ...suites], { cwd: repoRoot, encoding: "utf8", timeout: 300000, maxBuffer: 64 * 1024 * 1024 });
  const out = (run.stdout ?? "") + (run.stderr ?? "");
  const failed = [...new Set([...out.matchAll(/^not ok \d+ - (.+)$/gm)].map((m) => m[1]))];
  return { status: run.status, failed, passLine: (out.match(/^# pass (\d+)/m) ?? [])[1], failLine: (out.match(/^# fail (\d+)/m) ?? [])[1] };
};

say(`N-14 fix breaks on ${files.join(" and ")}`);
for (const file of files) say(`  ${file}: original SHA-256 ${originalShas.get(file).slice(0, 16)}`);
const baseline = runSuites();
say(`baseline (unbroken): exit ${baseline.status}, pass ${baseline.passLine}, fail ${baseline.failLine}`);
if (baseline.status !== 0) { say("baseline is not green: stop"); process.exit(1); }
const results = [];
for (const brk of breaks) {
  const originalText = originals.get(brk.file).toString("utf8");
  const occurrences = originalText.split(brk.from).length - 1;
  if (occurrences !== 1) { say(`${brk.id}: the 'from' text occurs ${occurrences} times (must be exactly once): SKIPPED`); results.push({ id: brk.id, skipped: true, occurrences }); continue; }
  const path = join(repoRoot, brk.file);
  try {
    writeFileSync(path, originalText.replace(brk.from, () => brk.to), "utf8");
    const r = runSuites();
    const caught = r.status !== 0 && r.failed.length > 0;
    say(`${brk.id}: ${caught ? "CAUGHT" : "NOT CAUGHT"} (exit ${r.status}, ${r.failLine} failing of ${Number(r.passLine) + Number(r.failLine)})${caught ? " by " + r.failed.slice(0, 3).map((t) => `"${t.slice(0, 90)}"`).join("; ") : ""}`);
    results.push({ id: brk.id, file: brk.file, caught, failing: r.failed.length, failedTests: r.failed });
  } finally {
    writeFileSync(path, originals.get(brk.file));
    const back = sha(readFileSync(path));
    if (back !== originalShas.get(brk.file)) { say(`!!! ${brk.id}: ${brk.file} was NOT restored byte for byte`); process.exit(3); }
  }
}
const after = runSuites();
say(`after the breaks (files restored: ${files.map((file) => sha(readFileSync(join(repoRoot, file))).slice(0, 16)).join(", ")}): exit ${after.status}, pass ${after.passLine}, fail ${after.failLine}`);
const missed = results.filter((r) => r.caught === false || r.skipped);
say(`${results.filter((r) => r.caught).length} of ${results.length} breaks caught${missed.length ? "; not caught or skipped: " + missed.map((r) => r.id).join(", ") : ""}`);
writeFileSync(join(here, "breaks.json"), JSON.stringify({ files, originalSha256: Object.fromEntries(originalShas), baseline, results, after }, null, 2));
writeFileSync(join(here, "breaks.log"), log.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
