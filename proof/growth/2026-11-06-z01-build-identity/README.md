# Z-01 Reproducible build identity (worker wk-b14, 2026-11-06)

Row: **Z-01 Reproducible build identity** - "Proof records commit, dirty diff and artifact hashes."
Branch `feature/proof-b14-z01-1106`, started from integration tip `77b3fc60c`. Synthetic fixtures only. Headless Chromium at desktop 1280x800
and tablet 834x1112 where a screen is involved. Jev review is pending and no approval is claimed. No register row is edited or ticked here.

## Step 1: the decision, written before anything was built

**Decision: not fully met.** Two of the three nouns are met; the third is met only as a fingerprint.

The register's old remaining clause ("builds run from an uncommitted working tree, so a commit and dirty-diff record is not part of the
identity") is already closed since 2026-10-30 (commits `2649bca4`, `f0688310`, `2af878e6`): a build made through the wrapper carries the
commit, the number of changed files and a SHA-256 of the changes, and `scripts/build-identity.mjs record` writes a build record with that
source and every artifact's SHA-256. What is open now is narrower:

- **commit**: recorded (build record `source.commit`, Settings > About this build). Met.
- **artifact hashes**: recorded for every file the build wrote, plus one SHA-256 over the list; two clean builds of one commit were shown
  identical and a one-byte change shown different (Q-11). Met.
- **dirty diff**: the record says THAT the tree was dirty (`changedFiles`) and gives a SHA-256 over the changes (`diffSha256`), but it does not
  say WHICH files were dirty, and it does not keep the changes. Once the tree is cleaned or committed the hash points at nothing and the
  record cannot answer "what was uncommitted in this build". A fingerprint is not a record of the diff, and the row is called
  "Reproducible" build identity. Not met.

**What I will build (smallest closing change, test first, scripts only, no screen change):** `scripts/source-identity.mjs` gets
`sourceChanges(root)`: the changed paths with their git status, and the exact bytes `diffSha256` is taken over (one reading of the tree, so the
file and its hash cannot disagree); `sourceIdentity` keeps its shape. `scripts/build-identity.mjs record` writes the changed paths into the record
(`source.changes`) and, for a dirty tree, the exact bytes beside the record (`build-identity.changes`, named in `source.changesFile`);
`verify` checks that file against the recorded hash and fails on a mismatch. A new test file holds the tests. No dependency, no app screen,
no file a ticked register row lists (`scripts/source-identity.mjs`, `build-identity.mjs` and `with-app-env.mjs` appear in the register only in the
partial rows Z-01 and Q-11).

**Not touched, stated plainly:** a deployed (Vercel) build and the desktop installer are not exercised and cannot be here (no deploy, no
toolchain, no installs). Whether the acceptance sentence reaches them is the chief's call; the sentence itself does not name them.

(Sections below are filled in as the work is done.)
