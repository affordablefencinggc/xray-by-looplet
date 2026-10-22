# Visualise opening view, sharp logo and loading spinner

Reported by Daniel on 2026-10-22: after opening a document and clicking Visualise nothing opens
and the page says "No placed CAD components to show"; the top-left logo had gone blurry; and the
spinning Looplet logo no longer showed when something was loading.

## Reproduced first

- `before-visualise-pdf-empty.png`: a plain PDF opened, then Visualise. The 3D viewer opens on
  "Source-linked components", which only CAD drawings can fill, so a PDF lands on an empty page.
  The tab that does work for a PDF ("Existing building visualisation") was one click away and
  unmarked.
- The header logo was `public/looplet-mark.png`, extracted from a 77 x 54 pixel screenshot and
  enlarged to 512 pixels, so it was soft at any size.
- The spinning mark existed but only appeared at the top right, only while the project restored.
  Tracing a PDF with the Python engine, reading a drawing and framing walls never showed it.

## Changes

- `src/studio/modelPaneMode.ts` (+ test): Visualise opens on the building traced from the plan
  for a PDF, and on source-linked components for a CAD drawing. A tab the user picks always wins.
- `src/studio/LiveWireframeViewer.tsx`: when no 3D model can be built it now says what to do:
  lock the sheet's scale under Takeoff, then press Regenerate from current PDF.
- `public/looplet-mark*.png`: rebuilt from the sharp 476 px Looplet logo (`loopletai/public/logo.png`,
  read only), recoloured slate for the light header, with 64, 128 and 192 px sizes and a `srcSet`
  in `src/studio/LoopletMark.tsx` so it is crisp at 1x, 2x and 3x.
- `src/studio/busyIndicator.ts` (+ test): one place that says the app is working. The header logo
  at the top left now spins whenever the project is restoring, a drawing is being read, the Python
  plan trace or wall framing is running, or project activity is in progress. The old top-right
  spinner is removed. Reduced-motion users still get no animation.

## Evidence

- `h0/src-tests.log`: full `node scripts/run-src-tests.mjs`, exit 0 (229 tests); `npx tsc
  --noEmit` reported no errors.
- Unit tests: `modelPaneMode.test.ts` (3) and `busyIndicator.test.ts` (2).
- Browser at 1280x800, device scale 2, real Chrome: the header mark is idle with no animation
  (`logo-idle-2x.png`), spins with animation `looplet-spin-return` when busy
  (`logo-busy-2x.png`), stops when cleared; during startup restoration it spun (1 of 35 samples)
  and during opening a PDF and Visualise it spun (6 of 60 samples). The Visualise tab for the PDF
  is the building view straight away (`after-visualise-pdf-opens-building.png`).

## Limits

- A screenshot cannot show rotation; the spinning state is shown by the computed animation name and
  the class, plus the sampled counts above. Please look at it in the running app.
- The building view for the demo fixture still says no model: that sheet has no verified scale. A
  real scaled PDF was not part of this check.
- Not a register row; no tick. Jev review pending.
