# R-04 drawing-sets journey: predictions written BEFORE any expected-red run (wk-r14, 2026-11-08)

Journey `browser-new/r04-drawing-sets-journey.mjs`, desktop 1280x800 and tablet 834x1112, two walks per size (framing, plan-trace). Check ids are `stage:id`. Each break is one change to one source file,
run on its own, and the source is restored byte for byte (blob hash compared) after it. Every check not named stays green. "either" = I cannot say which way it goes and will say what it did.

## Break 1: restore-sets-no-visibility (src/studio/SourceModelViewer.tsx, the restore effect: the line `setVisibility(restoredVisibility.hidden.length || pending.view.roof ? restoredVisibility : { hidden: ["kind:roof"] });` becomes `void restoredVisibility;`)
Restore Camera in Model puts the camera back and applies no hidden set: the viewer keeps whatever set is on screen (in the session, set B; after a reload, everything shown).
Red in BOTH walks at both sizes (9 per walk):
- S2: restore-gives-the-recorded-picture, restore-presses-the-chips-of-set-A, restore-gives-the-viewers-list-of-set-A
- S3: png-differs-from-the-other-set (the broken restore leaves set B on screen at the recorded camera, which is exactly the picture of set B)
- S4: restore-after-reload-gives-the-recorded-picture, restore-after-reload-presses-the-chips-of-set-A, restore-after-reload-gives-the-viewers-list-of-set-A
- S5: restore-after-reload-gives-set-B, restore-presses-the-chips-of-set-B
Either: S3 png-is-a-valid-recorded-view-file, S3 png-footer-carries-the-note, S4 png-is-a-valid-recorded-view-file, S4 png-footer-carries-the-note (the note may be withheld while the live set differs from the record, which would also rename the file).
Stay green: every S1 check, S2 record-holds-exactly-set-A, S2 restore-puts-the-camera-back, S4 after-a-reload-the-record-is-offered-with-set-A, S4 restore-after-reload-puts-the-camera-back, S5 one-record-holding-exactly-set-B.

## Break 2: record-drops-visibility (src/studio/traceRecord.ts, traceViewInput: `visibility: state.visibility,` becomes `visibility: { hidden: [] },`)
The view is recorded with no hidden set at all.
Red in BOTH walks at both sizes (11 per walk):
- S2: record-holds-exactly-set-A, restore-gives-the-recorded-picture, restore-presses-the-chips-of-set-A, restore-gives-the-viewers-list-of-set-A
- S4: after-a-reload-the-record-is-offered-with-set-A, restore-after-reload-gives-the-recorded-picture, restore-after-reload-presses-the-chips-of-set-A, restore-after-reload-gives-the-viewers-list-of-set-A
- S5: one-record-holding-exactly-set-B, restore-after-reload-gives-set-B, restore-presses-the-chips-of-set-B
Stay green: S1, S2 restore-puts-the-camera-back, S3 (all four: the live set after the broken restore is everything shown, which is not set B, and the record then matches), S4 PNG checks and camera, S5 set-B-is-the-same-picture-as-before.

## Break 3: reload-loses-record (src/studio/modelViewSnapshot.ts, readStoredModelView: `if (!storage ||` becomes `if (true || !storage ||`)
A recorded view stored on the device is never read back.
Red in BOTH walks at both sizes (2 per walk): S4: after-a-reload-the-record-is-offered-with-set-A, S5: later-stages-were-run (Restore camera in Model is not offered after the reload, so the rest of S4 and S5 do not run).
Stay green: every S1, S2 and S3 check (the record is held in session memory until the reload).

## Break 4: framing-digest-raw (src/studio/SourceModelViewer.tsx, the restore effect: `traceRestoreAction(pending, binding, traceMode, sceneDigest)` becomes `traceRestoreAction(pending, binding, traceMode, digestHeld?.digest ?? null)`; the framing saved-view defect of 2026-11-07 put back)
Red ONLY in the framing walk, at both sizes: the plain plan trace walk stays green (30 of 30) because its mode never flips.
Red in the framing walk: S2: restore-gives-the-recorded-picture, restore-puts-the-camera-back; S4: restore-after-reload-gives-the-recorded-picture, restore-after-reload-puts-the-camera-back; S5: restore-after-reload-gives-set-B.
Either: S2 restore-presses-the-chips-of-set-A, S2 restore-gives-the-viewers-list-of-set-A, S3 png-is-a-valid-recorded-view-file, S3 png-footer-carries-the-note, S4 png-is-a-valid-recorded-view-file, S4 png-footer-carries-the-note, S4 chips and list, S5 restore-presses-the-chips-of-set-B (a refused restore leaves the viewer on its own view; I do not know whether it keeps the chips of the session).
Stay green: every S1 check, S2 record-holds-exactly-set-A, S4 after-a-reload-the-record-is-offered-with-set-A, S5 one-record-holding-exactly-set-B.
