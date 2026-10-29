# T-12 re-proof on wave 11 (2026-10-29, w-plan)

Row: **T-12 Quantity origin**

Why: the wave 11 tree changes a file this row lists since its last re-proof at `e73ecfd8`: src/studio/architect/ArchitectWorkspace.tsx (U-05 Design keyboard placement, `658f414f` and `d55a5de0`: Enter goes through place() and pickAt(), and a mouse click in Select now goes through the same pickAt(); the snap marker no longer takes pointer events; `src/studio/canvasKeyboard.css` makes the plan user-select: none).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `36ca2052` (the chief's merge/wave-1029m tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave11`, a `--no-ff` merge of integration 07a71cc8 and 36ca2052 whose tree is identical to 36ca2052 outside the wave 11 proof packages. Nothing installed (no dependency list changed). No product code changed; the evidence records no source change. Own vite dev server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs` and warmed with two page loads; installed Chrome, headless; real pointer and keyboard input. The harness process's TEMP pointed at a scratch folder outside the repository, deleted after the run.
- Harness: `browser/t12-model-origin.mjs`, copied unchanged from proof/growth/2026-10-29-wave8-reprove-T-12/browser.
- Command: `node proof/growth/2026-10-29-wave11-reprove-T-12/browser/t12-model-origin.mjs http://127.0.0.1:8139/`; exit 0, first attempt; log `browser/t12-model-origin.log`; evidence `browser/t12-model-origin.json`.
- Design plan (U-05): This harness waits for the plan and edits the wall through a height field (click, Control+A inside the field, type); it does not press on the plan or drag a marquee.

## Results and hand checks

Both sizes: 9 Assembly breakdown lines read "Model-derived from authored geometry, design revision 2 - Not in the material register yet" (9 not synced); a confirmed sync gives 9 review pending; a wall edit moves the design to revision 3 (Wall 1 net 21.075 -> 23.790 m2; volume 23.790 x 0.110 = 2.617 m3) and all 9 read out of date; syncing again gives 9 review pending; reviewing one register row gives 8 pending and 1 reviewed, unchanged after a reload.

Against the previous evidence (`proof/growth/2026-10-29-wave8-reprove-T-12`): no difference.

## Captures

8 captures in `runs/`; opened: desktop 03-out-of-date (9 out of date, Wall 1 23.790 m2 net and 2.617 m3, design revision 3, "In the register, but from an earlier design revision"), tablet 04-one-reviewed-after-reload (8 review pending, 1 reviewed; Wall 1 "In the register and reviewed").

## Proposed register text (append to the row)

Code commit `36ca2052`. Code: `src/studio/architect/quantityProvenance.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/SyncDesignMaterials.tsx`; `src/studio/architect/materialBridge.ts`; `src/studio/architect/quantityProvenance.test.ts`. Re-proof: `proof/growth/2026-10-29-wave11-reprove-T-12/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
