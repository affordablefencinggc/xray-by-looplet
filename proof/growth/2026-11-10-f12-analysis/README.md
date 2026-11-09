# F12 analysis: the plan canvas toolbar on Design (2026-11-10)

Proof only. Nothing under src is edited; the one candidate (A) was tried by a route-served style sheet and is not committed anywhere. No row is ticked or changed. Jev review is pending and nothing here is an approval. No production, native or hardware claim: every run is headless Chromium (touch emulation for tablet and phone) against my own dev server on port 8127 with a synthetic 240 x 120 SVG drawing, on the integration tip ddad18713 (wave 138, which contains my U-02 fixes and the wave 136 strip pin).

Chief's order (after wave 136): F12 as its own small analysis, tablet Design: which eight toolbar buttons are covered, by what, what a touch user can and cannot do today, which files a fix would touch and which ticked rows list them, the first test; no fix before his GO.

## Verdict in one screen

The finding as written in the narrow-width README ("eight buttons wholly covered by the strip, the launcher and the status light; a touch user cannot reach Snap, Vectors or Manual") is **true at one moment and incomplete**. Four corrections:

1. **The eight are the WHOLE toolbar** (`div.canvas-toolbar` in IsoCanvas.tsx): Previous page, Next page, Zoom out, Zoom in, Reset view, Snap, Vectors, Manual. So at that moment a touch user cannot page, zoom, reset, snap or switch either layer.
2. **The cause is not the strip lying on top of the toolbar.** The toolbar is `position: absolute; bottom: 5px` (workspacePanels.css) inside the plan preview, and the preview's minimum height is `clamp(360px, 66vh, 640px)` (styles.css) with `flex-shrink: 0` (workspacePanels.css), whatever room the column has left. On Design (Sketch & redesign > Source annotations) the banners above the plan take 300 px, so the preview is taller than the visible part of its scrolling column (`.workspace-central-content`, overflow auto). The column's visible edge is the strip's top edge, so the toolbar lies below that edge: clipped by its own scroller, and the strip, the launcher and the status light are simply what sits at that spot. **The wave 136 pin did not cause it**: with the pin rule cut out the same four sizes read the same (section "Before the pin").
3. **It depends on the drawing's state and on the window's height, not on tablet width alone.** The two banners ("Calibrate this source before drawing", "Sketching paused") exist only while the drawing is not calibrated. With a locked scale the same 834x1112 tablet reads 8 of 8 reachable at rest. And at landscape and desktop heights (1024x768 and up to 1440x900) the toolbar lies BELOW THE FOLD in both states (not covered, simply out of the viewport).
4. **A touch user is not locked out.** A swipe that starts on the heading or banner area scrolls the column by 85 px and all eight read 25 of 25 (captured). A swipe that starts on the plan canvas or on the strip scrolls nothing. Nothing at rest hints that the toolbar is there (a 6 px sliver of its top edge shows above the strip at 834x1112). The three toggles also exist in Settings > Measurement as checkboxes, reachable by tap, and the toolbar's Snap label follows them. Page, zoom and reset have no other route on a touch screen (no pinch, no key).

## What is covered, at which sizes, by what (`probe/summary.out.txt`, from `toolbar-reach-*.json`)

Design, tip, one source sheet, at rest, 5 x 5 grid of points over each of the eight buttons (`gridOf25`; `gridInViewport` 0 means the box is outside the viewport):

| Size | Drawing not calibrated (just opened) | Drawing calibrated |
|---|---|---|
| 390x844 phone | below the fold (toolbar y 973 of 844) | clear 8 of 8 (two-row toolbar, y 660) |
| 600x900 | below the fold | clear |
| 768x1024 | below the fold (y 1073 of 1024) | clear |
| 820x1180 | clear | clear |
| **834x1112 tablet** | **covered, 0 of 8 (y 1067 to 1111, the strip's row)** | clear (y 977) |
| 912x1368 | clear | clear |
| 940x1100 and 941x1100 | covered, 0 of 8 | clear |
| 1024x768, 1112x834, 1180x820 (landscape tablets) | below the fold | below the fold |
| 1280x800 and 1440x900 desktop | below the fold (y 957 of 800 and 1023 of 900) | below the fold (y 837, 903) |

What is at the centre of each button at 834x1112 uncalibrated (`elementsFromPoint`, first hit): Previous and Next page: the strip bar; Zoom out and Zoom in: the strip's Diagnostics toggle; Reset view: the strip's text (STRONG) over the launcher; Snap: the assistant status light; Vectors and Manual: the Live assistant launcher. The strip is 45 px at y 1067, the launcher 417 px wide from x 417, the toolbar at y 1061 with buttons 44 px tall at y 1067. The positioned parent (the plan preview) is [12,510,810,612]: its bottom edge, 1122, is 10 px below the viewport.

Other screens that carry the same toolbar, at rest, tip: Takeoff (834x1112 clear; 1280x800 below the fold, in both states; its scroller is `measure-main-column`, 1577 px tall in a 588 px column), Estimate side panel (clear at 1280x800). Drawings, Design > Architectural workspace, Visualise, Checks and Settings carry no such toolbar.

## Before the pin (P4 of the predictions)

`probe/toolbar-reach-pre-pin.json`: the wave 136 rule (`.workspace-diagnostics { position: sticky; bottom: 0; z-index: 12 }`) cut out of the served styles.css by route override (rewrite served once per size; the first attempt matched nothing and the probe refused to call itself a pre-pin run, see "How the work went"): 768x1024 below the fold, 820x1180 clear, 834x1112 covered 0 of 8, 940x1100 covered 0 of 8 - the same as the tip. On Design the strip was already in flow at the bottom of the column, so the pin changes nothing there.

## What a touch user can and cannot do on tablet Design today (`probe/touch-routes-tip.json`, 834x1112, uncalibrated)

| Route | Result |
|---|---|
| R1 a real tap at the centre of each of the eight | none changes the toolbar's own state; Previous page, Next page, Zoom out and Zoom in open the diagnostics strip (the strip's bar or toggle is under the finger); Reset view, Snap, Vectors and Manual open the Live assistant (launcher, its status light or its text is under the finger). Each tap also opens something the person did not ask for |
| R2 a real touch drag (Input.dispatchTouchEvent, 12 steps) | from the heading area (420,400 up 250): the column scrolls 85 px, the toolbar moves, **8 of 8 reachable**; from the plan canvas (420,900): nothing scrolls, 0 of 8; from the strip: nothing, 0 of 8 |
| R3 a two-finger spread over the plan | zoom readout 100% to 100%: no pinch zoom (the code has wheel handlers only) |
| R4 keys | S toggles snap (Snap ON to OFF, restored); V, plus, minus, 0 do nothing on the plan; M opens Takeoff (it is the Measure pane key, not the Manual layer). A real Tab walk reaches the six enabled buttons (Zoom out, Zoom in, Reset, Snap, Vectors, Manual; the two page buttons are disabled with one sheet) after 17 presses from the page start, in that order, each 25 of 25 once focused: the browser scrolls the column to the focused button |
| R5 the command list | "snap" finds Takeoff: Measure (my U-02 keyword, not the Design toggle); "vectors", "manual", "zoom", "reset view", "layer" find nothing; "page" finds the sheet entries (so changing sheet has a route) |
| R6 Settings > Measurement | Snap to vectors, Show source vectors, Show manual markups: each label 25 of 25 reachable by tap; two taps on Snap to vectors turned the toolbar's label Snap ON, OFF, ON |

So on a tablet with no keyboard and no mouse: Snap, Vectors and Manual have a route (Settings, or a scroll from the heading); Page has one (command list sheet entries); **Zoom out, Zoom in and Reset view have none while the toolbar is hidden**, and none at all by pinch or key even when it is visible: only the toolbar's three buttons. The desktop mouse wheel over the plan zooms (100% to 83% to 68% in the probe) instead of scrolling the column.

## Desktop (1280x800, `probe/desktop-scroll-*.json`)

The toolbar is 957 (uncalibrated) or 837 (calibrated) px from the top of an 800 px window: out of view at rest. A real mouse wheel over the heading part of the column scrolls it (273 px uncalibrated, 153 px calibrated) and all eight read 25 of 25 (captured, `desktop-scroll-calibrated/design-after-wheel-heading.png`); a wheel over the plan zooms it and does not scroll. Takeoff behaves the same through `measure-main-column`. The CSS scrollbar width is auto (the app does not hide it); **whether a scrollbar is visible was not measured**: headless Chromium here hides scrollbars (0 px), so the cue a person has on a real desktop is not known from this run.

## Files a fix would touch, and who lists them (`node scripts/who-lists.mjs`)

The chief's two named files are not involved: `architect.css` (named by R-02 and X-07 ticked; U-05 and U-06 unticked) and `ArchitectWorkspace.tsx` (C-03, C-04, C-05, C-06, C-07, C-09, C-14, I-10, R-03, T-07, T-12 ticked) belong to the Architectural workspace sub-screen, which has no such toolbar. The toolbar and its layout live in:

| File | Named by (ticked: expires) | Verdict |
|---|---|---|
| src/studio/IsoCanvas.tsx (the toolbar's markup, 1592-1690) | T-10 | do not edit |
| src/studio/workspacePanels.css (`.workbench .canvas-toolbar`, line 1279; `.measure-document-preview { flex-shrink: 0 }`, line 168) | Z-13 | do not edit |
| src/styles.css (`.measure-document-preview { min-height: clamp(...) }`, line 196; the phone and tablet toolbar rules, 888 to 990) | none ticked (U-05, U-06 unticked) | free; the new sheet's import line goes here, as for the U-05 sheets |
| src/studio/SourceDrawingRegister.tsx, Studio.tsx (the banners above the plan) | not checked for this finding; Studio.tsx is held for the later batch | not touched by candidate A |

A fix by a NEW style sheet imported from styles.css (as `diagnosticsToggleClearance.css` was) touches no file a ticked row lists, so nothing expires. Journeys that visit this screen would need a ripple run, because the plan gets shorter: the D-02 reproofs and the U-09 and U-05 contrast harnesses press "Source annotations" (found by search, not run).

## Candidate A, tried by route override (not committed; `probe/candidate-preview-fit.css`)

```
.workspace-rails[data-pane="sketch"] .workspace-central-content > .measure-document-preview { flex: 1 1 0; flex-shrink: 1; min-height: 240px; }
```

The preview fills the room the banners leave instead of keeping a 66vh minimum; the toolbar, anchored to its bottom, then sits above the strip. Result (stylesheet served and counted once per size; `toolbar-reach-candA-*.json`):

| Size | Uncalibrated: tip plan height to candidate, reach | Calibrated: tip to candidate, reach |
|---|---|---|
| 834x1112 | 612 to 527 px, 0 of 8 to 8 of 8 | 659 to 659 (unchanged), 8 of 8 |
| 768x1024 | 612 to 427, below the fold to 8 of 8 | 612 to 571, 8 of 8 |
| 940x1100 | 612 to 527, 0 of 8 to 8 of 8 | 647 to 647, 8 of 8 |
| 1024x768 | 479 to 212, below the fold to 8 of 8 | 479 to 315, below the fold to 8 of 8 |
| 1280x800 | 500 to 227, below the fold to 8 of 8 | 500 to 347, below the fold to 8 of 8 |
| 1440x900 | 566 to 327, below the fold to 8 of 8 | 566 to 447, below the fold to 8 of 8 |
| 390x844 phone | 350 to 170, below the fold to still not reachable (toolbar y 793 in the strip's row) | 350 to 204, 8 of 8 (it already was) |

**The cost, said plainly:** the plan gets much shorter wherever the viewport is short: 227 px at 1280x800 uncalibrated (347 calibrated, 500 now), 212 px at 1024x768. The zoom is not refitted: the captured 1280x800 shows the 240 x 120 sheet cut off at 100%. Candidate A does not fix the phone with an uncalibrated drawing. The unchanged cases (834x1112 calibrated and up) show it moves nothing where there was room. The other lever is the 120 px of banners above the plan while the drawing is uncalibrated (one banner instead of two would give the plan 60 px back without shrinking it); that is Studio.tsx or SourceDrawingRegister.tsx territory and is not tried.

## The first test (for the GO)

1. A source pin in the existing registered suite `focusContrast.test.ts` (or a new suite, which the chief registers): the sheet exists and is imported in styles.css; its rule is scoped to `[data-pane="sketch"]`; it sets `flex-shrink: 1` and a `min-height` at or under 240 px; the two tip rules it overrides are still in workspacePanels.css (line 168) and styles.css (line 196), so a later edit of either shows up. Red now (no sheet).
2. The journey `probe/toolbar-reach.mjs` as the harness (real taps on tablet), asserting 8 of 8 `gridOf25 = 25` at 834x1112 uncalibrated, 940x1100 uncalibrated, and every size with a calibrated drawing, and a plan height of at least 200 px: red on the tip (0 of 8 at 834x1112 uncalibrated), green with the sheet (8 of 8, numbers above). Break runs by route override: shrink off (back to flex-shrink 0), min-height 360, the selector scoped to the wrong pane: each must go red.
3. Ripple: the D-02 journey on Source annotations, T-14, the keyboard-only journey (it opens Design), and a look at 390x844.

## Predictions, scored (`predictions.md`, committed before any measurement)

| | Prediction | Outcome |
|---|---|---|
| P1 | the eight are the whole toolbar, all covered | confirmed (whole toolbar; covered only in the uncalibrated state at 834x1112 and a few neighbours) |
| P2 | absolute bottom 5px in the plan preview whose bottom edge is the column's end, with the pinned strip on it | partly wrong: the preview is TALLER than the column (66vh minimum), the column is the scroller that clips it, and the strip is in flow below the column, not on top |
| P3 | the covering elements | confirmed (strip bar, strip toggle and text, status light, launcher) |
| P4 | before the pin only Snap, Vectors and Manual were covered | WRONG: identical before the pin |
| P5 | no ancestor can scroll, so a swipe cannot help | WRONG: the column scrolls 85 px by a swipe from the heading area (not from the plan) |
| P6 | S has a key, Vectors and Manual have none, no command, no pinch | confirmed; added: Settings > Measurement has all three, M is the Measure pane |
| P7 | needs 940 px or less; clear at 1024x768, 1112x834 and 1280x800 | WRONG on both halves: the covered state is 834x1112 and neighbours (820x1180 is clear), and 1024 and up are below the fold, not clear |
| P8 | Takeoff not covered at 834x1112 | confirmed at tablet; at 1280x800 it is below the fold |
| P9 | a new sheet raising the toolbar clears all eight | changed: a bottom offset was not tried; a shrinking preview (candidate A) clears them at the cost of plan height |

## Owner questions (for Daniel; unnumbered, with my suggestion)

1. The plan can be kept tall (and the toolbar reached by scrolling from the heading, as today) or made to fit the room so the toolbar is always in view (candidate A: 347 px tall at 1280x800 with a locked scale, 227 with none). Which? Suggestion: fit the room on tablet portrait and phone widths only (940 px and under), where the toolbar is a touch need; leave desktop heights alone until the banner stack is shortened.
2. Shorten the two banners shown while a drawing is not calibrated into one row? Suggestion: yes, in the Studio.tsx batch; it gives back 60 px on every size.
3. Zoom has no touch route (no pinch, no key on the 2D plan). Add pinch zoom and plus, minus and 0 keys? Suggestion: a separate row of work; the toolbar remains the only route until then.

## What this does not prove

A real tablet, a real touch scroll (the drags are protocol touch events in headless Chromium; Input.synthesizeScrollGesture and Input.synthesizePinchGesture did not move this page at all and were dropped, see below), a visible scrollbar on a real desktop, a real calibrated plan (a synthetic one-rectangle SVG with a 4 m two-point scale), a multi-page source (the page buttons were disabled), the production bundle (these are layout measurements on the dev server; the focus-after-dialog artefact of the U-02 analysis does not apply), the cited journeys against candidate A, and any other app state that changes the height above the plan (saved views opened, a different banner).

## What I opened, and what I did not

Opened: `probe/toolbar-reach-tip-screens/834x1112-design.png` (a 6 px sliver of the toolbar above the strip, the preview running under it), `.../1280x800-design.png` (the plan running off the bottom, no toolbar), `probe/touch-routes-tip/834x1112-design-after-swipe-from-heading.png` (toolbar whole above the strip, all eight showing), `probe/toolbar-reach-calibrated/834x1112-design.png` (calibrated: toolbar visible at rest), `probe/toolbar-reach-candA-shot/834x1112-design.png` and `.../1280x800-design.png` (candidate A: toolbar visible; at 1280x800 the 240 x 120 sheet is cut off at 100%), `probe/desktop-scroll-calibrated/design-after-wheel-heading.png` (desktop after a wheel: toolbar whole, 91%), the two phone looks `probe/toolbar-reach-phone-uncal/390x844-design.png` (toolbar below the fold, the plan cut by the strip) and `...-phone-cal/390x844-design.png` (calibrated: toolbar visible, two rows). **Not opened:** the other 34 captures (the other screens at both sizes, the other desktop-scroll captures, the touch before-swipe capture, the desktop uncalibrated captures); they are filed in the screenshot library under U/U-06/2026-11-10 (`f12-*`) and deleted from the repository; for them I rely on the result files. All captures were taken at 1280x800, 834x1112 or the phone look 390x844 (look only, touch emulation, nothing saved).

## How the work went (said plainly)

- My first reading of the earlier probe (F12 in the narrow-width README) named a mechanism I had never measured; five of the nine predictions above were wrong, partly wrong or changed. The corrected cause was found by reading the box chain (the plan preview's bottom edge is below the column's scroller), and the grid now reports points outside the viewport separately (`gridInViewport`) so that "below the fold" and "covered" are not both shown as 0 of 25.
- The pre-pin run was first refused by my own safeguard (the pin rule is reformatted in the served module as a multi-line rule, so a one-line match found nothing); fixed with the exact served text, run again, rewrites counted once per size.
- Calibration through the probe failed twice at tablet (Lock scale stayed disabled): the plan had scrolled off the top of the window when the distance field took focus, so the two points were tapped off-screen; scrolling the plan into view first, then tapping (touch) or clicking (desktop), fixed it. A regex line written by a node heredoc broke on its newlines (the known trap) and was replaced with a plain check.
- The touch scroll gesture and the pinch gesture of the protocol did not move the page; real touch events (touchStart, twelve touchMove steps, touchEnd) did, so the two earlier "swipe does nothing" lines of the first run were my method, not the app, and were re-run. The first R4 run also pressed M among its keys (M opens Takeoff) and its Tab walk read differently from the second run's; the second run (M last, then back to Design, scroll reset) is the one reported.
- Zoom levels carry over between my probe steps (a wheel on Design left Takeoff at 83% for the next step); it is synthetic data and was not restored.

## Files

`predictions.md` (before anything was measured), `probe/` (`toolbar-reach.mjs`, `touch-routes.mjs`, `desktop-scroll.mjs`, `summarise-f12.mjs` and its `summary.out.txt`, `candidate-preview-fit.css`, the result `.json` and `.out.txt` of every run, nine captures), `chains/chain-reach.sh` and its log, and `chains/commands-run-by-hand.txt` (the other runs). The dev server (port 8127) was started and stopped by identity check (processes 67148, 95560, 92716). About 1.3 MB.
