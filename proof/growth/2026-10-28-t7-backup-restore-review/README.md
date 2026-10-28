# T7 backup and restore review proof

Date: 2026-10-28
Branch: feature/t7-review-fixes
Product code pin: 7c4fd672b4738d453bdad229c18bac98f826bdd5
Evidence branch pin: 377ab8052b54c0fe22dea57aaae71c6ff6b3b6c4

## Findings covered

This supplemental browser package verifies the T7 backup restore journey with an explicit visible capture of the restored note and an expected-red baseline for omitted legacy data.

The green run backs up one synthetic plan-trace record, removes the local record, reviews restore impact, restores the workspace, and checks that the recorded camera note is visible on the Render page. Capture 07 now scrolls the note card into view. Both the desktop and tablet contact sheets show the note in that capture.

The same run checks that a version 2 backup with omitted price books and sheet organization does not create delete mutations. The red run temporarily loads the pre-review-fix implementation from c4aec021 and fails that exact assertion at both viewports. The wrapper restores every changed source file byte-for-byte after the expected-red run.

## Results

- Green: 42/42 checks, 20 captures, 2 backup exports, 0 browser errors.
- Expected-red: 2 failed preservation assertions, 6 captures, 2 backup exports. Each viewport reports both price-book and sheet-metadata delete mutations in the pre-review baseline.
- Both runs use headless Chromium at 1280x800 and 834x1112.
- All 26 captures were read in the desktop, tablet and expected-red inspection sheets. The restored note is visible in desktop and tablet capture 07.
- Browser result JSONs, every capture, both exports, the source hashes and the expected-red baseline log are pinned in h2/delivery-evidence-index.json and checked by h2/verify.mjs.

The red run tests the version 2 omission preservation regression. The separate review-fix package contains the Plan-view note guard and high-density PNG red/green runs, plus R-08 cross-project corrupt-view red/green runs.

No customer plans, package installs, production build, native app or hardware behavior are used or claimed.