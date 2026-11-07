# D-01 re-proof on the T-14 base (wk-b12, 2026-11-07)

Row: **D-01 Multi-file and multi-page import**

Why: wk-t14's `store.ts` change (removeSelection recalculates runs through the gates that remain) landed after this row's pin `1f08d79a`; `git diff 1f08d79a b05a3a5d3 -- <the row's files>` names exactly one changed file, `src/studio/store.ts`. `TakeoffItemsPanel.tsx` also changed in that merge; it is not in this row's list. The behaviour this row claims is expected to be unchanged.

Result: **PASS at desktop 1280x800 and tablet 834x1112, first attempt, 0 browser errors, 6 checks per size (28 captures per size), the same check counts as the last recorded run.**

## What was run

- Code commit `b05a3a5d3d0f3b880c7d049e4604845f35f1b866` (the unpushed base `merge/base-t14-1107`: integration tip 929f73e10, then the merge 438489c37 of wk-t14's `feature/proof-t14-1106` with its three code commits af9cdd77c, 1f86e8061 and 0dbb55e9f, then the manifest commit b05a3a5d3 registering its two test suites), fetched from `C:\repos\xray-engine-b0` into my clone `C:\repos\xray-engine-w-reprove` and checked out as `feature/reprove-t14-calib-1107`. The evidence file records `source.commit` b05a3a5d3 and an empty `srcChanges`; `git diff b05a3a5d3 HEAD --stat -- src scripts package.json` prints nothing. Nothing installed.
- Own `vite dev` on 127.0.0.1:8128 started from that clone (node PID 80940, created 2026-11-07 07:44:11), warmed with one page load, run one row after another (not in parallel: the T-04 harness has a pointer-move-and-press race under load, see its wave 32 package), stopped after an identity check (PID, creation time to the second, command line with this clone and `--port 8128`); afterwards the PID was gone and the port refused a connection.
- Harness: `browser/d01-multipage-import.mjs` (SHA-256 `afae5153434e3102c01d3c9103cbe525a51e1eb99db84c89ac9f21558ab38dcc`), copied unchanged (`cmp` identical) from `proof/growth/2026-10-30-t02-t06-reprove-D-01/browser`, which reads its fixtures from `proof/growth/2026-10-22-d01-multipage-import/fixture` (in place). It reads the fixtures `Synthetic-D01-Mixed-Sizes.pdf` and `Synthetic-D01-Second-File.pdf` of `proof/growth/2026-10-22-d01-multipage-import/fixture` (read in place). It launches installed Chrome (channel chrome) headless in an isolated persistent profile with real pointer and keyboard events.
- What it does: imports a four-page PDF with mixed page sizes and a rotated page and a second file through the real file chooser and checks each page opens at its own size and orientation, with its own sheet and calibration, after a reload as well.
- Command: `node proof/growth/2026-11-07-reprove-D-01/browser/d01-multipage-import.mjs http://127.0.0.1:8128/`; exit 0 at the first attempt; log `browser/run.log`; evidence `browser/d01-multipage-import.json`.

## Against the last recorded run

`comparison.txt` (made with `browser/compare-with-previous.mjs`, which drops record ids, times, host, node, server port, paths, commits and capture hashes and sizes before comparing, and was first tried on two earlier T-01 evidence files: 0 differences) compares this evidence with `proof/growth/2026-10-30-t02-t06-reprove-D-01/browser/d01-multipage-import.json`:

```
previous: desktop-1280x800: 6 checks, 28 captures | tablet-834x1112: 6 checks, 28 captures | result (none) | browser errors 0
current : desktop-1280x800: 6 checks, 28 captures | tablet-834x1112: 6 checks, 28 captures | result (none) | browser errors 0
fields compared: 826 | differences after normalising ids, times, host, port, paths, commits and capture hashes: 0
```

Figures: the page sizes, rotations and counts recorded in the evidence file (unchanged). The hand checks recorded with the previous evidence therefore hold; I did not re-derive them.

## Captures

Opened with the Read tool, from this run: desktop `runs/desktop-1280x800/01-mixed-p4.png`: Takeoff > Measure, sheet 04 of 4 selected, 'Page rotation 90', the A4 page shown turned with '595 x 842 pt' and 'PAGE 4 - A4 ROTATED 90', the red marker top right, the Calibration panel UNCALIBRATED for sheet 4. Not opened: the other captures in `runs/` (their checks read page text and numbers). Filed with `node C:/repos/xray-coordination/shot-filer.mjs ... --row D-01 --label reprove --apply`.

## Limits

As in the row. A headless browser on a development server, desktop 1280x800 and tablet 834x1112, synthetic fixtures. No production, native, hardware or customer-data claim. Jev review pending; not an approval. This package re-proves the row's behaviour on the base; it changes no source, register, manifest or package file.

Pin: Code commit `b05a3a5d3d0f3b880c7d049e4604845f35f1b866`. Code: `src/studio/documents.ts`; `src/studio/store.ts`; `src/studio/DocumentPreview.tsx`; `src/studio/documentViewport.ts`; `src/studio/ProjectPlanSwitcher.tsx`. Re-proof: proof/growth/2026-11-07-reprove-D-01/README.md.
