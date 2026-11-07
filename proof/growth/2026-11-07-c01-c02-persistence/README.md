# C-01 and C-02: one derived scenario for the routes the two sentences name that the 2026-10-30 journey never ran (reload, backup and restore, a changed drawing in other units)

Worker: w-editor (chat xray-engine-64). Date: 2026-11-07. Branch feature/editor-c01-c02-persistence-1107, clone C:\repos\xray-engine-w-editor, from the integration tip `43c5ee614` (wave 95). **Proof only: no source file was touched, nothing expires.** Headless Chromium on this clone's own dev server (port 8127, started for these runs and stopped after them, as Daniel's load rule asks), desktop 1280x800 and tablet 834x1112, real clicks and typing.
The chief's go (after wave 95): the cheap proof-only items of my C-01/C-02 analysis (save and reload, project backup and restore, a changed DXF in inches, feet and metres) as ONE derived scenario with the exact diff kept and said loudly. Nothing here ticks a row or edits the register. Jev review is pending. Synthetic designs and files only; no production, native or hardware claim.

## 1. What this is, said loudly: a DERIVED copy of the derived curves.mjs

`browser/curves.mjs` is `proof/growth/2026-11-07-c01-c02-harness/browser/curves.mjs` (itself a derived copy of the 2026-10-30 file, see that package) with exactly these additions, shown by `diff -u` in `browser/diffs/curves.mjs.vs-derived.diff` (the cumulative diff against the 2026-10-30 original is `browser/diffs/curves.mjs.vs-2026-10-30-original.diff`):
- a fourth scenario `persistence` (about 130 lines) and its entry in the list of scenarios (`ALL`);
- an entry for it in the table of deliberate breaks (`BREAKS.persistence`, chosen by the environment variable `RED_BREAK`);
- `src/studio/projectBackupStorage.ts` in the list of source files the evidence records.
The three scenarios of the earlier delivery (polyline, spline, exchange) are untouched and were NOT run here: they passed on the previous tip (`508132819`) in `proof/growth/2026-11-07-c01-c02-harness/`; only `--scenario=persistence` was run.

The scenario has three parts, each run on its own (a part that fails does not stop the next):
1. **units**: a drawing written the way a CAD application writes it, in millimetres, centimetres, metres, inches and feet (the file's `$INSUNITS` 4, 5, 6, 1 and 2), holding a line, a circle, an arc (angles in degrees), a marked polyline (X-Ray's own) and a spline of X-Ray's own form with a fit tolerance, every length written as the millimetre value divided by the unit's factor and chosen with awkward decimals (12345.678901, 321.987654, 1234.567891 ...). Imported through Import DXF: it must come in as one of each, and every number must be the file's number times the factor to 1e-9 mm (the y turned; the arc's angles turned and swapped; the spline's tolerance in millimetres).
2. **reload**: a polyline (four typed points), a spline (six typed control points, tolerance 0.25), a line and a circle (the pixels of two clicks each) drawn with the app's own tools; an arc (the tools do not offer one here) put into the saved record; the page reloaded. The app must draw all five; the saved record must be exactly what it was; and when the app saves again (one more line drawn) every one of the five must be in the saved record exactly as it was.
3. **backup**: that design saved as a project backup through the Backups dialog; the five kinds taken out of the saved record; the page reloaded; the backup inspected and restored through Review restore impact and "Restore this snapshot and reload", the workspace opened: the saved record must hold the five kinds again exactly as they were when the backup was made, and the app must draw them.

## 2. Result: PASS, 19 of 19 at each size

`curves.mjs --scenario=persistence` at desktop 1280x800 and tablet 834x1112: **19 of 19 checks held at each size, 38 in all, 0 browser errors**; evidence commit `43c5ee614`, `git status -- src` empty (`browser/curves.out.txt`, `browser/curves.json`). A first run of the same scenario (18 checks, before I made one failure name itself, see section 4) passed too.

| Part | Checks per size | What held (the numbers are from the evidence, identical at both sizes) |
|---|---|---|
| units | 10 | the five files each come in as one line, one circle, one arc, one marked polyline and one spline of X-Ray's form, and every number is the file's number times the unit's factor within 1e-9 mm. The worst error found in each: millimetres 0 (exact), centimetres 1.82e-12 mm (line end), metres 1.14e-13 mm (circle centre), inches 4.55e-13 mm (polyline x), feet 9.09e-13 mm (spline y): floating point noise only |
| reload | 4 | the tools made the polyline of four exact typed points, the spline of six exact typed control points with tolerance 0.25, a line and a circle; after the page reload the app draws all five objects (marks 1, 1, 1, 4 and 154: the line, the circle, the arc, the polyline's four edges, the spline's 154 pieces); the saved record is equal to what it was (loading changed nothing); after one more line the five are in the saved record exactly as they were, the numbers to the digit |
| backup | 5 | the design (two lines, a circle, an arc, a polyline, a spline) saved as a project backup and "saved and verified on this device"; with the five kinds taken out and the page reloaded the saved record holds none; after Inspect, Review restore impact, "Restore this snapshot and reload" and Open workspace there is a saved design record and it holds the five kinds exactly as at the backup (2, 1, 1, 1, 1); the app draws all six objects again |

**Red proof that the checks are live** (desktop; `browser/curves.red.units.out.txt`, `curves.red.backup.out.txt` and the JSON beside them; each break restored byte for byte, `git status -- src` empty afterwards): breaking the inch factor in `exchange.ts` (25.4 becomes 25) failed the inches check (18 of 19 held, the other nine units checks held); breaking the backup in `projectBackupStorage.ts` (it leaves the saved design out) failed three named checks (16 of 19 held): there is no saved design record after the restore, the five kinds are not back, the app does not draw them.

## 3. What I opened

Desktop `06-restore-impact.png` (the Project backups dialog on the restore review: "Restore this snapshot and reload", the backup "curves-desktop-1280x800", 9.3 KB, revision 1) and tablet `05-after-reload.png` (the Design workspace after the page reload: the polyline above the building, the circle at the top right, the Undo button naming "add circle and arc"; the line, the spline and the arc are east of the visible plan). Not opened: the other four captures (the desktop after-reload and after-restore ones and the tablet restore ones). The checks are text and number checks read from the saved record and the page, recorded in the evidence JSON.

## 4. A note on how the checks were made to name their failures

My first version of the backup part crashed ("Cannot read properties of null") when the restore left no design record, which a red run caught only as an exception. I changed `kindsOf` to tolerate a missing record and added one check ("there is a saved design record") so that the failure is named, then re-ran everything; the numbers above are from that run. The change is in the diff.

## 5. What this adds to the rows (the chief decides the wording)

It closes the proof-only items of my analysis (`proof/growth/2026-11-07-c01-c02-harness/README.md` section 3 e and section 4 d): save and reload, project backup and restore, and a changed drawing in the five units now carry lines, circles, arcs, polylines and splines exactly, in the browser, at both sizes. What stays open is unchanged: the owner questions (ROAD 77 to 79), the DWG desktop environment, the bulged and foreign polylines, and the splines that are not X-Ray's form.
Proposed register wording for C-01 and C-02, if the chief wants it: "Save and reload, an on-device project backup and restore, and a changed DXF in millimetres, centimetres, metres, inches and feet carry a line, a circle, an arc, a marked polyline and a spline exactly (the file's number times the unit's factor to 1e-9 mm; a reload and a restore leave the saved record equal): proof/growth/2026-11-07-c01-c02-persistence/README.md."

## Limits

- The arc is put into the saved record, not drawn with a tool; the line and the circle are drawn with the tools (their numbers are pixels), the polyline and the spline with typed numbers.
- Reload and restore ran in one Chromium profile; the backup is the on-device project backup, not a downloaded or portable archive, and not another machine.
- The DXFs are written by this file, not by a CAD application; the polyline carries X-Ray's mark and the spline is X-Ray's form, so what is proved is the unit factor and the exactness of the read, not what a CAD program preserves.
- DWG, IFC, the portable archive and a clean machine are not covered; foreign and bulged polylines and splines that are not X-Ray's form are not in this scenario (the analysis names them).
- Headless development-browser proof on synthetic data at two sizes; no production, native or hardware claim. Jev review is pending and nothing here claims approval.

## What I ran, read and relied on

Ran: `curves.mjs --scenario=persistence` at both sizes (green), and at desktop under the two deliberate breaks.
Read: `ProjectBackups.tsx`, `BackupRestoreReview.tsx`, `projectBackupStorage.ts` (what a backup captures), `exchange.ts` (the unit factors), `dxfCurves.ts` (how X-Ray writes a SPLINE), the older harness `2026-10-28-t7-backup-restore-review/browser/r08-backup-restore.mjs` (the click sequence of a backup and a restore).
Relied on: the app and the page's own flows as they are on the tip.
