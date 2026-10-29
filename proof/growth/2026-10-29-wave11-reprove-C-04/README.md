# C-04 re-proof on wave 11 (2026-10-29, w-plan)

Row: **C-04 Numeric and relative entry**

Why: the wave 11 tree changes a file this row lists since its last re-proof at `e73ecfd8`: src/studio/architect/ArchitectWorkspace.tsx (U-05 Design keyboard placement, `658f414f` and `d55a5de0`: Enter goes through place() and pickAt(), and a mouse click in Select now goes through the same pickAt(); the snap marker no longer takes pointer events; `src/studio/canvasKeyboard.css` makes the plan user-select: none).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `36ca2052` (the chief's merge/wave-1029m tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave11`, a `--no-ff` merge of integration 07a71cc8 and 36ca2052 whose tree is identical to 36ca2052 outside the wave 11 proof packages. Nothing installed (no dependency list changed). No product code changed; the evidence records the tree's commit and a clean source tree. Own vite dev server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs` and warmed with two page loads; installed Chrome, headless; real pointer and keyboard input. The harness process's TEMP pointed at a scratch folder outside the repository, deleted after the run.
- Harness: `browser/c04-chrome-audit-r4.mjs`, copied unchanged from proof/growth/2026-10-29-wave8-reprove-C-04/browser.
- Command: `node proof/growth/2026-10-29-wave11-reprove-C-04/browser/c04-chrome-audit-r4.mjs http://127.0.0.1:8139/`; exit 0, first attempt; log `browser/c04-chrome-audit-r4.log`; evidence `browser/browser-results-r4.json`.
- Design plan (U-05): This harness types into the exact entry box and moves the mouse over the plan to aim a bare length; it does not press on the plan or drag a marquee. Its Control+A presses select the text inside the entry and angle boxes, not on the plan, so user-select: none on the plan does not touch them.

## Results and hand checks

Both sizes, typed: `0,0` then `4500<30` stores (0,0)-(3897.114, 2250): 4500 cos 30 = 3897.114, 4500 sin 30 = 2250. `@-800,600` gives (3097.114, 2850), a 1000 mm offset (sqrt(800^2 + 600^2)). `3000<-90` gives (3097.114, -150) (2850 - 3000). `1200,3400` is exact. `abc`, `@0,0` and `0` are refused with the entry hint and add no wall. A bare `2500` aimed 40 degrees off the axis snaps to 30 degrees: (1200,3400) + 2500 (cos 30, sin 30) = (3365.064, 4650). All five walls identical after a reload.

One visible change that the evidence does not hold: the inspector's Wall length box now reads 4500, where wave 8 showed 4499.9997. That is wave 11's ArchitectInspector.tsx change (`403ebb28`, the wall length to a thousandth of a millimetre): sqrt(3897.114^2 + 2250^2) = 4499.99972 mm, which is 4500.000 to the thousandth. The evidence records the length computed from the stored ends, 4499.999725, unchanged.

Against the previous evidence (`proof/growth/2026-10-29-wave8-reprove-C-04`): no difference once the run's times, the commit and the capture hashes are set aside.

## Captures

10 captures in `runs/`; opened: desktop 01-length-and-angle (inspector end 3897.114 / 2250, Wall length 4500), tablet 03-refused-entry ("A typed length must be greater than 0. ...", 4 walls).

## Proposed register text (append to the row)

Code commit `36ca2052`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/typedEntry.test.ts`. Re-proof: `proof/growth/2026-10-29-wave11-reprove-C-04/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
