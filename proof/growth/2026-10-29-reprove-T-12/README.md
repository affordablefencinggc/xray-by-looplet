# T-12 re-proof, 2026-10-29 (w-reprove)

Row: **T-12 Manual, model and AI quantity provenance**

Why: Expired by the 10-29 wave (src/studio/architect/ArchitectWorkspace.tsx changed after 6bdf2f33).

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/t12-model-origin.mjs`, a copy of the 2026-10-28 re-proof harness (itself an output-folder-only copy of the 10-22 harness).
- Command: `node proof/growth/2026-10-29-reprove-T-12/browser/t12-model-origin.mjs http://127.0.0.1:8137/`
  exit 0; evidence `browser/t12-model-origin.json` (zero browser errors).

## Results and hand checks

Both sizes: 9 Assembly breakdown lines "Model-derived from authored geometry, design revision 2 - Not in the material register yet" (9 not synced); a confirmed sync gives 9 review pending; a wall edit moves the design revision 2 -> 3 (Wall 1 net 21.075 -> 23.790 m2) and all 9 read out of date; sync again gives 9 review pending; reviewing one register row gives 8 pending and 1 reviewed (Wall 1 "In the register and reviewed"), unchanged after a reload.

## Captures

8 captures; opened desktop 04-one-reviewed-after-reload and tablet 03-out-of-date.

## Proposed register text (append to the T-12 row)

Code commit `b8bb1d4e`. Code: `src/studio/architect/quantityProvenance.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/SyncDesignMaterials.tsx`; `src/studio/architect/materialBridge.ts`; `src/studio/architect/quantityProvenance.test.ts`. Re-proof: `proof/growth/2026-10-29-reprove-T-12/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
