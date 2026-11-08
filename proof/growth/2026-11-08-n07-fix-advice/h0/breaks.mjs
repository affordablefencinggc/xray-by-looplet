// N-07 fixes (2026-11-08): deliberate breaks of the two fixes in circuitBoardJoin.ts. Each break changes ONE spot of the fixed source file, runs the suite that guards it, expects at least one failing test, and
// puts the file back from its original bytes (the SHA-256 is compared after every restore). A break the suite does not catch is reported by name and is either an equivalent mutant (the spot cannot change what
// the suite can see) or a missing test.
//
//   run from the repository root, with no other job reading this file:
//     node proof/growth/2026-11-08-n07-fix-advice/h0/breaks.mjs
//   writes breaks.json and breaks.log next to this file.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const here = import.meta.dirname;
const repoRoot = resolve(here, "..", "..", "..", "..");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const E = "src/studio/industries/electrical/";
const source = E + "circuitBoardJoin.ts";
const suites = [E + "circuitBoardJoin.test.ts"];

const NO_WAY_COMMENT = "      // One omission is one finding: with no way at all there is nothing to compare, so the per-phase check below is not run for this circuit.\n      continue;\n";
const breaks = [
  { id: "B1-a-circuit-with-no-way-gets-the-per-phase-check-again", from: NO_WAY_COMMENT, to: "" },
  { id: "B2-no-way-circuit-no-longer-leaves-phase-agreement-unknown", from: "      issues.push({ kind: \"circuit-has-no-way\", circuitId, boardId: circuit.boardId });\n      noteUnknown();\n", to: "      issues.push({ kind: \"circuit-has-no-way\", circuitId, boardId: circuit.boardId });\n" },
  { id: "B3-the-per-phase-check-is-skipped-for-every-three-phase-circuit", from: "    if (circuit.phase !== \"3-phase\") continue;\n", to: "    continue;\n" },
  { id: "B4-the-advice-offers-the-device-again", from: "one each for L1, L2 and L3. The supplied records", to: "one each for L1, L2 and L3, or identify the 3-pole device in the way equipment fields. The supplied records" },
  { id: "B5-the-three-ways-advice-is-dropped-for-an-unstated-way", from: "  if (unknown.circuitPhase !== \"3-phase\" || unknown.wayPhase !== \"not stated\") return sentence;\n", to: "  return sentence;\n" },
  { id: "B6-the-join-input-accepts-extra-way-fields-such-as-a-device", from: "  phase: wayPhaseSchema.default(\"not stated\"),\n}).strict();", to: "  phase: wayPhaseSchema.default(\"not stated\"),\n}).passthrough();" },
];

const sourcePath = join(repoRoot, source);
const original = readFileSync(sourcePath);
const originalText = original.toString("utf8");
const originalSha = sha(original);
const log = [];
const say = (t = "") => { log.push(t); console.log(t); };
const runSuites = () => {
  const run = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--test", "--test-reporter=tap", ...suites], { cwd: repoRoot, encoding: "utf8", timeout: 300000, maxBuffer: 64 * 1024 * 1024 });
  const out = (run.stdout ?? "") + (run.stderr ?? "");
  const failed = [...new Set([...out.matchAll(/^not ok \d+ - (.+)$/gm)].map((m) => m[1]))];
  return { status: run.status, failed, passLine: (out.match(/^# pass (\d+)/m) ?? [])[1], failLine: (out.match(/^# fail (\d+)/m) ?? [])[1] };
};

say(`N-07 fix breaks on ${source}, original SHA-256 ${originalSha.slice(0, 16)}`);
const baseline = runSuites();
say(`baseline (unbroken): exit ${baseline.status}, pass ${baseline.passLine}, fail ${baseline.failLine}`);
if (baseline.status !== 0) { say("baseline is not green: stop"); process.exit(1); }
const results = [];
for (const brk of breaks) {
  const occurrences = originalText.split(brk.from).length - 1;
  if (occurrences !== 1) { say(`${brk.id}: the 'from' text occurs ${occurrences} times (must be exactly once): SKIPPED`); results.push({ id: brk.id, skipped: true, occurrences }); continue; }
  try {
    writeFileSync(sourcePath, originalText.replace(brk.from, () => brk.to), "utf8");
    const r = runSuites();
    const caught = r.status !== 0 && r.failed.length > 0;
    say(`${brk.id}: ${caught ? "CAUGHT" : "NOT CAUGHT"} (exit ${r.status}, ${r.failLine} failing of ${Number(r.passLine) + Number(r.failLine)})${caught ? " by " + r.failed.slice(0, 3).map((t) => `"${t.slice(0, 100)}"`).join("; ") : ""}`);
    results.push({ id: brk.id, caught, failing: r.failed.length, failedTests: r.failed });
  } finally {
    writeFileSync(sourcePath, original);
    const back = sha(readFileSync(sourcePath));
    if (back !== originalSha) { say(`!!! ${brk.id}: the file was NOT restored byte for byte`); process.exit(3); }
  }
}
const after = runSuites();
say(`after the breaks (file restored, SHA-256 ${sha(readFileSync(sourcePath)).slice(0, 16)}): exit ${after.status}, pass ${after.passLine}, fail ${after.failLine}`);
const missed = results.filter((r) => r.caught === false);
say(`${results.filter((r) => r.caught).length} of ${results.length} breaks caught${missed.length ? "; not caught: " + missed.map((r) => r.id).join(", ") : ""}`);
writeFileSync(join(here, "breaks.json"), JSON.stringify({ source, originalSha256: originalSha, baseline, results, after }, null, 2));
writeFileSync(join(here, "breaks.log"), log.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
