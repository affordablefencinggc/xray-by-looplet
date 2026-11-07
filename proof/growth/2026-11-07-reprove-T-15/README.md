# Re-proof: T-15 Cost code and classification binding (T-14 base)

Worker wk-rp-a, 2026-11-07, branch `feature/reprove-t14-takeoff-1107`, code commit (HEAD) `b05a3a5d3d0f3b880c7d049e4604845f35f1b866` ("chore(tests): register removeSelectionGate.test.ts and takeoffBulkCounted.test.ts (T-14 base)").

## What changed in the source and why this row is affected

Two T-14 source changes sit between the previous integration tip `929f73e10` and this base (`git diff 929f73e10 HEAD --stat -- src scripts package.json`: store.ts, TakeoffItemsPanel.tsx, new takeoffBulkCounted.ts and two new test files, plus the test manifest):

1. `src/studio/store.ts` `removeSelection` now recalculates runs through the gates that remain (a group Delete with a gate selected used to leave the whole run uncounted).
2. `src/studio/TakeoffItemsPanel.tsx` now passes the bulk-assign preview through the new `takeoffBulkCounted.ts`, whose item-total line is byte for byte the old one unless a measurement would be held for overlap, excluded or uncounted.

This row lists `src/studio/store.ts` and `src/studio/TakeoffItemsPanel.tsx` in its Code list, so its pin expired. Of the twelve files in its Code list, exactly these two differ between its last pin `8323ebc51` and this base (`git diff --name-only 8323ebc51 HEAD -- <the twelve files>`: `src/studio/TakeoffItemsPanel.tsx`, `src/studio/store.ts`); the other ten are unchanged. Its expected behaviour is unchanged. No source was edited in this re-proof (every evidence record states `source.changes` and `source.changesAfterRun` empty).

## What was run

Harness: the whole-sentence package of `proof/growth/2026-11-05-t15-classification/` (the row's latest proof), copied to `browser/` here and compared with `cmp`: `t15-whole-sentence.mjs`, `t15-self-walk.mjs` and `read-xlsx.py` are all **identical**. Shared libraries are imported in place by relative path from tracked files and were not copied (`2026-10-22-e08-e09-build-up/browser/seed-source.mjs`, `2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs`); their recorded sha256 values equal the last run's.

Two notes on identity that a reader should not skip:

- The harness records its own sha256 in `browser/green.json` (`harness.sha256`). This run records `b3c5bafe...`, the last run recorded `9248ac02...`. The harness file is the same: the committed copy is LF; the last run hashed its CRLF working copy (hashing the committed file with CRLF line endings gives exactly `9248ac02e56c...`, and hashing it as committed gives this run's `b3c5bafe...`). `read-xlsx.py` records the same hash `a625263f...` in both.
- The harness hard-codes its own old folder as `packageRel = "proof/growth/2026-11-05-t15-classification"` and refuses to run unless `git status --porcelain --untracked-files=all -- . :(exclude)<that folder>` is empty before and after, so the output folder of a copy in a new place would count as "source changes". I did NOT edit the harness. Instead the run was started with git's own environment configuration, `GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.excludesFile GIT_CONFIG_VALUE_0=<file>`, where the file (`logs/own-folder-exclude.txt`) holds one line, `/proof/growth/2026-11-07-reprove-*/`, i.e. only the re-proof folders of this branch (output and other re-proof packages). So the cleanliness guard saw everything outside those folders, the source tree included, and found it clean (`changes` and `changesAfterRun` empty in both records).

Commands (from the clone root; headless Chromium via Playwright, a fresh context per size, real pointer and key input, own Vite dev server on port 8126, the exclude environment above in effect). Both exit 0 at the first attempt, no retry:

    node proof/growth/2026-11-07-reprove-T-15/browser/t15-whole-sentence.mjs http://127.0.0.1:8126/
    node proof/growth/2026-11-07-reprove-T-15/browser/t15-self-walk.mjs http://127.0.0.1:8126/

Outputs: `browser/green.json`, `runs-green/`, `exports-green/`, `logs/green.log`; `browser/self-walk.json`, `runs-self-walk/`, `exports-self-walk/`, `logs/self-walk.log`.

NOT run (open): the nine expected-red variants of the last package (`--expect-red=<variant>`). Each edits a source file to break it and restores it, which this task does not allow (no source changes). Their evidence stands only as the last package's, at the code it was run on.

## Results versus the last run (`proof/growth/2026-11-05-t15-classification/browser/green.json` and `self-walk.json`)

| Item | Last run (8323ebc51, port 8124) | This run (b05a3a5d3, port 8126) |
|---|---|---|
| whole sentence, desktop 1280x800 | PASS 34 of 34 | PASS 34 of 34 |
| whole sentence, tablet 834x1112 | PASS 34 of 34 | PASS 34 of 34 |
| self-walk, desktop | 5 of 5 | 5 of 5 |
| self-walk, tablet | 5 of 5 | 5 of 5 |
| browser errors | 0 | 0 |
| source.commit | 8323ebc5184d881e698f32fd28787749622a5db7 | b05a3a5d3d0f3b880c7d049e4604845f35f1b866 (equals HEAD) |
| source.changes / changesAfterRun | empty / empty | empty / empty |
| captures recorded | 14 (green) | 14 (green) |

Compared check record by check record (ids, pass flags and every recorded value, with random record ids masked): 0 differences in the green journey at both sizes and 0 in the self-walk at both sizes. The 10 CSV downloads (`exports-green/<size>/*.csv`) are identical to the last run's after removing carriage returns (the fresh downloads have CRLF, the committed copies LF). The harness reads the four zero-residue exports (summary and evidence, CSV and XLSX) with an independent reader (openpyxl for the XLSX files) inside checks c12 to c15, and all four pass at both sizes. No difference found. All 18 captures (14 in `runs-green/`, 4 in `runs-self-walk/`) are byte-identical (`cmp`) to the same-named captures of the last package, which is also why the screenshot filer skipped all 18 as duplicates already in the library (`copied 0, skipped 18 duplicates`).

## What was read

Captures opened and described (each under this folder):

- `runs-green/desktop-1280x800/01-residue-before.png`: Takeoff tab, Classification section for hierarchy "Synthetic elements" revision R1: "Unclassified residue: 3 measured items are not classified (External wall, 5.00 m; Partition, 4.00 m; Lintel, 2.50 m), and 1 measurement belongs to no item (3.00 m). 0 of 3 measured items are classified." The table lists B Superstructure, B.2 External walls, B.2.1 Cladding, B.3 Internal walls, C Services and C.1 Plumbing, every row "0 items, nothing yet". Above it the work package check line and "1 counted measurement belongs to no item (3.00 m), so to no work package either."
- `runs-green/desktop-1280x800/02-no-residue.png`: "Every measured quantity is classified: 4 of 4 measured items, no unclassified residue." B Superstructure 1 item, own 3.00 m, including everything beneath 14.50 m; B.2 1 item 2.50 m, beneath 7.50 m; B.2.1 1 item 5.00 m; B.3 2 items 4.00 m; C Services and C.1 Plumbing 0 items.
- `runs-green/desktop-1280x800/03-remove-refused.png`: Estimate tab, the Quantity classification worksheet; every "Remove classification" button shown is greyed out, with the sentences "Takeoff item External wall uses this classification. Reclassify it in Takeoff > Takeoff items before removing it." and "Takeoff items Partition and Skirting use this classification. ...".
- `runs-green/desktop-1280x800/07-ten-items-one-node.png`: the refusal sentence for B.3 naming Partition, Skirting and eight "Bulk fixing item N with a long descriptive name" items, wrapped inside the column, no overflow; B.2's sentence names "External wall and Lintel".
- `runs-green/tablet-834x1112/02-no-residue.png`: the same "no unclassified residue" sentence and the same roll-up figures (14.50, 7.50, 5.00, 4.00 m) at tablet width, with the trade and work package tables above (No trade, 14.50 m, 4 measurements, green check lines).
- `runs-green/tablet-834x1112/03-remove-refused.png`: the worksheet at tablet width with greyed Remove buttons and the External wall and "Partition and Skirting" sentences on one line each.
- `runs-green/tablet-834x1112/06-node-gone-elsewhere.png`: "Unclassified residue: 1 measured item is not classified (Partition, 4.00 m), and 0 measurements belong to no item. 3 of 4 measured items are classified." with only B (10.50 m beneath) and B.2 (2 items, 7.50 m) rows, after the worksheet was changed elsewhere and re-read.
- `runs-self-walk/tablet-834x1112/02-blank-code-takeoff.png`: hierarchy "Duplicate codes", residue "1 measured item is not classified (Wall one, 5.00 m)", "X.1 Twin" with 1 item and 4.00 m, a row "Twin" showing "This classification has no code or label yet."

The other 10 captures of these runs (18 in all: 14 in `runs-green/`, 4 in `runs-self-walk/`) and the XLSX exports in `exports-green/` were not opened by me; not cited. The CSV exports were compared as described above.

## Limits

- Dev server (Vite) and headless Chromium only; synthetic SC10 fixture only; no customer data.
- The nine expected-red runs were not repeated (see above), so the break-and-see-it-red evidence is the last package's.
- The behaviour the two T-14 source changes touch (Delete with a gate selected, bulk-assign preview) is outside this row's flow; this run shows the classification flow unchanged, not those changes (T-14 covers them).
- No production, native or hardware claim. Jev review is pending. Nothing here is an approval; the chief owns register pinning.

Pin: Code commit `b05a3a5d3d0f3b880c7d049e4604845f35f1b866`. Code: `src/studio/takeoffClassification.ts`; `src/studio/takeoffClassification.css`; `src/studio/TakeoffItemsPanel.tsx`; `src/studio/TakeoffItemsView.tsx`; `src/studio/takeoffItems.ts`; `src/studio/domain.ts`; `src/studio/store.ts`; `src/studio/tabularXlsx.ts`; `src/studio/industries/IndustryDraftWorkbench.tsx`; `src/studio/industries/IndustryDraftHost.tsx`; `src/studio/industries/draftPanel.ts`; `src/studio/industries/quantity-surveying/QuantityDraftPanel.tsx`. Re-proof: proof/growth/2026-11-07-reprove-T-15/README.md.
