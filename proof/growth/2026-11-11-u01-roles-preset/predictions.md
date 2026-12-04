# predictions.md - stage 1, U-01 Role-specific workspace presets

Wave 0 review of stage 1, committed before the first run. No run has happened yet:
this clone has no node_modules until Daniel approves npm ci (OPENCODE-COMMS Part 2 has
no INSTALL-APPROVALS entry naming oc-a). Every prediction below is judged when the run
happens; a miss stays in the record and is explained in this package's README.

## Stage plan (from the handover row table and census-2026-11-10/rows/U-01.md)

- Kind: proof. Fresh re-run of the role-preset journey on the tip (its executed proof
  dates from 2026-10-22; newest in-repository run source 41ea35b7 of 2026-10-26), plus
  the widened no-copy and precedence checks the census names, in THIS new package.
- Rests on Daniel's answer to question 12 (ROAD-TO-375, "Update 2026-11-10 (chief):
  OWNER ANSWERS"): "a role only picks the opening screen; every tool stays visible".
  The code already does exactly that, so I predict NO source change for this stage.
- The register state this stage proposes (row text written by the chief, not me):
  partial -> tick-ready if the run matches the acceptance sentence; the proposed
  sentence must name: opening screen only, kept per browser profile (no accounts yet),
  three fixed roles, and that the remembered last screen of a project wins over the
  preset after the first open (Studio.tsx precedence).

## Wave 0 reading of the tip (source commit bcc4fc12c4d8732ba795169affd65caa6e1decb9)

Code facts I verified by reading (they are what the run must reflect):

- src/studio/rolePreset.ts lines 11-15: exactly three presets - Everyone (opensOn
  Drawings, pane sheets), Architect (opensOn Design, pane sketch), Estimator (opensOn
  Estimate, pane cost). Unknown or unreadable stored values read as Everyone
  (readRolePreset). The choice lives in its own key xray.role-preset.v1 only.
- src/studio/Studio.tsx lines 207-211: on boot, an explicit ?pane= link wins first;
  else the remembered last screen of this project (readLastPane, per-project key
  xray:last-pane:v1:<jobId>); else the role preset; else Drawings.
- src/studio/SettingsRail.tsx lines 177-189: the Settings > Layout control. Choosing a
  preset calls setRolePreset, saveRolePreset, and clearLastPanes(localStorage) (so the
  chosen preset decides the next open), then reads the choice back. Status sentences on
  screen: "Kept on this device for this browser profile; there are no accounts yet."
  and, when storage refuses the write, "This choice is for this visit only: ...".
- src/studio/lastPane.ts: writeLastPane writes per project; clearLastPanes removes
  every xray:last-pane:v1:* key; neither throws on a broken storage.
- The register line matches this behaviour (it does not name the remembered-screen
  precedence; the census already lists that as stale wording, and the chief owns the
  register).

## Predictions for the re-run (desktop 1280x800 and tablet 834x1112, dev server on the tip)

Present harness (proof/growth/2026-10-22-u01-role-presets/browser/u01-role-presets.mjs,
to be copied unchanged or as a derived copy only if wording moved):

1. P1 with no preset chosen, the main workflow shows "Drawings".
2. P2 choosing Architect states "Opens on Design > Sketch & redesign"; after a reload
   the main workflow shows "Design" and the current screen "Sketch & redesign".
3. P3 choosing Estimator and reloading opens "Estimate" and "Costs & pricing".
4. P4 the same project id stays; the project record xray:fencing-job:v2 is
   byte-identical after switching; exactly one such key exists; and Drawings, Takeoff,
   Design, Visualise, Estimate, Checks are each reachable under the estimator preset.
5. P5 ?pane=model opens Visualise even under a preset.
6. P6 choosing Everyone and reloading opens Drawings.

Widened checks this stage adds (census work plan b-d):

- P7 full-store comparison: every localStorage key except xray.role-preset.v1 and
  xray:last-pane:v1:* is byte-identical before and after choosing each preset, and the
  IndexedDB project records they left unchanged (I will dump the project stores before
  and after and compare). Prediction: identical; choosing a preset writes only its own
  key.
- P8 precedence: with Architect chosen, navigate to Estimate, reload: the remembered
  screen wins, so the app reopens on Estimate, NOT Design. Prediction: Estimate.
- P9 a project with no remembered screen opens on the preset screen. Prediction: true,
  because choosing a preset clears every remembered screen; I will create the state by
  choosing the preset (clearLastPanes) and then reloading.
- P10 with a working storage the status sentence names the browser profile; with
  setItem refused (storage dropped by a route/emulation) the visit-only sentence shows
  instead. Prediction: as the source words them.

Expected counts: 6 present checks + 4 added check groups per size; 0 browser console
errors at both sizes. Total checks I expect to print: 10 per size (20 both sizes).

## Predicted red runs (watched red with no committed source edit; served through a
Playwright route so the page runs the changed module; count judged against the
TRANSFORMED text, served at both sizes)

- R1 Studio.tsx served without the preset landing branch (the loadRolePreset else-arm):
  with Architect chosen and no remembered screen, a reload opens Drawings instead of
  Design. Precedent: tests/red-without-landing-pane.json in the 2026-10-22 package.
- R2 SettingsRail.tsx served without the clearLastPanes(localStorage) call: after
  Estimate was remembered, choosing Everyone no longer returns to Drawings (it opens on
  the remembered screen). Precedent: steps/U-01.md line 31.
- R3 a mutant that writes a second project record when a preset changes (served copy of
  SettingsRail.tsx or a small wrapper): the P7 full-store comparison goes red on one new
  project key.

One red run per main claim is what TICK-BRIEF asks; I predict all three named above,
plus P6 depended on by R2, go red exactly once each and only at the claimed check.

## Gate predictions (run only after npm ci is approved in this clone)

- npx tsc --noEmit: exit 0 (no source change is planned for this stage).
- node scripts/run-src-tests.mjs: the registered suites pass with 0 fail and 1 skipped
  matching the chief's latest merge counts; new suites to register: NONE.
- npm run build: exit 0.
- node scripts/proof-expiry.mjs and --register: no expired row; no ticked row lists any
  path this stage touches because the stage edits only files inside this new package
  folder (who-lists named no ticked row for 2026-10-22-u01-role-presets and none I plan
  to add).

## Decisions taken in wave 0 (conservative defaults)

- One session (OC-A) takes stages 1 to 40 in order; the handover allows this.
- Because question 12's answer fixes the row's shape, no "role tools beyond the opening
  screen" build is planned; if the run contradicts the code reading, the miss is
  recorded and the row stays partial in the proposal.
- The stage is NOT self-declared tick-ready: this package proposes; the chief runs the
  gates on the merge and writes the register line.
