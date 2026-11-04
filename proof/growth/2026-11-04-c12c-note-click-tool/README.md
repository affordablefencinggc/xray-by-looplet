# C-12 (c) proof (w-editor): a Note tool places a note by clicking

Run date: 2026-11-04 (local).
Branch: `feature/editor-c12-note-click-tool` (clone C:/repos/xray-engine-w-editor), made from the C-12 (b) tip `8ba2191de`, with the chief's wave 53 integration tip `08f4aa64e` merged in (merge commit `6da31cb9e`, no conflicts). Code commit: `55e6d1c1a`. The runs below were made on `6da31cb9e` (the merged tree).
Register: C-12 stays **partial**. This closes its click-tool boundary (the third of the three C-12 follow-ups after (a) typed notes and (b) issued drawings and paper height). Not covered: dragging a note's text or leader end on the plan after it is placed, and a live text preview under the cursor.

## What changed

A new **Note** button in the drawing toolbar. The words and letter height are typed in the Notes panel (the same boxes Add note uses); the tool places them with clicks:
- Choosing the tool opens the Notes panel, clears any selected note (so the panel boxes are empty, not the words of a note already placed), and the line beside the toolbar says "Type the note in the Notes panel, then click where it goes".
- A first click with no words typed (or a height outside 1.5 to 25 mm) is refused in the panel's own words and starts nothing.
- A first click with words typed puts the text there but saves nothing yet; the line beside the toolbar asks where the leader ends and shows the rubber band.
- A second click away from the first (more than 50 mm) ends the leader there, with its arrowhead; a second click on the same spot, or Enter, places the note with no leader. Escape cancels.
- The note is placed on the level and the layer being drawn on, is selected, the tool returns to Select, and it is one Undo step. The tracking and snap settings of the other tools apply to the clicks (with Ortho 90 degrees on, a leader end is drawn square to the first click).
The logic is in the new `src/studio/architect/noteTool.ts` (placing, checking, hints); `ArchitectWorkspace.tsx` has a click branch, an Enter branch, a toolbar entry and a hint; `NotesSection.tsx` and `ArchitectInspector.tsx` pass the typed words to the workspace and open the panel when the tool is chosen.

## Tests (H0)

`src/studio/architect/noteTool.test.ts`: 7 tests (one click, a second click and the same-spot distance, refusals in words, the layer, the hints, a plain error message, blank space around the text). 12 of 12 deliberate breaks of `noteTool.ts` are caught (`node_modules/.cache/mutate-c12c.mjs`; 3 first-round misses were closed with tests). The suite is new, so it cannot fail "on the old code"; the break runner is the evidence it can fail. The suite must be registered in `scripts/src-test-files.json` (I add it temporarily to run the gates and do not commit the manifest: the chief registers).
Architect and studio suites together: 2,940 pass, 0 fail (run before the merge).

## Browser journey

`browser/note-tool.mjs`, headless Chromium, desktop 1280x800 and tablet 834x1112, real pointer clicks on the plan, typing and keys, the demonstration design:
- Green (`browser/note-tool.out.txt`, `browser/note-tool.json`): 13 of 13 checks at each size, 0 browser errors, on the merged tree. The checks cover the tool and its hint, the refusal with no words, no save after the first click, a note with no leader from a same-spot click (two lines, 3.5 mm, selected, Select again), a note with a leader (one text mark and three line marks, panel boxes blank on choosing the tool), Enter, Escape, a refused height, and one Undo.
- Red (`browser/note-tool.red.out.txt`, `--expect-red`): seven deliberate breaks of the source, each restored afterwards, each fails at least one check at both sizes: a same-spot click still making a leader, Enter not placing, the first click not refused with no words, the tool keeping the selected note, a placed note not selected and the tool staying on Note, the panel not reporting its words, the panel not opening.
- Captures (`runs/`, 2 per size, filed in the screenshot library under C/C-12/2026-11-04): I opened desktop 02-two-notes-placed.png (the two notes on the plan, Bin store with its arrow, the panel showing it selected) and tablet 01-first-click-leader-hint.png (the Note button pressed, the hint asking where the leader ends, the dashed rubber band, the panel text). The other two (desktop 01, tablet 02) were not opened in the final run; the same two had been opened in an earlier run on the pre-merge tree, and their checks passed again. On the desktop 01 capture the toolbar and its hint are scrolled out of view; the hint text is checked from the page.

## Gates

Merged tree `6da31cb9e`, `noteTool.test.ts` temporarily in the manifest: the whole source suite 5,929 tests, 5,928 pass, 0 fail, 1 skipped; `npx tsc --noEmit` exit 0; `npm run build` exit 0. Planning suites were not re-run for this change (no planning file changed).

## Rows expired and re-proved (once, at the end)

proof-expiry on the merged tree before the re-proofs: 9 of 57 ticked rows expired, all through `ArchitectWorkspace.tsx` (C-03, C-04, C-05, C-06, C-09, C-14, T-07, T-12) or `ArchitectInspector.tsx` (D-07). All nine re-run with the newest unchanged harnesses against a dev server restarted after the merge: PASS at desktop and tablet. Evidence equal to the last runs for eight; C-09's differs in one number, the saved design's size (1756 against 1798 bytes), caused by the `landXml` key of wave 52 (I-05), not by this change (measured in its README). Many captures differ from the last runs, mostly through the new Note button in the toolbar and, for D-07, the wave 52 LandXML heading; the READMEs hold the measured pixel differences and say which pairs I opened. The chief must re-pin them:
`proof/growth/2026-11-04-c12c-reprove-C-03/`, `-C-04/`, `-C-05/`, `-C-06/`, `-C-09/`, `-C-14/`, `-T-07/`, `-T-12/`, `-D-07/` (each README has the proposed register wording and the pin line).

## Limits

- The note's words come from the Notes panel; there is no text box on the plan itself, and no live preview of the text under the cursor before the first click.
- A leader end follows the tracking and snap settings of the other tools (Ortho 90 degrees squares it to the first click).
- A headless development-browser proof on synthetic geometry. No production, native or hardware claim. Jev review is pending and nothing here claims approval.
