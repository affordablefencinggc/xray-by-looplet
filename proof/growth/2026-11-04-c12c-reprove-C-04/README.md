# C-04 re-proof (w-editor): typed entry, after C-12 (c) the Note click tool

Run date: 2026-11-04 (local).
Code under test: the working tree of `feature/editor-c12-note-click-tool` (clone C:/repos/xray-engine-w-editor) at `6da31cb9ea55215620d098b5f8253ac122ab4eb2` (C-12 (c) merged with the integration tip `08f4aa64e`, wave 53); the source tree was clean while the harnesses ran (only the temporary manifest line for the new suite was modified, which is outside src).
Result: PASS at desktop 1280x800 and tablet 834x1112: C-04 current Chrome retest passed at desktop-1280x800-r4 and tablet-834x1112-r4..

## Why this re-run

C-12 (c) changed ArchitectWorkspace.tsx (the Note tool, its click handling and its toolbar button) and ArchitectInspector.tsx (a prop for the Notes panel), which this row lists, so the register row's proof expired (proof-expiry on the branch: C-03, C-04, C-05, C-06, C-09, C-14, T-07, T-12 and D-07 expired, 48 of 57 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-i10-reprove-C-04/` (each file compared with cmp: equal): `browser/c04-chrome-audit-r4.mjs` (SHA-256 `909b1eb7a467405f20fc0a65db43d6762c88a6c393d97968eef2f9f694f7a99b`). Command, against this clone's own vite dev server on port 8127 restarted after the merge, headless Chromium, TEMP inside the clone: `node proof/growth/2026-11-04-c12c-reprove-C-04/browser/c04-chrome-audit-r4.mjs http://127.0.0.1:8127/`. Console output in `browser/c04-chrome-audit-r4.out.txt`; evidence JSON browser/browser-results-r4.json.

## Comparison with the last run

Evidence compared with the earlier package's with times, host, random ids and floating point noise taken out (node_modules/.cache/normalised-compare.mjs): no difference. Captures: 10 captures: 1 byte for byte equal to the earlier run's, 9 differ (compared by SHA-256). By the pixel diff: desktop 01, 02 and 04 differ in 232 to 276 pixels in a 7 px strip (x 1122-1167, y 361-367) and desktop 03-refused-entry in 13,473 pixels (x 28-1197, y 481-544); the five tablet captures in 15,872 to 16,304 pixels (x 28-751, mostly the toolbar band). I opened the earlier and the new tablet-834x1112-r4/03-refused-entry.png of C-04: the same state in both (the same refusal text, the Wall tool, the entry box with 0), and the visible differences are the new Note button in the drawing toolbar between Free dimension and Room tag, which moves the buttons after it and the 'Active tool' text, and a different random wall id; the Note button is this change. The other differing captures were measured, not opened.

## Proposed register wording

C-04 remains verified on code commit `6da31cb9ea55215620d098b5f8253ac122ab4eb2`. Its behaviour is unchanged; C-12 (c) adds a Note tool to the toolbar and a click path in the workspace, which this row does not cover.

Pin: Code commit `6da31cb9ea55215620d098b5f8253ac122ab4eb2`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/typedEntry.test.ts`. Re-proof: `proof/growth/2026-11-04-c12c-reprove-C-04/README.md`. New behaviour: `proof/growth/2026-11-04-c12c-note-click-tool/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
