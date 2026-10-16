# Executed Wardoo browser verification

## Passed scope

Raw-CDP browser r6: 27/27 operations, PASS, zero browser errors and no expected/suppressed cancellations. Host DANIELS, existing development preview retained at port 8082. Separate headless Edge profile and isolated browser context; no ordinary-user storage cleared or changed. The launcher was adjusted to recognise explicitly authorised local host DANIELS as the raw-CDP runner already does; sandbox and loopback restrictions were preserved.

Sequence: create isolated Wardoo job through the existing project-switch API; import the actual PDF bytes; display sheet 6; assert 5,495 paths and no catalog viewer; compare original; switch to sheet 10 and assert 737 paths; create/switch to another isolated job and assert no old geometry; return to Wardoo and assert original source hash and floor paths; capture tablet viewport; close test context/browser.

Evidence root: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\wardoo-live-engine-20261012\browser-r6`.

Files: browser-results.json, launcher-results.json, source/scenario hashes, wardoo-floor-live.png, wardoo-floor-comparison.png, wardoo-roof-live.png, wardoo-tablet.png. Screenshots visually inspected. Exit `browser-r6.exit.json` in the parent directory is 0; browser launcher reports already-exited cleanup and preserves the existing preview.

## Failures retained, not rewritten

Extended browser r7 also passed: 36/36 operations, zero browser errors, no suppressed cancellations, launcher/child exit 0. It additionally mounts an explicitly synthetic authored scene, selects live PDF outlines without destroying that scene, clears the synthetic scene, and checks that coalesced sheet changes keep the latest sheet. This synthetic scene is a transition fixture, **not a Wardoo reconstruction**. Evidence: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\wardoo-live-engine-20261012\browser-r7`. Its four screenshots have the same SHA-256 values as the visually inspected r6 screenshots.

- r1: local host guard rejected DANIELS before launch.
- r2: foreground tool deadline interrupted execution; no completed-run claim.
- r3: comparison pane had no height; corrected scoped CSS after visible failure.
- r4: browser scenario evaluated an async function without invoking it; corrected the scenario, not the product.
- r5: source restoration followed by sheet change launched/aborted transient work; replacement met the busy worker. Corrected launch coalescing and bounded close-wait; r6 passed the same sequence.

The earlier independent roofing audit remains separate: its three checks gave one pass and two failures (L-valley missing shared valley; gable ridge classified as valley). No claim is made that these defects were repaired by source extraction.

## Limits

No production build/package qualification, user-browser project inspection, external upload, full building reconstruction, calibrated area/length audit or builder-ready takeoff. Completed rendering/internal-consistency checks do not establish independent quantity accuracy. Earlier DANS1 queries 05/06 exit records were not found at the expected audit paths; their outcome remains unverified.