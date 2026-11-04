# D-07 re-proof (w-editor): title blocks, after C-12 (c) the Note click tool

Run date: 2026-11-04 (local).
Code under test: the working tree of `feature/editor-c12-note-click-tool` (clone C:/repos/xray-engine-w-editor) at `6da31cb9ea55215620d098b5f8253ac122ab4eb2` (C-12 (c) merged with the integration tip `08f4aa64e`, wave 53); the source tree was clean while the harnesses ran (only the temporary manifest line for the new suite was modified, which is outside src).
Result: PASS at desktop 1280x800 and tablet 834x1112: D-07 acceptance passed at desktop-1280x800 and tablet-834x1112..

## Why this re-run

C-12 (c) changed ArchitectWorkspace.tsx (the Note tool, its click handling and its toolbar button) and ArchitectInspector.tsx (a prop for the Notes panel), which this row lists, so the register row's proof expired (proof-expiry on the branch: C-03, C-04, C-05, C-06, C-09, C-14, T-07, T-12 and D-07 expired, 48 of 57 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-d12cr-reprove-D-07/` (each file compared with cmp: equal): `browser/d07-title-blocks.mjs` (SHA-256 `480d6bad0a527ff8899aab7b0bdf6b012d77ccdfd71dc63330b3f9ee2f811bb5`). Command, against this clone's own vite dev server on port 8127 restarted after the merge, headless Chromium, TEMP inside the clone: `node proof/growth/2026-11-04-c12c-reprove-D-07/browser/d07-title-blocks.mjs http://127.0.0.1:8127/`. Console output in `browser/d07-title-blocks.out.txt`; evidence JSON browser/d07-title-blocks.json.

## Comparison with the last run

Evidence compared with the earlier package's with times, host, random ids and floating point noise taken out (node_modules/.cache/normalised-compare.mjs): no difference. Captures: 10 captures: 5 byte for byte equal to the earlier run's, 5 differ (compared by SHA-256). By the pixel diff: the five desktop captures are byte for byte equal; the five tablet captures differ in 55,052 to 55,823 pixels in a bottom band (x 27-806, y 915-1066). I opened the earlier and the new tablet 01-short-values.png: the same sheet, title block and drawing in both, and the new one shows the heading 'LandXML 1.2 civil exchange' of wave 52 (I-05) above the External CAD references card, which moves that card down; that is not this change. The other four were measured, not opened.

## Proposed register wording

D-07 remains verified on code commit `6da31cb9ea55215620d098b5f8253ac122ab4eb2`. Its behaviour is unchanged; C-12 (c) adds a Note tool to the toolbar and a click path in the workspace, which this row does not cover.

Pin: Code commit `6da31cb9ea55215620d098b5f8253ac122ab4eb2`. Code: `src/studio/architect/titleBlock.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/ArchitectInspector.tsx`; `src/studio/architect/titleBlock.test.ts`. Re-proof: `proof/growth/2026-11-04-c12c-reprove-D-07/README.md`. New behaviour: `proof/growth/2026-11-04-c12c-note-click-tool/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
