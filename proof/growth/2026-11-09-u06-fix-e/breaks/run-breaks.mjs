// U-06 fixes, final version for (a), (c) and (e) (2026-11-09; it supersedes ../2026-11-08-u06-fix/breaks, which ran against the six-test file before (e) existed): breaks on purpose. The new tests in
// src/studio/touchTargets.test.ts must go red when the fix is taken apart, one textual change at a time, and stay green when the same outcome is reached another way.
// The tests read the style sheets through paths relative to themselves, so this runner copies the test and the five sheets it reads into a mirror folder in the system temp folder, makes ONE change there, runs the
// suite with node:test (tap output) and records which tests failed. The working tree under src/ is never touched, so a browser run in progress is not disturbed. A control run (no change) must pass 8 of 8.
//
//   run from the repository root:  node proof/growth/2026-11-09-u06-fix-e/breaks/run-breaks.mjs      writes breaks.out.txt and breaks.result.json next to this file; exit 1 if any expectation is not met
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..", "..", "..");
const FILES = ["src/studio/touchTargets.test.ts", "src/styles.css", "src/studio/architect/architect.css", "src/studio/nextSteps.css", "src/studio/workspacePanels.css", "src/studio/takeoffClassification.css"];
const CHOOSE = "src/styles.css";
const T14 = "src/studio/takeoffClassification.css";
const lf = String.fromCharCode(10);
const sha = (path) => createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 12);
const CHOOSE_RULE = ".takeoff-measurements-table .takeoff-choose { min-width: 24px; min-height: 24px; }";
const HEADER_WRAP = "    flex: 0 1 auto;" + lf + "    flex-wrap: wrap;" + lf + "    justify-content: flex-end;" + lf + "    max-width: 100%;" + lf + "  }" + lf + "  .studio-header-actions > :last-child {";
const T4 = "the Choose box of a measurement row", T5 = "on a narrow screen the header actions wrap", T6 = "the narrow block does not hide header actions";
const E1 = "in both single-column layouts the review panels take the height of their content", E2 = "the two-column review layout keeps equal-height panels";
// (e): the same rule sits in two single-column blocks; each break anchors on the line that follows it, so that exactly one place matches.
const REVIEW_RULE = "  .review-workspace .review-blockers," + lf + "  .review-workspace .review-decisions { min-height: auto; }" + lf;
const E_BLOCK_940 = REVIEW_RULE + "  .review-workspace .review-blockers { border-right: 0; border-bottom: 1px solid var(--color-line); }" + lf + "  .measure-inspector { overflow: visible; }";
const E_BLOCK_760 = REVIEW_RULE + "  .review-workspace .review-blockers { border-right: 0; border-bottom: 1px solid var(--color-line); }" + lf + "  .measure-main-column { min-height: 540px; }";
const TWO_COLUMN_100 = "    min-height: 100%;" + lf + "    border-radius: 0;";
// name, file, find (must occur exactly once), replacement, the tests that must be red (every other test must stay green)
const breaks = [
  { name: "control: no change", file: CHOOSE, find: null, replace: null, red: [] },
  // The sheet as it was on the integration tip before the fix: the three new tests must be red, the three old ones green (the same final test file).
  { name: "the style sheet as on the tip before the fix (79c416509)", file: CHOOSE, gitRev: "79c416509", red: [T4, T5, T6, E1] },
  // The sheet with (a) and (c) but not (e) (the sha the chief fetched, 0aa78cd5e, whose src is 2fc69edee's): only the (e) test is red.
  { name: "the style sheet with (a) and (c) but not (e) (2fc69edee)", file: CHOOSE, gitRev: "2fc69edee", red: [E1] },
  { name: "(e): the reset removed from the 761 to 940 px block", file: CHOOSE, find: E_BLOCK_940, replace: E_BLOCK_940.replace(REVIEW_RULE, ""), red: [E1] },
  { name: "(e): the reset removed from the 760 px block", file: CHOOSE, find: E_BLOCK_760, replace: E_BLOCK_760.replace(REVIEW_RULE, ""), red: [E1] },
  { name: "(e): 100% instead of auto in the 761 to 940 px block", file: CHOOSE, find: E_BLOCK_940, replace: E_BLOCK_940.replace("min-height: auto;", "min-height: 100%;"), red: [E1] },
  { name: "(e): 100% instead of auto in the 760 px block", file: CHOOSE, find: E_BLOCK_760, replace: E_BLOCK_760.replace("min-height: auto;", "min-height: 100%;"), red: [E1] },
  { name: "(e): the reset only for the first panel in the 760 px block", file: CHOOSE, find: E_BLOCK_760, replace: E_BLOCK_760.replace("  .review-workspace .review-blockers," + lf + "  .review-workspace .review-decisions { min-height: auto; }", "  .review-workspace .review-blockers { min-height: auto; }"), red: [E1] },
  { name: "(e): the two-column rule loses its min-height: 100% (the columns would no longer be equal)", file: CHOOSE, find: TWO_COLUMN_100, replace: "    border-radius: 0;", red: [E2] },
  { name: "Choose box: min-width removed", file: CHOOSE, find: CHOOSE_RULE, replace: ".takeoff-measurements-table .takeoff-choose { min-height: 24px; }", red: [T4] },
  { name: "Choose box: min-height removed", file: CHOOSE, find: CHOOSE_RULE, replace: ".takeoff-measurements-table .takeoff-choose { min-width: 24px; }", red: [T4] },
  { name: "Choose box: 23 px instead of 24", file: CHOOSE, find: CHOOSE_RULE, replace: ".takeoff-measurements-table .takeoff-choose { min-width: 23px; min-height: 23px; }", red: [T4] },
  { name: "Choose box: the override rule deleted", file: CHOOSE, find: CHOOSE_RULE + lf, replace: "", red: [T4] },
  { name: "header: flex-wrap removed", file: CHOOSE, find: HEADER_WRAP, replace: HEADER_WRAP.replace("    flex-wrap: wrap;" + lf, ""), red: [T5] },
  { name: "header: max-width removed", file: CHOOSE, find: HEADER_WRAP, replace: HEADER_WRAP.replace("    max-width: 100%;" + lf, ""), red: [T5] },
  // Variant B of the browser probe (browser/header-variants-look.mjs): limiting the row to the screen instead of the header's own box wraps it too, and puts Settings over the collapse handle by 1054 px2 below 410 px.
  { name: "header: max-width is the screen (calc(100vw - 20px)), which was measured to put Settings over the collapse handle", file: CHOOSE, find: HEADER_WRAP, replace: HEADER_WRAP.replace("max-width: 100%;", "max-width: calc(100vw - 20px);"), red: [T5] },
  { name: "header: shrinking switched off again (flex: 0 0 auto)", file: CHOOSE, find: HEADER_WRAP, replace: HEADER_WRAP.replace("flex: 0 1 auto;", "flex: 0 0 auto;"), red: [T5] },
  { name: "header: the rule that hides the first three actions put back", file: CHOOSE, find: HEADER_WRAP, replace: HEADER_WRAP.replace("  }" + lf + "  .studio-header-actions > :last-child {", "  }" + lf + "  .studio-header-actions > :not(:last-child) { display: none !important; }" + lf + "  .studio-header-actions > :last-child {"), red: [T6] },
  { name: "header: the whole .studio-header-actions rule deleted from the narrow block (braces stay balanced)", file: CHOOSE, find: "  .studio-header-actions {" + lf + HEADER_WRAP, replace: "  .studio-header-actions > :last-child {", red: [T5, T6] },
  // A change that reaches the same outcome another way must stay green: the test measures the effective size, not the text of one rule.
  { name: "outcome by another route: the T-14 rule says 24 px and the override is deleted", file: CHOOSE, find: CHOOSE_RULE + lf, replace: "", also: { file: T14, find: "width: 18px; height: 18px;", replace: "width: 24px; height: 24px;" }, red: [] },
];

const results = [];
const out = [];
const say = (t = "") => { out.push(t); console.log(t); };
const before = Object.fromEntries(FILES.map((f) => [f, sha(join(repo, f))]));
say("U-06 fixes: breaks on purpose (tests mirrored into a temp folder; src/ untouched). Source hashes at start: " + FILES.map((f) => f.split("/").pop() + " " + before[f]).join(", "));
for (const b of breaks) {
  const mirror = mkdtempSync(join(tmpdir(), "xray-u06-breaks-"));
  try {
    for (const f of FILES) { mkdirSync(dirname(join(mirror, f)), { recursive: true }); cpSync(join(repo, f), join(mirror, f)); }
    if (b.gitRev) writeFileSync(join(mirror, b.file), execFileSync("git", ["show", b.gitRev + ":" + b.file], { cwd: repo, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
    for (const change of [b, b.also].filter((c) => c && c.find !== undefined && c.find !== null)) {
      const path = join(mirror, change.file), text = readFileSync(path, "utf8");
      const count = text.split(change.find).length - 1;
      if (count !== 1) throw new Error(`break "${b.name}": the text to change occurs ${count} times in ${change.file}, expected exactly once`);
      writeFileSync(path, text.replace(change.find, () => change.replace));
    }
    const run = spawnSync(process.execPath, ["--test", "--test-reporter=tap", join(mirror, "src/studio/touchTargets.test.ts")], { encoding: "utf8", timeout: 120_000 });
    const failed = [...run.stdout.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]);
    const passed = [...run.stdout.matchAll(/^ok \d+ - (.*)$/gm)].map((m) => m[1]);
    const redOk = b.red.every((t) => failed.some((f) => f.startsWith(t)));
    const onlyThose = failed.every((f) => b.red.some((t) => f.startsWith(t)));
    const ok = redOk && onlyThose;
    const messages = [...run.stdout.matchAll(/^\s+error: (.*)$/gm)].map((m) => m[1].slice(0, 170));
    results.push({ name: b.name, tests: passed.length + failed.length, failed, messages, expectedRed: b.red, ok });
    say(`${ok ? "as expected" : "UNEXPECTED "} | ${b.name} | ${passed.length} passed, ${failed.length} failed${failed.length ? ": " + failed.map((f) => f.slice(0, 60)).join(" / ") : ""}`);
    for (const m of messages) say("      assertion: " + m);
  } finally { rmSync(mirror, { recursive: true, force: true }); }
}
const after = Object.fromEntries(FILES.map((f) => [f, sha(join(repo, f))]));
const untouched = FILES.every((f) => before[f] === after[f]);
say("Source hashes at the end are the same as at the start: " + untouched);
const allOk = untouched && results.every((r) => r.ok) && results[0].tests === 8;
say(allOk ? `ALL ${results.length} runs as expected (the control passes 8 of 8; the tip before the fix is caught by the four new tests of the fix; the sheet without (e) by the (e) test alone; every break is caught by the test named for it; the other route stays green)` : "SOME RUNS WERE NOT AS EXPECTED");
writeFileSync(join(here, "breaks.out.txt"), out.join(lf) + lf, "ascii");
writeFileSync(join(here, "breaks.result.json"), JSON.stringify({ schema: "xray.u06-fix.breaks/v1", sourceHashes: before, untouched, results, allOk }, null, 2) + lf, "ascii");
process.exit(allOk ? 0 : 1);
