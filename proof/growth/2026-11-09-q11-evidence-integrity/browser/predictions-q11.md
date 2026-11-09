# Q-11 expected-red runs: predictions written BEFORE any red run (wk-r14, 2026-11-09)

Two kinds of run. Each break is one change, run on its own, restored byte for byte (blob hash compared) afterwards, never committed.

## Part A: the in-app journey `browser/q11-evidence-journey.mjs` (desktop 1280x800 and tablet 834x1112; one walk per size). Check ids are `stage:id`. Every check not named stays green, the observations too.

### Break A1: hash-of-another-byte-string (src/studio/exportLog.ts line 32: `new TextEncoder().encode(data)` becomes `new TextEncoder().encode(data + " ")`)
The export list records the SHA-256 and the size of the file's bytes plus one trailing space, not of the bytes downloaded.
Red at both sizes (8): S2:the-recorded-sha256-is-the-sha256-of-the-downloaded-bytes, S2:the-recorded-size-is-the-size-of-the-downloaded-bytes, S2:the-page-shows-that-hash-and-says-current, S3:after-a-reload-the-page-lists-the-same-hash,
S4:the-second-manifest-has-its-own-recorded-hash, S5:the-newest-entry-is-current-and-the-earlier-two-are-unchanged, S6:one-changed-byte-in-the-first-manifest-no-longer-matches-the-log (the original file no longer matches the recorded hash), and S1 stays green.
Stay green: S1 (the manifest itself is unchanged), S2:the-log-holds-one-entry-for-the-manifest, S3:after-a-reload-the-stored-record-is-byte-for-byte-the-same, S5 the three state checks and the both-sources check.

### Break A2: size-off-by-one (line 34: `bytes: bytes.length }` becomes `bytes: bytes.length + 1 }`)
Red at both sizes (1): S2:the-recorded-size-is-the-size-of-the-downloaded-bytes. Everything else green (the hash is right).

### Break A3: out-of-date-never-reported (line 115: `if (now > entry.revision)` becomes `if (false)`)
An export from an older project revision reads "Cannot tell" instead of "Out of date".
Red at both sizes (2): S5:after-the-project-moved-on-the-earlier-exports-read-out-of-date, S5:the-page-says-current-for-the-newest-only (the states read "unknown"). Everything else green.
(This prediction assumes adding a second drawing moves the project revision, so that the green run reads "out-of-date" for the earlier entries; if the green run shows otherwise I will say so and amend before the red run.)

## Part B: the build side, `q11-reproduce.mjs` and `scripts/build-identity.mjs` on the tip (build A of commit 1f84e85d7 is the reference)

### Break B1: one byte of source changed (src/studio/sourceIdentityLabel.ts: one letter of a string changed, as in the 2026-10-29 build C)
Build C of that tree, recorded. Predicted: the record's source names commit 1f84e85d7 with exactly 1 changed file and a non-empty changes SHA-256 equal to the tree measured before the build; the artifacts SHA-256 DIFFERS from build A's (8841e6b6...); `verify C against A` exits 1 and lists files missing, extra and changed (the chunk containing the string changes its content-hashed name and the server bundle changes in place); the file count may differ by a few.
After the byte is put back (git checkout of that file) the tree is clean again and a rebuild would be equal to A (not re-run: A and B already show it).
