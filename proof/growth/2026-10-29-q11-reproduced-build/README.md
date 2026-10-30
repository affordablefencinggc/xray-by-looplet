# Q-11 Evidence integrity and reproducibility: a build reproduced from its record (w-lifecycle, 2026-10-30)

Row: **Q-11 Evidence integrity and reproducibility** - Hashes bind source, app build, fixture and result. Register remaining
boundary: "reproducing a build from its recorded hashes has not been executed."

## What was wrong (measured)

No build record listed what a build wrote, so nothing could check that a second build is the same build. When the first record was
made (2026-10-29), two builds of one commit in one folder differed in exactly one place: `nitro.json` "date", the time the build ran.

## What changed

`scripts/build-identity.mjs` (new; Z-01 has the source side): `record` writes a build record next to the output (never inside it):
the source identity (commit, number of uncommitted changed files, SHA-256 of those changes), every file under `.vercel/output` with
its size and SHA-256, one SHA-256 over that list, and `buildTimeFields` naming what is left out (nitro.json "date": that file is
hashed as its JSON without the field). `verify <record>` compares the build now in `.vercel/output` with a record file by file and exits
1 on any missing, extra or changed file. Code commits `2649bca4`, `f0688310`; tests in `scripts/with-app-env.test.mjs`.

## How the builds were run (exactly)

`q11-reproduce.mjs build <label>` measures the tree (Z-01's `measure-tree.mjs`), then runs `npm run build` with `shell: true` in the
clone, which is `node scripts/with-app-env.mjs vite build && npm run db:migrate`. The wrapper now runs git (rev-parse, status, diff)
to compute the source identity and passes it as `VITE_XRAY_SOURCE_*` variables; as before, on Windows it lowers its own priority to
below normal and sets `RAYON_NUM_THREADS=6` (`scripts/build-resources.mjs`); `db:migrate` skips (no DATABASE_URL). Then
`node scripts/build-identity.mjs record --to <out>/<label>-identity.json`. Every output went to a folder outside the repository while
the builds ran, so the tree each build was made from was exactly the one measured, then copied into `runs/`.

## Evidence (`runs/`)

- Build A: `A-tree.json` (commit `1b8a61e4`, clean), `A-build.log` (exit 0, 9.5 s), `A-identity.json`: 247 files, 328,953,289
  bytes, artifacts SHA-256 `20f0189660086470d7c1d8f86695701aee61004a28e0b5d3449fe2e544b51cd1`, source commit `1b8a61e4`, 0 changed
  files. Built at 01:15:43Z (file time of nitro.json).
- Build B, the same commit, about six minutes later: `B-tree.json`, `B-build.log` (exit 0, 290.8 s; the machine is shared),
  `B-nitro.json` (date 2026-10-30T01:21:19.509Z), `B-identity.json`.
  - `verify-against-A.log`: `verify A-identity.json` on build B exits 0, "identical": true, rebuilt SHA-256 equal to recorded.
  - `compare-A-B.json`: the two records are byte-identical (record SHA-256 `26e8bfd4...6746` both), 0 files differ, none only in one.
- One changed byte in a built file (`flip-one-byte.json`): byte 52140 of `static/assets/appTools-ONr0MZU7.js` changed from 110 to 32;
  verify against A exits 1 with "changed": ["static/assets/appTools-ONr0MZU7.js"] and nothing else; the byte put back, verify exits 0
  and the file's SHA-256 is the recorded one again.
- One changed byte in the source (`C-source-change.diff`: "recorded" to "Recorded" in a string in `src/studio/sourceIdentityLabel.ts`):
  build C (`C-tree.json`, `C-build.log` exit 0 in 59.8 s, `C-nitro.json`, `C-identity.json`): 247 files, 328,953,409 bytes, artifacts
  SHA-256 `6ac4b0e8...49ce7`; the record's source names commit `1b8a61e4`, 1 changed file, changes SHA-256
  `c4fcb317ca60a2ee5c7cb17b3acda27213f74c3bd615efe526e4b4ee59adff37`, equal to the tree measured before the build.
  `verify-against-A-C.log` exits 1: 24 files missing and 24 extra (chunks under new content-hashed names) and 1 changed in place
  (`functions/__server.func/_ssr/ssr.mjs`); `compare-A-C.json` says the same. The byte was put back afterwards (`git checkout`).
- Builds A and C were also served locally (`scripts/preview-built.mjs`) and opened in headless Chromium at both sizes: About showed each
  copy's source as its record has it (see `../2026-10-29-z01-build-identity/README.md`, runs built-A and built-C).
- `q11-reproduce.mjs` is the driver (build, verify, flip, compare), committed before the runs.

## Limits

- Both reproducing builds ran in the same folder on the same machine with the same node_modules. A second clean clone was not used:
  it would need `npm ci` in another folder, which needs Daniel's yes. So this shows a build is reproducible here and that any change is
  caught, not that another machine produces identical bytes.
- Only `nitro.json` "date" was found to vary between builds; if another field varies elsewhere, verify reports it as changed (it
  never hides a difference it does not name).
- The web build (`npm run build`) only; the desktop (Tauri) build and a deployment were not exercised. Fixture and result hashes are
  the existing proof packages' own (each harness records its fixtures' and captures' SHA-256); this package adds the build.
- No production, native or hardware claim. Jev review pending; not an approval.

## Proposed register wording

Q-11: the remaining boundary is closed for the web build on this machine; the chief decides whether the same-folder limit keeps it
partial. "Update 2026-10-30 (w-lifecycle): reproducing a build from its recorded hashes was executed. `scripts/build-identity.mjs`
records every file the build writes with its SHA-256 and the source it came from, names what it leaves out (nitro.json date, the
build time), and verifies a rebuild file by file. Two `npm run build` runs of commit `1b8a61e4` about six minutes apart gave
byte-identical records (247 files, artifacts SHA-256 20f01896...) and the second verified against the first; one byte changed in one
built file failed the verify naming that file, and passed once put back; one byte changed in one source file gave a record naming 1
changed file and its changes SHA-256, and 25 different artifacts. Code commits `2649bca4`, `f0688310`. Proof:
`proof/growth/2026-10-29-q11-reproduced-build/README.md`. Still open: same folder and machine (no clean-clone rebuild); desktop build
and deployment not exercised."
