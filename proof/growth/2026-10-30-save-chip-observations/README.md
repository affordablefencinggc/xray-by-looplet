# B-02 follow-up: the four observations (w-field, 2026-10-30)

The chief's list after B-02's browser proof (`proof/growth/2026-10-30-b02-bom-recipes-browser`):

4. Two failing modules pushed MCP, Commands and Settings onto a second header row at 834 and 390 wide.
3. The hover text said "the fencing recipes was not".
1. "Accept assumption" without a reviewer name showed "Build interrupted / BOM could not be generated" with "Retry build".
2. "Resolve before generating" kept listing assumptions after they were accepted, until "Check again".

Branch `feature/lifecycle-save-chip-observations`, from integration `d39b1ab4` (wave 22). Code commit `be14c5b7`.

## What changed

- `src/studio/saveChip.ts` (new): `headerSaveState` takes `saveStateOf`'s answer. When more than one module record did not save, the
  label becomes "Not saved: 2 parts need attention" (3 for three). The names and sentences are kept in two places: the hover text
  (unchanged), and a details box. The chip takes focus (`tabIndex` 0, `aria-describedby`), and the box is shown while it has focus: by
  keyboard, a tap or a click. With one module, a project record failure, while restoring, or when saved, the chip is as before, with no
  details box and no tab stop. Built with createElement, so node tests import it.
- `src/studio/saveChip.css` (new):
  - The chip stays on one line.
  - The details box is placed under the chip and is shown only on `.save-chip:focus`.
  - At 640 px wide or less, the box opens under the header row inside 16 px gutters. The chip sits beside the Project button on a
    phone, and the box would otherwise run off the right edge (the 390 look caught that; see below).
- `src/studio/projectIdentity.ts`:
  - New `moduleFailureSentence`, which says "were not" for a plural name and "was not" otherwise.
  - `saveStateOf` builds its hover text with it. `saveStateOf`'s label is unchanged (see Limits).
- `src/studio/persistence/moduleSaveStatus.ts`: each failure carries `plural` (true for the fencing recipes).
- `src/studio/bomCurrentIssues.ts` (new):
  - `currentBomIssues` drops an "assumption" issue whose assumption is now accepted (matched by its path
    `recipeSet.<recipe>.assumptions.<id>`). Every other issue stays until the next check.
  - `REVIEWER_NEEDED_TO_ACCEPT` holds the plain sentence: "Enter your name under Responsible estimator first. An assumption is only
    accepted in a named reviewer's name."
- `src/studio/Studio.tsx`, calls only:
  - The header chip calls `headerSaveState`, spreads `saveChipFocusProps(save)` and renders `<SaveChipDetails save={save} />` after the
    chip. The chip markup stays inline, so the existing `ownerJourney.test.ts` regex still matches.
  - `import "./saveChip.css"`.
  - The BOM panel gets `compileIssues={currentBomIssues(compileIssues, activeRecipes)}`.
  - In `acceptAssumption`, a missing reviewer now calls `setRecipePersistenceError(REVIEWER_NEEDED_TO_ACCEPT); setRecipeStale(false);`
    instead of setting the build status to failed. It shows in the recipe notice, as Reopen already did, and no "Retry build" appears.

## Tests (`tests/`)

New suites, not in `scripts/src-test-files.json`: I added the two lines locally for the gate run and did not commit them. Please add
them at merge:

- `src/studio/saveChip.test.ts`: 6 tests.
  - The one-module label is unchanged.
  - Two and three modules give "N parts need attention", never longer than the one-module label, with every sentence in the hover text
    and the details.
  - Plural agreement, including through `reportModuleSaveFailure`.
  - A project record failure, a restore and a clean save are unchanged, with no details and no tab stop.
  - The details box markup.
  - The Studio.tsx calls and the CSS rules, including the phone rule.
- `src/studio/bomCurrentIssues.test.ts`: 3 tests.
  - Accepted assumptions are dropped and everything else kept (other recipes, allowances, review issues).
  - An empty list once all are accepted, and BomPanel.tsx leaves its issue list when the list is empty.
  - The Studio.tsx call, and the reviewer notice in place of the failed-build status.

Results:

- Red on the integration code: `tests/red-integration.txt`, with Studio.tsx, projectIdentity.ts and moduleSaveStatus.ts as `d39b1ab4`
  has them. Both suites fail: `moduleFailureSentence` does not exist, and Studio.tsx has neither call.
- Six deliberate breaks, each turning a test red, with the files put back after each (`tests/break-*.txt`):
  1. The label lists every name.
  2. The sentence always says "was".
  3. The status never sets `plural`.
  4. The focus rule is removed.
  5. Accepted assumptions are kept.
  6. A missing reviewer is a failed build again.
- Green: `tests/green.txt`, 9 of 9.

## Browser (`browser/save-chip-observations.mjs`)

Headless Chromium, fresh context per size, real clicks and keys, desktop 1280x800 and tablet 834x1112. Storage is filled for real where
it says so: localStorage filler written until the browser refuses one more character, about 5.21 million characters. The project record
is unchanged in every failing step.

Set-up, the same as B-02's run: a synthetic drawing and one traced fence run, set to Colorbond Good Neighbour, 1.8 m, 2.4 m bays, soil,
level, clear, no sleepers, approved under Checks, then Estimate.

1. **Reviewer missing.** "Accept assumption" with the reviewer box empty: the recipe notice says "Enter your name under Responsible
   estimator first. ...". There is no "Retry build", the panel still says "Needs confirmation", and nothing is accepted.
2. **R, the fencing recipes.** Storage full, accept the last assumption: header "Not saved: needs attention (the fencing recipes)".
   Its hover text says "... but the fencing recipes were not: The fencing recipes were not saved. ...". Storage freed, the same accept
   lands and the header says "Saved on this device".
3. **The bill of materials state.** The B-02 route of wave 22 was observation 1, and it is gone, so the harness changed:
   - In the web host, a person reaches a build attempt only from a build state the desktop app left: an interrupted or a failed build.
   - That state is set up with the app's own functions. `compileBomRequest` and the store's `beginBomGeneration` record a pending build
     (storage free); then the page is reloaded. The app records it as "BOM generation was interrupted before reload." and offers "Retry
     build".
   - Storage full, "Retry build": the panel says "BOM generation requires the X-Ray desktop quantity engine." The stored state is
     unchanged, and the header says "Not saved: needs attention (the bill of materials)".
4. **Both at once.**
   - Still full, "Reopen" lands: a shorter record fits even when storage is full.
   - Storage filled again, accept again: refused. The header says **"Not saved: 2 parts need attention"**, and its hover text gives
     both sentences.
   - The header is 76 px tall, the same as in the saved state, with the Project button and the header actions on the same row, at both
     sizes.
   - A click on the chip focuses it and the details box lists both sentences ("... the bill of materials was not: ..." and "... the
     fencing recipes were not: ..."). Tab moves away and the box closes; Shift+Tab comes back and it shows again. The box stays inside
     the viewport (desktop x 282 to 702, tablet x 147 to 567).
   - Storage freed: the accept lands, and the header still names the bill of materials. Then "Retry build" lands (stored revision 6),
     and the header says "Saved on this device" with no details box and no tab stop.

Results:

- Green on `be14c5b7`: `browser/save-chip-observations.json`, PASS, 2 sizes, 30 of 30 checks, 12 captures, 0 browser errors.
- Red, with Studio.tsx, projectIdentity.ts and moduleSaveStatus.ts as integration has them (the JSON's `source.changes` shows the new
  files present but unused). `browser/save-chip-observations-red-desktop.json`: FAIL, 7 of 15 checks wrong.
  `-red-tablet.json`: FAIL, 8 of 15 wrong, the extra one being "the header stays on one row".
  - Reviewer: no plain notice; "Build interrupted" with Retry build.
  - R: "recipes was not".
  - Both: the long label; no focus, no details box.
  - The red tablet capture 04 shows the header actions pushed onto a second row.

Captures read: all 12 green; red desktop 01 and tablet 04.

- 01: reviewer notice; "Needs confirmation"; no Retry build.
- 02: header naming the fencing recipes.
- 03: "BOM could not be generated / requires the X-Ray desktop quantity engine" with the header naming the bill of materials.
- 04: "Not saved: 2 parts need attention" on one header row, with both notices.
- 05: the details box open under the chip with both sentences.
- 06: "Saved on this device".

**Look at 390x844 and 820x1180** (global multi-view rule). The device frame cannot show a second copy of the page (the one-window lock),
so the same synthetic journey was run at those sizes with `--look=<scratchpad folder> --sizes=390x844,820x1180`. Captures were kept
outside the repository; nothing was touched outside its own throwaway context.

- The first look failed one check: at 390 the details box ran past the right edge (x 166 to 524). The phone rule above fixed it.
- On the re-run, both sizes pass 30 of 30. At 390:
  - The header is 123 px in the saved state and in the two-part state.
  - "Not saved: 2 parts need attention" fits on one line beside the Project button.
  - The details box sits at x 16 to 330, under the header row.

## Item 2 in the browser

Covered by unit tests only. In the web host the issue list can no longer be reached:

- It only appears after a build check.
- After fix 1, a check is reachable only from a build the desktop app left, and then the panel shows that build's "Build interrupted"
  card ahead of any issue list (`deriveBomPanelState` puts a transport failure first). See observation A.

## Ticked rows this branch expires, re-run here

`src/studio/Studio.tsx` is listed by T-01, T-09 and D-02, and no ticked row lists any other file I changed (`proof-expiry` agrees: 47
current, those 3 expired). Each was re-run on `be14c5b7` with its newest harness copied unchanged:

- `proof/growth/2026-10-30-save-chip-reprove-T-01`
- `-T-09`
- `-D-02`

All pass at both sizes, with figures identical to their pins at `0aa01401`. Their READMEs give the pin text.

The B-02 design harness (`2026-10-29-b02-module-save-status`) also still passes unchanged (`proof/growth/2026-10-30-save-chip-reprove-B-02-design`).

## Gates on `be14c5b7` (`gates/`)

- `node scripts/run-src-tests.mjs` (the two new suites added locally): 14 batches, 5514 tests, 5513 pass, 0 fail, 1 skipped.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites: 34 pass, 0 fail.
- `proof-expiry --register`: 18 of 18 verified current; ticked rows outside pricing 47 current, 3 expired (T-01, T-09, D-02, re-run above).

## Observations (not changed)

A. When a stored build failure is shown ("Build interrupted"), a later check's issues are not listed: `deriveBomPanelState` returns the
   transport failure before it looks at the issues. Read from the code, not run: pressing "Retry build" with an assumption still open
   would show the same interrupted card again, not the open assumption.

B. The wave-22 B-02 harness (`2026-10-30-b02-bom-recipes-browser`) no longer runs on this code: its route was observation 1. This
   package's harness replaces it for the bill of materials and the recipes.

## Proposed register wording (for the chief)

B-02 (stays partial), add: "Follow-up 2026-10-30 (`proof/growth/2026-10-30-save-chip-observations/README.md`, code commit `be14c5b7`):
- with two or more module records not saved, the header says 'Not saved: N parts need attention' and stays on one row at 1280, 834 and
  390 wide;
- the names and sentences show on hover and in a details box while the chip has focus;
- a sentence about the fencing recipes says 'were not';
- 'Accept assumption' without a reviewer says a name is needed and offers no build retry;
- an accepted assumption leaves 'Resolve before generating' at once.
In the web host the bill of materials write is now reached from a build the desktop app left unfinished."

## Limits

- `saveStateOf`'s two-module label ("Not saved: needs attention (a, b)") differs from the header's until `ownerJourney.test.ts` can be
  updated. The header uses `headerSaveState`. That test file is on w-lifecycle's claim; the chief has put the update on its list.
- The build state for the bill of materials case is set up with the app's own functions, standing in for the desktop app; generation
  itself needs the desktop engine and was not exercised.
- The native hover tooltip is not drawn in headless captures. The hover text is read from the chip's title after a real hover; the
  focus details box is captured.
- A module failure is kept per window. Headless Chromium on a development server. Synthetic fixtures only. No production, native or
  hardware claim. Jev review pending.
