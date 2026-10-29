# I-10 referenced files: the stored bytes are hashed (review finding 5)

Worker `w-assistant`, branch `feature/exchange-referenced-bytes` (from integration `07a71cc8`), own clone `C:\repos\xray-engine-w-assistant`. The register was not edited: the wording at the end is a proposal for the chief. Synthetic files only (two generated SVG drawings). Development browser only: no production, native or hardware claim. Jev review is pending; nothing here is an approval.

## The finding

Codex A's independent review of 29 October (`C:\repos\xray-coordination\review-2026-10-29\codex-t2.md`, finding 5, medium): "The preflight compares recorded SHA-256 metadata fields but never computes a digest of the stored plan or photo bytes ... It can therefore report the original as present and matching even when same-length bytes have been replaced while the stored SHA metadata remains unchanged." Confirmed in the source (`referencedFiles.ts` compared `content.sha256` with the project's `sha256` and checked the byte length; photos were not inspected at all) and in the browser (the red run below).

## What changed (code `9aa75eec`)

- `src/studio/referencedFiles.ts`: each stored original's bytes are hashed (SHA-256 through the browser's secure hashing) and the digest must equal the stored record's SHA-256 and, when the project records one, the project's. This applies to drawings and to photos (photos also must hold their bytes). Without secure hashing the file is reported "Could not be read", never "Stored and verified" on a guess. The success sentence ("... match their recorded identity") is now established by the bytes.
- `src/studio/referencedFiles.test.ts`: the fixtures now use real bytes and their real digests; four new tests, written first and red before the change on the integration module (`tests/red-before-the-fix.log`: 7 pass, 4 fail): a drawing's bytes replaced by different bytes of the same length under the same recorded hash; the same for a photo; a drawing with no hash in the project record still hashed against its stored record; no secure hashing reported unreadable. After the change 11 of 11.

The backup itself already hashed what it captured (`projectBackup.ts` re-reads every original and compares `backupDigest(bytes)` with the asset's hash), so a backup was never saved with replaced bytes; but its refusal came late and in the words of a race ("Project originals changed while the backup was being prepared"), after the Backups dialog had said every file matched. Now the dialog and the refusal before capture say which file and why.

## Evidence

Headless Chromium, fresh context per viewport, real pointer events (the Open drawing file chooser, the Project menu, Backups, Check again, Save project backup), at 1280x800 and 834x1112, on the app's own dev server (port 8133). Journey `browser/i10-bytes-replaced.mjs`, evidence `browser/i10-bytes-replaced.json`. Green on `9aa75eec` with no uncommitted change to the source paths it exercises: **14 checks, 4 captures, PASS at both viewports**, zero unexpected browser errors.

At each viewport: two synthetic SVG drawings are opened together; Backups: "All 2 referenced files are stored on this device and match their recorded identity."; the fixture step then writes, straight into IndexedDB (the app's own store refuses bytes that do not hash to their record), different bytes of the same length for `Synthetic-Ground-Plan.svg` (one byte: the "S" of its title becomes "s"), keeping the stored record's SHA-256, size, name and kind. The harness checks this itself from the raw record: recorded hash `f74a489e...` in the project, in the stored record before and after; 267 bytes before and after; exactly 1 byte differs; the new bytes hash to something else. Check again: "1 of 2 referenced files cannot be used: Synthetic-Ground-Plan.svg does not match its recorded identity.", that file "Does not match", the other "Stored and verified"; Save project backup: "1 referenced file cannot be used: Synthetic-Ground-Plan.svg does not match its recorded identity. Nothing was saved. Restore it from a backup that holds it, or remove what depends on it." and the backup count stays 0; after a reload the same sentence (read from storage).

Captures (`runs/<viewport>/`), each opened and read: `01` the list with the replaced file "Does not match" and the other verified; `02` the refusal under the list.

### Red runs

`tests/breaks.mjs` applies each break to the working tree, runs its guard and puts the file back with `git checkout`, checking the source tree clean before and after (`tests/breaks.json`, `tests/breaks.log`). **5 of 5 red.**

| Kind | Break | What failed |
|---|---|---|
| browser `bytes-trusted` | a drawing's bytes not hashed (the code before this fix) | at both viewports, after the bytes were replaced, Check again still reads "All 2 referenced files are stored on this device and match their recorded identity." with both "Stored and verified" (the wait for the problem state times out); `runs-red-bytes-trusted/<viewport>/red-at-the-failed-check.png`, both opened |
| unit | a drawing's bytes not hashed | the same-length replacement test |
| unit | a photo's bytes not hashed | the photo replacement test |
| unit | the digest compared with the project's hash only | the no-project-hash test |
| unit | no secure hashing taken as matching | the unreadable test |

## Rows re-run here

Both harnesses unchanged, on `9aa75eec` against one dev server (`tests/reprove.mjs`, `tests/reprove.json`, `tests/reprove.log`):

| Row | Harness | Result |
|---|---|---|
| I-10 | `proof/growth/2026-10-29-exchange-i10/browser/i10-referenced-files.mjs` | PASS at both viewports, 14 checks, 6 captures: three drawings stored and verified, two removed reported missing by name, the backup refused naming both, the same after a reload. Its outputs were copied into `reprove-I-10/` and the I-10 package put back. |
| B-10 | `proof/growth/2026-10-29-reprove-B-10/browser/b10-corrupt-original.mjs`, copied unchanged into `proof/growth/2026-10-29-exchange-i10-bytes-reprove-B-10/browser/` | PASS at both viewports: the clean integrity review, then the restore refused for the original corrupted after review, the active record kept. |

All ten captures of the two re-runs were opened and read. Re-pinning is the chief's.

## Gates

Logs in `tests/`, each headed with the tip it ran on (`9aa75eec`).

| Gate | Result |
|---|---|
| Source tests (`node scripts/run-src-tests.mjs`) | 14 batches, 5,334 tests, 5,333 pass, 0 fail, 1 skipped as before (`src-tests.log`) |
| `npx tsc --noEmit` | exit 0 (`tsc.log`) |
| `npm run build` | exit 0 (`build.log`) |
| Planning suites (five files) | 34 of 34 (`planning.log`) |
| `node scripts/proof-expiry.mjs` and `--register` | 15 of 15 verified pricing rows current; 45 of 45 other ticked rows current (`proof-expiry.log`) |

## Proposed register wording (I-10 stays partial)

In the I-10 row, replace "with its status (stored and verified against its recorded identity, missing, not matching, or unreadable)" by "with its status (stored and verified: its bytes hash to the SHA-256 the project and its stored record carry; missing; not matching; or unreadable)", add "a drawing whose stored bytes were replaced under an unchanged recorded hash is reported as not matching, and the backup refused naming it (review finding 5, `9aa75eec`, `proof/growth/2026-10-29-exchange-i10-bytes/README.md`)" after the browser sentence, and keep the rest of the row's wording and its still-open items as they are.

## Limits

- Replacing the bytes is a fixture step written straight into the browser's plan store; the app's own store refuses bytes that do not hash to their record, which is why this case can only arise outside the app.
- A photo's replaced bytes are proven by the unit test, not in the browser.
- The check hashes every referenced original each time the Backups dialog opens, the project record changes, or Check again is pressed; a project with many large originals takes longer to check.

## Commits

- `9aa75eec` code and tests (cherry-picked from `475d7cdd`, written on `0c23bdb0`, onto integration `07a71cc8`).
- The proof commit that adds this package and `proof/growth/2026-10-29-exchange-i10-bytes-reprove-B-10`.
