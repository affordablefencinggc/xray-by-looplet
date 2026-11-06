# C-14 re-proof (w-editor): undo and history, run with the Undo label "change constraints" (editingFeedback.ts)

Run date: 2026-11-06 (local).
Code under test: the working tree of `feature/editor-c11-relations` (clone C:/repos/xray-engine-w-editor) at `67987a4e12287f42fd0df3fd5b15dd87996a9c9a` (C-11 wall relations `f3eae3308` and the one-line label change `67987a4e1` on the integration tip `57bd60b95`, wave 80); `git status -- src` was empty while the harness ran.
Result: PASS at desktop 1280x800 and tablet 834x1112: C-14 PASS: 2 viewports, 8 screenshots, keyboard undo/redo survived reload.
Nothing here ticks a row or claims approval. Jev review is pending.

## Why this re-run

The chief asked for it in the same delivery as the label change (wave 80 reply: re-run the C-14 journey unchanged at both sizes as an ordinary re-proof, "so C-14 never sits expired"), expecting the row to list editingFeedback.ts. It does not: C-14's Code list is `history.ts`, `ArchitectWorkspace.tsx` and `history.test.ts`, none of which this work changed, and `node scripts/proof-expiry.mjs --register` on this tip reports C-14 current, not expired. The row that does list editingFeedback.ts and does expire is D-12 (re-proved in `proof/growth/2026-11-06-reprove-D-12/`). So this run is not forced by the row's pin; it is the chief's request, and it exercises Undo and Redo on the code in which the choice of a step's name changed.

## Harness and evidence

Copied unchanged from `proof/growth/2026-11-04-c12c-reprove-C-14/` (compared with cmp: equal): `browser/undo-history.mjs` (SHA-256 `f42b9fb558427a321f62cdc704764937568e25d76e0a4111945ad965e9e7e337`). Command, against this clone's own vite dev server on port 8127, headless Chromium, TEMP inside the session's scratch folder: `node proof/growth/2026-11-06-reprove-C-14/browser/undo-history.mjs http://127.0.0.1:8127/`. Console output in `browser/undo-history.out.txt`; evidence JSON `browser/undo-history.json`.

## What the harness reaches of the changed code

The journey adds a line, reloads, undoes and redoes with the keyboard and the buttons, and reads the step names the buttons show ("Undo: add line", "Redid: add line"). Those names come from `describeArchitectChange`, the function the label change is in, so the function runs on every step here. The new line itself is not reached: it names a step in which only a constraint changed, and this design has no constraint. What this run shows is that the names that were there before (an added line, "Undo: last design change" at the start of the history) are as they were. The new name is read in `src/studio/architect/changeConstraintsLabel.test.ts` (red against the code as it was, `tests/prior-code-label.txt` in the C-11 relations package) and nowhere in a browser: no journey of the lane lets a room go of its slab or roof and then reads the Undo button.

## Comparison with the last run

Evidence compared with the earlier package's (`2026-11-04-c12c-reprove-C-14`) with times, host, random ids and floating point noise taken out (`node_modules/.cache/normalised-compare.mjs`): the only difference is the browser version, `155.0.8059.82` then and `157.0.8103.38` now (Chrome was updated on this machine in between).
Captures: 8 captures, 6 byte for byte equal to the earlier run's (by SHA-256), 2 differ (`01-after-edit.png` at each size). By the pixel diff (`node_modules/.cache/pixel-diff.mjs`) desktop differs in 272 pixels within x 1122-1164, y 644-650 and tablet in 283 pixels within x 706-751, y 731-737: a box 42 by 7 pixels at the end of the "Revision 1 | stable ID" line under "Reference line" in the inspector, which carries a random eight-digit identity on every run; I read the new desktop capture (the line is there) and did not open the old one.

## Pictures

`runs/desktop-1280x800` and `runs/tablet-834x1112`, 01-after-edit, 02-after-reload, 03-after-undo and 04-after-redo. I opened desktop `03-after-undo.png` ("Undid: add line" under the design heading, the Undo button greyed as "Undo: last design change", "Redo: add line" offered) and tablet `04-after-redo.png` ("Redid: add line", "Undo: add line" offered, the redo button greyed). Also filed in the library under C/C-14/2026-11-06 (8 captures, none a duplicate by SHA-256).

## Proposed register wording (the chief decides)

C-14 remains verified on code commit `67987a4e12287f42fd0df3fd5b15dd87996a9c9a`. Its behaviour is unchanged; this work adds wall relations to the Parameters panel and one Undo name (change constraints) in editingFeedback.ts, which this row does not list.

Pin: Code commit `67987a4e12287f42fd0df3fd5b15dd87996a9c9a`. Code: `src/studio/architect/history.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/history.test.ts`. Re-proof: `proof/growth/2026-11-06-reprove-C-14/README.md`. Earlier re-proof: `proof/growth/2026-11-04-c12c-reprove-C-14/README.md`.

## Limits

This is a headless development-browser proof on synthetic geometry. It makes no production, native or hardware claim. It does not reach the new Undo name (above). Jev review is pending and nothing here claims approval.
