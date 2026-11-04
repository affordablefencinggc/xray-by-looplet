# C-14 re-proof (w-editor): undo and history, after C-12 (c) the Note click tool

Run date: 2026-11-04 (local).
Code under test: the working tree of `feature/editor-c12-note-click-tool` (clone C:/repos/xray-engine-w-editor) at `6da31cb9ea55215620d098b5f8253ac122ab4eb2` (C-12 (c) merged with the integration tip `08f4aa64e`, wave 53); the source tree was clean while the harnesses ran (only the temporary manifest line for the new suite was modified, which is outside src).
Result: PASS at desktop 1280x800 and tablet 834x1112: C-14 PASS: 2 viewports, 8 screenshots, keyboard undo/redo survived reload.

## Why this re-run

C-12 (c) changed ArchitectWorkspace.tsx (the Note tool, its click handling and its toolbar button) and ArchitectInspector.tsx (a prop for the Notes panel), which this row lists, so the register row's proof expired (proof-expiry on the branch: C-03, C-04, C-05, C-06, C-09, C-14, T-07, T-12 and D-07 expired, 48 of 57 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-i10-reprove-C-14/` (each file compared with cmp: equal): `browser/undo-history.mjs` (SHA-256 `f42b9fb558427a321f62cdc704764937568e25d76e0a4111945ad965e9e7e337`). Command, against this clone's own vite dev server on port 8127 restarted after the merge, headless Chromium, TEMP inside the clone: `node proof/growth/2026-11-04-c12c-reprove-C-14/browser/undo-history.mjs http://127.0.0.1:8127/`. Console output in `browser/undo-history.out.txt`; evidence JSON browser/undo-history.json.

## Comparison with the last run

Evidence compared with the earlier package's with times, host, random ids and floating point noise taken out (node_modules/.cache/normalised-compare.mjs): no difference. Captures: 8 captures: 0 byte for byte equal to the earlier run's, 8 differ (compared by SHA-256). By the pixel diff: desktop in 13,652 to 17,247 pixels (x 27-1195, y 352-650), tablet in 15,741 to 15,882 (x 28-752, y 439-737). None was opened; the cause is likely the new Note button (see C-04's README) but I did not verify it for this row.

## Proposed register wording

C-14 remains verified on code commit `6da31cb9ea55215620d098b5f8253ac122ab4eb2`. Its behaviour is unchanged; C-12 (c) adds a Note tool to the toolbar and a click path in the workspace, which this row does not cover.

Pin: Code commit `6da31cb9ea55215620d098b5f8253ac122ab4eb2`. Code: `src/studio/architect/history.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/history.test.ts`. Re-proof: `proof/growth/2026-11-04-c12c-reprove-C-14/README.md`. New behaviour: `proof/growth/2026-11-04-c12c-note-click-tool/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
