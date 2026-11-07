# Ripple check for the recovery journal fix (wk-b02, 2026-11-06)

Companion to `proof/growth/2026-11-06-b02-save-feedback/README.md`. The fix is commit `47757512cd856302e8018d25e77904aac453ed84` (`src/studio/persistence/recoveryJournal.ts` and its test file). The chief asked that every existing browser harness for a crash or an interrupted write be re-run unchanged on the fixed tree, because the journal is what makes an interrupted write recoverable.

The harnesses here are copies of the originals, byte for byte (`cmp` identical; they must sit in a `proof/growth/<folder>/browser/` folder because they import `../../2026-10-27-lifecycle-lib/lib.mjs`):

| Copy in `browser/` | Original | What it does |
|---|---|---|
| `z10-crash-rollback.mjs` | `proof/growth/2026-10-27-z10-crash-rollback/browser/` | Z-10: a project save killed with `taskkill /F` while the page is stopped between the journal's in-flight entry and its commit; a new browser opens the same profile. Two journeys (a later save; the first save of an older record). |
| `b11-killed-restore.mjs` | `proof/growth/2026-10-29-b11-killed-restore/browser/` (the 11-04 folder holds an identical copy) | B-11: a backup restore killed between its record writes. |
| `b11-multirecord.mjs` | `proof/growth/2026-11-04-b11-killed-multirecord/browser/` | B-11: the same with several records, killed after the 2nd and after the 4th write. |
| `b13-storage-failure-recovery-baseline.mjs` | `proof/growth/2026-10-22-b13-storage-failure-recovery/browser/` (a copy is in the 2026-11-05 B-13 package) | B-13: price book and project record refused with a really full browser, then retried. |

Run on the dev server `127.0.0.1:8124` from the branch at commit `47757512c`, desktop 1280x800 and tablet 834x1112 (the harnesses' own sizes). Logs are `browser/log-*.txt`, the order and times are in `browser/ripple-run.log`, the result files are `browser/*.json`.

### Results on the fixed tree (commit 47757512c), first pass

| Harness | Result | Evidence |
|---|---|---|
| Z-10 crash rollback | PASS, 2 sizes, 8 captures | `browser/z10-crash-rollback.json`, `log-z10-crash-rollback.mjs.txt` |
| B-11 killed restore | PASS, 2 sizes, 6 captures | `browser/b11-killed-restore.json`, `log-b11-killed-restore.mjs.txt` |
| B-13 storage failure recovery baseline | PASS, 2 sizes | `browser/b13-storage-failure-recovery.json` |
| B-11 multi-record, stop after 2 and after 4 writes | see the next section | `log-b11-multirecord-*.txt` |

### B-11 multi-record: the one check that went red, and the interleaved A/B (chief's condition, 2026-11-07)

The harness has 13 checks per size. Twelve are data checks (every localStorage key byte-identical to before the restore; the design, price books, sheet organisation and project record byte for byte; every IndexedDB record outside the restore journal unchanged; the screen says the restore was interrupted and the workspace recovered; the workspace opens at the earlier state; the sheet list, price book library and design parameters are the later ones). They passed in every run, on both trees. The 13th, "the backup is still in the library to try again", counts the backup's name on the Backups panel immediately after the panel opens. It waits only for the static heading "Keep a named copy of this project"; the list comes from IndexedDB through the mount effect of `ProjectBackups.tsx` (`refresh`), and that path imports neither `persistence.ts` nor `recoveryJournal.ts`, so there is no journal read or write on it.

First, not interleaved and at changing machine load (logs `log-b11-multirecord-*.txt`, `*-fixed-rerun*`, `*-FIXED-quiet-*`, `*-UNFIXED-*`): on the fixed tree that check was red in 4 of 6 two-size runs and green in 2, and green in 9 of 9 reruns (desktop-only runs and two diagnostic copies); on the unfixed journal it was green in 5 of 5. I did not use those counts for a conclusion, because the load differed between them.

Then the chief's condition: an **interleaved A/B** of the unchanged harness (`browser/b11-multirecord.mjs`, `cmp` identical to `proof/growth/2026-11-04-b11-killed-multirecord/browser/b11-multirecord.mjs`), `--stop-after=4`, both sizes in every run, alternating unfixed (the journal from `b16dee271`), fixed (`47757512c`), 8 runs each, no other source change between them, the journal file swapped with a SHA-256 check before every run and restored at the end. Files: `ab/run-ab.sh`, `ab/ab-results.csv` (machine load before and after each run), `ab/ab-driver.log`, `ab/logs/run01..08-{unfixed,fixed}.txt`, `ab/ab-trees.txt`.

| Tree | Runs | PASS (26 checks, both sizes) | FAIL | Seconds per run |
|---|---|---|---|---|
| unfixed | 8 | 7 | 1 (pair 2: `page.screenshot: Target page, context or browser has been closed`, not the named check) | 154 146 151 308 155 153 156 215 |
| fixed | 8 | 8 | 0 | 153 151 153 153 154 153 152 215 |

The named check failed in 0 of 8 runs on each tree. Machine state during the A/B (sampled by `run-ab.sh`): processor load 0 to 80 %, 65 to 78 node processes, 51 to 68 chrome processes, node plus chrome working set 23 to 54 GB (other workers were running; the one 308 s run was the loaded one).

**Wait-free listing-latency diagnostic** (`browser/DIAGNOSTIC-b11-listing-latency.mjs`: a copy of the harness whose last check keeps its meaning, using the count at 0 ms, and which also records the count at 50, 200 and 1000 ms after the panel opened and the time at which the name first appeared, polled every 10 ms; `ab/run-latency.sh`, `ab/latency-results.csv`, `ab/logs-latency/`). Four alternating pairs, both sizes in every run. **On both trees the backup was listed at 0 ms in all 16 samples (8 per tree) and first seen at 0 ms; the counts at 50 ms (measured 56 to 92 ms), 200 ms (207 to 228 ms) and 1000 ms (1006 to 1036 ms) were 1 everywhere.** All 8 runs PASS. The fix adds no delay to the list.

Conclusion: in this machine state the fix shows no delay and no extra failures. The earlier 4-of-6 pattern on the fixed tree is not reproduced under interleaving and its cause is not identified (the check is a count taken without a wait, so it is exposed to machine load, but I cannot show that was the cause). Marked: not reproduced.

Also independent of this package: wk-b12 ran its B-13 nearly-full rows interleaved on the unfixed parent and on `47757512c`, both sizes (`proof/growth/2026-11-07-b13-wkb02-fix-ab` in `C:/repos/xray-engine-w-reprove`, merged as evidence in wave 90): 14 of 25 rows green unfixed, 23 of 25 fixed.

## What the fix does to a real crash

A crash (the process dies; no page code runs, so no `catch` block runs) between the journal write and the record write leaves exactly what it left before the fix: an in-flight journal entry, the before-image, and the old or the new record. Nothing in the fix runs in that situation, so the next load plays back with `recoverStoredJournal` exactly as before: it rolls the entry back (and, when the record already holds the new bytes, writes the before-image back). The Z-10 and B-11 harnesses above are that situation, and they behave as they did (table). The unit test `a successful stage still leaves the entry in flight, and a crash after it still rolls back or completes exactly as before` pins it, and the break `undo-on-refused-write-off` etc. show the other tests are not vacuous.

The fix acts only in a process that is still alive and has just been told a write failed, and only when it can see that the record is still exactly the bytes it read before staging (or, for the commit step, by calling the same playback startup uses). Whenever the record might hold the new bytes (the read-back threw, or showed other bytes, or the exception came with a changed record) it leaves the entry in flight, so startup decides, as for a crash. Undo writes the journal back first and removes the before-image second: a crash between the two leaves a clean journal with an orphan before-image, which startup removes (`a crash during the undo ... leaves a clean journal with an orphan before-image, which startup removes`); the other order would leave an in-flight entry without its before-image, which playback quarantines (editing paused).
