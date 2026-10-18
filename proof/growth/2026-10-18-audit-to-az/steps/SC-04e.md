# SC-04e — Per-sheet rotation and calibration journey

**Status:** verified bounded slice; the broader SC-04 and audit-to-A–Z initiative remain open.

## Requirement and result

Closes T-01's remaining journey: upload a new drawing, deliberately rotate a sheet, calibrate from a known dimension, measure it after reload, and keep page state isolated. This was exercised using a generated synthetic two-page PDF with a labelled 400 PDF-point line. No customer drawing or derived customer geometry was used.

The app rotated page 1 clockwise before calibration, created and locked a two-point 4.00 m candidate in the 90° frame, and disabled further rotation. Page 2 retained its own 0° uncalibrated state while page 1 stayed 90° and locked. After reloading, the active document ID and SHA-256 matched the uploaded PDF and the locked 4.00 m calibration remained. Tracing the source line then read **3.999999279 m** (difference from 4.00 m: 0.000000721 m). Switching to page 2 still showed 0° and left the page 1 measurement intact.

## Implementation

- Store quarter-turn page orientation per calibration record. Bind selected calibration candidates and their points to that orientation; migrated records default to 0°.
- Render the immutable PDF bytes in the selected quarter-turn frame. Offer clockwise/counterclockwise controls only for an imported PDF sheet without calibration evidence or geometry; disable them after the sheet is calibrated or measured.
- Preserve source document ID and SHA-256 when locking and measuring. The rotation changes the displayed coordinate frame, not the source bytes.
- Add unit and store coverage for quarter-turn normalization, candidate orientation, locking, source viewport transforms and per-sheet isolation.

## Executed checks

- Focused calibration, calibration-store, calibration-panel and document-viewport tests: **37/37 passed**, **0 failed**, **0 skipped**. Log: [`focused-tests.log`](../evidence-sc-04e-rotation-final-r2/focused-tests.log); exit code: [`focused-tests.exit-code.txt`](../evidence-sc-04e-rotation-final-r2/focused-tests.exit-code.txt).
- The professional A–Z regression suite: **22/22 passed**, including generated 375-row count, verified/checklist state agreement, and checked T-01 output. Log: [`az-tests.log`](../evidence-sc-04e-rotation-final-r2/az-tests.log); exit code: [`az-tests.exit-code.txt`](../evidence-sc-04e-rotation-final-r2/az-tests.exit-code.txt).
- `npm run typecheck`: exit code **0**. Log: [`typecheck.log`](../evidence-sc-04e-rotation-final-r2/typecheck.log).
- `npm run build`: exit code **0**. Log: [`build.log`](../evidence-sc-04e-rotation-final-r2/build.log); exit code: [`build.exit-code.txt`](../evidence-sc-04e-rotation-final-r2/build.exit-code.txt).
- Isolated Fast CDP run on Daniels: **46/46 operations passed**, **0 browser errors**, cleanup succeeded. The user-facing preview on port 8080 was not used or stopped. Report: [`browser-results.json`](../evidence-sc-04e-browser-r2/browser-results.json); runner record: [`launcher-results.json`](../evidence-sc-04e-browser-r2/launcher-results.json); repeatable scenario: [`sc-04e-rotation-live-r2.json`](../scenarios/sc-04e-rotation-live-r2.json).
- The generated A–Z report rendered T-01 as checked and verified in an isolated browser: **6/6 operations passed**, no browser errors. Report: [`browser-results.json`](../evidence-sc-04e-az-visible-r3/browser-results.json); repeatable scenario: [`sc-04e-t01-public-report-r2.json`](../scenarios/sc-04e-t01-public-report-r2.json).
- Scenario SHA-256: `bf975348a658c1926f0ef36e1e598d896fb6ede3a7b67b7e484890af58c9b74a`. Fixture: [`rotation-calibration-two-sheet-synthetic.pdf`](../fixtures/rotation-calibration-two-sheet-synthetic.pdf); generator: [`generate-sc-04e-rotation-fixture.mjs`](../fixtures/generate-sc-04e-rotation-fixture.mjs).
- The A–Z report scenario SHA-256 is `797f2216e5816279a4b41fee55766ff59219800ecc960a2f7d5965d50d4bf400`.
- `git diff --check` for the scoped source and report paths: exit code **0**.

## Visual evidence

- [Rotated synthetic sheet before calibration](../evidence-sc-04e-browser-r2/01-synthetic-sheet-rotated-clockwise.png)
- [Selected 4 m calibration candidate before lock](../evidence-sc-04e-browser-r2/03-calibration-evidence-ready-to-lock.png)
- [Locked scale and measured 4 m source run after reload](../evidence-sc-04e-browser-r2/06-known-dimension-measured-after-reload.png)
- [Second sheet keeps its independent orientation](../evidence-sc-04e-browser-r2/04-second-sheet-keeps-its-own-orientation.png)
- [T-01 checked and verified in the public A–Z report](../evidence-sc-04e-az-visible-r3/t01-verified-in-public-a-z.png)

## Limits

This proves the selected synthetic web journey on Windows/Chrome and a successful production build. It does not establish rotated/cropped real-world scan coverage, packaged Tauri behavior, production deployment, or engineering/code-compliance approval.

## Checkpoint

Checkpoint name: `per-sheet-rotation-calibration`.
