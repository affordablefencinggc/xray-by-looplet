# U-07 declared display scaling levels (and U-03's pixel-ratio boundary) (w-services, 2026-10-29)

Branch `feature/ux-high-dpi` in `C:\repos\xray-engine-w-services`, on top of
`feature/ux-first-screen-fit` (6559669c9). Proof only: no source change.

## Declared levels

Desktop 1280x800 CSS pixels at device pixel ratio 1, 1.25, 1.5 and 2: what Windows display scaling
of 100, 125, 150 and 200 per cent gives on 1280x800, 1600x1000, 1920x1200 and 2560x1600 screens.
Tablet 834x1112 at 2 (an iPad). Captures are saved at device resolution (2560x1600 at 2x).

## What is checked at every level (headless Chrome, real clicks and keys)

- The empty project shows all six job steps above the bottom bar.
- With a synthetic plan open (`proof/growth/2026-10-18-audit-to-az/fixtures/rotation-calibration-two-sheet-synthetic.pdf`):
  the Commands list, the Keyboard shortcuts list, the Settings panel and the Project dialog each sit
  wholly inside the viewport, with the heading visible, the close control under the pointer where it
  is drawn, and no clipped text.
- In Takeoff > Measure the plan image has at least one image pixel per device pixel (3.79, 3.03,
  2.53, 1.9 at desktop 1 to 2x; 1.5 at tablet 2x) and the measuring overlay canvas is drawn at the
  device pixel ratio (1.0 everywhere).

## Evidence

- `browser/high-dpi.mjs`, `.json`, `runs/`, `tests/browser-green.log`: PASS at all five levels, 7
  checks and 6 captures each, 0 browser errors. Captures read: every 2x desktop capture, the tablet
  Settings and Project captures, and the 1.25x shortcut list; the figures above are from the JSON.
- `tests/browser-red.log`, `runs-red/`: with a stylesheet injected that widens dialogs and the
  Settings panel to 1400 px (standing in for a layout regression), every level goes red ("02-commands
  is not wholly inside the viewport"); the capture shows the dialog's Close button off screen.

## Limits (both rows stay partial)

- No second physical monitor and no window moved between monitors of different scaling (U-03's and
  U-07's multi-monitor half): headless Chrome cannot do this.
- Browser zoom (Ctrl+plus) is not a declared level: it changes the CSS viewport away from the two
  sizes the evidence rules allow.
- Measured outside the declared levels: at 3x (phones) the plan image falls to 0.97 and the measuring
  overlay to 0.67 device pixels per pixel, because the PDF raster is fixed at twice the page's points
  and the overlay canvas is capped at 2x. Not changed: 3x is outside the declared levels and the cap
  protects the drawing path.
- Remaining boundary: multi-monitor moves and scaling above 200 per cent are not proven.

## Proposed register wording

U-07: "State: partial (w-services 2026-10-29; Jev review pending). Declared scaling levels: desktop
1280x800 at 100, 125, 150 and 200 per cent and tablet 834x1112 at 200 per cent. At each, the six
job steps are above the fold, the Commands and Keyboard shortcuts lists, the Settings panel and the
Project dialog sit wholly on screen with their close control reachable and no clipped text, and the
plan and its measuring overlay are drawn at or above device resolution; the journey goes red at every
level when the dialogs are widened past the screen. Proof only. Proof:
`proof/growth/2026-10-29-ux-high-dpi/README.md`. Remaining boundary: no second monitor or move
between monitors, and nothing above 200 per cent (at 300 per cent the overlay is drawn at two thirds of
device resolution)."
U-03: append "Device pixel ratios 1 to 2 at both sizes are now proven
(`proof/growth/2026-10-29-ux-high-dpi/README.md`); a second physical monitor is still not tested."
