---
name: reference-architect-row-reprove-recipe
description: Recipe for re-proving ticked architect rows (C-03 C-04 C-09 C-14 T-07 T-12 D-07) that a change to ArchitectWorkspace.tsx or ArchitectInspector.tsx expires: copy the unchanged harness, run once, compare with the previous wave, README with the pin line
metadata:
  node_type: memory
  type: reference
  originSessionId: 6a8836eb-d065-4e60-a679-b68dca5b7e81
  modified: 2026-10-29T13:47:13.184Z
---

When `tests/newly-expired.mjs <integration tip>` lists ticked rows my change expires, the chief wants them re-run in the SAME delivery (wave 13: "C-12 and the naming fix both expire the same rows, so the rows are re-run once"). C-03 C-04 C-09 C-14 T-07 T-12 list ArchitectWorkspace.tsx; D-07 lists ArchitectInspector.tsx.

Recipe (took about 5 minutes of run time for all seven):
1. Harnesses live in `proof/growth/<date>-waveNN-reprove-<row>/browser/`: c03-object-snaps.mjs, c04-chrome-audit-r4.mjs, c09-chrome-retest.mjs (argv[3] = the code commit), undo-history.mjs (C-14), t07-chrome-audit.mjs, t12-model-origin.mjs, d07-title-blocks.mjs. Copy the newest wave's with `git show HEAD:<path> > <new path>` and check `cmp`; they derive their output folder from their own location and read fixtures from the original packages (C-14, T-12, D-07), so copying alone is enough. Installed Chrome, headless.
2. Run each once against the restarted dev server ([[reference-dev-server-start-stop]]) at the final code tip with a clean tracked tree: `TEMP=<scratch dir> TMP=<scratch dir> node <harness> http://127.0.0.1:8127/ [commit]`; log to `browser/<harness>.log`; exit 0 and the harness's own PASS line. Empty the scratch dir after each (the persistent Chrome profiles live in TEMP).
3. Compare the new evidence JSON with the previous wave's with volatile keys dropped (times, host, node, ports, commits, hashes, ids): expect "no difference". Anything else is a finding, not a README sentence. C-04 keeps 4499.999725 in the evidence while the inspector's Wall length box reads 4500 (wave 11 rounding to a thousandth).
4. Open one desktop and one tablet capture per row and describe them.
5. README per row (copy the structure of the previous wave): Row, Why (which listed file changed, with commits), Result, What was run (code commit, clone and branch, server, harness copied unchanged, command, what the harness reaches of the changed code), Results and hand checks (the previous wave's numbers), Against the previous evidence, Captures, Proposed register text with the pin line exactly: Code commit `<tip>`. Code: <the row's current list from PROFESSIONAL-A-Z-CHECKLIST.md>. Re-proof: `proof/growth/<package>/README.md`. Then Limits. Pin at the last commit that changes source; later proof-only commits do not expire the rows. The chief applies the register text.
6. Harness JSON and logs contain the app's own non-ASCII text (middle dots, m2); they are byte-for-byte what the previous wave committed, so leave them.

Related: [[project-w-editor-lane]], [[reference-reproving-expired-rows]] (the pricing-rows recipe), [[feedback-avoid-expiring-rows]].
