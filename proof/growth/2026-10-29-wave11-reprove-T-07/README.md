# T-07 re-proof on wave 11 (2026-10-29, w-plan)

Row: **T-07 Assembly breakdown**

Why: the wave 11 tree changes a file this row lists since its last re-proof at `e73ecfd8`: src/studio/architect/ArchitectWorkspace.tsx (U-05 Design keyboard placement, `658f414f` and `d55a5de0`: Enter goes through place() and pickAt(), and a mouse click in Select now goes through the same pickAt(); the snap marker no longer takes pointer events; `src/studio/canvasKeyboard.css` makes the plan user-select: none).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `36ca2052` (the chief's merge/wave-1029m tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave11`, a `--no-ff` merge of integration 07a71cc8 and 36ca2052 whose tree is identical to 36ca2052 outside the wave 11 proof packages. Nothing installed (no dependency list changed). No product code changed; the evidence records no source change. Own vite dev server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs` and warmed with two page loads; installed Chrome, headless; real pointer and keyboard input. The harness process's TEMP pointed at a scratch folder outside the repository, deleted after the run.
- Harness: `browser/t07-chrome-audit.mjs`, copied unchanged from proof/growth/2026-10-29-wave8-reprove-T-07/browser.
- Command: `node proof/growth/2026-10-29-wave11-reprove-T-07/browser/t07-chrome-audit.mjs http://127.0.0.1:8139/`; exit 0, first attempt; log `browser/t07-chrome-audit.log`; evidence `browser/t07-assembly-breakdown.json`.
- Design plan (U-05): This harness waits for the plan and then works in the Materials & cost fields (click, select the field's text, type); it does not press on the plan or drag a marquee.

## Results and hand checks

Both sizes: 7 elements, 9 material lines, 19 unresolved. Declaring density 1800, waste 5%, supplier quote and revision R2 on Wall 1: net 21.075 m2, order 21.075 x 1.05 = 22.129 m2, volume 21.075 x 0.110 = 2.318 m3, weight 2.31825 x 1800 = 4172.8 kg; unresolved 19 -> 17; still declared after a reload.

Against the previous evidence (`proof/growth/2026-10-29-wave8-reprove-T-07`): no difference.

## Captures

6 captures in `runs/`; opened: desktop 02-breakdown-after-declaring (Wall 1 21.075 m2 net, waste 5%, 22.129 to order, 2.318 m3, density 1800, 4172.8 kg, rate Brick supplier quote 7 R2, 17 unresolved), tablet 03-after-reload (the same).

## Proposed register text (append to the row)

Code commit `36ca2052`. Code: `src/studio/architect/assemblyBreakdown.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/materialBridge.ts`; `src/studio/architect/geometry.ts`. Re-proof: `proof/growth/2026-10-29-wave11-reprove-T-07/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
