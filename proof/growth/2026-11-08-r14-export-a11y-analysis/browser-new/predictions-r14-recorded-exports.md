# R-14 recorded-exports journey: predictions written BEFORE any expected-red run (wk-r14, 2026-11-08)

Journey `browser-new/r14-recorded-exports-journey.mjs`, desktop 1280x800 and tablet 834x1112, one walk per size on the bundled Ruffles Prepared reconstruction. Check ids are `stage:id`. Each break is ONE line in ONE source file,
run on its own, and the source is restored byte for byte (blob hash compared) after it. Every check not named stays green. A group that throws is recorded as `<stage>:stage-completed` red and the checks after the throw in that group are not run
(they are then absent, not green): I name those too.

## Break 1: brief-camera-dropped (src/studio/RenderStudio.tsx line 79: `camera: captured.camera,` becomes `camera: null,`)
Red at both sizes (2): C:brief-camera-is-the-recorded-camera, D2:brief-camera-is-the-recorded-camera.
Stay green: C and D2 brief-carries-the-note-and-the-set (the view inside the brief is intact), D2 brief-after-the-reload-is-the-same-view (both briefs have `camera: null`, so they are equal; that check does not look at the camera by itself).

## Break 2: brief-set-dropped (src/studio/RenderStudio.tsx line 80: `modelView: captured,` becomes `modelView: { ...captured, visibility: { hidden: [] } },`)
The brief says the view was recorded with nothing hidden.
Red at both sizes (2): C:brief-carries-the-note-and-the-set, D2:brief-carries-the-note-and-the-set.
Stay green: the camera check (it reads `brief.camera`, not the view's), D2 brief-after-the-reload-is-the-same-view (both briefs are changed the same way).

## Break 3: recorded-png-keeps-the-plain-name (src/studio/SourceBuildingViewer.tsx line 729: `(recordedView ? "-recorded-view.png" : "-reconstruction.png")` becomes `"-reconstruction.png"`)
Red at both sizes (1): D:file-is-named-for-what-it-is.
Stay green: D:footer-text-carries-the-recorded-note (the note is drawn by other code, not by the name), every A check.

## Break 4: brief-not-tabbable (src/studio/RenderStudio.tsx line 147: the Download local brief button gets `tabIndex={-1}`: `<button type="button" className="pill inline-flex items-center gap-1.5" onClick={handleExportBrief} disabled={!captured}>` becomes `<button type="button" tabIndex={-1} className="pill inline-flex items-center gap-1.5" onClick={handleExportBrief} disabled={!captured}>`)
The button can still be clicked with a pointer but Tab skips it.
Red at both sizes (4 certain): C:download-local-brief-is-reached-by-tab (Tab never lands on it), C:stage-completed (pressing Enter on whatever has focus downloads nothing, so group C throws; the checks of C after the first one are absent),
D2:download-local-brief-is-reached-by-tab (D2 repeats the step after the reload and fails the same way) and D:stage-completed (group D throws at D2's download; the rest of D2 is absent).
Either: E:ax-button-download-local-brief (I do not know whether the accessibility tree reports a button with tabindex -1 as not focusable).
Stay green: every A and B check, the C checks before the throw, the D restore and PNG checks, the other E checks.
