# U-05 fixes F2, F4 and F1: opacity, forced-colors cues, the diagnostics toggle (2026-11-10)

Source change plus proof. Nothing here ticks U-05: it stays partial. Jev review is pending and nothing here is an approval. No production, native or hardware claim (the forced-colors runs are Chromium's emulation, not Windows High Contrast on a real machine).

Chief GO of 2026-11-10 for the three findings of the U-05 analysis (`../2026-11-09-u05-analysis/README.md`): F2, F4 and F1, one delivery, each fix its own commit, test first. F3, F5 and F6 were not in the GO and are untouched.

## Verdict in one screen

| Finding | Before (tip 126d1248e) | After | Measured by |
|---|---|---|---|
| F2 two small texts dimmed by opacity | the Drawings resize hint 3.25:1, the Takeoff collapsed-row caption 3.9:1 (effective opacity 0.8 and 0.9) | 4.73:1 both; the scan (opacity multiplied in) reads 0 texts under AA on all nine screens at 1280 and 834 (lowest 4.62:1, unchanged); effective opacity 1 at 390 (phone look) | `tests/f2-*.tap.txt`, the scan summary `probe/summary.out.txt` section 5, `probe/phone-look-*.json` |
| F4 forced colors lose the current-tab cues | pixel cue 0 on every edge for the main tab and the sub-tab, 2 to 6 for the Settings skin choice | a frame on every edge and the corner: smallest of the five values 51 (main tab), 18 (sub-tab), 46 (skin); the controls keep their boxes; normal colours are byte-identical (8 of 8) | `probe/f4-ab-final.json`, `../2026-11-10-u05-fix-looks/browser/forced-cues-fixed.json`, `probe/summary.out.txt` sections 3 and 4 |
| F1 diagnostics toggle under the Live assistant launcher at 1280 px | wholly covered (4268 of 4268 px2) on Drawings, Design, Design > Architectural workspace and Visualise; 0 of 25 grid points when focused; a mouse click at it opened the assistant instead; the cited focus walk FAILED | covered on 0 of 8 desktop screens; 25 of 25 when focused; a click opens the strip; the cited focus walk PASSES (both sizes, nine screens, 0 problems) and so does the collecting copy | `probe/geometry-*.json`, `probe/f1-reach-*.json`, `../2026-11-10-u05-fix-cited-focus-walk`, `../2026-11-10-u05-fix-focus-collect` |

Cost, said plainly: on the four desktop screens where the toggle was not covered (Takeoff, Estimate, Checks, Settings) it also moves, from the right end of the strip beside the launcher (x 771) to the left, beside "Report a problem" (x 377). It is now in one place on every desktop screen (owner question 1).

## What changed

Three code commits on `feature/fix-u05-1110`, each with its tests first (red, then green), then a merge of the integration tip 7a1a75860 (wave 131), then this proof.

| Commit | What | Files |
|---|---|---|
| 7caa19712 F2 | the two `opacity` declarations removed; size and colour unchanged | `src/studio/sheetsLayout.css`, `src/studio/adjustableTopRow.css` |
| e9b14cbee F4 | one `@media (forced-colors: active)` block at the end of the file: the current main tab, the current sub-tab and the pressed skin choice get `position: relative` and an `::after` frame (`inset: 0; border: 2px solid Highlight; pointer-events: none`) | `src/studio/workflowNavigation.css` |
| 056fac688 F1 | a new sheet with two rules inside `@media (min-width: 941px)`, scoped to the closed strip: `justify-content: flex-start` on the bar and `margin-right: 0` on "Report a problem" (which had `margin-right: auto`, the rule that pushed the toggle to the right end); imported from `src/styles.css` after the Tailwind import | `src/studio/diagnosticsToggleClearance.css` (new), `src/styles.css` (one line) |
| all three | tests: 9 new in the registered suite, 13 in all | `src/studio/focusContrast.test.ts` |

`git diff --stat 126d1248e <this branch before the merge> -- src`: 6 files, +146 -2. `node scripts/who-lists.mjs` on all six: no ticked row lists any of them (U-05 lists three, U-06 one; both unticked), so no ticked row expires. NOT edited, as the GO required: `assistantPanel.css`, `assistantRail.css` (X-12), `workspacePanels.css` (Z-13), `WorkspaceDiagnostics.tsx` (U-14), and also not `workspace-shell.css` or `supportReport.css`. No new suite (focusContrast.test.ts is registered already, `scripts/src-test-files.json` untouched), no package, nothing installed.

## F2: the two texts

- Test first: `tests/f2-red-before.tap.txt` is red (names both rules with their opacity, 0.8 and 0.9); `tests/f2-green.tap.txt` is green, 6 of 6.
- The accessibility scan (Chromium's AX tree plus text contrast with the opacity of every ancestor multiplied in) on nine screens at two sizes, before against after (`probe/summary.out.txt` section 5, a line-by-line comparison with the analysis summary): "text 1 of 52 (min 3.25)" on Drawings and "text 1 of 107 (min 3.9)" on Takeoff become "text 0 of 52 (min 4.73)" and "text 0 of 107 (min 4.73)", and the same at 834 px. Every other count in the scan is unchanged except the "hidden" count, which is F1's.
- The cited contrast journey (byte-identical copy, `../2026-11-10-u05-fix-cited-contrast`) PASSES, 3 checks per size. It could not see this defect before and cannot now; the scan is what sees it.
- At 390x844 (look only, `probe/phone-look-*.json`): effective opacity 0.8 -> 1 on the resize hint (Drawings) and 0.9 -> 1 on the caption (Takeoff). Opened: `probe/phone-look-fixed/normal-drawings.png` ("Drag to resize" reads at full strength above the bottom row).

## F4: forced colors

- Three candidate cues were measured first, injected as a style tag in a forced-colors page (`probe/proto-forced-cue.mjs`, results `probe/proto-forced-cue-1.json`): a frame drawn by `::after` (the layout stays identical; the browser's focus ring stays: `outline: auto`), an inside outline (layout identical, but it REPLACES the browser's focus ring on the current control with a solid outline), and a 2px border (the layout CHANGES). The `::after` frame is the only one that keeps both.
- Test first: `tests/f4-red-before.tap.txt` is red (three tests, the block did not exist), `tests/f4-green.tap.txt` is green, 9 of 9. One of the three tests was corrected once after it first ran: its "no Highlight outside the block" check read the word in the block's own comment; it now strips comments first.
- **Normal colours are pixel-identical** (how it was shown, `probe/f4-ab.mjs`): in one session the page is served the tip's `workflowNavigation.css` (route override on the dev server: the module's CSS string is swapped for `git show 126d1248e:...`; no file of `src/` is touched) and then the fixed one, and element screenshots of the four elements (main tab strip with Takeoff current, sub-tab strip with Measure current, main tab strip with Checks current, the Settings skin choice) are compared. Normal colours at 1280x800 and 834x1112: **8 of 8 byte-identical, 8 of 8 with 0 differing pixels, 8 of 8 with identical button boxes**. Forced colors: 8 of 8 differ (340 to 540 pixels, all inside the control's own box), with identical button boxes. The run records that the tip's module was served rewritten (1 time per context) and that the frame rule is present in the page only in the fixed state.
- The pixel-cue table (`forced-cues.mjs`, the analysis script copied byte-identical, `../2026-11-10-u05-fix-looks`): the normal-colour rows are identical to the analysis run on the tip (all twelve); in forced colors the three groups now read (bottom, top, left, right, corner) 172, 172, 170, 178, 51 (main tab); 165, 166, 162, 162, 18 (sub-tab); 67, 143, 117, 46, 107 (skin), against 0, 0, 0, 0, 0; 0, 0, 0, 0, 0; 2, 2, 0, 6, 0 on the tip. The same at both sizes. The other groups of the table (Design tools 3, 3, 5, 5, 15 and Design tabs 1, 1, 5, 5, 15 in forced colors) are unchanged: they were not in the GO.
- The keyboard focus ring survives: on the fixed sheet the focused current control reports `outline-style: auto` (`probe/proto-forced-cue-1.json`). When the current tab has focus the frame and the ring draw together and cannot be told apart in that moment (opened: `probe/f4-ab-final/desktop-1280x800/forced-colors/fixed-main-tabs-takeoff-current-focused.png`: one heavy frame); a focused tab that is not current shows only the ring.
- Opened: the tip's forced-colors tab strip (the five tabs look alike), the fixed strip (Takeoff framed), the fixed skin choice (Cream framed, Charcoal not), the forced Takeoff screen at 1280x800 (main tab and the Measure sub-tab framed) and the forced Checks screen at 834x1112 (Checks and Review issues framed), and at 390x844 the forced Takeoff screen (both framed, not clipped).

## F1: the diagnostics toggle

- **Cause** (`probe/bar-structure-before.json`): the closed strip is a flex row with "Report a problem" (`margin-right: auto`, `supportReport.css`) and the toggle, so the toggle sits at the right end of the strip. On the four screens with no right-hand column the strip spans the whole window (272 to 1268 at 1280 px), so its right end, the toggle, lies under the launcher (880 to 1280). On the other four the strip ends where the launcher begins, so the toggle sat just left of it. The cited focus walk's 5x5 grid found 0 of 25 points on the covered toggle.
- Test first: `tests/f1-red-before.tap.txt` is red (the sheet and the import did not exist; three tests), `tests/f1-green.tap.txt` is green, 13 of 13. The fourth F1 test, a specificity guard (the override's selector must stay stronger than the owner's `margin-right: auto` rule), is green before and after by design.
- **Controlled before/after** (`probe/f1-reach.mjs`, results `probe/f1-reach-tip.json` and `probe/f1-reach-fixed.json`): the same script against the tip's style sheets (served by route override: the navigation sheet and the two opacity sheets as `git show 126d1248e:` gives them, and the two clearance rules cut out of the served `styles.css` module; the run counts that each was served rewritten in both contexts and refuses to call itself a tip run if not) and against the fix. Keyboard = a real Tab walk from where the last click left focus, then Enter; pointer = a mouse click at 1280x800 and a real touch tap (hasTouch, isMobile) at 834x1112; the strip is closed again after each screen so no screen's state leaks into the next.

| 1280x800 | Tab presses | grid when focused | what a click at the toggle does | Enter |
|---|---|---|---|---|
| Drawings, Design, Design > Architectural workspace, Visualise: tip | 25, 28, 99, 38 | 0 of 25 on all four | lands on the launcher and OPENS THE LIVE ASSISTANT; the strip does not open | opens the strip (unseen) |
| the same four: fixed | 25, 28, 75, 24 | 25 of 25 on all four | opens the strip, a second click closes it | opens |
| Takeoff, Estimate, Checks, Settings: tip and fixed | 16 to 69 | 25 of 25 | opens, closes | opens |

- **Is the toggle still reachable by keyboard and by touch on tablet?** The tablet layout is not touched (the rules are inside `min-width: 941px`) and the tip run and the fixed run are identical on all eight screens at 834x1112: by keyboard yes (13 to 74 Tab presses, 25 of 25); by touch a real tap opens the closed strip on all eight screens. On Takeoff the closed strip's toggle lies just below the viewport at rest (box y 1113 against a 1112 px viewport; a person scrolls first; `scrolledFirst` is recorded). A tap on the same toggle with the strip open closes it on six of eight screens; on Takeoff (the toggle is under the Live assistant launcher, 0 of 25) and on Settings (under the Settings panel, 5 of 25) it does not, and the keyboard Enter closes it. That is new finding F9 below: it is identical on the tip and was not part of F1.
- **Geometry**, boxes of the toggle at 1280x800 before and after (`probe/geometry-before.json` taken on the unchanged tree, `probe/geometry-final.json` on the committed fix; `probe/summary.out.txt` section 1): the four covered screens had it at x 1171 (1183 on Visualise), 4268 of 4268 px2 under the launcher; after, x 377 (117 on Design > Architectural workspace, 105 on Visualise, where the strip starts further left), 0 px2 covered, the element at its centre is the toggle on all eight. At 834x1112 all eight boxes are identical before and after.
- **The cited focus walk now passes** (byte-identical copy, `../2026-11-10-u05-fix-cited-focus-walk/browser/focus-walk.mjs.out.txt`): PASS at both sizes on all nine screens (Drawings at 1280x800: 58 stops, 0 problems; on the tip the same walk read "58 stops, 2 problems" and FAILED). The collecting derived copy (`../2026-11-10-u05-fix-focus-collect`), which on the tip found the toggle on Drawings, Design and Visualise at 1280x800, reads 0 problems on all nine screens at both sizes. The accessibility scan reads "hidden 0" on every screen (it read 1 on four).
- Opened: `probe/f1-reach-tip/desktop-1280x800-drawings-toggle-focused.png` (the bottom row shows "Report a problem" and the launcher; the toggle has focus and cannot be seen) and `probe/f1-reach-fixed/...` (the same screen: "Report a problem | Diagnostics" with a black focus ring on Diagnostics).

## Ripple checks (all on the committed fix tree 056fac688, 1280x800 and 834x1112)

- The cited T-14 Choose-box journey (byte-identical copy of `../2026-11-08-u06-fix-ripple/browser/`, itself a copy of the 2026-11-06 package): **PASS, 6 scenario runs, 54 checks, 17 captures at each size**, the same counts as the original (`../2026-11-10-u05-fix-ripple/browser/t14-batch-*.out.txt`).
- One header-bearing journey, the command palette (the derived copy `../2026-11-08-u06-fix-ripple-header-derived` with the "Nothing matches" wording, the one regular-expression difference named there): **PASS, 5 checks at each size**, 0 browser errors (`../2026-11-10-u05-fix-ripple-header/browser/u02-command-palette.on-fix.json`). (U-02 is next in the lane; the palette finding itself is not part of this delivery.)
- The four cited U-05 journeys: contrast PASS (3 checks per size), keyboard points PASS (24 checks), design keyboard PASS (30 checks), focus walk PASS (above).
- The keyboard-only journey of the analysis (`../2026-11-10-u05-fix-keyboard-only`): 24 of 24 steps at both sizes, **174 Tab presses at 1280x800 and 162 at 834x1112, the same as on the tip**: the toggle's move changed no tab order.
- Phone look at 390x844 (look only; `probe/phone-look.mjs`, tip against fix by the same route override): the toggle's box, its coverage and the element at its centre are identical before and after on all seven screens (F1 is inert below 941 px by its media query, as intended); F2 and F4 apply (above).

## Breaks on purpose

`breaks/run-breaks.mjs` mirrors the test and the nine sheets it reads into a temp folder, makes one change, runs the suite and records which tests fail (src untouched; source hashes the same at the start and the end). **30 runs, all as expected** (`breaks/breaks.out.txt`, `breaks/breaks.result.json`): the control passes 13 of 13; each fix taken away alone is caught by exactly its tests (F2 by one, F4 by three, F1 by the import test, or by two when the sheet is deleted); all three taken away: 7 red, the other 6 green; 23 single breaks (opacity .8, 0.9 and 0.99 put back; a smaller font; a changed ink; the whole F4 block disabled; the Settings skin dropped from the host rule; the frame at 1px, in another colour, not inset, taking clicks; a padding, an outline on the control; an outline in the frame rule; a Highlight outside the block; a second block; space-between back; margin-right auto back; a breakpoint of 900 px; the closed-strip scope dropped; the import removed or misspelt; the owner's rule made more specific) are each caught by exactly the tests named for them (one to three) and by no others; and `opacity: 1` written on both texts stays green (the same outcome another way). One break was wrong the first time (a second forced-colors block inserted BEFORE the real one hid the real one from the tests); it now goes after it.

## Gates

- Before the merge of the wave 131 tip, on 056fac688: `gates-pre-merge.txt` (tsc exit 0; the whole source suite 16 batches, 6405 tests, 6404 pass, 0 fail, 1 skipped, which is the U-06 baseline 6396 plus the 9 new tests; planning suites 70 of 70; build exit 0). The production build was also read: the F1 rules are in the built stylesheet under `@media (width>=941px)` (the bundler's form of `min-width: 941px`) and the frame block under `forced-colors:active`. NOT done: a browser against the production bundle (all browser runs are against the dev server).
- After the merge of the wave 131 tip (fc254694b): `gates.txt`.

## Findings this work turned up (not fixed; not in the GO)

- **F9. Takeoff at tablet and phone widths: the closed strip lies below the viewport at rest.** The toggle's box is y 1113 against a 1112 px viewport at 834x1112 and y 845 against 844 at 390x844 on Takeoff only; a person scrolls, and Tab focus scrolls to it. Identical on the tip.
- **F10. Tablet Takeoff and Settings: a touch tap cannot close the opened strip.** The collapse toggle of the open strip is under the Live assistant launcher on Takeoff (0 of 25) and under the Settings panel on Settings (5 of 25); the keyboard Enter closes it. Identical on the tip.
- **F11. Phone (390x844): the closed strip's toggle overlaps the launcher by 15 px** (637 px2 on Drawings, Design, Visualise, Estimate and Checks, 20 of 25 points visible; the label and chevron are visible, the opened capture shows the chevron touching the launcher's edge); on Settings the Settings panel covers it (0 of 25), and on Takeoff it is below the viewport (F9). Identical on the tip; F1's override does not apply below 941 px.
- Still open from the analysis: F3 (field borders 1.94 to 2.46:1), F5 (no main landmark, no skip link), F6 (four label-in-name controls), F7 (ring quality notes). Design tools and Design tabs in forced colors keep their faint cue (1 to 5, corner 15).

## Owner questions (for Daniel; unnumbered, with my suggestion)

1. **The toggle now sits beside "Report a problem" on every desktop screen**, including the four where it was already clear (it moved from the strip's right end, next to the launcher). Keep one place on every screen? Suggestion: yes; moving it only where covered needs a JavaScript state or `:has()` on the right column, and the position would then differ by screen.
2. **Extend the forced-colors frame to the Design tools and Design tabs** (cue 1 to 5 today)? Suggestion: yes, in the same block, as a separate small change (they live in `architect.css`, which more rows list, so it needs a who-lists first).
3. **F9, F10, F11 (the bottom row on tablet and phone):** fix them as one change to the bottom row at narrow widths? Suggestion: F10 first (a real touch barrier), by moving the collapse toggle of the open strip clear of the launcher at 834 px.

## What this does not prove

- Real forced colors on Windows (Chromium's `forcedColors: active` emulation with `colorScheme: light`; the system Highlight colour computes to rgba(5, 0, 73, 0.8) there; a user's own theme sets it), other browsers, real devices, or a screen reader.
- The production bundle in a browser (only the built CSS was read).
- The phone look is a plain 390x844 touch viewport, look only; the multi-view-audit device frame cannot host this app headless (memory note), so this is not a frame audit.
- U-05 is not verified: F3, F5, F6, F7, F9, F10, F11 remain.

## What I opened, and what I did not

**Opened (final-run files, each checked against the claim made about it):** `probe/f1-reach-tip/desktop-1280x800-drawings-toggle-focused.png`; `probe/f1-reach-fixed/desktop-1280x800-drawings-toggle-focused.png`; `probe/f4-ab-final/desktop-1280x800/forced-colors/tip-main-tabs-takeoff.png`, `fixed-main-tabs-takeoff.png`, `fixed-skin-choice.png`, `fixed-main-tabs-takeoff-current-focused.png`; `../2026-11-10-u05-fix-looks/runs/fixed/forced-colors/desktop-1280x800/02-takeoff.png` and `tablet-834x1112/05-checks.png`; `probe/phone-look-fixed/forced-colors-takeoff.png` and `normal-drawings.png`; and from the prototype, `probe/proto-forced-cue-1/desktop-1280x800-pseudo-frame-main-workflow-tabs-takeoff--focused.png`, `...-pseudo-frame-settings-skin-cream--focused.png`, `...-none-main-workflow-tabs-takeoff--focused.png`.

**Not opened:** the diagnostic capture `probe/assistant-open-diag.png`, the other 15 of 16 captures of each reach run, 36 of 40 of the F4 before/after, 29 of 32 of the prototype, 12 of 14 of the phone fix run and all 14 of the phone tip run, 26 of 28 of the looks, the 8 of the keyboard-only run, the 6, 14, 18, 8 and 18 of the cited contrast, design keyboard, focus walk, keyboard points and collecting runs, the 34 of the T-14 ripple and the 8 of the palette ripple. For those I rely on the result files and counts named above. All captures are also filed in `C:/Users/danie/Pictures/xray/xray/U/U-05/2026-11-10` (T-14 and U-02 for the two ripple journeys), duplicates by checksum skipped.

## How the work went (said plainly)

- I started my dev server twice by mistake: the first start was alive all along, but my listener check (`Get-NetTCPConnection -State Listen`) found nothing because the State column came back empty, so I started a second one, which refused ("Port 8127 is already in use"). The PIDs of the first are the ones recorded for the identity-checked stop, which found both processes as expected and stopped them; the port was free afterwards.
- The reach probe was wrong twice before it was right (`probe/first-runs`, result files kept, their captures deleted): the first run left the strip open after a failed tap, so every later tablet screen was measured open; the second aborted because the launcher cannot be clicked while the assistant is open ("Collapse live assistant" is the control). The third run is `probe/f1-reach-*.json`. The first-run files show what they were: a probe bug, not an app result.
- I wrote the planning-suite paths of my gates script from memory and three were wrong; I compared them with the U-06 script and fixed them before the run.
- The tip run of the reach probe, before the assistant was closed between screens, showed the toggle clear on Design and Visualise (the open assistant had changed the layout): that run is replaced; `probe/geometry-before.json` (the unchanged tree) and the clean tip run agree on the four covered screens.

## Pins, expiry and files

- Branch `feature/fix-u05-1110`: code commits 7caa19712, e9b14cbee, 056fac688 on the wave 129 tip 126d1248e; merge of 7a1a75860 (wave 131) at fc254694b; this proof after it.
- New proof folders: this one (`tests/`, `breaks/`, `probe/`, `chains/`, `gates-pre-merge.txt`, `gates.txt`, `expiry.txt`) and the byte-identical or derived copies `../2026-11-10-u05-fix-{a11y,cited-contrast,cited-design-keyboard,cited-focus-walk,cited-keyboard-points,focus-collect,keyboard-only,looks,ripple,ripple-header}` (each copy was compared with `cmp` against the folder it was copied from when it was made and reported no difference; the palette journey is the 2026-11-08 derived copy as it was).
- `chains/chain-u05fix.sh` (every browser job, one at a time; its log is `chains/final-chain.log`), `chains/chain-u05fix-gates.sh`, and `chains/chain-f1-reach.sh` (the tip and fixed runs of the reach probe).

## Expiry

Run on the committed tip d51d0c46e and again on the final tip 929cab7ab (after the merge of wave 132, which changes nothing under src): **25 of 25 verified rows and 75 of 75 ticked rows current, none expired** both times (`expiry.txt`, with the raw output of the first run).
