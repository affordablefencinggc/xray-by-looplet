# U-05 analysis: the accessibility scan (2026-11-09)

Proof only; nothing here ticks a row; Jev review is pending and nothing here is an approval. The reading and the verdict are in `../2026-11-09-u05-analysis/README.md`; this folder holds the probe and its results.

## What it measures

`browser/a11y-scan.mjs` opens a synthetic drawing and visits nine screens (Drawings, Takeoff, Takeoff > Quantities and components, Design, Design > Architectural workspace, Visualise, Estimate, Checks, Settings) at 1280x800 and 834x1112. Look only: it moves between screens and presses one Tab; nothing is saved, sent or deleted. On each screen:

- **Names:** Chromium's accessibility tree (CDP `Accessibility.getFullAXTree`): every visible interactive node with an empty name, a symbol-only or one-character name, and names repeated four or more times. Plus "label in name" (WCAG 2.5.3) for real controls only.
- **Focus:** every focusable control (up to 140 a screen; the most on one screen was 99) is focused after a real Tab key press; its computed style (and its `::before` and `::after`) is compared before and after, and the indicator is classed as Chrome's own ring (`uaRing`), an outline, a shadow, a pseudo-element bar, a change only, or none; the contrast of an outline or shadow against its background; whether the control is wholly hidden when focused (5x5 grid of points, none hits it: the cited focus walk's test), partly covered, or has its outline cut by a clipping ancestor.
- **Text contrast:** every visible text element, colour with the opacity of its ancestors against the composited background, 4.5:1 (3:1 for large text). A background image or gradient makes a reading uncertain: counted, not judged.
- **Non-text contrast:** text fields, selects and areas (border, or fill, against the surround, 3:1); icon-only buttons (glyph colour against background).
- **Colour alone:** groups of siblings with an aria state (`aria-pressed`, `aria-selected`, `aria-current`, `aria-checked`) compared by the NAMES of the style properties that differ. This is a heuristic and the pixel measurement in `../2026-11-09-u05-analysis-looks` replaced it for the verdict (see below).
- **Structure:** `lang`, title, landmarks, skip links, headings, dialogs.

`browser/a11y-scan.mjs --forced` runs the same screens in forced colors and keeps only the state groups and the structure (`a11y-scan-forced.json`; its contrast and focus numbers are not meaningful in that mode and are removed). `probe/summarise-a11y.mjs` prints the per-screen table and the distinct findings from the result files (`probe/summary.out.txt`).

## Results (the final run, on the integration tip `126d1248e`)

`browser/a11y-scan-tip.json` and `.out.txt`; the table of every screen is the head of `probe/summary.out.txt`. The headline numbers:

- Names: **0 empty, 0 symbol-only** on all 18 screen-size combinations; 28 to 97 interactive nodes a screen.
- Focus: **0 controls with no indicator**; **one control wholly hidden when focused: `button.workspace-diagnostics-toggle` under `button.live-assistant-launcher`, on four screens at 1280x800, none at 834x1112**; 1 to 6 controls a screen partly covered (resize strips under the rail toggles, 20 or 21 of 25 grid points visible); outlines cut by a clipping ancestor: the Design plan (2 px), two Visualise collapse toggles and the bottom resize grip (1 to 5 px).
- Text: 2 distinct texts under AA (`.size-handle-hint` 3.25:1, `.top-row-contains` 3.9:1), both caused by opacity (without it 4.73:1); all other texts at 4.62:1 or more.
- Non-text: every text field measured under 3:1 (6 of 6 on Takeoff, 2 of 2, 10 of 10, 1 of 1, 25 of 25, 2 of 2, 2 of 2 on the others; border #aea493 at 1.94 to 2.46:1); one icon-only button reads 1.09:1 and is a probe limit (see below).
- Label in name: 4 controls.
- Structure: `lang` en; the title is always "X-Ray by Looplet"; 0 `main` landmarks and 0 skip links on all nine screens; `h1` on four screens; no headings on Visualise; no dialogs; no skipped heading levels.
- State groups: 19 distinct groups; none colour-only by the style-name heuristic (and the same in forced colors, which is why the heuristic was replaced by pixels).

## The probe was corrected after its first run (said plainly)

The first run (`a11y-scan-tip-first-run.json`, kept) reported things that are not defects. What I found and fixed before trusting any number: Chrome's default focus ring has computed width 1 px and was reported as "thin" (it is drawn thicker; class `uaRing` now); the resize bars' indicator is a `::after` bar, which the first version did not read (reported as "no indicator" on four controls a screen); "covered" used the centre point, stricter than the cited walk's 5x5 grid (partly covered strips were reported as hidden); an outline with a negative offset was counted as reaching outside its box; controls inside a disabled button were judged (a 2.02:1 "Enter" hint); the state-group map was keyed by a string made from the parent element, so every group collapsed into one; and "label in name" counted landmark labels and select option lists. The version of the probe that produced the final result files has all of these corrected (`a11y-scan-tip-before-label-fix.json` is the run between the grouping fix and the label fix, kept).

One reading is still wrong and is named, not counted: `button.rail-assistant-toggle` ("Collapse assistant rail") reads **1.09:1** (colour `rgb(242, 237, 227)` on the page background) because its light chip is drawn by a `::before` gradient (`assistantRail.css:87`) whose colours the probe does not read; the grayscale capture shows a dark chip with a light icon (opened), so it is not reported as a defect.

## What this does not prove

Chromium's accessibility tree is an independent reader but not NVDA, JAWS or VoiceOver; the contrast reading does not judge text over images or gradients (counted as uncertain: 1 element a screen on most screens and 34 on Design > Architectural workspace at 1280x800; the count is in each screen's `textContrast.uncertainBackground`); only the cream skin and the default state of each screen were scanned; hover, open menus, error states and dialogs other than Settings were not; "label in name" is a string test; the focus sample is the focusable controls of the visible screen, not a Tab walk (the cited walk and its collecting copy do that).
