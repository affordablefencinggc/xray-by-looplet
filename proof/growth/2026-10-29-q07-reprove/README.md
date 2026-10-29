# Q-07 re-proof on integration 004329fa (2026-10-29, worker w-quality)

Branch `feature/quality-q07-reprove` in `C:\repos\xray-engine-w-quality`, from integration `004329fad`. No source file changed. Only the two Q-07 harnesses and their evidence did. Nothing here edits the register, and Jev review is pending.

## Why

w-exchange found that the Q-07 CAD-exports harness fails on integration. Commit `1d2f3f20` (N-14, electrical summary exports) reworded two lines of `src/studio/ExportLogPanel.tsx`:

| Line | Before | Now |
|---|---|---|
| Empty export list | "... the priced worksheet, the architectural design as DXF, DWG or IFC) are listed here ..." | "... the priced worksheet, architectural design files, and electrical summary pages, CSVs and JSON) are listed here with the revision they were made from." |
| Header when out of date | "N out of date: the project changed after ..." | "N out of date: the source changed after ..." |

Two harnesses checked the old wording:
- `proof/growth/2026-10-22-q07-cad-exports/browser/q07-cad-exports.mjs` checked both lines.
- `proof/growth/2026-10-22-q07-export-staleness/browser/q07-export-staleness.mjs` checked the header line.

The behaviour behind the wording (current or out of date, revisions, SHA-256 prefixes) did not change.

## What changed

- `q07-cad-exports.mjs`: the empty-list check now matches the current sentence, and the header check reads "2 out of date: the source changed after they were made." A comment names `1d2f3f20`.
- `q07-export-staleness.mjs`: the header check reads "1 out of date: the source changed after it was made."

No other check was loosened or removed.

## Evidence

Both harnesses were re-run in headless Chromium at desktop 1280x800 and tablet 834x1112, with real clicks and downloads, on the clean tree at `004329fad` (`source.changes` is empty). The red runs came first; the green runs were made last.

| Harness | Result file | Result | Captures | Browser errors |
|---|---|---|---|---|
| CAD exports | `proof/growth/2026-10-22-q07-cad-exports/browser/q07-cad-exports.json` | PASS | 6 | 0 |
| Export staleness | `proof/growth/2026-10-22-q07-export-staleness/browser/q07-export-staleness.json` | PASS | 6 | 0 |

What the CAD-exports run shows, at both sizes:
- With nothing exported, the list names architectural design files among the exports it will list.
- Export DWG is disabled in the web build, with its reason.
- DXF and IFC are listed as current at design revision 2, with SHA-256 prefixes equal to the hash of the downloaded bytes, and the header "2 recorded. All current."
- After one design edit, both read "Out of date: made from architectural design revision 2; it is now revision 3." and the header reads "2 out of date: the source changed after they were made."
- A new DXF is current while the earlier two stay out of date.
- The list survives a reload.

What the export-staleness run shows, at both sizes:
- The takeoff summary CSV is listed as current, and its SHA-256 matches the download.
- After one more edit it is out of date, and the header reads "1 out of date: the source changed after it was made."
- A new export is current while the earlier one stays out of date.
- The sheet PDF goes out of date after a design edit while the manifest and evidence CSV stay current.
- The list survives a reload.

**Captures.** I read all twelve:
- `proof/growth/2026-10-22-q07-cad-exports/runs/*/01..03`;
- `proof/growth/2026-10-22-q07-export-staleness/runs/*/01..03`.

They show the wording above. The panel also now carries the "Sign-off for exports" box and "N without a professional sign-off" from later work, which these harnesses do not check.

### Red runs

These harnesses have no `--expect-red` switch. I ran them through `q07-red.mjs`, a scratchpad wrapper that:
1. applies one break to the source;
2. runs the harness and keeps its result as a red record;
3. restores the source with `git checkout`.

The break was in `src/studio/exportLog.ts`: an export whose source moved on is reported as "current" instead of "out-of-date".

| Record | Harness exit | Fails at |
|---|---|---|
| `red/q07-cad-exports-red-never-out-of-date.json` | 1 | the out-of-date check: `['current','current']` where `['out-of-date','out-of-date']` was expected |
| `red/q07-export-staleness-red-never-out-of-date.json` | 1 | the out-of-date check: `'current'` where `'out-of-date'` was expected |

Each record carries a `redRun` block naming the break. The red runs overwrote the package captures, so the green runs were repeated afterwards and their twelve captures read again.

### Gates

- `node scripts/run-src-tests.mjs`: exit 0, 5076 tests, 0 failures.
- `src/studio/exportLog.test.ts`: 25/25 (`export-log-unit.log`).
- Planning suites: 34/34 (`planning.log`).
- `node scripts/proof-expiry.mjs --register`: 15 of 15 verified rows current, and 44 of 44 ticked rows current (`proof-expiry-register.log`). This branch changes no source file, so it expires nothing.

## Register note for the chief

The Q-07 row still says "the empty list names DXF, DWG and IFC". Since `1d2f3f20` that is no longer what the panel says.

Proposed replacement: "the empty list names architectural design files (and the electrical summary pages, CSVs and JSON) among the exports it will list".

The row also quotes "1 out of date" and "2 out of date" headers. Their wording is now "the source changed after it was made" (or "they were made").

The pinned `verify.mjs` files (H0 `082ae616`, H1 `b5c87c1e`) read the old blobs. If the row is re-pinned to this re-proof, they need new pins for this branch's commit.
