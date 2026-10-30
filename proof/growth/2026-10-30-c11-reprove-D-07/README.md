# D-07 re-proof (w-editor): title blocks, after the C-11 parameters work

Run date: 2026-10-30 (local).
Code under test: `0bec18396dff4ef2fe70ddece53cc2f4960608ec` on `feature/editor-parameters` (clone C:/repos/xray-engine-w-editor), merged with the integration tip fc71102a1 (wave 37). The run recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (d07-title-blocks.mjs: 12 checks, 6 per size, all pass; "D-07 acceptance passed at desktop-1280x800 and tablet-834x1112.").

## Why this re-run

C-11 changed `src/studio/architect/ArchitectInspector.tsx`, which D-07 lists: two lines mount the Parameters panel (a driven wall's section with the wall's own controls, and the closed "Parameters" panel after the blocks). The title block fields and sheets are not touched. The row's proof expired; this is the one re-run of it, with the harness unchanged.

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-30-c10-reprove-D-07/browser/d07-title-blocks.mjs` (`git show HEAD:<path>`, compared with cmp: equal; SHA-256 `480d6bad0a527ff8899aab7b0bdf6b012d77ccdfd71dc63330b3f9ee2f811bb5`). It edits the linked title block fields in the inspector (project name, address, drawing number and revision), checks the sheet text, long values on A3 and A1, a restore and a reload, and keeps the A3 and A1 sheet PDFs.

Command: `node proof/growth/2026-10-30-c11-reprove-D-07/browser/d07-title-blocks.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, headless Chromium, tracked source tree clean, TEMP inside the clone and emptied afterwards). Console output: `browser/d07-title-blocks.out.txt`.

## Comparison with the last run

The evidence JSON equals the previous run's (`2026-10-30-c10-reprove-D-07/browser/d07-title-blocks.json`) with times, host, node version, ports, commits, hashes, random ids, dates and file byte counts dropped: no difference.

Captures: the 5 tablet captures are byte for byte equal to the previous run's; the 5 desktop captures each differ by 221 scattered pixels (anti-aliasing), measured pixel by pixel. These captures show the Sheets tab, whose right-hand panel is the drawing sheet's own (sheet name, number, revision, north rotation, live viewports), not the parametric inspector, so the new Parameters row is not in them. I opened desktop 02-long-values-a3 (the long project name and address shortened with an ellipsis in the title block, A-101 / REV B / A3) and tablet 04-restored (Harbourview Residence, A-101 / REV B / A3).

## Proposed register wording

D-07 remains verified on code commit `0bec18396dff4ef2fe70ddece53cc2f4960608ec`. Title blocks behave as before; the inspector also mounts the C-11 Parameters panel, which this row does not touch.

Pin: Code commit `0bec18396dff4ef2fe70ddece53cc2f4960608ec`. Code: `src/studio/architect/titleBlock.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/ArchitectInspector.tsx`; `src/studio/architect/titleBlock.test.ts`. Re-proof: `proof/growth/2026-10-30-c11-reprove-D-07/README.md`. New behaviour: `proof/growth/2026-10-30-c11-parameters/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
