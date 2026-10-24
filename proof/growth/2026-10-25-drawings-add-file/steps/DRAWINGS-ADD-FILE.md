# An Add drawing button beside Sheet controls

Not a register row. Found in the Chrome re-walk 12 (`proof/growth/2026-10-24-chrome-checklist/RESULTS.md`): once a drawing is open, tablet had
no Open plans or Open drawing button anywhere on screen. The left list that holds Open plans is not shown at tablet width, so the only route
to a second drawing was Ctrl+K then "Open a drawing".

## What changed

`src/studio/Studio.tsx` (SheetsPane): a button "Add drawing" in the heading row beside "Sheet controls" opens the same file chooser as
Open plans. It is named differently from Open plans so the existing journeys that look for Open plans by name are unaffected.

## Proof

- Browser, desktop 1280x800 and tablet 834x1112, real pointer events and a real file chooser: `browser/add-drawing.json` and `runs/`. The button is
  on the first screen (exactly one); choosing a second PDF through it gives a register listing both files (Source drawing selector) with the
  new one active (2 sheets); choosing the first file again gives its 14 sheets back. Capture inspected: `runs/tablet-834x1112/02-second-drawing-added.png`.
- Red run against a build without the change (`browser/add-drawing-red.json`): there is no Add drawing button.
- `npx tsc --noEmit` clean; full src suite 450 tests, 0 failures; the layout-fixes and UI entry-points journeys still pass at both sizes.

## Limits

- The button is in the heading row, so it scrolls away with the page; it is not pinned.
- Mouse and file chooser only; no real touch device.
- No Jev review, no production or native claim.
