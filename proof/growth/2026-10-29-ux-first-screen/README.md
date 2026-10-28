# U-13 first screen: all six steps above the fold, page keys, and the Live assistant off the plan (w-services, 2026-10-29)

Branch `feature/ux-first-screen-fit` in `C:\repos\xray-engine-w-services`, from integration
3c9f2d913. Code commit: `3165ff9a4`.

## What was wrong (the Chrome checker's 2026-10-28 findings, reproduced here)

1. At 1280x800 the empty project showed the open card above the job guide, so only steps 1, 2 and
   part of 3 were above the bottom bar (measured: step 3 ended at 761, Measure at 826, bar at 755).
2. PageDown with nothing focused moved nothing: the page itself never scrolls, the main panel
   (`.workspace-central-content`) does, and Chrome sends page keys to the document.
3. On a tablet (834x1112) the closed Live assistant launcher floated 24 px up, across the full
   width, over the bottom of the plan panel and the Diagnostics bar (launcher 1043-1088 over a
   panel ending at 1067).

## What changed (defaults, no new mode)

- `Studio.tsx`, `gettingStarted.css`: the open card and the guide are one `first-screen-pair`.
  From 1180 px wide they sit side by side; narrower screens keep the stack, and with the guide
  hidden nothing changes.
- `pageKeyScroll.ts` (new), installed by `Studio.tsx`: with nothing focused, PageUp, PageDown, Home
  and End move the main panel (a screen less a tenth, to the top, to the end). A focused field,
  button or canvas keeps its own keys; held modifiers and handled events are left alone.
- `assistantPanel.css`, `workspace-shell.css`: below 941 px the closed launcher takes the right half
  of the bottom row (as it takes the right column on desktop) and Diagnostics keeps the left half.
- Tests: 4 new in the registered `gettingStarted.test.ts`.

## Evidence

- `tests/red-before-code.log`: new tests red at 3c9f2d913. `tests/red-fix-broken.log`: with the
  focus test inverted, the key test goes red; restored.
- `browser/first-screen.mjs`, `.json`, `runs/`, `tests/browser-green.log`: green at both sizes, 4
  checks and 4 captures per viewport, 0 browser errors. Desktop: steps 1 to 6 end at 596, bar at
  755. After a fresh load with nothing clicked, PageDown moves the panel, Home returns to 0, End
  reaches the end. At the end the panel stops at the bottom row; the launcher and Diagnostics share
  it (tablet: launcher 417-834 at 1067, Diagnostics control ends left of 417). The assistant still
  opens.
- `tests/browser-red-old-layout.log`, `runs-red/*-red-old-layout.png`: with the three stylesheets
  as they were, red at both sizes ("Measure ends at 814, below the bottom bar at 755"; tablet "the
  last content ends at 1067, under the Live assistant bar at 1043").
- `tests/browser-red-no-page-keys.log`, `runs-red/*-red-no-page-keys.png`: with the handler not
  installed, red at both sizes ("PageDown must move the panel (from 0 to 0)").
- Every green capture and the decisive red captures were opened and read.
- Gates on 57c0c0e41: run-src-tests 4863 tests, 4862 pass, 0 fail, 1 skipped; tsc 0; build 0;
  planning 34/34.
- Expiry: Studio.tsx is listed by ticked rows T-01, T-09 and D-02; each was re-run on this code and
  passes at both sizes: `proof/growth/2026-10-29-ux-reprove-{T-01,T-09,D-02}/`. The change also
  touches `assistantPanel.css`, listed by the partial row X-12 (stale already, not re-run).

## Limits

- Side by side needs 1180 px; between 941 and 1179 px wide the stack stays (steps below the fold).
- Harness note: the checker pressed PageDown after a fresh load; a click first makes Chrome deliver
  the key to what was clicked, which hid the fault in my first harness. The final harness reloads.
- Other w-ux rows (U-01 U-02 U-03 U-05 to U-08 U-11 U-12 K-13) are not in this delivery.

## Proposed register wording (U-13)

Append: "First-screen fixes 2026-10-29 (w-services): at desktop 1280x800 the open card and the
six-step guide sit side by side, so every step is above the fold; with nothing focused PageUp,
PageDown, Home and End move the main panel; and on a tablet the closed Live assistant shares the
bottom row with Diagnostics instead of covering the plan. Green at both sizes and red at both sizes
with the old stylesheets or without the key handler; every capture inspected. Code commit
`3165ff9a4`. Proof: `proof/growth/2026-10-29-ux-first-screen/README.md`."
