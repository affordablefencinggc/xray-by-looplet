# U-05 analysis (2026-11-09): "Accessible focus, contrast and labels: Core workflow is usable without pointer or color alone", read clause by clause against the tip

Written for: the chief (UX lane, row 2 of 4: U-06, U-05, U-02, Q-07). Analysis first, proof only, new folders only: no file under `src/` was edited, nothing here ticks a row or edits the register. U-05 stays **partial**. Jev review is pending and nothing here is an approval. No compliance, production, native or hardware claim; WCAG 2.2 success criteria are named as the yardstick, this is a set of probes and not an accessibility audit.

Pin: branch `feature/proof-u05-analysis-1109`, integration tip `126d1248e` (wave 129, which contains the U-06 fixes), not pushed. A first pass was run on `b6683c9d2` (wave 126, before the U-06 fixes) and every job was then re-run in place on `126d1248e`, so the final results come from one tip; the numbers below are the final ones and the README says where the first pass differed (it did not, see "Pins"). One dev server of my own clone on port 8127, one browser job at a time, headless; default (cream) skin; a synthetic drawing open.

The chief's order for this row: keyboard-only walk of the core workflow, contrast from computed styles, accessible names; the cited journeys run unchanged first and searched for moved words; probes on the real code; a verdict clause by clause; owner questions unnumbered with my suggestion; a source fix needs your GO with files, the ticked rows that list them and the first test.

## Verdict in one screen

The row's sentence has two halves, and its cited proof is true for what it measures and blind to four things.

1. **"Usable without pointer": yes for the core path, measured end to end.** A new journey with NO mouse and no touch (Tab, Shift+Tab, typed text, Enter, Space, arrow keys, the letter L for the Run tool) opens a drawing, goes to Takeoff, types the known distance, picks the two points by steering a cross-hair with the arrow keys, locks the scale, traces a 4 m run, goes to Estimate, imports a price sheet, fills the form, reviews it and saves it ("Library (1)"): **24 of 24 steps at 1280x800 (174 Tab presses) and at 834x1112 (162)**. The cited keyboard proofs still pass on the tip (24 and 30 checks). What it does not cover is the row's own remaining list: the 3D viewer, keyboard vertex editing, a real screen reader. (Getting that journey to run took eight attempts on the first tip, and a ninth on the merged tip repeated the eighth step for step; seven of the first eight failed for reasons in my script, listed in `../2026-11-08-u05-analysis-keyboard-only/README.md`, the last of them a Playwright file-chooser race. I tested the one that looked like an app barrier, "Enter on Open drawing opens no chooser at 1280x800", with a diagnostic and the app opens it by Enter, Space and pointer every time.)
2. **"Or color alone": yes in normal colours, no in forced colors, and one border-contrast gap.** In normal colours none of the 19 groups of controls that show a current or pressed state differs by colour alone, and statuses are words ("BLOCKED", "Ready", "Not evidenced"); in grayscale the current tab keeps a fill and an underline. In **forced colors** (Windows high contrast style) the current main tab, the current sub-tab and the Settings skin choice show **no pixel difference** from their siblings (0 on every edge and corner): the cue is a fill plus an inset box-shadow, which that mode removes. And every text field measured has a 1 px border at **1.94 to 2.46:1**, under the 3:1 line for a component's boundary.
3. **Focus, contrast, labels (the row's title): mostly good, with one real defect and a handful of small ones.** Names: **0 controls without a name or with a symbol-only name** across nine screens at two sizes, in Chromium's accessibility tree (28 to 97 interactive nodes a screen). Focus: every control sampled has an indicator. **One real defect:** at 1280x800 the "Expand workspace diagnostics" button lies wholly under the Live assistant launcher when it has focus, on four screens; the cited focus walk FAILS on it on the tip (see the first finding). Text contrast: 2 distinct small texts under AA out of 675 judged at 1280x800, both because of opacity. Labels: 4 controls whose accessible name does not contain their visible text. Structure: no `main` landmark and no skip link on any screen; the page title never changes; one `h1` on 4 of 9 screens.

| Clause of the row | Verdict on the tip | Where |
|---|---|---|
| core workflow usable without a pointer | holds for the core path at both sizes; the 3D viewer, keyboard vertex editing and a real screen reader are not covered | keyboard-only journey, cited keyboard journeys |
| ... or color alone | holds in normal colours and grayscale; fails in forced colors for three navigation groups | forced-cues, looks, a11y scan |
| accessible focus | one control hidden when focused (desktop only); ring quality notes | cited focus walk, collecting copy, a11y scan |
| contrast | 2 small texts under AA through opacity; text-field borders under 3:1 | a11y scan |
| labels | no unnamed controls; 4 label-in-name mismatches; no landmark `main` | a11y scan |

## What I ran

| Run | Folder | Result on the tip |
|---|---|---|
| The four cited journeys, byte-identical copies run UNCHANGED | `../2026-11-08-u05-analysis-cited-contrast`, `-cited-focus-walk`, `-cited-keyboard-points`, `-cited-design-keyboard` | contrast **PASS** (3 checks per size); keyboard points **PASS** (24 checks, 8 captures); design keyboard **PASS** (30 checks, 14 captures); focus walk **FAIL** at 1280x800 on Drawings: `no visible focus: BUTTON "Expand workspace diagnostics"` and `wholly hidden when focused: BUTTON "Expand workspace diagnostics"`. No moved word: the one failure is an app finding. |
| The focus walk as a collecting derived copy (the two assertions recorded, not thrown; exact diff kept) | `../2026-11-09-u05-analysis-focus-collect` | all nine screens at both sizes walked, 14 to 80 Tab stops a screen: the same two problems on **three** desktop screens (Drawings, Design, Visualise) and **0 problems on the other six desktop screens and on all nine tablet screens** |
| Keyboard-only end to end (no mouse, no touch) | `../2026-11-08-u05-analysis-keyboard-only` | 24 of 24 steps at both sizes, 0 browser errors; nine runs (eight on the first tip, the ninth on the merged tip), the history is in its README |
| Accessibility scan (names from the AX tree, focus indicators, text and non-text contrast, label in name, colour alone, structure) | `../2026-11-09-u05-analysis-a11y` | the numbers below; the probe was corrected after its first run, which said things that were not defects (also in its README) |
| Forced colors and grayscale looks, and the pixel cue measurement | `../2026-11-09-u05-analysis-looks` | 28 captures; forced-cues table below |

`probe/summarise-a11y.mjs` (in the a11y folder) turns the scan's result files into `probe/summary.out.txt`, so every number in this README can be re-derived.

## Findings

**F1. At 1280x800 the diagnostics toggle lies wholly under the Live assistant launcher when it has focus; the cited walk fails on it.** `button.workspace-diagnostics-toggle` ("Expand workspace diagnostics") is under `button.live-assistant-launcher` on Drawings, Design, Design > Architectural workspace and Visualise at 1280x800 and on none at 834x1112. A keyboard user who tabs to it sees nothing and cannot tell where focus is (WCAG 2.4.11, Focus Not Obscured; the cited walk's own test is a 5x5 grid of points, none of which hits the control). The cited walk finds it on three of the four screens (it does not reach Design > Architectural workspace; the scan does). It is the same control the U-06 cover probe found under the launcher (U-06 finding (f), as a "lead"): for the keyboard it is a defect, and one fix covers both. The register's 2026-10-29 walk found 0 problems at both sizes, so it appeared later; I did not bisect when.

**F2. Two small texts are under AA only because of opacity, which the cited contrast harness cannot see.** `span.size-handle-hint` ("Drag to resize ...", 11 px, `sheetsLayout.css:8`, `opacity: .8`) is **3.25:1** (4.73:1 without the opacity) on Drawings; `span.top-row-contains` ("| Run, Area, Gate, Marker, Rectangle ...", 10 px, `adjustableTopRow.css:115`, `opacity: 0.9`) is **3.9:1** (4.73:1) on Takeoff; both at both sizes. Every other text judged is at 4.62:1 or more (the lowest is 4.62:1 on Design > Architectural workspace). The cited harness reads each text's computed colour against the composited background and ignores the opacity of the element and its ancestors, which is why it reads "0 below AA". The probe here multiplies the opacity in.

**F3. Every text field measured has a 1 px border under 3:1.** All sampled fields carry the border colour `rgb(174, 164, 147)` (#aea493, `--color-heading-line` in `styles.css:21`, applied to fields by `surfaceContrast.css:7`) from **1.94 to 2.46:1** (2.46:1 on white, the lowest on Estimate): Takeoff 6 of 6, Takeoff > Quantities and components 2 of 2, Design > Architectural workspace 10 of 10, Visualise 1 of 1, Estimate 25 of 25, Checks 2 of 2, Settings 2 of 2 (Drawings and Design have no text field). WCAG 1.4.11 asks 3:1 for what identifies a component's boundary; a text field's border is the standard case. In forced colors the fields keep dark borders (capture), so this is a normal-colours finding. Only the cream skin was measured: the Charcoal skin uses `--color-heading-line: #555555` (`styles.css:66`) on `#2b2b2b` and was not measured.

**F4. In forced colors the current main tab, the current sub-tab and the Settings skin choice lose their indicator.** `probe` `forced-cues.mjs` screenshots the current or pressed control and an inactive sibling and compares the four edge strips and the corner block, in normal colours (the control) and in forced colors. Largest channel difference, at 1280x800 and 834x1112 alike:

| Group | normal colours (bottom, top, left, right, corner) | forced colors |
|---|---|---|
| main workflow tabs (current: Takeoff) | 210, 10, 16, 24, 10: the underline bar | **0, 0, 0, 0, 0: no cue** |
| Takeoff sub-tabs (current: Measure) | 12, 12, 12, 12, 12: already subtle | **0, 0, 0, 0, 0: no cue** |
| Design tools (current: Select) | 135, 91, 129, 134, 172 | 3, 3, 5, 5, 15: a faint cue |
| Design tabs (current: Drawing studio) | 136, 92, 129, 125, 172 | 1, 1, 5, 5, 15: a faint cue |
| Settings skin (current: Cream) | 134, 212, 187, 113, 249 | **2, 2, 0, 6, 0: no cue** |

The main tabs' cue is `box-shadow: inset 0 -3px var(--color-ink)` plus a background (`workflowNavigation.css:46`); the sub-tab's is a background and an inset 1 px shadow (`workflowNavigation.css:10`); forced colors removes box-shadow and replaces backgrounds. The state is still in `aria-current` for a screen reader; this is about what a low-vision person sees. In the forced-colors capture of Takeoff the five workflow tabs look alike (opened). The keyboard focus ring does show in forced colors (a dark-purple outline on the focused tab, opened). The sub-tab's cue is also weak in normal colours (a 12-level difference), which the pixel table shows and the eye can confirm on the capture.

**F5. Structure: no `main` landmark, no skip link, one title, uneven headings.** On every one of the nine screens: `lang="en"`, a document title that never changes ("X-Ray by Looplet"), **0 `main` landmarks**, **0 skip links**, two to four labelled `nav` landmarks and labelled `aside` regions, no dialogs. Headings: one `h1` on Drawings, Design > Architectural workspace, Checks and Settings and none on the other five; **Visualise has no heading at all**; no skipped heading level anywhere. Screen-reader users get no jump-to-main and no descriptive title for the current screen (WCAG 2.4.1, 2.4.2 as the yardstick; the many labelled navs and the headings are partial help).

**F6. Four controls whose accessible name does not contain their visible text (WCAG 2.5.3, speech users).** `Open source page 1` on a button that reads "01 Sheet 1" (seven screens, `Studio.tsx:430`); `Expand measurement tools` on a button that reads "Measurement tools | Run, Area, ..." (`AdjustableTopRow.tsx:61`); `Toggle lifecycle colors` on a button that reads "Colors on" (`architect/Architect3D.tsx:810`); `Industry worksheets` on a summary that reads "Industry worksheets Roofing, duct material ..." (`industries/IndustryDraftWorkbench.tsx:123`). Selects are excluded from this check (their text is their option list). A person who says "Colors on" or "01 Sheet 1" to a voice-control tool does not match the name.

**F7. Focus ring quality: notes, no verdict.** The Design plan's keyboard ring is a 2 px shadow at 2.5:1 on its surround and sits at the edge of its container, which clips 2 px of it; the cross-hair and the dark announcement bar ("Cross-hair at X ..., Y ... mm.") tell a keyboard user where focus is (the cited design capture, opened). On Visualise the two collapse toggles' rings and the bottom resize grip are cut by 1 to 5 px by their container. Between 1 and 6 resize strips a screen are partly covered by a rail toggle (21 or 20 of 25 grid points visible), so not "wholly hidden". Chrome's own focus ring (`outline-style: auto`) is the indicator on most controls of most screens (16 to 71 a screen; Estimate uses its own outline on 43 of 78) and is drawn thicker than its computed 1 px, so "indicator under 2 px" is not reported as a finding (2 px is the AAA wording anyway).

**F8. The keyboard path works, and takes few presses.** See the table in `../2026-11-08-u05-analysis-keyboard-only/README.md`: from the first Tab to a saved price book is 174 Tab presses at 1280x800 and 162 at 834x1112, of which 20 are spent reaching "Open drawing" from the top of the page. The plan canvas is reached by Shift+Tab from the controls after it (13 presses back).

**What held:** 0 unnamed controls and 0 symbol-only names in the AX tree on nine screens at two sizes; every one of the (up to 99 per screen) focusable controls sampled shows an indicator (UA ring, outline, shadow, or a pseudo-element bar); the two keyboard-placement journeys of 2026-10-29 pass on the tip; the focus walk finds 0 problems at 834x1112 on all nine screens and on six of the nine at 1280x800; statuses are words, not colours; no group of state controls is colour-only in normal colours; no icon-only button under 3:1 (the one hit, the assistant rail toggle at 1.09:1, draws its chip with a `::before` gradient the probe does not read: the grayscale capture shows a dark chip with a light icon).

## Candidate fixes (none made; each needs your GO)

File lists are checked with `node scripts/who-lists.mjs <path>` (which ticked rows name a file; proof-expiry stays the authority).

| Finding | Files | Ticked rows that list them | First test (red on today's code) |
|---|---|---|---|
| F1 the diagnostics toggle under the launcher (desktop) | the launcher is in `assistantPanel.css` and `assistantRail.css` (X-12), the toggle in `workspacePanels.css` (Z-13) and `WorkspaceDiagnostics.tsx` (U-14); a new override module avoids the listed files but needs an import | X-12, Z-13, U-14 listed; a new module expires none | the collecting focus walk at 1280x800 reads 0 problems on all nine screens; a CSS pin that the two do not overlap |
| F2 opacity on two small texts | `sheetsLayout.css:8` (no row), `adjustableTopRow.css:115` (only U-05, unticked) | none | `focusContrast.test.ts` (registered, listed by U-05): the two rules carry no opacity below 1; the scan reads 0 failing texts |
| F3 field border token | a new `--color-field-edge` in `styles.css` (U-05, U-06 unticked) and `surfaceContrast.css:7` (no row) | none | a contrast pin for the token against `#ffffff` and the cream card (at least 3:1); the scan reads 0 fields under 3:1; the Charcoal skin measured too |
| F4 forced-colors cue | `workflowNavigation.css` lines 4, 10, 46 and the Settings skin button rule (no ticked row for the first) | none | the pixel table reads a cue for the three groups in forced colors; a CSS pin for `@media (forced-colors: active)` |
| F5 `main`, title, headings | `Studio.tsx` (the `section.studio-main`) | T-01, T-09, D-02 (and the package row R-08) | a scan reading `main` = 1 on every screen; needs the re-proof of the four rows |
| F6 label in name | `Studio.tsx:430` (T-01, T-09, D-02), `architect/Architect3D.tsx:810` (R-01, R-02, R-03), `industries/IndustryDraftWorkbench.tsx:123`, `AdjustableTopRow.tsx:61` (no row) | as listed | the scan reads 0 label-in-name controls; a small unit pin for the `AdjustableTopRow` one |
| F7 ring clipping | `architect.css` and the Visualise container CSS | several ticked rows | information, no fix proposed |

Order I would take them in: F2 and F3 and F4 are small CSS changes in files no ticked row lists (F3 changes how every field looks, so it wants a look at both skins); F1 is the one real defect and needs a decision about which of two bottom-right controls moves; F5 and F6 wait for a batch that opens `Studio.tsx` anyway.

## Owner questions (for Daniel; unnumbered, with my suggestion)

- **Is forced colors (Windows high contrast) part of "usable without color alone" for field use?** Suggestion: yes for the three navigation cues (F4): a small, isolated CSS change; the rest of the app keeps its borders in that mode.
- **May the text-field border be darkened to 3:1 everywhere (F3)?** It is one token and a visible change on every form. Suggestion: yes, after a look at both the cream and the Charcoal skins.
- **May `Studio.tsx` be edited for a `main` landmark, a per-screen title and the sheet button's label (F5, F6)?** It expires T-01, T-09, D-02 and the package row R-08, which then need their re-runs. Suggestion: do it in the batch with the next `Studio.tsx` change, not alone.
- **Which of the diagnostics bar and the Live assistant launcher moves at 1280 px (F1)?** Suggestion: keep the launcher where it is and move the diagnostics toggle clear of it, because the launcher is the larger target and the toggle is a developer-facing control.

## What this does not prove

A real screen reader (NVDA, JAWS, VoiceOver, TalkBack): the names are Chromium's accessibility tree, an independent reader but not the one people use; voice control, switch access, a real keyboard on a real device; zoom to 200% or larger text; reduced motion; the **3D viewer** (orbit, pan, fly by keyboard) and keyboard vertex editing, which the row already lists as remaining; the Design canvas beyond placing a wall; the Charcoal skin; windows narrower than 834 px (U-06 covers those); real Windows high contrast (this is Chromium's forced-colors emulation); text over images or gradients (counted as uncertain: see the scan, not judged); the thickness of Chrome's own focus ring in pixels. The probes are mine and are not an audited tool; the "label in name" check is a string test; the colour-alone heuristic by style names was discarded after the pixel measurement disagreed with it. The WCAG 2.2 criteria named here are a yardstick, not a conformance claim.

## What I opened, and what I did not

**Opened (the final files, regenerated on `126d1248e`, each checked against the claim made about it):**
- `../2026-11-09-u05-analysis-looks/runs/tip/forced-colors/desktop-1280x800/02-takeoff.png` (the five tabs look alike; the current tab and the sub-tab have no marker), `tab-2-takeoff.png` (the focus ring on Visualise is visible), `04-estimate.png` (fields keep dark borders; no marker on the open price-book tab);
- `../2026-11-09-u05-analysis-looks/runs/tip/grayscale/desktop-1280x800/02-takeoff.png` (the current tab keeps a fill and an underline; the rail toggle is a dark chip with a light icon) and `05-checks.png` (statuses are words);
- `../2026-11-08-u05-analysis-cited-design-keyboard/runs/desktop-1280x800/01-cross-hair.png` (the Design plan with its cross-hair, the dark announcement bar, a thin grey-green ring at the plan's edge);
- from earlier runs of the keyboard-only script on `b6683c9d2` (their files are kept; the final run `runs/final` has the same steps and the same Tab counts and was not opened): `../2026-11-08-u05-analysis-keyboard-only/runs/tip8/tablet-834x1112/03-run-measured.png` (the 4.00 m run, the cross-hair snapped to the line end, its announcement, the plan's blue ring), `runs/tip8/desktop-1280x800/02-scale-locked.png` (LOCKED, 1 unit = 0.01 m), `runs/tip6/desktop-1280x800/04-price-book-saved.png` (the saved Keyboard price book) and `runs/tip4/tablet-834x1112/04-price-book-saved.png` (the blocked review of the fourth run, which showed that the date had been typed wrongly).

**Not opened:** 23 of the 28 looks captures (the tablet ones, Drawings, Design and Checks in forced colors, Drawings, Design and Estimate in grayscale, the other three Tab stops); the four captures per size of the final keyboard-only run; 13 of the 14 captures of the cited design keyboard journey, all 8 of the cited keyboard points journey, all of the cited contrast journey, and the captures of the cited and of the collecting focus walk; the captures of the other probes. For those I rely on the result files and counts named above.

New text is ASCII except the byte-identical cited copies and the diffs that quote them.

## Pins, expiry and gates

- Branch `feature/proof-u05-analysis-1109`, at the integration tip `126d1248e` (wave 129; it contains the U-06 fixes, merged by the chief as wave 127). No file under `src/` was edited: the final chain recorded `src status: 0 uncommitted line(s)` at its start (`chains/final-chain.log`). **No gates were run**, because nothing under `src/` changed.
- First pass on `b6683c9d2`, then every job re-run in place on `126d1248e` (ten jobs, all DONE: `chains/final-chain.log`). What changed between the two passes: nothing in the verdict. The four cited journeys gave the same results (PASS, FAIL, PASS, PASS); the accessibility summary `../2026-11-09-u05-analysis-a11y/probe/summary.out.txt` is IDENTICAL (empty `diff`); the 24 lines of the pixel cue run are identical; the keyboard-only journey is identical step by step (24 of 24 at both sizes, 174 and 162 Tab presses, no browser errors); the collecting focus walk is identical except that tablet Visualise counted 32 Tab stops instead of 37 (0 problems in both; not explained). The first-pass result files were kept outside the repository for the comparison and are not committed.
- Cited harnesses are byte-identical copies (`cmp`), run unchanged: contrast, focus walk, keyboard points, design keyboard. Derived copies, with exact diffs: the collecting focus walk (`../2026-11-09-u05-analysis-focus-collect/browser/diffs/focus-walk.mjs.diff`).
- No new suite, no register edit, no new package, nothing installed.

## Expiry

Run on the committed tip after this commit; the result is added here by the next commit.
