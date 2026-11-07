# T-04 re-proof on the T-14 base (wk-b12, 2026-11-07)

Row: **T-04 Areas, holes and net deductions**

Why: wk-t14's `store.ts` change (removeSelection recalculates runs through the gates that remain) landed after this row's pin `f18496c0`; `git diff f18496c0 b05a3a5d3 -- <the row's files>` names exactly one changed file, `src/studio/store.ts`. `TakeoffItemsPanel.tsx` also changed in that merge; it is not in this row's list. The behaviour this row claims is expected to be unchanged.

Result: **PASS at desktop 1280x800 and tablet 834x1112, first attempt, 0 browser errors, 6 checks and 6 captures per size, the same check counts as the last recorded run.**

## What was run

- Code commit `b05a3a5d3d0f3b880c7d049e4604845f35f1b866` (the unpushed base `merge/base-t14-1107`: integration tip 929f73e10, then the merge 438489c37 of wk-t14's `feature/proof-t14-1106` with its three code commits af9cdd77c, 1f86e8061 and 0dbb55e9f, then the manifest commit b05a3a5d3 registering its two test suites), fetched from `C:\repos\xray-engine-b0` into my clone `C:\repos\xray-engine-w-reprove` and checked out as `feature/reprove-t14-calib-1107`. The evidence file records `source.commit` b05a3a5d3 and an empty `srcChanges`; `git diff b05a3a5d3 HEAD --stat -- src scripts package.json` prints nothing. Nothing installed.
- Own `vite dev` on 127.0.0.1:8128 started from that clone (node PID 80940, created 2026-11-07 07:44:11), warmed with one page load, run one row after another (not in parallel: the T-04 harness has a pointer-move-and-press race under load, see its wave 32 package), stopped after an identity check (PID, creation time to the second, command line with this clone and `--port 8128`); afterwards the PID was gone and the port refused a connection.
- Harness: `browser/t04-area-deductions.mjs` (SHA-256 `11886ce379f5dcb5dc5b8c3984ac260776b0841dc6f62638b265c11251ff9b94`), copied unchanged (`cmp` identical) from `proof/growth/2026-10-30-wave32-reprove-T-04/browser`, which reads its fixture from `proof/growth/2026-10-22-t04-area-deductions/fixture` (in place). It reads the fixture `proof/growth/2026-10-22-t04-area-deductions/fixture/Synthetic-T04-Room.pdf` (read in place). It launches installed Chrome (channel chrome) headless in an isolated persistent profile with real pointer and keyboard events.
- What it does: a self-crossing outline is refused, a room outline is traced, opening A and opening B are cut out, an opening that touches or crosses is refused, the net area is read off the takeoff item and the CSV, and a reload keeps it.
- Command: `node proof/growth/2026-11-07-reprove-T-04/browser/t04-area-deductions.mjs http://127.0.0.1:8128/`; exit 0 at the first attempt; log `browser/run.log`; evidence `browser/t04-area-deductions.json`.

## Against the last recorded run

`comparison.txt` (made with `browser/compare-with-previous.mjs`, which drops record ids, times, host, node, server port, paths, commits and capture hashes and sizes before comparing, and was first tried on two earlier T-01 evidence files: 0 differences) compares this evidence with `proof/growth/2026-10-30-wave32-reprove-T-04/browser/t04-area-deductions.json`:

```
previous: desktop-1280x800: 6 checks, 6 captures | tablet-834x1112: 6 checks, 6 captures | result (none) | browser errors 0
current : desktop-1280x800: 6 checks, 6 captures | tablet-834x1112: 6 checks, 6 captures | result (none) | browser errors 0
fields compared: 162 | differences after normalising ids, times, host, port, paths, commits and capture hashes: 1
  .runs[0].checks[4].csvQuantity: previous 72.497  |  current 72.5
```

One figure differs from the last recorded run, and not in the direction of a regression: the desktop `item-total-and-csv` check recorded `csvQuantity` 72.497 in the wave 32 re-proof and records 72.5 now (the expected value, and the item total reads 72.50 in both). That quantity comes from outline points picked with real pointer events, so it carries a pixel-quantisation spread in the third decimal. Every recorded T-04 desktop run, read from the evidence files in `proof/growth`: 72.5 at 1d6d4061d, 7a5907f5b, 0852cca98, 7ca1f6398, fcb6b3737, 1f08d79ad and now at b05a3a5d3; 72.553 at 714788571 (the 2026-10-28 audit run) and 72.497 at f18496c0a (wave 32). So the wave 32 figure was one of two outliers and today's equals the majority and the exact value. The check passes in every run; I made no further run to chase it.

Figures: gross 75 m2, opening A 1 m2, opening B 1.5 m2, net 72.5 m2, perimeter 35 m; item total 72.50 m2 at both sizes. The hand checks recorded with the previous evidence therefore hold; I did not re-derive them.

## Captures

Opened with the Read tool, from this run: tablet `runs/tablet-834x1112/05-item-total.png` (Floor 72.50 m2 in the trade and work package tables, the checks that the rows add up, the measurement 'Area 72.50 m2 Plan area' beside the perimeter 35.00 m row) and desktop `runs/desktop-1280x800/03-both-openings.png` (the room with both openings cut out, the Area row 'sheet 1, perimeter 35.00 m, Plan area' at 72.50 m2 under the plan, the scale locked at 1 unit = 0.025 m). Not opened: the other captures in `runs/` (their checks read page text and numbers). Filed with `node C:/repos/xray-coordination/shot-filer.mjs ... --row T-04 --label reprove --apply`.

## Limits

As in the row. A headless browser on a development server, desktop 1280x800 and tablet 834x1112, synthetic fixtures. No production, native, hardware or customer-data claim. Jev review pending; not an approval. This package re-proves the row's behaviour on the base; it changes no source, register, manifest or package file.

Pin: Code commit `b05a3a5d3d0f3b880c7d049e4604845f35f1b866`. Code: `src/studio/sourceAreaChanges.ts`; `src/studio/sourceAreaMeasurement.ts`; `src/studio/store.ts`; `src/studio/SourceAreaEditor.tsx`; `src/studio/sourceAreaChanges.test.ts`. Re-proof: proof/growth/2026-11-07-reprove-T-04/README.md.
