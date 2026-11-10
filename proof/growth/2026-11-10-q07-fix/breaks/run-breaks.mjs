// Q-07 fix A (2026-11-10): breaks on purpose for src/studio/worksheetTakeoffDrift.test.ts (17 tests). Each break changes ONE text in a mirror of src/ (a hidden folder at the repository root, removed afterwards; the working tree is never touched: the hashes of the files involved are the same at
// the start and the end) and runs that suite there. The mirror is the whole of src/ because the suite imports the price books, the takeoff and the domain; it sits inside the repository so node_modules resolves.
// The tests expected red were written BEFORE the first run (this file, committed ahead of its results); a break that goes red in other tests than the ones named, or not at all, is reported as UNEXPECTED and kept in the output.
//   run from the repository root:  node proof/growth/2026-11-10-q07-fix/breaks/run-breaks.mjs      writes breaks.out.txt and breaks.result.json next to this file; exit 1 if any expectation is not met
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..", "..", "..");
const S = "src/studio/";
const TEST = S + "worksheetTakeoffDrift.test.ts", MOD = S + "worksheetTakeoffDrift.ts", EXPORTS = S + "ExportLogPanel.tsx", CONSIST = S + "ConsistencyPanel.tsx", CSS = S + "worksheetTakeoffDrift.css", STUDIO = S + "Studio.tsx";
const FILES = [TEST, MOD, EXPORTS, CONSIST, CSS, STUDIO];
const sha = (path) => createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 12);
const T = {
  nolinks: "no library, an empty worksheet", current: "a linked line that still matches", changed: "a linked line whose takeoff quantity moved", unit: "a changed unit is behind too", model: "a line priced from the 3D model while the model is not open",
  unavailable: "when the takeoff itself cannot be read", both: "behind and unchecked together", words: "the export note: wording", only: "the note belongs to worksheet exports", kinds: "the set of worksheet export kinds",
  section: "the consistency section", headline: "the headline counts", ready: "the takeoff is read only when", studio: "the readiness rule is the one Studio.tsx uses", exportPanel: "ExportLogPanel adds the note", consistPanel: "ConsistencyPanel adds a worksheet section", style: "the note's style sheet",
};
const edit = (file, find, replace) => ({ file, find, replace });
const breaks = [
  { name: "control: no change", changes: [], red: [] },
  { name: "a line that cannot be checked is counted as current", changes: [edit(MOD, 'if (state.state === "unchecked") unchecked++;', 'if (state.state === "unchecked") current++;')], red: [T.model, T.both] },
  { name: "an unreadable takeoff is reported as current", changes: [edit(MOD, 'if (offers === null) return { state: "cannot-check", linked: linked.length, reason: "takeoff-unavailable", checked: 0 };', 'if (offers === null) return { state: "current", linked: linked.length };')], red: [T.unavailable, T.headline] }, // first run: the headline test also builds its cannot-check case from an unreadable takeoff, so it goes red too (my first list had T.unavailable only)
  { name: "a missing takeoff item is not counted as behind", changes: [edit(MOD, 'else behind.push({ lineId: line.id, label: state.label, unit: link.unit, was: link.quantity, now: null, why: "missing"', 'else if (false) behind.push({ lineId: line.id, label: state.label, unit: link.unit, was: link.quantity, now: null, why: "missing"')], red: [T.unit] },
  { name: "the note is given to exports that are not Current", changes: [edit(MOD, 'status !== "current"', "false")], red: [T.only] },
  { name: "the XLSX is left out of the worksheet export kinds", changes: [edit(MOD, 'new Set(["priced-worksheet-csv", "priced-worksheet-xlsx"])', 'new Set(["priced-worksheet-csv"])')], red: [T.kinds, T.only, T.unavailable] }, // first run: the unreadable-takeoff test uses an XLSX entry, so it goes red too
  { name: "every behind line is named (no cap at three)", changes: [edit(MOD, "const MAX_NAMED = 3;", "const MAX_NAMED = 99;")], red: [T.words] },
  { name: "the note no longer says the file holds the old quantity", changes: [edit(MOD, ' This file holds the old ${plural(n, "quantity", "quantities")}.', "")], red: [T.words] }, // first run: the Current-only test checks that a note exists, not its words, so only the wording test goes red
  { name: "the note no longer tells where to update", changes: [edit(MOD, "Open Estimate > Priced worksheet to update", "Update")], red: [T.words] },
  { name: "the headline ignores the worksheet's lines", changes: [edit(MOD, '(drift.state === "behind" ? drift.behind.length : 0)', "0")], red: [T.headline] },
  { name: "the headline does not mention a part that could not be checked", changes: [edit(MOD, 'if (drift.state === "cannot-check") return `${base}${total ? ", and" : ", but"} the priced worksheet could not be checked against the takeoff.`;', "")], red: [T.headline] },
  { name: "a worksheet that matches is not reported as agree", changes: [edit(MOD, 'status: "agree"', 'status: "none"')], red: [T.section] },
  { name: "the section says agree when the lines cannot be checked", changes: [edit(MOD, 'return { status: "unknown", summary: drift.reason', 'return { status: "agree", summary: drift.reason')], red: [T.model] },
  { name: "the takeoff is read without the drawing's file loaded", changes: [edit(MOD, ' && ready.documentState === "ready"', "")], red: [T.ready] },
  { name: "the takeoff is read without checking the file's hash", changes: [edit(MOD, " && ready.activePlanBinary.sha256 === document.sha256", "")], red: [T.ready] },
  { name: "the takeoff is read before the project has loaded", changes: [edit(MOD, "const verified = ready.persistenceHydrated && Boolean(", "const verified = true && Boolean(")], red: [T.ready] },
  { name: "Studio.tsx's own readiness guard changes (a sample drawing is no longer exempt)", changes: [edit(STUDIO, 'const ready = s.persistenceHydrated && Boolean(document && (document.source === "sample" || (document.sha256', 'const ready = s.persistenceHydrated && Boolean(document && (false || (document.sha256')], red: [T.studio] },
  { name: "ExportLogPanel: the note's marker attribute removed", changes: [edit(EXPORTS, "data-export-takeoff-drift={drift.state}", "data-note={drift.state}")], red: [T.exportPanel] },
  { name: "ExportLogPanel: the entry's own state is overridden by the note", changes: [edit(EXPORTS, "data-export-state={status.state}", 'data-export-state={driftNote ? "out-of-date" : status.state}')], red: [T.exportPanel] },
  { name: "ExportLogPanel: the 3D model's offers are no longer added", changes: [edit(EXPORTS, "model = useSourceModelParts().current", "model = null")], red: [T.exportPanel] },
  { name: "ExportLogPanel: the stylesheet is not imported", changes: [edit(EXPORTS, 'import "./worksheetTakeoffDrift.css";', "")], red: [T.style] },
  { name: "ConsistencyPanel: the worksheet section removed", changes: [edit(CONSIST, 'data-consistency-section="worksheet"', 'data-consistency-section="other"')], red: [T.consistPanel] },
  { name: "ConsistencyPanel: the headline no longer uses the rule", changes: [edit(CONSIST, "{consistencyHeadline(differing, drift)}", '{differing ? "x" : "Nothing found out of step between the saved records."}')], red: [T.consistPanel] },
  { name: "ConsistencyPanel: the old sentence is lost", changes: [edit(CONSIST, "This compares the design, its material register lines, the latest issued drawing set and issued quotes with each other.", "This compares things.")], red: [T.consistPanel] },
  { name: "ConsistencyPanel: it no longer says it compares the worksheet", changes: [edit(CONSIST, " It also compares the priced worksheet with the takeoff.", "")], red: [T.consistPanel] },
  { name: "the stylesheet uses a colour the Exports list does not have", changes: [edit(CSS, '[data-export-takeoff-drift="behind"] { color: #7a2418; }', '[data-export-takeoff-drift="behind"] { color: #aa0000; }')], red: [T.style] }, // first run stopped here: "#7a2418" is in the comment as well as the rule, so the first target was not unique (my runner's mistake)
  // the same outcome another way stays green
  { name: "outcome by another route: a comment in the module reworded", changes: [edit(MOD, "It reads nothing and writes nothing:", "It does not read or write anything:")], red: [] },
];

const results = [], out = [];
const say = (t = "") => { out.push(t); console.log(t); };
const before = Object.fromEntries(FILES.map((f) => [f, sha(join(repo, f))]));
say("Q-07 fix A: breaks on purpose (the suite and all of src/ mirrored into a hidden folder inside the repository; the working tree untouched). Hashes at start: " + FILES.map((f) => f.split("/").pop() + " " + before[f]).join(", "));
for (const b of breaks) {
  const mirror = mkdtempSync(join(repo, ".q07-breaks-"));
  try {
    cpSync(join(repo, "src"), join(mirror, "src"), { recursive: true });
    for (const c of b.changes) {
      const path = join(mirror, c.file);
      const text = readFileSync(path, "utf8");
      const count = text.split(c.find).length - 1;
      if (count !== 1) throw new Error(`break "${b.name}": the text to change occurs ${count} times in ${c.file}, expected exactly once`);
      writeFileSync(path, text.replace(c.find, () => c.replace));
    }
    const run = spawnSync(process.execPath, ["--test", "--test-reporter=tap", join(mirror, TEST)], { encoding: "utf8", timeout: 180_000, cwd: repo });
    const failed = [...run.stdout.matchAll(/^\s*not ok \d+ - (.*)$/gm)].map((m) => m[1]);
    const passed = [...run.stdout.matchAll(/^\s*ok \d+ - (.*)$/gm)].map((m) => m[1]);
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
const allOk = untouched && results.every((r) => r.ok) && results[0].tests === 17;
say(allOk ? `ALL ${results.length} runs as expected (the control passes 17 of 17; every break is caught by the tests named for it; the outcome-by-another-route run stays green)` : "SOMETHING WAS NOT AS EXPECTED: see the lines above");
writeFileSync(join(here, "breaks.out.txt"), out.join(String.fromCharCode(10)) + String.fromCharCode(10), "ascii");
writeFileSync(join(here, "breaks.result.json"), JSON.stringify({ schema: "xray.q07-fix.breaks/v1", sourceHashes: before, untouched, results, allOk }, null, 2) + String.fromCharCode(10), "ascii");
process.exit(allOk ? 0 : 1);
