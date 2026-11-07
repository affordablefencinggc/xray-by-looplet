# A saved view of the generated wall framing is refused as "taken of an earlier trace": analysis (wk-r14, 2026-11-07)

ANALYSIS ONLY. Nothing in the repository's source was edited; the one-token experiment below is a Playwright route override of the dev server's copy of a module (`browser/framing-restore-diagnostic.mjs`). The chief said: do not build before "go".
Branch `feature/proof-q02-smoke-1107` (my clone `C:/repos/xray-engine-w-services`), code tips `43c5ee614` (first runs) and `b281600165736e2e8656dc4bad900f0afbc1391e` (wave 97, with the Plan camera fix; all three runs repeated).

## What the person sees

Visualise > 3D viewer > Existing building visualisation, a drawing whose walls can be framed (the viewer opens on "Generated wall framing"), Record camera on the Render page, Restore camera in Model: the viewer shows "The saved view was taken of an earlier trace of this drawing (its page or scale has changed since, ...)" and keeps its own view. Same session, nothing changed in between.

## Where the revision comes from, and what the digest is

(Line numbers are those of the wave 97 tip `b28160016`.)

- `LiveWireframeViewer.tsx:606-609` passes the viewer `mode={framingOutcome && showFraming ? "framing" : "plan-trace"}` and `modelRevision={`${trace.selection.page}:${framingOutcome?.framed.parts ?? 0}:${showFraming ? "framed" : "trace"}`}`. `framingOutcome` is component state, null until the framing run finishes (`:88`, set at `:266`); `showFraming` starts true (`:95`).
- `SourceModelViewer.tsx:313-326` asks `traceSceneDigest(sourceSha256, recordRevision, traceMode)` (`traceRecord.ts:27-30`: SHA-256 of `TRACE_AXES_REVISION:sha:revision:mode`) whenever the binding, the model, the revision or the mode changes; the record's `sceneSha256` is that digest.
- `traceRestoreAction` (`traceRecord.ts:62-68`) answers apply when the pending record's scene and digest equal the viewer's, stale when the scene matches and the digest does not, wait when the scene differs or the digest is not ready.

## Why it is refused: executed output (`browser/framing-restore-diagnostic-merged-framing.json`, desktop 1280x800, real clicks)

The digest is NOT different when the viewer reopens. The recorded view's digest prefix is `b81d317c` (revision `1:705:framed`, mode framing); after reopening, the viewer asks for exactly that revision and mode and gets exactly `b81d317c`. The refusal is a one-render race:

```
 18979 ms recorded view {"scene":"trace-framing","sha8":"b81d317c","plan":true,...}
 18979 ms Restore camera in Model pressed
 19677 ms digest-requested {"revision":"1:0:framed","mode":"plan-trace"}      the viewer reopens before framing is computed: plan-trace, 0 parts
 19689 ms restore-action {"pending":{"scene":"trace-framing","sha":"b81d317c"},"mode":"plan-trace","digest":null}      wait
 19864 ms restore-action {... "mode":"plan-trace","digest":"63c63ec9"}      wait (the scene differs)
 20008 ms digest-requested {"revision":"1:705:framed","mode":"framing"}    the framing outcome has arrived: mode flips, revision changes
 20070 ms restore-action {"pending":{"scene":"trace-framing","sha":"b81d317c"},"mode":"framing","digest":"63c63ec9"}      mode is new, digest is the OLD mode's: stale
 20192 ms restore-action {"pending":null,"mode":"framing","digest":"b81d317c"}      the right digest arrives, equal to the record's; the pending record is gone
 26534 ms the page SAYS "earlier trace"; viewer view plan false, largest camera position gap to the recorded one 38.2396
```

(Times are ms since the run started; two duplicate digest-requested and wait lines are left out. Tip `43c5ee614` gives the same sequence, with the same digests `63c63ec9` and `b81d317c`, in `framing-restore-diagnostic-tip-framing.json`.)
Mechanism: the restore effect (`SourceModelViewer.tsx:818-836`) lists `traceMode` and `sceneDigest` as dependencies and passes the `sceneDigest` STATE to `traceRestoreAction`. In the commit where `traceMode` flips to framing, the digest effect (`:313`) has called `setSceneDigest(null)`, but that is applied on the next render, so the restore effect, running in the same commit, still reads the previous mode's digest `63c63ec9`: scene matches, digest does not, so `stale`: it calls `clearViewRestore()` and shows the note (`:821`). The correct digest arrives ~70 ms later and finds nothing pending.
The viewer's own ref already has the right value: the digest effect sets `recordRef.current = { binding, digest: null, mode }` at the top of the same commit (`:314`) and sets the digest only when it arrives (`:320`); the camera publisher already reads the ref, not the state (`:654`).

Contrast, plan trace (`framing-restore-diagnostic-merged-plan-trace.json`): the drawing has no framing, so the mode never flips; digest `687e7f12` equals the record's, the restore applies, no note, camera gap 0.0000. That is the path R-08 proved.

## The smallest fix, tried without editing the repository (`--experiment`)

One token, in `SourceModelViewer.tsx:820`: pass `recordRef.current.digest` instead of `sceneDigest` to `traceRestoreAction`. The dependency list stays; the effect re-runs when the digest arrives (`setSceneDigest` is called right after the ref is set).
With the dev server serving that one change (route override; `patched.viewerExperiment: 1`), same clicks (`framing-restore-diagnostic-merged-framing-experiment.json`):

```
 15837 ms restore-action {"pending":{"scene":"trace-framing","sha":"b81d317c"},"mode":"framing","digest":null}          wait
 15949 ms restore-action {"pending":{"scene":"trace-framing","sha":"b81d317c"},"mode":"framing","digest":"b81d317c"}    apply
 22342 ms the page does not say "earlier trace"; viewer view plan true, largest camera position gap to the recorded one 0.0000
```

(tip `43c5ee614`: camera gap 2.8e-9). So the saved framed view is restored, with the camera it was recorded with.

## Which recorded claims it contradicts

- R-08, register text: "A record taken of the trace is put back only when the trace is the same one (same drawing, page, framing and scale); otherwise the viewer says the saved view was taken of an earlier trace and keeps its own view." Here it IS the same trace (equal digests above) and the viewer says the opposite. The rule is written to include "framing", but only the plain trace was ever walked.
- R-08: "It is restored from the Render page with identical canvas pixels, survives a reload and restores again": proved on the Ruffles reconstruction, an authored design, the source-linked components and ONE synthetic plan trace (plain). Not on a framed trace; so the proof does not cover this, and the wording "the trace" is not true of the framed one.
- R-07 T7 follow-up ("for a matching source-traced plan view, restoring the saved record in Model and choosing PNG adds its note as a footer"): plain trace only; on a framed trace the restore is refused, so its note could not match. I did not test the PNG.
- Reach: the framed view is the DEFAULT of the Visualise first screen for a drawing whose walls can be framed (`showFraming` true, framing starts on open), so on such drawings Record camera then Restore will normally be refused. I proved it on the synthetic junction sheet only (705 parts); I did not run it on a real plan.

## Rows a fix would expire (the chief's call, not built)

The fix is in `src/studio/SourceModelViewer.tsx` alone (`traceRecord.ts` and `SourceBuildingViewer.tsx` need no change). Its rows.mjs code lists name it for R-01, R-07 and R-08 (the chief re-proved those three at waves 96 and 97, so they now read current and would expire again); R-14 (partial) names it too. So: one package re-proof of R-01, R-07, R-08 in the same wave; batch it with the next change to that file if there is one. Proof plan if told to go: a journey from this diagnostic (record in framing, Restore, assert applied and camera equal; red before, green after, red with the token put back; both sizes) plus a source-scope unit test that the restore effect reads the digest from the ref. A node unit test cannot reproduce the race itself (it is React effect ordering); say so in the proof.

## Not tested, so open

- A reload between record and restore (an earlier probe, `proof/growth/2026-11-07-fix-plan-camera/browser/diagnostic-framing-record-stale-after-reload.json`, saw the same refusal; with the one-token change I did not repeat it).
- A plain-trace record taken on a drawing that CAN be framed (the person switched Framing off): on reopening the viewer starts in plan-trace mode with `showFraming` true again; whether the restore then applies and whether the later flip to framing overwrites the restored camera is not tested.
- The PNG export note after a framed restore; a real plan; the tablet size (the refusal and the fix are mode and timing logic, the diagnostic ran at desktop only).

## Files

`browser/framing-restore-diagnostic.mjs` (the diagnostic; `--mode=framing|plan-trace`, `--experiment`, `--tag`); outputs `browser/framing-restore-diagnostic-{tip,merged}-{framing,plan-trace}.json` and `-merged-framing-experiment.json`, `-tip-framing-experiment.json`. The two `tip` framing and plan-trace files come from the first version of the script (before the camera comparison and the experiment option were added; same log lines); the others from the final one.
Limits: development server, headless Chromium, desktop 1280x800, synthetic fixtures (`proof/growth/2026-10-30-framing-junction-studs/fixture/Synthetic-Junction-Inside-90.pdf`, `proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf`); no production, native or hardware claim; Jev review is pending and this is not an approval.
