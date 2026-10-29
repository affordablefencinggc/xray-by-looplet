# C-04 re-proof on wave 8 (2026-10-29, w-plan)

Row: **C-04 Numeric and relative entry**

Why: the wave 8 tree changes files this row lists since its last pin `b8bb1d4e`: src/studio/architect/ArchitectWorkspace.tsx.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `e73ecfd8` (the chief's merge/wave-1029i tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave8`, a merge of integration e36bd114 and e73ecfd8 whose whole tree is identical to e73ecfd8 (`git diff e73ecfd84 HEAD` is empty). `@pdf-lib/fontkit` 1.1.1 installed with `--no-save --ignore-scripts` (Daniel's approval, FINISH-LINE.md). No product code changed. Own vite dev server on 127.0.0.1:8139; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/c04-chrome-audit-r4.mjs`, copied unchanged from proof/growth/2026-10-29-reprove-C-04/browser.
- Command: `node proof/growth/2026-10-29-wave8-reprove-C-04/browser/c04-chrome-audit-r4.mjs http://127.0.0.1:8139/`; exit 0; log `browser/c04-chrome-audit-r4.log`; evidence `browser/browser-results-r4.json`. A first attempt timed out on its 20-second first page load against the cold dev server (its first page took 49.7 s to compile); nothing had failed a check. The server was warmed and the harness re-run once, unchanged: the result below is that run.

## Results and hand checks

Both sizes, typed: `0,0` then `4500<30` stores (0,0)-(3897.114, 2250): 4500 cos 30 = 3897.114, 4500 sin 30 = 2250; the inspector shows length 4499.9997 (4500 to the stored 0.001 mm). `@-800,600` gives (3097.114, 2850), a 1000 mm offset (sqrt(800^2+600^2)). `3000<-90` gives (3097.114, -150) (2850 - 3000). `1200,3400` is exact. `abc`, `@0,0` and `0` are refused with the entry hint and add no wall. A bare `2500` aimed 40 degrees off the axis snaps to 30 degrees: (1200,3400) + 2500 (cos 30, sin 30) = (3365.064, 4650). All five walls identical after a reload.

Against the previous evidence the figures are identical. The harness's list of external scripts it stubbed is now empty (it was 2): the grok.com extensions script is no longer injected (wave 4).

## Captures

10 captures in `runs/`; opened: desktop 01-length-and-angle (inspector end 3897.114 / 2250, length 4499.9997), tablet 03-refused-entry ("A typed length must be greater than 0...", wall 4 starts at 3097.114, -150).

## Proposed register text (append to the row)

Code commit `e73ecfd8`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/typedEntry.test.ts`. Re-proof: `proof/growth/2026-10-29-wave8-reprove-C-04/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
