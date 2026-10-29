# C-14 re-proof on wave 11 (2026-10-29, w-plan)

Row: **C-14 Undo and redo history**

Why: the wave 11 tree changes a file this row lists since its last re-proof at `e73ecfd8`: src/studio/architect/ArchitectWorkspace.tsx (U-05 Design keyboard placement, `658f414f` and `d55a5de0`: Enter goes through place() and pickAt(), and a mouse click in Select now goes through the same pickAt(); the snap marker no longer takes pointer events; `src/studio/canvasKeyboard.css` makes the plan user-select: none).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `36ca2052` (the chief's merge/wave-1029m tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave11`, a `--no-ff` merge of integration 07a71cc8 and 36ca2052 whose tree is identical to 36ca2052 outside the wave 11 proof packages. Nothing installed (no dependency list changed). No product code changed; the evidence records no source change. Own vite dev server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs` and warmed with two page loads; installed Chrome, headless; real pointer and keyboard input. The harness process's TEMP pointed at a scratch folder outside the repository, deleted after the run.
- Harness: `browser/undo-history.mjs`, copied unchanged from proof/growth/2026-10-29-wave8-reprove-C-14/browser.
- Command: `node proof/growth/2026-10-29-wave11-reprove-C-14/browser/undo-history.mjs http://127.0.0.1:8139/`; exit 0, first attempt; log `browser/undo-history.log`; evidence `browser/undo-history.json`.
- Design plan (U-05): This harness presses the mouse on the plan twice to draw a line, each press at a model point converted to the screen just before it is made, then undoes and redoes with Control+Z and Control+Y. It drags no marquee and selects no text; the line was drawn exactly as before.

## Results and hand checks

Both sizes: a line drawn with real mouse picks stored (-1500,1200)-(1500,1200); revision 2 with undo [1]; the same after a reload; Ctrl+Z gives revision 3 with 1 line and redo [2]; Ctrl+Y gives revision 4 with 2 lines and undo [3].

Against the previous evidence (`proof/growth/2026-10-29-wave8-reprove-C-14`): no difference once ids, times and hashes are set aside (the new line's random id differs).

## Captures

8 captures in `runs/`; opened: desktop 03-after-undo ("Undid: add line", one line, Redo: add line), tablet 04-after-redo ("Redid: add line", two lines, Undo: add line).

## Proposed register text (append to the row)

Code commit `36ca2052`. Code: `src/studio/architect/history.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/history.test.ts`. Re-proof: `proof/growth/2026-10-29-wave11-reprove-C-14/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
