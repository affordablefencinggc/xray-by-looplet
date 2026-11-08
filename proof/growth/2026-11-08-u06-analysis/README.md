# U-06 analysis (2026-11-08): "Touch and small-screen field use: Critical actions remain reachable without horizontal clipping", read clause by clause against the tip

Proof only, new folders only. No file under `src/` was edited. U-06 stays **partial**; nothing here ticks it or edits the register. Jev review is still pending and nothing here is an approval.
Pin: integration tip `b4b4a1700` (wave 121), branch `feature/proof-u06-analysis-1108`, not pushed. Run on 2026-11-08, one browser job at a time on my own dev server (port 8127, stopped afterwards by an identity-checked script). First of the four UX-lane rows the chief ordered in wave 121 (U-06, U-05, U-02, Q-07).

The chief's order: analysis first, proof only; the cited journey run unchanged first and searched for moved words; probes on the real code; a verdict clause by clause; owner questions unnumbered; a source fix needs the chief's GO with its files, the ticked rows that list them and its first test. For this row: the phone look 390x844 is look-only because the multi-view-audit device frame cannot host the app headless, so clipping is measured with real viewports (Chromium with `isMobile`, touch, device scale factor 2) and `document.scrollWidth` and element boxes, and what that does not prove is said below. I did not touch the files wk-b12 holds on the board (`TakeoffItemsView.tsx`, `units.ts`, `onboardingDismiss.ts` and the others).

## Verdict in one screen

The row's sentence, and the proof behind it, were true on 2026-10-27 at the two sizes the rules allow. Today: it holds at desktop 1280x800 and tablet 834x1112 except for one control, it holds for the whole critical journey at phone widths of 360 px and up when the actions are real taps, and it fails in two places below about 400 px. Its cited proof has drifted in three ways that matter more than the failures.

1. **The cited journey no longer passes.** Run unchanged on the tip it fails at desktop: the Takeoff scan finds **"Choose Run 01 18x18"**, the checkbox that chooses a measurement row, under the 24 px minimum the row itself sets. It arrived with the T-14 fix of 2026-10-29 (`takeoffClassification.css:15`, commit 62237c34a), after the 10-27 re-proof. A collecting copy shows it is the ONLY failure of the cited scan at both desktop and tablet (8 of 9 screens clean).
2. **The cited journey does not tap.** The register says "every action made by tap, using Playwright's touchscreen". Since the T5 refresh of 2026-10-26 (commit 136ae4485) every action in the harness is `page.mouse.click`; only the context has `hasTouch: true`, and the capture names say "pointer". The old "-by-touch" captures are leftovers. With real taps restored (`page.touchscreen.tap`, in the collecting copy) the journey works: 15 of 15 steps at 1280x800, 834x1112, 414x896, 390x844 and 360x740 (a 20 m run traced and a price book imported and saved). So the claim is true and the cited file does not prove it.
3. **"Reachable": yes down to 360 px, no at 320 px.** At 320x568 the journey stops at 12 of 15: the floating plan toolbar wraps onto three rows over the lower part of a 264 x 132 px plan, the two calibration taps land on toolbar buttons, the scale is never locked and the measuring tools stay collapsed. Not established: whether a person can zoom and pan clear of the toolbar (look only).
4. **"Without horizontal clipping": clean at 1280, 834 and 414, clipped below about 400.** The header's action row (MCP, Commands, Settings, Log in) is a no-wrap row 390 px wide, and at 760 px and under `html, body, #app` are `overflow-x: hidden`, so whatever is wider than the screen is cut and cannot be scrolled to. The account button "Log in" is on screen **100% at 414, 89% at 390, 73% at 375, 57% at 360 and 14% at 320**. The cause is a cascade conflict: `styles.css` says only the account button shows on a narrow screen (`:not(:last-child) { display: none !important }`), and `workspacePanels.css` says all of them show (`display: inline-flex !important`, higher specificity). Everything else that sticks out at 390 is in a strip a person can swipe (the workflow tabs, the Takeoff table), with the active tab brought into view; the only cue is a partly cut label.
5. **The cited scan is blind to some of this.** Its "no horizontal page overflow" check reads 0 at every phone width (the page hides its own overflow, so `scrollWidth` equals the screen); its clipped-control check does see "Log in", but not controls covered by other elements, which its own limits say. A cover probe (every control brought to the middle of the screen, then the element at its centre) finds two things: on Checks at 390 the last readiness item ("Run 01 has not been approved.") is overprinted by the heading of the next section (visible in the capture), and at desktop 1280x800 on four screens the "Expand workspace diagnostics" button lies under the Live assistant launcher.

## What I ran

| Run | Result on the tip |
|---|---|
| The cited journey, a byte-identical copy (`2026-11-08-u06-analysis-cited`), desktop first | **FAIL** at the Takeoff scan: "Choose Run 01 18x18"; no moved word; the second viewport never ran |
| A collecting copy (`-taps`), mouse clicks as cited, desktop and tablet | 15 of 15 steps each; 8 of 9 screens clean; the one finding is the 18 px box (Takeoff) at both sizes |
| The collecting copy with real taps, desktop and tablet | the same |
| ... real taps at 414x896 and 360x740 | 15 of 15 steps; 414: nothing hard-clipped; 360: "Log in" hard-clipped (57% on screen) |
| ... real taps at 390x844 (a capture of every screen) | 15 of 15 steps; "Log in" hard-clipped (89%); swipeable strips; the 18 px box; Checks overlap |
| ... real taps at 320x568 (a capture of every screen) | **12 of 15**: Run tool, Finish trace and the 20 m check fail; "Log in" 14% on screen; two Takeoff inputs hard-clipped by `div.workspace-central-content` |

The collecting copy is the cited journey with exact diffs (`2026-11-08-u06-analysis-taps/browser/diffs/`): arguments for viewports and for taps, every step and screen recorded instead of thrown, the 44 px count, the reach classification (swipe, page scroll or hard-clipped) and the cover probe. `probe/summarise-matrix.mjs` turns its result files into one table (`probe/matrix.out.txt`). Three look-only probes are in `2026-11-08-u06-analysis-phone` (header, 320 calibration, desktop covered control). **Renamed words:** none; `probe/harness-words.mjs` finds no locator word or hook of the journey or of the collecting copy missing (0 leads). Gates were not run: nothing in `src/` changed.

## Findings

**(a) The cited scan fails on the tip: an 18 px target.** `Choose Run 01` (any "Choose <measurement>" box) is 18 x 18 px at 1280, 834 and every phone width. At 390 there are also 8 controls under 44 px on Takeoff; at 1280x800 the Takeoff screen has 47 under 44 px, and Design > Architectural workspace 41 to 42 (30 px tall buttons) at every size. The row sets 24 px, so only (a) fails its own rule.

**(b) The proof does not prove what the row says.** "Every action made by tap" is not what the harness does since 2026-10-26; the change is in a bulk refresh commit ("refresh H1 evidence and reprove R-02") and left no reason I could find. The register text, the step document and the captures' names disagree. The unit test `touchTargets.test.ts` pins three CSS rules (view toggles 24 px, next-step links 44 px, the plan toolbar wraps) and could not have caught (a).

**(c) The account button is cut off on phones.** Measured at five widths (`header-clip-look`). It is a hard clip: no scroller reaches the missing part. At 360 px 43% of the button is gone; at 320 px it cannot be tapped. The other three header buttons fit down to 320 only because they come first.

**(d) 320 px: the measuring flow is not reachable by the route the journey uses.** Capture `calibration-look-320x568/01-plan-brought-to-the-middle.png`. The plan area is 132 px tall and the toolbar covers most of it. 320 px is the narrowest width I tried and not one the rules allow for evidence; it is reported as measured, not as a requirement.

**(e) Two blocks overlap on Checks > Review issues at phone width** (the cover probe reports it at 390, 360 and 320 and not at 414, 834 or 1280; the capture at 390 shows it): the last readiness item, a button 62 px tall, is overprinted by the "Entity decisions / Takeoff runs and openings" heading (capture `tap-phone-390/.../screen-8-checks.png`). Cause not traced; `styles.css:462-469` (`.review-workspace .review-blockers, .review-decisions { min-height: 100% ... }`) is the first place to look.

**(f) At desktop, a diagnostics control lies under the assistant launcher** on four screens (Drawings, Design, Design > Architectural workspace, Visualise); it is not a critical action, recorded as a lead.

**(g) The strips are swipeable, with a weak cue.** At 390 the workflow tab strip shows three of six tabs (the neighbour cut as "De"), the sub-tab row ends in "S..." and the Takeoff measurement table scrolls sideways. Nothing in them is hard-clipped. Whether the cue is enough is a design question, not a measurement.

**What held:** no horizontal page overflow and nothing hard-clipped at 1280, 834 or 414; the whole critical journey by real taps from 360 px up; the two U-06 fixes of 2026-10-22 (the toolbar wraps inside its pane; the architectural toggles are 24 px) still hold; the scan's logic is sound and catches (a) and (c) when asked to collect instead of stop.

## Candidate fixes (none made; each needs the chief's GO)

Ticked rows that list a file are searched by file name in the register. `src/styles.css` is listed only by the unticked U-05; `takeoffClassification.css` by the ticked T-15; `workspacePanels.css` by the ticked Z-13 and the unticked U-06; `Studio.tsx` by the ticked T-01, T-09, D-02; `TakeoffItemsView.tsx` by ticked T rows and held by wk-b12 (do not touch); `touchTargets.test.ts` only by the unticked U-06.

| Finding | Files | Ticked rows listing them | First test (red on today's code) |
|---|---|---|---|
| (a) the 18 px choose box | an override in `src/styles.css` (`min-width` and `min-height` 24 px on `.takeoff-measurements-table .takeoff-choose`, with the specificity or order to beat `takeoffClassification.css:15`); or the rule itself in `takeoffClassification.css` | `styles.css`: none; `takeoffClassification.css`: T-15 (it would expire) | `touchTargets.test.ts` (registered): the effective rule for the box is at least 24 px; then the collecting copy's Takeoff scan reads 0 under 24 px at desktop, tablet and phone |
| (c) the cut-off account button | inside the existing narrow block of `src/styles.css` (let `.studio-header-actions` wrap and shrink) or, to match its stated intent, stop `workspacePanels.css:1555-1558` re-showing the other three | `styles.css`: none; `workspacePanels.css`: Z-13 | `touchTargets.test.ts`: the narrow block lets the header actions wrap; then the collecting copy at 390, 375 and 360 reports no hard-clipped control and "Log in" 100% on screen |
| (e) the Checks overlap | trace first; probably `src/styles.css` | `styles.css`: none | a browser measure, not a CSS pin: the cover probe on Checks at 390 reports 0 and the capture shows two separate blocks |
| (b) the cited journey and its proof | the package's harness: real taps restored, a 390x844 look-only entry, the scan collecting instead of stopping, and the 44 px count | n/a (proof) | derived copy "journey updated for real taps and a phone look" with an exact diff |
| (d) 320 px | none until the question below is answered | n/a | n/a |
| (f) the covered diagnostics button | the launcher or the diagnostics bar (`liveAssistant.css` none; `assistantPanel.css` X-12; `WorkspaceDiagnostics.tsx` U-14) | X-12, U-14 | the cover probe at 1280x800 reports 0 on those four screens |

Order I would take them in: (a) and (c) are small CSS changes in a file no ticked row lists; (b) should go with them so the proof matches the claim; (e) needs a look first.

## Owner questions (for Daniel; unnumbered, with my suggestion)

- **What is the smallest screen the field use must work on?** Suggestion: 360 px wide (390 and 414 are the common phones), say that 320 is out of scope, and keep the register's two evidence sizes plus the phone look as look-only.
- **Touch target minimum: 24 px (today's pass line) or 44 px?** Suggestion: keep 24 px as the pass line and add 44 px for the critical actions (Lock scale, Run, Finish trace, Import price sheet, Save reviewed price book), which the scan can list.
- **On a phone, should the header show all four actions (wrapped) or only the account button?** `styles.css` intends the second; `workspacePanels.css` forces the first. Suggestion: wrap the four, since Settings must stay in view.
- **Why did the journey stop using taps on 2026-10-26, and should it go back?** I found no recorded reason. Suggestion: restore real taps; they work on the tip.

## What this does not prove

Chromium's mobile emulation is not a finger on glass and not iOS Safari or Android Chrome: no real device, pinch zoom, long press, rotation or landscape, on-screen keyboard resizing the viewport, collapsing address bar, safe-area insets, OS font scaling or 200% text zoom. `document.scrollWidth` is 0 beyond the screen at phone widths by construction (the page clips itself), so the element boxes are what counts. The nine screens are scanned only after the touch journey, as in the cited proof; dialogs other than Settings, the 3D viewer controls and the assistant panel are not scanned. The cover probe tests the centre of each control after `scrollIntoView` (which scrolls even `overflow: hidden` containers, so reach is classified separately) and does not see a control covered at its edges only. The Settings screen's "covered" leads (7) are the page underneath its modal, not defects. The 44 px counts are information. The Q-02 smoke gate was not re-run. The 320 flow was not diagnosed to the end.

## What I opened and what I relied on

Opened: the cited run's capture `01-measured-by-pointer` (desktop); at 390 `screen-1-drawings`, `-2-takeoff`, `-5-design-architecturalworkspace`, `-7-estimate`, `-8-checks`; at 320 `01-after-measure`, `screen-1-drawings`, `-2-takeoff`; `calibration-look-320x568/01-plan-brought-to-the-middle`; `desktop-covered-look/01-bottom-of-drawings-at-1280x800`. **Not opened:** the other 390 and 320 screens, and every desktop and tablet capture of the collecting runs (their states are the cited journey's). I rely on the result files and `probe/matrix.out.txt` for the counts.

Not demonstrated and not claimed: any real-device behaviour; any approval by Jev; any compliance, production, native or hardware claim.
