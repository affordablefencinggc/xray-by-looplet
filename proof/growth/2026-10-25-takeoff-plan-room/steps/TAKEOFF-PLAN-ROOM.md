# The Takeoff plan box follows the window height

Second of the candidate fixes in `proof/growth/2026-10-25-panel-sizes/SURVEY.md` (the first was the Visualise canvas). On Takeoff > Measure the plan was 15% of the
window on desktop.

## Before

`.measure-document-preview` had `min-height: 360px` (`src/styles.css`). At 1280x800 the box was 596x360 and the plan, fitted by height, was only 359x254 with 237 px of
blank space beside it.

## What changed

`src/styles.css`: `.measure-document-preview { flex: 1; min-height: clamp(360px, 66vh, 640px); }` so the box is at least 360 px, 66% of the window and at most 640 px, and the
plan can fill its width. The narrow-screen rule (420 px below 760 px wide) is unchanged.

## Proof

- Browser, desktop 1280x800 and tablet 834x1112: `browser/takeoff-room.json` and `runs/`. Desktop: box 528 px tall, plan 564x399 (was 359x254), 32 px blank at the sides.
  Tablet: box 640 px, plan 755x534. Capture inspected: `runs/desktop-1280x800/01-takeoff-plan.png`.
- Red run against a build without the change (`browser/takeoff-room-red.json`): box 360 px, plan 359x254, 237 px of blank beside it.
- `npx tsc --noEmit` clean; full src suite 450 tests, 0 failures; `proof:expiry` clean; the scale-locking journeys that click on this plan (locked scale, Visualise gate) still pass at both sizes.

## Limits

- The plan is still below about 500 px on a short desktop window: the cards above it (scale card, snapping note, tool buttons, "Measurement paused", "Set the scale", "Saved views") are unchanged,
  so on the first screen the plan shows about 230 px. It is bigger once the person scrolls. Collapsing those cards is not done.
- On a very tall window the cap of 640 px applies, and below 760 px wide the narrow-screen rule applies.
- Only the box was changed; measuring tools (pan, zoom, snapping) were not re-walked in Chrome by another chat.
- No Jev review, no production or native claim.
