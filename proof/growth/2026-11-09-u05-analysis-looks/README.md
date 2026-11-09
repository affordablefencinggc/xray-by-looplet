# U-05 analysis: forced colors and grayscale, looked at and measured (2026-11-09)

Proof only; nothing here ticks a row; Jev review is pending and nothing here is an approval. The reading is in `../2026-11-09-u05-analysis/README.md`. Look only: nothing is saved, sent or deleted.

## What it is

- `browser/looks.mjs`: two emulations at 1280x800 and 834x1112 after opening a synthetic drawing, one capture of each of Drawings, Takeoff, Design, Estimate and Checks, plus (forced colors) the keyboard focus ring on the first four Tab stops of Takeoff. **Forced colors:** Chromium `forcedColors: "active"` (the page's own colours and shadows replaced by the system palette, as in Windows high contrast; every forced-colors capture records `forcedColorsMatches: true`). **Grayscale:** a `grayscale(1)` filter on the page. 28 captures in `runs/tip/<mode>/<size>/`.
- `browser/forced-cues.mjs`: a pixel measurement. For each group of controls that show a current or pressed state it screenshots the current element and an inactive sibling, decodes both PNGs in the page (a canvas, so no image library is needed) and compares the mean colour of the four 3 px edge strips and of the top-left corner block; a difference over 12 on any channel counts as a visible non-text cue. Run in normal colours (the control: the cues should exist) and in forced colors. The first heuristic for this question compared style NAMES in `../2026-11-09-u05-analysis-a11y` and said every group had other cues even in forced colors; the capture of Takeoff in forced colors disagreed (the five tabs look alike), so the pixels were measured.

## Result (`browser/forced-cues-tip.json`, `.out.txt`), the largest channel difference current against inactive sibling

| Group | normal (bottom, top, left, right, corner) | forced colors | cue in forced colors? |
|---|---|---|---|
| main workflow tabs (Takeoff) | 210, 10, 16, 24, 10 | 0, 0, 0, 0, 0 | **no** |
| Takeoff sub-tabs (Measure) | 12, 12, 12, 12, 12 | 0, 0, 0, 0, 0 | **no** (and a faint cue in normal colours, 12) |
| Design tools (Select) | 135, 91, 129, 134, 172 | 3, 3, 5, 5, 15 | a faint one (corner 15) |
| Design tabs (Drawing studio) | 136, 92, 129, 125, 172 | 1, 1, 5, 5, 15 | a faint one (corner 15) |
| Settings skin (Cream) | 134, 212, 187, 113, 249 | 2, 2, 0, 6, 0 | **no** |

The same numbers at both sizes. The Snap toggle group had no inactive sibling on screen and was skipped. The cue of the main tabs is `box-shadow: inset 0 -3px` plus a background (`workflowNavigation.css:46`), which forced colors removes.

## Captures opened, and what each showed

- `runs/tip/forced-colors/desktop-1280x800/02-takeoff.png`: the five workflow tabs look alike, the current one (Takeoff) has no fill or underline; the sub-tab "Measure" is not marked either.
- `runs/tip/forced-colors/desktop-1280x800/tab-2-takeoff.png`: the keyboard focus ring is visible in forced colors, a dark-purple outline around the focused tab (`auto 1px rgb(55, 0, 110)`, from the capture's recorded element).
- `runs/tip/forced-colors/desktop-1280x800/04-estimate.png`: text fields keep dark borders; the Price books tabs show no marker for the open tab.
- `runs/tip/grayscale/desktop-1280x800/02-takeoff.png`: the current tab keeps a grey fill and a dark underline, the current sub-tab a box; the disabled "Pick two points" and "Lock scale" are fainter; the assistant rail toggle is a dark chip with a light icon.
- `runs/tip/grayscale/desktop-1280x800/05-checks.png`: statuses are words ("BLOCKED", "Ready", "Not evidenced", "SHA-256"), so nothing relies on colour.

**Not opened:** the other 23 captures (the tablet captures, Drawings, Design and Checks in forced colors, Drawings, Design and Estimate in grayscale, the other three Tab stops); for those I rely on the pixel table and the recorded focused elements (`looks-tip.json`).

## What this does not prove

Chromium's forced-colors emulation is not Windows high contrast on a real machine (system palette, theme choice, image handling differ); a three-pixel strip and a corner block are a cue test and not a visibility test (a faint cue of 15 may or may not be seen); only the cream skin was looked at; grayscale by a filter is not a person with a colour-vision difference.
