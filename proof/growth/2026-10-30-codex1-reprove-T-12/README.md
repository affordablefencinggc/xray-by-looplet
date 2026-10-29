# T-12 re-proof: quantity origin

Run date: 2026-10-30 (local).
Code under test: `f4a90fc08fa7d78052f66d6b6cb4503afb72d346` on `feature/exchange-i13-preview`.
Result: PASS at desktop 1280x800 and tablet 834x1112; zero browser errors.

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-29-wave13-reprove-T-12/browser/t12-model-origin.mjs` (SHA-256 `a1ab9594670494ca520eb73a45f9679408734380b1193448ec20073fbe9e11c1`). The run used real mouse interactions and keyboard entry on a synthetic design and material-register fixture.

Command: `node proof/growth/2026-10-30-codex1-reprove-T-12/browser/t12-model-origin.mjs http://127.0.0.1:8136/`.
JSON: `browser/t12-model-origin.json`. It records the full code commit, both viewports, five checks per viewport, eight screenshot hashes, and zero browser errors.

## Results and hand checks

At revision 2 the 9 model-derived material lines are not yet synced to the register. Sync creates 9 review-pending rows. Editing Wall 1 moves the design to revision 3; its net area changes from 21.075 to 23.790 m2 and its volume is 23.790 x 0.110 = 2.6169 m3, displayed as 2.617 m3. The 9 register rows become out of date. Re-sync restores 9 review-pending rows; reviewing one and reloading leaves 8 pending and 1 reviewed.

All eight captures in `runs/` were opened and read. Desktop and tablet show the same revision, out-of-date, and review states.

## Proposed register wording

T-12 remains verified on code commit `f4a90fc08fa7d78052f66d6b6cb4503afb72d346`. Model-derived quantities carry the design revision through sync, become out of date after an edit, and retain review status after reload.

Pin: Code commit `f4a90fc08fa7d78052f66d6b6cb4503afb72d346`. Code: `src/studio/architect/quantityProvenance.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/SyncDesignMaterials.tsx`; `src/studio/architect/materialBridge.ts`; `src/studio/architect/quantityProvenance.test.ts`. Re-proof: `proof/growth/2026-10-30-codex1-reprove-T-12/README.md`.

Limit: this is a headless development-browser proof on synthetic design and register data. It makes no production, native, or hardware claim.
