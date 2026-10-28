# T-09 re-run after the first-screen fix (w-services, 2026-10-29)

Why: code commit `3165ff9a4` (U-13 first-screen fix) changes `src/studio/Studio.tsx`, which this ticked
row lists, so the row reads expired against its pin `6bdf2f33`. The change in Studio.tsx is a
keyboard handler (PageUp, PageDown, Home, End move the main panel only when nothing has focus) and
a wrapper element around the empty-project open card and job guide; nothing this row exercises.

Result: **PASS** at desktop 1280x800 and tablet 834x1112.

- Harness: a copy of `proof/growth/2026-10-28-reprove-T-09/browser/`, unchanged, run on branch
  `feature/ux-first-screen-fit` with the source tree clean (code `3165ff9a4`), dev server 127.0.0.1:8131.
- Evidence: `browser/` (harness), `fixture/`, `runs/*/browser-results.json` and `runs/*/*.png`. Every capture was opened
  and read; the figures match the 2026-10-28 re-proof.
- Proposed register change: the code commit citation for T-09 becomes `3165ff9a4`, with this file as
  the added proof.
- Seen: `review-prior-issue-measure.png` is a full-page screenshot, so below the 800 or 1112 pixel
  app it shows only page background; that is the harness, not the app.
