# Baseline for R-11 and R-12: the newest harnesses, unchanged, run at the integration tip (wk-r11, 2026-11-06)

This folder belongs to `proof/growth/2026-11-06-r11-r12/README.md` (read that first). It holds the newest existing harnesses copied UNCHANGED (`cmp` identical, hashes in that README)
and their runs at `77b3fc60c9f74c78c5f3a0f485b78d9f93e7227e`, headless Chromium, desktop 1280x800 and tablet 834x1112, dev server 127.0.0.1:8124.

- `browser/r11-design-option-button.mjs` (with `button-lib.mjs`): `r11-button-green.json`, `.log`, captures `runs-r11/`. PASS at both sizes (3 checks each).
- `browser/r12-federation.mjs`: attempt 1 FAILED at tablet through the harness's own identity-read race (`r12-green-attempt1-FAIL-tablet-identity-race.json`, `r12-federation-attempt1-FAIL.log`,
  `runs-r12-federation-attempt1-FAIL/`); attempt 2 of the same file PASSED at both sizes (10 checks each): `r12-green.json`, `r12-federation-green.log`, `runs-r12-federation/`.
- `browser/r12-backup.mjs`: `r12-backup-green.json`, `r12-backup-green.log`, `runs-r12-backup/`. PASS at both sizes (7 checks each).

The harnesses write their JSON and log with real typographic characters (an em dash, a middle dot). To keep proof text ASCII, the five output text files were rewritten once by a
mechanical script that turns each non-ASCII character into a `\uXXXX` escape (the JSON parses to the same values); nothing else in them was touched. The harness sources are not edited.
No application source is changed by this folder.
