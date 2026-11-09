// Narrow-width follow-up to the U-05 fixes (F9, F10, F11; 2026-11-10): breaks on purpose. The six new tests in src/studio/focusContrast.test.ts (14 to 19 of its 19) and the media-block count pin (test 11) must go red when a rule is taken apart, one textual change at a time,
// and stay green when the same outcome is reached another way. The tests read the style sheets through paths relative to themselves, so this runner copies the test and the sheets it reads into a mirror folder in the system temp folder, makes the change(s) of one break there,
// runs the suite with node:test (tap output) and records which tests failed. The working tree under src/ is never touched. A control run (no change) must pass 19 of 19. "Before" below is 056fac688, the sheet as it was before this follow-up.
//
//   run from the repository root:  node proof/growth/2026-11-10-narrow-strip-fix/breaks/run-breaks.mjs      writes breaks.out.txt and breaks.result.json next to this file; exit 1 if any expectation is not met
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..", "..", "..");
const TEST = "src/studio/focusContrast.test.ts";
const STYLES = "src/styles.css", SHEETS = "src/studio/sheetsLayout.css", TOPROW = "src/studio/adjustableTopRow.css", NAV = "src/studio/workflowNavigation.css";
const CLEAR = "src/studio/diagnosticsToggleClearance.css", ASSIST = "src/studio/assistantPanel.css", REPORT = "src/studio/supportReport.css", ARCH = "src/studio/architect/architect.css";
const SHELL = "src/studio/workspace-shell.css", PANELS = "src/studio/workspacePanels.css";
const FILES = [TEST, STYLES, SHEETS, TOPROW, NAV, CLEAR, ASSIST, REPORT, ARCH, SHELL, PANELS];
const BEFORE = "056fac688";
const lf = String.fromCharCode(10);
const sha = (path) => createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 12);
const M = "the clearance rules start where the launcher's desktop block starts";
const N1 = "narrow: the diagnostics strip is pinned to the bottom of its column", N2 = "the narrow pin uses the tablet bottom row's own breakpoint";
const N3 = "phone: the closed strip's two buttons are compacted", N4 = "the phone compaction only touches the closed strip";
const N5 = "tablet: while the Settings panel is open the strip stops", N6 = "the Settings width rule follows the panel's own width variable";
const PIN = "  .workspace-rails .studio-main > .workspace-diagnostics { position: sticky; bottom: 0; z-index: 12; }";
const REPORT_RULE_START = '.workspace-rails .workspace-diagnostics[data-expanded="false"] .workspace-diagnostics-bar .workspace-report-problem { padding-inline: 6px;';
const TOGGLE_RULE = 'padding-inline: 6px; gap: 4px; }';
const SETTINGS_MAX = "max-width: calc(100vw - var(--right-menu-width, 400px) - 12px);";
const OWNER_RELATIVE = ".workspace-rails .workspace-diagnostics {" + lf + "  position: relative;" + lf + "  margin-top: auto;";
const edit = (file, find, replace) => ({ file, find, replace });
const rev = (file, gitRev = BEFORE) => ({ file, gitRev });
// name, changes, the tests that must be red (every other test must stay green)
const breaks = [
  { name: "control: no change", changes: [], red: [] },
  { name: "all three fixes undone: the sheet as before this follow-up (the desktop F1 block only)", changes: [rev(CLEAR)], red: [M, N1, N4, N3, N5] },
  // the pin (F9, F10)
  { name: "pin: sticky back to relative", changes: [edit(CLEAR, "position: sticky; bottom: 0; z-index: 12;", "position: relative; bottom: 0; z-index: 12;")], red: [N1] },
  { name: "pin: bottom: 0 removed", changes: [edit(CLEAR, "position: sticky; bottom: 0; z-index: 12;", "position: sticky; z-index: 12;")], red: [N1] },
  { name: "pin: z-index 6 (under the plan toolbar, which is 10: the first version)", changes: [edit(CLEAR, "z-index: 12; }", "z-index: 6; }")], red: [N1] },
  { name: "pin: z-index 30 (over the Settings panel)", changes: [edit(CLEAR, "z-index: 12; }", "z-index: 30; }")], red: [N1] },
  { name: "pin: the selector loses the .studio-main > scope", changes: [edit(CLEAR, PIN, "  .workspace-rails .workspace-diagnostics { position: sticky; bottom: 0; z-index: 12; }")], red: [N1] },
  { name: "pin: the breakpoint is 900 px instead of 940 px", changes: [edit(CLEAR, "@media (max-width: 940px) {", "@media (max-width: 900px) {")], red: [N1, M] },
  { name: "guard: the strip's own position: relative made more specific than the pin", changes: [edit(PANELS, OWNER_RELATIVE, ".workspace-rails .studio-main > .workspace-diagnostics.workspace-diagnostics {" + lf + "  position: relative;" + lf + "  margin-top: auto;")], red: [N2] },
  // the phone compaction (F11)
  { name: "phone: the Report button's padding back to 12px", changes: [edit(CLEAR, REPORT_RULE_START, REPORT_RULE_START.replace("padding-inline: 6px;", "padding-inline: 12px;"))], red: [N3] },
  { name: "phone: the Report button's ellipsis removed", changes: [edit(CLEAR, "text-overflow: ellipsis; ", "")], red: [N3] },
  { name: "phone: the Report button no longer shrinks (flex 0 0 auto)", changes: [edit(CLEAR, "flex: 0 1 auto; min-width: 0;", "flex: 0 0 auto; min-width: 0;")], red: [N3] },
  { name: "phone: the toggle's padding back to 12px", changes: [edit(CLEAR, TOGGLE_RULE, "padding-inline: 12px; gap: 4px; }")], red: [N3] },
  { name: "phone: the toggle's label gap back to 8px", changes: [edit(CLEAR, TOGGLE_RULE, "padding-inline: 6px; gap: 8px; }")], red: [N3] },
  { name: "phone: the Report rule loses the closed-strip scope", changes: [edit(CLEAR, REPORT_RULE_START, REPORT_RULE_START.replace('[data-expanded="false"]', ""))], red: [N3, N4] },
  { name: "phone: the breakpoint is 400 px instead of 440 px", changes: [edit(CLEAR, "@media (max-width: 440px) {", "@media (max-width: 400px) {")], red: [N3, N4, M] },
  // the tablet Settings width (F10 on Settings)
  { name: "Settings: the max-width removed", changes: [edit(CLEAR, SETTINGS_MAX, "")], red: [N5] },
  { name: "Settings: a variable the panel does not use", changes: [edit(CLEAR, SETTINGS_MAX, SETTINGS_MAX.replace("--right-menu-width", "--right-menu"))], red: [N5] },
  { name: "Settings: without the 12px gutter (- 0px)", changes: [edit(CLEAR, SETTINGS_MAX, SETTINGS_MAX.replace("- 12px", "- 0px"))], red: [N5] },
  { name: "Settings: 100% instead of 100vw (the first version's basis, which broke when the column has no padding)", changes: [edit(CLEAR, SETTINGS_MAX, SETTINGS_MAX.replace("calc(100vw", "calc(100%"))], red: [N5] },
  { name: "Settings: a margin-right instead of the cap (did nothing against the studio's inline width)", changes: [edit(CLEAR, SETTINGS_MAX, "margin-right: var(--right-menu-width, 400px);")], red: [N5] },
  { name: "Settings: the lower bound 700 px instead of 761 px (the full-width sheet starts at 760)", changes: [edit(CLEAR, "@media (min-width: 761px) and (max-width: 940px) {", "@media (min-width: 700px) and (max-width: 940px) {")], red: [N5, M] },
  { name: "guard: the Settings panel's width no longer the variable (workspacePanels.css)", changes: [edit(PANELS, "  width: var(--right-menu-width, 400px);" + lf + "  max-width: 100%;" + lf + "  display: flex;", "  width: 400px;" + lf + "  max-width: 100%;" + lf + "  display: flex;")], red: [N6] },
  // the same outcome another way stays green: any z-index between 11 and 29 is above the plan toolbar and under the Settings panel
  { name: "outcome by another route: z-index 11", changes: [edit(CLEAR, "z-index: 12; }", "z-index: 11; }")], red: [] },
];

const results = [];
const out = [];
const say = (t = "") => { out.push(t); console.log(t); };
const before = Object.fromEntries(FILES.map((f) => [f, sha(join(repo, f))]));
say("Narrow-width follow-up: breaks on purpose (tests mirrored into a temp folder; src/ untouched). Source hashes at start: " + FILES.map((f) => f.split("/").pop() + " " + before[f]).join(", "));
for (const b of breaks) {
  const mirror = mkdtempSync(join(tmpdir(), "xray-narrow-breaks-"));
  try {
    for (const f of FILES) { mkdirSync(dirname(join(mirror, f)), { recursive: true }); cpSync(join(repo, f), join(mirror, f)); }
    for (const c of b.changes) {
      const path = join(mirror, c.file);
      if (c.gitRev) { writeFileSync(path, execFileSync("git", ["show", c.gitRev + ":" + c.file], { cwd: repo, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })); continue; }
      const text = readFileSync(path, "utf8");
      const count = text.split(c.find).length - 1;
      if (count !== 1) throw new Error(`break "${b.name}": the text to change occurs ${count} times in ${c.file}, expected exactly once`);
      writeFileSync(path, text.replace(c.find, () => c.replace));
    }
    const run = spawnSync(process.execPath, ["--test", "--test-reporter=tap", join(mirror, TEST)], { encoding: "utf8", timeout: 120_000 });
    const failed = [...run.stdout.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]);
    const passed = [...run.stdout.matchAll(/^ok \d+ - (.*)$/gm)].map((m) => m[1]);
    const redOk = b.red.every((t) => failed.some((f) => f.startsWith(t)));
    const onlyThose = failed.every((f) => b.red.some((t) => f.startsWith(t)));
    const ok = redOk && onlyThose;
    const messages = [...run.stdout.matchAll(/^\s+error: (.*)$/gm)].map((m) => m[1].slice(0, 170));
    results.push({ name: b.name, tests: passed.length + failed.length, failed, messages, expectedRed: b.red, ok });
    say(`${ok ? "as expected" : "UNEXPECTED "} | ${b.name} | ${passed.length} passed, ${failed.length} failed${failed.length ? ": " + failed.map((f) => f.slice(0, 60)).join(" / ") : ""}`);
  } finally { rmSync(mirror, { recursive: true, force: true }); }
}
const after = Object.fromEntries(FILES.map((f) => [f, sha(join(repo, f))]));
const untouched = FILES.every((f) => before[f] === after[f]);
say("Source hashes at the end are the same as at the start: " + untouched);
const allOk = untouched && results.every((r) => r.ok) && results[0].tests === 19;
say(allOk ? `ALL ${results.length} runs as expected (the control passes 19 of 19; the follow-up undone is caught by five tests; every single break is caught by the tests named for it; the outcome-by-another-route run stays green)` : "SOMETHING WAS NOT AS EXPECTED: see the lines above");
writeFileSync(join(here, "breaks.out.txt"), out.join(lf) + lf, "ascii");
writeFileSync(join(here, "breaks.result.json"), JSON.stringify({ schema: "xray.narrow-strip.breaks/v1", before: BEFORE, sourceHashes: before, untouched, results, allOk }, null, 2) + lf, "ascii");
process.exit(allOk ? 0 : 1);
