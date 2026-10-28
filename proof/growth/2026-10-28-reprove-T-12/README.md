# T-12 re-proof, 2026-10-28 (w-reprove)

Row: **T-12 Manual, model and AI quantity provenance** - User can distinguish
and review each quantity origin.

Why: listed as expired (`ArchitectWorkspace.tsx`, `SyncDesignMaterials.tsx`
changed after 175120a2). The chief asked for a re-run and a new Code commit
line.

Result: **PASS**.

## What was run

- Code commit `6bdf2f330`; run at branch commit a570ed16 (no change under
  src relative to 6bdf2f33). Own vite dev server on 127.0.0.1:8137.
- Harness: `browser/t12-model-origin.mjs`, a copy of
  `proof/growth/2026-10-22-t12-model-origin/browser/t12-model-origin.mjs`
  with only its output folder changed. Assertions unchanged.
- Command: `node proof/growth/2026-10-28-reprove-T-12/browser/t12-model-origin.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:53.

## Results (both sizes)

- Demonstration design, revision 2: 9 Assembly breakdown lines, register
  "9 not synced", each line "Origin: Model-derived from authored geometry,
  design revision 2 - Not in the material register yet".
- Confirmed sync: "9 review pending".
- A wall edit moves the design revision 2 -> 3 (Wall 1 net face area
  21.075 m2 -> 23.790 m2): "9 out of date", lines read "In the register, but
  from an earlier design revision".
- Sync again: 9 review pending. Reviewing one row in the register with a
  note: "8 review pending - 1 reviewed"; Wall 1 reads "In the register and
  reviewed"; unchanged after a reload. Zero browser errors.

## Captures (8; 5 opened and inspected)

`runs/<size>/01-before-sync.png`, `02-after-sync.png`, `03-out-of-date.png`,
`04-one-reviewed-after-reload.png` (desktop 01, 03, 04; tablet 02, 04 opened).

## Proposed register text (append to the T-12 row)

Code commit `6bdf2f33`. Code: `src/studio/architect/quantityProvenance.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/SyncDesignMaterials.tsx`; `src/studio/architect/materialBridge.ts`; `src/studio/architect/quantityProvenance.test.ts`. Re-proof: `proof/growth/2026-10-28-reprove-T-12/README.md`.

## Limits

As in the row: the three origins sit on different screens. Headless Chrome.
No production, native or customer-data claim. Jev review pending; not an
approval.
