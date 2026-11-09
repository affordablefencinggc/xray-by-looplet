// F12 fix (2026-11-10): breaks on purpose for the four F12 pins in src/studio/focusContrast.test.ts. The pins read the sheet and the sources they describe (src/studio/planToolbarReach.css, src/styles.css, workspacePanels.css, assistantPanel.css, Studio.tsx);
// each break changes ONE text in a mirror of those files (a hidden folder at the repository root, removed afterwards; src/ is never touched: source hashes are the same at the start and the end) and runs only the F12 tests there. A control run must pass 4 of 4,
// every break must turn red exactly the tests named for it, and the same outcome reached another way (the sheet's closing sentence reworded) must stay green.
//   run from the repository root:  node proof/growth/2026-11-10-f12-fix/breaks/run-breaks.mjs      writes breaks.out.txt and breaks.result.json next to this file; exit 1 if any expectation is not met
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..", "..", "..");
const S = "src/studio/";
const TEST = S + "focusContrast.test.ts", SHEET = S + "planToolbarReach.css", STYLES = "src/styles.css", PANELS = S + "workspacePanels.css", ASSISTANT = S + "assistantPanel.css", STUDIO = S + "Studio.tsx";
const FILES = [TEST, SHEET, STYLES, PANELS, ASSISTANT, STUDIO];
const sha = (path) => createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 12);
const lf = String.fromCharCode(10);
const T = { imp: "F12: styles.css imports the plan toolbar sheet", rule: "F12: on a portrait tablet the plan preview on Design fits the room", stronger: "F12: the rule is stronger than the two rules it replaces", ground: "F12: the 1155 px ground still holds" };
const MEDIA = "@media (orientation: portrait) and (min-width: 761px) and (max-height: 1155px) {";
const RULE = "flex: 1 1 0; flex-shrink: 1; min-height: 240px;";
const edit = (file, find, replace, all = false) => ({ file, find, replace, all });
const breaks = [
  { name: "control: no change", changes: [], red: [] },
  { name: "the sheet is missing", changes: [{ file: SHEET, remove: true }], red: [T.rule, T.ground] },
  { name: "the import line is missing from styles.css", changes: [edit(STYLES, '@import "./studio/planToolbarReach.css";' + lf, "")], red: [T.imp] },
  { name: "the orientation condition dropped (landscape and desktop heights would change)", changes: [edit(SHEET, MEDIA, "@media (min-width: 761px) and (max-height: 1155px) {")], red: [T.rule] },
  { name: "max-height 1200 instead of 1155 (820x1180 would change)", changes: [edit(SHEET, MEDIA, "@media (orientation: portrait) and (min-width: 761px) and (max-height: 1200px) {")], red: [T.rule] },
  { name: "min-width dropped (the phone band would change)", changes: [edit(SHEET, MEDIA, "@media (orientation: portrait) and (max-height: 1155px) {")], red: [T.rule] },
  { name: "scoped to the wrong pane", changes: [edit(SHEET, '.workspace-rails[data-pane="sketch"]', '.workspace-rails[data-pane="measure"]')], red: [T.rule] }, // the selector pin goes red; the specificity pin does not (a different pane name has the same specificity)
  { name: "the preview does not shrink (flex-shrink 0)", changes: [edit(SHEET, RULE, "flex: 1 1 0; flex-shrink: 0; min-height: 240px;")], red: [T.rule] },
  { name: "the floor is 360 px", changes: [edit(SHEET, RULE, "flex: 1 1 0; flex-shrink: 1; min-height: 360px;")], red: [T.rule] },
  { name: "the floor is 150 px (the plan could be squeezed under 200)", changes: [edit(SHEET, RULE, "flex: 1 1 0; flex-shrink: 1; min-height: 150px;")], red: [T.rule] },
  { name: "flex: 1 instead of flex: 1 1 0", changes: [edit(SHEET, RULE, "flex: 1; flex-shrink: 1; min-height: 240px;")], red: [T.rule] },
  { name: "the tip's flex-shrink: 0 rule changed (the sheet no longer replaces what it says)", changes: [edit(PANELS, ".workspace-rails .measure-document-preview { flex-shrink: 0; }", ".workspace-rails .measure-document-preview { flex-shrink: 1; }")], red: [T.stronger] },
  { name: "the tip's 66vh minimum height changed", changes: [edit(STYLES, ".measure-document-preview { flex: 1; min-height: clamp(360px, 66vh, 640px); }", ".measure-document-preview { flex: 1; min-height: clamp(360px, 50vh, 640px); }")], red: [T.stronger] },
  { name: "the banners restructured (the lineage banner is no longer the next integrity notice)", changes: [edit(STUDIO, "calibrationLineage.measurementIssue && !legacyReadOnly && <div className=" + '"integrity-notice"', "calibrationLineage.measurementIssue && !legacyReadOnly && <div className=" + '"integrity-notice-merged"')], red: [T.ground] },
  { name: "a third banner added in front of the two", changes: [edit(STUDIO, "      {(!calibration.locked || legacyReadOnly) && <div className=" + '"integrity-notice"', "      {false && <div className=" + '"integrity-notice"' + "></div>}" + lf + "      {(!calibration.locked || legacyReadOnly) && <div className=" + '"integrity-notice"')], red: [T.ground] },
  { name: "the toolbar's offset from the preview's bottom edge changed (5 px to 8 px)", changes: [edit(PANELS, "  white-space: nowrap;" + lf + "  bottom: 5px;", "  white-space: nowrap;" + lf + "  bottom: 8px;")], red: [T.ground] },
  { name: "the strip row changed (45 px to 52 px)", changes: [edit(ASSISTANT, "--workspace-bottom-bar-height: 45px;", "--workspace-bottom-bar-height: 52px;", true)], red: [T.ground] },
  { name: "the sheet's comment no longer names 1155 (the media condition still has it)", changes: [edit(SHEET, "Where this applies, and why 1155:", "Where this applies:"), edit(SHEET, "The 1155 is a consequence", "The number is a consequence"), edit(SHEET, "at most 1155 px tall", "at most so tall")], red: [T.ground] },
  { name: "the sheet's comment no longer names the two uncalibrated banners", changes: [edit(SHEET, "the two uncalibrated banners (120 px) sit above the plan", "the banners sit above the plan"), edit(SHEET, "with the two uncalibrated banners", "with the banners")], red: [T.ground] },
  // the same outcome another way stays green
  { name: "outcome by another route: the sheet's closing sentence reworded", changes: [edit(SHEET, "Still open: a phone with an uncalibrated drawing (the toolbar is below the fold there), and zoom by touch (no pinch, no keys on the plan).", "Left for later: the phone with an uncalibrated drawing, and touch zoom.")], red: [] },
];

const results = [], out = [];
const say = (t = "") => { out.push(t); console.log(t); };
const before = Object.fromEntries(FILES.map((f) => [f, sha(join(repo, f))]));
say("F12 fix: breaks on purpose (the F12 tests mirrored into a hidden folder inside the repository; src/ untouched). Source hashes at start: " + FILES.map((f) => f.split("/").pop() + " " + before[f]).join(", "));
for (const b of breaks) {
  const mirror = mkdtempSync(join(repo, ".f12-breaks-"));
  try {
    for (const f of FILES) { mkdirSync(dirname(join(mirror, f)), { recursive: true }); cpSync(join(repo, f), join(mirror, f)); }
    for (const c of b.changes) {
      const path = join(mirror, c.file);
      if (c.remove) { rmSync(path); continue; }
      const text = readFileSync(path, "utf8");
      const count = text.split(c.find).length - 1;
      if (c.find === c.replace) continue;
      if (count < 1 || (!c.all && count !== 1)) throw new Error(`break "${b.name}": the text to change occurs ${count} times in ${c.file}, expected ${c.all ? "at least once" : "exactly once"}`);
      writeFileSync(path, c.all ? text.split(c.find).join(c.replace) : text.replace(c.find, () => c.replace));
    }
    const run = spawnSync(process.execPath, ["--test", "--test-reporter=tap", "--test-name-pattern=F12", join(mirror, TEST)], { encoding: "utf8", timeout: 120_000, cwd: repo });
    const failed = [...run.stdout.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]);
    const passed = [...run.stdout.matchAll(/^ok \d+ - (.*)$/gm)].map((m) => m[1]);
    const redOk = b.red.every((t) => failed.some((f) => f.startsWith(t)));
    const onlyThose = failed.every((f) => b.red.some((t) => f.startsWith(t)));
    const ok = redOk && onlyThose;
    results.push({ name: b.name, tests: passed.length + failed.length, failed, expectedRed: b.red, ok });
    say(`${ok ? "as expected" : "UNEXPECTED "} | ${b.name} | ${passed.length} passed, ${failed.length} failed${failed.length ? ": " + failed.map((f) => f.slice(0, 52)).join(" / ") : ""}`);
  } finally { rmSync(mirror, { recursive: true, force: true }); }
}
const after = Object.fromEntries(FILES.map((f) => [f, sha(join(repo, f))]));
const untouched = FILES.every((f) => before[f] === after[f]);
say("Source hashes at the end are the same as at the start: " + untouched);
const allOk = untouched && results.every((r) => r.ok) && results[0].tests === 4;
say(allOk ? `ALL ${results.length} runs as expected (the control passes 4 of 4; every break is caught by the tests named for it; the outcome-by-another-route run stays green)` : "SOMETHING WAS NOT AS EXPECTED: see the lines above");
writeFileSync(join(here, "breaks.out.txt"), out.join(lf) + lf, "ascii");
writeFileSync(join(here, "breaks.result.json"), JSON.stringify({ schema: "xray.f12-fix.breaks/v1", sourceHashes: before, untouched, results, allOk }, null, 2) + lf, "ascii");
process.exit(allOk ? 0 : 1);
