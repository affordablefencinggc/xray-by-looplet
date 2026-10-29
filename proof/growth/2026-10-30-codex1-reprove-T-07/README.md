# T-07 re-proof: assembly breakdown

Run date: 2026-10-30 (local).
Code under test: `f4a90fc08fa7d78052f66d6b6cb4503afb72d346` on `feature/exchange-i13-preview`.
Result: PASS at desktop 1280x800 and tablet 834x1112; zero browser errors.

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-29-wave13-reprove-T-07/browser/t07-chrome-audit.mjs` (SHA-256 `e66afc6b8a87b2b15cddd29de5713a1fc6b48cac46a67b94deddeb8958376c49`).
The run used real mouse clicks and keyboard entry against synthetic geometry.

Command: `node proof/growth/2026-10-30-codex1-reprove-T-07/browser/t07-chrome-audit.mjs http://127.0.0.1:8136/`.
JSON: `browser/t07-assembly-breakdown.json`. It records the full code commit, both viewports, all six screenshot hashes, the breakdown checks, and zero browser errors.

## Results and hand checks

Both viewports show 7 design elements, 9 material lines, and 19 unresolved items before assumptions are declared. For Wall 1, 21.075 m2 net area with 5% waste gives 21.075 x 1.05 = 22.12875 m2, displayed as 22.129 m2 to order. At 110 mm thickness, volume is 21.075 x 0.110 = 2.31825 m3, displayed as 2.318 m3. At 1800 kg/m3, the exact product is 4172.85 kg; the UI and JSON display 4172.8 kg at one decimal precision. Declaring density and the supplier quote resolves two items (19 to 17), and the assumptions remain after reload.

All six captures in `runs/` were opened and read. The desktop and tablet figures match the result JSON.

## Proposed register wording

T-07 remains verified on code commit `f4a90fc08fa7d78052f66d6b6cb4503afb72d346`. The breakdown lists all elements and assumptions, updates Wall 1 quantities from declared density and waste, and retains those assumptions after reload.

Pin: Code commit `f4a90fc08fa7d78052f66d6b6cb4503afb72d346`. Code: `src/studio/architect/assemblyBreakdown.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/materialBridge.ts`; `src/studio/architect/geometry.ts`. Re-proof: `proof/growth/2026-10-30-codex1-reprove-T-07/README.md`.

Limit: the density and quote are synthetic assumptions, not a sourced supplier claim. This is a headless development-browser proof. It makes no production, native, or hardware claim.

