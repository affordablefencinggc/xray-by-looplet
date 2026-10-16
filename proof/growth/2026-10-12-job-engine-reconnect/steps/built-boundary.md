# Built app: restoration works; Python connection remains absent

## Requirement / change

Do not imply a live engine exists in a build where the transport is absent. Changed `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery\src\studio\LiveWireframeViewer.tsx` to expose this known non-development limitation before making an impossible request. Regenerate is disabled; project/PDF identity and original comparison remain available; no substitute model is produced. Development still calls the real engine and catches actual availability errors.

## Executed checks

- Initial built run hit actual HTTP 404 on the missing endpoint; failure is preserved in `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\job-engine-reconnect-20261012\built-browser-r1\browser-results.json`.
- Final CPU-capped SPA build exit 0: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\job-engine-reconnect-20261012\build-r2\build.exit.json`. This is browser assets, not a native package or deployment.
- Built r2: **19/19 PASS**, zero browser errors, real PDF storage/identity and singleton shelf restoration. Receipt: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\job-engine-reconnect-20261012\built-browser-r2\browser-results.json`.
- Final built r3: **20/20 PASS**, zero browser errors, with PDF raster readiness checked before capturing the restored original. Receipt: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\job-engine-reconnect-20261012\built-browser-r3\browser-results.json`. Visually inspected restored-sheet screenshot: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\job-engine-reconnect-20261012\built-browser-r3\built-shelf-restored.png`.
- Screenshots inspected: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\job-engine-reconnect-20261012\built-browser-r2\built-engine-unavailable.png` and `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\job-engine-reconnect-20261012\built-browser-r2\built-tablet.png`. A final r3 adds waiting for PDF raster readiness before its restored-sheet screenshot; its receipt is separate.

## Remaining blocker

Passing this negative-path check does **not** restore or qualify native/hosted engine execution. That bridge remains missing and must be implemented/packaged for the actual target. The standalone development app remains available; temporary test browsers and built preview are task-owned and must be absent at completion. Actual measured cleanup and unrelated-file hash checks are recorded in `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\job-engine-reconnect-20261012\final-checks.json`.