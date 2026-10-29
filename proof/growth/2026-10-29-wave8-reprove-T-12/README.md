# T-12 re-proof on wave 8 (2026-10-29, w-plan)

Row: **T-12 Quantity origin**

Why: the wave 8 tree changes files this row lists since its last pin `b8bb1d4e`: src/studio/architect/ArchitectWorkspace.tsx.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `e73ecfd8` (the chief's merge/wave-1029i tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave8`, a merge of integration e36bd114 and e73ecfd8 whose whole tree is identical to e73ecfd8 (`git diff e73ecfd84 HEAD` is empty). `@pdf-lib/fontkit` 1.1.1 installed with `--no-save --ignore-scripts` (Daniel's approval, FINISH-LINE.md). No product code changed. Own vite dev server on 127.0.0.1:8139; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/t12-model-origin.mjs`, copied unchanged from proof/growth/2026-10-29-reprove-T-12/browser.
- Command: `node proof/growth/2026-10-29-wave8-reprove-T-12/browser/t12-model-origin.mjs http://127.0.0.1:8139/`; exit 0; log `browser/t12-model-origin.log`; evidence `browser/t12-model-origin.json`.

## Results and hand checks

Both sizes: 9 Assembly breakdown lines read "Model-derived from authored geometry, design revision 2 - Not in the material register yet" (9 not synced); a confirmed sync gives 9 review pending; a wall edit moves the design to revision 3 (Wall 1 net 21.075 -> 23.790 m2; volume 23.790 x 0.110 = 2.617 m3) and all 9 read out of date; syncing again gives 9 review pending; reviewing one register row gives 8 pending and 1 reviewed, unchanged after a reload.

Against the previous evidence: no difference.

## Captures

8 captures in `runs/`; opened: desktop 03-out-of-date (9 out of date, Wall 1 23.790 m2, design revision 3), tablet 04-one-reviewed-after-reload (8 pending, 1 reviewed).

## Proposed register text (append to the row)

Code commit `e73ecfd8`. Code: `src/studio/architect/quantityProvenance.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/SyncDesignMaterials.tsx`; `src/studio/architect/materialBridge.ts`; `src/studio/architect/quantityProvenance.test.ts`. Re-proof: `proof/growth/2026-10-29-wave8-reprove-T-12/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
