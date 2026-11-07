# A saved view of the generated wall framing is put back, not refused as an earlier trace (fix, R-08 family; wk-r14, 2026-11-07)

Chief's GO after the analysis in `proof/growth/2026-11-07-r08-framing-restore-analysis`. Branch `feature/fix-framing-restore-1107` in my clone `C:/repos/xray-engine-w-services`, from `262f834af`.
Fix commit `4ce0b418e60c96342938a3da31f8406f3eb11c00` (code and suite only). Not pushed.

## The defect, and the cause (from the analysis)

Visualise > 3D viewer on a drawing whose walls can be framed (the viewer opens on "Generated wall framing"), Record camera, Restore camera in Model: "The saved view was taken of an earlier trace of this drawing ... The view was not changed.", same session and after a reload.
The digests are EQUAL. The viewer reopens in plan-trace (the framing is not computed yet) and flips to framing when the outcome arrives; in the commit where the mode flipped, its restore effect still read the PREVIOUS mode's digest from state (`sceneDigest`), `traceRestoreAction` said stale, `clearViewRestore()` dropped the pending record 120 ms before the right digest arrived.

## The fix

- `src/studio/traceDigestState.ts` (new, pure): `traceDigestKey(sourceSha256, revision, mode)` (what a digest is computed for; the revision is written into a string exactly as `traceSceneDigest` does, JSON keeps parts apart) and `digestHeldFor(held, key)` (the held digest, only if it was computed for that key).
- `src/studio/SourceModelViewer.tsx` (+7 -3): the digest is held as `{ digest, key }` and the value used by the restore effect and by the review controls is `digestHeldFor(digestHeld, traceDigestKey(binding?.sourceSha256, recordRevision, traceMode))`, so in the commit where the mode or revision changes it is null until the digest for what is shown arrives; the restore effect then runs again (its dependency, `sceneDigest`, changes) and applies.
  A tighter variant than the one-token experiment of the analysis (`recordRef.current.digest`): that read the ref, which the digest effect resets in the same commit; this ties the state to its key, so it also covers the review controls (below) and needs no ref ordering.
- `traceRecord.ts` is NOT changed: a record of another trace, another drawing or another mode is still refused or ignored by `traceRestoreAction`.
- New suite `src/studio/traceDigestState.test.ts` (6 tests); to be registered in `scripts/src-test-files.json` by the chief (I did not edit it).

## What else reads the scene digest (asked in (d))

`grep -rn "sceneDigest\|traceSceneDigest" src` (non-test):
- `SourceModelViewer.tsx`: the restore effect (fixed), the camera publisher (reads `recordRef.current`, which the digest effect resets to null at the top of the same commit: already correct), the `<ModelReviewControls identity={{ ... sceneId: traceSceneId(traceMode), sceneSha256: sceneDigest }}>` (for the commit after a mode flip it was handed the new mode's scene id with the PREVIOUS mode's digest as the identity of what it presents; it now gets nothing until the digest for what is shown arrives. I did not walk the review controls in a browser for this; that is read from the source).
- `SourceBuildingViewer.tsx` (the catalogued reconstruction and the authored design, a different viewer): its own `sceneDigest` state is the SHA-256 of the fetched model bytes, set BEFORE `setModel(value)` and the restore effect requires `model` and `sceneDigest` and compares `pending.sceneSha256 !== sceneDigest`; `setModel(null)` runs at the start of each load, so while a new scene loads the restore effect returns early (no model). I found no equivalent race there; I did not run a switch-then-restore journey on it, so that is read from the source only.
- `traceRecord.ts` defines `traceSceneDigest`; `ModelReviewControls.tsx` only receives the digest as `identity.sceneSha256`.
Nothing else in `src` reads it.

## Evidence

1. Unit suite (`tests/`): module missing `unit-red-module-missing.log`; the current behaviour behind the final function names `unit-red-before-fix.log` (3 of 6 red: the held-for-the-key test, the reported-case test and the source-scope test; the other three green because they describe behaviour that was already right); `unit-green.log` 6 of 6.
   Four deliberate breaks, each red, restored byte for byte (blob hashes in `fixed-blobs.txt` and `breaks-run.txt`): the key ignored (`unit-red-break-key-ignored.log`, 2 red), the mode left out of the key (`-mode-left-out.log`, 2 red), the revision not written into a string (`-revision-raw.log`, 1 red), the viewer handing the restore effect the raw held digest (`-viewer-raw-digest.log`, 1 red).
   A node test cannot reproduce the React effect ordering itself; the reported case is reproduced as the sequence of calls the viewer made (the digest of the previous mode handed straight on = stale, tied to its key = wait, then apply), and the real ordering is proved by the browser journey below.
2. Browser journey `browser/fix-framing-restore-journey.mjs`, desktop 1280x800 and tablet 834x1112, headless Chromium, real clicks, drags and file choosers, on the synthetic junction sheet in FRAMING and on the synthetic printed-scale plan in plain PLAN TRACE (22 checks per walk):
   S0 the viewer, Plan pressed, camera dragged away; S1 same session: Record camera with a note, Restore camera in Model: not refused, camera within 0.001 of the recorded one, Plan on, and the PNG export is `recorded-view.png` with the note as a footer; S2 a RELOAD between record and restore: same three; S3 another trace: the stored record's scene digest is replaced (`ffffffff`) and the page reloaded: Restore is REFUSED with the note and the camera is not applied; S4 another drawing added through Add drawing: the record is not offered for it (Restore camera in Model is disabled, "Camera brief Not recorded"), then back on the first drawing through the Source drawing control: the record is offered and restores.
   - The Source drawing select is a zero-size control a real pointer cannot reach, so the switch back uses Playwright's forced select on it (a real change event on the page's own control); said here rather than hidden.
   - Before the fix (the old viewer swapped in, `tests/before-run.txt`): `tests/journey-before-desktop.log`, `-tablet.log`: 36 of 44 pass per size; 8 red per size, all in the FRAMING walk (S1, S2 and S4 not refused / camera put back, S1 and S2 PNG note); the plain plan trace walk passes all 22 and S3 (refusal) passes in both: as predicted.
   - After the fix: `tests/journey-green-desktop.log`, `-tablet.log`: 44 of 44 at each size; 0 browser errors.
   - Break A (the restore effect handed the raw held digest, one token): `-break-a-desktop.log`, `-tablet.log`: 36 of 44, the same 8 red per size as before the fix (the framing walk only). Break B (`traceRestoreAction` always applies, one line in `traceRecord.ts`): 40 of 44, S3 "refused" and "not applied" red in BOTH walks (4 per size). Both exactly as predicted in `tests/predictions-written-before-the-break-runs.txt` (written before the runs). Files restored and blob-checked after each (`tests/breaks-run.txt`).
   - Phone 390x844, plain viewport, look only (the device frame cannot host the app headless): `tests/journey-green-phone.log`, 44 observations, 0 notes; captures in `runs/green`.
3. `tsc --noEmit` exit 0 (`tests/typecheck-final.log`); 94 of 94 tests across the new suite and every suite that reads the viewer or the record (traceRecord, componentsRecord, orbitKeyboard, planCameraPose, modelViewSnapshot, canvasBlank, framingMessage, glossary, materialTransparency, viewerSectionBounds, waitingNotes): `tests/unit-viewer-suites.log`.
4. Owner's real plan, LOCAL ONLY (the drawing and its captures are not in the repository; counts only): `LOT 31 WARDOO STREET REV H.pdf`, desktop 1280x800, the viewer on "Generated wall framing - 615 parts" after 20 s: with the OLD viewer Record camera then Restore: the "earlier trace" note appears and the camera stays 52.77 units from the recorded one, same session and after a reload (the defect is real on a real plan, not only the synthetic sheet); with the fixed viewer: no note, gap 0.0000, Plan on, same session and after a reload; 0 browser errors in both. I opened the fixed after-reload capture and the old same-session capture (in my scratch folder, not committed).

Captures: `runs/before` (red), `runs/green`, `runs/break-a-raw-digest`, `runs/break-b-always-apply`, and the exported PNGs in `exports/` (a PNG here is only the model view of the synthetic fixtures); filed in the screenshot library under R/R-08/2026-11-07.
Opened and read: before S1 restored at desktop (the refusal note over the viewer's own isometric view) and green S1 restored (the recorded Plan view back); green S3 refused (the note, the default view); the green exported PNG after the reload (the recorded view with "Recorded view note: Framing restore note: north corner" as its footer); green desktop "Renders with the other drawing" (Camera brief Not recorded, Restore disabled); green desktop S4 back restored (the recorded top view); green tablet S2 restored after reload; green plan-trace desktop S1 restored.
Not opened: the other captures and the break-run captures; they rest on the checks.

## Rows a fix like this expires

`SourceModelViewer.tsx` is in the rows.mjs code lists of R-01, R-07 and R-08 (and R-14, partial). The chief redoes the package re-proof for them (R-07 and R-08 harnesses and the register are not touched here). The exact `proof-expiry --register` output on the committed tip is in the delivery message and `tests/expiry-on-committed-tip.txt`.

## Limits and what is still open

Development server, headless Chromium, desktop 1280x800 and tablet 834x1112, synthetic fixtures in the repository (plus the owner's real plan locally); no production, native or hardware claim; Jev review is pending and this is not an approval.
Open: a plain-trace record taken on a drawing that CAN be framed (Framing switched off, then the viewer reopens with Framing on again) is not tested; the source-linked components restore uses the same code path (mode `components`, its own revision) and was not re-walked; the `SourceBuildingViewer` restore is judged from the source only (above).
