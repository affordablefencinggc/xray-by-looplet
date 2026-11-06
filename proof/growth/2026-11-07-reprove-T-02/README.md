# T-02 re-proof on the T-14 base (wk-b12, 2026-11-07)

Row: **T-02 Separate axes and distorted scans**

Why: wk-t14's `store.ts` change (removeSelection recalculates runs through the gates that remain) landed after this row's pin `1f08d79a`; `git diff 1f08d79a b05a3a5d3 -- <the row's files>` names exactly one changed file, `src/studio/store.ts`. `TakeoffItemsPanel.tsx` also changed in that merge; it is not in this row's list. The behaviour this row claims is expected to be unchanged.

Result: **PASS at desktop 1280x800 and tablet 834x1112, first attempt, 0 browser errors, 8 checks and 7 captures per size, the same check counts as the last recorded run.**

## What was run

- Code commit `b05a3a5d3d0f3b880c7d049e4604845f35f1b866` (the unpushed base `merge/base-t14-1107`: integration tip 929f73e10, then the merge 438489c37 of wk-t14's `feature/proof-t14-1106` with its three code commits af9cdd77c, 1f86e8061 and 0dbb55e9f, then the manifest commit b05a3a5d3 registering its two test suites), fetched from `C:\repos\xray-engine-b0` into my clone `C:\repos\xray-engine-w-reprove` and checked out as `feature/reprove-t14-calib-1107`. The evidence file records `source.commit` b05a3a5d3 and an empty `srcChanges`; `git diff b05a3a5d3 HEAD --stat -- src scripts package.json` prints nothing. Nothing installed.
- Own `vite dev` on 127.0.0.1:8128 started from that clone (node PID 80940, created 2026-11-07 07:44:11), warmed with one page load, run one row after another (not in parallel: the T-04 harness has a pointer-move-and-press race under load, see its wave 32 package), stopped after an identity check (PID, creation time to the second, command line with this clone and `--port 8128`); afterwards the PID was gone and the port refused a connection.
- Harness: `browser/t02-stretched-scan.mjs` (SHA-256 `6a679e64c81edd71f9ba7b1c757c684c62ee6313761515f93fea3cd769befa28`), copied unchanged (`cmp` identical) from `proof/growth/2026-10-29-t02-stretched-scans/browser`, the package that built and pinned the row at 1f08d79a (the row's Proof line; its review is `proof/growth/2026-10-28-t02-review/REVIEW.md`). It reads its fixture folder `fixture/` (Synthetic-T02-Stretched-Scan.pdf, geometry.mjs, make-fixture.mjs), copied with it, each `cmp` identical. It launches Playwright's headless Chromium, a fresh context per size and no profile folder, with real pointer and keyboard events.
- What it does: a synthetic PDF draws a 5.00 m x 5.00 m room 200 pt across and 206 pt down; the person picks the dimension across and the dimension down, the two conflict by 3 percent, the person locks separate scales, a diagonal run and the room traced as an area are measured, two takeoff items carry the figures, and a reload leaves them unchanged.
- Command: `node proof/growth/2026-11-07-reprove-T-02/browser/t02-stretched-scan.mjs http://127.0.0.1:8128/`; exit 0 at the first attempt; log `browser/t02.log`; evidence `browser/t02.json`.

## Against the last recorded run

`comparison.txt` (made with `browser/compare-with-previous.mjs`, which drops record ids, times, host, node, server port, paths, commits and capture hashes and sizes before comparing, and was first tried on two earlier T-01 evidence files: 0 differences) compares this evidence with `proof/growth/2026-10-29-t02-stretched-scans/browser/t02.json`:

```
previous: desktop-1280x800: 8 checks, 7 captures | tablet-834x1112: 8 checks, 7 captures | result PASS | browser errors 0
current : desktop-1280x800: 8 checks, 7 captures | tablet-834x1112: 8 checks, 7 captures | result PASS | browser errors 0
fields compared: 223 | differences after normalising ids, times, host, port, paths, commits and capture hashes: 0
```

Figures: locked scales 0.025 m across and 0.024272 m down; the diagonal run 7.07 m; the room 25.00 m2 with a 20.00 m boundary. The hand checks recorded with the previous evidence therefore hold; I did not re-derive them.

## Captures

Opened with the Read tool, from this run: desktop `runs/desktop-1280x800/03-locked-separate-scales.png` (the locked panel: 'across 1 unit = 0.025 m, down 1 unit = 0.024272 m', the sentence that lengths, areas and perimeters use both scales and that the automatic plan trace and the fencing bill of materials take one scale and are not given this sheet) and tablet `runs/tablet-834x1112/06-item-totals.png` (Diagonal brace 7.07 m and Floor 25.00 m2, the trade and work package rows adding up to them). Not opened: the other captures in `runs/` (their checks read page text and numbers). Filed with `node C:/repos/xray-coordination/shot-filer.mjs ... --row T-02 --label reprove --apply`.

## Limits

As in the row. A headless browser on a development server, desktop 1280x800 and tablet 834x1112, synthetic fixtures. No production, native, hardware or customer-data claim. Jev review pending; not an approval. This package re-proves the row's behaviour on the base; it changes no source, register, manifest or package file.

Pin: Code commit `b05a3a5d3d0f3b880c7d049e4604845f35f1b866`. Code: `src/studio/calibrationAxes.ts`; `src/studio/calibration.ts`; `src/studio/store.ts`; `src/studio/CalibrationPanel.tsx`; `src/studio/sourceAreaMeasurement.ts`; `src/studio/tracing.ts`; `src/studio/planTraceGate.ts`; `src/studio/bomCompiler.ts`; `src/studio/calibration.test.ts`. Re-proof: proof/growth/2026-11-07-reprove-T-02/README.md.
