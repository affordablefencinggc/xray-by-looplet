# I-10 Referenced file management: every link status, every export refusal, pinned to the tip (wk-i10, 2026-11-04)

Requirement: **I-10 Referenced file management** - "Missing external dependencies are reported before issue."

Earlier proof this builds on: `proof/growth/2026-10-31-exchange-i10/README.md` and `proof/growth/2026-10-31-exchange-i10-combined/README.md` (wave 49).
That journey linked one DXF and proved two statuses (present, stale) and the refusal of two exports (sheet PDF and issue PDF). The missing
and unreadable statuses, the PDF, SVG and DWG link kinds, several links at once, and the DXF, IFC and GeoJSON refusals were covered only by
unit tests with an injected verifier (`src/studio/architect/ArchitectCadExchange.scope.test.ts`). This package is one journey on the current
integration tip that takes all of those from the page, plus ten expected-red runs.

No application source was changed (`src/**` clean before, during every green run and after every expected-red run).

## What I ran

All in my own clone `C:/repos/xray-engine-codex-1`, branch `feature/proof-i10-1104` from the integration tip
`0454f5cbb0bd5d0a86f7d23c6125e6aee5b7ebd5`, `vite dev` on 127.0.0.1:8125 from that clone, Playwright Chromium 151.0.7922.34 headless, a
fresh profile per run, desktop 1280x800 and tablet 834x1112, real pointer events (`page.mouse`, locator clicks), real typing, native file
choosers. Board name `wk-i10`.

Process record (mine only): dev server chain `node scripts/with-app-env.mjs vite dev ...` PID 84212 (created 2026-11-04T16:32:27.408+10:00)
-> `cmd.exe /c vite dev ...` PID 55948 (16:32:41.197) -> `node vite.js dev --host 127.0.0.1 --port 8125` PID 45440 (16:32:41.234).
At the end I re-checked the creation time and command line of PID 45440 (matched, stopped); PIDs 55948 and 84212 had already exited with it.
Port 8125 shows only TIME_WAIT afterwards. Each journey launched its own Chromium and closed it. Temp files (`node_modules/.cache/w-tmp/i10-*`,
the dev server log) were removed.

1. **Baseline** `browser/i10-external-references-baseline.mjs`: byte for byte (`cmp` identical) the newest earlier harness
   `proof/growth/2026-10-31-exchange-i10-combined/browser/i10-external-references.mjs` (sha256 `3523af32...`). It runs desktop, tablet and phone
   (390x844, outside the brief's sizes; I do not rely on it) and a multi-view-audit overlay step at desktop. Run twice (the first attempt is in
   `attempt1-baseline-failed-mva/`), same result both times: **tablet 11/11 and phone 11/11 pass; desktop passes its first four checks and then
   fails `mva-phone-frame-rendered-and-inspected`** (`browser/baseline.json`, `browser/baseline-run.log`, captures `runs-baseline/`). The cause is not I-10:
   the overlay's device frame loads a second copy of the app and that copy does not start on this dev server. `browser/mva-frame-diagnosis.mjs`
   and `.log` show it: `pageerror: $_TSR is not defined` / `Invariant failed: Expected to find bootstrap data on window.$_TSR`, frame body text length 0
   after 8 s. I did not check whether the same happens on another clone's server. Because the unchanged harness stops at that step on desktop, its
   remaining desktop checks (sheet PDF, issue PDF, stale, refusals, repair) never ran at desktop in the baseline; they run at desktop in the extended
   journey below, and they ran green at tablet in the baseline. The multi-view-audit overlay is therefore not part of this evidence.
2. **Extended journey** `browser/i10-link-statuses.mjs` (sha256 `12a1b4ea17dd2fa3d6a95f2c9f77c4f0473ce8a66d0b1d367a21d84caecdd839`, the same file for
   the green run and all ten red runs). 88 soft checks per size (a failed check is recorded and the journey continues), each reading page text, saved
   design state (localStorage), the stored bytes (IndexedDB, hashed independently in the page) or the downloads folder. Expected strings are computed in the
   harness, not read back from the app.
3. **Green** `node i10-link-statuses.mjs http://127.0.0.1:8125/`: `browser/green.json`, captures `runs-green/`, log `browser/green-run.log`.
4. **Expected red**, ten named breaks, one source edit each (`--expect-red=<variant>`, run by `browser/run-red-all.sh`, log `browser/red-all.log`).
   The harness refuses to start if `git status` shows a tracked change outside this folder or an untracked file under `src/`; it applies the edit
   (exactly one regex match required), waits until the dev server serves the changed module, runs both sizes, then rewrites each edited file from the bytes
   it read first and compares SHA-256 and `git diff --stat -- src`. A break is required to turn red exactly the checks listed for it in the harness
   (`expectedRed()`, written from what each break removes before any run); any other failure or any listed check that stays green fails the run.

### The journey (per size)

The demonstration design is loaded and one reference line is drawn with the Line tool (two real pointer clicks) so GeoJSON has something to export.

- **Setup / self-walk inputs**: no links says so; an empty file, a plain-text file named `.dxf`, and a sparse file one byte over 100 MB are each refused with a
  sentence, nothing is linked and nothing is stored.
- **Link four kinds** through the real file chooser: `Synthetic-External-CAD-Reference.dxf` (54 B), `Synthetic-External-Plan.pdf` (797 B, the repo's synthetic
  printed-scale PDF), `Synthetic-External-Site.svg` (224 B), `Synthetic-External-Detail.dwg` (64 B, the AC1015 signature plus zeros). Saved record: name, kind, size and
  SHA-256 equal to the SHA-256 the harness computed in Node, and four stored rows whose bytes hash to the same values.
- **Base**: with all four present, the downloads folder is empty, then all five exports succeed (sheet PDF, issue PDF with one issue record, DXF, IFC,
  GeoJSON), each a valid file of its kind and logged (the issue PDF records an issue instead), and the folder holds exactly five files.
- **Stale**: one stored byte of the DXF flips. **Missing**: the PDF's stored document is deleted. **Unreadable**: a read fault is injected below the app
  at the IndexedDB API for the SVG's key (`IDBObjectStore.prototype.get` throws for that key; the stored bytes are intact, which the journey checks).
  For each, one at a time with the others present: `Check again`; the panel names every file with its status, the summary sentence and the blocked notice;
  the stored facts are read directly; then **all five exports are attempted and each must refuse** with the sentence naming exactly the bad file and
  status, and produce nothing: no download event, no new file in the downloads folder, no issue record, no export-log entry, design record unchanged.
- **Repair by re-linking the exact bytes**: stale -> "Repaired the stored ... source from the exact selected bytes ... The conflicting source record was retained."
  (same SHA-256, a new source record, the corrupted row kept); missing -> "Verified ... against the exact saved revision" and the row is back; unreadable ->
  while the fault is on, re-linking is refused ("Could not save plan content: Injected read fault ...") and the status stays unreadable; with the fault lifted,
  re-linking gives "Verified ..." and present. After each repair a DXF export is allowed again.
- **All three bad at once** (DXF stale, PDF missing, SVG unreadable, DWG present): panel, stored facts, five refusals each naming all three files in order and
  not the DWG; a reload (the injected fault is gone, the changed and deleted copies are not): stale and missing remain and a DXF export is refused naming both;
  repair the DXF: the next refusal (IFC) names only the PDF; repair the PDF: all four present.
- **A changed file** (a different valid DXF under the same name): a confirmation dialog names the file and both hashes; **Cancel change** leaves the saved
  references and every stored row exactly as they were; a second try with **Confirm design change** links the new revision under the same reference, keeps the
  old stored copy, and says so.
- **Final**: all five exports allowed again; the downloads folder holds exactly the 13 files of the allowed exports and none of the refused ones.
- **Duplicate and huge name**: the changed DXF's bytes linked a second time under a 214-character name is a separate fifth link, fits the panel, and is then removed.
  (The check name in the harness says 190; the name is 214 characters.)

### Results

| Run | desktop 1280x800 | tablet 834x1112 | Source after |
|---|---|---|---|
| Baseline (unchanged earlier harness, desktop/tablet/phone) | 4 pass, then fails at the multi-view-audit step | 11/11 | clean |
| **Green** `browser/green.json` | **PASS 88/88** | **PASS 88/88** | `source.changes` "" before, `changesAfterRun` "" |

Green evidence: `source.commit` `0454f5cbb0bd5d0a86f7d23c6125e6aee5b7ebd5`, `source.changes` empty (tracked changes anywhere outside this folder and untracked files under `src/`),
no browser errors at either size, no horizontal overflow (1280/1280 and 834/834), 22 refused export attempts per size, 13 downloads per size (the 13 allowed ones).

Expected red (each run `EXPECTED-RED-CONFIRMED`: at both sizes exactly the listed checks failed, none other, none of the listed stayed green; restore verified byte for byte, SHA-256 equal, `git diff --stat -- src` empty):

| Variant | The one deliberate break | Red checks per size (desktop = tablet) |
|---|---|---|
| `guard-open` | `externalReferences.ts`: `assertArchitectExternalReferencesReady` no longer throws (panel classification and all call sites intact) | 43: every refusal sentence and every nothing-produced check for the five exports in the stale, missing, unreadable and all-three phases (40), the two later refusals (after reload, after partial repair), and the final downloads count. No panel check goes red. |
| `stale-as-present` | `externalReferences.ts`: the byte-hash failure is classified present | 21: stale panel, 5+5 stale refusals, stale-after-reload, all-three panel and its 5 sentences, all-three-after-reload, the later DXF refusal, final count |
| `missing-as-present` | `externalReferences.ts`: an absent stored copy is classified present | 22: missing panel, 5+5 missing refusals, all-three panel and 5 sentences, all-three-after-reload, the DXF refusal after the reload, the rows after the partial repair, the IFC refusal after the partial repair, final count |
| `unreadable-as-present` | `externalReferences.ts`: a throwing read is classified present | 19: unreadable panel, 5+5 refusals, relink-under-fault stays unreadable, all-three panel and 5 sentences, final count |
| `panel-shows-present` | `ArchitectExternalReferences.tsx`: the row status word is always "present" (classification and guard intact) | 8: the four panel checks, the two reload checks that read rows, the partial-repair row check, relink-under-fault. No refusal check goes red. |
| `ungate-sheet-pdf` | `ArchitectSheets.tsx`: the sheet PDF export loses its call to the guard | 9: that export's refusal and nothing-produced checks in four phases, plus the final count |
| `ungate-issue-pdf` | `ArchitectSheets.tsx`: the issue PDF export loses its call | 9: same shape; the issue PDF is produced and an issue record is added in each bad phase |
| `ungate-dxf` | `ArchitectCadExchange.tsx`: DXF loses its call | 10: same shape plus the after-reload DXF refusal |
| `ungate-ifc` | `ArchitectCadExchange.tsx`: IFC loses its call | 10: same shape plus the partial-repair IFC refusal |
| `ungate-geojson` | `ArchitectCadExchange.tsx`: GeoJSON loses its call | 9: same shape |

Layers covered: the central guard, each of the five call sites alone, each of the three status classifications alone, and the panel's rendered status. A break at one
layer is not masked by another: with the guard open the panel still shows the bad statuses (capture below); with one status misclassified the other two phases still
refuse; with one call site removed the other four exports still refuse. The all-three phase asserts every bad file is named in the sentence, so a single misclassified
status cannot hide behind the other two refusals.

## What I read myself

I opened each of these captures (desktop 1280x800 and tablet 834x1112) and read them, not just the JSON.

Green, `runs-green/<size>/`, all 12 at both sizes (24 files):

- `01-four-sources-linked-and-current.png`: four rows (DXF 54 bytes, PDF 797, SVG 224, DWG 64) each with kind, size, SHA-256 prefix, source record and a green Present;
  "All 4 linked external source files are stored in this browser and match their saved revisions."
- `02-stale-dxf-panel.png`: "1 of 4 linked external source files cannot be verified: Synthetic-External-CAD-Reference.dxf (stale)."; the blocked notice; DXF Stale, the other three Present.
- `03-stale-repaired-by-exact-relink.png`: all four Present; "Repaired the stored Synthetic-External-CAD-Reference.dxf source from the exact selected bytes at SHA-256 d50cb68021a8.... The conflicting source record was retained."; the DXF's source record id has changed.
- `04-missing-pdf-panel.png`: "1 of 4 ... (missing)"; the PDF Missing, the rest Present.
- `05-unreadable-svg-panel.png`: "1 of 4 ... Synthetic-External-Site.svg (unreadable)"; the SVG Unreadable, the rest Present.
- `06-three-bad-at-once-panel.png`: "3 of 4 ... (stale); ... (missing); ... (unreadable)."; Stale, Missing, Unreadable, and the DWG Present. The footer line still says "Verified Synthetic-External-Site.svg against the exact saved revision" from the earlier repair (see observations).
- `07-three-bad-dxf-export-refused.png`: the red banner "Error: Cannot export or issue this design until its linked source files are available and current: Synthetic-External-CAD-Reference.dxf is stale; Synthetic-External-Plan.pdf is missing; Synthetic-External-Site.svg is unreadable. Re-link the exact source or reload the intended revision." (it reads the same at tablet, wrapped).
- `08-after-reload-stale-and-missing-remain.png`: after a reload "2 of 4 ... (stale); ... (missing)"; the SVG is back to Present (the injected fault does not survive a reload), the DWG Present.
- `09-all-repaired-present.png`: all four Present after the last exact re-link.
- `10-changed-file-confirmation.png`: the "Review design change" dialog: "Synthetic-External-CAD-Reference.dxf has different contents or identity from the saved Synthetic-External-CAD-Reference.dxf revision (d50cb68021a8...). Reload this linked reference as a new revision (3931a9c17d7d...)? The existing source bytes will be kept in this browser." with Cancel change and Confirm design change.
- `11-changed-file-confirmed-new-revision.png`: the DXF row now reads 126 bytes, SHA-256 3931a9c17d7d6ea6...; "Reloaded Synthetic-External-CAD-Reference.dxf as SHA-256 3931a9c17d7d.... The previous source is retained in this browser."; all Present.
- `12-duplicate-bytes-long-name.png`: five rows; the fifth is the same 126 bytes and hash under the long name, wrapped inside its card. Desktop: the panel column is wider than in the other captures (1224 px against about 1020) but stays inside the window; tablet: wraps within the 778 px panel, and the link notice wraps too.

Baseline: `runs-baseline/desktop-1280x800/failed.png` (the overlay's phone frame blank, the app behind it fine, the DXF Present) and `runs-baseline/tablet-834x1112/02-stale-source-blocks-export.png` (one DXF Stale, blocked notice). The other baseline captures were produced and are listed in `baseline.json`; I did not open them and do not rely on them.

Expected red, the capture at the failing step (both sizes unless said):

- `runs-expect-red-guard-open/desktop-1280x800/07-three-bad-dxf-export-refused.png`: no banner at all after the DXF attempt (the export ran); `.../tablet-834x1112/06-three-bad-at-once-panel.png`: the panel still shows Stale, Missing, Unreadable and the blocked notice (the classification is intact, only the refusal is gone).
- `runs-expect-red-stale-as-present/desktop-1280x800/02-stale-dxf-panel.png`: the corrupted DXF is Present and "All 4 ... match their saved revisions"; tablet `06`: "2 of 4 ..." naming only the PDF and SVG.
- `runs-expect-red-missing-as-present/desktop-1280x800/04-missing-pdf-panel.png`: the deleted PDF is Present; tablet `06`: "2 of 4 ..." naming the DXF and SVG.
- `runs-expect-red-unreadable-as-present/desktop-1280x800/05-unreadable-svg-panel.png` and tablet `05-unreadable-svg-panel.png`: the SVG is Present while its read fails.
- `runs-expect-red-panel-shows-present/desktop-1280x800/06-three-bad-at-once-panel.png`: every row says Present (orange chips for the bad ones) under the summary "3 of 4 ... (stale); ... (missing); ... (unreadable)"; tablet `02-stale-dxf-panel.png`: the stale row says Present under "(stale)".
- `runs-expect-red-ungate-dxf/desktop-1280x800/07-...png` and tablet: no banner after the DXF attempt in the all-three phase.

The other red captures (`ungate-sheet-pdf`, `ungate-issue-pdf`, `ungate-ifc`, `ungate-geojson`, and the remaining captures of every red run) were produced and are listed in each `expect-red-<variant>.json`; I did not open them. For those runs I rely on the recorded check details (for `ungate-issue-pdf`, for example, `issueRecordsAdded: 1` and `downloadEvent: true` in each bad phase against 0 and false in green).

Composition note: the panel captures are element captures of `section.arch-external-references` centred in the window so the sticky bottom bar does not cover the last row; at desktop the sticky workspace header covers the panel's own heading in captures 02 to 11 (the status rows, summary and notices are complete).

## What I relied on

- The page text, saved design state, stored rows and downloads folder the harness reads, recorded per check in `browser/green.json` (`detail` holds the observed values). The captures show the same things; no check is a picture alone.
- The application's own rules in `src/studio/architect/externalReferences.ts` (statuses present, missing, stale, unreadable; the refusal sentence), `ArchitectExternalReferences.tsx` (panel, link, re-link, remove), `ArchitectCadExchange.tsx` and `ArchitectSheets.tsx` (the six call sites). I read them and changed none permanently.
- Independent facts: SHA-256 of the fixtures computed in Node and of the stored bytes computed in the page; stored rows read straight from IndexedDB (`getAll`, never `get`, so the injected fault cannot touch the reads that check it).
- `git status`/`git diff` and SHA-256 before and after each break, plus a fetch of the served module to confirm the dev server really served the broken and the restored text.
- The unit suite `ArchitectCadExchange.scope.test.ts` was not re-run here; this package is browser proof only.

## Limits

- Headless Chromium driven by Playwright at two sizes only (desktop 1280x800, tablet 834x1112). No phone claim (the baseline phone run is not relied on), no other browser, no real touch hardware, no native or hardware claim. The multi-view-audit overlay could not be used (see What I ran, item 1).
- Synthetic data only: a 54-byte DXF, the repo's 797-byte synthetic PDF, a 224-byte SVG, a 64-byte DWG-signature file (not a drawable DWG; the app stores and hashes it, nothing here opens it), made-up names.
- **Unreadable is an injected fault.** The browser gives no way to make a stored read fail by editing data (a row with wrong metadata reads as missing, wrong bytes as stale), so the journey makes `IDBObjectStore.prototype.get` throw for one key. It proves what the app does when a read fails (status, refusal, nothing produced, relink refused), not that any real failure produces that.
- **DWG export is not exercised.** In the web build the Export DWG button is disabled ("DWG conversion is available in the Windows desktop app. Use DXF on the web."). Its call to the guard (`ArchitectCadExchange.tsx`, before `exportDxf`/`convertCad`) was read in source only and has no expected-red run.
- A linked file is bytes plus a SHA-256 stored in this browser; the record keeps no folder path. "Moved file" is handled by choosing the file again. There is no filesystem watcher and no CAD-style XREF re-path.
- The check covers linked external sources. The Backups dialog's check of every original drawing and photo the project refers to (`backupRestorePreflight.ts`, the 2026-10-29 update) was not exercised here.
- No standard is encoded, no qualified review has been done and Jev review is pending; no production claim.

## Self-walk (empty, duplicate, huge, reload)

- **Empty**: a design with no links says "No external sources are linked to this design." and "This design has no linked external source files."; a 0-byte file is refused ("Choose a non-empty external source no larger than 100 MB.") with nothing linked or stored; a text file named `.dxf` is refused ("...has a .dxf extension but has unrecognised file contents. Export it again in the correct format.") with nothing stored.
- **Duplicate**: the same bytes linked again is a separate link with its own source record and is present; removing it (Remove reference, confirm) leaves the original four. Re-linking exact bytes over a stale copy keeps the conflicting row beside the repaired one.
- **Huge**: a file one byte over 100 MB is refused before it is read; a 214-character name wraps inside the panel at both sizes with no page overflow.
- **Reload**: stale and missing survive a reload and are re-detected from the stored bytes; the unreadable fault, being a runtime injection, does not (the SVG is present again); the saved links and exact hashes survive.

## Defects found

None that makes the row's acceptance false. Observations, all left unfixed:

1. The notice line under the rows is not cleared when a later check changes a status: after the SVG repair it still reads "Verified Synthetic-External-Site.svg against the exact saved revision. Its source bytes are available in this browser." while the SVG row says Unreadable (captures 06). Cosmetic; the rows and the summary are right.
2. The repaired DXF's new source record id has no `document-` prefix (`bb421331-...` against `document-ccdb0cf1-...`), because the repair path mints it with the design's `uuid()`. Harmless to the checks.
3. A very long file name widens the panel's grid column on desktop (about 1020 to 1224 px); it stays inside the window.
4. Not gated by the linked-source check (read in source, not run): LandXML export, sheet PNG export, the design backup JSON, the opening-schedule CSV and the design-materials CSV. The row's delivered list is sheet PDF, issue PDF, DXF, DWG, IFC and GeoJSON; the others are outside it.
5. The clone `C:/repos/xray-engine-codex-1` had 47 untracked entries from earlier chats (old proof outputs, `.codex-temp/`) when I started; tracked files were clean. I did not touch them (no `git clean`). The harness therefore defines "source changes" as tracked changes outside this folder plus untracked files under `src/`; `evidence.source.preExistingUntrackedEntriesOutsideThisWork` records the count.

## Proposed register wording (for the chief)

The whole acceptance sentence is demonstrated for linked external source files, at desktop 1280x800 and tablet 834x1112, on one journey pinned to
`0454f5cbb0bd5d0a86f7d23c6125e6aee5b7ebd5`: a missing, a stale and an unreadable link are each named with their status (alone and all at once, DXF, PDF, SVG and DWG kinds,
several links), and before the sheet PDF, issue PDF, DXF, IFC and GeoJSON exports the app refuses in one sentence naming each bad file, with no download, no issue
record, no export-log entry and the design unchanged; re-linking the exact bytes restores a changed or deleted copy; a changed file needs a confirmation and declining
changes nothing. The register line's "Remaining" text, "Still open" sentence of the 2026-10-29 update and the 2026-10-31 pointer all predate wave 49 and are now wrong
in three places: a design does link PDF, DXF, DWG and SVG files (by SHA-256 revision, stored in the browser); a moved or changed file is re-selected and verified, repaired or reloaded
as a new revision (there is a re-link and reload, just not by path); and the readiness check does run before PDF, issue, DXF, IFC and GeoJSON exports, not only in the Backups dialog.

Suggested replacement for the old Remaining and "Still open" sentences, and the new update to append (state stays the chief's call):

> Remaining (replaces the 2026-10-29 "Still open"): a linked file is bytes and a SHA-256 kept in this browser, not a folder path, so there is no filesystem watcher and no CAD-style
> XREF re-path (a moved file is handled by choosing it again); the DWG export's refusal is read in source but not run (web DWG export is disabled, it needs the native bridge); LandXML,
> sheet PNG, design backup JSON and CSV exports are not gated by the linked-source check; the Backups dialog's check of every original drawing and photo is unchanged and not re-proved here;
> headless Chromium at two sizes only; Jev review pending; no production, native or hardware claim.
>
> Update 2026-11-04 (wk-i10): one clean journey on the integration tip at desktop 1280x800 and tablet 834x1112, headless Chromium, real pointer events, 0 browser errors, 88/88 checks per size:
> four linked originals (DXF, PDF, SVG, DWG) are saved with exact SHA-256, size and kind; a changed copy (stale), a deleted copy (missing) and a failed read (unreadable, an injected IndexedDB
> read fault) are each named with their status in the panel, one at a time and all three together; while any is bad the sheet PDF, issue PDF, DXF, IFC and GeoJSON exports refuse in one sentence
> naming each bad file and status, with no download (downloads folder checked), no issue record, no export-log entry and the design unchanged; re-linking the exact bytes restores a changed copy
> (repaired under a new source record, the conflicting one kept) and a deleted copy, and an unreadable one is present again once reads work; a changed file waits for a confirmation and declining
> changes nothing, confirming links a new revision and keeps the old copy; stale and missing survive a reload. Ten expected-red runs (guard open, each of the three status classifications, the panel
> status text, and each of the five exports losing its own guard call), one deliberate break each, fail exactly the named checks at both sizes and the source was restored byte for byte.
> Code commit `0454f5cbb0bd5d0a86f7d23c6125e6aee5b7ebd5`. Proof: `proof/growth/2026-11-04-i10-link-statuses/README.md`.

## Files

- `browser/i10-external-references-baseline.mjs`, `browser/baseline.json`, `browser/baseline-run.log`, `runs-baseline/`, `attempt1-baseline-failed-mva/`: the unchanged earlier journey and its two runs (desktop stops at the overlay step).
- `browser/mva-frame-diagnosis.mjs`, `browser/mva-frame-diagnosis.log`: the overlay frame failure.
- `browser/i10-link-statuses.mjs`: the extended journey, green and `--expect-red=<variant>`.
- `browser/green.json`, `browser/green-run.log`, `runs-green/` (24 captures).
- `browser/expect-red-<variant>.json` (ten), `runs-expect-red-<variant>/` (24 captures each), `browser/run-red-all.sh`, `browser/red-all.log`.
- All captures were also filed in `C:/Users/danie/Pictures/xray/xray/I/I-10/2026-11-04/` with `shot-filer.mjs` (green as `link-statuses-...`, each red variant as `red-<variant>-...`; duplicates by SHA-256 skipped).

Pin: Code commit `0454f5cbb0bd5d0a86f7d23c6125e6aee5b7ebd5`. Code: `src/studio/architect/externalReferences.ts`; `src/studio/architect/ArchitectExternalReferences.tsx`; `src/studio/architect/ArchitectCadExchange.tsx`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/model.ts`; `src/studio/documents.ts`; `src/studio/exportLog.ts`; `src/studio/backupRestorePreflight.ts`; `src-tauri/src/cad.rs`. Re-proof: proof/growth/2026-11-04-i10-link-statuses/README.md.
