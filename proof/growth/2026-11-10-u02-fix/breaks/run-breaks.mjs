// U-02 fixes C1 to C5 and C8 (2026-11-10): breaks on purpose. The tests in src/studio/paletteCommands.test.ts (20 in all, 14 of them new in this delivery) must go red when a fix is taken apart, one textual change at a time, and stay green when the same outcome is reached another way.
// The tests read the sources they describe (Studio.tsx, WorkflowNavigation.tsx, measureGate.ts, orbitKeyboard.ts, FirstPersonNavigation.ts, CommandPalette.tsx, WorkspaceDialog.tsx, commandPalette.css) and import paletteCommands.ts, which imports zod through draftStorage.ts, so the mirror folder must sit INSIDE the repository
// (a hidden folder at its root, removed afterwards) for node_modules to resolve; the working tree under src/ is never touched (source hashes are the same at the start and the end). A control run (no change) must pass 20 of 20. "Tip" is 5ae85a549, the sources before this delivery.
//
//   run from the repository root:  node proof/growth/2026-11-10-u02-fix/breaks/run-breaks.mjs      writes breaks.out.txt and breaks.result.json next to this file; exit 1 if any expectation is not met
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..", "..", "..");
const S = "src/studio/";
const TEST = S + "paletteCommands.test.ts", PALETTE = S + "paletteCommands.ts", COMPONENT = S + "CommandPalette.tsx", DIALOG = S + "WorkspaceDialog.tsx", CSS = S + "commandPalette.css";
const FILES = [TEST, PALETTE, COMPONENT, DIALOG, CSS, S + "canvasKeyboard.ts", S + "Studio.tsx", S + "WorkflowNavigation.tsx", S + "measureGate.ts", S + "orbitKeyboard.ts", S + "FirstPersonNavigation.ts", S + "shortcuts.ts", S + "store.ts", S + "industries/industryChoice.ts", S + "industries/draftStorage.ts"];
const TIP = "5ae85a549";
const sha = (path) => createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 12);
const lf = String.fromCharCode(10);
const T = {
  layout: "Ctrl+K and Cmd+K open the list on every layout", c2: "the shortcut view puts focus on Back to commands", c3: "a result takes the highlight when the pointer moves",
  nine: "keys 1 to 9 are listed by the screens they open", scale: "the measuring letters say they need a locked scale", canvas: "the plan canvas keys are listed as the canvas handles them", threeD: "the 3D keys are listed as the 3D canvases and the walk handle them",
  guardList: "the list still names the keys the cited journeys look for", table: "the shortcut table lets a long key label wrap", start: "a word typed matches the start of a word", say: "what people say finds the screen that has it",
  overview: "Project overview is a navigation command", scripts: "words in other scripts still match by their start", dialog: "WorkspaceDialog captures the opener once",
};
const edit = (file, find, replace) => ({ file, find, replace });
const rev = (file, gitRev = TIP) => ({ file, gitRev });
// name, changes, the tests that must be red (every other test must stay green)
const breaks = [
  { name: "control: no change", changes: [], red: [] },
  // each source as it was on the tip
  { name: "CommandPalette.tsx as on the tip (C2, C3 undone)", changes: [rev(COMPONENT)], red: [T.c2, T.c3] },
  { name: "WorkspaceDialog.tsx as on the tip (C8 undone)", changes: [rev(DIALOG)], red: [T.dialog] },
  { name: "commandPalette.css as on the tip (the key column does not wrap)", changes: [rev(CSS)], red: [T.table] },
  { name: "paletteCommands.ts as on the tip (C1, C4, C5 undone)", changes: [rev(PALETTE)], red: [T.layout, T.nine, T.scale, T.canvas, T.threeD, T.start, T.say, T.overview] },
  // C1
  { name: "C1: the physical-key branch removed", changes: [edit(PALETTE, 'return e.code === "KeyK" && (e.key === "Unidentified" || (e.key.length === 1 && !/[a-z]/i.test(e.key)));', "return false;")], red: [T.layout] },
  { name: "C1: the physical K key accepted for a Latin letter too (it would take Ctrl+T on Dvorak)", changes: [edit(PALETTE, "(e.key.length === 1 && !/[a-z]/i.test(e.key))", "e.key.length === 1")], red: [T.layout] },
  { name: "C1: Unidentified no longer accepted", changes: [edit(PALETTE, 'e.key === "Unidentified" || (e.key.length', "(e.key.length")], red: [T.layout] },
  { name: "C1: Shift allowed", changes: [edit(PALETTE, "|| e.altKey || e.shiftKey) return false;", "|| e.altKey) return false;")], red: [T.layout, "Ctrl+K and Cmd+K open the palette"] }, // also caught by the older test that no other modifier combination opens it
  // C2, C3
  { name: "C2: the effect that focuses Back to commands removed", changes: [edit(COMPONENT, "useEffect(() => { if (help) back.current?.focus(); }, [help]);", "")], red: [T.c2] },
  { name: "C2: the ref taken off the Back button", changes: [edit(COMPONENT, '<button type="button" ref={back} className="pill"', '<button type="button" className="pill"')], red: [T.c2] },
  { name: "C3: onMouseEnter back on the rows", changes: [edit(COMPONENT, "onMouseMove={() => { if (active !== i) setActive(i); }}", "onMouseEnter={() => { if (active !== i) setActive(i); }}")], red: [T.c3] },
  // C4
  { name: "C4: two screens swapped in SCREEN_KEYS", changes: [edit(PALETTE, '  { pane: "sheets", name: "Drawings > Sheets & files" },' + lf + '  { pane: "measure", name: "Takeoff > Measure" },', '  { pane: "measure", name: "Takeoff > Measure" },' + lf + '  { pane: "sheets", name: "Drawings > Sheets & files" },')], red: [T.nine] },
  { name: "C4: a screen named by its old pane name", changes: [edit(PALETTE, 'name: "Drawings > Sheets & files"', 'name: "Sheets"')], red: [T.nine] },
  { name: "C4: the locked-scale words removed from the L row", changes: [edit(PALETTE, '{ keys: "L", does: "Measure a run (length)" + NEEDS_SCALE },', '{ keys: "L", does: "Measure a run (length)" },')], red: [T.scale] },
  { name: "C4: the locked-scale words put on the M row (M needs no scale)", changes: [edit(PALETTE, '{ keys: "M", does: "Stop measuring (no tool)" },', '{ keys: "M", does: "Stop measuring (no tool)" + NEEDS_SCALE },')], red: [T.scale] },
  { name: "C4: Alt for one pixel removed from the plan arrows row", changes: [edit(PALETTE, "; Shift for a larger step, Alt for one pixel", "; Shift for a larger step")], red: [T.canvas] },
  { name: "C4: Home or 0 removed from the 3D row", changes: [edit(PALETTE, "+ and -, Home or 0 (3D view focused)", "+ and - (3D view focused)")], red: [T.threeD] },
  { name: "C4: the W A S D row removed", changes: [edit(PALETTE, '  { keys: "W A S D (walking in 3D)", does: "Walk or fly; Shift goes faster" },' + lf, "")], red: [T.threeD] },
  { name: "C4: the key column nowrap again", changes: [edit(CSS, ".command-palette-keys th { text-align: left; vertical-align: top; max-width: 14em;", ".command-palette-keys th { text-align: left; vertical-align: top; max-width: 14em; white-space: nowrap;")], red: [T.table] },
  // C5
  { name: "C5: substring matching back in the label words", changes: [edit(PALETTE, "labelWords.some((l) => l.startsWith(w))", "labelWords.some((l) => l.includes(w))")], red: [T.start] },
  { name: "C5: substring matching back in the keyword words", changes: [edit(PALETTE, "keywordWords.some((k) => k.startsWith(w))", "keywordWords.some((k) => k.includes(w))")], red: [T.start] },
  { name: "C5: the wall keywords removed", changes: [edit(PALETTE, "draw wall walls roof", "draw roof")], red: [T.say] },
  { name: "C5: the theme keywords removed", changes: [edit(PALETTE, "theme skin appearance cream charcoal colour colours", "colours")], red: [T.say] },
  { name: "C5: the Project overview entry removed", changes: [edit(PALETTE, '  { id: "pane-overview", label: "Project overview", group: "Go to", keywords: "overview home start summary project glance", action: { type: "pane", pane: "overview" } },' + lf, "")], red: [T.say, T.overview] },
  // C8
  { name: "C8: the dialog opened again even if open", changes: [edit(DIALOG, "if (dialog && !dialog.open) dialog.showModal();", "dialog?.showModal();")], red: [T.dialog] },
  { name: "C8: focus returned at once, not only when the dialog has left the page", changes: [edit(DIALOG, "queueMicrotask(() => { if (dialog && !dialog.isConnected) back?.focus(); });", "back?.focus();")], red: [T.dialog] },
  { name: "C8: the opener captured in every run", changes: [edit(DIALOG, "if (opener.current === undefined) opener.current =", "opener.current =")], red: [T.dialog] },
  // the same outcome another way stays green
  { name: "outcome by another route: the locked-scale wording changed (the tests read the words 'locked scale')", changes: [edit(PALETTE, 'const NEEDS_SCALE = "; needs a locked scale (without one the key opens Measure and picks no tool)";', 'const NEEDS_SCALE = "; needs a locked scale";')], red: [] },
];

const results = [], out = [];
const say = (t = "") => { out.push(t); console.log(t); };
const before = Object.fromEntries(FILES.map((f) => [f, sha(join(repo, f))]));
say("U-02 fixes: breaks on purpose (tests mirrored into a hidden folder inside the repository; src/ untouched). Source hashes at start: " + FILES.slice(0, 5).map((f) => f.split("/").pop() + " " + before[f]).join(", ") + ", ...");
for (const b of breaks) {
  const mirror = mkdtempSync(join(repo, ".u02-breaks-"));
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
    const run = spawnSync(process.execPath, ["--test", "--test-reporter=tap", join(mirror, TEST)], { encoding: "utf8", timeout: 120_000, cwd: repo });
    const failed = [...run.stdout.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]);
    const passed = [...run.stdout.matchAll(/^ok \d+ - (.*)$/gm)].map((m) => m[1]);
    const redOk = b.red.every((t) => failed.some((f) => f.startsWith(t)));
    const onlyThose = failed.every((f) => b.red.some((t) => f.startsWith(t)));
    const ok = redOk && onlyThose;
    results.push({ name: b.name, tests: passed.length + failed.length, failed, expectedRed: b.red, ok });
    say(`${ok ? "as expected" : "UNEXPECTED "} | ${b.name} | ${passed.length} passed, ${failed.length} failed${failed.length ? ": " + failed.map((f) => f.slice(0, 48)).join(" / ") : ""}`);
  } finally { rmSync(mirror, { recursive: true, force: true }); }
}
const after = Object.fromEntries(FILES.map((f) => [f, sha(join(repo, f))]));
const untouched = FILES.every((f) => before[f] === after[f]);
say("Source hashes at the end are the same as at the start: " + untouched);
const allOk = untouched && results.every((r) => r.ok) && results[0].tests === 20;
say(allOk ? `ALL ${results.length} runs as expected (the control passes 20 of 20; each source as on the tip is caught by the tests named for it; every single break is caught by the tests named for it; the outcome-by-another-route run stays green)` : "SOMETHING WAS NOT AS EXPECTED: see the lines above");
writeFileSync(join(here, "breaks.out.txt"), out.join(lf) + lf, "ascii");
writeFileSync(join(here, "breaks.result.json"), JSON.stringify({ schema: "xray.u02-fix.breaks/v1", tip: TIP, sourceHashes: before, untouched, results, allOk }, null, 2) + lf, "ascii");
process.exit(allOk ? 0 : 1);
