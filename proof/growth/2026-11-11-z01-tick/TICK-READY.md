# Z-01 TICK-READY (worker wk-t14z, 2026-11-11)

Z-01 is not in `proof/growth/2026-10-22-az-pricing-rows/rows.mjs` (grep finds no entry), so the tick is the register row only.

## 1. Register: change the row's checkbox and state

In `PROFESSIONAL-A-Z-CHECKLIST.md`, row Z-01 (line 550 at `bcc4fc12c`):

- `- [ ] **Z-01 Reproducible build identity**` becomes `- [x] **Z-01 Reproducible build identity**`
- `State: partial (assessed 2026-09-10).` becomes
  `State: verified (2026-11-11, for builds made on this PC through the project's wrapper; see the Verified update at the end of this row; earlier text below is history; Jev review pending).`

## 2. Register: append at the end of the row (one paragraph, same line)

 Verified update 2026-11-11 (wk-t14z, tick-prep; Jev review pending): the owner set the scope (question 49, 2026-11-10: "builds made here are the scope; hosted and desktop builds stated as not covered"). Re-run on the integration tip `bcc4fc12c` (builds at `fd8248b2f`, the tip plus two proof-only commits; no difference in src, scripts, public, package files or vite.config.ts): the identity suites 22 tests, 21 pass, 0 fail, 1 skipped (symlink, OS); the 2026-11-06 round trip copied unchanged, 11 of 11 over every kind of change; a clean production build through the wrapper (`node scripts/with-app-env.mjs vite build`, the build step of `npm run build` without its database step) recorded and read by independent code, 11 of 11 (commit equal to the tree's, no changes, all 250 artifacts re-hashed by an independent walk equal to the record in path, size and SHA-256, the list digest equal, verify identical, the built client code carries the commit, one flipped byte fails verify naming the file); a dirty build with two synthetic changes (one tracked edit, one untracked file), 11 of 11 (2 changed files, the diff SHA-256 equal to an independent measurement, both paths with their statuses, the kept changes hashing to it, the built code carrying the commit and the whole diff SHA-256); after the tree was put back the record still names both files, its kept changes still hash to the recorded SHA-256 and apply to the recorded commit, 6 of 6. Red with no file edited (one identity script served changed through a Node module hook, predictions committed first): the record naming the parent commit fails exactly commit and baked; artifacts hashed on their first 64 KiB only fails exactly artifacts (119 of 250 files), digest and verify; untracked files left out fails exactly count, hash, paths and baked on the real build and count, hash, paths and files in the round trip. Not covered, by the owner's answer: a hosted (Vercel) build and the desktop build or installer; a build made without a git tree records no source. Limits: builds on this PC only (rebuilding an identity elsewhere needs `core.autocrlf=false` and `git apply --index`, and by the 2026-11-10 analysis the hash also depends on the machine's git settings); ignored files such as `.env` are not in the identity by design; the 2026-11-10 analysis (undelivered, not re-run here) lists further edges: files hidden from git, a nested repository, a header-shaped untracked file, a record taken after the tree was put back says clean, and verify does not detect an edited commit or path list in a stored record. The About screen was not re-run (its two files are unchanged since the 2026-11-06 browser proof at both sizes). Code commit `bcc4fc12c`. Code: `scripts/source-identity.mjs`; `scripts/build-identity.mjs`; `scripts/build-identity-changes.test.mjs`; `scripts/with-app-env.mjs`; `scripts/with-app-env.test.mjs`; `src/studio/sourceIdentityLabel.ts`; `src/studio/AboutBuildSection.tsx`. Proof: `proof/growth/2026-11-11-z01-tick/README.md`.

## 3. Then

- Counts: verified +1, partial -1; the reconciliation line and the ticked list as usual.
- `node planning/professional-coverage/generate.mjs` regenerates `public/industry-coverage/requirements.csv` (line 355, "partial") and
  `public/industry-coverage/catalogue.json` (the entry at line 6673).

## 4. Other files that name Z-01 as partial (found with git grep on `bcc4fc12c`)

- `PROFESSIONAL-A-Z-CHECKLIST.md` line 550 (the row) and line 38 (reconciliation history: "Wave 31: ... Z-01 Q-11 B-09 B-02 updates", "Wave 85: Z-01 updated, stays partial"): history; add the new wave's sentence.
- `FINISH-LINE.md` line 729: lists Z-01 with "State: partial (assessed 2026-09-10)" and links register line 569 (a stale line number).
- `public/industry-coverage/requirements.csv` line 355 and `public/industry-coverage/catalogue.json` line 6673: generated, see 3.
- `proof/audit/IW-DWG/catalogue-ui-requirements.csv` and `proof/audit/IW-DWG/downloads/requirements.csv` line 352: old audit snapshots; history.
- Q-11 (partial) shares the three scripts; nothing here changes it.
- `C:\repos\xray-coordination\ROAD-TO-375-2026-11-04.md` question 49 and question 8 (outside the repo).
