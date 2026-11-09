// U-05 fixes F2, F4 and F1 (2026-11-10): breaks on purpose. The 13 tests in src/studio/focusContrast.test.ts (nine of them new in this delivery: tests 5 and 6 for F2, 7 to 9 for F4, 10 to 13 for F1; tests 1 to 4 were there before)
// must go red when a fix is taken apart, one textual change at a time, and stay green when the same outcome is reached another way.
// The tests read the style sheets through paths relative to themselves, so this runner copies the test and the nine sheets it reads into a mirror folder in the system temp folder, makes the change(s) of
// one break there, runs the suite with node:test (tap output) and records which tests failed. The working tree under src/ is never touched, so a browser run in progress is not disturbed.
// A control run (no change) must pass 13 of 13. "Tip" below is 126d1248e, the integration tip the three fixes were made on.
//
//   run from the repository root:  node proof/growth/2026-11-10-u05-fix/breaks/run-breaks.mjs      writes breaks.out.txt and breaks.result.json next to this file; exit 1 if any expectation is not met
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
const FILES = [TEST, STYLES, SHEETS, TOPROW, NAV, CLEAR, ASSIST, REPORT, ARCH];
const TIP = "126d1248e";
const lf = String.fromCharCode(10);
const sha = (path) => createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 12);
const T5 = "the resize hint and the collapsed-row caption are not dimmed by opacity", T6 = "the two hint texts keep their size and their muted ink";
const T7 = "forced colors: the current tab, the current sub-tab and the pressed skin choice get a Highlight frame", T8 = "forced colors: the frame leaves the size of the control and its focus ring alone", T9 = "forced colors: the frame is only in the forced-colors block";
const T10 = "desktop: the closed diagnostics strip keeps its toggle beside", T11 = "the clearance rules start where the launcher's desktop block starts", T12 = "the clearance rule for the report button is more specific", T13 = "styles.css imports the clearance sheet";
const HINT = ".size-handle-hint { font-size: 11px; }", CONTAINS = ".top-row-contains { color: var(--color-muted); }";
const HOST_SETTINGS = '  .workflow-context button[aria-current],' + lf + '  .settings-actions .pill[aria-pressed="true"] { position: relative; }';
const HOST_RULE = '  .settings-actions .pill[aria-pressed="true"] { position: relative; }';
const FRAME_TAIL = ".settings-actions .pill[aria-pressed=\"true\"]::after { content: \"\"; position: absolute; inset: 0; border: 2px solid Highlight; border-radius: inherit; pointer-events: none; box-sizing: border-box; }";
const MEDIA_FORCED = "@media (forced-colors: active) {";
const NAV_ANCHOR = ".workflow-nav .workflow-checks { margin-left: auto; border-left: 1px solid var(--color-line); }";
const IMPORT_LINE = '@import "./studio/diagnosticsToggleClearance.css";';
const STRIP_RULE = '.workspace-rails .workspace-diagnostics[data-expanded="false"] .workspace-diagnostics-bar { justify-content: flex-start; }';
const REPORT_RULE = '.workspace-rails .workspace-diagnostics[data-expanded="false"] .workspace-diagnostics-bar .workspace-report-problem { margin-right: 0; }';
const OWNER_RULE = '.workspace-rails .workspace-diagnostics[data-expanded="false"] .workspace-report-problem { flex: 0 0 auto; margin-right: auto; padding-inline: 12px; cursor: pointer; }';
// a change is { file, find, replace } (find must occur exactly once), { file, gitRev } (the file as it was at that revision) or { file, remove: true } (the file deleted from the mirror)
const edit = (file, find, replace) => ({ file, find, replace });
const rev = (file, gitRev = TIP) => ({ file, gitRev });
// name, changes, the tests that must be red (every other test must stay green)
const breaks = [
  { name: "control: no change", changes: [], red: [] },
  // The three fixes taken away one by one, as the files were on the tip.
  { name: "F2 undone: the two sheets as on the tip (the opacities are back)", changes: [rev(SHEETS), rev(TOPROW)], red: [T5] },
  { name: "F4 undone: workflowNavigation.css as on the tip (no forced-colors block)", changes: [rev(NAV)], red: [T7, T8, T9] },
  { name: "F1 undone: styles.css as on the tip (the sheet is not imported)", changes: [rev(STYLES)], red: [T13] },
  { name: "F1 undone: the clearance sheet deleted", changes: [{ file: CLEAR, remove: true }], red: [T10, T11] },
  { name: "all three undone (the four files as on the tip, the clearance sheet deleted)", changes: [rev(SHEETS), rev(TOPROW), rev(NAV), rev(STYLES), { file: CLEAR, remove: true }], red: [T5, T7, T8, T9, T10, T11, T13] },
  // F2
  { name: "F2: opacity .8 put back on the resize hint", changes: [edit(SHEETS, HINT, ".size-handle-hint { font-size: 11px; opacity: .8; }")], red: [T5] },
  { name: "F2: opacity 0.9 put back on the collapsed-row caption", changes: [edit(TOPROW, CONTAINS, ".top-row-contains { color: var(--color-muted); opacity: 0.9; }")], red: [T5] },
  { name: "F2: a smaller dimming (0.99) is still caught", changes: [edit(SHEETS, HINT, ".size-handle-hint { font-size: 11px; opacity: 0.99; }")], red: [T5] },
  { name: "F2: the resize hint text made 10 px", changes: [edit(SHEETS, HINT, ".size-handle-hint { font-size: 10px; }")], red: [T6] },
  { name: "F2: the caption's ink changed from the muted ink", changes: [edit(TOPROW, CONTAINS, ".top-row-contains { color: var(--color-ink); }")], red: [T6] },
  // The same outcome another way must stay green: an explicit opacity of 1 is not a dimming.
  { name: "outcome by another route: opacity: 1 written on both texts", changes: [edit(SHEETS, HINT, ".size-handle-hint { font-size: 11px; opacity: 1; }"), edit(TOPROW, CONTAINS, ".top-row-contains { color: var(--color-muted); opacity: 1; }")], red: [] },
  // F4
  { name: "F4: the whole forced-colors block removed", changes: [edit(NAV, MEDIA_FORCED, "@media (never-matches) {")], red: [T7, T8, T9] },
  { name: "F4: the Settings skin choice dropped from the host rule", changes: [edit(NAV, HOST_SETTINGS, "  .workflow-context button[aria-current] { position: relative; }")], red: [T7] },
  { name: "F4: the frame is 1px instead of 2px", changes: [edit(NAV, FRAME_TAIL, FRAME_TAIL.replace("2px solid Highlight", "1px solid Highlight"))], red: [T7] },
  { name: "F4: the frame colour is not the system Highlight colour", changes: [edit(NAV, FRAME_TAIL, FRAME_TAIL.replace("Highlight", "red"))], red: [T7] },
  { name: "F4: the frame is not inset to the control (inset 0 removed)", changes: [edit(NAV, FRAME_TAIL, FRAME_TAIL.replace(" inset: 0;", ""))], red: [T7] },
  { name: "F4: the frame takes clicks (pointer-events none removed)", changes: [edit(NAV, FRAME_TAIL, FRAME_TAIL.replace(" pointer-events: none;", ""))], red: [T7] },
  { name: "F4: a padding on the control itself (it would resize)", changes: [edit(NAV, HOST_RULE, '  .settings-actions .pill[aria-pressed="true"] { position: relative; padding: 2px; }')], red: [T8] },
  { name: "F4: an outline on the control itself (it would replace the focus ring)", changes: [edit(NAV, HOST_RULE, '  .settings-actions .pill[aria-pressed="true"] { position: relative; outline: 2px solid Highlight; }')], red: [T8] },
  { name: "F4: the frame rule also sets an outline", changes: [edit(NAV, FRAME_TAIL, FRAME_TAIL.replace("pointer-events: none;", "pointer-events: none; outline: none;"))], red: [T8] },
  { name: "F4: a Highlight rule outside the forced-colors block (it would change normal colours)", changes: [edit(NAV, NAV_ANCHOR, NAV_ANCHOR + lf + ".workflow-nav button[aria-current] { border-color: Highlight; }")], red: [T9] },
  // The second block goes AFTER the real one: the tests read the first block they find, so a block before it would hide the real one from them and fail the wrong tests.
  { name: "F4: a second forced-colors block after the real one", changes: [edit(NAV, FRAME_TAIL + lf + "}", FRAME_TAIL + lf + "}" + lf + "@media (forced-colors: active) { .workflow-nav button { forced-color-adjust: none; } }")], red: [T9] },
  // F1
  { name: "F1: the strip's justify-content back to space-between", changes: [edit(CLEAR, STRIP_RULE, STRIP_RULE.replace("flex-start", "space-between"))], red: [T10] },
  { name: "F1: the report button's margin-right back to auto", changes: [edit(CLEAR, REPORT_RULE, REPORT_RULE.replace("margin-right: 0;", "margin-right: auto;"))], red: [T10] },
  { name: "F1: the breakpoint is 900 px instead of 941 px", changes: [edit(CLEAR, "@media (min-width: 941px) {", "@media (min-width: 900px) {")], red: [T10, T11] },
  { name: "F1: the strip rule loses its closed-strip scope (it would also move the open strip's tabs)", changes: [edit(CLEAR, STRIP_RULE, '.workspace-rails .workspace-diagnostics .workspace-diagnostics-bar { justify-content: flex-start; }')], red: [T10, T11] },
  { name: "F1: the import line removed from styles.css", changes: [edit(STYLES, IMPORT_LINE + lf, "")], red: [T13] },
  { name: "F1: the import line names a file that does not exist", changes: [edit(STYLES, IMPORT_LINE, '@import "./studio/diagnosticsToggleClearence.css";')], red: [T13] },
  { name: "F1: the owner's rule for the report button gets more specific than the override", changes: [edit(REPORT, OWNER_RULE, OWNER_RULE.replace(".workspace-report-problem {", ".workspace-diagnostics-bar .workspace-report-problem.workspace-report-problem {"))], red: [T12] },
];

const results = [];
const out = [];
const say = (t = "") => { out.push(t); console.log(t); };
const before = Object.fromEntries(FILES.map((f) => [f, sha(join(repo, f))]));
say("U-05 fixes F2, F4, F1: breaks on purpose (tests mirrored into a temp folder; src/ untouched). Source hashes at start: " + FILES.map((f) => f.split("/").pop() + " " + before[f]).join(", "));
for (const b of breaks) {
  const mirror = mkdtempSync(join(tmpdir(), "xray-u05fix-breaks-"));
  try {
    for (const f of FILES) { mkdirSync(dirname(join(mirror, f)), { recursive: true }); cpSync(join(repo, f), join(mirror, f)); }
    for (const c of b.changes) {
      const path = join(mirror, c.file);
      if (c.remove) { rmSync(path); continue; }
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
    for (const m of messages) say("      assertion: " + m);
  } finally { rmSync(mirror, { recursive: true, force: true }); }
}
const after = Object.fromEntries(FILES.map((f) => [f, sha(join(repo, f))]));
const untouched = FILES.every((f) => before[f] === after[f]);
say("Source hashes at the end are the same as at the start: " + untouched);
const allOk = untouched && results.every((r) => r.ok) && results[0].tests === 13;
say(allOk ? `ALL ${results.length} runs as expected (the control passes 13 of 13; each fix undone is caught by the tests named for it; every single break is caught by the test named for it; the outcome-by-another-route run stays green)` : "SOMETHING WAS NOT AS EXPECTED: see the lines above");
writeFileSync(join(here, "breaks.out.txt"), out.join(lf) + lf, "ascii");
writeFileSync(join(here, "breaks.result.json"), JSON.stringify({ schema: "xray.u05-fix.breaks/v1", tip: TIP, sourceHashes: before, untouched, results, allOk }, null, 2) + lf, "ascii");
process.exit(allOk ? 0 : 1);
