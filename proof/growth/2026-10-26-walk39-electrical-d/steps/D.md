# Walk 39 D: one row per circuit

Requirement: Enter circuit id, board, connected load and its source, way, phase, and an optional voltage-drop run in one row. Keep the current detail sections below and write into their existing records.

Outcome: Workflow implemented. No A-Z register row was ticked; N-07 and the other electrical rows remain partial or gap.

## Code checkpoints

- H0 code: `62c00a39ee0ae22065bee85de892f5b6dbb6ad44`.
- H0 visual correction: `c36d4346e611c2c43c0288958b563baf51503388` adds visible ellipsis to long circuit ids.
- Saved draft shape is unchanged. The entry view derives rows from current identity, load, way, and voltage-run records.
- New rows require an id and a typed load source. They create one load and one way. A requested voltage-drop run starts blank and its figures are entered in the existing detail section.
- Repeated or conflicting saved rows are read-only in this table; the detailed saved rows remain below and unchanged.

## Expected-red and green proof

- Baseline commit: `719fb88806a06ddebdf84a63994890712472512e`. The expected-red browser run showed that it has no one-row entry table at desktop and tablet. Its result is in `h1/red-harness.json`.
- The source validation test first failed because a new row could be saved without a load source. The failing output is `h0/red-source-validation-tests.log`; the green focused run is `h0/green-entry-tests.log` (8 passed).
- The long-id browser assertion first observed `text-overflow: clip`; `h0/red-long-id-ellipsis.log` retains that failure. The CSS correction is in H0 visual correction above.
- Final browser run: `h1/green-harness-run.log` and `h1/green-harness.json`. It is pinned to `c36d4346e611c2c43c0288958b563baf51503388`, ran on Daniels at `http://127.0.0.1:8107/`, and passed 12 checks at each viewport with zero browser errors.
- `npx tsc --noEmit` exited 0; see `h0/typecheck.log`.
- The browser harness installs the pointer-lock guard before `page.goto`.

## Self-walk

- A legacy saved form opened without changing its identity, load, way, or voltage-run values. No circuit-entry field was added to the saved schema.
- Empty, duplicate, and 1001-character renames were refused with the original saved JSON unchanged. Unit checks also refuse empty, duplicate, and overlong ids for new rows.
- Saving a new row with an empty load source was refused with saved form JSON unchanged. Supplying a source allowed the row to be saved.
- Changing LIGHT-1 from 2.5 kW to 3.1 kW changed the calculated connected total from 3.7 kW to 4.3 kW. The way, board, phase, and source appeared in the existing detail records; existing diversity and voltage-run values stayed intact.
- A 73-character id is visibly ellipsized, and its full text stays in the title. The optional FAN-1 run began blank; its five figures and source were entered in the existing Voltage drop section.
- The same synthetic CSV was pasted and imported twice. Both source batches remained saved, the ambiguous AUX-1 entry row became read-only, and the existing schedule said that only its first duplicate was counted. This proof does not claim import deduplication.
- Native input undo restored 3.1 to 2.5 before the edit was reapplied. After reload, the table and detailed records were still present; the page did not overflow horizontally.
- All final screenshots were inspected at 1280x800 and 834x1112. Each viewport has a left and right table view showing the visible sideways-scroll instruction and the reachable columns.

## Captures

- `h1/runs/desktop-1280x800/entry-table-left.png`
- `h1/runs/desktop-1280x800/entry-table-right.png`
- `h1/runs/desktop-1280x800/entry-table-after-edits.png`
- `h1/runs/desktop-1280x800/entry-table-after-reload.png`
- `h1/runs/tablet-834x1112/entry-table-left.png`
- `h1/runs/tablet-834x1112/entry-table-right.png`
- `h1/runs/tablet-834x1112/entry-table-after-edits.png`
- `h1/runs/tablet-834x1112/entry-table-after-reload.png`
- Baseline captures: `h1/runs-red/desktop-1280x800/baseline-no-entry-table.png` and `h1/runs-red/tablet-834x1112/baseline-no-entry-table.png`.

## H2 gates

- Source suite: 4298 tests total, 4297 passed, 0 failed, 1 skipped; `h2/gates/src-tests.log`.
- Planning suites: 34 passed, 0 failed; `h2/gates/planning-tests.log`.
- Typecheck: `npm run typecheck` exited 0; `h2/gates/typecheck.log`.
- Web build: exit 0 on Daniels at merged source commit `a036106706e29c8103ab2e476344b480c15d18c4`; the Windows Job Object hard cap was read back at 20 percent before resume and had 0 active processes after exit. Existing Node deprecation, ineffective dynamic import, and large-chunk warnings are in `h2/gates/web-build.stderr.log`.
- Proof expiry: 15 verified current, 43 partial fresh, 0 expired, 0 stale, 0 unpinned; `h2/gates/proof-expiry.log`.
- Coverage generation reported 375 requirements and produced no diff. Countdown stayed at 57 verified of 375; 318 to go. `git diff --check` found no whitespace errors.
- Pinned verifier: `h2/verify.mjs`; result: `h2/verification.log`.

## Limits

The table is a workflow over the current draft arrays. It does not produce a board design or verify wiring, cable choice, protection, actual phase loading, or compliance. Existing duplicate/conflicting data is preserved and remains editable only in its detail section. Full source, planning, build, and proof-expiry gates are recorded with H2 and delivery evidence.
