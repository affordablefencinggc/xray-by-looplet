# C-14 re-proof on wave 8 (2026-10-29, w-plan)

Row: **C-14 Undo and redo history**

Why: the wave 8 tree changes files this row lists since its last pin `b8bb1d4e`: src/studio/architect/ArchitectWorkspace.tsx.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `e73ecfd8` (the chief's merge/wave-1029i tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave8`, a merge of integration e36bd114 and e73ecfd8 whose whole tree is identical to e73ecfd8 (`git diff e73ecfd84 HEAD` is empty). `@pdf-lib/fontkit` 1.1.1 installed with `--no-save --ignore-scripts` (Daniel's approval, FINISH-LINE.md). No product code changed. Own vite dev server on 127.0.0.1:8139; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/undo-history.mjs`, copied unchanged from proof/growth/2026-10-29-reprove-C-14/browser.
- Command: `node proof/growth/2026-10-29-wave8-reprove-C-14/browser/undo-history.mjs http://127.0.0.1:8139/`; exit 0; log `browser/undo-history.log`; evidence `browser/undo-history.json`.

## Results and hand checks

Both sizes: a line drawn with real mouse picks stored (-1500,1200)-(1500,1200); revision 2 with undo [1]; the same after a reload; Ctrl+Z gives revision 3 with 1 line and redo [2]; Ctrl+Y gives revision 4 with 2 lines and undo [3].

Against the previous evidence the figures are identical; the new line's random id differs, and on the tablet the plan sits 6 px higher.

## Captures

8 captures in `runs/`; opened: desktop 03-after-undo ("Undid: add line", one line, Redo: add line), tablet 04-after-redo ("Redid: add line", two lines).

## Proposed register text (append to the row)

Code commit `e73ecfd8`. Code: `src/studio/architect/history.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/history.test.ts`. Re-proof: `proof/growth/2026-10-29-wave8-reprove-C-14/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
