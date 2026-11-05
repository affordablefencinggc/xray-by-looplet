# H-09 reviewed coverage and demand keep their edition and jurisdiction (wk-h09, 2026-11-05, proof only)

Branch `feature/proof-h09-1105`, clone `C:\repos\xray-engine-codex-1`, branched from the integration tip
`27bca14f871a251045db3a9f7624164a67f565d8`. No application source was changed (see "What I changed").
Dev server on port 8125 (own server, PIDs 61024, 74004 and 69140, identity re-checked and stopped). Headless installed Chrome, fresh
profile per size, desktop 1280x800 and tablet 834x1112 only, real pointer clicks, real key presses, real wheel scrolling.

Row sentence (register line 215): "Reviewed coverage and demand calculations retain edition/jurisdiction."

## What I changed

Nothing in `src/`. The only source edits were six temporary one-line breaks for the expected-red runs, each restored byte for byte inside a
`finally`. `git status --porcelain -- src` and `git diff --stat -- src` were empty after every run. Blob hashes before and after every break are
equal and equal to `git rev-parse HEAD:<path>`: `fireForm.ts` `242879bc5c2a5e805dd6cdc8470e87cb0db70951`, `fireDemand.ts`
`b7c9d93e023323faae51de84a962e58babdff010`, `FireDraftResult.tsx` `95e75cac5941ceaf2bfd7b3be68159c321148346`.

Rows that expire: none (no listed file was kept changed).

## Step 1: what the sentence needs, and whether it is met (reasoning)

"Reviewed coverage and demand calculations retain edition/jurisdiction" needs, for a synthetic fire design:

1. A coverage comparison (heads against zone area) and a sprinkler demand calculation (density x area of operation, plus a hose allowance,
   against an available flow) that work.
2. The standard, edition and jurisdiction the designer states are KEPT with the result and with the review, on screen and in the stored record.
3. A calculation without them says so, and a review cannot be recorded as if it carried an edition.
4. A review records a typed reviewer and date against a fingerprint of every input and the basis, so any later change, including a change
   to the stated edition or jurisdiction, marks it out of date; putting the inputs back brings it back.

The register's remaining boundary (flow only, no pressure or friction hydraulics; the reviewer is a typed name) are limits of what the worksheet
is, not requirements of this sentence, so I did not treat them as failures.

Read from the code at the tip (`fireForm.ts`, `fireDemand.ts`, `FireDraftPanel.tsx`, `FireDraftResult.tsx`): all four are present. The basis counts only when
all three parts are non-blank after trimming; the fingerprint is FNV-1a 64 over a canonical text of `{ schedule, basis, demand }`; `recordFireReview`
refuses without figures, without a full basis, without a reviewer or without a date. So the sentence looked met and I produced the proof-only package (step 2).

One part of the assignment could not be done as written: the fire worksheet has no CSV, PDF or sealed-package export. I checked `src`:
the fire panel has no download code, `deliveryRecord.ts` and `draftStorage.ts` have no fire entry beyond the draft slot, and the only way a fire figure leaves the
screen is the stored draft in browser storage (and the "Download unsaved inputs" button that appears only when a save fails). I judge that an export is not part of this
sentence ("retain" is satisfied by keeping the basis with the result and the review, and the stored record), so the independent read of the retained record
here is the stored draft plus a fingerprint recomputed by an independent implementation (the stand-in for the sealed-package digest). If the chief reads "retain" as
"leaves the app in a file", that is a feature build (CSV, PDF and a sealed package for the fire worksheet, as HVAC has), not a small change, and I stopped short of it.

## What I ran

1. Unit suites at the tip: `node --experimental-strip-types --test src/studio/industries/fire/fireForm.test.ts src/studio/industries/fire/fireIssueText.test.ts src/studio/industries/fire/sprinklerSchedule.test.ts`: 30 of 30 pass (`tests/unit.log`).
2. Baseline, unchanged: `browser/fire-demand.mjs` is `proof/growth/2026-10-29-review-fix-H-09/browser/fire-demand.mjs` copied, `cmp` identical. Re-run at 27bca14f8:
   PASS, 6 checks and 6 captures per size, 0 browser errors, `source.srcChanges` empty (`browser/fire-demand.json`, `tests/baseline-green.log`).
3. The new journey `browser/h09-fire-record.mjs` (a new file), green at both sizes: 66 checks per size, all pass, 15 viewport captures per size,
   0 browser errors, `source.commit` 27bca14f871a251045db3a9f7624164a67f565d8, `source.srcChanges` empty (`browser/h09-fire-record.json`, `tests/green.log`). (A first green run
   with 65 checks before one capture was added is not kept.)
4. Six expected-red runs, one break each, both sizes (`browser/h09-fire-record-red-<name>.json`, `tests/red-<name>.log`, `tests/all-runs.log`).
5. (Three evidence files, `tests/unit.log`, `tests/self-walk.log` and `browser/h09-self-walk.json`, had their non-ASCII glyphs - the test reporter's tick and info marks and one em dash quoted from the page - replaced with ASCII after the run.) A self-walk of empty, blank, padded, upper and lower case and huge input (`tests/self-walk.mjs`, `tests/self-walk.log`, `browser/h09-self-walk.json`): PASS at both sizes.

Commands: dev server `node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8125`; journey `node browser/h09-fire-record.mjs http://127.0.0.1:8125/`
and `... --expect-red=<name>`.

### The journey (one fresh project per size; every number below is read from the screen and compared with arithmetic done in the harness)

Inputs typed: zone Z1 100 m2 (heads H1 60 m2 and H2 40 m2), density 5 mm/min over 72 m2, hose 2 L/s, each with a source reference.

| Step | What is typed or clicked | Read from the page, stored state or independent calculation |
|---|---|---|
| 1 nothing stated | worksheet filled, supply 7.99 L/s, Calculate | `Design basis: not stated.`; the issue "No standard, edition and jurisdiction is stated, so these figures are not tied to a design basis."; `Not reviewed.`; demand 360 L/min (6 L/s), hose 2 L/s, total 8 L/s, 7.99 L/s available, Short of the demand, and "The available flow of 7.99 L/s is less than the demand of 8 L/s."; coverage row Z1, 100, 2 heads, 100 m2, Yes |
| 2 no edition | standard and jurisdiction typed, edition left blank, Calculate, then Record review (reviewer and date typed) | still `Design basis: not stated.` and the same issue; the review is refused with exactly "State the standard, edition and jurisdiction before recording a review."; no review record on screen and none in the stored draft |
| 3 edition stated | edition "Edition 3 (2025)", supply 8 L/s | `Worked to QA synthetic sprinkler standard, Edition 3 (2025), QA synthetic state (as you state it).`; `Not reviewed.`; 8 L/s against a total of exactly 8 L/s reads Covers the demand (equal covers) |
| 4 review | supply 10 L/s, reviewer and date, Record review of these figures | `Reviewed by QA Reviewer (typed, not verified) on 2026-11-05, against the figures and basis above.` in the same section as the Worked to line; "Last review recorded" line; stored `basis` equals the three typed parts and stored `review` has reviewer, date and a 16-hex fingerprint; the independent fingerprint of the typed inputs equals the stored one (`2140ad8b2c0d9ada`), and six variants (edition, jurisdiction, standard, a head's coverage, the density, edition cleared) each hash differently |
| 5a edition | edition changed to "Edition 4 (2027)" | Worked to line shows Edition 4 (2027); review reads `Review out of date: ... reviewed different figures or a different basis.` plus the issue "... Review again."; the stored review is unchanged and the independent fingerprint of the current inputs differs from it; put back to Edition 3: Reviewed again |
| 5b | jurisdiction changed ("QA other state"), then standard changed ("QA other standard") | each reads out of date; each put back reads Reviewed again |
| 5c edition cleared | edition emptied | `Design basis: not stated.`, the not-stated issue, and the earlier review reads out of date (not reviewed); a second review typed (QA Second Reviewer, 2026-11-06) is refused with the same plain sentence, the stored review is still the first one; edition restored: Reviewed again |
| 5d coverage | head H2 40 to 39.99 m2; zone area 100 to 101; each put back | coverage row 99.99 m2, Covered No, "Zone Z1: the heads cover 99.99 m2 but the zone is 100 m2." (independent sum in hundredths); the review reads out of date; zone area 101: No and out of date; put back: Reviewed again |
| 5e demand | density 6 (432 L/min, 7.2 L/s, total 9.2 L/s); area of operation 72.5 (362.5 L/min, 6.042 L/s, total 8.042 L/s); supply 8.04 (Short: "less than the demand of 8.042 L/s") and 8.05 (Covers); then supply 10 and area 72 | every figure equals the harness arithmetic; the review reads out of date throughout and Reviewed again once the inputs are back |
| 6 reload | page reload, open the worksheet | the inputs, basis and "Last review recorded: QA Reviewer ... 2026-11-05" come back; Calculate reads Reviewed and the Worked to line; the stored basis and review are identical to before the reload and to the first record |
| 7 tamper | stored draft edited in browser storage: edition to "Edition 9 (tampered)"; then edition restored and the stored fingerprint replaced with `0123456789abcdef`; then the fingerprint replaced with `not-a-fingerprint` | Edition 9 is shown and the review reads out of date; the wrong fingerprint reads out of date; the malformed one is refused (alert, no result, nothing reads Reviewed) |

Independent arithmetic (in `h09-fire-record.mjs`, BigInt hundredths, not the app's code): demand L/min = density x area; L/s = L/min / 60 rounded half up to
three decimals; total = sprinkler + hose; "covers" when supply x 60 x 100 >= total on the exact common denominator. Coverage = sum of head coverages in hundredths against the zone area.
The fingerprint is recomputed from the typed inputs by a re-implementation of the stated rule (sorted-key canonical text, FNV-1a 64).

### Checks (66 per size, all green at both sizes)

`unstated-line`, `unstated-issue`, `unstated-not-reviewed`, `arith-short`, `coverage-covered`, `view-unstated`, `view-coverage`, `partial-basis-line`, `partial-basis-issue`,
`view-partial-basis-fields`, `review-refused-without-edition`, `refused-leaves-no-record`, `view-refused`, `basis-line-with-edition`, `not-reviewed-before-record`, `arith-equal-covers`, `view-edition-kept`,
`arith-covers`, `reviewed-line`, `basis-line-with-review`, `stored-basis-and-review`, `fingerprint-recomputed`, `view-reviewed`, `edition-change-stales`, `edition-change-shown`,
`stored-review-kept-when-stale`, `view-edition-changed`, `edition-restored-reviewed`, `jurisdiction-change-stales`, `jurisdiction-change-restored-reviewed`, `standard-change-stales`,
`standard-change-restored-reviewed`, `cleared-edition-line`, `cleared-edition-issue`, `cleared-edition-review-out-of-date`, `view-cleared`, `cleared-edition-record-refused`, `view-cleared-refused`,
`cleared-edition-restored-reviewed`, `coverage-change-table`, `coverage-change-stales`, `view-coverage-changed`, `view-coverage-changed-review`, `coverage-restored-reviewed`, `zone-area-change-stales`,
`zone-area-restored-reviewed`, `arith-density`, `density-change-stales`, `view-density-changed`, `arith-area-of-operation`, `area-of-operation-change-stales`, `arith-supply-short`, `arith-supply-covers`,
`demand-restored-reviewed`, `reload-keeps-inputs`, `reload-review-record`, `reload-reviewed`, `reload-basis-line`, `reload-stored-unchanged`, `view-after-reload`, `tamper-edition-shown`,
`tamper-edition-not-reviewed`, `view-tamper-edition`, `tamper-fingerprint-not-reviewed`, `tamper-malformed-not-reviewed`, `view-tamper-malformed`.
The `view-*` checks assert from bounding boxes and `elementFromPoint` that each target element is fully inside the visible area (below the fixed header, above the bottom bar) and is the topmost
element at its centre. Each capture first moves the view away with a real wheel event and then wheels back until the targets are in view (`wheels` in the JSON). A check never aborts the journey; each records pass or fail so a
red run can be compared with its prediction.

### Expected-red runs (one temporary break each, each restored byte for byte, predicted before the run)

The assignment named CSV and PDF breaks; the fire worksheet has no CSV or PDF, so the last three breaks are at other layers.

| Break (layer) | Checks predicted to fail | Failed, desktop | Failed, tablet |
|---|---|---|---|
| `edition-not-shown`: the Worked to sentence leaves the edition out, `FireDraftResult.tsx` (result display) | basis-line-with-edition, basis-line-with-review, edition-change-shown, reload-basis-line, tamper-edition-shown | exactly these 5 (61 pass) | exactly these 5 (61 pass) |
| `edition-not-in-fingerprint`: fingerprint made without the edition, `fireForm.ts checkedInputs` (review binding) | fingerprint-recomputed, edition-change-stales, tamper-edition-not-reviewed | exactly these 3 (63 pass) | exactly these 3 (63 pass) |
| `demand-omits-hose`: total demand leaves the hose allowance out, `fireDemand.ts` (arithmetic) | arith-short, arith-equal-covers, arith-covers, arith-density, arith-area-of-operation, arith-supply-short, arith-supply-covers | exactly these 7 (59 pass) | exactly these 7 (59 pass) |
| `coverage-not-in-fingerprint`: fingerprint made without the coverage schedule, `fireForm.ts` (review binding of coverage) | fingerprint-recomputed, coverage-change-stales, zone-area-change-stales | exactly these 3 (63 pass) | exactly these 3 (63 pass) |
| `review-without-basis`: Record review no longer needs a stated basis, `fireForm.ts` (review gate) | review-refused-without-edition, refused-leaves-no-record, view-refused, not-reviewed-before-record, cleared-edition-record-refused, view-cleared-refused, cleared-edition-restored-reviewed | exactly these 7 (59 pass) | exactly these 7 (59 pass) |
| `unstated-silent`: the basis-not-stated issue is never raised, `fireDemand.ts` (issue list) | unstated-issue, partial-basis-issue, cleared-edition-issue | exactly these 3 (63 pass) | exactly these 3 (63 pass) |

Each red JSON records the blob hash before, with the break and after (`break.applied`, `break.restored`): before and after equal, `bytesIdentical` true, `srcDiff` and `srcStatus` empty; and the harness
waited until the dev server served text different from the base before starting (`servedBrokenSha256`). In five of six runs the served module text after the restore equals the pre-break text; for
`FireDraftResult.tsx` (the first run) it never does, because Vite appends a fresh `?t=<timestamp>` to the module's self-import after any edit of a .tsx file (checked afterwards: the served text has no `H09-RED`
marker and has the original Worked to template, and the later runs, which all read that sentence with the edition, pass). Each break reddens a different layer and the other layers' checks stay green. Two notes on the predictions:
the review-gate break also reddens the two capture checks that point at the refusal alert (there is no alert to capture) and the restore step after a review recorded without an edition; I wrote these into the prediction
before running, from reading the harness, and they matched.
The first green run (65 checks) was before the partial-basis-fields capture was added; I added `view-partial-basis-fields` and re-ran green and all six reds from the final harness; the numbers above are from those runs.

## What I read myself

Opened and read at their real size:

- Green desktop 1280x800: `h09-01-unstated`, `h09-02-coverage`, `h09-02b-partial-basis-fields`, `h09-03-review-refused`, `h09-04-edition-stated`, `h09-05-reviewed`, `h09-06-edition-changed`, `h09-07-edition-cleared`, `h09-08-cleared-review-refused`,
  `h09-09-coverage-changed`, `h09-10-coverage-changed-review`, `h09-11-density-changed`, `h09-12-after-reload`, `h09-13-stored-edition-tampered`, `h09-14-stored-fingerprint-malformed` (all 14 were read from the earlier run of the same harness, 02b from the final run, and `h09-07` desktop and `h09-11` tablet were re-opened from the final run and match the earlier ones; I did not re-open every final-run capture a second time).
- Green tablet 834x1112: the same 15 names. Every one shows the cells its name says (for example 06 shows Edition 4 (2027) in the Worked to line above Review out of date; 07 shows Design basis: not stated above Review out of date and both issue lines; 09 the coverage row 99.99 m2, No, and the shortfall sentence; 11 432 L/min (7.2 L/s) and total 9.2 L/s; 13 Edition 9 (tampered)).
- What the captures show: every capture is a viewport capture of the stated size. At desktop the centre column scrolls inside the page and at tablet the page scrolls; in both, the targets sit below the fixed header and above the bottom bar.
  Capture 03 and 08 show the plain refusal sentence in a bordered box under the Review fields (08 also shows "Last review recorded: QA Reviewer ... on 2026-11-05" and the second reviewer typed). 02b shows Standard and Jurisdiction filled and Edition empty.
  14 shows the refusal for a malformed stored fingerprint (see the observations).
- Red (13 kept, all opened): `edition-not-shown` 05 at both sizes (Worked to line has no edition while the line below reads Reviewed by); `edition-not-in-fingerprint` 06 at both sizes (Edition 4 (2027) shown and the review still reads Reviewed by);
  `demand-omits-hose` desktop 05 and tablet 04 (total demand 6 L/s where green reads 8 L/s); `coverage-not-in-fingerprint` desktop 10, tablet 09 and 10 (coverage 99.99 m2, No, with the shortfall sentence, while the review still reads Reviewed by);
  `review-without-basis` 04 at both sizes (reads Review out of date from a review recorded with no edition where green reads Not reviewed.); `unstated-silent` 01 at both sizes (Design basis: not stated shown but the "No standard, edition and jurisdiction is stated" bullet is missing).
  The other red captures were not opened and were deleted from the package (the red JSON still lists their hashes, with `keptInPackage` false).
  `review-without-basis` has no capture of the missing refusal alert because the alert does not exist under the break; the failure text is in the JSON.
- Baseline captures: I opened `fire-03-reviewed` (desktop) and `fire-04-edition-changed` (tablet) from the baseline run; the other ten baseline captures were not opened and were deleted (`browser/fire-demand.json` still lists them). The baseline script reads the same lines as text.
- Self-walk captures: `selfwalk-edition-1001` at both sizes.
- Stored state and independent calculations: read from `browser/h09-fire-record.json` (the stored basis and review, the own and stored fingerprints, the expected and screen demand rows).

## What I relied on

- The existing unit suites (30 pass) and the 2026-10-28 and 2026-10-29 packages for the original derivation; the app's own `fireReviewSchema` for the malformed-fingerprint message.
- Playwright and installed Chrome; an independent demand, coverage and fingerprint implementation in the harness (not the app's code); the dev server transforming each temporarily broken module (checked by comparing the served text).

## Limits (these are limits, not defects)

- Demand is flow only: no pressure at the heads, no friction, no most-remote-area hydraulics, no supply duration. The reviewer is a typed name, not a signed-in qualified reviewer. No density, area, hose allowance or standard is chosen or checked: the basis is the designer's words, not an encoded edition.
  No standard encoded, qualified review outstanding, not a compliance tool. Jev review is pending; nothing here claims approval.
- The retained record is the stored draft in browser storage on this device. There is no CSV, PDF or sealed-package export of the fire worksheet, so retention in a file could not be shown (see Step 1).
- The review record stores a hash of the inputs and basis, not the edition text. An out-of-date review says "reviewed different figures or a different basis" and does not say which edition it was reviewed against; once the edition is edited, the reviewed edition is no longer recoverable from the record.
- The fingerprint is a change detector (FNV-1a 64), not a security seal, so editing the stored record is not "refused"; it is judged by the same rule (any mismatch reads out of date). The malformed-value case is the only refusal.
- The comparison is exact text: a changed letter case reads out of date; surrounding spaces are trimmed and do not.
- Headless Chrome only, desktop 1280x800 and tablet 834x1112 only (no phone size, per the project's standing rule for proof captures), synthetic data. The tamper is made by editing browser storage from the harness.

## Observations (not fixed)

1. A text field over 1000 characters freezes the worksheet. Typing or pasting 1001 characters into Edition (any fire text field has the same 1000 limit) makes the host's `schema.parse` fail; the page shows the raw validation JSON (`[ { "origin": "string", "code": "too_big", "maximum": 1000, "inclusive": true, "path": [ "basis", "edition" ], "message": "Too big: expected string to have <=1000 characters" } ]`)
   with a "Download unsaved inputs" button, the fields and Calculate become disabled and the status line reads "Draft inputs are not saved."; a reload is needed. Exactly 1000 characters works and is kept with the result. Where: `src/studio/industries/IndustryDraftHost.tsx` `change()` and `fireForm.ts` `text = z.string().max(1000)`; no `maxLength` on the inputs in `FireDraftPanel.tsx`. Captured in `runs-selfwalk/*/selfwalk-edition-1001.png`.
2. A stored review with a malformed fingerprint hides the whole result behind an alert in schema words: `fingerprint: Invalid string: must match pattern /^[0-9a-f]{16}$/` (capture 14). It cannot be reached from the screen, only by editing storage. Recording a new review overwrites it.
3. The review sentence for an out-of-date review does not name the edition reviewed (see Limits).
4. A coverage-only worksheet (no demand typed) can be reviewed: the Worked to and Reviewed by lines appear under the heading "Demand, basis and review" with every demand figure "Not entered". Walked in the self-walk; behaves as the review fix of 2026-10-29 intends.

## Self-walk

- Empty: nothing entered, Calculate reads "Nothing entered yet. Fill in a row above and press Calculate fire draft."; Record review reads "Enter the figures before recording a review." and keeps no record. Basis blank with figures: `Design basis: not stated.`
- Blank reviewer or date: "Enter the reviewer's name before recording a review." and "Enter the review date before recording a review."; no record kept.
- Whitespace-only edition: reads not stated. Padded edition (spaces around the same text): trimmed, the review still reads Reviewed. Lower-case edition: out of date.
- Duplicate: duplicate zone, head and hydrant ids are the sprinkler schedule's rule (reported, counted once; unit-tested in `sprinklerSchedule.test.ts`); they are inputs to the fingerprint like any other and were not walked in the browser here.
- Huge: 1000 characters in Edition is accepted and kept with the result (the Worked to line carries all of it); 1001 freezes the worksheet (observation 1).
- Reload: the inputs, basis and review record come back at both sizes, and the review reads Reviewed again when the figures are exactly as reviewed.

## Proposed register wording

The WHOLE acceptance sentence, "Reviewed coverage and demand calculations retain edition/jurisdiction", is demonstrated in its declared, typed form at the tip 27bca14f8: the coverage comparison and the sprinkler demand
calculation (worked independently in the harness to the digit, including decimals and the exact-equality case) are kept with the standard, edition and jurisdiction the designer states, on screen and in the stored record, through a reload; a basis
with any part missing reads "Design basis: not stated." with its issue and a review cannot be recorded; a recorded review binds to every input and the basis (the stored fingerprint recomputed independently), so a changed edition, jurisdiction, standard, head coverage, zone
area, density, area of operation or supply reads out of date and reads reviewed again when put back; a record edited in storage never reads reviewed. Proposed text for the row:

"State: verified (wk-h09 2026-11-05; Jev review pending). ... In the live development browser at desktop 1280x800 and tablet 834x1112, a fire worksheet with a stated standard, edition and jurisdiction keeps them with the coverage comparison and the demand (360 L/min, 6 L/s, total 8 L/s; 362.5 L/min, 6.042 L/s, total 8.042 L/s; supply equal to the total covers) and with the typed review, a basis with the edition left blank reads Design basis: not stated and refuses a review in words, and a changed edition, jurisdiction, standard, head coverage, zone area, density, area of operation or supply puts the review out of date and reads reviewed again when put back; the stored review fingerprint equals one recomputed independently, the record survives a reload, and a record edited in storage never reads reviewed; every capture was inspected and six expected-red runs (edition not shown, edition left out of the fingerprint, hose left out of the demand, coverage left out of the fingerprint, review without a basis, unstated basis not flagged) each fail exactly their predicted checks at both sizes. Limits: the fire worksheet has no CSV, PDF or sealed-package export, the review stores a hash and not the edition text, a text field over 1000 characters freezes the worksheet with a raw validation message, demand is flow only, and the reviewer is a typed name. No standard encoded, qualified review outstanding, not a compliance tool."

Pin: Code commit `27bca14f871a251045db3a9f7624164a67f565d8`. Code: `src/studio/industries/fire/fireDemand.ts`; `src/studio/industries/fire/fireForm.ts`; `src/studio/industries/fire/FireDraftPanel.tsx`; `src/studio/industries/fire/FireDraftResult.tsx`; `src/studio/industries/fire/sprinklerSchedule.ts`; `src/studio/industries/fire/fireIssueText.ts`; `src/studio/industries/fire/firePolicy.ts`; `src/studio/industries/fire/fireDrafts.css`; `src/studio/industries/IndustryDraftHost.tsx`; `src/studio/industries/draftStorage.ts`. Re-proof: proof/growth/2026-11-05-h09-fire-record/README.md.
