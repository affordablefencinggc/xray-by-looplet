# D-09 re-proof on the T-14 base (wk-b12, 2026-11-07)

Row: **D-09 Drawing revisions and supersession**

Why: wk-t14's `store.ts` change (removeSelection recalculates runs through the gates that remain) landed after this row's pin `1f08d79a`; `git diff 1f08d79a b05a3a5d3 -- <the row's files>` names exactly one changed file, `src/studio/store.ts`. `TakeoffItemsPanel.tsx` also changed in that merge; it is not in this row's list. The behaviour this row claims is expected to be unchanged.

Result: **PASS at desktop 1280x800 and tablet 834x1112, first attempt, 0 browser errors, 8 checks and 5 captures per size, the same check counts as the last recorded run.**

## What was run

- Code commit `b05a3a5d3d0f3b880c7d049e4604845f35f1b866` (the unpushed base `merge/base-t14-1107`: integration tip 929f73e10, then the merge 438489c37 of wk-t14's `feature/proof-t14-1106` with its three code commits af9cdd77c, 1f86e8061 and 0dbb55e9f, then the manifest commit b05a3a5d3 registering its two test suites), fetched from `C:\repos\xray-engine-b0` into my clone `C:\repos\xray-engine-w-reprove` and checked out as `feature/reprove-t14-calib-1107`. The evidence file records `source.commit` b05a3a5d3 and an empty `srcChanges`; `git diff b05a3a5d3 HEAD --stat -- src scripts package.json` prints nothing. Nothing installed.
- Own `vite dev` on 127.0.0.1:8128 started from that clone (node PID 80940, created 2026-11-07 07:44:11), warmed with one page load, run one row after another (not in parallel: the T-04 harness has a pointer-move-and-press race under load, see its wave 32 package), stopped after an identity check (PID, creation time to the second, command line with this clone and `--port 8128`); afterwards the PID was gone and the port refused a connection.
- Harness: `browser/d09-revisions.mjs` (SHA-256 `15a7b5fbcb4ef89f6c8cdfb084a10b5748b51139056c74f30d883f9b7ea2403a`), copied unchanged (`cmp` identical) from `proof/growth/2026-10-30-t02-t06-reprove-D-09/browser`, with its `fixture/` folder (Synthetic-D09-A101-P1.pdf, Synthetic-D09-A101-P2.pdf, make-fixture.mjs), each `cmp` identical. It reads its own fixture folder, copied. It launches installed Chrome (channel chrome) headless in an isolated persistent profile with real pointer and keyboard events.
- What it does: two synthetic issues (P1, P2) of drawing A-101 are imported, P1 is registered as the current issue, P2 is linked and needs review, P2 is made current and P1 superseded, P1 is retrieved in Measure where measurement is paused, the register is read while P1 is active, and a reload keeps the states.
- Command: `node proof/growth/2026-11-07-reprove-D-09/browser/d09-revisions.mjs http://127.0.0.1:8128/`; exit 0 at the first attempt; log `browser/run.log`; evidence `browser/d09-revisions.json`.

## Against the last recorded run

`comparison.txt` (made with `browser/compare-with-previous.mjs`, which drops record ids, times, host, node, server port, paths, commits and capture hashes and sizes before comparing, and was first tried on two earlier T-01 evidence files: 0 differences) compares this evidence with `proof/growth/2026-10-30-t02-t06-reprove-D-09/browser/d09-revisions.json`:

```
previous: desktop-1280x800: 8 checks, 5 captures | tablet-834x1112: 8 checks, 5 captures | result (none) | browser errors 0
current : desktop-1280x800: 8 checks, 5 captures | tablet-834x1112: 8 checks, 5 captures | result (none) | browser errors 0
fields compared: 160 | differences after normalising ids, times, host, port, paths, commits and capture hashes: 0
```

Figures: the register states and revision labels recorded in the evidence file (unchanged). The hand checks recorded with the previous evidence therefore hold; I did not re-derive them.

## Captures

Opened with the Read tool, from this run: desktop `runs/desktop-1280x800/02-p1-superseded-p2-current.png` (the Project dialog: Synthetic-D09-A101-P1.pdf 'Superseded', 'Not active in workspace', revision P1 dated 2026-01-02, and Synthetic-D09-A101-P2.pdf 'Current') and tablet `runs/tablet-834x1112/03-p1-retrieved-in-measure.png` (Calibration 'DRAWING LINEAGE - NOT CURRENT', Drawing A-101 Revision P1, 'Measurement paused: This drawing issue is not confirmed as current in the source drawing register. Select the current issue before measuring.', UNCALIBRATED, no calibration candidate, 'Nothing measured yet' above it). Not opened: the other captures in `runs/` (their checks read page text and numbers). Filed with `node C:/repos/xray-coordination/shot-filer.mjs ... --row D-09 --label reprove --apply`.

## Limits

As in the row. A headless browser on a development server, desktop 1280x800 and tablet 834x1112, synthetic fixtures. No production, native, hardware or customer-data claim. Jev review pending; not an approval. This package re-proves the row's behaviour on the base; it changes no source, register, manifest or package file.

Pin: Code commit `b05a3a5d3d0f3b880c7d049e4604845f35f1b866`. Code: `src/studio/domain.ts`; `src/studio/sourceDrawingRegisterModel.ts`; `src/studio/SourceDrawingRegister.tsx`; `src/studio/store.ts`; `src/studio/CalibrationPanel.tsx`; `src/studio/calibrationRevision.ts`. Re-proof: proof/growth/2026-11-07-reprove-D-09/README.md.
