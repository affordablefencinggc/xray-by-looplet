# D-02 re-proof on wave 11 (2026-10-29, w-plan)

Row: **D-02 Sheet register rename**

Why: the wave 11 tree changes a file this row lists since its last re-proof at `d0a5cdab`: src/studio/Studio.tsx (B-02 module save status, `eb345d88`: the header's save chip reads the save status the design, the bill of materials state and the fencing recipes report, and says "Not saved: needs attention" when one did not save).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `36ca2052` (the chief's merge/wave-1029m tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave11`, a `--no-ff` merge of integration 07a71cc8 and 36ca2052 whose tree is identical to 36ca2052 outside the wave 11 proof packages. Nothing installed (no dependency list changed). No product code changed; the evidence records no source change. Own vite dev server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs` and warmed with two page loads; installed Chrome, headless; real pointer and keyboard input. The harness process's TEMP pointed at a scratch folder outside the repository, deleted after the run.
- Harness: `browser/d02-rename.mjs`, copied unchanged from proof/growth/2026-10-29-b02-reprove-D-02/browser (w-lifecycle's copy of proof/growth/2026-10-29-wave9-reprove-D-02's harness; it also deletes each throwaway Chrome profile after its run).
- Command: `node proof/growth/2026-10-29-wave11-reprove-D-02/browser/d02-rename.mjs http://127.0.0.1:8139/`; exit 0, first attempt; log `browser/run.log`; evidence `browser/d02-rename.json`.

## Results and hand checks

Both sizes: sheet 1 of the synthetic three-page plan renamed "Ground floor plan" with the Architecture discipline; the name shows in the sheet list and in Measure, where the existing run, the manual trace and the saved view stay on the renamed sheet; after a reload the register still shows the new name and group.

Against the previous evidence (`proof/growth/2026-10-29-b02-reprove-D-02`): no difference once ids, times and hashes are set aside.

## Captures

8 captures in `runs/`; opened: desktop 03-measure-after-rename ("01 Ground floor plan" selected in Measure, the run and the trace on it, scale locked at 1 unit = 0.01 m), tablet 04-after-reload (register: Architecture, Ground floor plan, original page 1, 1 saved view).

## Proposed register text (append to the row)

Code commit `36ca2052`. Code: `src/studio/SheetManager.tsx`; `src/studio/sheetLifecycle.ts`; `src/studio/useSheetLifecycle.ts`; `src/studio/Studio.tsx`; `src/studio/sheetLifecycle.test.ts`. Re-proof: `proof/growth/2026-10-29-wave11-reprove-D-02/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
