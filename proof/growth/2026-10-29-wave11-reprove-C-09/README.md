# C-09 re-proof on wave 11 (2026-10-29, w-plan)

Row: **C-09 Connected precision geometry**

Why: the wave 11 tree changes a file this row lists since its last re-proof at `e73ecfd8`: src/studio/architect/ArchitectWorkspace.tsx (U-05 Design keyboard placement, `658f414f` and `d55a5de0`: Enter goes through place() and pickAt(), and a mouse click in Select now goes through the same pickAt(); the snap marker no longer takes pointer events; `src/studio/canvasKeyboard.css` makes the plan user-select: none) and src/studio/architect/persistence.ts (B-02, `eb345d88`: the design reports each write to the save status).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `36ca2052` (the chief's merge/wave-1029m tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave11`, a `--no-ff` merge of integration 07a71cc8 and 36ca2052 whose tree is identical to 36ca2052 outside the wave 11 proof packages. Nothing installed (no dependency list changed). No product code changed; the evidence records no source change. Own vite dev server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs` and warmed with two page loads; installed Chrome, headless; real pointer and keyboard input. The harness process's TEMP pointed at a scratch folder outside the repository, deleted after the run.
- Harness: `browser/c09-chrome-retest.mjs`, copied unchanged from proof/growth/2026-10-29-b02-reprove-C-09/browser (w-lifecycle's copy of proof/growth/2026-10-29-wave8-reprove-C-09's harness; it adds only a header line).
- Command: `node proof/growth/2026-10-29-wave11-reprove-C-09/browser/c09-chrome-retest.mjs http://127.0.0.1:8139/ 36ca20528`; exit 0, first attempt; log `browser/c09-chrome-retest.log`; evidence `browser/c09-connected-geometry.json`.
- Design plan (U-05): This harness restores the fixture, clicks Fit, reads the plan's rendered entities and hovers over the fillet arc for the zoom capture; it does not press on the plan, drag a marquee or select text.

## Results and hand checks

Both sizes: the connected precision fixture is restored after a reload with 8 lines and 1 arc, 12 rendered entities and 10 connections, nothing blocked, 0 errors; the fillet is drawn joined to both lines.

Against the previous evidence (`proof/growth/2026-10-29-b02-reprove-C-09`): no difference once ids, times and hashes are set aside.

## Captures

4 captures in `runs/`; opened: desktop 02-connected-plan and tablet 02-fillet-zoom (the fillet joined to both lines, the C-09 connected precision fixture named in Design settings).

## Proposed register text (append to the row)

Code commit `36ca2052`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/precisionSession.fixture.ts`; `src/studio/architect/architect.test.ts`; `src/studio/architect/persistence.ts`; `src/studio/architect/ArchitectWorkspace.tsx`. Re-proof: `proof/growth/2026-10-29-wave11-reprove-C-09/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
