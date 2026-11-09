# Narrow-width follow-up to the U-05 fixes: F9, F10 and F11 (2026-11-10)

Source change plus proof. Nothing here ticks U-05: it stays partial. Jev review is pending and nothing here is an approval. No production, native or hardware claim: the touch runs are Chromium with touch emulation (`hasTouch`, `isMobile`, `page.touchscreen.tap`), not a real device.

Chief GO of 2026-11-10 (after the U-05 fixes were merged as wave 133): the three findings F9, F10 and F11 of `../2026-11-10-u05-fix/README.md` as ONE narrow-width follow-up, F10 first, test first, in a new stylesheet (mine, `diagnosticsToggleClearance.css`), `WorkspaceDiagnostics.tsx` not edited, real touch taps at 834x1112 and a 390 look, proof kept lean.

## Verdict in one screen

| Finding | Before (tip cc04ba830) | After | Measured by |
|---|---|---|---|
| F9 Takeoff: the closed strip is out of reach | at 834x1112 and 390x844 the strip lay wholly BELOW the viewport (toggle y 1113 of 1112, 845 of 844) in a column that cannot be scrolled by touch (`overflow: hidden`): no tap can reach "Report a problem" or "Diagnostics" | in view at the bottom, 25 of 25 points, a tap opens it | `probe/strip-touch-*.json`, `probe/summary.out.txt` section 1 |
| F10 tablet Takeoff and Settings: a tap cannot close the opened strip | the opened strip grew DOWNWARD past the screen edge (bottom 1307 of 1112); its toggle was under the Live assistant launcher (0 of 25); on Settings the toggle was under the Settings panel (5 of 25) | the opened strip grows upward over the content, its bottom at 1112 of 1112, the toggle 25 of 25 on both screens, a tap closes it | same |
| F11 phone: the toggle under the launcher | 634 px2 of the toggle under the launcher at 390 wide (20 of 25 points), 10 of 25 at 320, 15 at 360, 20 at 375; clear from 430 up | 0 px2 and 25 of 25 at every width from 320 to 940; the Report label gets an ellipsis only at 320 and 360 | `probe/strip-widths-*.json`, `summary.out.txt` section 2 |

Real touch, tip against fix, over 16 screen and size combinations (7 screens, plus Settings opened straight over Takeoff, at 834x1112 and at 390x844): **a tap opens and a tap closes the strip with its toggle fully visible both times on 5 of 16 on the tip and on 15 of 16 on the fix.** The one that still does not: phone Settings opened after another screen (Checks), where the Settings panel is a full-width sheet over the whole lower area (z-index 30, `workspacePanels.css`); I left it (owner question 1). Opened straight over Takeoff, the same phone Settings leaves the strip tappable.

Cost, said plainly: (a) on tablet and phone the strip is now pinned over the bottom 45 px of the content; on Takeoff and Settings nothing interactive lay there at tablet width (`probe/bottom-content-before.json`), on phone Takeoff only the plan canvas; (b) on tablet Settings the closed toggle moves from x 320 to x 166 and an opened strip is 502 px wide, not 810, while the Settings panel is open; (c) at 440 px and under the two buttons are narrower (the Report label is cut with an ellipsis at 360 and 320 wide; its accessible name stays whole).

## What changed

Four code commits on `feature/fix-narrow-strip-1110`, each with its tests first (red, then green), then this proof. All in the sheet I created for F1 and in its registered suite.

| Commit | What | Files |
|---|---|---|
| 7a8dc0b27 F9, F10 | a new `@media (max-width: 940px)` block (the tablet bottom row's own breakpoint): `.workspace-rails .studio-main > .workspace-diagnostics { position: sticky; bottom: 0; z-index: 6 }`: the strip is pinned to the bottom of its column, always in view, and an opened strip grows upward | `src/studio/diagnosticsToggleClearance.css`, `src/studio/focusContrast.test.ts` |
| f8518322d F11 | `@media (max-width: 440px)`, closed strip only: both buttons `padding-inline: 6px` (was 12), the toggle's label gap 4px (was 8), and the Report button may shrink to an ellipsis (`flex: 0 1 auto; min-width: 0; display: block; overflow: hidden; text-overflow: ellipsis`) | same two files |
| 555a37753 F10 on Settings, z-index | `@media (min-width: 761px) and (max-width: 940px)`: while the Settings panel is open the strip is capped at the panel's left edge (the first version, `max-width: calc(100% - var(--right-menu-width, 400px) + 12px)`, is corrected in the next row); the pin's z-index 6 -> 12 (the plan toolbar is 10 and covered the strip's bottom 5 px on phone Takeoff; the Settings panel is 30, the assistant 80) | same two files |
| 0a95bf77a F10 on Settings, corrected | the Settings cap is now `max-width: calc(100vw - var(--right-menu-width, 400px) - 12px)`: the viewport minus the panel's own width variable minus the strip's 12 px left gutter. The first version assumed the column has 12 px of padding; opened straight over Takeoff it has none, the studio sets an inline `width: 810px; margin-left: 12px` on the strip, and the strip ended 24 px under the panel (found when I checked a width I had written from inference; `probe/settings-width-diag.out.txt`, `probe/strip-matched-rules.out.txt`). A `margin-right` was tried and does nothing against an inline width. Now the strip is [12..514] in both orders of visiting | same two files |

`git diff --shortstat cc04ba830 <branch before this proof> -- src`: 2 files, 2 files changed, 94 insertions(+), 1 deletion(-). `node scripts/who-lists.mjs` on both: no ticked row lists either (U-05 lists the test, unticked). NOT edited, as ordered: `WorkspaceDiagnostics.tsx` (U-14), `workspacePanels.css` (Z-13), `workspace-shell.css`, `supportReport.css`, `workflowNavigation.css`, `assistantPanel.css`, `assistantRail.css` (X-12). No new suite (`focusContrast.test.ts` is registered; its count is now 19), no package, nothing installed.

## Why it happened (the cause, measured)

`probe/strip-structure-before.json`, `strip-children-before.json`: on Takeoff and Settings the column `section.studio-main` is a flex column (945 px tall at 834x1112) whose first child, `div.workspace-central-content`, has `min-height: 100%` (the narrow-screen rule "a narrow screen scrolls one complete drawing workflow", `workspacePanels.css`) and so never shrinks; with the 45 px strip after it the column's content is 990 px in 945, and at tablet width the column is `overflow: hidden`, so the strip falls into the clipped part and cannot be scrolled to by touch. (At phone width the column scrolls, so the strip is at the very end of the page.) On Drawings the same child has `min-height: 0` and gives way. Opened (240 px), the strip then grows downward from where it was. Pinning it to the bottom with `position: sticky` is independent of how each screen sizes its content.

## The tests, test first

- F9 and F10: `tests/f10-red-before.tap.txt` is red (the narrow block did not exist), `tests/f10-green.tap.txt` is green, 15 of 15; the second test is a specificity and breakpoint guard that is green before and after by design.
- F11: `tests/f11-red-before.tap.txt` is red (3 tests), `tests/f11-green.tap.txt` 17 of 17.
- Settings width, first version: `tests/f10-settings-red-before.tap.txt` red (2), `tests/f10-settings-green.tap.txt` 19 of 19. Corrected version (viewport-based cap): `tests/settings-maxwidth2-red-before.tap.txt` is the new pin run against the committed first version on a temp copy (red), `tests/settings-maxwidth2-green.tap.txt` 19 of 19.
- z-index: the pin was first written at 6 and the touch run showed the plan toolbar (z-index 10) covering 5 px of the strip on phone Takeoff (`probe/toggle-cover.mjs`: 20 of 25 points); the pin was tightened to require 10 < z < 30 (`tests/zindex-red-before.tap.txt` is that pin run against a temp copy with z 6, red) and then the value was set to 12 (`tests/zindex-green.tap.txt`).
- **Breaks on purpose:** `breaks/run-breaks.mjs` mirrors the test and ten sheets into a temp folder and makes one change at a time (src untouched, hashes the same at the start and the end). **24 runs, all as expected** (`breaks/breaks.out.txt`): the control passes 19 of 19; the follow-up undone is caught by five tests; the pin (sticky back to relative, bottom 0 removed, z-index 6 and 30, the scope dropped, the breakpoint 900), the phone block (padding 12, ellipsis removed, no shrink, toggle padding 12, gap 8, scope dropped, breakpoint 400), the Settings block (the cap removed, a wrong variable, no 12px gutter, 100% instead of 100vw, a margin-right instead of the cap, a wrong lower bound) and two guards (the strip's own `position: relative` made more specific; the panel's width no longer the variable) are each caught by exactly the tests named for them; z-index 11 stays green (the same outcome another way).

## Real touch, tip against fix

`probe/strip-touch.mjs`: a context with `hasTouch` and `isMobile`, `page.touchscreen.tap` at the toggle's centre, NO scrolling (a person cannot scroll an `overflow: hidden` column, so a toggle outside the viewport is reported as unreachable, not scrolled to). Per screen: the closed toggle in the viewport?, points of 25 that hit it, a tap on it, the opened toggle's points and the element at its centre, a tap on that, the opened strip's bottom edge against the viewport. The "tip" state is the same page with the three new blocks cut out of the served `styles.css` module by route override (no file of `src/` touched; the run counts that the cut was served at both sizes). The full table is in `probe/summary.out.txt`; the rows that changed:

| Screen | tip | fix |
|---|---|---|
| 834x1112 Takeoff | closed toggle outside the viewport (0 of 25), a tap not possible; opened (by keyboard) toggle under the launcher (0 of 25), strip bottom 1307 of 1112, a tap does not close it | in view, 25 of 25, a tap opens; opened toggle 25 of 25, strip bottom 1112 of 1112, a tap closes |
| 834x1112 Settings (after other screens, and opened straight over Takeoff) | after other screens: opened toggle 5 of 25 under the Settings panel, a tap at its centre does not close it; over Takeoff: closed strip outside the viewport (as Takeoff), the opened toggle under the launcher | opened toggle 25 of 25 in both orders (the strip is [12..514]: it ends at the panel's left edge), a tap closes it |
| 390x844 Takeoff | closed toggle outside the viewport, a tap not possible; opened under the launcher, not closable by touch | in view 25 of 25, opens and closes by tap |
| 390x844 Drawings, Design, Visualise, Estimate, Checks | closed toggle 20 of 25 (15 px under the launcher), taps work | 25 of 25, taps work |
| the other five tablet screens | work | work (unchanged) |
| 390x844 Settings opened over Takeoff | closed strip outside the viewport | in view 25 of 25, opens and closes by tap |
| 390x844 Settings opened after another screen | strip under the Settings sheet (0 of 25) | unchanged (the sheet is by design; owner question 1) |

Opened (final-run files): `probe/strip-touch-tip/tablet-834x1112-takeoff-closed.png` (no strip at the bottom of the screen, the launcher on the right), `...-takeoff-opened.png` (only a clipped sliver of the tab row, "Develop..." cut by the launcher), `probe/strip-touch-fixed/tablet-834x1112-takeoff-closed.png` ("Report a problem" and "Diagnostics" at the bottom left, the launcher on the right) and `...-takeoff-opened.png` (the strip opened upward with its tabs and the Status panel, the toggle "Diagnostics" at the right end of the tab row, clear of the launcher).

## Ripple

The T-14 and palette journeys ran on 555a37753 (the first pass, before the Settings correction; neither visits Settings). The reach probe, the focus walk and the accessibility scan were re-run on the corrected 0a95bf77a (`chains/final-chain-2.log`) and the numbers below are from that pass.

- The toggle reach probe of the U-05 fix delivery (byte-identical copy), desktop keyboard and mouse, tablet keyboard and real touch: **desktop identical to the U-05 fix run** (Tab presses 25, 35, 28, 75, 24, 50, 16, 25 on the eight screens, 25 of 25, mouse click opens and closes); **tablet: a real tap opens and closes on all eight screens** (the U-05 fix run failed to close on Takeoff and Settings). `probe/f1-reach-fixed.out.txt`.
- The cited U-05 focus walk (`../2026-11-10-narrow-strip-fix-focus-walk`, byte-identical copy, run unchanged): **PASS**, both sizes, nine screens, 0 problems, the same stop counts as the U-05 fix run (Drawings 58 and 52, Takeoff > Measure 56 and 49...).
- The accessibility scan, normal and forced colors, on nine screens at two sizes: its summary is **line for line identical** to the U-05 fix delivery's (`probe/a11y-compare.out.txt`: 0 lines differ).
- The cited T-14 Choose-box journey at both sizes: **PASS, 6 scenario runs, 54 checks per size** (`../2026-11-10-narrow-strip-fix-ripple/browser/t14-batch-*.out.txt`), the same counts as before. The command palette journey (derived copy, header-bearing): **PASS, 5 checks per size**.
- Phone look at 390x844 is the touch run above (tip against fix, seven screens) plus the width sweep (`probe/strip-widths-final.out.txt`, 320 to 940 px).

## Gates

`gates.txt` (on the corrected commit 0a95bf77a; the first pass on 555a37753 read the same): tsc exit 0; the whole source suite 16 batches, 6433 tests, 6432 pass, 0 fail, 1 skipped (the 6 new tests found passing by exact name); planning suites 70 of 70; build exit 0. Not run: a browser against the production bundle (all runs are against the dev server: these are layout measurements, not focus-after-dialog checks, so the dev-server artefact of the U-02 analysis does not apply), the Q-02 smoke gate, any real device.

## Findings this work turned up (not fixed)

- **F12. Tablet Design: eight plan-canvas toolbar buttons lie in the bottom row, wholly covered.** On Design at 834x1112 the canvas's own toolbar (five icon buttons, "Snap ON", "Vectors", "Manual") reaches into the bottom 45 px row; every one of the eight reads 0 of 25 points visible (under the strip, the launcher or the status light; `probe/design-toolbar-cover-834x1112.json`). None reaches that row at 390x844. The same boxes were there on the tip (`probe/bottom-content-before.json`), so this is not caused by the pin. A touch user on tablet Design cannot reach Snap, Vectors or Manual.
- **Phone Settings, opened after another screen: the full-width Settings sheet covers the strip** (0 of 25), before and after; opened straight over Takeoff the strip is tappable (25 of 25). To reach Diagnostics the person closes Settings. By design as far as I can see; question 1.

## Owner questions (for Daniel; unnumbered, with my suggestion)

1. Phone Settings (390 px and under) is a full-width sheet over the strip. Leave it (close Settings to reach Diagnostics), or let the strip show above the sheet? Suggestion: leave it.
2. F12 (tablet Design toolbar under the bottom row): take it as its own small analysis and fix? Suggestion: yes, next; it is a real touch barrier (no Snap, Vectors or Manual on a tablet).
3. The strip is now pinned over the last 45 px of the content on tablet and phone (a drawer, as on Drawings). Acceptable? The alternative is to make the content shrink to make room, which touches `workspacePanels.css` (Z-13). Suggestion: accept.

## What this does not prove

A real tablet or phone (touch emulation only), the on-screen keyboard over the strip, scrolling behaviour with a finger on a real device, real forced colors, the production bundle in a browser, or any other width than the ones listed.

## What I opened, and what I did not

**Opened:** the four tablet Takeoff captures named above: the two opened ones again from the final pass; the two closed ones from the first pass, whose same-named files the second pass overwrote (not re-opened). **Not opened:** the four phone captures (`probe/strip-touch-tip` and `-fixed`, `390x844-takeoff-*`), the eight `probe/bottom-content-before` captures, and the ripple journeys' captures (deleted from the repository to keep it lean; filed in the screenshot library under `U/U-05/2026-11-10`, `T/T-14/...` and `U/U-02/...`, duplicates by checksum skipped). For those I rely on the result files and counts above.

## How the work went (said plainly)

- My first version of the pin used z-index 6; the real-touch run on phone Takeoff showed 20 of 25 points because the plan toolbar (10) covers the strip's bottom 5 px; I tightened the test first (it went red at 6) and then set 12.
- The first touch run showed tablet Settings still failing (the opened toggle sits partly under the Settings panel, z-index 30): the stacking list (`probe/settings-stack.out.txt`) said so, and the fix was a width limit, not a higher z-index (which would have covered the panel's own bottom 45 px).
- The older pin "one media block" had to change three times as blocks were added (now it names all four).
- **I had written "the opened strip is 502 px wide" for tablet Settings from arithmetic, not from a result file; checking it showed 526 px (24 px under the panel) when Settings opens over Takeoff.** The strip carries an inline width and margin set by the studio and the column's padding depends on the pane under Settings. The rule was changed (a margin-right first, which did nothing against the inline width; then a viewport-based max-width), its test written first, the breaks runner extended, and every job that visits tablet Settings re-run (`chains/chain-narrow-2.sh`, `chains/final-chain-2.log`).
- Only the T-14, palette and focus-walk journeys of this ripple lost their captures to the lean rule; their result files and the filed library copies remain.

## Pins, expiry and files

- Branch `feature/fix-narrow-strip-1110`: code commits 7a8dc0b27, f8518322d, 555a37753, 0a95bf77a on the wave 134 tip cc04ba830; this proof after them.
- Folders: this one (`tests/`, `breaks/`, `probe/`, `chains/`, `gates.txt`, `expiry.txt`) and the byte-identical copies `../2026-11-10-narrow-strip-fix-{focus-walk,a11y,ripple,ripple-header}` (about 1.7 MB in all). `chains/chain-narrow.sh` is every ripple browser job, one at a time (first pass, on 555a37753); `chains/chain-narrow-2.sh` re-runs every job that visits tablet Settings on the corrected 0a95bf77a; `chains/chain-narrow-gates.sh` the gates.

## Expiry

Run on the merged committed tip 76ec697f5 (after the merge of the wave 135 tip, which adds the whole-product claim guard; it passes here): **25 of 25 verified rows and 75 of 75 ticked rows current, none expired** (`expiry.txt`, with the raw output).
