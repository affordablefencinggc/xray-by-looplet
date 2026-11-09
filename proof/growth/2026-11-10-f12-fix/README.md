# F12 fix: the plan toolbar on Design stays above the strip on portrait tablets (2026-11-10)

Source change plus proof. Nothing here ticks a row. Jev review is pending and nothing here is an approval. No production, native or hardware claim: every browser run is headless Chromium (touch emulation at tablet and phone sizes) against my own DEV server on port 8127 with a synthetic 240 x 120 SVG drawing. I did NOT serve the production preview for these layout runs (the rule is a plain media query with no focus or dialog involved, so the dev-server artefact of the U-02 analysis does not apply, but it is not run on the preview and I say so).

Chief GO (2026-11-10) after the F12 analysis (`../2026-11-10-f12-analysis/README.md`): a NEW sheet imported from styles.css, scoped to the Design pane, the plan preview fits the room instead of pushing the toolbar below its column's edge; test first; narrow condition so that desktop and landscape stay exactly as on the tip; plan at least 200 px at every size measured; say what happens at 1280x800; the 1155 figure's ground written in the sheet and held by a pin; calibrated state read at 768x1024 and 834x1112 too.

## What changed

Tip 79446a829 (wave 144), branch `feature/fix-f12-toolbar-reach-1110`. Source: **3 files, +68 lines, no file edited that a ticked row lists, Studio.tsx not touched, no new suite, nothing installed.**

| Commit | What |
|---|---|
| 84bee735a | four pins in the registered `focusContrast.test.ts`, red before the sheet existed (3 of the 4 failed: the import, the rule and the ground; the fourth, that the two tip rules are still there and the rule will be stronger than them, passes before the sheet exists by design) |
| 6d13d2c34 | the new sheet `src/studio/planToolbarReach.css`, imported from `src/styles.css`; pins green |
| 7426e00fa | the 1155 pin reads the sheet's COMMENT (the media condition also holds the number, so the first version of the pin could not go red when the comment was deleted); adds the strip row to the ground |

The rule (one media block, one rule):

```
@media (orientation: portrait) and (min-width: 761px) and (max-height: 1155px) {
  .workspace-rails[data-pane="sketch"] .workspace-central-content > .measure-document-preview { flex: 1 1 0; flex-shrink: 1; min-height: 240px; }
}
```

The preview takes the room the scrolling column has left (and may shrink to 240 px) instead of keeping `clamp(360px, 66vh, 640px)` with `flex-shrink: 0`, so the toolbar anchored 5 px above its bottom edge stays above the strip. `who-lists`: `planToolbarReach.css` (new) and `styles.css` are named by no row; `focusContrast.test.ts` by the unticked U-05 only.

**Why this condition, from my own size matrix (below):** "portrait" is what separates the covered tablet sizes from the landscape and desktop windows (where the plan would shrink to 227 px at 1280x800 uncalibrated, so they are left alone until the banners are shortened); "min-width 761px" keeps the phone band (760 and under) exactly as it was; "max-height 1155px" is derived, not chosen: the toolbar's bottom lies at about 1111 px with the two uncalibrated banners (120 px) and clears the 45 px strip row only from a window 1156 px tall (820x1180 clear on the tip, 834x1112 not). At 834x1155 the toolbar's bottom edge overlaps the strip by 1 px, which the 5 x 5 grid of points cannot see (the tip reads 8 of 8 there); the rule is on at 1155 and off at 1156, as the matrix shows. A width-only rule at 940 px would have missed 941x1100; width and aspect cannot separate 834x1112 from 768x1024 (the same ratio), and 768x1024 was below the fold on the tip, not clear (my correction to the premise, accepted by the chief). The 1155 is a consequence of today's banner stack: the pin goes red when a banner is merged or added (owner question 244), to be re-derived.

## The size matrix (`browser/toolbar-reach-*.json`, `browser/compare-f12.mjs`; 23 window sizes, uncalibrated and calibrated, fix against the SAME server with the sheet cut out by route override: the tip's behaviour)

Expectations, in `browser/compare-f12.mjs`, were written while the matrix runs were in progress and before I read any result: E1 inside the rule, uncalibrated: all eight buttons 25 of 25 and the plan at least 200 px; E3 the same calibrated; E4 outside the rule every measurement identical to the tip (toolbar, preview, strip, launcher, the eight boxes and their grids); E5 where the window is a touch window, a real tap on Zoom in and on Snap works and is undone. **Result: no failures, uncalibrated or calibrated** (`browser/compare-uncal.out.txt`, `browser/compare-cal.out.txt`). The cut-sheet runs were served rewritten once per size (counted; a run that rewrote nothing refuses to call itself the tip).

Uncalibrated drawing (just opened), the cases that change (reach is "N of 8 buttons fully reachable at rest"):

| Size | Tip | Fix | Plan height tip to fix |
|---|---|---|---|
| 834x1112 | 0 of 8 (covered) | 8 of 8 | 612 to 527 px |
| 940x1100 and 941x1100 | 0 of 8 (covered) | 8 of 8 | 612 to 527 px |
| 810x1080 | 0 of 8 (covered) | 8 of 8 | 612 to 495 px |
| 834x1150 | 0 of 8 (covered) | 8 of 8 | 612 to 565 px |
| 768x1024 | 0 of 8 (below the fold) | 8 of 8 | 612 to 427 px |
| 761x1000 | 0 of 8 (below the fold) | 8 of 8 | 612 to 403 px |
| 780x900 | 0 of 8 (below the fold) | 8 of 8 | 566 to 303 px |
| 800x850 | 0 of 8 (below the fold) | 8 of 8 | 533 to 253 px |
| 800x800 | 0 of 8 (below the fold) | 8 of 8 | 500 to **212 px (the smallest plan in the matrix)** |
| 834x1155 | 8 of 8 (1 px overlap the grid cannot see) | 8 of 8 | 612 to 570 px |

Uncalibrated, **unchanged exactly as on the tip** (E4, every measurement identical): 390x844 and 600x900 (0 of 8, still below the fold), 744x1133 and 760x1000 (phone band by width, 8 of 8 already), 800x1280, 820x1180, 834x1156, 834x1194, 912x1368, 1024x1366 (8 of 8 already, tall windows), and every landscape or desktop size: 1024x768, 1112x834, 1180x820, **1280x800 (plan 500 px, toolbar at y 957 of 800, 0 of 8, identical)**, 1440x900.

Calibrated drawing (the banners gone): every portrait size reads 8 of 8 on the tip already. Inside the rule the fix still changes the plan's height wherever the room is the limit, **and I name that as a cost**: 768x1024 612 to 571 px; 761x1000 612 to 547; 780x900 566 to 447; 800x850 533 to 397; 800x800 500 to 347; and unchanged where there was room: 810x1080 627, 834x1112 659, 834x1150 697, 834x1155 702, 940x1100 647 (the `flex: 1 1 0` takes the room that is left, it does not add any). Outside the rule identical again.

Real taps (E5, the 11 sizes inside the rule with an uncalibrated drawing; all are touch windows): Zoom in changed the readout (100% to 125%) and Snap flipped (Snap ON to OFF), both undone, with no assistant or strip opened. The same taps on the tip's covered sizes opened the strip (Zoom in) and the assistant (Snap), the analysis's R1 finding.

**Still open, as ordered:** the phone with an uncalibrated drawing (390x844 and 600x900: the toolbar is below the fold, 0 of 8; calibrated it is 8 of 8 on the tip and unchanged); landscape and desktop heights (below the fold in both states: a decision for after the banners are shortened); zoom by touch (no pinch, no plan keys); the two uncalibrated banners themselves (Studio.tsx batch).

## First test, red before green

`tests/f12-red-before.tap.txt`: 23 tests, 20 pass, 3 fail (the import pin, the rule pin, the ground pin) before the sheet existed. `tests/f12-green.tap.txt`: 23 of 23. The four F12 pins: styles.css imports the sheet before any rule; one media block exactly equal to the portrait-tablet condition, one rule scoped to the sketch pane's plan preview as a direct child of the scrolling column, `flex: 1 1 0`, `flex-shrink: 1`, a floor between 200 and 240 px; the rule is stronger than the two tip rules it replaces (`.workspace-rails .measure-document-preview { flex-shrink: 0; }` and the 66vh minimum height, both still present); the 1155 ground (two banners that are the next integrity notices in Studio.tsx and nothing around them, the toolbar's 5 px offset, the 45 px strip row, and the sheet's comment naming 1155, the two uncalibrated banners, 120 px and the strip row).

## Breaks on purpose

**Source pins** (`breaks/run-breaks.mjs`, mirror in a hidden folder inside the repository, src untouched, hashes the same at the start and the end): **20 runs, all as expected** (`breaks/breaks.out.txt`): the control passes 4 of 4; the sheet missing, the import missing, the orientation dropped, max-height 1200, min-width dropped, the wrong pane, shrink 0, floor 360, floor 150, `flex: 1`, the tip's two replaced rules changed, a banner restructured, a third banner added, the toolbar offset 8 px, the strip row 52 px, the comment losing 1155 or the banners: each turns exactly the pins named for it red; rewording the sheet's closing sentence stays green. One expectation was wrong the first time (the wrong pane turns only the rule pin red; the specificity pin does not move, a different pane name has the same specificity); corrected, the run is in the file.

**Browser breaks** (route override: the sheet cut out, a broken variant appended; `browser/variants/`, `browser/compare-break-*.out.txt`, `chains/chain-breaks.log`), judged against the tip-state matrix:

| Break | Result |
|---|---|
| floor 360 px | caught: 800x850 and 800x800 read 0 of 8 (the plan cannot shrink enough, the toolbar is below the fold again) |
| wrong pane | caught: 834x1112, 800x850 and 800x800 read 0 of 8 |
| orientation dropped | caught: 1024x768 and 1280x800 differ from the tip |
| max-height 1200 | caught: 820x1180 differs from the tip |
| min-width dropped | caught: 760x1000 differs from the tip |
| **shrink 0** | **NOT caught by the browser, and I say so**: with a flex basis of 0 the preview fills the room by growing and never needs to shrink, so `flex-shrink: 0` gives byte-identical boxes to the fix at all seven sizes tried (plan 527, 253, 212, 612, 361, 479, 500). It is the same outcome another way. The source pin asks for `flex-shrink: 1` and does catch it; the pin is stricter than the behaviour, and the `flex-shrink: 1` is redundant but harmless (it is the chief's candidate A as written). |

## Ripple (the committed fix tree, dev server; harnesses byte-identical copies, in `../2026-11-10-f12-fix-ripple/`)

| Journey | Result |
|---|---|
| D-02 rename (cited, wave 32 copy; it presses Design > Source annotations) | "D-02 acceptance passed at desktop-1280x800 and tablet-834x1112" |
| T-14 Choose box (cited) | PASS at desktop and tablet: 6 scenario runs, 54 checks per size, 17 captures |
| U-05 keyboard-only | 24 of 24 steps per size; **174 and 162 Tab presses, the same as before** (nothing in the tab order moved) |
| 390x844 look (look only, touch emulation) | done on the uncalibrated drawing: the toolbar is below the fold, as on the tip (still open); the calibrated 390 reading is 8 of 8 (measurement), its capture not opened |

All four ran. Not run: the Q-02 smoke gate (90 screens), the production preview for the layout runs, a real tablet.

## Gates

`gates.txt`, run by `chains/chain-f12fix-gates.sh` on the committed fix tree (src identical to the delivered source): tsc exit 0; the whole source suite 6461 tests, 6460 pass, 0 fail, 1 skipped (the four F12 test names found passing by exact name); planning suites 70 of 70; build exit 0; `git status` of src and scripts clean afterwards, `.vercel` removed. Then the wave 148 tip was merged (layout-neutral: secretBoundary, BCF and LandXML exchange only) and `expiry.txt` records proof-expiry on the committed merged tree: 25 of 25 verified rows and 75 of 75 ticked rows current, none expired; `focusContrast.test.ts` 23 of 23 again on the merged tree. Not run: the Q-02 smoke gate.

## What this does not prove

A real tablet or a real calibrated plan (synthetic 240 x 120 SVG, a 4 m two-point scale); a multi-page source (the page buttons were disabled); the production bundle in a real browser; windows between the sizes measured (the matrix has 23, with the boundaries 760/761 and 1155/1156 each side); a visible scrollbar on a real desktop; and any state that changes the height above the plan (saved views opened, a third banner): the pin goes red for the banners it can see, not for every such state.

## What I opened, and what I did not

Opened (final-run files): `browser/toolbar-reach-shots-fix-uncal/834x1112-design.png` (toolbar whole above the strip, Snap ON, Vectors and Manual visible), `.../800x850-design.png` (toolbar whole; the plan 253 px, the 240 x 120 sheet cut off at 100%: the cost), `.../1280x800-design.png` (unchanged: plan runs off the bottom, no toolbar), `.../390x844-design.png` (phone look: no toolbar, the plan under the strip, still open), `browser/toolbar-reach-shots-fix-cal/768x1024-design.png` (calibrated: toolbar whole). **Not opened:** the other five fix captures, the three tip-state captures (`shots-tip-uncal`: 834x1112, 768x1024, 800x850; their readings are in the JSON), the 42 captures of the D-02 and T-14 runs (10 were new and are filed under D/D-02 in the library, 32 were byte-identical to captures already in it; all deleted from the repository; I rely on the pass lines). Captures at 1280x800, 834x1112 and the phone look 390x844 plus the size-matrix sizes.

## How the work went (said plainly)

- The first version of the ground pin counted every `integrity-notice` div in Studio.tsx (four, not two) and failed on a correct tree; it now reads the two banners as the run of rows that must be exactly two.
- The first 1155 pin read the media condition, which also holds the number, so deleting the sheet's comment could not turn it red; the tightened pin reads comments only (commit 7426e00fa), and two of the break runs show it.
- My break runner's wrong-pane expectation was wrong; the shrink-0 browser break was not caught (above); both said above.
- A script patch of the harness lost the backslashes in two regular expressions (the known trap); I fixed them with the Edit tool before the first run that used them.
- No written predictions this time, only the chief's list of requirements and the compare script's expectations (written during the matrix runs, before reading any result).
- Three chains ran one browser job at a time (matrix, breaks, ripple); the dev server was started and stopped by identity check (processes 22124, 7384, 28720); `.vercel` is removed after the build.

## Files

`README.md`, `tests/` (red and green), `breaks/` (runner, out, result), `browser/` (`toolbar-reach.mjs`, `compare-f12.mjs`, `variants/`, the result `.json` and `.out.txt` of every run, five captures), `chains/` (the four chain scripts and their logs), `gates.txt`, `expiry.txt`; `../2026-11-10-f12-fix-ripple/` (the cited D-02, T-14 and keyboard-only harnesses, unchanged, with their results). About 2 MB in all.
