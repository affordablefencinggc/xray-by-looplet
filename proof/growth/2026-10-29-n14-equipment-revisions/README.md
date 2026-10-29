# N-14 equipment revision handover (partial)

## Scope and disposition

N-14 remains partial and unchecked. This delivery carries equipment details and revisions into the electrical summary outputs and makes the no-diagram message actionable. It does not link a test result to an installed equipment record and its revision, which remains the acceptance boundary.

The diagram fallback now says: `No electrical diagram was generated. In Circuit identity, add at least one circuit with a circuit id, board, description and source reference, then calculate the draft.` The same message is present in the exported summary and its evidence manifest.

No register or test manifest files were changed. The register continues to say `Jev review pending` until Daniel says a model review receipt counts.

## Commits

- H0 source and feature tests: `50958688ca6baf3a2121eeb17abc8a267592938e`.
- H0 CSV regression test adjustment: `210a7bb9`.
- Browser UI code was tested at source commit `50958688`; the later commit only adjusted a test parser for the new export column count.

## Changes

- The summary CSV has an explicit `equipment_revisions` column. Each circuit record includes board, way, device, rating, equipment revision and source.
- Summary JSON retains the structured way and equipment revision data.
- The printable HTML and in-app summary show the board, way, device, rating, equipment revision and source in the same way label.
- The evidence manifest carries the summary equipment revision record, the diagram message, draft status, limits statement and SHA-256 metadata.
- The tabular regression test now parses the exported summary with a local export parser and checks each row against the declared summary column count. The material import parser's 40-column safety limit remains unchanged.

## H0 tests

- `h0/broken-fix-red.log`: the feature tests were run against the old behavior; 1 passed and 3 failed for the missing CSV revision record, HTML revision and actionable diagram guidance.
- `h0/restored-green.log`: after the code was restored, all 4 feature tests passed.
- `h0/green-summary-tests.log`: 4/4 feature tests passed on the H0 source commit.
- `h0/focused-regression-green.log`: 12/12 electrical summary and tabular tests passed after the CSV column-count adjustment.
- `h0/focused-regression-green.exit.txt`: exit 0.

## Browser proof

The harness is `browser/n14-summary-revisions.mjs`. It uses headless Playwright, applies the pointer-lock guard before navigation, and enters the synthetic job and circuit through pointer and keyboard input. The test circuit is C1 on MB-1, with device CB-1, rating 32 A and revision REV-A.

- Green desktop at 1280x800: `h1/browser/desktop-1280x800-green.json`. JSON, CSV, HTML and manifest checks all passed. The in-app summary and downloaded HTML show `REV-A`; document and body widths are both 1280.
- Green tablet at 834x1112: `h1/browser/tablet-834x1112-green.json`. The same export checks passed; document and body widths are both 834.
- Expected-red desktop and tablet use integration baseline `9c388764251d85458ac472f09bf8b971a4e4f6c5`. Both show JSON equipment revision data but no CSV equipment revision column or HTML revision (`json=true`, `csv=false`, `html=false`).
- Green browser records show no page errors, console errors or HTTP status failures. They record `net::ERR_ABORTED` on the optional `/api/pricing-research` request during navigation (3 desktop and 1 tablet). The server stderr also records a canceled readiness probe.
- Green runs reload the synthetic project in a separate context. The tablet capture shows the current export register entries, including the electrical summary manifest.

### Captures read

Every capture below was opened and inspected.

| View | Capture | Observed result |
| --- | --- | --- |
| Desktop 1280x800 green | `h1/runs/green-desktop-1280x800/24-show-electrical-summary.png` | In-app summary shows device CB-1, 32 A, revision REV-A and source status. |
| Desktop HTML green | `h1/runs/green-desktop-1280x800/downloaded-html-summary.png` | Printable HTML shows the equipment revision and actionable diagram guidance. |
| Desktop reload green | `h1/runs/green-desktop-1280x800/next-context-restored.png` | Worksheet reloads with the electrical worksheet selected. |
| Desktop 1280x800 expected-red | `h1/runs/expected-red-desktop-1280x800/24-show-electrical-summary.png` | Prior summary shows way only, without device, rating or revision. |
| Tablet 834x1112 green | `h1/runs/green-tablet-834x1112/24-show-electrical-summary.png` | In-app summary shows the revision and source on the circuit card. |
| Tablet HTML green | `h1/runs/green-tablet-834x1112/downloaded-html-summary.png` | Printable HTML shows the revision and actionable diagram guidance. |
| Tablet reload green | `h1/runs/green-tablet-834x1112/next-context-restored.png` | Evidence and exports view lists the generated HTML, CSV, JSON and manifest. |
| Tablet 834x1112 expected-red | `h1/runs/expected-red-tablet-834x1112/24-show-electrical-summary.png` | Prior summary shows way only, without device, rating or revision. |
| Phone frame, 390x844 | `h1/runs/green-desktop-1280x800/multi-view-desktop-phone.png` | Device frame is visible over desktop; its app copy is blocked by the read-only session lock. |
| Tablet frame, 820x1180 | `h1/runs/green-desktop-1280x800/multi-view-desktop-tablet.png` | Device frame is visible over desktop; its app copy is blocked by the read-only session lock. |
| Read-only lock diagnostic | `h1/mva-probe/mva-frame-probe.png` | Confirms the frame's app copy shows the same read-only session lock. |

The phone and tablet frames were inspected without clicking `Take Over Session`; their app content could not be audited because the existing session was locked read-only. The required direct tablet journey at 834x1112 did pass. No takeover was attempted.

## Gates

The branch-tip gates ran on `210a7bb9`:

- `node scripts/run-src-tests.mjs`: exit 0; 5,053 passed, 1 skipped, 0 failed across 13 TAP batches. Log: `gates/src-tests.log`.
- `npx tsc --noEmit`: exit 0; no stdout or stderr. Log: `gates/typecheck.log`.
- Planning suites from `codex-work/README.md`: 34 passed, 0 failed. Log: `gates/planning-tests.log`.
- `node scripts/proof-expiry.mjs`: exit 0; 15/15 verified rows current; of 43 pinned partial rows, 7 fresh and 36 stale. Log: `gates/proof-expiry.log`.
- `node scripts/proof-expiry.mjs --register`: exit 0; 44/44 ticked rows outside pricing current, 0 expired. Log: `gates/proof-expiry-register.log`.
- `npm run build` was not run. `AGENTS.project.md` requires full builds on DANS1 through `scripts/dans1-build-worker.ps1`; this host reports `Daniels`. No local background build or resource cap was started.
- No package was installed.

## Proposed register wording

N-14 stays partial and unchecked. Proposed update: `The electrical summary CSV, JSON, printable HTML and evidence manifest now carry each way's equipment revision with device, rating and source, and the no-diagram message names the circuit identity fields to add. Remaining: typed test results still link by circuit text rather than to an installed equipment record and its revision; this evidence does not verify installed equipment or test results against that revision.` Code: `50958688` and `210a7bb9`. Proof: `proof/growth/2026-10-29-n14-equipment-revisions/`. The chief owns the register edit and any re-pinning.

No design, compliance, installation, production, native or hardware claim is made. The fixture is synthetic. Electrical inputs and equipment revisions are user-entered; there is no independent source-to-installation verification in this slice.

## Review record

The fresh delivery-content review request and its local response receipt are stored at `review/jev-request.json` and `review/jev-receipt.json`. This content review does not change N-14's state or the register's Jev review status.
