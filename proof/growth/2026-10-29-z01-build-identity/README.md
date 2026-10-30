# Z-01 Reproducible build identity (w-lifecycle, 2026-10-29 and 2026-10-30)

Row: **Z-01 Reproducible build identity** - Proof records commit, dirty diff and artifact hashes. Register remaining boundary:
"builds run from an uncommitted working tree, so a commit and dirty-diff record is not part of the identity."

## What was wrong (measured)

A build (and the development server) carried no record of the source it came from: nothing said which commit, or whether the tree
had uncommitted changes, and Settings > About this build showed only the latest verified desktop build's id, never this copy's own
source.

## What changed

- `scripts/source-identity.mjs` (new): the source identity of a tree: the commit; the number of changed files (tracked or untracked,
  `git status --porcelain=v1 --untracked-files=all`); a SHA-256 over `git diff HEAD --binary` followed by each untracked file's path
  and bytes in path order. Ignored files (node_modules, build output) are not source.
- `scripts/with-app-env.mjs`: the wrapper that `npm run dev`, `npm run build` and `npm run preview` already go through now puts that
  identity into the build as `VITE_XRAY_SOURCE_COMMIT`, `VITE_XRAY_SOURCE_CHANGED_FILES` and `VITE_XRAY_SOURCE_DIFF_SHA256`; an
  explicit environment value still wins.
- `src/studio/sourceIdentityLabel.ts` (new) and `src/studio/AboutBuildSection.tsx`: About says "This copy: Built from commit
  <12>, with no uncommitted changes." or "... plus uncommitted changes in N files (changes SHA-256 <12>)." and, on a line of its own,
  the whole commit, the count and the whole changes SHA-256, so a running copy can be matched to its build record.
- `scripts/build-identity.mjs` (new): `record` writes a build record (schema xray.build-identity/v1) next to the output: the source
  identity, every file the build wrote with its size and SHA-256, one SHA-256 over that list, and the build-time fields it leaves out
  (nitro.json "date", named in the record); `verify` compares a build with a record file by file. Exercised in
  `proof/growth/2026-10-29-q11-reproduced-build/`.
- Code commits: `2649bca4` (identity, wrapper, About, build record), `f0688310` (build time named and left out), `2af878e6` (the
  whole commit and changes SHA-256 in About). Tests: `scripts/with-app-env.test.mjs` (Z-01 and Q-11 tests: source identity in a
  scratch git repository, the wrapper's variables and override, the build record and the left-out build time; red, green, red again
  when written), `src/studio/ownerJourney.test.ts` (the label in words, the full line in About).

## Evidence

Headless Chromium 151, a fresh context per size, desktop 1280x800 and tablet 834x1112, real clicks (Settings, About this build).
The expected identity is measured by this package's own code (`browser/measure-tree.mjs`, a separate implementation of the same
definition) at the moment the server or build starts; for a development server the harness measures again before it writes
anything and requires the same tree (`browser/z01-about-this-copy.mjs`).

| Run | Commit | Tree | About showed | Result |
|---|---|---|---|---|
| `browser/z01-about-this-copy-dev-clean.json` (dev server) | `34e4bed8a` | clean | "Built from commit 34e4bed8a096, with no uncommitted changes." / "Commit 34e4bed8a096d9823aafface8cce389648bddf42" | PASS both sizes |
| `browser/z01-about-this-copy-dev-dirty.json` (dev server) | `32eee655f` | 2 synthetic changes: a line added to the tracked `fixture/tracked-note.txt`, an untracked `fixture/untracked-note.txt` | "... plus uncommitted changes in 2 files (changes SHA-256 bc0d99bd24aa)." / the whole commit, "2 changed files", "changes SHA-256 bc0d99bd24aa64bdb0e2fd318189a029715f7d68997d53f2b1c91c7c52ad8ad6", equal to the measured tree | PASS both sizes |
| `browser/z01-about-this-copy-dev-dirty-red-desktop.json`, `-red-tablet.json` | `32eee655f` | the same 2 changes, plus `scripts/source-identity.mjs` made to miss untracked files (`--untracked-files=no`) and the green run's 3 untracked outputs: 6 changed files measured | "2 files (changes SHA-256 cd3f01fdd6e7)" where the tree had 6 (ff0982899236) | FAIL both sizes, as expected |
| `browser/z01-about-this-copy-built-A.json` (production build A, served by `scripts/preview-built.mjs`) | `1b8a61e46` | clean | "Built from commit 1b8a61e46906, with no uncommitted changes." | PASS both sizes |
| `browser/z01-about-this-copy-built-C.json` (production build C) | `1b8a61e46` | one byte changed in `src/studio/sourceIdentityLabel.ts` | "... plus uncommitted changes in 1 file (changes SHA-256 c4fcb317ca60)." and the whole SHA-256 c4fcb317...adff37, the same as build C's record (`../2026-10-29-q11-reproduced-build/runs/C-identity.json`) and the measured tree | PASS both sizes |

0 browser errors in every run. The full line stays inside the panel at both sizes (measured: right edge 1260 of 1280 and 814 of 834,
no sideways scroll). The first tablet red attempt failed for the wrong reason (the desktop red run's own output had changed the tree
since the server started, which the harness refuses); it was discarded, the desktop output moved out, and the tablet red re-run with
its output written outside the repository, so the tree was again the one the server started from.

Captures, all opened: `runs/<size>/01-about-this-copy-dev-clean.png`, `-dev-dirty.png`, `-built-A.png`, `-built-C.png` and
`runs-red/<size>/01-about-this-copy-dev-dirty.png` for both sizes. Each shows Settings > About this build with the "This copy" sentence
and the monospace full line under it (wrapping inside the panel at tablet); the red ones show "2 files".

The build record that names commit, changed files, the changes SHA-256 and every artifact's SHA-256 is Q-11's: three builds, two
identical, one with a changed byte (see that README).

## Limits

- Exercised on this Windows machine only: the development server, and production builds served locally by the project's own
  `scripts/preview-built.mjs`. A deployed build (Vercel) and the desktop build were not exercised. Where a build runs without a git
  working tree (or not through the wrapper), About says the source "was not recorded" instead of claiming one.
- The changes SHA-256 identifies the uncommitted changes; the changes themselves are not stored in the build, so a dirty build can be
  recognised but not rebuilt from the record alone.
- Headless Chromium on a development server and a local preview. No production, native or hardware claim. Jev review pending; not an
  approval.

## Proposed register wording

Z-01: stays partial unless the chief judges the deployed-build limit acceptable. "Update 2026-10-30 (w-lifecycle): the boundary
'a commit and dirty-diff record is not part of the identity' is closed for builds made through the project's wrapper (npm run
dev/build/preview): the build carries the commit, the number of uncommitted changed files and a SHA-256 of those changes, Settings >
About this build shows them in a sentence and in full, and `scripts/build-identity.mjs` writes a build record with that source and every
artifact's SHA-256. In a real browser at desktop 1280x800 and tablet 834x1112 About showed exactly the identity measured independently
when the server or build started: a clean tree, a tree with two synthetic uncommitted changes, and two production builds (clean, and
one changed byte, matching that build's record). Red at both sizes when the identity misses untracked files. Code commits `2649bca4`,
`f0688310`, `2af878e6`. Proof: `proof/growth/2026-10-29-z01-build-identity/README.md`. Still open: a deployed (Vercel) build and the
desktop build were not exercised; a build made without a git tree says its source was not recorded."
