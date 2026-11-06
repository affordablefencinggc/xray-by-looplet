# B-13 nearly-full rows: wk-b02's recovery-journal fix against its unfixed parent, interleaved (wk-b12, 2026-11-07)

Evidence for the decision on wk-b02's commit `47757512cd856302e8018d25e77904aac453ed84` (`src/studio/persistence/recoveryJournal.ts` and its test only). It is evidence, not approval: the fix is not merged until wk-b02 also answers the B-11 flaky-check A/B. Jev review is pending; nothing here claims approval or a production, native or customer-data result. Numbers only.

## What was compared

- **Unfixed (U)** = `b16dee271867c0d2182655baa554347cb197d091`, the parent of the fix (checked: `git rev-parse 47757512c^`). It reproduces my earlier B-13 numbers (`proof/growth/2026-11-06-b13-modules/`, measured on my branch tip, which carries the B-12 and B-13 source changes but not this file's fix).
- **Fixed (F)** = `47757512cd856302e8018d25e77904aac453ed84`, fetched with `git fetch /c/repos/xray-engine-w-plan feature/proof-b02-b03-1106` into my clone; its sha equals the one wk-b02 gave me. `git diff --stat b16dee271 47757512c`: `recoveryJournal.test.ts` 226 lines, `recoveryJournal.ts` 70 lines, 2 files, 289 insertions, 7 deletions. The w-plan folder, its branch and its server were not touched. Local branches in my clone: `feature/proof-b13-wkb02-unfixed-1107` (at b16dee271) and `feature/proof-b13-wkb02-fixed-1107` (at 47757512c). No file under `src/` was edited by hand; the only `src/` differences between the two arms are the fix's two files, put there by `git checkout`.
- **Order, interleaved:** U1, F1, U2, F2. Each arm: checkout, a fresh `vite dev` on port 8128 started by me, one warm-up page load, then both sizes at once, then the server stopped after an identity check (PID, creation time to the second, command line with this clone and `--port 8128`):

| Arm | Commit | Server PID | Created | Result files |
|---|---|---|---|---|
| U1 | b16dee271 | 77452 | 2026-11-07 07:23:47 | `u1-desktop`, `u1-tablet` |
| F1 | 47757512c | 47624 | 07:28:33 | `f1-desktop`, `f1-tablet` |
| U2 | b16dee271 | 81552 | 07:31:30 | `u2-desktop`, `u2-tablet` |
| F2 | 47757512c | 80344 | 07:35:25 | `f2-desktop`, `f2-tablet` |

Each server stopped through its task handle; afterwards the PID was gone and the port refused a connection (the netstat owner PID reads 0 on this Windows, as noted before).

## How

`browser/b13-modules.mjs` is a byte-for-byte copy (`cmp` identical, SHA-256 `01ffb241613222b5d9e7b46741ced3c26ea6e1bfd63d760086f7f78e93b4037c`) of the final harness of `proof/growth/2026-11-06-b13-modules/browser/`, run UNCHANGED as `node b13-modules.mjs <url> <arm>-<size> --viewport=<size> --observe --only=project-record,nearly-full`. Headless Chromium, real pointer events, desktop 1280x800 and tablet 834x1112, a fresh browser context per row. The project record (Takeoff, Add item) is edited once with room; the localStorage quota is then filled and trimmed to exactly N free characters (N = 300, 600, 1500, 3000, 6000; every row records `measuredFree`, which equals N by probe writes); edit 2 is the same click; then the space is freed, "Retry saving project" is pressed (the harness presses it when the screen offers it), and the page is reloaded. The `project-record` module is also walked with the storage completely full (the earlier full-storage checks) to look for new red. Every result has `source.commit` equal to the arm's commit and `source.changes` empty. `summarize-arms.mjs` reads the eight JSON files and writes `summary.txt` and `summary.json`.

## Results (identical at both sizes and in both repeats of each arm)

"Rows" are the five known-gap checks per step: previous record unchanged, says it was not saved, retry stores it, app opens after reload, edit survives reload.

| Free characters | Unfixed (U1, U2) | Fixed (F1, F2) |
|---|---|---|
| 300 | 5 of 5 rows green; Retry saving project stores the edit; the app opens after reload | 5 of 5; the same |
| 600 | 2 of 5 green (record unchanged, refusal sentence); **Retry saving project answers "A journalled save is already in flight. The new target was not written." and stores nothing; after a reload the page is "Editing paused. Recovery journal is missing the before-image for its in-flight save."; edit lost** | **5 of 5 green; no "already in flight" answer; Retry saving project stores the edit (header back to "Saved on this device", banner gone); the app opens after reload; the edit survives** |
| 1500 | 2 of 5, as 600 | 5 of 5, as 600 |
| 3000 | 2 of 5, as 600 | 5 of 5, as 600 |
| 6000 | 3 of 5: the edit is stored when first tried, so there is no refusal to measure (the two rows that need a refusal read false); app opens; edit survives | 3 of 5, the same |

Totals per size and arm: unfixed 14 of 25 rows green; fixed 23 of 25 rows green (the two that stay false in every arm are the 6000-free rows that presuppose a refusal).

**'Editing paused' after reload:** unfixed arms 600, 1500 and 3000 free: yes, at both sizes, in both repeats (page text "X-Ray workspace / Editing paused / Recovery journal is missing the before-image for its in-flight save. Editing is paused and stored data was not changed." with a Retry button that I did not press). Fixed arms: never; the app opened and the edit was present at every step.

**What 'Retry saving project' does after space is freed:** unfixed (600, 1500, 3000): the banner changes to "A journalled save is already in flight. The new target was not written." and the header stays "Not saved: needs attention"; nothing is stored. Fixed: the edit is stored.

**New red:** none. In the fixed arms the project record with the storage completely full gave the same checks as the unfixed arms (first edit stored, storage really full, says it was not saved, every record byte for byte unchanged, retry stores it, survives reload: all pass; the raw-exception check stays a known gap in both arms). The raw tail "(Failed to execute 'setItem' on 'Storage': ... 'xray.recovery-journal-before/v1' exceeded the quota.)" after the plain sentence is still shown at 300, 600, 1500 and 3000 free in both arms (it comes from `persistence.ts`, not from the file the fix changes). No browser console or page errors in any run (`browserErrors` empty in all eight files).

Captures I opened at full size: fixed arm F1 desktop 600 free, `02-after-space-freed-retry.png` (header "Saved on this device", no banner, item stored) and `03-after-reload.png` (the app opens normally); unfixed arm U2 tablet 1500 free, `02-after-space-freed-retry.png` (the banner with the "already in flight" sentence and "Not saved: needs attention"). Not opened: the other captures (the claims for them rest on the checks that read page text and stored bytes). All captures were filed with shot-filer (row B-13).

## Limits (what this does not show)

- Only the project record was walked (Takeoff, Add item); other multi-record journalled writes, the restore path and the B-11 kill tests are not part of this run. The B-11 flaky-check A/B is wk-b02's and was not run here.
- A store that ALREADY holds an in-flight entry without its before-image (left by a build without the fix) was not seeded and not tested; wk-b02 says it still starts as "Editing paused", and what that Retry does was not measured here.
- Exact free-space steps were produced by trimming a quota filler; a real full disk, other free-space values between the steps, other browsers, a production build and the native build were not run. Chromium headless, the development server, desktop and tablet sizes only.
- Non-ASCII text: `browser/b13-modules.mjs` has a few non-ASCII characters inside the regex literals of its `clean()` (an unchanged copy, as in the B-12 and B-13 packages). The README and the evidence JSON are ASCII.
