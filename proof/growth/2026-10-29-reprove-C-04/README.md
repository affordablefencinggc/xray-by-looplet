# C-04 re-proof, 2026-10-29 (w-reprove)

Row: **C-04 Numeric and relative entry**

Why: Expired (ArchitectWorkspace.tsx changed after 8f89bede).

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/c04-chrome-audit-r4.mjs`, a copy of the Chrome checker's harness (proof/growth/2026-10-28-chrome-audit-C-04/browser); its fixed base URL (port 8135) is now argv[2], nothing else changed.
- Command: `node proof/growth/2026-10-29-reprove-C-04/browser/c04-chrome-audit-r4.mjs http://127.0.0.1:8137/`
  exit 0; log `browser/c04-chrome-audit-r4.log` ends "C-04 current Chrome retest passed at desktop-1280x800-r4 and tablet-834x1112-r4"; evidence `browser/browser-results-r4.json` (0 console and 0 page errors).

## Results and hand checks

Both sizes, typed with the keyboard: `0,0` then `4500<30` stores (0,0)-(3897.114, 2250): 4500 cos 30 = 3897.114, 4500 sin 30 = 2250; length 4500.000, angle 30.0000. `@-800,600` gives (3097.114, 2850), length sqrt(800^2+600^2) = 1000. `3000<-90` gives (3097.114, -150) (2850 - 3000). `1200,3400` is exact. `abc`, `@0,0` and `0` are refused with the entry hint and add no wall. A bare `2500` along an aim 40 degrees off the axis snaps to the 30 degree step: (1200,3400) + 2500 (cos 30, sin 30) = (3365.064, 4650). All five walls identical after a reload.

## Captures

10 captures in `runs/<size>-r4/`; opened: desktop 01-length-and-angle (inspector 3897.114 / 2250, length 4499.9997), tablet 03-refused-entry ("A typed length must be greater than 0...") and tablet 05-after-reload (five walls).

## Proposed register text (append to the C-04 row)

Code commit `b8bb1d4e`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/typedEntry.test.ts`. Re-proof: `proof/growth/2026-10-29-reprove-C-04/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
