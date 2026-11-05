# H-14 as-tested performance linked to the installed equipment revision (wk-h14, 2026-11-05, proof only)

Branch `feature/proof-h14-1105`, clone `C:\repos\xray-engine-codex-1`, branched from the integration tip
`70305fec5da5f9b5b0b840dcb582011c0b6b127e`. No application source was changed (see "What I changed").
Dev server on port 8125 (own server, stopped afterwards). Headless installed Chrome, fresh profile per size,
desktop 1280x800 and tablet 834x1112 only, real pointer events, real keyboard input, real wheel scrolling.

Row sentence (register line 220): "As-tested performance links to installed equipment revision."
The chief decided that a user-stated tolerance with a source and an equipment-register or submittal tie are NOT part
of this sentence, so nothing was built; this package proves the sentence as it is written.

## What I changed

Nothing in `src/`. The only source edits were five temporary single-line breaks for the expected-red runs, each
restored byte for byte inside a `finally` (see "Expected-red runs"). `git diff -- src` and `git status --porcelain -- src`
were empty after every run; the blob hash of `src/studio/industries/hvac/hvacSchedules.ts` is `4e32953fdfb7f2bade19f207d3ea76da640bc16d`
before and after every break (and equals `git rev-parse HEAD:src/studio/industries/hvac/hvacSchedules.ts`).

Rows that expire: none (no listed file was kept changed).

## What I ran

1. Unit suites at the tip: `node --experimental-strip-types --test src/studio/industries/hvac/hvacSchedules.test.ts src/studio/industries/hvac/hvacNetwork.test.ts`: 47 of 47 pass (includes the four H-14 tests: linked, other revision not passed, unstated shown as not linked, revision link in the sealed package and CSV with a tamper refused).
2. Baseline, unchanged: `browser/hvac-clearance-commissioning.mjs` is the 2026-10-28 harness copied with `cmp` identical to
   `proof/growth/2026-10-28-hvac-clearance-commissioning/browser/hvac-clearance-commissioning.mjs`. Re-run at 70305fec5: PASS,
   6 checks and 7 captures per size, 0 browser errors, `source.srcChanges` empty (`browser/hvac-clearance-commissioning.json`, `runs/*/hvac-0*.png`).
3. The new journey, `browser/h14-installed-revision.mjs` (a new file; the baseline file is not edited), green at both sizes:
   37 checks per size, all pass, 18 viewport captures per size, 3 downloads per size, 0 browser errors, `source.commit` 70305fec5da5f9b5b0b840dcb582011c0b6b127e, `source.srcChanges` empty
   (`browser/h14-installed-revision.json`, `tests/green.log`).
4. Five expected-red runs, one break each, both sizes (`browser/h14-installed-revision-red-<name>.json`, `tests/red-<name>.log`, `tests/all-runs.log`).
5. A source-level self-walk of the revision text limits: `tests/huge-revision-schema.mjs`, log `tests/huge-revision-schema.log` (4 of 4 PASS).

Commands: dev server `node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8125` (PIDs 61168 and 43012, created 08:12, identity re-checked and stopped);
journey `node browser/h14-installed-revision.mjs http://127.0.0.1:8125/` and `... --expect-red=<name>`.

### The journey (AHU-1 design 900 L/s, so the fixed range is 810 to 990)

| Step | Input | Cells read as text (and captured) |
|---|---|---|
| linked-within | measured 900, installed B, tested B, date 2026-10-20, record "QA synthetic balancing sheet 3" | Result `within-tolerance`, Revision link `Tested on the installed revision`, no `tested-other-revision` issue |
| linked-outside | measured 700, same revisions | `outside-tolerance`, `Tested on the installed revision` |
| other revision | measured 900 (inside the range), tested A, installed B | Result `tested-other-revision` (not judged although 900 is inside 810-990), link `Tested on another revision`, issue `AHU-1: tested-other-revision - Measured on revision A but revision B is installed; retest the installed equipment.` (list reads 4 issues) |
| other revision, low flow | measured 700 on revision A, B installed | still `tested-other-revision`, not `outside-tolerance` |
| correct the installed revision | installed B changed to A after the test (measured 900) | before: `tested-other-revision` and the issue; after: `within-tolerance`, `Tested on the installed revision`, issue gone |
| installed unstated | installed blank, tested A | Installed revision `Not stated`, Revision link `Revision not stated` |
| tested unstated | installed B, tested blank | Tested revision `Not stated`, Revision link `Revision not stated` |
| untested control | GR-1 never measured | `Not tested` / `not-tested` / `Not tested` |
| export state | AHU-1 B/A (other revision), GR-1 measured 440 with C/C 2026-10-21, a third added terminal (design 200, measured 150, installed D, tested blank, 2026-10-22) | Result cells `tested-other-revision`, `within-tolerance`, `outside-tolerance`; links other, linked, `Revision not stated` |

Export, by real clicks on "Prepare sealed draft package", then "Download HVAC CSV", "Download HVAC PDF", "Download sealed HVAC JSON":

- CSV, parsed by a small independent parser in the harness: header names `Minimum L/s (-10%)` and `Maximum L/s (+10%)`, and the columns Installed revision, Tested revision, Tested at, Test reference, Revision link. AHU-1 row: B, A, 2026-10-20, QA synthetic balancing sheet 3, other-revision, Status tested-other-revision. GR-1: C, C, 2026-10-21, sheet 4, linked, within-tolerance. Third row: D, `unknown` (CSV prints an unstated value as unknown), 2026-10-22, sheet 5, not-stated, outside-tolerance. The Status column equals the Result column on screen. The issue row `tested-other-revision,AHU-1,Measured on revision A but revision B is installed; retest the installed equipment.` is present.
- PDF, read with `pdfjs-dist` 6.3.289 (legacy build, in node, no install): the sentence "Declared measurements are compared with the +/-10% design range. This record does not certify independent commissioning." and the schedule line "allowable test range +/-10%"; each row prints `installed rev B | tested rev A 2026-10-20 QA synthetic balancing sheet 3 | other-revision` (and the C/C linked row, and the third row as `tested rev not stated ... not-stated`). Rows are read with whitespace removed because the PDF wraps lines at 88 characters.
- Sealed JSON: an independent canonicaliser (sorted keys) and SHA-256 recomputed in the harness equals `delivery.contentSha256`; `content.network.nodes[AHU-1]` carries B, A, 2026-10-20, the record; `schedules.commissioning` carries the revision link; a copy with the tested revision changed to B hashes to a different digest.
- Reload: after "Save draft record" and a page reload the inputs come back (900, B, A, date, record for AHU-1; 440, C, C for GR-1; D, blank, 2026-10-22 for the third terminal), a review shows the same three links and results, and "Saved HVAC records (1)" is listed.
- Tamper through the page: the harness edits the stored sealed record in localStorage (`xray.industry-drafts.v1:<project>`, hvac form `packagesJson`, AHU-1 tested revision A to B) and reloads; the page shows the alert "HVAC schedule no longer matches its inputs." and lists no saved record. (The tamper is made by the harness editing browser storage; the page's own path is the re-verification of saved records on load.)

### Checks (37 per size, all green at both sizes)

`linked-within`, `view-linked-within`, `view-row-identity`, `linked-outside`, `view-linked-outside`, `other-revision-not-judged`, `other-revision-link`,
`other-revision-issue`, `view-other-revision`, `other-revision-low-not-judged`, `correct-installed-status-changes`, `correct-installed-issue-clears`, `view-corrected`,
`unstated-installed-link`, `view-unstated-installed`, `unstated-tested-link`, `view-unstated-tested`, `untested-row`, `export-state-rows`, `csv-minimum-header`,
`csv-revision-columns`, `csv-revision-fields`, `csv-unstated-row`, `csv-result-column`, `csv-issue-row`, `pdf-range-sentence`, `pdf-revision-fields`, `pdf-result`,
`pdf-unstated-row`, `sealed-package`, `reload-inputs`, `reload-link`, `reload-unstated-link`, `reload-status`, `view-after-reload`, `tamper-control-clean`, `tamper-ui-refused`.
The `view-*` checks assert, from bounding boxes and `elementFromPoint`, that each target cell is inside the visible table and inside the viewport and is the topmost element at its centre.
A check never aborts the journey; each records pass or fail so a red run can be compared with its prediction.

### Expected-red runs (one temporary break each; each restored byte for byte)

| Break (layer) | Checks predicted to fail | Failed, desktop | Failed, tablet |
|---|---|---|---|
| `ignore-revision`: the `tested-other-revision` branch of the status expression removed, `hvacSchedules.ts` line 70 (status derivation) | other-revision-not-judged, other-revision-low-not-judged, correct-installed-status-changes, csv-result-column, pdf-result, reload-status | exactly these 6 | exactly these 6 |
| `unstated-is-match`: unstated revision derived as `linked`, line 66 (link derivation) | unstated-installed-link, unstated-tested-link, reload-unstated-link, csv-unstated-row, pdf-unstated-row | exactly these 5 | exactly these 5 |
| `csv-drops-revision`: the five revision columns removed from the CSV header and rows, lines 149-150 (CSV export) | csv-revision-columns, csv-revision-fields, csv-unstated-row | exactly these 3 | exactly these 3 |
| `no-issue`: `if (false) commissioningIssues.push(`, line 68 (issue list) | other-revision-issue, correct-installed-issue-clears, csv-issue-row | exactly these 3 | exactly these 3 |
| `pdf-drops-revision` (extra, not one of the four asked): the revision text removed from the PDF row, line 189 (PDF export) | pdf-revision-fields, pdf-unstated-row | exactly these 2 | exactly these 2 |

Each run records the blob hash before, with the break and after (`break.applied`, `break.restored` in the JSON): before and after are both `4e32953f...`,
`bytesIdentical` true, `srcDiff` and `srcStatus` empty, and the dev server's served module text equals the pre-break text again (`servedRestoredEqualsBase` true). The harness waited until the dev
server served a module different from the base before starting each run (`servedBrokenSha256`).
Each break reddens a different layer and the other layers' checks stay green (for example the CSV break leaves the PDF, the screen and the issue list green).
An earlier version of the PDF row check read the status that is printed between the row prefix and the revision tail, so the first `ignore-revision` run also reddened `pdf-revision-fields`
(a check design fault, not a break fault). I separated the two reads and re-ran green and all five reds from the final harness; the numbers above are from those final runs.

## What I read myself

Opened and read, final run, at their real size:

- Green desktop 1280x800, all 18: `h14-01-linked-within-result`, `-link`, `h14-01-row-identity`, `h14-02-linked-outside-result`, `-link`, `h14-03-other-revision-result`, `-link`, `h14-04-other-revision-issue`,
  `h14-05-corrected-installed-revision-result`, `-link`, `h14-06-unstated-installed-result`, `-link`, `h14-07-unstated-tested-result`, `-link`, `h14-08-sealed-package-downloads`, `h14-09-after-reload-result`, `-link`, `h14-10-tampered-record-refused`.
- Green tablet 834x1112, all 18, same names.
- Red: `runs-red/ignore-revision/{desktop,tablet}/h14-03-other-revision-result.png` (both show `within-tolerance` where green shows `tested-other-revision`),
  `runs-red/unstated-is-match/tablet/h14-06-unstated-installed-link.png` and `runs-red/unstated-is-match/desktop/h14-07-unstated-tested-link.png` (both show `Tested on the installed revision` with the revision cell `Not stated`),
  `runs-red/no-issue/{desktop,tablet}/h14-04-other-revision-issue.png` (the list reads 3 issues, the AHU-1 line is missing).
  The other red captures were not opened and were deleted from the package (the red JSON still lists their hashes); the CSV and PDF breaks have no screen figure and are shown by the downloaded files and the JSON.
- What the captures show: every capture is a viewport capture of the stated size. Result and Revision link never fit in the visible table together (the table scrolls horizontally and the two columns do not fit in the visible table together), so each case has a capture with the Result cell in view and a capture with the Revision link cell in view, scrolled with the real wheel; at tablet the Result cell is partly visible beside the link in the "link" captures of the unstated cases (06 and 07). The first row is AHU-1 (design 900) and the second GR-1 (design 450); `h14-01-row-identity` shows the equipment names beside the design flow. Capture 04 shows the issue list with the AHU-1 line; 08 the sealed package with Save draft record, PDF, CSV and sealed JSON buttons; 09 three rows after the reload; 10 the alert after the tamper.
- Baseline captures: I opened `hvac-05-tested-other-revision` and `hvac-06-linked` at both sizes from the earlier baseline run at 8323ebc51 (`git diff 8323ebc51 70305fec5 -- src` is empty); the captures of the final baseline run were not re-opened. The baseline script reads the same cells as text.
- Downloaded files: read the CSV (all rows quoted above), the PDF text (via pdfjs, first lines printed and every row) and the sealed JSON (digest recomputed).

## What I relied on

- The existing unit suites (47 pass) and the 2026-10-28 package for the original derivation; the app's own `verifyHvacPackage` for the tamper message.
- Playwright and installed Chrome; `pdfjs-dist` 6.3.289 already in `node_modules`; an independent CSV parser and an independent canonical-JSON and SHA-256 recomputation in the harness (not the app's code).
- The dev server transforming the temporarily broken module (checked by comparing the served text before and after each break).

## Limits (these are limits, not defects)

- The installed revision and the tested revision are typed text on each equipment item. They are not read from or tied to an equipment register or a submittal record (the only register in the app is the construction worksheet's submittal register, a separate worksheet). The link is a text comparison, so `B` and `b` differ.
- The plus or minus 10 per cent range is the worksheet's fixed project range, not a tolerance the user states with a source. It is disclosed in the table caption, the CSV header and the PDF.
- The tester is a typed record reference and date, not a signed-in person. No standard is encoded, a qualified review is outstanding, and this is not a compliance tool. Jev review is pending; nothing here claims approval.
- Headless Chrome only, desktop 1280x800 and tablet 834x1112 only, synthetic data. The tamper is made by editing browser storage from the harness. The PDF and CSV were read from the downloads, not opened in a viewer.
- The downloaded CSV files were written with CRLF line ends and the sha256 values in the evidence JSON are of those bytes; Git normalises the committed copies to LF, so re-hashing a checked-out CSV gives a different digest (the content is the same). The PDF and sealed JSON are unaffected.
- CSV observations (cosmetic): the minimum and maximum cells are not rounded (`990.0000000000001`, `495.00000000000006`, `220.00000000000003`) while the screen and PDF show two decimals; an unstated revision or date is written as `unknown`.

## Observation, not fixed: an unstated revision is still judged against the range

The Revision link column says "Revision not stated", but the Result column still judges the measurement.

- File and lines: `src/studio/industries/hvac/hvacSchedules.ts` lines 65-67 derive `revisionLink` (`not-stated` when either revision is null); lines 69-72 derive `status` and only the value `other-revision` stops the within or outside judgement (line 70). `not-stated` falls through to line 72.
- Input and output (measured in the browser at both sizes): AHU-1 design 900, measured 900, installed revision blank, tested revision A gives Result `within-tolerance` and Revision link `Revision not stated`; installed B and tested blank gives the same pair; a third terminal with design 200, measured 150, installed D and tested blank gives `outside-tolerance` and `Revision not stated`. The CSV Status column and the PDF row carry the same pair (`outside-tolerance`, `not-stated`).
- Consistent with the register wording ("one with a revision unstated reads Revision not stated"), and with the code comment ("shown as not linked rather than assumed to match"), but a reader of the Result column alone sees a judgement for a measurement that is not linked to any revision. Recorded in `run.observations` of `browser/h14-installed-revision.json`. Whether an unlinked result should read as not judged is a decision for the chief; I did not change it.

## Self-walk

- Empty: installed revision blank, and tested revision blank, both read `Revision not stated` at both sizes; a node never measured reads `Not tested` in all three columns; with nothing typed the review still runs.
- Duplicate: the same text on both sides (B/B, A/A, C/C) reads linked. Duplicate node ids are the H-01 rule and were not walked here; the same test record text on two rows is not checked by the app.
- Huge: walked at source level only, not in the browser: `tests/huge-revision-schema.mjs` shows a 120-character revision accepted, 121 characters refused ("Too big: expected string to have <=120 characters"), surrounding spaces trimmed, and a whitespace-only installed revision reads as unstated (and is still judged, see the observation).
- Reload: inputs, links, results and the saved sealed record come back at both sizes; a tampered stored record is refused with "HVAC schedule no longer matches its inputs."

## Proposed register wording

The WHOLE acceptance sentence, "As-tested performance links to installed equipment revision", is demonstrated in its declared, typed form at the tip 70305fec5: a measurement taken on the installed revision is linked and judged against the range, one taken on another revision reads `tested-other-revision`, is not judged and raises an issue, an unstated revision reads Revision not stated, correcting the installed revision changes the result and clears the issue, and the revision link is carried in the sealed package, its CSV and its PDF and survives a reload, with the independent readers agreeing. Proposed text for the row:

"State: verified (wk-h14 2026-11-05; Jev review pending). ... In the live development browser at desktop 1280x800 and tablet 834x1112, 900 L/s measured on revision A with revision B installed reads tested-other-revision with the issue and is not judged; corrected to the installed revision it reads within-tolerance (700 L/s reads outside-tolerance); a revision left blank reads Revision not stated; the revision link, test date and record are in the CSV, the PDF and the sealed package (digest recomputed independently), survive a reload, and a tampered stored record is refused; every capture was inspected and five expected-red runs (status, link, CSV, issue, PDF) each fail exactly their predicted checks at both sizes. Limits: the revision is typed, not tied to an equipment register or submittal, and the plus or minus 10 per cent range is the worksheet's fixed project range, not a stated tolerance with a source; a measurement with an unstated revision is still judged against the range, with only the Revision link column saying it is not linked. No standard encoded, qualified review outstanding, not a compliance tool."

Pin: Code commit `70305fec5da5f9b5b0b840dcb582011c0b6b127e`. Code: `src/studio/industries/hvac/hvacSchedules.ts`; `src/studio/industries/hvac/hvacNetwork.ts`; `src/studio/industries/hvac/HvacCoordinationPanel.tsx`; `src/studio/industries/hvac/hvacCoordination.css`; `src/studio/industries/hvac/HvacDraftPanel.tsx`; `src/studio/industries/deliveryRecord.ts`; `src/studio/industries/draftStorage.ts`; `src/studio/architect/pdfFonts.ts`. Re-proof: proof/growth/2026-11-05-h14-installed-revision/README.md.
