# T-01 re-proof on the T-14 base (wk-b12, 2026-11-07)

Row: **T-01 Scale calibration per sheet**

Why: wk-t14's `store.ts` change (removeSelection recalculates runs through the gates that remain) landed after this row's pin `f18496c0`; `git diff f18496c0 b05a3a5d3 -- <the row's files>` names exactly one changed file, `src/studio/store.ts`. `TakeoffItemsPanel.tsx` also changed in that merge; it is not in this row's list. The behaviour this row claims is expected to be unchanged.

Result: **PASS at desktop 1280x800 and tablet 834x1112, first attempt, 0 browser errors, 6 checks and 5 captures per size, the same check counts as the last recorded run.**

## What was run

- Code commit `b05a3a5d3d0f3b880c7d049e4604845f35f1b866` (the unpushed base `merge/base-t14-1107`: integration tip 929f73e10, then the merge 438489c37 of wk-t14's `feature/proof-t14-1106` with its three code commits af9cdd77c, 1f86e8061 and 0dbb55e9f, then the manifest commit b05a3a5d3 registering its two test suites), fetched from `C:\repos\xray-engine-b0` into my clone `C:\repos\xray-engine-w-reprove` and checked out as `feature/reprove-t14-calib-1107`. The evidence file records `source.commit` b05a3a5d3 and an empty `srcChanges`; `git diff b05a3a5d3 HEAD --stat -- src scripts package.json` prints nothing. Nothing installed.
- Own `vite dev` on 127.0.0.1:8128 started from that clone (node PID 80940, created 2026-11-07 07:44:11), warmed with one page load, run one row after another (not in parallel: the T-04 harness has a pointer-move-and-press race under load, see its wave 32 package), stopped after an identity check (PID, creation time to the second, command line with this clone and `--port 8128`); afterwards the PID was gone and the port refused a connection.
- Harness: `browser/t01-rotate-calibrate.mjs` (SHA-256 `ed5e04e680dc8fcdd41899bda5ba4ad011f366f46952803399980bf4a9c3a975`), copied unchanged (`cmp` identical) from `proof/growth/2026-10-30-wave32-reprove-T-01/browser`, which copied it unchanged from 2026-10-30-save-chip-reprove-T-01 (the package that pinned the row at be14c5b7). It reads the fixture `proof/growth/2026-10-18-audit-to-az/fixtures/rotation-calibration-two-sheet-synthetic.pdf` (read in place, not copied). It launches installed Chrome (channel chrome) headless in an isolated persistent profile with real pointer and keyboard events.
- What it does: imports a two-sheet PDF through the real file chooser, rotates page 1 a quarter turn with the Rotate right button, picks the 4 m dimension with real mouse picks on the rotated page, locks the scale, reloads and measures again.
- Command: `node proof/growth/2026-11-07-reprove-T-01/browser/t01-rotate-calibrate.mjs http://127.0.0.1:8128/`; exit 0 at the first attempt; log `browser/run.log`; evidence `browser/t01-rotate-calibrate.json`.

## Against the last recorded run

`comparison.txt` (made with `browser/compare-with-previous.mjs`, which drops record ids, times, host, node, server port, paths, commits and capture hashes and sizes before comparing, and was first tried on two earlier T-01 evidence files: 0 differences) compares this evidence with `proof/growth/2026-10-30-wave32-reprove-T-01/browser/t01-rotate-calibrate.json`:

```
previous: desktop-1280x800: 6 checks, 5 captures | tablet-834x1112: 6 checks, 5 captures | result (none) | browser errors 0
current : desktop-1280x800: 6 checks, 5 captures | tablet-834x1112: 6 checks, 5 captures | result (none) | browser errors 0
fields compared: 213 | differences after normalising ids, times, host, port, paths, commits and capture hashes: 0
```

Figures: locked scale 1 unit = 0.01001 m at desktop (the same figure as the previous evidence). The hand checks recorded with the previous evidence therefore hold; I did not re-derive them.

## Captures

Opened with the Read tool, from this run: desktop `runs/desktop-1280x800/04-measured-after-reload.png`: Takeoff > Measure, sheet 01 of 2, the page turned a quarter turn, the orange 4.00 m run with two end markers, the Calibration panel LOCKED, 'two-point manual', '1 unit = 0.01001 m', the header chip 'Saved on this device'. Not opened: the other captures in `runs/` (their checks read page text and numbers). Filed with `node C:/repos/xray-coordination/shot-filer.mjs ... --row T-01 --label reprove --apply`.

## Limits

As in the row. A headless browser on a development server, desktop 1280x800 and tablet 834x1112, synthetic fixtures. No production, native, hardware or customer-data claim. Jev review pending; not an approval. This package re-proves the row's behaviour on the base; it changes no source, register, manifest or package file.

Pin: Code commit `b05a3a5d3d0f3b880c7d049e4604845f35f1b866`. Code: `src/studio/calibration.ts`; `src/studio/store.ts`; `src/studio/DocumentPreview.tsx`; `src/studio/documentViewport.ts`; `src/studio/Studio.tsx`. Re-proof: proof/growth/2026-11-07-reprove-T-01/README.md.
