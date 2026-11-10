# T-14 Bulk edit, undo and recovery: tick-prep on the integration tip (2026-11-11, worker wk-t14z)

Row T-14, acceptance sentence: "Batch operation restores all affected quantities and associations."
Clone `C:\repos\xray-engine-w-lifecycle`, branch `feature/proof-t14-z01-tick-1111`, started from the integration tip
`bcc4fc12c4d8732ba795169affd65caa6e1decb9` (wave 150). Proof only: no file under `src/`, `public/`, `scripts/` or `planning/` was edited,
and the register is not edited here. Jev review is pending; nothing here says "approved". Headless Chromium against my own development
server (port 8132), synthetic fixtures only; no production, native or hardware claim.

## The owner answer this relies on

From `C:\repos\xray-coordination\ROAD-TO-375-2026-11-04.md`, section "Update 2026-11-10 (chief): OWNER ANSWERS from the decision sheet":

> - 76 (T-14): Undo for the current session is enough.

Question 76 asked whether the takeoff undo history must survive a reload or restart (default applied: no). The register named that as
"THE ONE NAMED LIMIT, and the reason the row stays partial". With the answer, the reading the chief gave this worker is: Undo for the
current session restores the batch, and the saved work must be exact after a reload. Both halves are checked below.

## What was run

1. The newest T-14 journey, `proof/growth/2026-11-06-t14-batch-restore/browser/t14-batch.mjs` with its helper `t14-lib.mjs`, copied
   UNCHANGED into `browser/` (git blob hashes equal the originals: `ea2af62e` and `c76b73e1`). It derives its output folder from where it
   lives and reads its seed and shared library from the original packages, so copying alone is enough. Command:
   `node proof/growth/2026-11-11-t14-tick/browser/t14-batch.mjs http://127.0.0.1:8132/` (log `browser/t14-batch-green.log`).
2. Two expected-red runs of the same unchanged harness with ONE module rewritten as the dev server sends it, served through a Playwright
   route (`browser/red-route.mjs`, loaded with `node --import`; the breaks and the predictions are in `browser/red-predictions.json`,
   written before either red run). No source file was edited, so nothing had to be restored.

Dev server: `node node_modules/vite/bin/vite.js dev --host 127.0.0.1 --port 8132 --strictPort` from this clone at the tip (PID 41356).

## Result: PASS at both sizes, the same 54 checks per size as 2026-11-06

`browser/t14-batch.json`: result PASS, `source.commit` `bcc4fc12c4d8732ba795169affd65caa6e1decb9`, `source.changes` empty (the harness
reads `git status` of the eight takeoff source files itself), 34 captures, 0 browser errors.

| Scenario | What it proves (real clicks and keys; stored bytes read and parsed by the harness, not by the app) | Desktop 1280x800 | Tablet 834x1112 |
|---|---|---|---|
| S1 | a gate placed with the Gate tool, Delete with the gate selected: run A stays counted (5.00 m) and its item total right; one Ctrl+Z gives the gate and 4.00 m back; Ctrl+Y; after a reload 5.00 m and the assignment kept | 6 of 6 | 6 of 6 |
| S2 | bulk assign: preview lists every run and says what the takeoff will count (overlap held, 0.00 m -> 6.00 m); preview and Cancel change nothing (SHA-256 of the stored record equal); Apply 4; ONE Undo restores all four and the quantities; Ctrl+Y; a reassignment out of Rail and its undo; a wrong-kind batch refused with the reason, no total, Apply off; a rename between two undos; after a reload the batch is kept exactly and there is nothing to undo; Ctrl+Z after the reload changes nothing | 17 of 17 | 17 of 17 |
| S3 | bulk classify and one Ctrl+Z; bulk move to a trade (11.00 m -> 11.00 m, 3 -> 3 measurements); trade rename and two Ctrl+Z; remove an item with two assignments and Undo brings it back first with B.2, Carpentry and both assignments; after a reload everything is as it was (stored bytes equal) | 13 of 13 | 13 of 13 |
| S4 | a second window opens read-only and writes nothing; Take Over shows window one's batch exactly; its own batch, Undo and Redo; window one is shut out and its keys change nothing | 7 of 7 | 7 of 7 |
| S5 | backup downloaded and restored in a fresh profile: items, classification, trade, assignments and run lengths equal the sender's stored bytes; Fence 9.00 m, Rail 2.00 m; no undo history in the package | 5 of 5 | 5 of 5 |
| S6 | Ctrl+click chooses two assigned runs on the plan; ONE Delete removes both runs and the gate as one step; one Undo brings back both runs, the gate, the quantities and both assignments; Redo; after a reload the restored state is kept | 6 of 6 | 6 of 6 |
| **Total** | | **54 of 54** | **54 of 54** |

Against the 2026-11-06 evidence (`proof/growth/2026-11-06-t14-batch-restore/browser/t14-batch-desktop.json` and `-tablet.json`), every
check text was compared: 102 of 108 are identical word for word; the other 6 differ only in a hash of the stored record that contains
the time it was saved (S2 "previewing-changes-nothing" and "cancel-changes-nothing" at each size, which compare that hash before and after
within the same run) and the SHA-256 of the downloaded backup (S5, same 11532 bytes, the package holds a time). No check moved, no number
changed.

The two halves of the owner's reading, by check:
- **Undo for the current session restores the whole batch:** S2 `one-undo-restores-all-four-and-the-quantities`, `second-undo-takes-back-the-batch-and-keeps-the-Rail-assignment`;
  S3 `one-ctrl-z-unclassifies-both-and-leaves-the-assignments`, `ctrl-z-puts-the-trade-name-back-on-both`,
  `undo-brings-back-the-item-in-its-place-with-classification-trade-and-both-assignments`; S6 `undo-brings-back-both-runs-the-gate-the-quantities-and-both-assignments`;
  S1 `undo-gives-the-gate-and-4.00-m-back`; S4 `window-twos-undo-gives-the-saved-state-back-exactly`. All pass at both sizes.
- **The saved work is exact after a reload:** S1 `after-reload-5.00-m-and-the-assignment-kept`, S2 `after-a-reload-the-batch-is-kept-exactly-and-there-is-nothing-to-undo`
  and `ctrl-z-after-a-reload-changes-nothing`, S3 `after-a-reload-everything-is-as-it-was`, S6 `after-a-reload-the-restored-state-is-kept`, and across
  profiles S5 `restored-items-classification-trade-and-assignments-are-exactly-the-sender's`. All pass at both sizes.

## Expected red, served by route (no source edit)

One red run per main claim. `browser/red-route.mjs` wraps playwright's `chromium.launch` so every browser context the UNCHANGED harness
opens gets a route, installed before any page loads, that fetches the module from the dev server, rewrites one text in the TRANSFORMED
module (the text must be found exactly once, or the request is failed) and serves it. Command:
`T14_RED=<break> node --import <file URL of red-route.mjs> t14-batch.mjs http://127.0.0.1:8132/ --expect-red --tag=route-<break>`.
The predictions were written into `browser/red-predictions.json` before either run. Both result files say `source.changes` empty: no
source file was touched.

| Break (claim) | Module and rewrite (as served) | Served at 1280x800 / 834x1112 | Red scenarios at BOTH sizes (first failing check) | Green at both sizes | As predicted |
|---|---|---|---|---|---|
| `undo` (one session Undo restores the whole batch) | `/src/studio/store.ts`: `if (entry.takeoff) {` -> `if (false && entry.takeoff) {` (undo and redo skip the takeoff part of a step) | 12 / 12 | S2 `one-undo-restores-all-four-and-the-quantities` (after Undo all four still "Fence", Fence 6.00); S3 `one-ctrl-z-unclassifies-both-and-leaves-the-assignments` (both still `k-b2`); S4 `window-twos-undo-gives-the-saved-state-back-exactly` | S1, S5, S6 (their undo is the geometry part of the step, which the break leaves alone) | yes, exactly |
| `reload` (the saved work is exact after a reload) | `/src/studio/persistence.ts`: `job: parseFencingJob(candidate),` -> `job: { ...parseFencingJob(candidate), takeoffAssignments: [] },` (the saved project is read back without its item assignments) | 12 / 12 | S1 `after-reload-5.00-m-and-the-assignment-kept` (External wall 0.00); S2 `after-a-reload-the-batch-is-kept-exactly-and-there-is-nothing-to-undo` (Fence 0.00); S4 `taking-over-shows-window-ones-batch-and-writes-nothing` (Fence 0.00); S6 `after-a-reload-the-restored-state-is-kept` (External wall 0.00); S5 at a step, not a check: in the fresh profile "Restore this snapshot and reload" stayed disabled (60 s timeout) | S3 | the four predicted, yes exactly; S3 and S5 were written down as not predicted and came out green and red |

Files: `browser/t14-batch-red-route-undo.json`, `browser/t14-batch-red-route-reload.json` (and their `.log`), `browser/red-route-undo.json`
and `browser/red-route-reload.json` (how often the rewrite was served, per viewport, and the URLs: only
`http://127.0.0.1:8132/src/studio/store.ts` and `.../persistence.ts`; no problems), captures in `runs-red-route-undo/` and `runs-red-route-reload/`.

Why S3 stays green under `reload`: its reload check compares only the stored bytes, and loading does not write the job back, so the
dropped assignments never reach storage; the screen totals that S1, S2, S6 read do show it. This is a weakness of S3's check alone; the
same claim is caught by four other scenarios at both sizes.

Red captures opened: `runs-red-route-undo/desktop-1280x800/99-S2-state-at-the-failing-check.png` (after the Undo the panel says "Last
change: Added takeoff item "Slab"" with "Undo last takeoff change" still offered, and the overlap review still lists "Fence - Sheet 1,
Review required": the batch step was dropped without being undone); `runs-red-route-undo/tablet-834x1112/99-S3-state-at-the-failing-check.png`
(after Ctrl+Z Rail still shows "B.2 External walls"); `runs-red-route-reload/desktop-1280x800/99-S1-state-at-the-failing-check.png` and
`.../99-S6-state-at-the-failing-check.png` (after the reload the takeoff guide reads "Name it and assign it" again, the evidence layers
count 2 and 3 measurements and the plan shows the runs with no item); `runs-red-route-reload/tablet-834x1112/99-S5-state-at-the-failing-check.png`
(the SENDER's window at the failure: Project backups, "Package verified; download requested", backup "T-14 batch backup", revision 11,
11.3 KB; the disabled Restore button is in the second profile, which the harness does not capture).

## Captures opened (green run)

- `runs/desktop-1280x800/10-bulk-preview-overlap-words.png`: Measure panel, "4 measurements chosen", Assign to Fence; the preview lists
  Measured wall A (5.00 m), Measured wall B (4.00 m), Run 03 (3.00 m), Run 04 (2.00 m), each "not assigned -> Fence", and the item line
  "Fence (2 more measurements would be held for overlap review and left out of this total until reviewed; it would count 2 measurements,
  now 0): 0.00 m -> 6.00 m"; "Apply 4 changes" and Cancel.
- `runs/tablet-834x1112/13-after-undo-measurements.png`: after the one Undo, all four measurements (5.00, 4.00, 3.00, 2.00 m) read
  "Not assigned" and the line "4 measurements are not assigned to an item yet."
- `runs/tablet-834x1112/14-wrong-kind-refused.png`: "1 measurement chosen", Assign to Slab, preview "Measured wall A (5.00 m): not
  assigned -> Slab", the reason in red '"Slab" measures area, so it cannot take Measured wall A.', no item total, "Apply 1 change" greyed.
- `runs/desktop-1280x800/22-removal-undone.png`: after the removal is undone, Fence is first again, 2 measurements, B.2 External walls,
  trade Carpentry, 9.00 m; Rail below it with 2.00 m.
- `runs/desktop-1280x800/40-restored-in-a-fresh-profile.png`: a fresh profile after Restore: Fence 9.00 m (2 measurements, B.2,
  Carpentry), Rail 2.00 m; the geometry Undo and Redo are greyed (no history came with the package).
- `runs/tablet-834x1112/51-group-delete-undone-measurements.png`: after one Undo of the group Delete, Measured wall A 4.00 m and
  Measured wall B 4.00 m both assigned to External wall, Gate 01 listed (1 ea).
Layout seen in passing (not a T-14 figure): at 1280x800 the items table is wider than its panel and scrolls sideways; at both sizes a
blank band shows at the bottom of some captures after the harness scrolls. The same notes were in the 2026-11-06 package.

- `runs/desktop-1280x800/31-first-window-after-takeover.png`: window one after window two took over: "Project is currently open in another
  window (Read-Only Mode)", Take Over Session and Retry, no editing tools.

None of the 34 green captures is byte-identical to the 2026-11-06 ones (1 of 34 is), but 31 of them are byte-identical to captures
already in the screenshot library from the 2026-11-10 U-05 ripple run of this same harness (for example
`T/T-14/2026-11-10/u05fix-ripple-t14-desktop-green-10-bulk-preview-overlap-words.png`), so shot-filer skipped those as duplicates.

All captures are filed with `node C:/repos/xray-coordination/shot-filer.mjs <runs folder> --row T-14 --label tick --apply` into
`C:/Users/danie/Pictures/xray/xray/T/T-14/2026-11-11/` (log `browser/shot-filer.log`). The two red runs name their failure captures alike,
so the `reload` run's replaced four of the `undo` run's in the library; those four were filed again with `--label tick-undo`.

## Phone and portrait-tablet look (user's multi-view rule; look only)

`browser/phone-look.mjs` (log `browser/phone-look.log`, captures `runs-phone/`): its own headless contexts at 390x844 and 820x1180 with touch,
the same synthetic job seeded, Takeoff > Measure, two Choose boxes tapped; nothing applied or saved. Both: the bar reads "2 measurements chosen,
Assign to, Not assigned, Preview", the page does not scroll sideways, no page errors. Seen in the captures: at 820x1180 the measurements table,
the bar and Preview are fully in view. At 390x844 the measurements table is cut at the right edge (the Calibration column is clipped and the
Quantity and Item columns are off to the right inside the table), the bottom "Report a problem / Live assistant" bar covers the lower half of
the bulk bar's Preview button, and the top tab row is clipped ("De..."). Those are phone-width layout issues of the U-06 kind, not a T-14
quantity or association; phone is not one of the row's evidence sizes.

## What is NOT proved

- Undo surviving a reload or restart: it does not, by design, and the owner has said session undo is enough (answer 76).
- Thousands of measurements by clicking (there is no choose-all control; 10000 markers were measured at the store on 2026-11-06, not re-run).
- A browser group Delete of areas and markers, and an unassign in the browser (unit tests and the random probe of 2026-11-06 cover them; not re-run).
- "An undo that would overwrite a later change refuses": unit test only (no screen route makes the case); not re-run here.
- Split and merge of runs give new ids, so a run's item assignment is not carried (owner question 53, still open; restored by Undo).
- The imperial display of the preview words; the production build; a real phone or tablet; an installed app; production; Jev.
- Phone width as a harness run: the user's multi-view-audit frame cannot host this app headless ($_TSR error, recorded 2026-11-06), so
  phone and portrait tablet were only LOOKED at as plain viewports (section above); the journey itself runs at the project's two evidence sizes.

## Expiry checks on the committed tree

Run on the committed tree `6f2c93f71` (this branch with both tick-prep packages committed; proof files only on top of `bcc4fc12c`):
- `node scripts/proof-expiry.mjs`: 25 verified rows: 25 current, 0 expired, 0 unpinned (33 partial rows with a pinned proof: 2 fresh, 31 stale). Exit 0. `gates/proof-expiry.log`.
- `node scripts/proof-expiry.mjs --register`: the same, plus 75 ticked rows outside the pricing-rows package: 75 current, 0 expired. Exit 0. `gates/proof-expiry-register.log`.
Nothing expires: this package adds proof files only.
