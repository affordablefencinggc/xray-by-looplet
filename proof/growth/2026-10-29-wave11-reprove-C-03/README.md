# C-03 re-proof on wave 11 (2026-10-29, w-plan)

Row: **C-03 Object snaps and tracking**

Why: the wave 11 tree changes a file this row lists since its last re-proof at `e73ecfd8`: src/studio/architect/ArchitectWorkspace.tsx (U-05 Design keyboard placement, `658f414f` and `d55a5de0`: Enter goes through place() and pickAt(), and a mouse click in Select now goes through the same pickAt(); the snap marker no longer takes pointer events; `src/studio/canvasKeyboard.css` makes the plan user-select: none).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `36ca2052` (the chief's merge/wave-1029m tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave11`, a `--no-ff` merge of integration 07a71cc8 and 36ca2052 whose tree is identical to 36ca2052 outside the wave 11 proof packages. Nothing installed (no dependency list changed). No product code changed; the evidence records no source change. Own vite dev server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs` and warmed with two page loads; installed Chrome, headless; real pointer and keyboard input. The harness process's TEMP pointed at a scratch folder outside the repository, deleted after the run.
- Harness: `browser/c03-object-snaps.mjs`, copied unchanged from proof/growth/2026-10-29-wave8-reprove-C-03/browser.
- Command: `node proof/growth/2026-10-29-wave11-reprove-C-03/browser/c03-object-snaps.mjs http://127.0.0.1:8139/`; exit 0, first attempt; log `browser/c03-object-snaps.log`; evidence `browser/c03-object-snaps.json`.
- Design plan (U-05): This harness presses the mouse on the plan: for each of the four snaps it moves the mouse onto the target and presses and releases there, with the snap marker drawn under the cursor. The marker no longer takes pointer events; every pick landed as before (the stored figures and the screen points of each pick are the same as in wave 8). It drags no marquee and selects no text.

## Results and hand checks

Both sizes: each pick lands 3,2 px off its target. Midpoint (0,0); intersection (1500,0) with L 1118.0 mm (sqrt(500^2 + 1000^2) = 1118.03 from (1000,1000)); endpoint (-3000,0); perpendicular (2500,0) with L 1000.0 mm. Stored lines exactly (0,0)-(0,1500), (1000,1000)-(1500,0), (-3000,0)-(-3000,1500), (2500,1000)-(2500,0).

Against the previous evidence (`proof/growth/2026-10-29-wave8-reprove-C-03`): no difference once times and hashes are set aside.

## Captures

10 captures in `runs/`; opened: desktop 02-intersection (snap marker on (1500,0), status "intersection L 1118.0 mm Selected: 1 reference line"), tablet 04-perpendicular (status "perpendicular L 1000.0 mm" at X 2500.0, Y 0.0).

## Proposed register text (append to the row)

Code commit `36ca2052`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/architect.test.ts`. Re-proof: `proof/growth/2026-10-29-wave11-reprove-C-03/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
