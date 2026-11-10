# Z-01 Reproducible build identity: tick-prep on the integration tip (2026-11-11, worker wk-t14z)

Row Z-01, acceptance sentence: "Proof records commit, dirty diff and artifact hashes."
Clone `C:\repos\xray-engine-w-lifecycle`, branch `feature/proof-t14-z01-tick-1111`, started from the integration tip
`bcc4fc12c4d8732ba795169affd65caa6e1decb9` (wave 150). Proof only: no file under `src/`, `public/`, `scripts/` or `planning/` was edited and the
register is not edited here. Jev review is pending; nothing here says "approved". Synthetic fixtures only. Node and build runs on this Windows PC;
no browser run (Z-01's checks are on the build and its record; the screen that shows the identity, Settings > About this build, was proved at both
sizes on 2026-11-06 and its two files have not changed since, see "What was relied on").

## The owner answer this relies on

From `C:\repos\xray-coordination\ROAD-TO-375-2026-11-04.md`, section "Update 2026-11-10 (chief): OWNER ANSWERS from the decision sheet":

> - 49 (Z-01): builds made here are the scope; hosted and desktop builds stated as not covered.

Question 49 asked whether "the project's own web builds through the wrapper" is the scope of Z-01 or whether a deployed (Vercel) build and the
desktop installer must record their commit and diff too, and said: "If the scope is the wrapper's builds, Z-01 ticks from
proof/growth/2026-11-06-z01-build-identity." This package re-runs that package's identity checks against fresh builds of the tip.

## What was built, and on which commit

The builds were made at `fd8248b2f8110a212f878e90be1b070bbf5d6355`, which is the tip `bcc4fc12c` plus two proof-only commits of this branch (the
T-14 package and this package's tools and fixture). `git diff --stat bcc4fc12c fd8248b2f -- src scripts public package.json package-lock.json
vite.config.ts` is empty (`z01-run.log`, precondition step), so the built source is the tip's. The tree had to be committed first because a build
record of a tree with uncommitted proof files would not be a clean build.

Everything ran from `tools/z01-run.sh` in one go (whole log: `z01-run.log`; intermediate files went to the ignored folder
`node_modules/.cache/w-tmp/z01-tick` so that nothing the run wrote could make the tree dirty, then were copied here). The build command is the
wrapper `npm run build` uses, without its database step: `node scripts/with-app-env.mjs vite build` (exit 0 both times, 60 s;
`record/clean/build-run.txt`, `record/dirty/build-run.txt`). `npm run build` also runs `npm run db:migrate`, which touches a database and has
nothing to do with the identity; it was not run.

## Results

### A. Unit suites of the identity scripts (on the tip's scripts)

`node --test scripts/build-identity-changes.test.mjs scripts/with-app-env.test.mjs`: 22 tests, 21 pass, 0 fail, 1 skipped (the symlink test: this OS
denies symlinks to an unprivileged process), the same counts as the chief's merged run of 2026-11-06 (`record/unit-suites.log`).

### B. Node round trip on the real CLI (the 2026-11-06 tool copied unchanged)

`tools/z01-roundtrip.mjs` and `tools/measure-tree.mjs` are copies of the 2026-11-06 package's tools (git blobs equal: `b4055515` and `9050cd11`).
A scratch git repository holding the two real scripts is made dirty every way a tree can be (an edited tracked text file with a CRLF line, an edited
tracked binary, a deleted file, a staged rename, a staged new file, two untracked files, one with a space in its name and one binary); the real CLI
records and verifies; an independent measurer and git read the result; a clean clone plus only the kept changes is measured again.
Result `tools/z01-roundtrip.json`: **PASS, 11 of 11** (commit, count, hash, kept, paths, diff, verify, clean, rebuilt, files, tamper), `source.commit`
`bcc4fc12c`, `source.changes` empty (log `tools/z01-roundtrip-green.log`).

### C. A clean build of the tip (`checks/z01-built-clean.json`, PASS, 11 of 11)

Measured by `tools/measure-tree.mjs` (a separate implementation of the identity definition) before the build: commit `fd8248b2f811`, 0 changed files.
Record (`record/clean/build-identity.json`, `record-cli.txt`): 250 files, 332,212,546 bytes, artifacts SHA-256 `03ed6bc364add730...bc05c`, source
`fd8248b2f811 (clean)`; no changes file. Checks by `tools/z01-tip-build.mjs` (its own code, not the scripts'):

| Check | Result |
|---|---|
| tree: the tree is still the one measured when the build started | ok |
| commit: the record's commit is the commit the tree was at | ok (`fd8248b2f8110a212f878e90be1b070bbf5d6355`) |
| count / hash / paths: 0 changed files, no diff hash, no paths, as measured | ok |
| kept: a clean record names no changes file and none lies beside it | ok |
| baked: the built client code carries the record's commit | ok: `static/assets/routes-B3uwr__5.js` and the server bundle `functions/__server.func/_ssr/routes-00zFe1SM.mjs` |
| artifacts: all 250 output files hashed again by the tool's own walk have the record's path, size and SHA-256; same count and total bytes | ok |
| digest: one SHA-256 over that list, computed by the tool, equals `artifactsSha256` | ok |
| verify: `node scripts/build-identity.mjs verify` finds the output identical, changes "clean" | ok (exit 0) |
| tamper: one flipped byte in one output file (`static/assets/pdf.worker-C_P5zptD.js`, 61 bytes) makes verify exit 1 naming exactly that file; the byte is put back | ok |

### D. A dirty build of the tip (`checks/z01-built-dirty.json`, PASS, 11 of 11)

Two synthetic changes (`fixture/fixtures.json`): one line appended to the committed `fixture/tracked-note.txt`, and a new untracked
`fixture/untracked-note.txt`. `git status`: ` M .../tracked-note.txt`, `?? .../untracked-note.txt`. Measured before the build: 2 changed files, diff
SHA-256 `1daefbae73fa861d6dd078a5693def69865d9b07f216458c744b446b1fc317c2`. Record (`record/dirty/`): 250 files, 332,212,867 bytes, artifacts
SHA-256 `188710a1...0149a`, "source fd8248b2f811 with 2 changed files (changes SHA-256 1daefbae73fa)", and the kept changes
`record/dirty/build-identity.changes` (706 bytes; opened and read: the git diff of the tracked note with the one added line, then
"untracked proof/growth/2026-11-11-z01-tick/fixture/untracked-note.txt" and its two lines). The same 11 checks: all ok, among them count 2, the
diff hash equal to the independent one, the two paths with statuses ` M` and `??`, the kept changes hashing to the recorded SHA-256, and the built
client code carrying BOTH the commit and the whole diff SHA-256 (`static/assets/routes-BVIRzTSS.js` and the server bundle); verify "matches";
the one-byte tamper fails verify.

### E. After the tree is put back (`checks/z01-after-restore.json`, PASS, 6 of 6)

The appended line taken out with `git checkout` of my own fixture file and the untracked note deleted; the tree is clean at the recorded commit.
The dirty record still names both files with their statuses; its kept changes still hash to the recorded SHA-256; the kept git diff applies to the
recorded commit (`git apply --check`, nothing written) and holds the appended line; the untracked file is in the kept changes byte for byte at the
length the record gives; verify still finds the output identical and the changes matching. The tree is gone; the record still says what was
uncommitted.

## Expected red without editing a file

One red run per noun of the sentence. Each mutant is ONE textual change to one identity script, served to node by a module customization hook
(`tools/z01-mutant-loader.mjs`, registered by `tools/z01-mutant-register.mjs` through `NODE_OPTIONS=--import=<file URL>`, so it reaches child node
processes too). The changes and the predicted red checks were committed in `tools/z01-tick-predictions.json` (commit `fd8248b2f`) before any red
run. No file on disk was edited, so nothing had to be restored; the hook prints "[z01-mutant] <name> served to <url>" for each run (`z01-run.log`).
The idea is taken from the 2026-11-10 analysis in the other clone (read only).

| Mutant (claim) | Change (served, not written) | Run against | Red checks | As predicted |
|---|---|---|---|---|
| `commit` (commit) | `scripts/source-identity.mjs`: `git(["rev-parse", "HEAD"])` -> `git(["rev-parse", "HEAD~1"])` | a record of the clean build (`record/red-commit/`) | commit (record `c818b2a9f4b0` where the tree was `fd8248b2f811`), baked (the build carries the real commit, not the record's) | yes, exactly (`checks/z01-built-clean-red-commit.json`) |
| `artifact` (artifact hashes) | `scripts/build-identity.mjs`: hash only the first 64 KiB of each artifact | a record of the clean build (`record/red-artifact/`) | artifacts (119 of 250 files differ, all of them larger than 64 KiB), digest, verify (the unmutated verify finds 119 files changed) | yes, exactly (`checks/z01-built-clean-red-artifact.json`) |
| `untracked` (dirty diff) | `scripts/source-identity.mjs`: `--untracked-files=all` -> `--untracked-files=no` | a record of the dirty build (`record/red-untracked/`: "1 changed files") | count, hash, paths, baked (the build carries the real diff SHA-256, not the record's) | yes, exactly (`checks/z01-built-dirty-red-untracked.json`) |
| `untracked` (dirty diff, every kind of change) | the same | the unchanged round trip of section B | count, hash, paths, files | yes, exactly (`tools/z01-roundtrip-red-hook-untracked.json`, log beside it) |

In every red run the checks that the mutant does not touch stayed ok (for example `kept` and `verify` under `untracked`: the record and its kept
file agree with each other, only not with the tree).

## What was relied on, not re-run

- Settings > About this build showing the identity in a browser at desktop 1280x800 and tablet 834x1112 (2026-10-29 and 2026-11-06 packages).
  `src/studio/sourceIdentityLabel.ts` and `src/studio/AboutBuildSection.tsx` are unchanged since (`git log` on the tip: last changed in `2af878e62`,
  before the 2026-11-06 run), and the `baked` check above shows the commit and diff hash reach the built client code.
- Q-11 (two clean builds of one commit identical, a one-byte change different) for build-to-build reproduction of the artifact hashes. Here two
  builds were made, but of two different trees, and their records differ as they should (332,212,546 and 332,212,867 bytes).

## What is NOT proved (limits for the register)

- **Not covered, by the owner's answer 49:** a hosted (Vercel) build and the desktop build or installer. A build made without a git tree says its
  source was not recorded.
- Builds made on this PC only (Windows, Node v24, Git for Windows, `core.autocrlf=true` globally); the round trip's clean clone needs
  `-c core.autocrlf=false` and `git apply --index` to rebuild the same identity (documented 2026-11-06, unchanged).
- From the 2026-11-10 analysis (clone `C:\repos\xray-engine-w-reprove`, branch `feature/proof-z01-1110`,
  `proof/growth/2026-11-10-z01-analysis/tools/z01-identity-census.json`, undelivered; READ here, NOT re-run, NOT verified by me), the identity does
  not tell apart: ignored files a build reads (`.env`, `.env.*`, by design), files hidden from git (`assume-unchanged`, `skip-worktree`), an
  untracked nested git repository, an untracked file whose bytes imitate the next file's header line, a change hidden by a machine `diff.external`
  or a text converter (`.docx`); one tree can also give two identities (a new file staged or not, the machine's git settings `diff.noprefix`,
  `diff.context`, `color.diff`, `core.abbrev`, object store size), so the hash is reproducible on the same machine settings; (its prediction that a
  CRLF rewrite git normalises would go unseen was a miss: that case holds); `record` reads the tree when it runs, so a build made from an edited tree and recorded after the edit
  is put back says "clean" (the build itself carries the dirty identity); and `verify` checks the artifacts and the kept changes, not that a
  record's commit or path list was left untouched (an edited commit or path list in a stored record still verifies). These are edges of what the
  record can be trusted for, for the chief to weigh; none of them is in the acceptance sentence's three nouns as this package reads them.
- Phone or tablet views: none (no screen is under test here; see "What was relied on").

## Expiry checks on the committed tree

Run on the committed tree `6f2c93f71` (this branch with both tick-prep packages committed; proof files only on top of `bcc4fc12c`):
- `node scripts/proof-expiry.mjs`: 25 verified rows: 25 current, 0 expired, 0 unpinned (33 partial rows with a pinned proof: 2 fresh, 31 stale). Exit 0. `gates/proof-expiry.log`.
- `node scripts/proof-expiry.mjs --register`: the same, plus 75 ticked rows outside the pricing-rows package: 75 current, 0 expired. Exit 0. `gates/proof-expiry-register.log`.
Nothing expires: this package adds proof files only. The build output `.vercel/output` was rebuilt by this run (it is ignored by git) and holds the
dirty build's output now; the next build replaces it.
