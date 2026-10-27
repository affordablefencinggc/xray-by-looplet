# The marker group key's separator is an escape, not a raw NUL byte (takeoffItems.ts)

No register row changes. Asked for by the chief after T-08 and T-05 merged: write the separator as an escape so the key value is identical, pin the key with a test, and make the file
plain text again. Jev review is pending and nothing here claims approval. No browser journey: the change is a pure refactor with the same values (see "Why no browser run").

Branch `feature/editing-nul-key` (clone `C:\repos\xray-engine-w-editor`), based on 3847b027 (integration with C-13, T-08, D-12, T-05 and the review). Gates and every number are in
`tests/gates.txt`.

## A correction first: what the NUL byte does, and what it does not

I told the chief earlier (T-05 README and gates, delivery 4, the review's "Also found") that git treats `takeoffItems.ts` as binary and that a plain `git diff` prints "Binary files
differ". **That was wrong, and I measured it here:**

- The byte is at offset 24,648 of 62,333. Git decides "binary" from the first 8,000 bytes only. So `git diff`, `git diff --numstat` (61 added, 35 removed, not `- -`) and merges all treated
  the file as text; T-05 and T-08 both edited it and merged cleanly.
- Control experiment in a scratch repository: a NUL in the first 8,000 bytes gives `-	-` (binary), the same NUL after 8,000 bytes gives `1	0` (text).
- What the byte really did: `git ls-files --eol` reported the file as `i/-text w/-text`; grep and ripgrep (so the Grep tool and most editors' search) read it as binary and print
  "Binary file src/studio/takeoffItems.ts matches" with no lines; and an editing tool that rewrites the file could drop or mangle the byte, which would silently change the key.
  Those are the reasons for the fix. The T-05 README and gates, and the review, are corrected in this branch.

## What changed

- `markerGroupKey(sheet, itemId)` is exported from `takeoffItems.ts` and returns `` `${sheet}\u0000${itemId}` ``: the sheet number, the character with code point 0, the item id. The grouping
  line in `detectMarkerDuplicatePairs` calls it. Nothing else in the file changed.
- Three tests in `takeoffMarkerDuplicates.test.ts` (registered file, suite "marker group key"): the key equals the sheet, a NUL character and the item id; two different pairs that would
  read alike run together ("1" + "2x" and "12" + "x") never share a key; and the source file holds no NUL byte.

## Evidence

| What | Where | Result |
|---|---|---|
| The key did not change | `tests/key-identity.mjs` / `key-identity.json` | the template on the NUL line of `3847b027:src/studio/takeoffItems.ts` is evaluated for 117 sheet and item pairs and compared, character and byte, with `markerGroupKey`: all identical; separator code point 0 before and after |
| The file is text again | `git ls-files --eol src/studio/takeoffItems.ts` | before `i/-text w/-text`, after `i/lf w/lf`; NUL bytes 1 to 0 |
| No other NUL | a scan of the 1,758 text-type files under `src`, `scripts`, `planning`, `engine/python` and `contracts` | 0 files hold a raw NUL byte |
| The tests can fail | `tests/red-mutations.mjs` / `.json` | 4 of 4 breaks turn a test red (colon, no separator, code point 1, a raw NUL put back); restored 9/9 |
| Existing behaviour | `takeoffMarkerDuplicates.test.ts` (6 existing tests), `takeoffItems.test.ts`, `takeoffAreaDuplicates.test.ts`, `takeoffPurchase.test.ts`, the full source suite | all pass |

## Limits

- One mutation survives, on purpose and recorded: putting the call site back to a space-joined key. Every unambiguous separator groups markers identically, so no behavioural test can tell
  them apart; the key's value is pinned at the helper and shown identical by `key-identity.mjs`, and the call site is the single line `markerGroupKey(measurement.sheet, measurement.itemId)`.
- The line-overlap grouping a few hundred lines below builds its own sheet-and-item key joined by a space. It was never a NUL and is untouched.
- Only `takeoffItems.ts` held a raw NUL byte (scan above). There is no repository-wide guard against a new one; that would be a new registered test file, which is the chief's to register.
- The earlier wrong claim is corrected in the three documents that made it; the delivery message and a memory note of mine also repeated it and are corrected separately.

## Why no browser run

The key is an in-memory Map key used to group markers for the duplicate review. Its value is identical (proved above) and no screen reads it, so a browser journey would only repeat what the
marker duplicate tests and the full source suite already run through the same code.

## Reproduce

    node --experimental-strip-types --test src/studio/takeoffMarkerDuplicates.test.ts
    node --experimental-strip-types proof/growth/2026-10-28-nul-key/tests/key-identity.mjs 3847b027
    node proof/growth/2026-10-28-nul-key/tests/red-mutations.mjs
