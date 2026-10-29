# F-12 Temporary works linked to the project's checked calculation package (w-field, 2026-10-29)

Requirement: **F-12 Temporary works and lift planning** - Reviewed configuration links to checked calculation package.

Before: gap (assessed 2026-09-10: "Temporary works and lift planning are not implemented"). Since then the construction worksheet
gained a temporary works and crane lifts section (commits `5af3185a`, `e425a2ac`): an item needs a checker other than its designer
and an approval dated on or before first use; a lift's hook load (load + rigging + hook block, exact grams) is compared with the
chart capacity at the first tabulated radius at or beyond the lift, never interpolated. That section was exercised in the browser
on 2026-10-24 (`proof/growth/2026-10-24-construction-worksheet/browser/construction-worksheet.mjs`, capture `03i`), but nothing tied
an item to a calculation package. This package adds that tie. The register status is the chief's call; nothing here claims
verified, and Jev review is pending.

## What changed (code commit `f5e41961`, branch `feature/field-f12-temporary-works`, on top of P-14 `9a9b3a7f`)

- `src/studio/industries/projectRecords.ts`: the records a worksheet may link to now include the project's supporting document
  register (Project > Supporting documents): each entry's title, type, the operator's review state (needs review, confirmed
  current, older evidence), the fingerprint recorded when it was registered, and whether the imported file still has that
  fingerprint. `IndustryDraftWorkbench.tsx` passes the register in; the panel reads no store.
- `construction/constructionForm.ts`: a temporary works item has `calcPackageEntryId` (older drafts open unlinked). Each item gets a
  package row with a status: checked (confirmed current and file unchanged), not linked, no longer in the project, not yet
  confirmed, older evidence, or file changed. The findings `no-calculation-package`, `calculation-package-missing`,
  `calculation-package-not-reviewed`, `calculation-package-superseded` and `calculation-package-file-changed` are kept in their own
  list, apart from the engine's findings on approvals and lifts, each with a sentence in `constructionIssueText.ts`.
- `ConstructionDraftPanel.tsx`: "Temporary works calculation package" per item, a list of the project's supporting documents
  ("title - file (review state)") plus "Not linked". `ConstructionDraftResult.tsx`: a table of item, package, its state in the
  project and status, and the package findings.
- Tests: 5 new tests in the existing `construction/constructionTempWorksForm.test.ts` (12 in the file); one assertion in
  `constructionForm.test.ts` updated for the new `supportingDocuments` field. No new test file.

## Tests first and red

- Written before the code: `unit/constructionTempWorksForm-red-before-fix.txt` (7 pass, 5 fail).
- Breaking the fix on purpose (the review-state check disabled): 1 fail (`unit/constructionTempWorksForm-red-fix-broken.txt`).
  Restored: 12 of 12 (`unit/constructionTempWorksForm-green.txt`).

## Browser journey (`browser/f12-calc-package.mjs`)

Installed Chrome, headless, a fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112, locator clicks, typing and
native select choice. Dev server 127.0.0.1:8137 from this clone at `125b9638` (a harness-only commit on top of `f5e41961`; the app
code is the same; `srcChanges` empty). Fixture: `Synthetic-TW1-Propping-Calcs.svg`, written by the script and imported through the
app's own import function.

1. Project > Supporting documents: choose the imported file, Document type "Engineering report", title "TW-1 propping
   calculations", Add supporting document. The entry shows "Needs review" and "Source hash matches this register entry".
2. Construction worksheet: the note says items can link to the 1 document in the project's supporting documents. Temporary works
   item TW-1 (Slab edge propping; designed by Designer, checked by Checker, approved by Engineer 2026-10-18, first used
   2026-10-20); "Temporary works calculation package" = "TW-1 propping calculations - Synthetic-TW1-Propping-Calcs.svg (needs
   review)".
3. Calculate: the package row reads TW-1 / TW-1 propping calculations (Synthetic-TW1-Propping-Calcs.svg) / Needs review / Not yet
   confirmed, and "Temporary works item TW-1 relies on TW-1 propping calculations, which is not yet confirmed as current in the
   project's supporting documents."
4. Project: set the entry's Review state to "Confirmed current" and Save document details (the pill turns "Confirmed current").
5. Back in the worksheet, nothing retyped, Calculate: "Confirmed current" / "Checked: confirmed current, file unchanged", and the
   package findings read "No issues reported by this check."
6. Reload: the link is kept and the result is the same.

Result `browser/f12-calc-package.json`: **PASS**, 6 checks and 6 captures at each size, 0 browser errors.

### Expected red

The same journey with the review-state check disabled (`browser/f12-calc-package-expected-red.json`, captures under
`runs-f12-calc-package-expected-red/`): **FAIL** at step 3 on desktop, as it should: a package still in review was shown as
checked. (The red run stops at its first failure.)

### Captures (all read)

`runs/desktop-1280x800/` and `runs/tablet-834x1112/`: `01-package-registered.png` (Engineering report, Needs review, source hash
matches), `02-item-linked.png` (TW-1 with the package chosen), `03-not-confirmed.png` (Needs review / Not yet confirmed and the
sentence), `04-package-confirmed.png` (the pill reads Confirmed current), `05-checked.png` (Checked: confirmed current, file
unchanged; no package findings), `06-after-reload.png`. No overflow or clipped control seen at either size.

## Gates on `125b9638` (app code as `f5e41961`)

- `node scripts/run-src-tests.mjs`: 5088 tests, 5087 pass, 0 fail, 1 skipped.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, industry-work coordination): 34 pass, 0 fail.
- `node scripts/proof-expiry.mjs --register`: 44 ticked rows current, 0 expired; 15 verified rows current.
- This tip changes files the F-02, F-13, F-10 and P-14 rows list, so their journeys were re-run on `125b9638`: all four PASS, 0
  browser errors, `srcChanges` empty (`*-at-125b9638.json` in each package's `browser/` folder, captures under
  `runs-...-at-125b9638/`, result captures read). If the whole stack is merged together, F-02, F-13, F-10, F-09, P-14 and F-12 can
  all cite Code commit `f5e41961` (the app code at `125b9638`).

## Limits (stated, not hidden)

- "Checked" means the operator confirmed the package current in the project's register and the file is unchanged since it was
  registered. Nothing reads or checks the calculations themselves, and nothing proves who confirmed it (no sign-in).
- The configuration is the typed item (designer, checker, approver, dates); it is not drawn or modelled.
- Lifts compare typed chart figures; this is not a lift plan or an engineering check.
- No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.

## Note on the 2026-10-24 construction worksheet journey

That journey asserts the receiving table's old Outstanding column and productivity per all typed hours. The P-14 and F-10
packages changed both on purpose (Position now carries "Short by", and productivity is per approved hour), so that older journey
is superseded for those two sections by `proof/growth/2026-10-29-field-P-14/` and `proof/growth/2026-10-29-field-F-10/`. It was
not re-run here.

## Proposed register wording (for the chief)

> - [ ] **F-12 Temporary works and lift planning** - Reviewed configuration links to checked calculation package. State: partial
> (assessed 2026-10-29, w-field; Jev review pending). The construction worksheet's temporary works section needs a checker other
> than the designer and an approval dated on or before first use, and links each item to its calculation package in the project's
> supporting documents, chosen from a list; the package counts as checked only when confirmed current there and its file still has
> the fingerprint it was registered with, and no package, one not yet confirmed, one marked older, a changed file and a removed
> entry are each reported. Crane lifts compare hook load (exact grams) with the chart capacity at the first tabulated radius at or
> beyond the lift, never interpolated. Proved at desktop 1280x800 and tablet 834x1112 with real events in headless Chrome, 0
> browser errors, 12 captures read, with a green run and an expected-red run. Remaining: nothing reads or checks the calculations,
> the confirmation is an operator's register state (no sign-in), and the configuration is typed, not drawn. No standard is
> encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim. Code commit
> `f5e41961`. Code: `src/studio/industries/construction/temporaryWorksAndLifts.ts`; `src/studio/industries/projectRecords.ts`;
> `src/studio/industries/IndustryDraftWorkbench.tsx`; `src/studio/industries/construction/constructionForm.ts`;
> `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`;
> `src/studio/industries/construction/constructionTempWorksForm.test.ts`. Proof: `proof/growth/2026-10-29-field-F-12/README.md`.
