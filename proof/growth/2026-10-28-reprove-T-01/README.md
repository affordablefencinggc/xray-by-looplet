# T-01 re-proof, 2026-10-28 (w-reprove)

Row: **T-01 Scale calibration per sheet** - Known distance measures correctly
after rotation and reload.

Why: the ticked row named no code commit (`no-pin`). Its 2026-10-18 proof
(SC-04e) imported the PDF and placed points through the store in script, at
1440x1000. Daniel's decision of 2026-10-28: re-run on current code and pin,
or send back to partial.

Result: **PASS**.

## What was run

- Code commit `6bdf2f330` (integration tip); the harness ran at branch
  commit 33f8884d, which differs only by proof files (`srcChanges: ""`).
  Clone `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned`.
  Own vite dev server on 127.0.0.1:8137.
- Fixture reused unchanged:
  `proof/growth/2026-10-18-audit-to-az/fixtures/rotation-calibration-two-sheet-synthetic.pdf`
  (sha256 `f598ba9a...b2e6e2`): page 1 is 600 x 800 pt with a labelled line
  from (100,400) to (500,400), 400 pt long, marked "4.00 m"; page 2 is
  800 x 600 pt.
- Harness: `browser/t01-rotate-calibrate.mjs`, NEW. Real file chooser, the
  Rotate right button, keyboard typing of 4, and real mouse picks on the
  rotated page with the canvas confirmed under each pick
  (`document.elementFromPoint` is the CANVAS).
- Command: `node proof/growth/2026-10-28-reprove-T-01/browser/t01-rotate-calibrate.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:24; log ends "T-01 acceptance passed at
  desktop-1280x800 and tablet-834x1112."
- Harness development, stated plainly: the first attempts lost a pick because
  the point lay under the sticky header and tool bar (at 1280x800 the Run
  tool bar is taller than the calibration one; at 834x1112 the page had
  scrolled to the calibration panel). Each pick now scrolls its own point to
  the middle of the clear area and asserts the canvas is under it.

## Numbers checked by hand

- Rotation: a clockwise quarter turn of a 600 x 800 page shows 800 x 600;
  the rendered image is 1600 x 1200 px (2 px per pt). The line's ends
  (100,400) and (500,400) in top-left page coordinates show at (400,100) and
  (400,500) in the turned frame: a vertical line at half the width.
- Calibration picks (turned-frame pt): desktop (399.98, 99.88) to
  (399.98, 499.49) = 399.61 pt; tablet (400, 99.93) to (400, 499.71) =
  399.78 pt. 4 m over 399.61 pt = 0.010010 m per pt, which the panel shows as
  "1 unit = 0.01001 m". The picks are within 0.4 pt (0.1%) of the true ends.
- Page 2 kept 0 degrees, no candidate and no lock, while page 1's stored
  calibration stayed {rotation 90, locked}.
- After a reload: same document id and sha256, page 1 still at 90 degrees
  and locked; Rotate is disabled on the calibrated page.
- The run drawn on the line after the reload snapped to the same two points
  and reads **4.00 m** ("Run 01 - sheet 1, 4.00 m"); stored length 4. Hand
  check: 399.61 pt x 0.010010 m/pt = 4.000 m. Measured from the line's true
  ends (400 pt) the same scale would give 4.004 m; the 0.1% difference is the
  pick placement, not the scale.
- Zero browser errors.

## Captures (all 10 opened and inspected)

`runs/<size>/01-page-1-rotated.png` (Page rotation 90, the line vertical,
label "Sheet 1 - known dimension is 400 PDF points = 4.00 m" turned),
`02-calibration-picked.png` (Ready to lock), `03-page-2-own-orientation.png`
(page 2 at 0 degrees, uncalibrated), `04a-run-picked.png` (after reload, Run
picks on the line, Rotate disabled), `04-measured-after-reload.png` (LOCKED,
Run 01 4.00 m).

## Code the behaviour depends on

`src/studio/calibration.ts`; `src/studio/store.ts`; `src/studio/DocumentPreview.tsx`;
`src/studio/documentViewport.ts`; `src/studio/Studio.tsx` (the row's list plus
`documentViewport.ts`, which maps points through the quarter turn).

## Proposed register text (append to the T-01 row)

Code commit `6bdf2f33`. Code: `src/studio/calibration.ts`; `src/studio/store.ts`; `src/studio/DocumentPreview.tsx`; `src/studio/documentViewport.ts`; `src/studio/Studio.tsx`. Re-proof: `proof/growth/2026-10-28-reprove-T-01/README.md`.

## Limits

One synthetic two-page PDF, clockwise turn only. Headless Chrome; no packaged
desktop claim. No production, native, hardware or customer-data claim. Jev
review pending; not an approval.
