# Re-proof: T-10 Measurement source links (T-14 base)

Worker wk-rp-a, 2026-11-07, branch `feature/reprove-t14-takeoff-1107`, code commit (HEAD) `b05a3a5d3d0f3b880c7d049e4604845f35f1b866` ("chore(tests): register removeSelectionGate.test.ts and takeoffBulkCounted.test.ts (T-14 base)").

## What changed in the source and why this row is affected

Two T-14 source changes sit between the previous integration tip `929f73e10` and this base (`git diff 929f73e10 HEAD --stat -- src scripts package.json`: store.ts, TakeoffItemsPanel.tsx, new takeoffBulkCounted.ts and two new test files, plus the test manifest):

1. `src/studio/store.ts` `removeSelection` now recalculates runs through the gates that remain (a group Delete with a gate selected used to leave the whole run uncounted).
2. `src/studio/TakeoffItemsPanel.tsx` now passes the bulk-assign preview through the new `takeoffBulkCounted.ts`, whose item-total line is byte for byte the old one unless a measurement would be held for overlap, excluded or uncounted.

This row lists `src/studio/store.ts` and `src/studio/TakeoffItemsPanel.tsx` in its Code list, so its pin expired. Of the six files in its Code list, exactly these two differ between its last pin `c6f26bfe` and this base (`git diff --name-only c6f26bfe2 HEAD -- <the six files>`: `src/studio/TakeoffItemsPanel.tsx`, `src/studio/store.ts`); the other four are unchanged. Its expected behaviour is unchanged. No source was edited in this re-proof (`git status --porcelain -- src` was empty after the runs).

## What was run

Harness: `proof/growth/2026-10-30-codex1-reprove-T-10/browser/live-navigation-check.mjs` (the latest accepted package), copied to `browser/live-navigation-check.mjs` here and compared with `cmp`: **identical**. That file is also byte-identical to the copies in `2026-10-30-t05-reprove-T-10` and `2026-10-29-wave9-reprove-T-10`. It is self-contained (generates its own synthetic three-page PDF with pdf-lib; no shared lib copied). It reads the commit from `git` in the current directory, so it was run from the clone root.

Commands (headless installed Chrome via Playwright, real pointer and keyboard events, own Vite dev server from this clone on port 8126), once per size; both exit 0 at the first attempt, no retry:

    OUT=proof/growth/2026-11-07-reprove-T-10/runs/desktop-1280x800 VW=1280 VH=800 BASE=http://127.0.0.1:8126/ node proof/growth/2026-11-07-reprove-T-10/browser/live-navigation-check.mjs
    OUT=proof/growth/2026-11-07-reprove-T-10/runs/tablet-834x1112 VW=834 VH=1112 BASE=http://127.0.0.1:8126/ node proof/growth/2026-11-07-reprove-T-10/browser/live-navigation-check.mjs

Evidence: `runs/<size>/browser-results.json` and `runs/<size>/run.log`.

## Results versus the last run (`proof/growth/2026-10-30-codex1-reprove-T-10/runs/<size>/browser-results.json`)

| Item | Last run (c6f26bfe, port 8136) | This run (b05a3a5d3, port 8126) |
|---|---|---|
| desktop 1280x800 | PASS, 6 of 6 links, 0 browser errors | PASS, 6 of 6 links, 0 browser errors |
| tablet 834x1112 | PASS, 6 of 6 links, 0 browser errors | PASS, 6 of 6 links, 0 browser errors |
| checkout.head | c6f26bfe... | b05a3a5d3d0f3b880c7d049e4604845f35f1b866 (equals HEAD) |
| source changes (`git status --porcelain -- src`) | not recorded by this harness | empty |
| layout check (documentWidth <= viewportWidth, measure area not overflowing, 6 link buttons) | passed | passed (desktop 1280/1280, measure 1020/1020; tablet 834/834, measure 834/834) |

The six links (run page 1, gate page 2, area page 2, perimeter page 2, sketch page 3, marker page 3) were compared field by field with the last run, ignoring request ids, times, document and project ids (random per run) and the route. For every link at both sizes: expected page equals actual sheet, entity selected, source focus result `focused`, status text "Showing source region on page N - current revision verified." (the app's separator is a middle dot, written here as a hyphen to keep this file ASCII), zoom, pan, highlighted id and the orange selection-overlay pixel counts are equal to the last run. Differences found, both explained:

- `previewBounds.y` differs: at desktop the run, gate and sketch links are identical (167.17) and the area, perimeter and marker previews sit at 167.17 now against 160.17, 158.17 and 151.17 before (x, width, height equal); at tablet all six differ, 129.78 to 166.78 now against 120.78 to 135.78 before, by 8 to 43 px (x 12, width 810, height 640 equal). This is the vertical scroll position of the preview in the page; the same kind of shift was recorded and accepted in the 2026-10-30 re-proofs of this row (`2026-10-30-t02-t06-reprove-T-10`, `2026-10-30-t05-reprove-T-10`). Between c6f26bfe and this base many other changes landed, so it cannot be attributed to the two T-14 edits; no check depends on it.
- `sourceSha256` differs: the harness generates its PDF with pdf-lib, which embeds a creation time, so the hash differs on every run (the last run's own desktop and tablet hashes already differ from each other: ddadcc72d691... against f39ad249a774...). This run: desktop 17b7657ca856..., tablet 46d1ac05e9ae....

## What was read

Captures opened and described (each under `runs/`):

- `runs/desktop-1280x800/source-links-before-navigation.png`: Takeoff tab, project "Synthetic T-10 verification project", three sheets in the left rail (01 Sheet 1 selected), Measurements 4, Takeoff evidence 5, Review flags 1, a synthetic page 1 ("Synthetic source page 1" with a rectangle and two lines), the Calibration card reads UNCALIBRATED for sheet 1.
- `runs/desktop-1280x800/focused-gate-page-2.png`: after the gate link, 02 Sheet 2 is selected in the rail, the viewer shows Page 2 / 3 at 2000% with a single orange ring at the centre (the selected gate) and a horizontal band of the sheet's frame; the list below names "Synthetic boundary run - sheet 1".
- `runs/tablet-834x1112/focused-run-page-1.png`: Page 1 / 3 at 259%, the selected run drawn orange with open circle end points across the viewer, no horizontal overflow; the measurement list below shows the five synthetic items (boundary run sheet 1, access gate sheet 2, slab area sheet 2, service route sheet 3, marker sheet 3).
- `runs/tablet-834x1112/tablet-last-region.png`: Page 3 / 3 at 2000% with the marker (numbered 1, teal) ringed in orange at the centre of the viewer; the same item list below; the viewer fills the 834 px width.

The other 12 captures from the runs were not opened by me and are not cited.

## Limits

- Dev server (Vite) and headless Chrome only; synthetic generated three-page PDF only; no customer data.
- The row's flow (source links) does not touch the Delete-with-gate path or the bulk-assign preview that the two source changes altered; this run shows the links unchanged, not those changes (T-14 covers them).
- No production, native or hardware claim. Jev review is pending. Nothing here is an approval; the chief owns register pinning.

Pin: Code commit `b05a3a5d3d0f3b880c7d049e4604845f35f1b866`. Code: `src/studio/takeoffSourceLink.ts`; `src/studio/takeoffSourceLink.test.ts`; `src/studio/TakeoffItemsPanel.tsx`; `src/studio/TakeoffItemsView.tsx`; `src/studio/IsoCanvas.tsx`; `src/studio/store.ts`. Re-proof: proof/growth/2026-11-07-reprove-T-10/README.md.
