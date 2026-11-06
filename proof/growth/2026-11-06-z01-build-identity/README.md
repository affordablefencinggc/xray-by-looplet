# Z-01 Reproducible build identity (worker wk-b14, 2026-11-06)

Row: **Z-01 Reproducible build identity** - "Proof records commit, dirty diff and artifact hashes."
Branch `feature/proof-b14-z01-1106`, started from integration tip `77b3fc60c`. Synthetic fixtures only. Headless Chromium on a development server and on a production
build served by the project's own preview script, at desktop 1280x800 and tablet 834x1112, real clicks. Jev review is pending and no approval is claimed. No register row
is edited or ticked here.

## Step 1: the decision, written before anything was built

**Decision: not fully met.** Two of the three nouns are met; the third is met only as a fingerprint.

The register's old remaining clause ("builds run from an uncommitted working tree, so a commit and dirty-diff record is not part of the identity") is already closed since
2026-10-30 (commits `2649bca4`, `f0688310`, `2af878e6`): a build made through the wrapper carries the commit, the number of changed files and a SHA-256 of the changes, and
`scripts/build-identity.mjs record` writes a build record with that source and every artifact's SHA-256. What is open now is narrower:

- **commit**: recorded (build record `source.commit`, Settings > About this build). Met.
- **artifact hashes**: recorded for every file the build wrote, plus one SHA-256 over the list; two clean builds of one commit were shown identical and a one-byte change shown
  different (Q-11). Met.
- **dirty diff**: the record says THAT the tree was dirty (`changedFiles`) and gives a SHA-256 over the changes (`diffSha256`), but it does not say WHICH files were dirty, and it
  does not keep the changes. Once the tree is cleaned or committed the hash points at nothing and the record cannot answer "what was uncommitted in this build". A fingerprint is
  not a record of the diff, and the row is called "Reproducible" build identity. Not met.

**What I built (smallest closing change, test first, scripts only, no screen change):** `scripts/source-identity.mjs` gets `sourceChanges(root)`: the changed paths with their git
status, and the exact bytes `diffSha256` is taken over (one reading of the tree, so the file and its hash cannot disagree); `sourceIdentity` keeps its shape and its hash.
`scripts/build-identity.mjs record` writes the changed paths into the record (`source.changes`, with `from` for a rename and `bytes` for an untracked file) and, for a dirty tree,
the exact bytes beside the record (`build-identity.changes`, named in `source.changesFile`, with `source.trackedDiffBytes` marking where the git diff ends); `verify` checks that
file against the recorded hash and fails on a mismatch; a clean tree writes no changes file and removes an old one. A new test file holds the tests. No dependency, no app screen,
no file a ticked register row lists (`scripts/source-identity.mjs`, `build-identity.mjs` and `with-app-env.mjs` appear in the register only in the partial rows Z-01 and Q-11).

**Not touched, stated plainly:** a deployed (Vercel) build and the desktop installer are not exercised and cannot be here (no deploy, no toolchain, no installs). Whether the
acceptance sentence reaches them is the chief's call; the sentence itself does not name them.

## What I changed

H0 commit `40b103a8411259cc620d7eb6c6304929a9cbd127`:

- `scripts/source-identity.mjs`: `sourceChanges(root)` (new), `sourceIdentity` derived from it.
- `scripts/build-identity.mjs`: `recordBuild`, `checkChangesFile`, `writeBuildRecord` (new); `recordIdentity` kept; the CLI's `record` writes the changes file and `verify` reports and fails on it.
- `scripts/build-identity-changes.test.mjs` (new suite, 6 tests; the chief registers it in the `package.json` test list, it is not registered here): clean tree names no changes and writes no
  file; a dirty tree names every changed path with its git status (edit, delete, staged rename with its source, staged add, untracked with its byte count); the kept bytes hash to the recorded
  diff SHA-256 and hold the diff and each untracked file; writing a record puts the file beside it and `checkChangesFile` says matches / mismatch / missing; a clean record removes a stale
  changes file; `sourceChanges` and `sourceIdentity` read one tree.

How I saw it red then green: I wrote the suite first and ran `node --test scripts/build-identity-changes.test.mjs` against the unchanged scripts: 6 tests, 0 pass, 6 fail (`recordBuild`,
`writeBuildRecord`, `sourceChanges` "is not a function"). After the change: 6 pass. `scripts/with-app-env.test.mjs` (its Z-01 and Q-11 tests exercise the same scripts) still passes: 21 pass, 1
skipped (the symlink test, the OS denies symlinks) across the two files. Run them with the default temporary folder: with TEMP inside this clone the existing test "outside a git tree there is
no identity" fails, because its "not git" folder then sits inside the clone's own git tree (an environment effect, not a defect of the code).
Break-it, one layer at a time (`tools/unit-breaks.mjs`, log `unit-breaks.log`): the record forgetting to remove an old changes file, the check always saying "matches", the changes file not
written, the record leaving the paths out, a rename not naming its source, the untracked bodies left out of the bytes, the tracked diff dropped from the bytes: each turned exactly its own test red
and every file was restored byte for byte (blob hash equal to the commit's, `git diff` empty). Baseline with nothing broken: 6 pass, 0 fail.

**Rows that expire: none.** `node scripts/proof-expiry.mjs --register` after the commit: 24 verified rows, 24 current, 0 expired, 0 unpinned; 71 ticked rows outside the pricing-rows package, 71 current,
0 expired. The three scripts are listed only by Z-01 and Q-11, both partial. (`R-14` shows as stale in that output; it is a partial row whose own code moved before my branch, not mine.)

## What I ran

All at integration tip `77b3fc60c` plus my commits; the green browser runs at `6e08fe0b99514140687e7d5e5c65f0caa412cd3f` (code identical to H0 for these scripts; every later commit adds proof files
only), server and build started from a tree whose source files for this row are the committed ones.

1. **Node round trip on the real CLI** (`tools/z01-roundtrip.mjs`, green `tools/z01-roundtrip.json`, 11 of 11 checks). The scripts are copied into a scratch git repository, the tree is made dirty every
   way a tree can be (an edited tracked text file with a CRLF line, an edited tracked binary, a deleted tracked file, a staged rename, a staged new file, two untracked files, one with a space in its
   name and one binary), then `node scripts/build-identity.mjs record` and `verify` are run in it. The result is read by code that is not the scripts: `tools/measure-tree.mjs` (a separate implementation of
   the identity definition, copied unchanged from the 2026-10-29 package, cmp identical) and git. Checks: the commit; the count; the diff SHA-256 equals the independent measurer's; the changes file hashes to it;
   the record names the same paths and statuses as the measurer; the changes file begins with `git diff HEAD --binary` byte for byte; `verify` finds it matching; a record of a clean checkout names nothing and leaves
   no file; and the reproduction: a CLEAN clone at the recorded commit gets only the record's kept changes (`git apply --index` for the diff, plain writes for the untracked files, parsed with the sizes the record
   gives) and measures, independently, as the recorded count and SHA-256, with every changed file byte-equal to the original and the deleted and renamed-away files gone; finally one flipped byte in the kept changes makes
   `verify` exit 1.
   Expected red, four breaks, each at the REAL scripts in the scratch run (`tools/z01-roundtrip-red-<name>.json`, each "RED AS EXPECTED", source restored byte for byte): `untracked-bodies` fails exactly
   [hash, rebuilt, files]; `no-paths` fails [count, paths, rebuilt, files]; `accept-any` fails [tamper]; `no-file` fails [kept, diff, verify, rebuilt, files, tamper].
2. **A real build of this repository, dirty, through the project's wrapper, recorded with the new CLI, shown in the app at both sizes.** Two synthetic changes were made: a line appended to the tracked
   `proof/growth/2026-10-29-z01-build-identity/fixture/tracked-note.txt` and a new untracked `proof/growth/2026-11-06-z01-build-identity/fixture/untracked-note.txt` (hashes in `record/fixtures-dirty-run.json`).
   `node scripts/with-app-env.mjs vite build` (the wrapper `npm run build` goes through, without the database step; exit 0, `record/build-run.txt`), then `node scripts/build-identity.mjs record` (250 files,
   330546015 bytes, artifacts SHA-256 `ca3c982b...621e7b`; `record/build-identity.json`, `record/build-identity.changes`, `record/record-cli.txt`) and `verify` (identical, changes "matches", `record/verify-cli.json`),
   then the build served by `scripts/preview-built.mjs` on port 8123 and the 2026-10-29 About harness copied UNCHANGED (cmp identical) run against it at both sizes
   (`browser/z01-about-this-copy-built-dirty.json`, PASS, expected = `browser/expected-built-dirty.json`, measured independently before the build). About said, at both sizes: "This copy: Built from commit 6e08fe0b9951
   plus uncommitted changes in 2 files (changes SHA-256 8347d1aac098)." and the full line with the whole commit and the whole SHA-256 `8347d1aac098e2a5a07546e384235c78efeb1745919a4c165092d974b637023b`.
   The kept changes file (872 bytes: the 690-byte git diff of the tracked file, then "untracked <path>" and the 101 bytes of the other) hashes to exactly that.
   `tools/z01-record-vs-about.mjs` then compares About (as the browser read it), the record, the kept changes and the independent measurement (`checks/z01-record-vs-about-dirty.json`, PASS, 12 checks: About's
   SHA-256, count and commit equal the record's at each size; the kept changes hash to About's SHA-256; the record names the two paths with their statuses as measured; the kept changes hold the appended line and
   the whole untracked file; the tree is still the one the build started from; `verify` finds the changes matching). Then the two synthetic changes were put back (`git checkout` of the tracked file, removal of the other;
   tree clean, independently measured) and the same script ran in its clean phase (`checks/z01-record-vs-about-clean.json`, PASS, 6 checks): the record still names both uncommitted files, the kept changes still hash
   to the recorded SHA-256, the kept diff applies cleanly to the recorded commit (`git apply --check`, nothing written), the untracked file is in the kept changes byte for byte at the length the record gives, `verify`
   still finds it matching. This is the point of the change: the tree is gone, the record still says what was uncommitted.
   Tampers on a COPY of the evidence (`checks/*-red-*.json`, each "RED AS EXPECTED"): one flipped byte in the kept changes fails exactly the About-vs-kept-changes check at both sizes, the content check and `verify`
   (dirty phase); an edited recorded SHA-256 fails exactly the About-vs-record check at both sizes, the tree check and `verify` (dirty phase). In the clean phase both tampers fail exactly the
   kept-changes hash check and `verify`.
3. **The About screen on a clean tree at the tip** (development server on a clean committed tree, the unchanged harness): `browser/z01-about-this-copy-dev-clean.json`, PASS at both sizes: "This copy: Built from
   commit 6e08fe0b9951, with no uncommitted changes." and "Commit 6e08fe0b99514140687e7d5e5c65f0caa412cd3f".
4. **Expected red at the screen, both sizes** (the 2026-10-29 red, at the new tip): with `scripts/source-identity.mjs` broken to miss untracked files (`--untracked-files=no`) and the two synthetic changes in place, a development
   server was started; the independent measurement said 3 changed files (the two synthetic ones plus the broken script itself) and About said "2 files (changes SHA-256 2315f03f749a)" where the tree had 693b96ffc423:
   `browser/z01-about-this-copy-dev-dirty-red-desktop.json` and `...-tablet.json`, each FAIL at "About names this copy's source in its sentence", `source.changes` naming the broken file. Restored byte for byte
   (blob equal to HEAD), fixtures removed.
5. **The user's multi-view-audit rule.** I ran the skill's frame (`tools/mva-look.mjs`, `inject.js` in a headless page on the dev server, phone 390x844 then tablet 820x1180) with Settings > About open: the framed copy of
   X-Ray does not boot inside it (an empty beige page; the page error `$_TSR is not defined` / "Expected to find bootstrap data on window.$_TSR", `mva/z01-dev-clean-desktop-with-phone-frame.png` and `...-tablet-frame.png`), so the frame cannot
   verify this app. In its place I looked at the same screen in its own headless context at phone width 390x844 (`tools/phone-look.mjs`, look-only, opening Settings > About this build; no writes): clean and dirty built copies
   (`mva/z01-dev-clean-phone-390x844.png`, `mva/z01-built-dirty-phone-390x844.png`). Phone results are therefore a look at the text and layout of one screen, not a harness check.

## What I read myself

Opened and read: `runs/desktop-1280x800/01-about-this-copy-dev-clean.png` and `runs/tablet-834x1112/...` (Settings panel open on About this build: "Latest verified build 8e14ac427997.", "This copy: Built from commit
6e08fe0b9951, with no uncommitted changes.", the monospace "Commit 6e08fe0b99514140687e7d5e5c65f0caa412cd3f"; at 834 the panel narrows and the lines wrap inside it); `01-about-this-copy-built-dirty.png` at both sizes (the same panel:
"...plus uncommitted changes in 2 files (changes SHA-256 8347d1aac098)." and the monospace "Commit ...; 2 changed files; changes SHA-256 8347d1aa...74b637023b", wrapped over three lines inside the panel, no sideways scroll;
measured right edges 1260 of 1280 and 814 of 834); `runs-red/<size>/01-about-this-copy-dev-dirty.png` (the red: "2 files (changes SHA-256 2315f03f749a)" and the full line with the other hash, where the tree had 3 files);
the phone captures (390 wide: the Settings panel fills the width, the About text and the full line wrap inside it, no sideways scroll; the top tab row is cut at the right edge ("De..." for Design), not part of this row);
and the two multi-view captures (the red-outlined device frame with a blank page). The captures filed in the screenshot library are the ones in `runs/` and `runs-red/`.
The kept changes file itself was opened and read: a plain git diff of the tracked note (one added line) followed by "untracked proof/growth/2026-11-06-z01-build-identity/fixture/untracked-note.txt" and its two lines.

## What I relied on

- `scripts/with-app-env.mjs` handing the identity to the build, and `AboutBuildSection.tsx`/`sourceIdentityLabel.ts` rendering it: unchanged here, exercised by the browser runs.
- Q-11's proof (two clean builds identical, one changed byte different) for artifact hashes; here only a 250-file record of one dirty build was made and `verify`d against itself.
- The 2026-10-29 harness and `measure-tree.mjs`, copied unchanged.

## Limits

- A deployed (Vercel) build and the desktop installer or executable were not exercised. A build made without a git tree still says its source was not recorded.
- The changes file holds whatever was uncommitted and not ignored, including the content of any untracked file; it is written next to the build output (default `.vercel/build-identity.changes`, not inside
  `.vercel/output`), so a prebuilt deploy of the output does not carry it, but it should be handled like the source it copies. It is not size-capped (the existing 512 MB read limit of the identity still applies).
- Rebuilding the same identity from a clean checkout needs `git apply --index` (staged new files stay in `git diff HEAD`) plus plain writes for the untracked files; plain `git apply` makes new files untracked, which hashes
  differently. A clone on this machine also needs `-c core.autocrlf=false` (the global setting is true and shows every file as modified). Both are documented here, not enforced.
- Exercised on this Windows machine only, headless Chromium, development server and a local preview of one production build.

## Self-walk (empty, duplicate, huge, reload)

- Empty: a clean tree records `changes: []`, no `changesFile`, no file (unit test and round-trip check `clean`); a tree outside git records no source.
- Duplicate: recording again over an earlier dirty record removes the stale changes file when the tree is now clean (unit test); two records in two folders are independent.
- Huge: not exercised beyond the 872-byte case and the 330 MB, 250-file build record; the diff is read into memory as before.
- Reload: the About lines are baked into the build; a fresh browser context per size read them, and the dirty record and kept changes were read back after the tree was put back (clean phase).

## Proposed register wording

Z-01: **the whole acceptance sentence is demonstrated for the project's own web builds** (dev server, `npm run build`, preview, and the build record), **not for a deployed build or the desktop installer**. The chief decides
whether those two limits keep the row partial. Suggested update: "Update 2026-11-06 (wk-b14): 'dirty diff' is now a record of the diff and not only a fingerprint. `scripts/build-identity.mjs record` names every changed path with its
git status in the build record and, for a dirty tree, writes the exact bytes the recorded SHA-256 covers beside it (`build-identity.changes`); `verify` fails on a mismatch. On a real production build made through the wrapper from a tree
with two synthetic uncommitted changes, Settings > About this build at desktop 1280x800 and tablet 834x1112 showed the commit, 2 changed files and the SHA-256 the record holds; after the tree was put back the record still named both
files, its kept changes still hashed to the recorded SHA-256 and applied to the recorded commit, and a clean checkout plus the kept changes measured, independently, as the recorded identity (node round trip, every kind of change).
Red at both sizes when the identity misses untracked files; tampered kept changes or a tampered recorded hash fail the matching checks. Code commit `40b103a84` (the 11-06 H0), proof
`proof/growth/2026-11-06-z01-build-identity/README.md`. Still open: a deployed (Vercel) build and the desktop build were not exercised."

Pin: Code commit `6e08fe0b99514140687e7d5e5c65f0caa412cd3f`. Code: `scripts/source-identity.mjs`; `scripts/build-identity.mjs`; `scripts/build-identity-changes.test.mjs`; `scripts/with-app-env.mjs`; `scripts/with-app-env.test.mjs`; `src/studio/sourceIdentityLabel.ts`; `src/studio/AboutBuildSection.tsx`. Re-proof: proof/growth/2026-11-06-z01-build-identity/README.md.
