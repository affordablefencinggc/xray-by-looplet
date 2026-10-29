# T-07 re-proof on wave 8 (2026-10-29, w-plan)

Row: **T-07 Assembly breakdown**

Why: the wave 8 tree changes files this row lists since its last pin `b8bb1d4e`: src/studio/architect/ArchitectWorkspace.tsx.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `e73ecfd8` (the chief's merge/wave-1029i tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave8`, a merge of integration e36bd114 and e73ecfd8 whose whole tree is identical to e73ecfd8 (`git diff e73ecfd84 HEAD` is empty). `@pdf-lib/fontkit` 1.1.1 installed with `--no-save --ignore-scripts` (Daniel's approval, FINISH-LINE.md). No product code changed. Own vite dev server on 127.0.0.1:8139; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/t07-chrome-audit.mjs`, copied unchanged from proof/growth/2026-10-29-reprove-T-07/browser.
- Command: `node proof/growth/2026-10-29-wave8-reprove-T-07/browser/t07-chrome-audit.mjs http://127.0.0.1:8139/`; exit 0; log `browser/t07-chrome-audit.log`; evidence `browser/t07-assembly-breakdown.json`.

## Results and hand checks

Both sizes: 7 elements, 9 material lines, 19 unresolved. Declaring density 1800, waste 5%, supplier quote and revision R2 on Wall 1: net 21.075 m2, order 21.075 x 1.05 = 22.129 m2, volume 21.075 x 0.110 = 2.318 m3, weight 2.31825 x 1800 = 4172.8 kg; unresolved 19 -> 17; still declared after a reload.

Against the previous evidence: no difference.

## Captures

6 captures in `runs/`; opened: desktop 02-breakdown-after-declaring (Wall 1 21.075 m2 net, 22.129 to order, 2.318 m3, 4172.8 kg, 17 unresolved), tablet 03-after-reload (the same).

## Proposed register text (append to the row)

Code commit `e73ecfd8`. Code: `src/studio/architect/assemblyBreakdown.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/materialBridge.ts`; `src/studio/architect/geometry.ts`. Re-proof: `proof/growth/2026-10-29-wave8-reprove-T-07/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
