# How much of each working surface is on the first screen

Read-only survey, 25 Oct 2026, on the integration branch at `c0658e1a` (the Drawings resize limits are in). Nothing was changed.
`SURVEY.md` in this folder (taken earlier, at `7eb34dd9`) measured the largest surface and its share of the window; this note measures what a person
sees when each screen opens: how many pixels of the surface are inside the scrolling area without scrolling, and how much sits above it. The
harness is `browser/panel-sizes-survey.mjs`; the numbers are in `browser/panel-sizes-survey.json`; the ten captures in `runs/` are first screens, unscrolled.
Real clicks, desktop 1280x800 and tablet 834x1112, a synthetic one-page plan (`2026-10-25-plan-trace-locked-scale/fixture`). For Visualise a real 3D model was
built (the scale locked with two clicks on the plan's scale bar), so the canvas is the real one.

"Scrolling area" is the part of the window between the tab rows and the fixed Diagnostics bar: 575 to 588 px on desktop, 888 to 945 px on tablet.

## Desktop 1280x800

| Screen | Working surface | Size | Starts at y | On the first screen | Above it |
|---|---|---|---|---|---|
| Takeoff > Measure, scale not set | plan | 596x454 | 640 | 115 px (25%) | 472 px |
| Takeoff > Measure, scale locked | plan | 596x454 | 423 | 332 px (73%) | 255 px |
| Visualise > 3D viewer, model built | 3D canvas | 1278x480 | 562 | 193 px (40%) | 394 px |
| Design > Architectural workspace | plan, and 3D beside it | 513x400, 473x400 | 634 | 121 px (30%) | 454 px |
| Design > Source annotations | plan | 996x469 | 410 | 345 px (74%) | 230 px |
| Estimate > Priced worksheet tab | the priced lines | - | 1736 px below the top of the scrolling area | 0 px | 1736 px |

## Tablet 834x1112

| Screen | Working surface | Size | Starts at y | On the first screen | Above it |
|---|---|---|---|---|---|
| Takeoff > Measure, scale not set | plan | 810x573 | 621 | 446 px (78%) | 453 px |
| Takeoff > Measure, scale locked | plan | 810x573 | 404 | 573 px (100%) | 236 px |
| Visualise > 3D viewer, model built | 3D canvas | 832x667 | 632 | 435 px (65%) | 464 px |
| Design > Architectural workspace | plan | 583x360 | 664 | 360 px (100%) | 484 px |
| Design > Architectural workspace | 3D model, under the plan | 583x319 | 1025 | 42 px (13%) | 845 px |
| Design > Source annotations | plan | 810x620 | 417 | 620 px (100%) | 237 px |
| Estimate > Priced worksheet tab | the priced lines | - | 1494 px below the top of the scrolling area | 0 px | 1494 px |

## What sits above each surface (from the captures)

- **Takeoff > Measure (scale not set), desktop:** the printed-scale card, a snapping note, two rows of tool buttons, a "Measurement paused" card, a "Set the
  scale to start measuring" card and the "Saved views" row. The two cards say the same thing twice. Locking the scale removes about 220 px of that.
- **Visualise > 3D viewer:** the sub-tab row, the "Active job" row (69 px), the heading row with its controls (89 px on desktop), a status line plus the wall
  framing message (three lines), then the canvas's own header with the view buttons and the Show chips (about 100 px). The canvas is 480 px tall on
  desktop and 667 px on tablet in this run, so on desktop only the top of the 3D model is on the first screen.
- **Design > Architectural workspace:** the sketch header (114 px), the tab row (49 px), the "Before / proposed preview" bar (70 to 80 px), the tool row
  (49 px, 84 px on tablet), the precision row (48 px) and the view row. On desktop the plan and the 3D model both start at y 634, 121 px above the window's
  fixed bottom bar; on tablet the 3D model sits under the plan and is almost entirely below the first screen.
- **Estimate > Priced worksheet:** Industry worksheets, the Price books header and tabs, two paragraphs, "Prepare a draft quote PDF", Preliminaries and site
  allowances (about 600 px, offsets 706 to 1321), then Supplier quote comparison, and only then the priced lines ("No priced lines yet" at offset 1736 on
  desktop, 1494 on tablet). A "Go to: Draft quote | Preliminaries | Supplier comparison" row already jumps down the page, but nothing jumps to the lines.
  In the side panel the "2D measured plan" is a small thumbnail with its floating toolbar over it (373x119 in the earlier survey; see the Estimate captures).

## What already exists

- `AdjustableTopRow` collapses or resizes a top menu row (up to 240 px, remembered per project): the app header, the two navigation rows, the 3D viewer's
  controls row, the model-source row and the site row. It is not used on the Takeoff cards, the Design rows, the Visualise job and status rows, or the
  Estimate panels.
- The drag bar (`SizeHandle`) sizes the surface under it. It is used only on Drawings > Sheets & files. A bar under a surface does not help while the
  surface itself starts below the fold; the stack above is the problem on Takeoff, Design and Visualise.

## Recommendation (nothing done yet; waiting for the chief)

Worst by what is visible on desktop: Takeoff before the scale is set (25%), Design (30%), Visualise (40%). Estimate is a different problem (a long page of panels,
not a plan).

1. **Takeoff > Measure:** show one line instead of the two paused / set-the-scale cards and move the printed-scale card into the Calibration panel; let the tool
   rows collapse with `AdjustableTopRow`. Expected: the plan starts near y 420 before the scale is set (about 330 px visible, as after locking).
2. **Design > Architectural workspace:** put the header and tab rows, and the tool and precision rows, in `AdjustableTopRow` so they collapse to a thin bar.
   Expected on desktop: the plan and the 3D model start near y 400 instead of 634, 355 px visible instead of 121.
3. **Visualise:** fold the status line and framing message into the existing "How this model was generated" notice and let the canvas follow the window height.
4. **Estimate:** add a "Priced lines" jump beside the existing "Go to" row.

I would do 1 and 2 first. Each re-proves the rows that list `Studio.tsx` and the files it touches.

## Limits

One synthetic plan and one window pair; the Estimate worksheet was measured with no priced lines (with lines it is longer). The 3D model is the approximate trace
of a synthetic plan ("automatic-approximate"). Verified in the live development browser only; no production, native or hardware claim; Jev review is pending.
